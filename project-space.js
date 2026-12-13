"use strict";
const projectSpace=(()=>{
 const kind="直投项目管理";
 function events(d,id){
  const rows=[],s=d.settings||{},notes=d.notes[id]||{},stages=s.stageOrders?.[kind]||projectStages;
  const add=(cat,date,title,author,status,body,action,value,task=null)=>{
   rows.push({cat,date:String(date||""),title,author,status,body,action,value,task});
  };
  for(const x of s.collaboration||[]){
   if(x.target!==id||x.kind!==kind)continue;
   const task=x.assignee&&!x.closed?{who:x.assignee,due:x.due}:null;
   const cat=x.signal?"风险":x.assignee?"交办":"讨论",op=x.signal?"inbox-resolve":"ps-thread";
   add(cat,x.date,x.text,x.author,x.closed?"已完成":x.remedy?.status||(task?"待处理":""),x.assignee?"负责人 "+x.assignee+" · 截止 "+x.due:"",op,x.id,task);
   for(const r of x.replies||[])add("讨论",r.date,r.text,r.author,"回复",x.text,op,x.id);
   if(x.closed)add(cat,x.closed,x.result||x.text,x.assignee,"已完成",x.text,op,x.id);
  }
  for(const t of s.intake||[]){
   if(t.target!==id||t.kind!=="企业")continue;
   const history=t.history?.length?t.history:[{}];
   history.forEach((h,i)=>add("报送",h.date,t.period+" · "+(h.label||"企业报送"),h.actor||t.manager,t.status,"截止 "+t.due,"inbox-view",t.id,
    i===history.length-1&&["待填报","已退回"].includes(t.status)?{who:t.manager,due:t.due}:null));
  }
  for(const t of s.diligence||[]){
   if(t.project!==id)continue;
   const history=t.history?.length?t.history:[{}];
   history.forEach((h,i)=>add("尽调",h.date,t.title,h.actor||t.owner,t.status,[( {ddCreate:"发起核查",ddAssign:"调整分工",ddSubmit:"提交复核",ddReturn:"退回",ddApprove:"完成复核"}[h.action]||t.area),h.comment].filter(Boolean).join(" · "),"dd-detail",t.id,
    i===history.length-1&&["待核查","已退回"].includes(t.status)?{who:t.owner,due:t.due}:null));
  }
  for(const m of s.committees||[])if(m.project===id)add("投委会",m.created,m.subject,m.author,m.status,"会议日期 "+m.date,"ic-view",m.id);
  for(const j of d.notes.daily||[])if(j.objectId===id&&(!j.module||j.module===kind))add("审批",j.date,j.name,j.person,j.stage,j.sub,"job",j.id);
  for(const [key,list] of Object.entries(notes)){
   if(!Array.isArray(list)||key==="台账补录")continue;
   const g=Object.keys(projectPostGroups).find(k=>projectPostGroups[k].includes(key));
   const stage=(s.customStages?.[kind]||[]).find(t=>t.name===key);
   const mode=g||stage?.phase==="在管投后"?"post":"pre";
   const cat=({文档资料:"文件",投后会议:"会议",公司三会:"会议",项目跟进:"跟进",重大风险事项:"风险",财务情况:"财务",变更记录:"变更"})[key]||"业务";
   for(const n of list){
    const date=n.会议时间||n.事项日期||n.跟进日期||n.发生日期||n.上传时间||n.填写时间||n.创建日期||n.发生时间||n.估值基准日||n.上传日期||n.融资时间||n.费用发生时间||n.时间;
    const name=n.事项名称||n.事项标题||n.会议名称||n.风险内容||n.文件名称||n.操作||n.报表期间||n.合同名称||n.项目名称||key;
    const meta=[key,n.会议结果||n.跟进类型||n.风险级别||n.类别||n.备注].filter(Boolean).join(" · ");
    const dest=g||stage||stages.includes(key)?JSON.stringify([kind,id,g||"投资流程",key,mode]):"";
    const original=key==="文档资料"&&n.id,entry=n.id&&typeof projectArchive!=="undefined"&&projectArchive.sections.includes(key);
    add(cat,date,name,n.记录人员||n.上传人||n.填写人||n.创建人||n.经办人,n.状态,meta,original?"ar-file":entry?"ar-entry":dest?"cloudGo":"",original?n.id:entry?JSON.stringify([key,n.id]):dest);
   }
  }
  return rows.sort((a,b)=>b.date.localeCompare(a.date));
 }
 const matches=(r,q)=>[r.title,r.author,r.status,r.body,r.cat,r.date,r.task?.who].join(" ").toLowerCase().includes(q.toLowerCase().trim());
 const overdue=r=>r.task?.due&&r.task.due<day();
 function list(rows){
  return rows.map(r=>'<div class="ps-event"><div class="ps-time">'+esc(r.date||"日期未登记")+'</div><div class="ps-content"><div><span class="rv-tag">'+esc(r.cat)+'</span>　'+esc(r.author||"")+'　'+esc(r.status||"")+(overdue(r)?'<b class="ps-late">已逾期</b>':"")+'</div><strong>'+esc(r.title||r.cat)+'</strong><small>'+esc(r.body||"")+'</small></div><div>'+(r.action?btn(r.action==="ps-thread"?"讨论详情":"查看来源",r.action,r.value,"link"):"")+(r.task?.who===actor()&&r.action==="ps-thread"?btn("处理","desk-resolve",r.value):"")+'</div></div>').join("")||'<div class="empty">当前条件下没有项目动态</div>';
 }
 function view(p){
  const items=events(db,p.id),tasks=items.filter(x=>x.task);
  const people=[...new Set([p.项目经理,...tasks.map(t=>t.task.who),...items.map(r=>r.author)].filter(Boolean))];
  const tab=(key,n)=>'<button type="button" data-ps-tab="'+esc(key)+'" aria-pressed="'+(key==="全部")+'">'+esc(key)+' '+n+'</button>';
  const quick=(label,g,k)=>btn(label,"cloudGo",JSON.stringify([kind,p.id,g,k,"post"]),"link");
  return panel('<div class="ps-space"><div class="bar"><h2>项目协同</h2><div>'+btn("纪要与附件","ar-hub","","link")+quick("项目跟进","投后管理","项目跟进")+quick("投后会议","投后管理","投后会议")+quick("文档资料","文档资料","文档资料")+(writable()?btn("发起讨论或交办","desk-talk","","primary"):"")+'</div></div>'+
   '<p>项目经理　'+esc(p.项目经理||"未指定")+'　 ·　参与记录 '+people.length+' 人　'+esc(people.slice(0,8).join("、"))+(people.length>8?" 等":"")+'</p>'+
   '<div class="ps-filters">'+tab("全部",items.length)+tab("待跟进",tasks.length)+tab("我负责",tasks.filter(r=>r.task.who===actor()).length)+tab("已逾期",tasks.filter(overdue).length)+[...new Set(items.map(t=>t.cat))].map(k=>tab(k,items.filter(x=>x.cat===k).length)).join("")+'</div>'+
   '<div class="bar"><small>按业务日期倒序 · 状态取当前值 · 待跟进统计交办、待填报和待核查事项</small><input type="search" aria-label="搜索项目动态" placeholder="搜索事项、人员、日期"></div><div class="ps-list">'+list(items)+'</div></div>');
 }
 function refresh(box){
  const key=box.querySelector('[aria-pressed="true"]').dataset.psTab,q=box.querySelector("input").value;
  const rows=events(db,rid).filter(r=>matches(r,q)&&(key==="全部"||key===r.cat||key==="待跟进"&&r.task||key==="我负责"&&r.task?.who===actor()||key==="已逾期"&&overdue(r)));
  box.querySelector(".ps-list").innerHTML=list(rows);
 }
 function thread(id){
  const x=db.settings.collaboration.find(n=>n.id===id&&n.target===rid&&n.kind===kind&&!n.signal);
  if(!x)throw Error("该讨论已不可用");
  const message=r=>'<section class="desk-note"><b>'+esc(r.author+" · "+r.date)+'</b><p style="white-space:pre-wrap">'+esc(r.text)+'</p></section>';
  modal("项目讨论 · "+record().项目名称,message(x)+(x.assignee?'<p>'+esc(x.assignee+" · "+x.due+" · "+(x.closed?"已完成 "+x.result:"待处理"))+'</p>':"")+(x.replies||[]).map(message).join("")+archiveDesk.context("讨论与交办",id)+
   (writable()||team?.user.role==="审批人"&&x.assignee===actor()?'<label>回复讨论<textarea maxlength="1500" name="reply" required></textarea></label>'+btn("发布回复","ps-reply",id,"primary"):""));
 }
 document.addEventListener("input",e=>{if(e.target.matches(".ps-space input"))refresh(e.target.closest(".ps-space"))});
 document.addEventListener("click",async e=>{
  const tab=e.target.closest("[data-ps-tab]");
  if(tab){const box=tab.closest(".ps-space");box.querySelectorAll("[data-ps-tab]").forEach(t=>t.setAttribute("aria-pressed",String(t===tab)));refresh(box);return}
  const b=e.target.closest('[data-a^="ps-"]');if(!b||b.disabled)return;
  b.disabled=true;
  try{
   if(b.dataset.a==="ps-thread")return thread(b.dataset.v);
   await intakeDesk.mutation({action:"projectReply",id:b.dataset.v,target:rid,text:b.form.elements.reply.value});
  }catch(err){showFailure(err)}finally{b.disabled=false}
 });
 return {view,events,matches};
})();
