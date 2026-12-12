"use strict";
const resolutionDesk=(()=>{
 const act=(text,op,id="",style="link")=>btn(text,"res-"+op,id,style);

 const tasks=project=>committee.resolutionTasks(db,project);
 const members=()=>team?teamRequest("colleagues"):[actor()];
 const owners=names=>'<select name="resOwner" aria-label="执行责任人">'+names.map(n=>'<option '+(n===actor()?"selected":"")+'>'+esc(n)+'</option>').join("")+'</select>';
 const canSubmit=t=>["待执行","已退回"].includes(t.status)&&t.owner===actor();
 const canReview=t=>t.status==="待验收"&&(!team||["审批人","管理员"].includes(team.user.role)&&t.owner!==actor());
 const overdue=t=>t.due<day()&&t.status!=="已验收";
 const mine=()=>tasks().filter(t=>canSubmit(t)||canReview(t));
 const source=t=>t.added?"会后补录":"上会条件";
 const jump=(id,label)=>btn(label,"cloudGo",JSON.stringify(["直投项目管理",id,"投资协议","协议执行情况","post"]),"link");
 const row=(names,remove=true)=>'<div class="res-entry"><label>类型<select name="resKind">'+committee.conditionTypes.map(k=>'<option>'+k+'</option>').join("")+'</select></label><label>执行事项<input name="resTitle" maxlength="300" required></label><label>责任人'+owners(names)+'</label><label>截止日<input type="date" name="resDue" required min="'+day()+'"></label>'+(remove?act("移除","remove"):"")+'</div>';
 function editor(){
  return '<div id="res-list"><h3>决议执行条件</h3><p>可选填多项，随会议表决。通过后进入责任人待办。</p>'+act("添加执行条件","insert")+'</div>';
 }
 function read(form){
  return Array.from(form.querySelectorAll(".res-entry"),el=>{
   const val=k=>el.querySelector('[name="res'+k+'"]').value;
   return {kind:val("Kind"),title:val("Title"),owner:val("Owner"),due:val("Due")};
  });
 }
 function frozen(m){
  const rows=m.conditions||[];
  return rows.length?'<h3>提请表决的执行条件</h3>'+table(["类型","事项","原责任人","截止日"],rows.map(t=>[t.kind,esc(t.title),esc(t.owner),t.due])):"";
 }
 function screen(p,post=false){
  const meetings=(db.settings.committees||[]).filter(m=>m.project===p.id&&m.status==="已通过");
  const list=tasks(p.id).sort((a,b)=>Number(a.status==="已验收")-Number(b.status==="已验收")||a.due.localeCompare(b.due));
  const summary=[["执行事项",list.length],["已逾期",list.filter(overdue).length],["待验收",list.filter(t=>t.status==="待验收").length],["已验收",list.filter(t=>t.status==="已验收").length]];
  const add=writable()&&meetings.length?act("会后补录","add",p.id,"primary"):"";
  return panel('<div class="bar"><h3>决议执行跟踪</h3><div>'+(post?committeeDesk.jump(p,"查看投委会"):jump(p.id,"投后协议执行"))+"　"+add+'</div></div>'+
   (list.length?'<div class="fl-kpi">'+summary.map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join("")+'</div>'+
   table(["议题","来源","执行事项","负责人","截止日","状态","操作"],list.map(t=>[
    btn(t.subject,"ic-view",t.meeting,"link"),source(t),act(t.kind+" · "+t.title,"open",t.id),esc(t.owner),
    (overdue(t)?'<span class="rv-tag pending">逾期</span>':"")+t.due,t.status,act(canSubmit(t)?"提交执行结果":canReview(t)?team?"验收":"模拟验收":"查看记录","open",t.id)])):
    '<p class="pp-muted">暂无已生效的执行事项。可在发起投委会时添加条件，已通过的会议可补录执行事项。</p>')+
   '<p class="pp-muted">验收只记录决议履行情况，不自动签约、付款或推进项目阶段。</p>');
 }
 function detail(t){
  const files=db.notes[t.project]?.文档资料||[];
  const labels={resSubmit:"提交执行结果",resReturn:"退回",resAccept:"验收通过",resAssign:"转派"};
  const history=t.log.map(h=>'<section class="desk-note"><b>'+esc([h.date,h.actor,labels[h.action],h.owner].filter(Boolean).join(" · "))+'</b><p>'+esc(h.comment)+'</p>'+
   (h.basis?'<p>履约依据 · '+esc(h.basis)+'</p>':"")+(h.file?(files.some(f=>f.id===h.file&&f.文件名称===h.fileName)?btn("下载 · "+h.fileName,"download",h.file,"link"):"原材料已变化 · "+esc(h.fileName)):"")+'</section>').join("");
  const note='<label>验收意见<textarea name="comment" maxlength="1200" required></textarea></label>';
  const form=canSubmit(t)?'<label>执行结果<textarea name="comment" maxlength="1200" required></textarea></label><label>履约依据<textarea name="basis" maxlength="1200" required></textarea></label><label>本项目归档材料<select name="file"><option value="">不关联附件</option>'+files.filter(f=>f.文件名称).map(f=>'<option value="'+esc(f.id)+'">'+esc(f.文件名称)+'</option>').join("")+'</select></label>'+act("提交验收","submit",t.id,"primary"):
   canReview(t)?note+act("退回补充","return",t.id)+act(team?"验收通过":"模拟验收通过","accept",t.id,"primary"):"";
  modal(t.kind+" · "+t.title,'<p>'+esc(t.subject+" · "+source(t)+" · "+t.status)+'</p><p>责任人 '+esc(t.owner)+' · 截止 '+t.due+'</p>'+
   (t.added?'<p>'+esc([t.added,t.by,t.reason].join(" · "))+'</p>':"")+history+'<div class="dd-fields">'+form+'</div>'+
   (team&&writable()&&["待执行","已退回"].includes(t.status)?act("转派责任人","assign",t.id):""));
  $("#dialogForm").dataset.submission=t.log.at(-1)?.id||"";
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="res-"]');if(!el||el.disabled)return;
  const op=el.dataset.a.slice(4),id=el.dataset.v,form=el.form;
  try{
   el.disabled=true;
   if(op==="insert"){const names=await members();if(form.isConnected)el.insertAdjacentHTML("beforebegin",row(names));return}
   if(op==="remove")return el.closest(".res-entry").remove();
   if(op==="add"){
    const meetings=(db.settings.committees||[]).filter(m=>m.project===id&&m.status==="已通过");
    return modal("会后补录执行事项",'<label>关联决议<select name="meeting">'+meetings.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.date+" · "+m.subject)+'</option>').join("")+'</select></label>'+row(await members(),false)+'<label>补录依据<textarea name="comment" required maxlength="1200"></textarea></label>'+act("确认补录","issue",id,"primary"));
   }
   if(op==="issue"){
    if(!form.reportValidity())return;
    return await intakeDesk.mutation({action:"resAdd",id:form.elements.meeting.value,task:read(form)[0],comment:form.elements.comment.value});
   }
   const t=tasks().find(x=>x.id===id);
   if(!t)throw Error("未找到执行事项，请刷新后重试");
   if(op==="open")return detail(t);
   if(op==="assign")return modal("转派 · "+t.title,'<label>新负责人'+owners((await members()).filter(n=>n!==t.owner))+'</label><label>转派原因<textarea name="comment" required maxlength="1200"></textarea></label>'+act("确认转派","transfer",id,"primary"));
   if(!form.reportValidity())return;
   const v=Object.fromEntries(new FormData(form));
   await intakeDesk.mutation({action:({submit:"resSubmit",return:"resReturn",accept:"resAccept",transfer:"resAssign"})[op],id:t.meeting,condition:t.id,submission:form.dataset.submission,comment:v.comment,basis:v.basis,file:v.file,owner:v.resOwner});
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 const inbox=()=>mine().map(t=>[t.due,canReview(t)?"决议验收":"决议执行",esc(t.subject+" · "+t.title),jump(t.project,"查看")]);
 return {editor,read,frozen,screen,inbox,mine};
})();
