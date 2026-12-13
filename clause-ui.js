"use strict";
const clauseDesk=(()=>{
 const act=(s,op,id,style="link")=>btn(s,"cl-"+op,id,style);
 const inspect=t=>clauseBook.inspect(db,t,day());
 const jump=(t,label)=>btn(label,"cloudGo",JSON.stringify(["直投项目管理",t.project,"投资协议","协议执行情况","post"]),"link");
 const review=t=>inspect(t).status==="待复核"&&(!team||["管理员","审批人"].includes(team.user.role)&&actor()!==t.owner);
 const submit=t=>t.owner===actor()&&!inspect(t).closed&&inspect(t).status!=="待复核";
 const supervisor=t=>t.supervisor||"审批组";
 const escalate=t=>inspect(t).escalated&&(!team||(t.supervisor?t.supervisor===actor():["管理员","审批人"].includes(team.user.role)));
 const mine=()=>clauseBook.all(db).filter(t=>submit(t)||review(t)||escalate(t));
 const options=xs=>xs.map(v=>'<option>'+esc(v)+'</option>').join("");
 function screen(p){
  const list=clauseBook.all(db,p.id).map(t=>({t,...inspect(t)})).sort((a,b)=>Number(b.high)-Number(a.high)||Number(b.urgent)-Number(a.urgent)||a.t.due.localeCompare(b.t.due));
  return panel('<div class="bar"><h3>投资条款 · '+list.length+' 项</h3>'+(writable()?act("登记条款","create",p.id,"primary"):"")+'</div><p class="pp-muted">按约定期间的人民币财报核查，或由责任人提供履约依据。指标比较只用于提示。</p>'+
   (list.length?table(["协议及条款","责任人","核查口径","财报比对","核查期限","状态","操作"],list.map(({t,result,status,urgent,high,delta})=>[
    act(t.name+" · "+t.kind,"detail",t.id)+"<br>"+esc(t.title),esc(t.owner),esc(clauseBook.rule(t)),esc(result.label),t.due+(urgent&&delta<0?" · 逾期 "+(-delta)+" 天<br>已升级至 "+esc(supervisor(t)):urgent&&delta<=t.lead?" · 即将到期":""),'<span class="rv-tag '+(high||urgent?"pending":"")+'">'+status+'</span>',act(review(t)?team?"复核":"模拟复核":submit(t)?"核查":"记录","detail",t.id)])):""));
 }
 async function create(p){
  const members=team?await teamRequest("colleagues"):[actor()];
  const contracts=(db.notes[p]?.协议签订||[]).filter(x=>x.合同名称);
  modal("登记投资条款",'<div class="dd-fields"><label>关联签订记录<select name="contract"><option value="">手工填写协议名称</option>'+contracts.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.合同名称)+'</option>').join("")+'</select></label><label>协议名称<input name="name" required maxlength="150"></label>'+
   '<label>条款内容<textarea name="title" required maxlength="400"></textarea></label><div class="in-fields"><label>条款类型<select name="kind">'+options(clauseBook.kinds)+'</select></label><label>责任人<select name="owner">'+members.map(n=>'<option '+(n===actor()?"selected":"")+'>'+esc(n)+'</option>').join("")+'</select></label>'+
   '<label>逾期督办人<select name="supervisor"><option value="">审批组</option>'+options(team?members:["模拟督办员"])+'</select></label><label>核查截止日<input name="due" type="date" required></label><label>提前提醒天数<input type="number" min="0" max="365" name="lead" value="30" required></label></div>'+
   '<label>核查指标<select name="metric"><option value="">人工核查</option>'+options(clauseBook.metrics)+'</select></label>'+
   '<fieldset hidden disabled><legend>财报比较 · 人民币万元</legend><div class="in-fields"><label>考核年度<input type="number" min="2000" max="2099" name="year" value="'+day().slice(0,4)+'" required></label><label>考核期间<select name="term">'+options(["年度","Q1","Q2","Q3","Q4"])+'</select></label><label>约定方向<select name="op">'+options(["≥","≤"])+'</select></label><label>约定金额<input type="number" step="0.000001" name="target" required></label></div><p>季度营收和净利润取年内累计，年度与第四季度分别核对。</p></fieldset></div>'+act("确认登记","save",p,"primary"));
  const f=$("#dialogForm"),box=f.querySelector("fieldset");
  f.elements.metric.onchange=()=>{box.hidden=box.disabled=!f.elements.metric.value};
  f.elements.contract.onchange=()=>{
   const x=contracts.find(x=>x.id===f.elements.contract.value);
   f.elements.namedItem("name").value=x?.合同名称||"";
   f.elements.namedItem("name").readOnly=!!x;
  };
 }
 function detail(t){
  const {status,result}=inspect(t),docs=db.notes[t.project]?.文档资料||[];
  const labels={clCreate:"登记",clExtend:"批准延期",clWaive:"批准豁免",clSubmit:"提交",clAccept:"完成",clFlag:"确认异常",clReturn:"退回"};
  const history=t.events.map(e=>'<section class="desk-note"><b>'+esc([e.date,e.actor,labels[e.action],e.outcome,e.to?e.from+" → "+e.to:""].filter(Boolean).join(" · "))+'</b>'+
   (e.comment?'<p>'+esc(e.comment)+'</p>':"")+(e.result?'<p>'+esc([e.result.label,e.basis].filter(Boolean).join(" · "))+'</p>':"")+
   (e.file?docs.some(r=>r.id===e.file&&r.文件名称===e.fileName)?btn("下载 · "+e.fileName,"download",e.file,"link"):"材料已变化 · "+esc(e.fileName):"")+'</section>').join("");
  const handling=clauseBook.handling(t);
  const outcome=handling?["处置完成","异常上报"]:result.miss||result.gap||t.cut>day()?["异常上报"]:["履约确认","异常上报"];
  outcome.push("申请延期","申请豁免");
  const form=submit(t)?'<label>核查结论<select name="outcome">'+options(outcome)+'</select></label><label id="cl-extension" hidden>拟延期至<input type="date" name="newDue" disabled></label><label>核查说明<textarea name="comment" maxlength="1200" required></textarea></label><label>履约或处置依据<textarea name="basis" maxlength="1200" required></textarea></label><label>关联归档材料<select name="file"><option value="">不关联附件</option>'+docs.filter(x=>x.文件名称).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.文件名称)+'</option>').join("")+'</select></label>'+act("提交复核","submit",t.id,"primary"):
   review(t)?'<label>复核意见<textarea name="comment" required maxlength="1200"></textarea></label>'+act("退回补充","return",t.id)+act(({"申请延期":"批准延期","申请豁免":"批准豁免","异常上报":"确认异常并转处置"})[t.events.at(-1).outcome]||"复核完成","review",t.id,"primary"):"";
  modal(t.kind+" · "+status,'<h3>'+esc(t.name)+'</h3><p>'+esc(t.title)+'</p><p>'+esc([t.owner,t.due+" 截止","提前 "+t.lead+" 天提醒",inspect(t).escalated?"已升级至 "+supervisor(t):"逾期督办人 "+supervisor(t)].join(" · "))+'</p><p>'+esc(clauseBook.rule(t)+" · "+result.label)+"　"+(t.metric?btn("查财报","cl-finance",t.id,"link"):"")+'</p>'+history+'<div class="dd-fields">'+form+'</div>');
  $("#dialogForm").dataset.submission=t.events.at(-1).id;
  const f=$("#dialogForm").elements;
  if(f.outcome)f.outcome.onchange=()=>{
   const on=f.outcome.value==="申请延期";
   $("#cl-extension").hidden=!on;f.newDue.disabled=!on;f.newDue.required=on
  };
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="cl-"]');if(!el||el.disabled)return;
  const op=el.dataset.a.slice(3),id=el.dataset.v,f=el.form;
  try{
   el.disabled=true;
   if(op==="create")return await create(id);
   const t=clauseBook.all(db).find(x=>x.id===id);
   if(op==="detail")return detail(t);
   if(op==="finance"){$("#modal").close();return navigate("直投项目管理",t.project,"财务情况","财务情况","post")}
   if(!f.reportValidity())return;
   const v=Object.fromEntries(new FormData(f));
   if(op==="save")return await intakeDesk.mutation({...v,action:"clCreate",project:id,lead:+v.lead,period:v.metric?v.year+v.term:""});
   await intakeDesk.mutation({...v,id,action:({review:"clReview",return:"clReturn",submit:"clSubmit"})[op],submission:f.dataset.submission});
  }catch(error){showFailure(error)}finally{el.disabled=false}
 });
 const inbox=()=>mine().map(t=>[t.due,escalate(t)?"逾期督办":review(t)?"条款复核":"履约核查",esc(t.name+" · "+t.title),jump(t,"查看")]);
 return {screen,inbox,mine};
})();
