"use strict";
const sourcingDesk=(()=>{
 const project="项目互推",fund="子基金遴选",outside="外部征集",all=()=>db.settings.sourcing||[];
 const action=(name,cmd,id="",style="link")=>btn(name,"src-"+cmd,id,style);
 const route=(name,g="",s="",mode="",style="link")=>action(name,"go",JSON.stringify([g,s,mode]),style);
 function tabs(){
  return '<div role="navigation" class="src-tabs" aria-label="资源池业务">'+["",...(opportunityDesk.allowed()?["投资机会"]:[]),project,fund,outside].map(g=>route(g||"项目储备",g,"","",group===g?"selected":"")).join("")+'</div>'
 }
 function link(r){
  if(!r)return route(fund,fund,"","","");
  return '<div>'+route(fund,fund,r.id)+'<span>'+all().filter(x=>x.parent===r.id&&x.status==="已入选").length+' 入选 ›</span></div>'
 }
 function resource(x){
  if(scopedReader())return "";
  return (x.来源申报?action("申报记录","view",x.来源申报):"")+(writable()?action("对外推荐","out",x.id):"")
 }
 function options(rows,value){
  return rows.map(([k,v])=>'<option value="'+esc(k)+'"'+(k===value?" selected":"")+'>'+esc(v)+'</option>').join("")
 }
 const parents=()=>db.自管基金.map(f=>[f.id,f.基金简称||f.基金名称]);
 const select=(label,key,rows,value)=>'<label>'+label+'<select required name="'+key+'">'+options(rows,value)+'</select></label>';
 function next(r){
  if(!team||writable()){
   if(r.status==="待查重")return ["查重处理","check"];
   if(["待申报","待补充"].includes(r.status))return [r.status==="待补充"?"补充材料":"模拟申报","submit"];
   if(r.status==="待回执")return ["登记回执","response"];
   if(r.status==="评审中"&&r.votes.length>=2)return ["确认结论","decide"]
  }
  if(r.status==="评审中"&&(!team||["审批人","管理员"].includes(team.user.role)&&![r.owner,r.submitter,...r.votes.map(v=>v.voter)].includes(actor())))return ["评委评分","vote"];
  return ["查看记录","view"]
 }
 function screen(){
  const isFund=group===fund,external=group===outside,chosen=isFund&&parents().find(([id])=>id===sub);
  const rows=all().filter(x=>external?x.invited||x.out:x.kind===group&&(!chosen||x.parent===sub));
  const statuses=[...new Set(rows.map(x=>x.status))],active=statuses.includes(detailMode)?detailMode:"";
  const shown=rows.filter(r=>!active||r.status===active);
  const filter='<div class="src-filters">'+["",...statuses].map(s=>route((s||"全部")+" "+rows.filter(r=>!s||r.status===s).length,group,sub,s,s===active?"selected":"")).join("")+'</div>';
  const intro=isFund?"入选后进入拟投名单，实际出资以投资台账为准。":external?(team?"每份邀请对应一笔申报。可重发或撤销专属链接。":"浏览器演示仅模拟申报和回执，未向外部发送链接。"):"接收合作机构推荐，或向合作机构披露经授权的项目摘要。";
  const controls=writable()?(external?action("邀请申报","invite","","primary"):(isFund?"":action("对外推荐","out","",""))+action(isFund?"登记申报":"接收推荐","start","","primary")):"";
  const header='<div class="src-head"><div><h1>'+group+'</h1><p>'+intro+'</p></div><div>'+controls+'</div></div>';
  const parent=isFund?'<div class="src-parent"><label>出资主体 <select id="src-parent">'+options([["","全部自管基金"],...parents()],sub)+'</select></label>'+(chosen?action("← 返回"+chosen[1],"parent",sub):"")+'</div>':"";
  const body=table([isFund?"拟投子基金 / 管理机构":"申报主体 / 方向",isFund?"出资主体":"合作机构","金额（万元）","评委均分","当前进度","操作"],shown.map(r=>{
   const [label,cmd]=next(r);
   return [
    '<div class="src-name">'+action(r.name||r.org,"view",r.id)+'<small>'+esc(r.out?"向外推荐":isFund?r.round||"待申报":[r.kind===fund?"基金申报":"接收推荐",r.round].filter(Boolean).join(" · "))+'</small></div>',
    esc(isFund?r.parentName:r.org),r.amount?r.amount.toLocaleString("zh-CN",{maximumFractionDigits:4}):"—",
    r.votes.length?sourcingCore.mean(r)+"<small>"+r.votes.length+" 人已评</small>":"—",
    '<span class="src-state" data-status="'+esc(r.status)+'">'+esc(r.status)+'</span>',
    action(team&&cmd==="submit"?"代录申报":label,cmd,r.id)+(external&&team&&writable()&&r.status!=="已关闭"?action("链接管理","access",r.id):"")
   ]
  }));
  return tabs()+'<div class="sourcing">'+header+panel(parent+filter+body)+'</div>'
 }
 const area=(label,key,value="",required=true)=>'<label>'+esc(label)+'<textarea name="'+key+'" rows="3" maxlength="'+(key==="reply"?400:800)+'" '+(required?"required":"")+'>'+esc(value)+'</textarea></label>';
 const inputBox=(label,key,value="",attr="required")=>'<label>'+esc(label)+'<input name="'+key+'" value="'+esc(value)+'" '+attr+'></label>';
 const choices=(label,key,arr)=>select(label,key,arr.map(s=>[s,s]));
 const reason=()=>area("内部依据","reason");
 const reply=()=>area("对外反馈","reply");
 function form(label,cmd,id,content,submit){
  modal(label,'<div class="src-form">'+content+'<div><button class="primary" type="submit">'+esc(submit)+'</button></div></div>');
  const f=$("#dialogForm");f.dataset.source=cmd;f.dataset.id=id||"";
  const update=()=>{
   const kind=f.elements.namedItem("kind")?.value;
   const result=f.elements.namedItem("result")?.value;
   for(const [k,visible] of [["parent",kind===fund],["reply",result!=="评审中"],["short",result==="入选"]]){
    const el=f.elements.namedItem(k);
    if(el){el.disabled=!visible;el.parentElement.hidden=!visible}
   }
  };
  update();f.addEventListener("change",update)
 }
 function application(isFund,r){
  return inputBox(isFund?"子基金全称":"企业全称","name",r?.name)+inputBox("统一社会信用代码或登记代码（选填）","code",r?.code,'maxlength="24"')+
   inputBox(isFund?"管理机构":"融资轮次","round",r?.round)+inputBox(isFund?"拟申请出资（万元）":"拟融资额（万元）","amount",r?.amount,'type="number" required min="0.0001" step="0.0001"')+area("申报说明","brief",r?.brief)
 }
 function summary(r){
  return '<div class="src-summary"><strong>'+esc(r.name||r.org)+'</strong><p>'+esc([r.status,r.parentName,r.org,r.round,r.amount?r.amount.toLocaleString()+" 万元":"",r.code].filter(Boolean).join(" · "))+'</p>'+esc(r.brief)+'</div>'
 }
 function scores(r){
  return r.votes.length?'<b>综合均分 '+sourcingCore.mean(r)+' 分</b>'+table(["评委","方向","团队","风控","加权分","评审意见"],r.votes.map(v=>[esc(v.voter),...v.points,v.total,esc(v.reason)])):""
 }
 function view(r){
  const [label,cmd]=next(r);
  const track=r.log.map(t=>'<li>'+esc(t.date+" · "+t.by+" · "+t.what)+'<small>'+esc(t.text)+'</small></li>').join("");
  const versions=r.versions.map((v,i)=>'<details><summary>第 '+(i+1)+' 版 · '+esc(v.name)+' · '+esc(v.date)+'</summary>'+esc([v.round,v.code,v.amount+" 万元",v.brief].filter(Boolean).join(" · "))+'</details>').join("");
  const active=["待申报","待回执","待补充"].includes(r.status);
  const resource=r.resource&&db.资源池.some(x=>x.id===r.resource)?action("查看储备企业","resource",r.resource):"";
  modal(r.kind+" · 申报记录",'<div class="src-form">'+summary(r)+versions+scores(r)+'<ol>'+track+'</ol>'+(r.reply?'<p>外部可见反馈　'+esc(r.reply)+'</p>':"")+'<div>'+resource+(active&&writable()?action("关闭征集","close",r.id):"")+(cmd!=="view"?action(team&&cmd==="submit"?"代录申报":label,cmd,r.id,"primary"):"")+'</div></div>')
 }
 async function open(cmd,id){
  const r=all().find(x=>x.id===id);
  if(cmd==="go"){navigate("资源池","",...JSON.parse(id));return}
  if(cmd==="parent"){navigate("自管基金",id);return}
  if(cmd==="resource"){const x=db.资源池.find(x=>x.id===id);modal("储备企业",kv(x,["企业全称","企业简称","投资轮次","是否已入库","录入人","录入时间"]));return}
  const org=inputBox("合作机构","org"),mother=select("出资主体","parent",parents(),sub);
  if(cmd==="invite")return form("邀请申报","sourceInvite","",choices("业务类型","kind",[project,fund])+mother+org,"登记邀请");
  if(cmd==="start")return form(group===fund?"登记申报":"接收推荐","sourceStart","",'<input type="hidden" name="kind" value="'+group+'">'+(group===fund?mother:"")+org+application(group===fund),"提交查重");
  if(cmd==="out")return form("对外推荐","sourceOut","",'<input type="hidden" name="kind" value="项目互推">'+select("储备企业","resource",db.资源池.map(x=>[x.id,x.企业全称]),id)+org+area("授权披露摘要","brief")+area("内部授权依据","reason")+'<label><input type="checkbox" name="consent" required> 已取得企业授权，仅披露名称和上述摘要</label>',"登记推荐");
  if(!r)throw Error("申报记录不存在");
  const edit=(label,key,html,submit)=>form(label,key,r.id,summary(r)+html,submit);
  if(cmd==="view")return view(r);
  if(cmd==="submit")return edit("提交申报","sourceSubmit",(r.reply?'<p>'+esc(r.reply)+'</p>':"")+application(r.kind===fund,r),"提交查重");
  if(cmd==="response")return edit("登记回执","sourceResponse",choices("合作意向","result",["有意跟进","暂不跟进"])+area("机构回复","reply"),"登记回执");
  if(cmd==="close")return edit("关闭征集","sourceClose",reason(),"确认关闭");
  if(cmd==="check"){
   const hits=sourcingCore.matches(db,r),blocked=hits.some(h=>h.same);
   const notice=blocked?"存在同轮次或同一母基金的重复申报，请退回核实或终止。":hits.length?"请说明与既有记录的区别或新增轮次依据。":"未发现相同名称或登记代码。请核实申报信息。";
   return edit("查重处理","sourceCheck",'<b>'+notice+'</b>'+hits.map(h=>'<p>'+esc([h.label,h.name,h.round,h.by+"匹配"].filter(Boolean).join(" · "))+'</p>').join("")+
    choices("查重结论","result",[...(blocked?[]:["评审中"]),"待补充","未入选"])+reason()+reply(),"确认查重")
  }
  if(cmd==="vote")return edit("评委评分","sourceVote",(!team?inputBox("评委姓名（演示代录）","voter"):"")+'<p>各项满分 100 分，至少两位评委独立评分后可确认结论。</p>'+[["方向匹配 40%","fit"],["团队能力 30%","team"],["风险控制 30%","risk"]].map(([l,k])=>inputBox(l,k,"",'type="number" min="0" max="100" required')).join("")+area("评审意见","reason"),"提交评分");
  if(cmd==="decide")return edit("确认结论","sourceDecide",scores(r)+choices("评审结论","result",["入选","未入选"])+(r.kind===project?inputBox("转入储备的企业简称","short"):"")+reason()+reply(),"确认归档");
  if(cmd==="access")return modal("链接管理",summary(r)+'<p>每个链接只对应当前记录。重新生成后原链接立即失效。</p>'+action("生成专属链接","issue",id,"primary")+action("撤销链接","revoke",id));
  if(cmd==="issue"||cmd==="revoke"){
   const result=await teamRequest("sourcing",{action:cmd,id,revision:team.revision});
   modal("链接管理",result.token?'<p>请仅交给受邀机构，链接仅显示一次。</p><input readonly style="width:100%" value="'+esc(location.origin+"/source#"+result.token)+'">':"专属链接已撤销。")
  }
 }
 document.addEventListener("click",e=>{
  const el=e.target.closest('[data-a^="src-"]');if(!el)return;
  e.stopImmediatePropagation();open(el.dataset.a.slice(4),el.dataset.v).catch(showFailure)
 },true);
 document.addEventListener("change",e=>{if(e.target.id==="src-parent")navigate("资源池","",fund,e.target.value)});
 document.addEventListener("submit",async e=>{
  const f=e.target;if(!f.dataset.source)return;
  e.stopImmediatePropagation();e.preventDefault();
  if(f.dataset.lock)return;
  f.dataset.lock="1";
  const b={...Object.fromEntries(new FormData(f)),action:f.dataset.source,id:f.dataset.id};
  if(b.consent)b.consent=true;
  try{
   await intakeDesk.mutation(b);
   if(b.action==="sourceOut"&&group!==project)navigate("资源池","",project);
   else if(page==="资源池"&&detailMode)navigate("资源池","",group,sub)
  }catch(err){showFailure(err)}finally{delete f.dataset.lock}
 },true);
 return {screen,tabs,link,resource}
})();
