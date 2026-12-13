"use strict";
const externalDesk=(()=>{
 const kinds=["工商变更","融资动态","司法风险","监管公告","舆情"];
 const now=()=>new Date().toISOString();
 const present=x=>x!==null&&x!==undefined&&String(x).trim()!=="";
 const date=x=>x?new Date(x).toLocaleString("sv-SE",{hour12:false}):"未记录";
 const amount=x=>x==null?"未披露":Number(x).toLocaleString("zh-CN",{maximumFractionDigits:6})+" 万元";
 const run=(provider,kind,count,detail,options={})=>({provider,kind,count,detail,at:now(),status:count==null?"失败":"成功",...options});
 const jump=(label,section,filter="")=>btn(label,"cloudGo",JSON.stringify(["投后管理","",section,filter]),"link");
 const control=(label,key,id="",style="")=>btn(label,"feed-"+key,id,style);
 function money(v){
  if(!present(v))return null;
  if(!["string","number"].includes(typeof v)||!/^\d{1,12}(\.\d{1,6})?$/.test(String(v)))throw Error("请核对金额，单位万元，未知请留空");
  return Number(v);
 }
 const stable=(x)=>JSON.stringify([x.date,x.title,x.type,x.url||"",x.amount??null]);
 const trials=[
  ["工商变更","示例登记信息库","经营范围增加技术服务，需核查投资协议限制。","P0"],
  ["融资动态","示例融资数据库","披露新一轮股权融资，需核对股权稀释。","P7",3600],
  ["司法风险","示例司法信息库","合同争议已撤诉，公告列示未履行金额为零。","P6",0],
  ["监管公告","示例公告平台","控股股东发布股权质押解除公告。","P0"],
  ["舆情","示例资讯平台","主要客户调整采购周期，需向管理层核实。","P7"],
  ["融资动态","示例融资数据库","战略投资交割公告，未披露本轮金额。","P0",null]
 ];
 function demo(d,kind,failed,stamp=now()){
  const rows=d.settings.watchFeed??=[],log=d.settings.externalRuns??=[];
  for(const k of kind?[kind]:kinds){
   const matches=trials.filter(x=>x[0]===k),provider=matches[0][1];
   const opts={demo:true,at:stamp};
   if(failed){log.unshift(run(provider,k,null,"模拟请求超时，保留上次结果。",opts));continue}
   let count=0,missing=0;
   for(const [type,source,title,project,value] of matches){
    if(!d.直投项目管理.some(p=>p.id===project))continue;
    const id="sample-"+project+"-"+type;
    if(value===null)missing++;
    const old=rows.find(x=>x.id===id);
    if(old)old.fetchedAt=stamp;
    else rows.unshift({id,project,type,source,title,...(value===undefined?{}:{amount:value}),date:"2026-09-28",fetchedAt:stamp,demo:true});
    count++;
   }
   log.unshift(run(provider,k,count,missing?missing+" 条金额未披露，待核对。":"已按项目核对，重复事件不再新增。",opts));
  }
 }
 function save(items,events=[]){
  const copy=structuredClone(db);
  (copy.settings.externalRuns??=[]).unshift(...items);
  (copy.settings.watchFeed??=[]).unshift(...events);
  localStorage.setItem(storage,JSON.stringify(copy));db=copy;
 }
 function fileResult(file,payload,result,reason){
  const name=String(file?.name||"文件").slice(0,120);
  const sources=Array.isArray(payload?.items)?[...new Set(payload.items.map(x=>x?.source).filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim().slice(0,100)))]:[];
  const provider=sources.length?sources.slice(0,3).join("、")+(sources.length>3?" 等 "+sources.length+" 家":""):"未识别来源";
  const at=now(),rows=result?.rows||[];
  const info=result?"新增 "+rows.length+" 条 · 重复 "+result.skipped+" 条 · 未匹配 "+result.unmatched+" 条":reason;
  save([run(provider,"文件导入",result?payload.items.length:null,info,{at,scope:name})],rows.map(x=>({...x,fetchedAt:at})));
 }
 function seed(d){
  demo(d,"",false,"2026-10-08T01:15:00.000Z");
  demo(d,"融资动态",true,"2026-10-09T02:30:00.000Z");
 }
 function stateTag(x){
  return '<span class="feed-status'+(x.status==="成功"?"":x.status==="失败"?" failed":" partial")+'">'+esc(x.status)+'</span>';
 }
 function renderLog(log){
  if(!log.length)return '<p class="feed-note">尚无采集记录。导入授权文件或同步后，可在此核对结果。</p>';
  const by=new Map();
  for(const r of log){
   const key=JSON.stringify([r.provider,r.kind,r.scope]);
   if(!by.has(key))by.set(key,{latest:r});
   if(r.status==="成功"&&!by.get(key).last)by.get(key).last=r;
  }
  const counts=n=>n==null?"未取得":esc(n)+" 条";
  return table(["数据供应方 / 范围","数据类别","最近采集","状态","本次返回","最近成功","操作"],[...by.values()].map(({latest:x,last})=>[
   esc(x.provider)+(x.scope?"<br><small>"+esc(x.scope)+"</small>":""),esc(x.kind),date(x.at),stateTag(x),counts(x.count),
   last?date(last.at)+(last===x?"":"<br>当时返回 "+counts(last.count)):"暂无",
   control("记录","history",String(log.indexOf(x)),"link")+(x.demo&&x.status==="失败"?control("重试","retry",x.kind,"link"):"")
  ]));
 }
 let history=[];
 function logTable(){
  const failed=history.filter(x=>x.status==="失败").length;
  return '<div class="bar"><h3>数据供应方</h3>'+control((team?"近期记录 · ":"全部记录 · ")+history.length,"history","","link")+'</div>'+renderLog(history)+
   (failed?'<p class="feed-note">所列记录中有 '+failed+' 次失败。失败时本次返回量未知，已登记线索仍按原采集时间显示。</p>':"");
 }
 function trail(idx){
  const target=idx!==""?history[+idx]:null;
  const rows=history.filter(x=>!target||x.kind===target.kind&&x.provider===target.provider&&x.scope===target.scope);
  modal("采集记录"+(target?" · "+target.provider:""),table(["采集时间","供应方 / 范围","类别","结果","返回条数","说明"],rows.map(x=>[date(x.at),esc(x.provider)+(x.scope?"<br>"+esc(x.scope):""),esc(x.kind),stateTag(x),x.count==null?"未取得":esc(x.count),esc(x.detail)])));
 }
 async function load(){
  const host=$("#feed-log");if(!host)return;
  try{
   const list=await teamRequest("source-runs");
   if(host.isConnected){history=list;host.innerHTML=logTable()}
  }catch{if(host.isConnected)host.textContent="采集记录暂不可用，请稍后刷新。"}
 }
 function screen(){
  if(scopedReader())return "<p>当前查阅范围不含外部数据。</p>";
  const feed=db.settings.watchFeed||[];
  history=team?[]:db.settings.externalRuns||[];
  const demoMode=!team&&showingDemo;
  if(team)queueMicrotask(load);
  const controls=team?(team.user.role==="管理员"&&team.services.watch?btn("同步授权风险源","watchSync","","primary"):"")+control("刷新记录","refresh"):
   (demoMode?control("同步演示数据","demo","","primary")+control("模拟融资源超时","timeout"):"")+btn("导入风险线索","watchImport");
  const choices=["全部",...new Set(feed.map(x=>x.type))],selected=choices.includes(sub)?sub:"全部";
  const signals=new Map(riskMonitor.signals(db,day()).filter(x=>x.feed).map(x=>[x.feed,x]));
  const shown=feed.filter(x=>selected==="全部"||x.type===selected);
  const sample=demoMode&&!shown.length&&selected==="全部";
  const info=team?"采集时间为系统收到结果的时间，事件日期来自供应方。":demoMode?"样例不会请求外部平台。上传授权 JSON 时按统一社会信用代码匹配项目。":"仅在本机导入授权 JSON，按信用代码匹配项目。";
  return '<div class="feed-desk"><div class="bar"><h3>外部数据采集</h3><div>'+controls+'</div></div><p class="feed-note">'+info+' 线索须经人工核实，不直接修改财务数据。</p>'+
   '<div id="feed-log">'+(team?"正在读取采集记录…":logTable())+'</div>'+
   '<div class="bar"><h3>企业线索 · '+shown.length+'</h3>'+jump("进入风险监测 →","风险监测")+'</div>'+
   '<div class="pills">'+choices.map(k=>btn(k,"cloudGo",JSON.stringify(["投后管理","","外部数据",k]),k===selected?"active":"")).join("")+'</div>'+
   (shown.length?table(["关联企业","类型","日期 / 事项","金额","来源 / 采集时间","核实"],shown.map(x=>{
    const p=db.直投项目管理.find(p=>p.id===x.project);
    return [p?btn(p.企业全称||p.项目名称,"cloudGo",JSON.stringify(["直投项目管理",x.project,"企业概况","","post"]),"link"):"原档案缺失",
     esc(x.type),esc(x.date)+"<br>"+esc(x.title),x.type==="融资动态"||Object.hasOwn(x,"amount")?amount(x.amount):"—",
     (x.url&&/^https:\/\//.test(x.url)?safeLink(x.url,x.source):esc(x.source))+"<br><small>"+date(x.fetchedAt)+"</small>",signals.has(x.id)?riskMonitor.controls(signals.get(x.id)):"非在管"];
   })):sample?'<p>样例预览 · 点击同步演示数据后登记</p>'+table(["类型","供应方","示例线索"],trials.map(x=>x.slice(0,3))):'<p>该范围尚未登记线索。</p>')+'</div>';
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="feed-"]');if(!el||el.disabled||scopedReader()||page!=="投后管理"||group!=="外部数据")return;
  const a=el.dataset.a.slice(5),id=el.dataset.v;
  if(a==="history")return trail(id);
  if(team)return load();
  if(!showingDemo||!["demo","timeout","retry"].includes(a))return;
  try{
   const copy=structuredClone(db);
   demo(copy,a==="demo"?"":a==="timeout"?"融资动态":id,a==="timeout");
   localStorage.setItem(storage,JSON.stringify(copy));db=copy;
   const target=$(".post-content");target.innerHTML=screen();
   notice(a==="timeout"?"已记录模拟超时，原线索保留":"已完成演示同步");
  }catch(err){showFailure(err)}
 });
 return {screen,seed,kinds,stable,money,fileResult,date,amount};
})();
