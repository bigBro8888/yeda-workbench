"use strict";
const governanceCore=(()=>{
 const valid=d=>typeof d==="string"&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const objects=db=>["直投项目管理","自管基金","参股基金"].flatMap(kind=>(db[kind]||[]).map(r=>({kind,r})));
 const tasks=(db,id)=>(db.settings.collaboration||[]).filter(x=>x.governance&&x.target===id);
 const terms=(db,target,today)=>(db.notes[target]?.委派人员||[]).filter(n=>["在任","审批通过"].includes(n.状态)).map(n=>{
  const history=(db.settings.govTerms||[]).filter(t=>t.target===target&&t.person===n.id);
  const last=history.at(-1),end=last?.end||n.委派结束时间;
  const delta=valid(end)?(Date.parse(end)-Date.parse(today))/86400000:null;
  const status=last?.action==="离任"?"已离任":delta===null?"待补任期":delta<0?"任期已到":delta<=60?"即将届满":"在任";
  return {n,history,end,delta,status,alert:status==="任期已到"||status==="即将届满"};
 });
 const meetings=(db,target,today)=>(db.notes[target]?.公司三会||[]).filter(m=>m.状态==="审批通过"&&m.事项标题&&valid(m.事项日期)&&m.事项日期<=today);
 function linked(db,target,sub,id){
  const matches=(section,key)=>!sub||sub===section&&id===key;
  return (db.settings.govTerms||[]).some(t=>t.target===target&&matches("委派人员",t.person))||tasks(db,target).some(t=>matches("公司三会",t.governance.meeting)||(sub==="文档资料"&&t.remedy?.events.some(e=>e.files?.some(f=>f.id===id))));
 }
 function apply(db,b,user,today,id){
  function check(v,msg){if(!v)throw Error(msg)}
  const text=(s,msg)=>{check(typeof s==="string"&&s.trim()&&s.length<=1000,msg);return s.trim()};
  check(["管理员","经办人"].includes(user.role),"无权登记治理事项");
  const target=b.target,entry=objects(db).find(x=>x.r.id===target);
  check(entry,"未找到对应档案");
  const {kind,r}=entry,name=r.项目名称||r.基金简称||r.基金名称;
  const basis=text(b.basis,"请填写核实依据或决议编号");
  if(b.action==="govTerm"){
   const row=terms(db,target,today).find(x=>x.n.id===b.person);
   check(row&&row.status!=="已离任"&&row.end===b.prior,"任期发生变化，请刷新核对");
   check(valid(b.end)&&valid(row.n.委派开始时间)&&b.end>=row.n.委派开始时间,"请核对任期起止日期");
   check(b.change==="续任"?b.end>today&&b.end>row.end:b.change==="离任"&&b.end<=today,"续任须延长任期至未来，离任日不得晚于今天");
   (db.settings.govTerms??=[]).push({id,target,person:b.person,action:b.change,prior:row.end,end:b.end,basis,actor:user.name,date:today});
   return;
  }
  check(b.action==="govTask","未知治理操作");
  const meeting=meetings(db,target,today).find(m=>m.id===b.meeting);
  check(meeting,"请选择本档案已审批通过且已召开的会议");
  const feed=b.feed&&(db.settings.watchFeed||[]).find(f=>f.project===target&&f.id===b.feed);
  check(!b.feed||feed&&valid(feed.date)&&feed.date<=meeting.事项日期,"请核对线索来源，会议不得早于事件");
  check(user.local?b.owner===user.name:user.people?.includes(b.owner),"请选择整改负责人");
  check(valid(b.due)&&b.due>=today,"整改期限不得早于今天");
  const resolution=text(b.resolution,"请填写决议内容"),instruction=text(b.text,"请填写整改要求");
  const list=db.settings.collaboration??=[],signal=target+(feed?"/feed-"+feed.id:"/gov-"+id);
  const existing=list.find(t=>t.target===target&&t.signal===signal);
  check(!existing||feed&&!existing.governance&&!existing.closed&&!existing.remedy,"该线索已交办或已关联决议");
  check(!tasks(db,target).some(t=>t.governance.meeting===meeting.id&&t.text===instruction),"同一会议已交办该项整改");
  const governance={meeting:meeting.id,title:meeting.事项标题,date:meeting.事项日期,type:meeting.事项类型,actor:user.name,verified:today,basis,resolution};
  if(feed)governance.feed={...feed};
  const task={id,kind,target,name,signal,date:today,author:user.name,text:instruction,assignee:b.owner,due:b.due,governance};
  if(existing){
   governance.initial={text:existing.text,author:existing.author,date:existing.date,due:existing.due,owner:existing.assignee};
   Object.assign(existing,{...task,id:existing.id,date:existing.date});
  }else list.unshift(task);
 }
 return {objects,tasks,terms,meetings,linked,apply};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=governanceCore;
