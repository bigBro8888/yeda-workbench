"use strict";
const weeklyDesk=(()=>{
 const title="经营周报",home=()=>page==="首页"&&group===title;
 const jump=id=>navigate("首页","",title,id);
 const action=(text,op,v="",cls="link")=>btn(text,"wk-"+op,v,cls);
 const rpc=(action,body={})=>teamRequest("weekly",{action,...body});
 const example=()=>showingDemo&&demoData.mode==="weekly";
 const last=()=>weeklyCore.lastSunday(example()?"2026-12-07":day());
 const storeKey=()=>demoData.storageKey("yeda.weekly.v1");
 const read=()=>JSON.parse(localStorage.getItem(storeKey())||'{"items":[]}');
 const save=x=>localStorage.setItem(storeKey(),JSON.stringify(x));
 function add(box,end){
  if(!box.items.some(x=>x.end===end)){
   const data=weeklyCore.compile(db,end);
   box.items.push({...data,id:uid(),sender:showingDemo?"演示工作台":"浏览器工作台",created:day()});
   box.items.sort((a,b)=>b.end.localeCompare(a.end));
  }
  return box.items.find(x=>x.end===end);
 }
 async function inbox(){
  if(team)return rpc("list");
  const box=read();
  const count=box.items.length;
  if(!count&&showingDemo){
   for(const d of ["2026-11-22","2026-11-29","2026-12-06"])if(d<=last())add(box,d);
   box.subscribed=true;
  }
  if(box.subscribed&&!box.items.some(x=>x.end===last()))add(box,last());
  if(box.items.length!==count)save(box);
  return {subscribed:box.subscribed,items:box.items.map(r=>({...r,ending:r.end}))};
 }
 async function load(id){
  if(team)return rpc("read",{id});
  const box=read(),r=box.items.find(x=>x.id===id);
  if(!r)throw Error("该周报不在当前浏览器档案中");
  if(!r.opened){r.opened=day();save(box)}
  return r;
 }
 const period=end=>weeklyCore.shift(end,-6)+" 至 "+end;
 function tools(box){
  return '<div class="wk-actions">'+action(box.subscribed?"取消订阅":"订阅周报","subscribe",box.subscribed?"0":"1","")+
   action("生成上周周报","create","","")+(team?.user.role==="管理员"?action("投递给成员","send","","primary"):"")+'</div>';
 }
 function banner(){
  return '<div class="wk-banner"><strong>经营周报</strong><span class="wk-info"></span>'+action("查看周报","open")+'</div>';
 }
 function shell(){
  return '<div class="wk-page"><div class="wk-top">'+action("← 返回工作台","back")+'<span>工作台　/　经营周报</span></div><div id="wk-reader" aria-live="polite">正在核验周报…</div></div>';
 }
 function dates(box,report){
  return '<select aria-label="历史周报" id="wk-dates">'+box.items.map(x=>'<option value="'+esc(x.id)+'" '+(report.id===x.id?"selected":"")+'>'+period(x.ending)+(x.opened||report.id===x.id?"":" · 未读")+'</option>').join("")+'</select>';
 }
 function documentBody(box,r){
  const rows=r.items,open=rows.filter(x=>!x.closed),fresh=rows.filter(x=>x.fresh).length;
  const closed=rows.length-open.length,late=rows.filter(x=>x.late).length;
  const metrics=r.limited?[["授权项目",r.projects],["已披露风险",rows.length],["周内发生",fresh]]:
   [["周末未销号",open.length],["本周新增",fresh],["逾期未结",late],["本周销号",closed],["项目跟进",r.follows.length]];
  const summary=r.limited?"按已授权的风险记录及发生日汇总。未开放的整改日志和期限不参与计算。":
    "本期覆盖 "+r.projects+" 个项目。期初未销号 "+r.before+" 项，周末 "+open.length+" 项。"+
    (late?"其中 "+late+" 项已超过整改期限，请优先核查。":"");
  return '<div class="wk-head"><div><h1>经营周报</h1>'+dates(box,r)+'</div>'+tools(box)+'</div>'+
   '<article class="wk-sheet"><header><span>投资运营　 /　 每周复盘</span><span>'+esc(r.sender+" · "+r.created.slice(0,10)+(r.revision!=null?" · 底稿 "+r.revision:""))+'</span></header>'+
   '<h2>'+period(r.end)+'</h2><p>'+summary+'</p><div class="wk-metrics">'+metrics.map(([k,v])=>'<div><span>'+k+'</span><b'+(k==="逾期未结"&&v?' class="wk-warn"':'')+'>'+v+'</b></div>').join("")+'</div></article>'+
   '<section class="wk-list"><div class="wk-head"><h2>'+(r.limited?"授权风险":"异常与跟进")+'</h2>'+
   (team?action("复制周报链接","copy",r.id):"")+'</div><div id="wk-filters"></div><div id="wk-rows"></div></section>';
 }
 const filters=new Map();
 function entries(r){
  const sets=r.limited?[["全部",r.items],["本周发生",r.items.filter(x=>x.fresh)]]:
   [["未销号",r.items.filter(x=>!x.closed)],["逾期",r.items.filter(x=>x.late)],["新增",r.items.filter(x=>x.fresh)],["已销号",r.items.filter(x=>x.closed)],["项目跟进",r.follows]];
  const current=sets.find(x=>x[0]===filters.get(r.id))||sets.find(x=>x[1].length)||sets[0];
  $("#wk-filters").innerHTML=sets.map(([name,items])=>'<button type="button" data-name="'+name+'" aria-pressed="'+(current[0]===name)+'">'+name+' '+items.length+'</button>').join("");
  $("#wk-filters").onclick=e=>{
   const b=e.target.closest("[data-name]");if(!b)return;
   filters.set(r.id,b.dataset.name);entries(r);
  };
  const records=current[1],follow=current[0]==="项目跟进";
  $("#wk-rows").innerHTML=records.length?records.map((x,i)=>
   '<div class="wk-row"><div><div class="wk-meta"><b class="'+(x.late?"wk-warn":"")+'">'+esc(x.late?"逾期 · "+x.status:follow?"项目跟进":[x.level,x.status].filter(Boolean).join(" · "))+'</b><span>'+esc(x.date)+'</span></div>'+
   '<h3>'+action(x.name,"project",i)+'</h3><p>'+esc(x.text||"查看原始记录")+'</p><small>'+esc([x.owner?(follow?"记录人 ":"负责人 ")+x.owner:x.manager?"项目经理 "+x.manager:"",x.due?"截止 "+x.due:"",x.next?"下一步 "+x.next:""].filter(Boolean).join("　·　"))+'</small></div>'+
   action("查看项目 →","project",i)+'</div>').join(""):'<p>截至本周末没有符合该分类的记录。</p>';
  $("#wk-rows").onclick=async e=>{
   const el=e.target.closest('[data-a="wk-project"]');if(!el||el.disabled)return;
   const x=records[el.dataset.v];el.disabled=true;
   try{
    if(team){
     const check=await rpc("jump",{id:r.id,target:x.target});
     if(!el.isConnected)return;
     if((scopedReader()&&check.scopeVersion!==team.scopeVersion)||check.revision!==team.revision){location.reload();return}
    }
    if(!db.直投项目管理.some(p=>p.id===x.target))throw Error("原项目已不可查阅");
    if(x.section==="项目概况")navigate("直投项目管理",x.target);
    else navigate("直投项目管理",x.target,"投后管理",x.section,"post");
   }catch(error){notice(error.message);if(team)render()}finally{el.disabled=false}
  };
 }
 async function mount(){
  const box=home()?$("#wk-reader"):$(".wk-info");
  if(!box)return;
  try{
   const list=await inbox();
   if(!box.isConnected)return;
   if(!home()){
    if(team)box.dataset.marker=list.marker;
    const n=list.items.filter(x=>!x.opened).length;
    box.textContent=(list.items.length?period(list.items[0].ending)+(n?" · "+n+" 份未读":" · 已读"):"按周查看风险与项目跟进")+(list.subscribed?" · 已订阅":"");
    return;
   }
   const id=sub||list.items[0]?.id;
   const note='<p class="wk-note">'+(example()?"演示基准日为 2026-12-07。":"")+(team?"订阅后，系统每周一向本站工作台投递上周周报。链接仅本人可用，范围变化后需重新生成。":"周报保存在此浏览器。订阅后，每周首次打开工作台时生成上周周报。")+' 同一范围每周保留一版，打开项目可查看最新进展。</p>';
   if(!id){box.innerHTML='<div class="wk-head"><h1>经营周报</h1>'+tools(list)+'</div>'+note;return}
   const r=await load(id);
   if(!box.isConnected)return;
   box.innerHTML=documentBody(list,r)+note;
   $("#wk-dates").onchange=e=>jump(e.target.value);
   entries(r);
  }catch(error){
   if(!box.isConnected)return;
   box.innerHTML='<p>'+esc(error.message)+'</p>'+(home()&&sub?action("返回周报列表","open"):"");
  }
 }
 document.addEventListener("click",async e=>{
  const b=e.target.closest('[data-a^="wk-"]');if(!b||b.disabled)return;
  const {a,v}=b.dataset;b.disabled=true;
  try{
   if(a==="wk-back")navigate("首页");
   if(a==="wk-open")jump("");
   if(a==="wk-subscribe"){
    if(team)await rpc("subscribe",{enabled:v==="1"});
    else save({...read(),subscribed:v==="1"});
    render();notice(v==="1"?"已订阅经营周报":"已取消订阅，历史周报保留");
   }
   if(a==="wk-create"){
    let id;
    if(team)id=(await rpc("send")).id;
    else{const box=read();id=add(box,last()).id;save(box)}
    jump(id);
   }
   if(a==="wk-copy"){
    const u=new URL(location.href);u.hash=["首页","",title,v].map(encodeURIComponent).join("/");
    await navigator.clipboard.writeText(u.href);notice("已复制本人专用链接");
   }
   if(a==="wk-send"){
    const users=await teamRequest("accounts");
    modal("投递经营周报",'<p>按接收人的可见范围生成上周周报，投递到其工作台。已投递版本不会重复生成。</p><label>接收人<select name="wkUser">'+
     users.filter(x=>x.role!=="授权查阅"&&x.name!==actor()).map(x=>'<option value="'+esc(x.name)+'">'+esc(x.name+" · "+x.role)+'</option>').join("")+'</select></label>'+action("确认投递","confirm","","primary"));
   }
   if(a==="wk-confirm"){
    const recipient=b.form.elements.wkUser.value;if(!recipient)throw Error("请先添加接收人");
    const out=await rpc("send",{recipient});$("#modal").close();notice(out.reused?"本周已投递":"已投递到接收人工作台");
   }
  }catch(error){showFailure(error)}finally{b.disabled=false}
 });
 return {banner,mount,shell,home};
})();
