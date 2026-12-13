"use strict";
const governanceDesk=(()=>{
 const act=(label,op,values,style="link")=>btn(label,"gv-"+op,JSON.stringify(values),style);
 const jump=(kind,target,section,label)=>btn(label,"cloudGo",JSON.stringify([kind,target,kind==="直投项目管理"?"公司治理":"日常管理",section,kind==="直投项目管理"?"post":""]),"link");
 const termLabel=x=>x.status+(x.alert?" · "+(x.delta<0?"已过 "+-x.delta+" 天":"剩余 "+x.delta+" 天"):"");
 function reminders(){
  return governanceCore.objects(db).flatMap(({kind,r})=>governanceCore.terms(db,r.id,day()).filter(x=>x.alert).map(x=>({
   kind,target:r.id,id:"term-"+r.id+"-"+x.n.id,end:x.end,label:[r.项目名称||r.基金简称||r.基金名称,x.n.姓名,x.n.职务,termLabel(x)].join(" · ")
  })));
 }
 function inbox(){
  if(scopedReader())return [];
  return reminders().map(x=>[x.end,"任期提醒",esc(x.label),jump(x.kind,x.target,"委派人员","查看任期")]);
 }
 function trace(g){
  const f=g.feed;
  return '<div class="gv-source">'+(f?'<small>'+esc([f.source,f.date,f.type].join(" · "))+'</small><p>'+esc(f.title)+'</p>':"")+
   '<b>'+esc([g.date,g.type,g.title].filter(Boolean).join(" · "))+'</b><p>'+esc(g.resolution)+'</p><small>'+esc([g.verified,g.actor,"依据",g.basis].join(" · "))+'</small>'+
   (g.initial?'<p>原交办 · '+esc([g.initial.date,g.initial.author,g.initial.text,g.initial.owner,g.initial.due].join(" · "))+'</p>':"")+'</div>';
 }
 function screen(r){
  const target=r.id;
  if(sub==="委派人员"){
   const rows=governanceCore.terms(db,target,day());
   if(!rows.length)return "";
   return panel('<div class="gv-desk"><div class="bar"><h3>委派任期</h3><span>提前 60 天在工作台提醒，下方保留原始委派记录</span></div>'+
    table(["姓名及职务","任期开始","最新截止","当前状态","办理记录","操作"],rows.map(x=>[
     esc(x.n.姓名+" · "+x.n.职务),esc(x.n.委派开始时间),esc(x.end),'<span class="rv-tag '+(x.alert?"pending":"")+'">'+termLabel(x)+'</span>',
     x.history.map(h=>'<details><summary>'+esc([h.date,h.action,h.actor].join(" · "))+'</summary>'+esc(h.prior+" → "+h.end+" · "+h.basis)+'</details>').join("")||"原始委派",
     writable()&&x.status!=="已离任"?act("续任 / 离任","term",[target,x.n.id]):"—"
    ]))+'</div>');
  }
  const tasks=governanceCore.tasks(db,target),ms=governanceCore.meetings(db,target,day());
  return panel('<div class="gv-desk"><div class="bar"><h3>决议整改 · '+tasks.filter(t=>!t.closed).length+' 项未销号</h3>'+(writable()&&ms.length?act("决议转整改","task",[target],"primary"):"")+'</div><p>从已通过审批的会议生成任务。责任人提交附件后，由复核人确认销号。</p>'+
   (tasks.length?table(["决议与来源","整改要求","负责人","期限","进展"],tasks.map(t=>[
    '<b>'+esc(t.governance.title)+'</b><br>'+esc(t.governance.type||"会议决议")+(t.governance.feed?" · "+esc(t.governance.feed.type):""),esc(t.text),esc(t.assignee),esc(t.due)+(t.due<day()&&!t.closed?" · 逾期":""),btn((t.remedy?.status||"整改中")+" · 查看","inbox-resolve",t.id,"link")
   ])):ms.length?"":"请先在下方登记会议并完成审批。")+'</div>');
 }
 const field=(name,label)=>'<label>'+label+'<textarea required maxlength="1000" name="'+name+'"></textarea></label>';
 async function task(target,feed=""){
  const source=feed&&db.settings.watchFeed.find(x=>x.id===feed&&x.project===target);
  if(feed&&!source)throw Error("请刷新后重新核对风险线索");
  const ms=governanceCore.meetings(db,target,day()).filter(m=>!source||source.date<=m.事项日期);
  const people=team?await teamRequest("colleagues"):[actor()];
  const top=source?'<div class="gv-source"><b>'+esc([source.source,source.date,source.type].join(" · "))+'</b><p>'+esc(source.title)+'</p></div>':"";
  modal(source?"核实线索并关联决议":"决议转整改",top+(!ms.length?'<p>请先登记'+(feed?"事件发生后":"")+'已召开的会议，完成审批后再关联。</p>'+act("查看公司三会","meetings",[target]):'<div class="dd-fields">'+
   '<label>关联会议<select name="meeting" required>'+ms.map(m=>'<option value="'+esc(m.id)+'">'+esc([m.事项日期,m.事项类型,m.事项标题].filter(Boolean).join(" · "))+'</option>').join("")+'</select></label>'+
   field("basis",feed?"线索核实结论及依据":"决议编号或归档依据")+field("resolution","决议内容")+field("text","整改要求")+
   '<label>责任人<select name="owner" required>'+people.map(p=>'<option>'+esc(p)+'</option>').join("")+'</select></label>'+
   '<label>整改期限<input name="due" type="date" min="'+day()+'" required></label>'+act(feed?"确认核实并交办":"确认交办","saveTask",[target,feed],"primary")+'</div>'));
 }
 function term(target,person){
  const x=governanceCore.terms(db,target,day()).find(r=>r.n.id===person);
  modal("办理任期变动",'<p>'+esc([x.n.姓名,x.n.职务,"现任期至 "+x.end].join(" · "))+'</p><div class="dd-fields"><label>变动类型<select name="change"><option>续任</option><option>离任</option></select></label><label>新任期截止日或离任日<input name="end" type="date" required></label>'+field("basis","决议编号及变动依据")+act("确认登记","saveTerm",[target,person,x.end],"primary")+'</div>');
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="gv-"]');if(!el||el.disabled)return;
  try{
   el.disabled=true;
   const [target,key,prior]=JSON.parse(el.dataset.v),op=el.dataset.a.slice(3);
   if(op==="term")return term(target,key);
   if(op==="task")return await task(target,key);
   if(op==="meetings"){$("#modal").close();return navigate("直投项目管理",target,"公司治理","公司三会","post")}
   if(!el.form.reportValidity())return;
   const v=Object.fromEntries(new FormData(el.form));
   await intakeDesk.mutation(op==="saveTerm"?{...v,action:"govTerm",target,person:key,prior}:{...v,action:"govTask",target,feed:key});
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {inbox,reminders,screen,trace,verify:(target,feed)=>act("核实并关联决议","task",[target,feed])};
})();
