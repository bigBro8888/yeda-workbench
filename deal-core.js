"use strict";
// A project posting references the existing paid fund receipt. It never creates another fund payment.
const dealCore=(()=>{
 const committeeEngine=typeof module!=="undefined"&&module.exports?require("./committee.js"):committee;
 const paid="费用金额（万元）",capital="合同金额（万元）",moduleName="直投项目管理";
 const validDay=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 function cents(s){
  if(!/^\d{1,9}(\.\d{1,6})?$/.test(String(s)))return 0;
  return Math.round(+s*1e6)
 }
 const eq=(a,b)=>cents(a)===cents(b);
 const entries=(d,p)=>(d.settings.closings||[]).filter(x=>x.project===p.id);
 const active=(d,p)=>entries(d,p).filter(x=>!x.void);
 const flows=(d,p)=>(d.notes[p.id]?.资金流水||[]).filter(x=>x.资金流向==="付款"&&x.业务类型==="项目出资"&&(!x.状态||["审批通过","已确认","已支付","已核销"].includes(x.状态))&&validDay(x.费用发生时间)&&cents(x[paid]));
 const total=(d,p)=>flows(d,p).reduce((a,x)=>a+cents(x[paid]),0)/1e6;
 const blockers=(d,p)=>committeeEngine.resolutionTasks(d,p.id).filter(t=>["签约前提","出资前提"].includes(t.kind)&&t.status!=="已验收");
 function candidates(d,p,today){
  const used=new Set((d.settings.closings||[]).filter(x=>!x.void).map(x=>x.receipt));
  return (d.settings.receipts||[]).filter(r=>{
   const plan=d.settings.allocations?.find(x=>x.project===p.id&&x.fund===r.owner);
   if(plan){
    const fund=[...d.自管基金,...d.参股基金].find(x=>x.id===r.owner);
    if(!fund||!validDay(fund.成立时间)||r.date<fund.成立时间||r.date<plan.date||["募集期","清算期","已清算","已退出","已注销"].includes(fund.基金状态))return false;
   }
   if(r.section!=="注资缴款"||r.direction!=="付款"||!validDay(r.date)||r.date>today||used.has(r.id)||!cents(r.amount))return false;
   const n=d.notes[r.owner],entry=n?.注资缴款?.find(x=>x.id===r.entry),flow=n?.现金流?.find(x=>x.receiptId===r.id);
   return entry?.状态==="审批通过"&&eq(entry["付款金额（万元）"],r.amount)&&flow?.类型==="付款"&&flow.发生时间===r.date&&eq(flow["发生金额（万元）"],r.amount)&&
    [p.项目名称,p.企业全称].filter(Boolean).includes(flow.往来单位)&&[...d.自管基金,...d.参股基金].some(f=>f.id===r.owner)
  })
 }
 function check(ok,msg){if(!ok)throw Error(msg)}
 function reason(v){check(typeof v==="string"&&v.trim()&&v.trim().length<=600,"请填写办理依据，最多 600 字");return v.trim()}
 function apply(d,b,user,today,id){
  const p=d[moduleName].find(x=>x.id===b.project);
  check(p,"未找到项目");
  const writer=["管理员","经办人"].includes(user.role);
  if(b.action==="dealHistory"){
   check(writer&&validDay(b.date)&&b.date<=today,"请核实权限与阶段进入日期");
   const order=d.settings.stageOrders?.直投项目管理||"储备项目 项目立项 项目尽调 项目决策 协议签订 项目出资 部分退出 全部退出".split(" ");
   check([...order,"已终止"].includes(b.stage),"该阶段不存在");
   const map=d.settings.projectTimeline??={},trail=map[p.id]??=[];
   check(!trail.length||b.date<trail[0].date,"补录日期须早于最早留存的阶段");
   check(trail.length?trail[0].stage!==b.stage:b.stage===p.项目状态,"请先登记当前阶段，并按时间倒序补录此前不同的阶段");
   if(trail.length&&trail[0].from)check(trail[0].from===b.stage,"最早记录显示前一阶段为 "+trail[0].from);
   if(trail.length)trail[0].from=b.stage;
   trail.unshift({date:b.date,stage:b.stage,from:"",by:user.name,reason:"补录 · "+reason(b.reason),recorded:today});
   return
  }
  const n=d.notes[p.id]??={},all=d.settings.closings??=[];
  const event={action:b.action,actor:user.name,date:today,note:reason(b.reason)};
  const row=active(d,p).find(x=>x.id===b.id);
  if(b.action==="dealAttach"){
   check(writer,"无登记权限");
   const rec=candidates(d,p,today).find(x=>x.id===b.receipt);
   check(rec,"回单未核销、已经使用或与项目不符");
   check(!blockers(d,p).length,"请先验收签约和出资前提");
   const contract=n.协议签订?.find(x=>x.id===b.contract&&x.状态==="审批通过");
   check(contract&&contract.合同名称,"请选择本项目已审批的协议");
   check(n.项目出资?.some(x=>x.状态==="审批通过"),"尚无审批通过的项目出资申请");
   check(!contract.合同经办日期||contract.合同经办日期<=rec.date,"回单早于协议经办日期，请核实");
   const sum=active(d,p).filter(x=>x.contract===b.contract).reduce((s,x)=>s+cents(x.amount),0);
   check(sum+cents(rec.amount)<=cents(contract[capital]),"分笔合计超过合同金额或合同金额缺失");
   check(validDay(b.due)&&b.due>=rec.date,"确权截止日不能早于付款日");
   check(user.local?b.owner===user.name:user.people?.includes(b.owner),"请选择有效的跟进人");
   const used=new Set(active(d,p).map(x=>x.flow));
   const old=flows(d,p).filter(x=>!used.has(x.id)&&x.费用发生时间===rec.date&&eq(rec.amount,x[paid]));
   const line=old.find(x=>x.id===b.flow);
   check(line||(!b.flow&&!old.length),"存在同日同金额流水，请选择对应记录，避免重复计入");
   if(!line)check(!flows(d,p).some(x=>!used.has(x.id)),"仍有未关联的项目出资流水，请先按回单拆分、核对或关联原流水，避免重复入账");
   check(eq(total(d,p),p.累计出资金额||0),"存量项目出资与有效流水不一致，请先核实原始流水");
   const fund=[...d.自管基金,...d.参股基金].find(x=>x.id===rec.owner);
   if(!line)(n.资金流水??=[]).unshift({id,交割编号:id,费用发生时间:rec.date,资金流向:"付款",[paid]:rec.amount,往来单位:p.企业全称,资金类型:"股权投资",业务类型:"项目出资",申请人:user.name,申请时间:today,备注:rec.reference});
   all.unshift({id,project:p.id,receipt:rec.id,flow:line?.id||id,created:!line,amount:rec.amount,date:rec.date,fund:rec.owner,fundName:fund.基金简称||fund.基金名称,reference:rec.reference,contract:contract.id,contractName:contract.合同名称,owner:b.owner,due:b.due,status:"待确权",history:[event]})
  }else{
   check(row&&row.status!=="已确权","该笔不存在、已解除或已确权");
   if(b.action==="dealUndo"){
    check(writer&&row.status!=="待复核","请先退回待复核事项");
    row.void=true;row.status="已解除";
    if(row.created)n.资金流水=n.资金流水.filter(x=>x.id!==row.flow)
   }else if(b.action==="dealProof"){
    check(row.owner===user.name&&["待确权","已退回"].includes(row.status),"请由跟进人提交确权依据");
    const doc=n.文档资料?.find(x=>x.id===b.file);
    check(doc?.文件名称,"请选择本项目确权原件");
    check(validDay(b.date)&&b.date>=row.date&&b.date<=today,"确权日期须在付款日至今天之间");
    Object.assign(event,{effective:b.date,file:doc.id,name:doc.文件名称});row.status="待复核"
   }else{
    const proof=row.history.at(-1);
    check(["dealReturn","dealApprove"].includes(b.action)&&row.status==="待复核"&&["管理员","审批人"].includes(user.role)&&(user.local||proof.actor!==user.name),"请由其他审批人复核");
    if(b.action==="dealApprove")check(n.文档资料?.some(x=>x.id===proof.file&&x.文件名称===proof.name),"原件已变化，请退回核实");
    if(user.local)event.actor="模拟复核员";
    row.status=b.action==="dealApprove"?"已确权":"已退回"
   }
   row.history.push(event)
  }
  if(["dealAttach","dealUndo"].includes(b.action)){
   p.累计出资金额=total(d,p);
   p.首次出资日期=flows(d,p).map(x=>x.费用发生时间).sort()[0]||""
  }
  (n.变更记录??=[]).unshift({操作:"项目交割 · "+(row?.status||"登记付款")+" · "+event.note,填写人:event.actor,填写时间:today})
 }
 const timeline=(d,p)=>d.settings.projectTimeline?.[p.id]||[];
 function capture(before,d,by,date){
  if(!before)return;
  for(const p of d[moduleName]){
   const prior=before[moduleName].find(x=>x.id===p.id);
   if(!p.项目状态||p.项目状态===prior?.项目状态)continue;
   const records=d.settings.projectTimeline??={};
   const events=Object.hasOwn(records,p.id)?records[p.id]:(records[p.id]=[]);
   events.push({from:prior?.项目状态||"",stage:p.项目状态,date,by,reason:p.项目状态==="已终止"?p.终止原因:""})
  }
 }
 function replay(d,start,end,filter){
  const byStage=new Map(),rows=[];
  for(const p of d[moduleName]){
   const history=timeline(d,p).filter(x=>x.date<=end);
   const endStage=history.at(-1)?.stage||"";
   const visits=history.filter(x=>x.date>=start);
   for(const name of new Set(visits.map(x=>x.stage)))byStage.set(name,(byStage.get(name)||0)+1);
   if(filter?!visits.some(v=>v.stage===filter):!visits.length)continue;
   rows.push({p,history,visits,endStage,entered:visits[0].date})
  }
  return {byStage,rows}
 }
 return {entries,active,candidates,blockers,total,flows,cents,apply,capture,timeline,replay}
})();
if(typeof module!=="undefined"&&module.exports)module.exports=dealCore;
