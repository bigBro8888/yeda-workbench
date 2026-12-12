"use strict";
const committeeDesk=(()=>{
 const meetings=()=>db.settings.committees||[];
 const control=(label,a,id="",cls="link")=>btn(label,"ic-"+a,id,cls);
 const jump=(r,label)=>btn(label,"cloudGo",JSON.stringify(["直投项目管理",r.id,"投资流程","项目决策","pre"]),"link");
 const agenda=()=>meetings().filter(m=>m.status==="表决中"&&(m.author===actor()||m.members.includes(actor()))).sort((a,b)=>a.date.localeCompare(b.date));
 function home(){
  const rows=agenda();if(!rows.length)return "";
  return panel('<div class="bar"><h3>我的投委会 · '+rows.length+'</h3></div>'+table(["会议日期","项目","议题","进度","操作"],rows.map(m=>[esc(m.date),jump({id:m.project},m.snapshot.项目名称),esc(m.subject),m.votes.length+" / "+m.members.length,control("查看会议","view",m.id)])));
 }
 function screen(r){
  const list=meetings().filter(m=>m.project===r.id),dup=committee.duplicates(db,r);
  return panel('<div class="bar"><h2>投委会</h2>'+control("发起会议","new",r.id,"primary")+'</div><p>'+ (team?"按成员实名表决。全员提交后，按设定票数形成结论。":"本地模拟允许一人演练。团队版由其他审批成员实名表决。")+' 会议结论不自动变更项目阶段或付款。</p>'+(dup.length?'<p class="fl-warn">查重提示 · '+dup.map(x=>jump(x,x.项目名称)).join("、")+'</p>':"")+table(["会议日期","议题","综合评分","表决进度","结论","操作"],list.map(m=>[esc(m.date),esc(m.subject),m.score+" / 100",m.votes.length+" / "+m.members.length,esc(m.status),control("查看会议","view",m.id)])));
 }
 const upload=()=>'<div class="ic-upload"><label>商业计划书 · 本机解析<input type="file" id="ic-file" accept=".txt,.pdf,.docx,.png,.jpg,.jpeg,.csv"></label><p id="ic-info">按“字段名：内容”识别。金额需标注元、万元或亿元。只填空白项，请复核后保存。</p></div>';
 async function start(r){
  const eligible=team?await teamRequest("committee-members"):[actor()];
  if(!eligible.length)throw Error("请先由管理员添加其他审批成员");
  const repeats=committee.duplicates(db,r);
  modal("发起投委会",'<p>'+esc(r.项目名称)+'</p><div class="in-fields">'+input("议题",r.项目名称+" 投资决策")+input("会议日期",day())+input("会议地点","")+input("通过票数",1)+'</div><h3>参会表决人</h3><div class="in-list">'+eligible.map(n=>'<label class="in-target"><input type="checkbox" name="member" value="'+esc(n)+'">'+esc(n)+'</label>').join("")+'</div><h3>项目评分 · 每项 0 至 100</h3><div class="in-fields">'+committee.dimensions.map(([k,w])=>'<label>'+k+' · '+w+'%<input type="number" name="score" min="0" max="100"></label>').join("")+'<strong id="ic-score">待完成评分</strong></div>'+(repeats.length?'<p>需核对 · '+esc(repeats.map(x=>x.项目名称).join("、"))+'</p>'+input("查重说明",""):"")+diligenceDesk.agenda(r.id)+resolutionDesk.editor()+input("决策依据及风险说明","")+control("确认发起","convene",r.id,"primary"));
 }
 function view(m){
  const canVote=m.status==="表决中"&&m.members.includes(actor())&&!m.votes.some(v=>v.actor===actor())&&m.date<=day();
  modal(m.subject,'<p>'+esc(m.date+" · "+m.place+" · "+m.status+" · 发起人 "+m.author)+'</p>'+table(["提请时档案","内容"],Object.entries(m.snapshot).map(([k,v])=>[esc(k),esc(v??"—")]))+'<p>'+esc(m.memo)+'</p>'+(m.explanation?'<p>查重结论 · '+esc(m.explanation)+'</p>':"")+diligenceDesk.snapshot(m.diligence,m.disposition)+resolutionDesk.frozen(m)+table(["维度","权重","评分"],committee.dimensions.map(([k,w],i)=>[k,w+"%",m.values[i]]))+'<h3>综合评分 '+m.score+' · 需 '+m.threshold+' 票同意</h3>'+table(["参会人","表决","意见","日期"],m.members.map(n=>{const v=m.votes.find(x=>x.actor===n);return [esc(n),esc(v?.choice||"待表决"),esc(v?.comment||""),esc(v?.date||"")]}))+(m.reason?'<p>撤回 · '+esc(m.reason)+'</p>':"")+(m.status==="表决中"&&(canVote||m.author===actor())?'<label>处理意见<textarea name="comment" maxlength="1000"></textarea></label>'+(canVote?'<select name="choice"><option value="">请选择表决意见</option><option>同意</option><option>不同意</option><option>弃权</option></select>'+control("提交表决","vote",m.id,"primary"):"")+(m.author===actor()?control("撤回会议","withdraw",m.id):""):""));
 }
 const values=form=>form.getAll("score").map(v=>v===""?NaN:Number(v));
 document.addEventListener("input",e=>{
  if(e.target.name==="score"&&$("#ic-score")){
   try{$("#ic-score").textContent="综合评分 "+committee.score(values(new FormData(e.target.form)))}catch{$("#ic-score").textContent="待完成评分"}
  }
 });
 document.addEventListener("change",async e=>{
  if(e.target.id!=="ic-file")return;
  const f=e.target.form,file=e.target.files[0],info=$("#ic-info");if(!file)return;
  info.textContent="正在识别…";
  try{
   const parsed=committee.parse(await extractText(file));
   if(!f.isConnected||file!==e.target.files[0])return;
   const applied=[];
   for(const [k,v] of Object.entries(parsed)){
    const field=f.elements.namedItem(k);if(!field||field.value)continue;
    field.value=v;if(field.value)applied.push(k);
   }
   const dup=committee.duplicates(db,Object.fromEntries(new FormData(f)));
   info.textContent=(applied.length?"已填入 "+applied.join("、"):"未找到可填入的空白字段")+(dup.length?"。可能重复 · "+dup.map(r=>r.项目名称).join("、"):"");
  }catch(err){info.textContent=err.message}
 });
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="ic-"]');if(!el||el.disabled)return;
  el.disabled=true;
  try{
   const a=el.dataset.a.slice(3),id=el.dataset.v;
   if(a==="new")return await start(db.直投项目管理.find(r=>r.id===id));
   if(a==="view")return view(meetings().find(m=>m.id===id));
   const form=new FormData(el.form),b=Object.fromEntries(form);
   if(a==="convene")await intakeDesk.mutation({action:a,project:id,subject:b.议题,place:b.会议地点,date:b.会议日期,threshold:Number(b.通过票数),memo:b.决策依据及风险说明,disposition:b.ddPlan,conditions:resolutionDesk.read(el.form),explanation:b.查重说明,members:form.getAll("member"),values:values(form)});
   else if(a==="vote"||a==="withdraw")await intakeDesk.mutation({action:a,id,comment:b.comment,choice:b.choice});
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {screen,home,upload,jump};
})();
