"use strict";
const intakeCore=(()=>{
 const fields=kind=>kind==="企业"?["本年累计营业收入","本年累计净利润","总资产","总负债","从业人数","本年累计纳税额","其中区内就业人数","其中区内缴纳税费"]:["期末净资产（万元）","估值损益（万元）","已实现损益（万元）","利息及其他收入（万元）","汇兑损益（万元）","费用及税金（万元）"];
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const qName=period=>period.slice(0,4)+"年 "+"一二三四"[Number(period[5])-1]+"季度";
 function parse(kind,values){
  const out={};
  for(const key of fields(kind)){
   const v=values?.[key];
   if((v===undefined||v===null||v==="")&&fields(kind).indexOf(key)>=(kind==="企业"?4:1))continue;
   check(["string","number"].includes(typeof v)&&String(v).trim()!==""&&Number.isFinite(+v)&&Math.abs(+v)<1e13,key+" 须填有效数字");
   if(/总资产|总负债|人数|净资产|费用及税金/.test(key))check(+v>=0,key+" 不能为负");
   if(key.endsWith("人数"))check(Number.isInteger(+v),"人数应为整数");
   out[key]=String(+v);
  }
  if(kind==="企业"){
   for(const [local,total] of [["其中区内就业人数","从业人数"],["其中区内缴纳税费","本年累计纳税额"]]){
    if(out[local]!=null)check(+out[local]>=0&&out[total]!=null&&+out[local]<=+out[total],local+" 须为非负数且不超过已填报的"+total);
   }
  }
  const note=values?.说明||"";check(typeof note==="string"&&note.length<=3000,"说明不能超过 3000 字");
  return {...out,说明:note};
 }
 const quarterCode=n=>Math.floor(n/4)+"Q"+(n%4+1);
 const quarterNo=key=>typeof key==="string"&&/^20\d{2}Q[1-4]$/.test(key)?Number(key.slice(0,4))*4+Number(key[5])-1:NaN;
 const shift=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);
 function calendar(period,days){
  const q=quarterNo(period);
  const close=new Date(Date.UTC(Math.floor(q/4),(q%4+1)*3,0)).toISOString().slice(0,10);
  return {open:shift(close,1),due:shift(close,days)};
 }
 function alertFor(t,today){
  if(!t.schedule||!["待填报","已退回"].includes(t.status))return "";
  const left=(Date.parse(t.due)-Date.parse(today))/86400000;
  if(left<0)return "逾期 "+(-left)+" 天";
  if(left===0)return "今日截止";
  return left<=t.lead?"距截止 "+left+" 天":"";
 }
 // Each new task pins the definitions effective for its own reporting quarter.
 function schemaFor(db,target,period){
  return (db.settings.indicatorPlans||[]).find(v=>v.target===target&&v.start<=period);
 }
 function pin(db,t){
  const s=t.kind==="企业"&&schemaFor(db,t.target,t.period);
  if(s)t.indicators={version:s.version,start:s.start,items:structuredClone(s.items)};
 }
 function configure(db,b,user,today,id){
  check(user.role==="管理员"||user.role==="经办人","无指标配置权限");
  check(db.直投项目管理.some(p=>p.id===b.target),"未找到企业项目");
  check(Number.isInteger(quarterNo(b.start)),"生效季度请填写如 2026Q4");
  const history=db.settings.indicatorPlans??=[],last=history.find(s=>s.target===b.target);
  check((last?.version||0)===b.base,"模板版本已变化，请重新打开");
  check(!last||last.start<=b.start,"生效季度不能早于上一版");
  check(Array.isArray(b.items)&&b.items.length<=12,"每份模板最多 12 个附加指标");
  const names=new Set([...fields("企业"),"说明"]);
  const items=b.items.map((r,i)=>{
   const name=r?.name?.trim(),unit=r?.unit?.trim(),definition=r?.definition?.trim();
   check(name&&name.length<=24&&!names.has(name),"指标名称不得为空、重复或超过 24 字");
   check(unit&&unit.length<=10&&definition&&definition.length<=120,"请填写单位和统计口径，分别限 10 字与 120 字");
   check(["数值","非负数","非负整数","百分比"].includes(r.format),"指标格式无效");
   check(r.format!=="百分比"||unit==="%","百分比的单位须为 %");
   names.add(name);
   return {key:"kpi_"+i,name,unit,format:r.format,definition,required:r.required===true};
  });
  check((last||items.length)&&JSON.stringify(items)!==JSON.stringify(last?.items),"请先调整指标配置");
  history.unshift({id,target:b.target,start:b.start,items,version:b.base+1,author:user.name,date:today});
 }
 function taskValues(t,values){
  const out=parse(t.kind,values);
  for(const r of t.indicators?.items||[]){
   const v=values?.[r.key],n=Number(v);
   if(v==null||String(v).trim()===""){check(!r.required,"请填写"+r.name);continue}
   check(["string","number"].includes(typeof v)&&Number.isFinite(n)&&Math.abs(n)<1e13,r.name+" 须填有效数字");
   if(r.format==="百分比")check(n>=0&&n<=100,r.name+" 应在 0 至 100 之间");
   if(r.format.startsWith("非负"))check(n>=0,r.name+" 不能为负");
   if(r.format==="非负整数")check(Number.isInteger(n),r.name+" 必须为整数");
   out[r.key]=String(n);
  }
  return out;
 }
 function corrections(t,b){
  const keys=new Set([...fields(t.kind),"说明",...(t.indicators?.items||[]).map(r=>r.key)]);
  const list=b.corrections??[];
  check(Array.isArray(list)&&list.length<=keys.size,"字段反馈格式有误");
  return list.map(x=>{
   check(keys.delete(x?.key),"退回字段不存在或重复");
   check(typeof x.note==="string"&&x.note.trim()&&x.note.length<=200,"请填写具体字段的退回原因，最多 200 字");
   return {key:x.key,note:x.note.trim()};
  });
 }
 function snapshot(t){
  return (t.indicators?.items||[]).map(r=>({...r,value:t.values?.[r.key]??null,version:t.indicators.version}));
 }
 function existing(db,key,period,project){
  const n=db.notes[key]||{};
  return project?(n.财务情况||[]).some(r=>r.报表类型==="季度报表"&&sameQuarter(String(r.年度)+r.期间,period)):
   (n.基金估值||[]).some(r=>sameQuarter(r.定期估值季度,period))||(n.定期报告||[]).some(r=>sameQuarter(String(r.报告年度)+r.报告季度,period));
 }
 function runPlans(db,today,id){
  const tasks=db.settings.intake??=[],plans=db.settings.intakePlans||[];
  const targets=new Map([...db.自管基金,...db.参股基金,...db.直投项目管理].map(r=>[r.id,r]));
  const present=new Set(tasks.map(t=>JSON.stringify([t.target,t.period])));
  const log=(t,label)=>t.history.push({date:today,actor:"报送调度",label});
  let count=0;
  for(const plan of plans){
   if(plan.paused)continue;
   while(plan.next&&calendar(plan.next,plan.days).open<=today){
    const period=plan.next,{due}=calendar(period,plan.days);
    const result={period,date:today,created:0,skipped:[]};
    for(const target of plan.targets){
     const r=targets.get(target),project=db.直投项目管理.includes(r),key=JSON.stringify([target,period]);
     const name=r?.企业全称||r?.项目名称||r?.基金名称||target;
     const exists=existing(db,target,period,project);
     const reason=!r?"档案缺失":r.项目状态==="全部退出"||["已清算","已退出","已注销"].includes(r.基金状态)?"已退出或终止":present.has(key)?"已有任务或已取消":exists?"已有同期数据":"";
     if(reason){result.skipped.push({name,reason});continue}
     const t={id:id+"-auto-"+count++,schedule:plan.id,lead:plan.lead,repeat:plan.repeat,target,kind:project?"企业":"子基金",name,manager:plan.owner,period,due,status:"待填报",history:[]};
     pin(db,t);log(t,"按计划创建 · "+plan.name);tasks.unshift(t);present.add(key);result.created++;
    }
    plan.runs.unshift(result);
    plan.next=quarterNo(period)<quarterNo(plan.last)?quarterCode(quarterNo(period)+1):"";
   }
  }
  for(const t of tasks){
   const text=alertFor(t,today);
   if(!text||t.alertDate===today)continue;
   if(t.alertDate&&today<t.due)continue;
   if(today>t.due&&t.alertDate>t.due&&shift(t.alertDate,t.repeat)>today)continue;
   t.alertDate=today;
   log(t,"站内提醒 · "+text+" · "+t.manager);
  }
 }
 function sameQuarter(value,period){
  return String(value||"").replace(/\s|年|第|季度|季|Q|[-/]/g,"").replace(/[一二三四]/g,k=>"一二三四".indexOf(k)+1)===period.replace("Q","");
 }
 function planAction(db,b,user,today,id){
  const plans=db.settings.intakePlans??=[];
  if(b.action==="cycleTick"){
   check(user.system===true||user.local||user.role==="管理员","无调度权限");
   runPlans(db,today,id);return;
  }
  check(["管理员","经办人"].includes(user.role),"无计划管理权限");
  if(b.action==="cycleCreate"){
   const start=quarterNo(b.first),last=quarterNo(b.last);
   const current=Number(today.slice(0,4))*4+Math.floor((Number(today.slice(5,7))-1)/3);
   check(Number.isInteger(start)&&start>=current-1&&last>=start&&last-start<12,"从最近已结束季度或之后开始，最多连续 12 季");
   check(typeof b.name==="string"&&b.name.trim()&&b.name.length<=60,"请填写计划名称，最多 60 字");
   check(user.local||user.people?.includes(b.owner),"请选择有效团队负责人");
   check(Number.isInteger(b.days)&&b.days>=1&&b.days<=90&&Number.isInteger(b.lead)&&b.lead>=0&&b.lead<b.days&&Number.isInteger(b.repeat)&&b.repeat>=1&&b.repeat<=30,"请核对截止、提前提醒及逾期提醒天数");
   check(Array.isArray(b.targets)&&b.targets.length&&b.targets.length<=500&&new Set(b.targets).size===b.targets.length,"请选择 1 至 500 个不同主体");
   const ids=new Set([...db.直投项目管理,...db.自管基金,...db.参股基金].map(x=>x.id));
   check(b.targets.every(k=>ids.has(k)),"主体档案不存在");
   check(!plans.some(p=>p.next&&p.last>=b.first&&p.next<=b.last&&p.targets.some(k=>b.targets.includes(k))),"有主体在同一季度已配置采集计划，请核对已有计划");
   plans.unshift({id,name:b.name.trim(),first:b.first,last:b.last,next:b.first,days:b.days,lead:b.lead,repeat:b.repeat,targets:b.targets,owner:user.local?user.name:b.owner,author:user.name,created:today,paused:false,runs:[]});
  }else{
   const p=plans.find(r=>r.id===b.id);
   check(p&&p.next&&(p.author===user.name||user.role==="管理员"),"只有创建人或管理员可变更未结束的计划");
   check(p.paused===(b.action==="cycleResume"),"计划状态已更新");
   p.paused=!p.paused;
   (p.history??=[]).push({actor:user.name,date:today,label:p.paused?"暂停":"恢复"});
  }
  runPlans(db,today,id);
 }
 // Approved manual entries keep their approval state. The remedy has a separate lifecycle.
 const manualId=(target,row)=>"manual:"+JSON.stringify([target,row.id]);
 const approvedRisk=row=>!!row.id&&!row.任务编号&&row.状态==="审批通过";
 const riskState=row=>approvedRisk(row)?row.remedy?.status||"待分派":row.状态;
 const openRisk=row=>!["已整改","已关闭","已解除","已完成","已解决","已销号"].includes(riskState(row));
 function manualCases(db){
  return db.直投项目管理.flatMap(p=>(db.notes[p.id]?.重大风险事项||[]).filter(approvedRisk).map(row=>({
   id:manualId(p.id,row),target:p.id,risk:row.id,manual:row,remedy:row.remedy,
   status:row.remedy?.status==="已销号"?"已完成":"整改中",name:p.企业全称||p.项目名称
  })));
 }
 function salesTrend(db,p,today,minimum=0,end=null){
  const last=end??(+today.slice(0,4)*4+Math.floor((+today.slice(5,7)-1)/3)-1);
  const rows=db.notes[p.id]?.财务情况||[],period=quarterCode(last),points=[],sources=[];
  const out={period,last,points,sources,minimum,signal:p.id+"/sales-series-"+period};
  const read=i=>{
   const key=quarterCode(i);
   const found=rows.filter(r=>{
    const m=String(r.期间||"").trim().match(/^(?:第|Q)?\s*([一二三四1-4])\s*(?:季度|季|Q)?$/i);
    return r.报表类型==="季度报表"&&+r.年度===Math.floor(i/4)&&m&&"一二三四1234".indexOf(m[1])%4===i%4;
   });
   check(found.length===1,key+(found.length?" 存在多份财报":" 缺少季报"));
   const r=found[0],v=r.本年累计营业收入;
   check(r.币种&&(!out.currency||r.币种===out.currency),key+" 币种缺失或不一致");
   check(["string","number"].includes(typeof v)&&String(v).trim()&&Number.isFinite(+v),key+" 营收缺失或无效");
   out.currency=r.币种;
   if(!sources.some(x=>x.period===key))sources.push({period:key,id:r.id,value:+v});
   return +v;
  };
  try{
   for(let i=last-2;i<=last;i++){
    const v=read(i),prior=i%4?read(i-1):0,amount=+(v-prior).toFixed(8),prev=points.at(-1)?.amount;
    check(Number.isFinite(amount),"单季营收超出范围");
    points.push({quarter:quarterCode(i),amount,prior,cumulative:v,drop:prev>0?(prev-amount)/prev*100:null});
   }
   check(points[0].amount>0&&points[1].amount>0,"环比基数非正，暂不判断");
   out.hit=points.slice(1).every(x=>x.drop>0&&x.drop+1e-9>=minimum);
   out.text="单季营收"+(out.hit?"连续两季下降":"观察")+" · "+points.map(x=>x.quarter+" "+x.amount+(x.drop==null?"":"（环比"+(x.drop>0?"下降":"增长")+Math.abs(x.drop).toFixed(2)+"%）")).join(" → ")+" · "+out.currency+"万元";
  }catch(e){out.reason=e.message}
  return out;
 }
 function managed(db,status){
  return ["项目出资","部分退出"].includes(status)||(db.settings?.customStages?.直投项目管理||[]).some(t=>t.name===status&&t.phase==="在管投后");
 }
 function salesScan(db,today){
  const rule=db.settings.salesRule;
  return db.直投项目管理.filter(p=>managed(db,p.项目状态)).map(p=>({p,...salesTrend(db,p,today,rule?.minimum??0)}));
 }
 function refreshSales(db,item,today){
  const p=db.直投项目管理.find(p=>p.id===item.target);
  if(!p||!managed(db,p.项目状态))return {reason:"项目已移出在管范围"};
  return salesTrend(db,p,today,item.sales.minimum,item.sales.last);
 }
 function salesAction(db,b,user,today,id){
  check(user.role==="管理员"||user.system===true&&b.action==="salesTick","仅管理员可配置或执行监测");
  if(b.action==="salesRule"){
   check(typeof b.enabled==="boolean"&&Number.isInteger(b.days)&&b.days>=1&&b.days<=90&&Number.isInteger(b.minimum)&&b.minimum>=0&&b.minimum<=100,"请核对下降比例与整改期限");
   check(user.local?b.owner===user.name:user.people?.includes(b.owner),"请选择有效的负责人");
   db.settings.salesRule={enabled:b.enabled,days:b.days,minimum:b.minimum,owner:b.owner,author:user.name,date:today};
   return;
  }
  const rule=db.settings.salesRule;
  if(!rule?.enabled)return;
  check(user.local?rule.owner===user.name:user.people?.includes(rule.owner),"自动交办负责人已失效，请重新配置");
  const items=db.settings.collaboration||[];
  for(const {p, ...s} of salesScan(db,today)){
   if(!s.hit||items.some(x=>x.target===p.id&&x.signal===s.signal))continue;
   items.unshift({id:id+"-sales-"+items.length,signal:s.signal,kind:"直投项目管理",target:p.id,text:s.text+" · 请分析原因并提交整改措施",assignee:rule.owner,due:shift(today,rule.days),date:today,author:"营收监测",sales:s});
   db.settings.collaboration=items;
  }
 }
 // Reconstruct assignments and reviews from dated events, never from a later cached status.
 function riskAt(db,cut,targets){
  const rows=[];
  for(const t of riskDetails(db,cut,targets)){
   const risk=t.risk&&db.notes[t.target]?.重大风险事项?.find(n=>n.id===t.risk);
   const signal=!risk&&db.settings.collaboration?.find(x=>x.id===t.id);
   const date=risk?.发生日期||signal?.date;
   if(!validDate(date)||date>cut)continue;
   const events=t.events.filter(e=>validDate(e.date)&&e.date<=cut).sort((a,b)=>a.date.localeCompare(b.date));
   const assigned=events.filter(e=>e.action==="riskAssign").at(-1);
   const first=t.events.find(e=>e.action==="riskAssign");
   const owner=assigned?.owner||(signal?(first?first.previousOwner:signal.assignee):"")||"";
   const due=assigned?.due||(signal?(first?first.previousDue:signal.due):"")||"";
   const closed=risk?.销号日期||signal?.closed;
   const reviewed=t.approval?.reviewedAt?.slice(0,10);
   const status=validDate(closed)&&closed<=cut?"已销号":({riskApprove:"已销号",riskReturn:"已退回",riskAssign:"整改中",riskSubmit:"待复核"})[events.at(-1)?.action]||
    (reviewed&&reviewed>cut?"待审批":signal?"整改中":t.status==="已销号"&&!t.events.length&&!validDate(closed)?"历史状态待核":"待分派");
   rows.push({...t,date,status,owner,due,events,late:!!due&&due<cut&&status!=="已销号",prior:""});
  }
  return rows;
 }
 function riskCases(db){
  return [...manualCases(db),...(db.settings.intake||[]).filter(t=>t.risk),...(db.settings.collaboration||[]).filter(t=>t.signal)];
 }
 function riskDetails(db,today,targets){
  const projects=new Map(db.直投项目管理.map(p=>[p.id,p]));
  return riskCases(db).filter(t=>!targets||(targets.has(t.target)&&(!t.kind||["企业","直投项目管理"].includes(t.kind)))).map(t=>{
   const risk=t.manual||(t.risk&&db.notes[t.target]?.重大风险事项?.find(n=>n.id===t.risk));
   const approval=t.manual&&db.notes.daily?.find(j=>j.objectId===t.target&&j.entryId===t.risk&&j.sub==="重大风险事项"&&j.stage==="审批通过");
   const flow=t.remedy||{};
   const status=flow.status||(t.closed||t.status==="已完成"?"已销号":t.signal?"整改中":"待分派");
   const due=flow.due||(t.signal?t.due:"")||"";
   const source=t.manual?["手工登记",risk.发生日期]:t.risk?["财报",t.period]:[t.governance?"治理决议":"预警",t.date];
   return {id:t.id,target:t.target,risk:t.risk,name:t.name||projects.get(t.target)?.项目名称||"原项目",
    text:risk?.风险内容||t.text||t.period||"请核对原始档案",level:risk?.风险级别,source:source.filter(Boolean).join(" · "),
    status,due,late:!!due&&due<today&&status!=="已销号",owner:flow.owner||t.assignee||"",events:flow.events||[],
    governance:t.governance,salesTask:t.sales?t:null,approval,manual:!!t.manual,prior:t.result||risk?.整改结果};
  });
 }
 const flowTypes=["投资付款","退出回款","现金分红"];
 function projectFlows(db,t,rows,today){
  check(t.kind==="子基金"&&!t.exchange&&db.自管基金.some(f=>f.id===t.target),"仅自管基金可报送本机构流水");
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=300,"每期可报送 1 至 300 笔流水");
  const end=calendar(t.period,0).open,start=calendar(quarterCode(quarterNo(t.period)-1),0).open;
  check(today>=end,"季度尚未结束");
  const refs=new Set();
  for(const task of db.settings.intake||[]){
   if(task.id===t.id||task.target!==t.target||!["待审核","已完成"].includes(task.status))continue;
   for(const flow of task.submissions?.at(-1)?.flows||[])if(flow.ref)refs.add(flow.ref);
  }
  return rows.map((r,i)=>{
   const line="第 "+(i+1)+" 笔";
   check(typeof r.date==="string"&&/^\d{4}-\d\d-\d\d$/.test(r.date)&&r.date>=start&&r.date<end&&Number.isFinite(Date.parse(r.date))&&shift(r.date,0)===r.date,line+"日期须在报送季度内");
   check(flowTypes.includes(r.type),line+"类型无效");
   const ref=typeof r.ref==="string"?r.ref.trim().toUpperCase():"";
   check(ref&&ref.length<=100&&!refs.has(ref)&&!/[\x00-\x1f]/.test(ref),line+"凭证编号缺失或重复");
   refs.add(ref);
   check(typeof r.amount==="string"&&/^(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(r.amount)&&+r.amount>0,line+"金额须大于零，万元最多六位小数");
   const matches=db.直投项目管理.filter(p=>p.id===r.project);
   const links=(db.notes[t.target]?.已投项目信息||[]).filter(n=>n.关联档案===r.project&&n.生效日期&&n.生效日期<=r.date&&
    (r.type!=="投资付款"||!n.失效日期||r.date<n.失效日期));
   check(matches.length===1&&links.length>0,line+"缺少有效的本基金投资关系");
   const p=matches[0],name=String(p.企业全称||p.项目名称||"").trim(),code=String(p.统一社会信用代码||"").trim().toUpperCase();
   check(name&&name.length<=150&&!/[\x00-\x1f]/.test(name)&&(!code||/^[A-Z0-9]{18}$/.test(code)),line+"请核对企业名称及信用代码");
   return {project:p.id,name,code,date:r.date,type:r.type,amount:r.amount,ref};
  });
 }
 function flowTotals(rows){
  const sums=flowTypes.map(()=>0n);
  for(const x of rows){
   const [a,b=""]=x.amount.split(".");
   sums[flowTypes.indexOf(x.type)]+=BigInt(a+b.padEnd(6,"0"));
  }
  const show=n=>(n<0n?"-":"")+(n<0n?-n:n).toString().padStart(7,"0").replace(/(\d{6})$/,".$1").replace(/\.?0+$/,"");
  return [...sums,sums[1]+sums[2]-sums[0]].map(show);
 }
 // A percentage revision does not create another investment or duplicate its cost.
 const shareKey="权益比例（%）";
 const changeTypes=["融资稀释","份额调整","部分转让","协议调整","登记更正","追加投资"];
 const validRate=v=>/^\d{1,3}(?:\.\d{1,10})?$/.test(String(v))&&+v>0&&+v<=100;
 const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&shift(v,0)===v;
 function equityAt(link,cut){
  const events=link.权益变更;
  if(!events?.length)return link[shareKey];
  let rate=link[shareKey],next="9999-12-31",result=rate;
  for(let i=events.length-1;i>=0;i--){
   const e=events[i];
   if(!validDate(e.date)||e.date>=next||e.date<=link.生效日期||!validRate(e.before)||!validRate(e.after)||+rate!==+e.after)return null;
   if(cut<e.date)result=e.before;
   rate=e.before;next=e.date;
  }
  return result;
 }
 const invested="累计已投金额（万元）";
 function investedAt(link,cut){
  let cost=link[invested];
  if(link.历史成本受限)return null;
  for(const e of (link.权益变更||[]).slice().reverse()){
   if(e.date<=cut)break;
   if(e.type==="追加投资"){
    if(+cost!==+e.costAfter||!(+e.costBefore>=0))return null;
    cost=e.costBefore;
   }
  }
  return cost;
 }
 function costAt(link,cut){
  const cost=investedAt(link,cut);
  const sales=(link.权益变更||[]).filter(e=>e.date<=cut&&e.released!=null);
  if(sales.length){
   const micro=v=>{const [x,y=""]=String(v).split(".");return BigInt(x+y.padEnd(6,"0"))};
   if(![cost,...sales.map(e=>e.released)].every(v=>/^\d+(\.\d{1,6})?$/.test(String(v))))return null;
   const net=sales.reduce((s,e)=>s-micro(e.released),micro(cost));
   if(net<0n)return null;
   return String(net/1000000n)+"."+String(net%1000000n).padStart(6,"0");
  }
  return cost;
 }
 const currencies=["CNY","USD","HKD","EUR","JPY","GBP","SGD","CHF","AUD","CAD"];
 function convertRound(b){
  const currency=b.currency||"CNY",original=String(b.amount??"").trim(),rate=String(b.fxRate??(currency==="CNY"?"1":"")).trim();
  check(currencies.includes(currency)&&/^\d{1,10}(?:\.\d{1,6})?$/.test(original)&&+original>0,"请填写正数原币金额（万，最多六位小数）");
  check(/^\d{1,6}(?:\.\d{1,8})?$/.test(rate)&&+rate>0&&(currency!=="CNY"||+rate===1),"请填写每单位原币折合的人民币汇率，人民币汇率为 1");
  const units=(v,n)=>BigInt(v.split(".")[0]+(v.split(".")[1]||"").padEnd(n,"0"));
  const rmb=(units(original,6)*units(rate,8)+50000000n)/100000000n;
  check(rmb>0n,"人民币折算结果不足一分");
  const converted=String(rmb/1000000n)+"."+String(rmb%1000000n).padStart(6,"0");
  return {currency,foreignAmount:original,fxRate:rate,amount:currency==="CNY"?original:converted};
 }
 function addRound(link,b,entry){
  const fx=convertRound(b);
  const before=String(link[invested]),amount=fx.amount,round=String(b.round??"").trim();
  const valid=v=>/^\d{1,10}(?:\.\d{1,6})?$/.test(v);
  check(valid(before)&&valid(amount)&&+amount>0,"请核对已投成本、追加金额（万元，最多六位小数）");
  check(round&&round.length<=40,"请填写投资轮次");
  check(!link.权益变更?.some(e=>e.type==="追加投资"&&e.basis===entry.basis),"追加投资凭证已登记");
  const micro=v=>BigInt(v.split(".")[0])*1000000n+BigInt((v.split(".")[1]||"").padEnd(6,"0"));
  const sum=micro(before)+micro(amount);
  const after=String(sum/1000000n)+"."+String(sum%1000000n).padStart(6,"0");
  check(valid(after),"追加后超出金额范围");
  Object.assign(entry,{round,...fx,costBefore:before,costAfter:after});
  link[invested]=after;
 }
 function changeEquity(link,b,actor,today){
  check(link?.关联档案&&validDate(link.生效日期),"请先关联档案并补齐持有生效日");
  const before=link[shareKey],after=String(b.after??"").trim();
  check(validRate(before)&&equityAt(link,today)!=null,"请核对原登记比例和变更记录，不能使用实缴估算值");
  const last=link.权益变更?.at(-1)?.date||link.生效日期;
  check(validDate(b.date)&&b.date>last&&b.date<=today&&(!link.失效日期||b.date<link.失效日期),"生效日须晚于 "+last+"，在持有期内且不晚于今天");
  check(validRate(after)&&(b.type==="追加投资"||+after!==+before),"新比例须大于 0 且不超过 100%，并与原比例不同。完全退出请登记失效日期");
  check(changeTypes.includes(b.type),"请选择权益变更类型");
  if(["融资稀释","部分转让"].includes(b.type))check(+after<+before,"稀释或转让后的比例应低于原比例");
  const basis=String(b.basis??"").trim();
  check(basis&&basis.length<=200,"请填写变更依据，最多 200 字");
  const entry={date:b.date,type:b.type,before,after,basis,actor,recorded:today};
  if(b.type==="追加投资")addRound(link,b,entry);
  if(b.type==="部分转让"&&link[invested]!=null){
   const basisCost=String(costAt(link,b.date));
   check(/^\d+(\.\d{1,6})?$/.test(basisCost),"请先核对在投成本");
   const units=(v,d)=>{const [a,b=""]=String(v).split(".");return BigInt(a+b.padEnd(d,"0"))};
   const start=units(before,10),sold=start-units(after,10);
   const released=(units(basisCost,6)*sold+start/2n)/start;
   entry.released=String(released/1000000n)+"."+String(released%1000000n).padStart(6,"0");
  }
  (link.权益变更??=[]).push(entry);
  link[shareKey]=after;
  return entry;
 }
 function positions(db,t,today){
  check(t.kind==="子基金"&&db.自管基金.some(f=>f.id===t.target)&&!t.exchange,"仅本机构自管基金可附持仓");
  const end=shift(calendar(t.period,0).open,-1);
  check(end<today,"季度结束后才可附持仓");
  const list=[],seen=new Set();
  const valid=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&shift(s,0)===s;
  for(const link of db.notes[t.target]?.已投项目信息||[]){
   check(valid(link.生效日期)&&(!link.失效日期||(valid(link.失效日期)&&link.失效日期>link.生效日期)),"请先核对投资关系的生效与失效日期");
   if(link.生效日期>end||link.失效日期&&link.失效日期<=end)continue;
   const match=db.直投项目管理.filter(p=>p.id===link.关联档案);
   check(match.length===1,"请先关联唯一的底层项目档案");
   const p=match[0],name=String(p.企业全称||p.项目名称||"").trim(),code=String(p.统一社会信用代码||"").trim().toUpperCase();
   check(name&&name.length<=150&&!/[\x00-\x1f]/.test(name)&&(!code||/^[0-9A-Z]{18}$/.test(code)),"请核对企业名称和统一社会信用代码");
   check(!seen.has(code||name),"同一企业存在重复持仓，请核对");
   seen.add(code||name);
   const amount=(k,max)=>{
    const s=String((k===shareKey?equityAt(link,end):investedAt(link,end))??"").trim();
    check(/^\d+(\.\d{1,10})?$/.test(s)&&s.length<=24&&+s<=max,"请核对 "+name+" 的"+k);
    return s;
   };
   list.push({name,code,cost:amount("累计已投金额（万元）",1e12),share:amount("权益比例（%）",100)});
  }
  check(list.length<=500,"可附最多 500 家季末直投企业");
  return list;
 }
 // An omitted schedule is not a zero balance. Only compare approved, booked periods.
 function positionBase(db,t){
  const period=quarterCode(quarterNo(t.period)-1);
  const tasks=(db.settings.intake||[]).filter(r=>r.kind==="子基金"&&r.target===t.target&&r.period===period&&r.status!=="已取消");
  const old=tasks[0],v=old?.submissions?.at(-1);
  if(tasks.length!==1||old.status!=="已完成"||!v?.approved||!Array.isArray(v.positions))return null;
  if((old.exchange?.link||"")!==(t.exchange?.link||""))return null;
  const entries=(db.notes[t.target]?.基金估值||[]).filter(r=>sameQuarter(r.定期估值季度,period));
  if(entries.length!==1||entries[0].任务编号!==old.id||!old.values?.["期末净资产（万元）"])return null;
  if(!fields("子基金").every(k=>[entries[0],v.values].every(x=>(x?.[k]??"")===(old.values[k]??""))))return null;
  return {period,id:old.id,rows:v.positions};
 }
 // Decimal strings in the position protocol allow ten fractional digits.
 const units=v=>{
  const [whole,decimal=""]=String(v).split(".");
  return BigInt(whole+decimal.padEnd(10,"0"));
 };
 const formatUnits=n=>{
  const s=(n<0n?-n:n).toString().padStart(11,"0");
  return (n<0n?"-":"")+s.slice(0,-10)+(s.endsWith("0000000000")?"":"."+s.slice(-10).replace(/0+$/,""));
 };
 function deltaPositions(before,after){
  if(!Array.isArray(after))return {state:"未披露",rows:[]};
  const prior=Array.isArray(before),key=x=>x.code?"code:"+x.code:"name:"+x.name;
  const old=new Map((before||[]).map(x=>[key(x),x])),now=new Map(after.map(x=>[key(x),x]));
  const sum=list=>list.reduce((s,x)=>s+units(x.cost),0n);
  let entered=0n,left=0n,adjusted=0n;
  const rows=[...new Set([...now.keys(),...old.keys()])].map(k=>{
   const a=old.get(k),b=now.get(k),diff=units(b?.cost||0)-units(a?.cost||0),tags=[];
   if(!prior)tags.push("本期披露");
   else if(!a){tags.push("新增");entered+=diff}
   else if(!b){tags.push("移出");left-=diff}
   else{
    if(diff!==0n)tags.push(diff>0n?"已投增加":"已投减少");
    if(units(a.share)!==units(b.share))tags.push("权益变化");
    if(a.name!==b.name)tags.push("更名");
    adjusted+=diff;
   }
   return {a,b,label:tags.join("、")||"不变",delta:prior?formatUnits(diff):null,byName:!(b||a).code};
  });
  const changes=rows.filter(r=>r.label!=="不变").length;
  const state=!after.length?"已确认空仓":!prior?"无上季可比持仓":changes?"持仓有变化":"持仓无变化";
  return {state,rows,changes:prior?changes:null,opening:prior?formatUnits(sum(before)):null,entered:prior?formatUnits(entered):null,
   adjusted:prior?formatUnits(adjusted):null,left:prior?formatUnits(left):null,closing:formatUnits(sum(after))};
 }
 function positionAudit(db,t,today){
  const rows=positions(db,t,today),base=positionBase(db,t);
  const delta=deltaPositions(base?.rows,rows);
  return {rows,base,delta};
 }
 function approveBasis(db,t,today){
  const v=t.submissions?.at(-1);
  if(!v||t.kind!=="子基金"||t.exchange)return;
  if(v.positionCheck){
   const a=positionAudit(db,t,today);
   check(JSON.stringify(a.rows)===JSON.stringify(v.positions)&&JSON.stringify(a.base)===JSON.stringify(v.positionCheck.base),
    "季末持仓或上季底稿已变化，请退回后重新确认");
  }
  if(v.flows?.length)check(JSON.stringify(projectFlows(db,t,v.flows,today))===JSON.stringify(v.flows),"流水关联档案已变化，请退回核实");
 }
 function apply(db,b,user,today,id){
  if(b.action.startsWith("liq"))return (typeof module!=="undefined"&&module.exports?require("./liquidation.js"):liquidation).apply(db,b,user,today,id);
  if(b.action.startsWith("cap"))return (typeof module!=="undefined"&&module.exports?require("./capital.js"):capitalBook).apply(db,b,user,today,id);
  if(b.action==="equityChange"){
   check(["管理员","经办人"].includes(user.role),"无权益登记权限");
   const fund=[...db.自管基金,...db.参股基金].find(x=>x.id===b.owner);
   check(fund&&["已投子基金信息","已投项目信息"].includes(b.section),"出资主体或分类无效");
   const notes=db.notes[b.owner],n=notes?.[b.section]?.find(x=>x.id===b.id);
   const direct=b.section==="已投项目信息";
   const target=(direct?db.直投项目管理:[...db.自管基金,...db.参股基金]).find(x=>x.id===n?.关联档案);
   check(target&&String(n[shareKey])===String(b.prior),"投资关系已变化，请刷新核对");
   check(direct||b.type!=="追加投资","仅直投项目可登记追加投资");
   const e=changeEquity(n,b,user.name,today);
   if(e.amount&&fund.已投资金额!=null&&Number.isFinite(+fund.已投资金额))fund.已投资金额=Number((+fund.已投资金额+Number(e.amount)).toFixed(6));
   (notes.变更记录??=[]).unshift({操作:[target.项目名称||target.基金名称,e.type,e.before+"% → "+e.after+"%",e.date].join(" · "),填写人:user.name,填写时间:today});
   return
  }
  if(b.action.startsWith("gov"))return (typeof module!=="undefined"&&module.exports?require("./governance.js"):governanceCore).apply(db,b,user,today,id);
  if(b.action.startsWith("deal"))return (typeof module!=="undefined"&&module.exports?require("./deal-core.js"):dealCore).apply(db,b,user,today,id);
  if(b.action.startsWith("source"))return (typeof module!=="undefined"&&module.exports?require("./sourcing-core.js"):sourcingCore).apply(db,b,user,today,id);
  if(b.action==="indicatorSave")return configure(db,b,user,today,id);
  if(["salesRule","salesTick"].includes(b.action))return salesAction(db,b,user,today,id);
  if(["stageFieldSave","stageFieldToggle"].includes(b.action)){
   const engine=typeof require==="function"&&typeof module!=="undefined"?require("./custom-fields.js"):customFields;
   return engine.stageConfigure(db,b,user,today,id);
  }
  if(["fieldSave","fieldToggle"].includes(b.action)){
   const engine=typeof require==="function"&&typeof module!=="undefined"?require("./custom-fields.js"):customFields;
   return engine.configure(db,b,user,today,id);
  }
  if(["clCreate","clSubmit","clReturn","clReview"].includes(b.action)){
   const engine=typeof require==="function"&&typeof module!=="undefined"?require("./clauses.js"):clauseBook;
   return engine.apply(db,b,user,today,id);
  }
  if(["raiseNew","raiseFollow","raiseStop","raiseConvert","raiseAmend","raiseReview"].includes(b.action)){
   const engine=typeof require==="function"&&typeof module!=="undefined"?require("./fundraising.js"):fundraising;
   return engine.apply(db,b,user,today,id);
  }
  if(["impactFile","impactTarget","impactApprove","impactReject"].includes(b.action)){
   const engine=typeof require==="function"&&typeof module!=="undefined"?require("./policy.js"):policyDesk;
   return engine.apply(db,b,user,today,id);
  }
  if(["distribution","lpTransfer","lpReview","lpRevoke"].includes(b.action)){
   const engine=typeof require==="function"&&typeof module!=="undefined"?require("./waterfall.js"):waterfall;
   return engine.apply(db,b,user,today,id);
  }
  if(["resAdd","resAssign","resSubmit","resReturn","resAccept","convene","vote","withdraw","extend","ddCreate","ddAssign","ddSubmit","ddApprove","ddReturn"].includes(b.action)){
   const engine=typeof require==="function"&&typeof module!=="undefined"?require("./committee.js"):committee;
   return engine.apply(db,b,user,today,id);
  }
  const tasks=db.settings.intake??=[],actor=user.name,admin=user.role==="管理员",writer=admin||user.role==="经办人";
  const action=b.action;
  const log=(t,label)=>t.history.push({date:today,actor,label});
  if(["cycleTick","cycleCreate","cyclePause","cycleResume"].includes(action))return planAction(db,b,user,today,id);
  if(["riskAssign","riskSubmit","riskReturn","riskApprove"].includes(action)){
   const t=tasks.find(x=>x.id===b.id&&x.risk)||manualCases(db).find(x=>x.id===b.id);
   const item=t||(db.settings.collaboration||[]).find(x=>x.id===b.id&&x.signal);
   check(item&&!item.closed&&(!t||t.status==="整改中"),"风险不存在或已销号");
   const risk=t&&!t.manual&&db.notes[t.target]?.重大风险事项?.find(x=>x.id===t.risk&&x.任务编号===t.id);
   check(!t||t.manual||risk,"风险档案缺失，请核对项目记录");
   const valid=(s,max)=>typeof s==="string"&&s.trim()&&s.length<=max;
   const flow=item.remedy??={owner:t?"":item.assignee,due:t?"":item.due,status:t?"待分派":"整改中",events:[]};
   const event={actor,date:today,action};
   if(action==="riskAssign"){
    check(writer&&flow.status!=="待复核","只有经办人或管理员可分派尚未提交的整改");
    check(user.local?b.owner===actor:user.people?.includes(b.owner),"请选择有效整改负责人");
    check(/^20\d\d-\d\d-\d\d$/.test(b.due)&&Number.isFinite(Date.parse(b.due))&&new Date(b.due).toISOString().slice(0,10)===b.due&&b.due>=today,"请填写有效整改期限");
    check(valid(b.reason,500),"请填写整改要求或调整原因");
    Object.assign(event,{owner:b.owner,due:b.due,reason:b.reason.trim(),previousOwner:flow.owner,previousDue:flow.due});
    Object.assign(flow,{owner:b.owner,due:b.due,status:"整改中"});
    if(!t)Object.assign(item,{assignee:b.owner,due:b.due});
    if(risk)Object.assign(risk,{整改负责人:b.owner,整改期限:b.due,状态:"整改中"});
   }else if(action==="riskSubmit"){
    check((user.local||flow.owner===actor)&&flow.owner&&["整改中","已退回"].includes(flow.status),"仅当前负责人可提交整改");
    check(valid(b.reason,1000)&&valid(b.evidence,500),"请填写整改措施和可核验的凭证编号或依据");
    if(item.governance)check(b.files?.length===1&&b.files[0].size>0,"会议决议整改必须上传附件");
    if(item.sales)event.sales=refreshSales(db,item,today);
    Object.assign(event,{reason:b.reason.trim(),evidence:b.evidence.trim(),files:b.files||[]});
    for(const f of event.files){
     const n=db.notes[item.target]??={};
     (n.文档资料??=[]).unshift({id:f.id,任务编号:item.id,文件名称:f.name,类别:"风险整改",附件类型:f.name.split(".").pop().toUpperCase(),上传人:actor,上传时间:today});
    }
    flow.status="待复核";
    if(risk)risk.状态="整改待复核";
   }else{
    const last=flow.events.at(-1);
    check(flow.status==="待复核"&&last?.action==="riskSubmit"&&(admin||user.role==="审批人")&&(user.local||actor!==last.actor),"须由另一位审批人或管理员复核");
    check(valid(b.reason,500),"请填写复核意见");
    event.reason=b.reason.trim();
    const ok=action==="riskApprove";
    if(ok&&item.governance)check(last.files?.length&&last.files.every(f=>db.notes[item.target]?.文档资料?.some(n=>n.id===f.id&&n.任务编号===item.id&&n.文件名称===f.name)),"请先核对整改附件");
    if(ok&&item.sales)check(JSON.stringify(last.sales)===JSON.stringify(refreshSales(db,item,today)),"提交后营收底稿有变，请退回重新核实");
    flow.status=ok?"已销号":"已退回";
    if(risk)risk.状态=ok?"已整改":"整改退回";
    if(ok){
     if(t){
      t.status="已完成";
      if(risk)Object.assign(risk,{整改结果:last.reason,整改依据:last.evidence,复核人:actor,复核意见:event.reason,销号日期:today});
     }else Object.assign(item,{closed:today,result:last.reason});
    }
   }
   flow.events.push(event);
   if(t?.manual){
    t.manual.remedy=flow;
    (db.notes[t.target].变更记录??=[]).unshift({操作:"重大风险 · "+t.manual.风险内容+" · "+flow.status,填写人:actor,填写时间:today});
   }else if(t)log(t,({riskAssign:"整改分派",riskSubmit:"提交整改",riskReturn:"退回整改",riskApprove:"复核销号"})[action]+" · "+event.reason);
   return;
  }
  if(action==="projectReply"){
   const n=(db.settings.collaboration||[]).find(x=>x.id===b.id&&x.kind==="直投项目管理"&&x.target===b.target);
   check(n&&!n.signal&&db.直投项目管理.some(p=>p.id===b.target),"未找到本项目讨论");
   check(writer||(user.role==="审批人"&&n.assignee===actor),"无权回复本讨论");
   check(typeof b.text==="string"&&b.text.trim()&&b.text.length<=1500,"请填写 1 至 1500 字的回复");
   (n.replies??=[]).push({id,author:actor,date:today,text:b.text.trim()});
   return;
  }
  if(action==="comment"||action==="finish"){
   const notes=db.settings.collaboration??=[];
   const valid=(x,max)=>typeof x==="string"&&x.trim()&&x.length<=max;
   if(action==="comment"){
    check(writer&&["自管基金","参股基金","直投项目管理"].includes(b.kind)&&db[b.kind].some(x=>x.id===b.target),"无档案协作权限");
    check(valid(b.text,1500),"请填写讨论内容");
    check(b.assignee===""||(user.local?b.assignee===actor:user.people?.includes(b.assignee)),"请核对负责人");
    if(b.assignee)check(/^\d{4}-\d\d-\d\d$/.test(b.due)&&new Date(b.due).toISOString().slice(0,10)===b.due&&b.due>=today,"请填写有效的截止日期");
    if(b.signal)check(valid(b.signal,500)&&b.assignee&&!notes.some(x=>x.signal===b.signal&&x.target===b.target),"该线索已交办或负责人无效");
    let trend;
    if(b.signal&&b.signal.startsWith(b.target+"/sales-series-")){
     const match=salesScan(db,today).find(x=>x.hit&&x.signal===b.signal&&x.p.id===b.target);
     check(match&&b.kind==="直投项目管理","营收预警已变化");
     const {p,...snapshot}=match;trend=snapshot;
    }
    notes.unshift({id,...(trend?{sales:trend}:{}),signal:b.signal||"",kind:b.kind,target:b.target,text:b.text,assignee:b.assignee,due:b.assignee?b.due:"",date:today,author:actor});
   }else{
    const n=notes.find(x=>x.id===b.id);
    check(n&&!n.signal&&n.assignee===actor&&!n.closed&&valid(b.result,1000),"须由负责人填写处理结果");
    n.closed=today;n.result=b.result;
   }
   return;
  }
  if(action==="claim"||action==="recognize"||action==="decline"){
   const claims=db.settings.policyClaims??=[];
  if(action==="claim"){
    const f=[...db.自管基金,...db.参股基金].find(x=>x.id===b.fund);
    const p=db.直投项目管理.find(x=>x.id===b.project);
    check(writer&&f&&p,"请选择有效基金及项目");
    check(typeof b.amount==="number"&&Number.isFinite(b.amount)&&b.amount>0&&b.amount<1e13,"请填写有效的返投金额");
    for(const v of [b.region,b.evidence,b.basis])check(typeof v==="string"&&v.trim()&&v.length<=500,"请填写地区、依据及凭证编号");
    check(!claims.some(x=>x.evidence===b.evidence.trim()&&x.status!=="已退回"),"该凭证已有申报，请核对重复认定");
    claims.unshift({id,fund:f.id,project:p.id,amount:b.amount,region:b.region.trim(),evidence:b.evidence.trim(),basis:b.basis.trim(),author:actor,date:today,status:"待审核"});
   }else{
    const item=claims.find(x=>x.id===b.id);
    check(item&&item.status==="待审核"&&(admin||user.role==="审批人")&&(user.local||actor!==item.author),"须由另一位审批人或管理员复核");
    check(typeof b.reason==="string"&&b.reason.trim()&&b.reason.length<=500,"请填写认定意见");
    Object.assign(item,{status:action==="recognize"?"已认定":"已退回",reason:b.reason,reviewer:actor,reviewed:today});
   }
   return;
  }
  if(action==="create"){
   check(writer,"无下发权限");
   check(/^20\d{2}Q[1-4]$/.test(b.period)&&/^\d{4}-\d\d-\d\d$/.test(b.due)&&b.due>=today&&new Date(b.due).toISOString().slice(0,10)===b.due,"请检查季度和截止日");
   check(Array.isArray(b.targets)&&b.targets.length&&b.targets.length<=500,"请选择 1 至 500 个主体");
   for(const [i,key] of b.targets.entries()){
    const p=db.直投项目管理.find(r=>r.id===key),r=p||[...db.自管基金,...db.参股基金].find(r=>r.id===key);
    check(r,"关联档案不存在");
    check(!tasks.some(t=>t.target===key&&t.period===b.period&&t.status!=="已取消"),"同一主体的该季度任务已存在");
    check(!existing(db,key,b.period,!!p),"该主体已有同期档案，请核对原记录");
    const t={id:id+"-"+i,target:key,kind:p?"企业":"子基金",name:r.企业全称||r.项目名称||r.基金名称,manager:r.项目经理||r.基金经理||actor,period:b.period,due:b.due,status:"待填报",history:[]};
    pin(db,t);log(t,"创建任务");tasks.unshift(t);
   }
   return;
  }
  const t=tasks.find(x=>x.id===b.id);check(t,"任务不存在");
  const editable=["待填报","已退回"].includes(t.status);
  if(action==="extendFiling"){
   check(editable&&writer,"仅经办人或管理员可为待填报、已退回的任务延期");
   check(b.prior===t.due,"截止日已变化，请重新核对");
   check(typeof b.due==="string"&&validDate(b.due)&&b.due>=today&&b.due>t.due,"新截止日须晚于原截止日且不早于今天");
   check(typeof b.reason==="string"&&b.reason.trim()&&b.reason.length<=300,"请填写延期依据，最多 300 字");
   const reason=b.reason.trim(),prior=t.due;
   (t.extensions??=[]).push({prior,due:b.due,actor,date:today,reason});
   t.due=b.due;delete t.alertDate;
   log(t,"填报延期 · "+prior+" → "+t.due+" · "+reason);
   return;
  }
  if(action==="submit"){
   check(editable&&(writer||user.role==="外部填报"),"当前任务不可填报");
   if(!t.submissions && t.values)t.submissions=[{actor:t.submitter,values:t.values,reason:t.reason,files:[]}];
   t.values=taskValues(t,b.values);t.status="待审核";t.submitter=actor;
   delete t.reason;delete t.corrections;
   t.files=b.files||[];
   const submission={date:today,actor,values:t.values,files:t.files};
   if(b.flows!==undefined){
    check(writer,"仅内部成员可附流水");
    submission.flows=projectFlows(db,t,b.flows,today);
   }
   if(b.attachPositions===true){
    check(writer,"仅内部人员可附持仓");
    const a=positionAudit(db,t,today);
    if(b.positionState!==undefined||!a.rows.length)check(b.positionState===a.delta.state,"请确认本季持仓状态后提交");
    const reason=b.positionReason??"";
    check(typeof reason==="string"&&reason.length<=500,"持仓说明最多 500 字");
    submission.positions=a.rows;
    submission.positionCheck={base:structuredClone(a.base),state:a.delta.state,reason:reason.trim()};
   }
   (t.submissions??=[]).push(submission);
  }else if(action==="remind"||action==="cancel"){
   check(editable&&writer,"当前任务不可操作");
   if(action==="cancel")t.status="已取消";else t.reminded=today;
  }else{
   check(t.status==="待审核"&&(admin||user.role==="审批人")&&(user.local||t.submitter!==actor),"需由其他审批人或管理员审核");
   if(action==="reject"){
    const comments=corrections(t,b);
    check(typeof b.reason==="string"&&b.reason.length<=500&&(b.reason.trim()||comments.length),"请填写退回原因或标注需补正的字段");
    const reason=b.reason.trim()||"请按标注逐项补正";
    if(comments.length)t.corrections=comments;
    if(t.submissions?.length)Object.assign(t.submissions.at(-1),{reason,corrections:comments,reviewer:actor,reviewDate:today});
    t.reason=reason;t.status="已退回";
   }else{
    check(action==="approve","操作无效");
    approveBasis(db,t,today);
    if(t.kind==="子基金"&&t.submissions?.length&&b.positionReview!==undefined){
     check(typeof b.positionReview==="string"&&b.positionReview.length<=500,"复核意见最多 500 字");
     if(b.positionReview.trim())t.submissions.at(-1).positionReview=b.positionReview.trim();
    }
    const company=t.kind==="企业",v=Object.fromEntries(Object.entries(t.values).filter(([k])=>!k.startsWith("kpi_"))),year=t.period.slice(0,4),term=qName(t.period).split(" ")[1];
    check((company?db.直投项目管理:[...db.自管基金,...db.参股基金]).some(r=>r.id===t.target),"主体档案已删除");
    const n=db.notes[t.target]??={},entry={id,任务编号:t.id,填写人:t.submitter,填写时间:today,...v,files:t.files||[]};
    if(t.indicators?.items.length)entry.经营指标=snapshot(t);
    for(const file of entry.files)(n.文档资料??=[]).unshift({id:file.id,任务编号:t.id,文件名称:file.name,类别:"季度报送",附件类型:file.name.split(".").pop().toUpperCase(),上传人:t.submitter,上传时间:t.submissions.at(-1).date});
    if(t.submissions?.length)Object.assign(t.submissions.at(-1),{approved:true,reviewer:actor,reviewDate:today});
    t.status="已完成";t.reviewer=actor;
    if(company){
     const list=n.财务情况??=[];
     check(!list.some(r=>String(r.年度)===year&&r.期间===term&&r.报表类型==="季度报表"),"已有同期财报，请核对原记录，不能重复入账");
     list.unshift({...entry,就业人数:v.从业人数??"",缴纳税费:v.本年累计纳税额??"",报表类型:"季度报表",报表期间:qName(t.period),年度:year,期间:term,币种:"人民币",所有者权益:String(v.总资产-v.总负债),资产负债率:+v.总资产?String(100*v.总负债/v.总资产):""});
     const flags=[];
     if(+v.本年累计净利润<0)flags.push("累计净利润为负");
     if(+v.总负债>+v.总资产)flags.push("负债超过资产");
     if(flags.length){
      t.risk=id+"-risk";t.status="整改中";
      (n.重大风险事项??=[]).unshift({id:t.risk,风险级别:+v.总负债>+v.总资产?"高":"中",风险类型:"财务",发生日期:today,创建人:actor,创建日期:today,风险内容:t.period+" · "+flags.join("、"),状态:"待整改",任务编号:t.id});
     }
    }else{
     const list=n.基金估值??=[];
     const q=t.period[5],match=x=>String(x||"").replace(/\s|年|第|季度|季|Q|[-/]/g,"").replace(/[一二三四]/g,k=>"一二三四".indexOf(k)+1)===year+q;
     check(!list.some(r=>match(r.定期估值季度))&&!(n.定期报告||[]).some(r=>match(String(r.报告年度)+r.报告季度)),"已有同期估值或定期报告，不能重复入账");
     list.unshift({...entry,定期估值季度:t.period});
     (n.定期报告??=[]).unshift({id:id+"-doc",报告年度:year,报告季度:term,报告分类:"季报",上传日期:today,报告名称:t.name+" "+t.period,任务编号:t.id,files:entry.files});
    }
    (n.变更记录??=[]).unshift({操作:t.period+" 报送审核入账",填写人:actor,填写时间:today});
   }
  }
  log(t,({submit:"提交",approve:"审核入账",reject:"退回",remind:"登记催办",cancel:"取消"})[action]+(action==="reject"?" · "+t.reason:""));
 }
 async function evidence(file){
  if(!file)return;
  if(!file.size||file.size>8388608||!/[.](pdf|xlsx|png|jpe?g)$/i.test(file.name))throw Error("请上传 8 MB 以内的 PDF、XLSX、PNG 或 JPG 原件");
  const base64=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result.split(",")[1]);
   reader.onerror=()=>reject(Error("无法读取原件"));
   reader.readAsDataURL(file);
  });
  return {name:file.name,base64};
 }
 return {positionBase,positionAudit,deltaPositions,taskValues,schemaFor,snapshot,existing,riskAt,investedAt,costAt,currencies,convertRound,changeTypes,equityAt,changeEquity,flowTypes,flowTotals,projectFlows,positions,managed,refreshSales,salesScan,salesTrend,manualId,approvedRisk,riskState,openRisk,riskCases,riskDetails,fields,apply,parse,qName,evidence,calendar,alertFor,quarterCode,quarterNo};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=intakeCore;
