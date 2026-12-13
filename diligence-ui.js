"use strict";
const diligenceDesk=(()=>{
 const act=(title,action,id="",style="link")=>btn(title,"dd-"+action,id,style);
 const jump=(p,title)=>btn(title,"cloudGo",JSON.stringify(["直投项目管理",p,"投资流程","项目尽调","pre"]),"link");
 const submit=t=>t.owner===actor()&&["待核查","已退回"].includes(t.status);
 const review=t=>t.status==="待复核"&&(!team||t.owner!==actor()&&["管理员","审批人"].includes(team.user.role));
 const due=t=>t.due<day()&&t.status!=="已复核"?"逾期 · "+t.due:t.due;
 const actions=t=>(submit(t)?act("提交结论","submit",t.id):review(t)?act(team?"复核":"模拟复核","review",t.id):"")+
  (writable()&&["待核查","已退回"].includes(t.status)?"　"+act("调整分工","assign",t.id):"");
 function screen(r){
  const rows=committee.items(db,r.id),brief=committee.brief(db,r.id);
  const summary=[["核查任务",rows.length],["待复核",rows.filter(reviewable=>reviewable.status==="待复核").length],["已复核",rows.filter(x=>x.status==="已复核").length],["上会需说明",brief.filter(committee.attention).length]];
  return panel('<div class="bar"><h2>尽调工作台</h2><div>'+jumpDecision(r.id)+(scopedReader()?"":btn("生成尽调报告","ed-dd",r.id,"link"))+(writable()?"　"+act("分配尽调任务","create",r.id,"primary"):"")+'</div></div>'+
   '<div class="fl-kpi">'+summary.map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join("")+'</div>'+
   '<p class="pp-muted">未复核或标记为高风险的事项需在上会时说明处理方案。'+(!team?"本地使用模拟复核员。":"")+'</p>'+
   (rows.length?table(["专项","核查事项","负责人","截止日","状态","结论","操作"],rows.map((t,i)=>[t.area,act(t.title,"detail",t.id),esc(t.owner),due(t),t.status,brief[i].level||"—",actions(t)])):'<p>可从业务、财务、法律、技术、团队、合规六项清单中选择任务，按专项分配给负责人。</p>'));
 }
 const jumpDecision=id=>btn("查看投委会","cloudGo",JSON.stringify(["直投项目管理",id,"投资流程","项目决策","pre"]),"link");
 function objections(items,meeting){
  const pending=items.filter(x=>x.pending);
  const prior=items.filter(x=>x.trail?.length&&!x.pending);
  function evidence(t,expanded){
   const doc=db.notes[t.project]?.文档资料||[];
   return '<details class="dd-trail" '+(expanded?"open":"")+'><summary>'+esc(t.area+" · "+t.title+" · "+t.status)+'</summary>'+t.trail.map(h=>{
    const action=h.action==="ddReturn"?"提出异议":h.action==="ddApprove"?"复核通过":h.reply?"经办人回复":"核查提交";
    const original=h.file?(meeting?.packet?meetingDesk.evidence(meeting,h):doc.some(f=>f.id===h.file&&f.文件名称===h.fileName)?btn("下载原件 · "+h.fileName,"download",h.file,"link"):"原件不可用 · "+esc(h.fileName)):"";
    return '<div><b>'+esc(action)+'</b>　'+esc(h.actor+" · "+h.date)+'<p>'+esc([h.comment,h.reply,h.finding!==h.reply?h.finding:"",h.basis].filter(Boolean).join(" · "))+'</p>'+original+'</div>'
   }).join("")+'</details>'
  }
  return (pending.length?'<div class="dd-unresolved"><h3>未决异议 · '+pending.length+'</h3>'+pending.map(x=>evidence(x,true)).join("")+'</div>':"")+(prior.length?'<h3>核查底稿与原件</h3>'+prior.map(x=>evidence(x,false)).join(""):"")
 }
 function snapshot(items,disposition="",meeting){
  if(!items?.length)return "";
  return objections(items,meeting)+'<h3>尽调核查 · '+items.length+' 项</h3>'+table(["专项","核查事项","负责人","进度","结论","依据与材料","复核意见"],items.map(t=>[t.area,esc(t.title),esc(t.owner),esc(t.status),esc([t.level,t.finding].filter(Boolean).join(" · ")||"—"),esc([t.basis,t.file].filter(Boolean).join(" · ")||"—"),esc(t.review||"—")]))+(disposition?'<p>上会处理方案 · '+esc(disposition)+'</p>':"");
 }
 function agenda(project){
  const items=committee.brief(db,project);
  return snapshot(items)+(items.some(committee.attention)?'<label>未结尽调或高风险事项的上会处理方案<textarea name="ddPlan" maxlength="1000" required></textarea></label>':"");
 }
 function summary(r){
  const items=committee.brief(db,r.id);
  return panel('<div class="bar"><h3>项目尽调 · '+items.length+' 项，需说明 '+items.filter(committee.attention).length+' 项</h3>'+jump(r.id,"打开尽调工作台")+'</div>'+snapshot(items));
 }
 const people=async()=>team?await teamRequest("colleagues"):[actor()];
 const owners=(names,current)=>'<select aria-label="负责人" name="owner">'+names.map(n=>'<option '+(n===current?"selected":"")+'>'+esc(n)+'</option>').join("")+'</select>';
 const date=v=>'<input type="date" name="due" aria-label="截止日期" min="'+day()+'" value="'+esc(v>=day()?v:day())+'">';
 const comment='<label>处理意见<textarea name="comment" maxlength="1000" required></textarea></label>';
 async function create(project){
  const names=await people();
  modal("分配尽调任务",'<p>勾选需要核查的专项，可修改任务内容、负责人和截止日。</p>'+table(["专项","任务内容","负责人","截止日期"],committee.areas.map((area,i)=>[
   '<label><input name="area" type="checkbox" value="'+area+'">'+area+'</label>','<input name="title" aria-label="'+area+'核查内容" maxlength="160" value="'+esc(committee.checklist[i])+'">',owners(names,actor()),date(day())]))+act("确认分配","issue",project,"primary"));
 }
 function view(t,op){
  const docs=db.notes[t.project]?.文档资料||[];
  const history=t.history.map(h=>'<section class="desk-note"><b>'+esc([h.date,h.actor,({ddCreate:"分配",ddSubmit:"提交",ddAssign:"调整分工",ddReturn:"退回",ddApprove:"复核通过"})[h.action]].join(" · "))+'</b><p>'+esc([h.owner,h.due,h.level,h.finding,h.comment,h.reply].filter(Boolean).join(" · "))+'</p>'+
   (h.basis?'<p>依据 · '+esc(h.basis)+'</p>':"")+(h.file?(docs.some(x=>x.id===h.file&&x.文件名称===h.fileName)?btn("下载 · "+h.fileName,"download",h.file,"link"):'<p>材料已变化 · '+esc(h.fileName)+'</p>'):"")+'</section>').join("");
  let footer=actions(t);
  if(op==="submit")footer=(t.status==="已退回"?'<label>回复异议<textarea name="reply" required maxlength="1000"></textarea></label>':"")+'<label>核查结果<select name="level"><option value="">请选择</option><option>未见异常</option><option>需关注</option><option>高风险</option></select></label><label>关联本项目材料<select name="file"><option value="">不关联文件</option>'+docs.filter(x=>x.文件名称).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.文件名称)+'</option>').join("")+'</select></label><label>核查依据<textarea name="basis" required maxlength="1000"></textarea></label><label>核查结论<textarea name="finding" required maxlength="1000"></textarea></label>'+act("提交复核","send",t.id,"primary");
  if(op==="review")footer=comment+act("退回补充","return",t.id)+"　"+act("复核通过","approve",t.id,"primary");
  modal(t.area+"尽调 · "+t.title,history+'<div class="dd-fields">'+footer+'</div>');
 }
 document.addEventListener("click",async e=>{
  const b=e.target.closest('[data-a^="dd-"]');if(!b)return;
  const op=b.dataset.a.slice(3),id=b.dataset.v,t=(db.settings.diligence||[]).find(x=>x.id===id);
  try{
   if(op==="create")return await create(id);
   if(op==="assign")return modal("调整分工",'<div class="dd-fields"><label>负责人'+owners(await people(),t.owner)+'</label><label>截止日'+date(t.due)+'</label>'+comment+act("确认调整","transfer",id,"primary")+'</div>');
   if(["detail","submit","review"].includes(op))return view(t,op);
   const f=$("#dialogForm");if(!f.reportValidity())return;
   b.disabled=true;
   if(op==="issue"){
    const tasks=Array.from(f.querySelectorAll('[name="area"]:checked'),el=>{
     const read=k=>el.closest("tr").querySelector('[name="'+k+'"]').value;
     return {area:el.value,title:read("title"),owner:read("owner"),due:read("due")};
    });
    return await intakeDesk.mutation({action:"ddCreate",project:id,tasks});
   }
   await intakeDesk.mutation({...Object.fromEntries(new FormData(f)),action:({send:"ddSubmit",transfer:"ddAssign",approve:"ddApprove",return:"ddReturn"})[op],id});
  }catch(err){showFailure(err)}finally{b.disabled=false}
 });
 function inbox(){
  return (db.settings.diligence||[]).filter(t=>submit(t)||review(t)).map(t=>[t.due,review(t)?"尽调复核":"尽调核查",esc((db.直投项目管理.find(p=>p.id===t.project)?.项目名称||"")+" · "+t.title),jump(t.project,"查看")]);
 }
 return {screen,agenda,snapshot,summary,inbox};
})();
