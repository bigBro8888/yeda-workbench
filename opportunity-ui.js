"use strict";
const opportunityDesk=(()=>{
 const label="投资机会",core=opportunityCore,button=(title,cmd,id="",style="link")=>btn(title,"opp-"+cmd,id,style);
 const local=()=>!team,allowed=()=>!team||["管理员","经办人","审批人"].includes(team.user.role);
 const users=["演示用户","林知远","苏敏","方宁"],demoUser={name:"演示用户",role:"管理员",people:users};
 const hash=async f=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",await f.arrayBuffer()))].map(b=>b.toString(16).padStart(2,"0")).join("");
 let data=[],observer="",serial=0;
 const user=()=>observer||actor(),isHere=()=>page==="资源池"&&group===label&&allowed();
 const go=(id="",version="")=>navigate("资源池","",label,id,String(version));
 const find=id=>data.find(x=>x.id===id&&x.members.includes(user()));
 const sampleFile=(n,seq)=>{
  const title=["熙宁精工有限公司","熙宁精工有限公司","维岭仪器有限公司"][n],round=["A 轮","B 轮","天使轮"][n];
  const pages=["企业全称："+title+"\n融资轮次："+round,"主营业务："+(n===2?"高精度光谱检测设备":"工业机器人精密传动件")+"\n拟投资金额："+(seq===1?1200:1600)+"万元","投前估值："+(seq===1?"1.2":"1.4")+"亿元"];
  return new File([pages.join("\f")],title+"-"+round+"-V"+seq+".txt",{type:"text/plain"})
 };
 async function seed(){
  const list=[];
  for(let n=0;n<3;n++){
   const id="opp-sample-"+n,r=core.apply(list,{action:"create",company:["熙宁精工有限公司","熙宁精工有限公司","维岭仪器有限公司"][n],round:["A 轮","B 轮","天使轮"][n],members:n===1?["苏敏"]:["林知远","方宁"],summary:["设备更新和产能扩充，重点核实客户订单。","新一轮融资，单独跟踪估值调整与交付进度。","核对光谱仪器小批量订单与检测资质。"][n]},demoUser,"2026-11-16",id);
   for(let seq=1;seq<=(n===1?2:1);seq++){
    const f=sampleFile(n,seq);
    core.apply(list,{action:"upload",id,rev:r.rev,name:f.name,hash:await hash(f),pages:(await f.text()).split("\f")},demoUser,"2026-11-"+(18+seq),id+"-v"+seq);
    if(seq===1&&n!==2)core.apply(list,{action:"confirm",id,rev:r.rev,version:r.versions[0].id,comment:"已与首轮访谈纪要核对。",choices:Object.fromEntries(Object.keys(r.versions[0].fields).map(k=>[k,0]))},demoUser,"2026-11-20",id)
   }
  }
  return list.reverse()
 }
 function screen(){
  return sourcingDesk.tabs()+'<div class="sourcing" id="opp-room" aria-live="polite">正在读取已授权机会…</div>'
 }
 async function load(poll=false){
  const room=$("#opp-room");if(!room||!isHere()){data=[];return}
  const token=++serial;
  try{
   const items=team?await teamRequest("opportunities"):db.settings.opportunities||(showingDemo?await seed():[]);
   if(token!==serial||!room.isConnected)return;
   if(poll&&items.length===data.length&&items.every((r,i)=>r.id===data[i].id&&r.rev===data[i].rev))return;
   if(poll&&$("#modal[open] .opp-form"))$("#modal").close();
   data=items;
   const r=find(sub),owner=r&&r.owner===user()&&writable();
   room.innerHTML=(local()&&showingDemo?'<div class="opp-as"><label>模拟查看身份 <select id="opp-person">'+users.map(u=>'<option '+(u===user()?"selected":"")+'>'+esc(u)+'</option>').join("")+'</select></label>　仅演示按轮次授权，当前浏览器保存全部示例。</div>':"")+
    (sub?(r?details(r,owner):panel(button("← 返回机会列表","open")+"该机会不存在或你没有访问权限。")):list());
  }catch(err){if(token===serial){data=[];room.textContent=err.message;if($("#modal[open] .opp-form"))$("#modal").close()}}
 }
 function list(){
  const items=data.filter(x=>x.members.includes(user()));
  return '<div class="src-head"><div><h1>投资机会</h1><p>按企业和融资轮次独立管理。仅列出你获授权的机会。</p></div><div>'+button("刷新","refresh")+(writable()&&!observer?button("新建机会","create","","primary"):"")+'</div></div>'+
   panel(table(["企业 / 融资轮次","项目经理","授权范围","商业计划书","初筛状态","操作"],items.map(x=>{
    const v=x.versions.at(-1);
    return ['<div class="src-name">'+button(x.company,"open",x.id)+'<small>'+esc(x.round)+'</small></div>',esc(x.owner),x.members.length+" 人可见",v?"V"+v.seq+" · "+esc(v.date):"待提交",x.released?"已转储备":v?.review?"经理已确认":v?"待确认":"待收件",button("查看机会","open",x.id)]
   })))
 }
 const unit=k=>/金额|估值/.test(k)?"（万元）":"";
 const source=v=>v?'<span class="opp-field">'+esc(v.value)+'</span><small>'+esc("第 "+v.number+" "+v.unit)+'</small><details><summary>原文</summary>'+esc(v.excerpt)+'</details>':"—";
 function comparison(r,v,owner){
  const pending=!v.review&&owner;
  const rows=core.differences(r,v.seq-1);
  const flagged=rows.filter(x=>!["一致","新增"].includes(x.status));
  const notice=flagged.length?'<p class="opp-alert">'+esc(flagged.map(x=>x.key+" · "+x.status).join("　 /　"))+'</p>':"";
  rows.sort((a,b)=>Number(a.status==="一致")-Number(b.status==="一致"));
  const body=table(["字段","上版原文值","本版原文值","差异","经理确认"],rows.map(({key,after,before,status})=>{
   const prior=r.versions[v.seq-2]?.review?.result[key],selected=v.review?.result[key];
   const retain="保留"+(prior?" V"+prior.seq+" · "+prior.value:"空值");
   const choose='<select aria-label="'+esc(key)+'" name="'+esc(key)+'" required><option value="">请选择</option>'+after.map((x,i)=>'<option value="'+i+'" '+(status==="一致"&&prior?.value===x.value?"selected":"")+'>'+esc("采纳 · "+x.value)+'</option>').join("")+'<option value="keep">'+esc(retain)+'</option></select>';
   return [esc(key+unit(key)),before.map(source).join("")||"—",after.map(source).join("")||"—",'<span class="src-state" data-status="'+(status==="一致"?"":"待查重")+'">'+status+'</span>',pending?choose:v.review?esc(selected?"V"+selected.seq+" · "+selected.value:"保留空值"):"待经理确认"]
  }));
  if(!pending)return notice+body+(v.review?'<p>'+esc(v.review.date+" · "+v.review.by+"　"+v.review.comment)+'</p>':"");
  return notice+'<form id="opp-confirm">'+body+'<label>初筛意见<textarea required name="comment" rows="2" maxlength="800" placeholder="说明估值、融资金额和其他差异的确认依据"></textarea></label><button type="submit" class="primary">确认本版字段</button></form>'
 }
 function details(r,owner){
  const last=r.versions.at(-1),v=r.versions.find(x=>String(x.seq)===detailMode)||last;
  const edit=!observer&&writable()&&!r.released;
  const actions=(owner?button("管理授权","access",r.id,""):"")+(edit&&(!last||last.review)?button("上传商业计划书","upload",r.id,"primary"):"")+(edit&&owner&&last?.review?button("转入共享储备","release",r.id,""):"");
  const versions=r.versions.map(x=>button("V"+x.seq+(x.review?" 已确认":" 待确认"),"version",x.seq,x===v?"selected":"")).join("");
  const values=Object.entries(r.confirmed).map(([k,t])=>'<div><small>'+esc(k+unit(k))+'</small><strong>'+esc(t.value)+'</strong><small>V'+t.seq+" · 第 "+t.number+" "+t.unit+'</small></div>').join("");
  return '<div class="opp-back">'+button("← 返回机会列表","open")+'　 /　'+esc(r.round)+'</div><div class="src-head"><div><h1>'+esc(r.company)+'</h1><p>'+esc([r.round,"项目经理 "+r.owner,"授权 "+r.members.join("、")].join(" · "))+'</p><p>'+esc(r.summary)+'</p></div><div>'+actions+'</div></div>'+
   (values?panel('<h3>已确认信息'+(r.released?" · 已转共享储备":"")+'</h3><div class="opp-kv">'+values+'</div>'):"")+
   panel('<h3>商业计划书 · 版本核对</h3>'+(v?'<div class="src-filters">'+versions+'</div><div class="opp-doc">'+button(v.name+" ↓","file",v.id)+'　'+esc(v.by+" · "+v.date)+'<small>SHA-256　'+esc(v.hash)+'</small></div>'+comparison(r,v,owner):"上传首版后可逐项核实原文及来源。"))+
   panel('<h3>流转记录</h3>'+r.log.slice().reverse().map(x=>'<p>'+esc([x.date,x.by,x.title,x.detail].join("　·　"))+'</p>').join(""))
 }
 function dialog(title,cmd,content){
  modal(title,'<div class="src-form opp-form">'+content+'<div><button class="primary" type="submit">'+title+'</button></div></div>');
  $("#dialogForm").dataset.opp=cmd
 }
 async function open(cmd,id){
  if(!isHere())return;
  const r=find(sub);
  if(cmd==="refresh")return load();
  if(cmd==="open")return go(id);
  if(cmd==="version")return go(sub,id);
  if(cmd==="create"||cmd==="access"){
   const people=team?await teamRequest("colleagues"):showingDemo?users:[actor()];
   if(!isHere())return;
   const choices=people.filter(n=>n!==actor()).map(n=>'<label><input type="checkbox" name="members" value="'+esc(n)+'" '+(r?.members.includes(n)?"checked":"")+'>'+esc(n)+'</label>').join("");
   return dialog(r?"保存授权":"新建机会",cmd,(r?"":'<label>企业全称<input required name="company" maxlength="120"></label><label>融资轮次<input required name="round" maxlength="40"></label><label>机会说明<textarea required name="summary" maxlength="600"></textarea></label>')+'<b>授权成员 · 默认仅项目经理 '+esc(actor())+' 可见</b>'+choices)
  }
  if(cmd==="release")return dialog("确认转入共享储备",cmd,'<p>仅共享企业名称、简称、融资轮次、录入人和日期。原件、授权名单和初筛意见仍留在本机会。</p><label>企业简称<input required name="short" maxlength="50"></label><label>转入依据<textarea required name="reason" maxlength="500"></textarea></label><label><input required type="checkbox" name="consent"> 确认以上字段可以向资源池成员披露</label>');
  if(cmd==="upload")return dialog("上传商业计划书",cmd,'<label>选择文件（不超过 12 MB）<input name="bp" type="file" required accept=".txt,.docx,.pdf,.jpg,.jpeg,.png"></label><p>按“字段名：内容”识别企业全称、主营业务、融资轮次、拟投资金额、投前估值等。金额请写明单位。PDF 按页定位，Word 按段落定位。</p><p id="opp-progress" role="status"></p>');
  if(cmd==="file"){
   const v=r.versions.find(x=>x.id===id);
   let file;
   if(team){
    const res=await fetch("/api/opportunity-file/"+encodeURIComponent(id),{cache:"no-store"});
    if(!res.ok)throw Error("材料不可访问");file=await res.blob()
   }else if(id.startsWith("opp-sample-"))file=sampleFile(Number(id.split("-")[2]),v.seq);
   else file=await fileStore("readonly",s=>s.get(id));
   if(!file||await hash(file)!==v.hash)throw Error("原件缺失或校验失败");
   download(file,v.name)
  }
 }
 async function save(f){
  const fd=new FormData(f),r=find(sub),cmd=f.dataset.opp||"confirm",b={action:cmd,id:r?.id,rev:r?.rev},id=uid();
  let file;
  if(cmd==="create"||cmd==="access")Object.assign(b,{members:fd.getAll("members"),company:fd.get("company"),round:fd.get("round"),summary:fd.get("summary")});
  if(cmd==="release")Object.assign(b,{short:fd.get("short"),reason:fd.get("reason"),consent:fd.has("consent")});
  if(cmd==="confirm"){
   b.version=r.versions.at(-1).id;b.comment=fd.get("comment");
   b.choices=Object.fromEntries([...fd].filter(([k])=>k!=="comment").map(([k,v])=>[k,v==="keep"?v:Number(v)]))
  }
  if(cmd==="upload"){
   file=fd.get("bp");
   if(!file?.size||file.size>12*1024**2)throw Error("请选择 12 MB 以内的非空文件");
   const word=/\.docx$/i.test(file.name),progress=f.querySelector("#opp-progress");
   progress.textContent="正在读取材料…";
   const body=await extractText(file,t=>progress.textContent=t,"\f");
   if(new Blob([body]).size>2*1024**2)throw Error("提取文字过长，请分拆文件");
   Object.assign(b,{pages:body.split(word?"\n":"\f"),unit:word?"段":"页",hash:await hash(file),name:file.name});
   core.extract(b.pages,b.unit);
   if(team)b.content=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(",")[1]);reader.onerror=()=>no(reader.error);reader.readAsDataURL(file)})
  }
  if(!f.isConnected||!isHere()||observer||sub!==(r?.id||""))return;
  let result;
  if(team){
   result=await teamRequest("opportunities",b);
   if(cmd==="release")await refreshTeam()
  }else{
   const copy=structuredClone(db),items=copy.settings.opportunities??=structuredClone(data);
   const item=core.apply(items,b,{...demoUser,name:actor()},day(),id);
   if(cmd==="release")copy.资源池.unshift(core.resource(item));
   if(file)await fileStore("readwrite",s=>s.put(file,id));
   try{localStorage.setItem(storage,JSON.stringify(copy))}catch(e){if(file)await fileStore("readwrite",s=>s.delete(id));throw e}
   db=copy;result=item
  }
  if(f.dataset.opp)$("#modal").close();
  if(cmd==="create"||detailMode)go(result.id);else await load();
  notice(cmd==="release"?"已转入共享储备":"机会已更新")
 }
 document.addEventListener("submit",async e=>{
  const f=e.target;if(!f.dataset.opp&&f.id!=="opp-confirm")return;
  e.preventDefault();e.stopImmediatePropagation();if(f.dataset.lock)return;
  f.dataset.lock="1";
  try{await save(f)}catch(err){showFailure(err)}finally{delete f.dataset.lock}
 },true);
 document.addEventListener("click",e=>{
  const b=e.target.closest('[data-a^="opp-"]');if(!b)return;
  e.stopImmediatePropagation();open(b.dataset.a.slice(4),b.dataset.v).catch(showFailure)
 },true);
 document.addEventListener("change",e=>{
  if(e.target.id!=="opp-person")return;
  observer=e.target.value===actor()?"":e.target.value;
  if(sub)go();else load()
 });
 setInterval(()=>{if(team&&isHere()&&!document.hidden)load(true)},12000);
 window.addEventListener("focus",()=>{if(team&&isHere())load(true)});
 return {screen,allowed,load}
})();
