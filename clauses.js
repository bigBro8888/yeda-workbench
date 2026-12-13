"use strict";
const clauseBook=(()=>{
 const kinds=["业绩承诺","回购安排","信息披露","股权限制","优先权","其他约定"];
 const metrics=["本年累计营业收入","本年累计净利润","总资产","总负债","货币资金"];
 const valid=v=>typeof v==="string"&&/^20\d\d-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 const num=v=>["number","string"].includes(typeof v)&&String(v).trim()!==""&&Number.isFinite(+v)?+v:null;
 const fmt=v=>v==null?"—":v.toLocaleString("zh-CN",{maximumFractionDigits:6});
 const all=(db,project)=>(db.settings.clauses||[]).filter(t=>!project||t.project===project);
 function period(row){
  if(!/^20\d\d$/.test(row.年度))return "";
  if(row.报表类型==="年度报表")return row.年度+"年度";
  const match=String(row.期间).match(/^(?:第|Q)?([一二三四1234])(?:季度|季)?$/);
  return match&&row.报表类型==="季度报表"?row.年度+"Q"+("一二三四1234".indexOf(match[1])%4+1):"";
 }
 function measure(db,t){
  if(!t.metric)return {label:"人工核查"};
  const rows=(db.notes[t.project]?.财务情况||[]).filter(r=>period(r)===t.period);
  if(rows.length!==1)return {gap:true,label:rows.length?"多份财报待核":"缺少对应财报"};
  const row=rows[0];
  if(row.币种!=="人民币")return {gap:true,label:"币种不符或缺失"};
  const value=num(row[t.metric]);
  if(value==null)return {gap:true,label:"指标缺失或无效"};
  const miss=t.op==="≥"?value<t.target:value>t.target;
  const difference=Math.abs(value-t.target);
  const gap=miss?" · "+(t.op==="≥"?"低于下限":"超过上限")+(difference<0.000001?"不足 0.000001":fmt(difference))+" 万元":"";
  return {value,miss,row:row.id,label:(miss?"未达约定":"达到约定")+" · "+fmt(value)+" 万元"+gap};
 }
 const same=(a,b)=>a&&b&&a.row===b.row&&a.value===b.value&&a.gap===b.gap&&a.miss===b.miss&&(!a.gap||a.label===b.label);
 function inspect(db,t,today){
  const result=measure(db,t),last=t.events.at(-1);
  const stale=!!t.metric&&last.action==="clAccept"&&!same(last.result,result);
  const status=last.action==="clWaive"?"已豁免":stale?"底稿变化待核":({clAccept:"已完成",clSubmit:"待复核",clReturn:"已退回",clFlag:"待处置"})[last.action]||"待核查";
  const delta=Math.round((Date.parse(t.due)-Date.parse(today))/86400000);
  const closed=["已完成","已豁免"].includes(status);
  const urgent=!closed&&(stale||status==="待处置"||result.miss||delta<=t.lead);
  return {result,status,delta,urgent,closed,escalated:!closed&&delta<0,high:urgent&&(stale||status==="待处置"||result.miss||delta<0)};
 }
 const handling=t=>t.events.filter(e=>["clFlag","clAccept"].includes(e.action)).at(-1)?.action==="clFlag";
 const rule=t=>t.metric?t.period+" · "+t.metric+" "+t.op+" "+fmt(t.target)+" 万元":"人工核查";
 function apply(db,b,user,today,id){
  const check=(v,msg)=>{if(!v)throw Error(msg)};
  const text=(v,k,max=1200)=>{check(typeof v==="string"&&v.trim()&&v.trim().length<=max,"请核对"+k);return v.trim()};
  const list=db.settings.clauses??=[],create=b.action==="clCreate";
  let t=create?null:list.find(x=>x.id===b.id);
  const project=create?b.project:t?.project;
  check(db.直投项目管理.some(p=>p.id===project),"关联项目不存在");
  const event={id,action:b.action,actor:user.name,date:today};
  const notes=db.notes[project]??={};
  if(create){
   check(["管理员","经办人"].includes(user.role),"无权登记条款");
   check(user.local?b.owner===user.name:user.people?.includes(b.owner),"无效条款责任人");
   check(kinds.includes(b.kind)&&valid(b.due)&&Number.isInteger(b.lead)&&b.lead>=0&&b.lead<=365,"请核对类型、截止日或提前提醒天数");
   const contract=b.contract?(notes.协议签订||[]).find(r=>r.id===b.contract&&r.合同名称):null;
   check(!b.contract||contract,"请选择本项目的合同");
   const name=text(contract?.合同名称||b.name,"协议名称",150),title=text(b.title,"条款内容",400);
   check(!list.some(x=>x.project===project&&x.name===name&&x.title===title&&x.due===b.due),"已有同一协议、内容和期限的条款");
    if(b.supervisor)check(user.local?b.supervisor==="模拟督办员":user.people?.includes(b.supervisor)&&b.supervisor!==b.owner,"请选择其他成员督办");
    t={id,project,supervisor:b.supervisor||"",initialDue:b.due,kind:b.kind,contract:contract?.id||"",name,title,due:b.due,lead:b.lead,owner:b.owner,events:[]};
   if(b.metric){
    check(metrics.includes(b.metric)&&["≥","≤"].includes(b.op)&&num(b.target)!=null&&/^-?\d{1,10}(\.\d{1,6})?$/.test(String(b.target)),"请核对财务指标和约定金额");
    check(/^20\d\d(年度|Q[1-4])$/.test(b.period),"请核对考核期间");
    const cut=b.period.slice(0,4)+(["-12-31","-03-31","-06-30","-09-30","-12-31"][+b.period.at(-1)||0]);
    check(cut<=b.due,"核查截止日不能早于考核期末");
    Object.assign(t,{metric:b.metric,period:b.period,op:b.op,target:+b.target,cut});
   }
   list.unshift(t);
  }else{
   const {status,result,closed}=inspect(db,t,today);
   check(!closed,"该条款已完成或豁免");
   event.comment=text(b.comment,"核查说明或复核意见");
   event.result=result;
   if(b.action==="clSubmit"){
    check(t.owner===user.name&&status!=="待复核","仅负责人可提交待办");
    check(["履约确认","异常上报","处置完成","申请延期","申请豁免"].includes(b.outcome),"请选择核查结论");
    if(b.outcome==="申请延期"){
     check(valid(b.newDue)&&b.newDue>t.due&&b.newDue>today,"新期限须晚于原截止日和今天");
     event.from=t.due;event.to=b.newDue;
    }else if(b.outcome==="申请豁免"){
     event.from=t.due;
    }else if(b.outcome!=="异常上报"){
     check(!result.gap&&(!t.metric||today>=t.cut),"请先补齐已结束期间的有效底稿");
     check(!result.miss||b.outcome==="处置完成","未达约定须先上报异常并跟踪处置");
     check(handling(t)===(b.outcome==="处置完成"),"请核对异常处置阶段");
    }
    event.outcome=b.outcome;
    event.basis=text(b.basis,"证明材料或处置依据");
    if(b.file){
     const file=(notes.文档资料||[]).find(r=>r.id===b.file&&r.文件名称);
     check(file,"只能关联本项目材料");
     event.file=file.id;event.fileName=file.文件名称;
    }
   }else{
    const prior=t.events.at(-1);
    check(["clReview","clReturn"].includes(b.action)&&status==="待复核"&&prior.id===b.submission,"该核查版本已变化");
    check(["管理员","审批人"].includes(user.role)&&(user.local||user.name!==prior.actor),"请由其他审批成员复核");
    if(user.local)event.actor="模拟复核员";
    if(b.action==="clReview"){
     check(same(prior.result,result),"财务依据已变化，请退回重新核查");
     if(prior.file)check((notes.文档资料||[]).some(r=>r.id===prior.file&&r.文件名称===prior.fileName),"附件已变化，请退回补充");
     event.submission=prior.id;
     if(prior.outcome==="申请延期"){
      check(prior.from===t.due&&valid(prior.to)&&prior.to>today,"拟延期日期已过或原期限变化，请退回重新申请");
      check(!list.some(x=>x!==t&&x.project===project&&x.name===t.name&&x.title===t.title&&x.due===prior.to),"该期限已有相同条款，请核对");
      Object.assign(event,{action:"clExtend",from:t.due,to:prior.to});t.due=prior.to;
     }else event.action=prior.outcome==="申请豁免"?"clWaive":prior.outcome==="异常上报"?"clFlag":"clAccept";
    }
   }
  }
  t.events.push(event);
  (notes.变更记录??=[]).unshift({操作:"投资条款 · "+t.name+" · "+inspect(db,t,today).status,填写人:event.actor,填写时间:today});
 }
 function report(db,projects,today){
  const rows=projects.flatMap(p=>all(db,p.id).map(t=>{
   const a=inspect(db,t,today);
   const outcomes=t.events.filter(e=>["clExtend","clWaive","clAccept"].includes(e.action)).map(e=>{
    const submission=t.events.find(s=>s.id===e.submission);
    return [e.action==="clExtend"?e.from+" 延至 "+e.to:e.action==="clWaive"?"豁免":"完成",submission?.basis,e.actor,e.comment].filter(Boolean).join(" · ")
   });
   return [p.项目名称,t.name,t.kind,t.title,rule(t),a.result.label,t.due,t.owner,a.status+(a.escalated?" · 逾期督办":""),outcomes.join(" / ")||t.events.at(-1).comment||"—"].map(esc);
  }));
  return rows.length?'<p>投资条款核查 · 当前台账，指标取约定期间。异常处置完成后仍保留原财务对比结果。</p>'+table(["项目","协议","类型","条款","核查口径","比对","截止日","负责人","状态","处理依据及复核记录"],rows):"";
 }
 return {kinds,metrics,period,all,rule,handling,inspect,apply,report};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=clauseBook;
