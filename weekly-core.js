"use strict";
const weeklyCore=(()=>{
 const shift=(s,n)=>new Date(Date.parse(s+"T00:00:00Z")+86400000*n).toISOString().slice(0,10);
 const lastSunday=date=>shift(date,-(new Date(date+"T00:00:00Z").getUTCDay()||7));
 function compile(data,end,limited=false,manager=""){
  const start=shift(end,-6),prior=shift(start,-1);
  const projects=data.直投项目管理.filter(p=>!manager||p.项目经理===manager);
  const lookup=new Map(projects.map(p=>[p.id,p])),targets=new Set(lookup.keys());
  const items=[],follows=[];
  const label=p=>({target:p.id,name:p.项目名称,manager:p.项目经理||""});
  function cases(cut){
   if(!limited){
    const core=typeof intakeCore==="undefined"?require("./intake-core.js"):intakeCore;
    return core.riskAt(data,cut,targets).filter(t=>t.status!=="待审批");
   }
   // A projected record is evidence of disclosure, never of a private assignment or deadline.
   return projects.flatMap(p=>(data.notes[p.id]?.重大风险事项||[]).filter(r=>r.发生日期&&r.发生日期<=cut)
    .map(r=>({id:r.id,target:p.id,risk:r.id,text:r.风险内容||r.风险类型||"风险事项",level:r.风险级别,date:r.发生日期,status:r.状态||"已披露"})));
  }
  const current=cases(end),last=limited?[]:cases(prior).filter(r=>r.status!=="已销号");
  const key=t=>JSON.stringify([t.target,t.id]);
  const wasOpen=new Set(last.map(key));
  for(const t of current){
   const fresh=limited?t.date>=start:!wasOpen.has(key(t));
   const closed=!limited&&t.status==="已销号";
   if(closed&&!wasOpen.has(key(t))&&!t.events.some(e=>e.action==="riskApprove"&&e.date>=start))continue;
   items.push({...label(lookup.get(t.target)),date:t.date,text:t.text,level:t.level,status:t.status,
    owner:t.owner,due:t.due,late:!!t.late,fresh,closed,section:t.risk?"重大风险事项":"项目概况"});
  }
  if(!limited)for(const p of projects){
   for(const f of data.notes[p.id]?.项目跟进||[]){
    if(f.跟进日期>=start&&f.跟进日期<=end)follows.push({...label(p),date:f.跟进日期,text:f.事项名称,next:f.下步计划,owner:f.记录人员,section:"项目跟进"});
   }
  }
  const rank=x=>x.closed?4:x.late?0:x.level==="高"?1:x.fresh?2:3;
  items.sort((a,b)=>rank(a)-rank(b)||b.date.localeCompare(a.date));
  follows.sort((a,b)=>b.date.localeCompare(a.date));
  return {start,end,limited,manager,projects:projects.length,before:last.length,items,follows};
 }
 return {lastSunday,shift,compile};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=weeklyCore;
