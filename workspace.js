"use strict";
const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const showingDemo=typeof demoData!=="undefined"&&demoData.enabled;
const storage=showingDemo?demoData.storage:"yeda.equity.reference.1";
const savedData=team?null:localStorage.getItem(storage);
let db=team?structuredClone(team.data):savedData?JSON.parse(savedData):showingDemo?demoData.create():investor.example(),tabs=["首页"],opened=new Set(),page="首页",rid="",group="",sub="",query="",filter="",advanced=false,number=1,size=10,work="我的待办",post=false,formState=null;
const day=()=>new Date().toLocaleDateString("sv-SE"),uid=()=>crypto.randomUUID(),btn=(text,a,v="",cls="")=>'<button type="button" class="'+cls+'" data-a="'+a+'" data-v="'+esc(v)+'">'+esc(text)+'</button>',title=t=>'<h2 class="sectionTitle">'+esc(t)+'</h2>',panel=(t,cls="")=>'<section class="panel '+cls+'">'+t+'</section>',fund=()=>["自管基金","参股基金"].includes(page),proj=()=>page==="直投项目管理",keyfield=()=>fund()?"基金名称":(fields[page]||"名称").split(" ")[0],record=()=>db[page]?.find(r=>r.id===rid),first=(...items)=>items.find(x=>x!==undefined&&x!==null&&x!=="")??"—";
upgradeNotes(db);
if(!team&&showingDemo&&!db.settings.sourcing)sourcingCore.seed(db);
async function persist(){if(team)return sharedSave("state",{data:structuredClone(db)});localStorage.setItem(storage,JSON.stringify(db))}
function notice(t){$("#toast").textContent=t;clearTimeout(notice.timer);notice.timer=setTimeout(()=>$("#toast").textContent="",2200)}
let detailMode="",projectView="阶段看板",fundView="卡片视图";
function projectDetailMode(){return detailMode||((group!=="文档资料"&&group in projectPostGroups)?"post":"pre")}
// One entry per browser visit. Work tabs point to the most recent visit in each module.
const workspaceNav=(()=>{
 const visits=new Map(),workTabs=new Map(),postTabs=new Map(),lists=new Map();
 const fundViews=new Map(),reports=new Map();
 let current=null,pending=null,lastBusinessReport=null;
 const isRecord=([name,id])=>!!id&&["自管基金","参股基金","直投项目管理"].includes(name);
 const section=path=>path[2]||"在管项目";
 const hasSubject=path=>isRecord(path)||path[0]==="下级基金";
 const fundScope=id=>["all","all-sample"].includes(id)?id:"single";
 const source=()=>current?.parent?.path;
 const fromList=()=>source()?.[0]===page&&!source()[1];
 const isExample=([name,id])=>name==="驾驶舱"?id===cashAudit.demoId:
  ["投资报告","数据穿透","下级基金","募资管理"].includes(name)&&id==="sample";
 function sourceLabel(path){
  const [name,id,g]=path;
  if(name==="首页")return g==="经营周报"?"经营周报":"工作台";
  if(name==="投后管理")return section(path);
  if(name==="驾驶舱"&&g)return "驾驶舱 · "+g;
  if(name==="投资报告"&&g)return g;
  if(name==="经营管理"&&path[2])return path[2];
  if(name==="下级基金"&&id)return allFunds().find(f=>f.id===id)?.基金简称||name;
  if(isRecord(path)){
   const r=db[name].find(x=>x.id===id);
   return r?.基金简称||r?.项目名称||r?.基金名称||name;
  }
  return pageLabel(name);
 }
 function returnTarget(r){
  const path=source();
  if(isExample([page,rid])&&(!path||path[0]===page&&!isExample(path))){
   const label=page==="投资报告"?"业务档案":"业务数据";
   if(path)return [label,"sourceBack"];
   if(page==="投资报告")return [label,"businessReport"];
   return [label,"rootBack",JSON.stringify([page,"",page==="驾驶舱"?"财务分析":""])];
  }
  if(path)return [r&&fromList()?"列表":sourceLabel(path),"sourceBack"];
  if(r&&proj()&&projectDetailMode()==="post")return ["投后管理","workspaceTab","投后管理"];
  if(r)return ["列表","listBack",page];
  if(page==="下级基金")return ["数据穿透","rootBack",JSON.stringify(["数据穿透",rid])];
 }
 // Returning to a visit and navigating up to a module are distinct when following a cross-module link.
 function drawPath(){
  const view=$("#view"),r=(fund()||proj())&&record();
  view.querySelector(":scope > .workspace-path")?.remove();
  const target=returnTarget(r);
  if(!target)return;
  const [label,action,value]=target;
  const crumbs=[];
  const item=(text,op,key)=>crumbs.push(op?btn(text,op,key):'<span title="'+esc(text)+'">'+esc(text)+'</span>');
  const here=text=>crumbs.push('<span aria-current="page" title="'+esc(text)+'">'+esc(text)+'</span>');
  if(r){
   const overview=Object.keys(currentGroups())[0];
   const title=r.基金简称||r.企业简称||r.项目名称||r.基金名称||"档案";
   item(pageLabel(page),fromList()||action==="listBack"?"":"listBack",page);
   item(title,group===overview?"":"cloudGo",JSON.stringify([page,rid,overview,"",proj()?projectDetailMode():""]));
   if(sub&&sub!==group)item(group);
   here(sub||group);
  }else{
   const name=page==="首页"?"工作台":pageLabel(page);
   const sectionTitle=page==="投后管理"?$(".post-tabs [aria-pressed=true]")?.textContent:
    page==="投资报告"?$("#iv-type")?.value:page==="驾驶舱"||page==="经营管理"?group:
    investor.pages.includes(page)?allFunds().find(f=>f.id===$("#iv-root")?.value)?.基金简称||$("#iv-root")?.selectedOptions[0]?.textContent:"";
   if(sectionTitle)item(name);
   here(sectionTitle||name);
  }
  const nav=document.createElement("nav");
  nav.className="workspace-path";
  nav.setAttribute("aria-label","面包屑导航");
  nav.innerHTML=btn("‹ 返回"+label,action,value,"path-back")+
   '<ol>'+crumbs.map(c=>'<li>'+c+'</li>').join("")+'</ol>';
  const back=nav.firstElementChild;
  back.title="返回"+label;
  back.setAttribute("aria-label",back.textContent);
  back.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.5 10H3.5m6-6-6 6 6 6"/></svg><span>'+esc(back.title)+'</span>';
  view.prepend(nav);
 }
 function remember(){
  if(!current)return;
  const view=$("#view");
  current.state={query,filter,advanced,number,size,post,work,projectView,fundView,
   facets:{...facets},docFilter:{...docFilter},chosenCategory,reading:view.classList.contains("reading"),scroll:view.scrollTop};
  current.state.lens=fundLens.capture(view);
  current.state.light=view.querySelector('[data-health][aria-pressed=true]')?.dataset.health;
  current.state.blocks=Array.from(view.querySelectorAll(".rv-block,.iv-nest,.ir-life details,.ir-list details"),el=>el.open);
  current.state.branches=Array.from(view.querySelectorAll(".iv-toggle"),el=>el.getAttribute("aria-expanded")==="true");
  current.state.scrolls=[...view.querySelectorAll(".tablewrap,.cy-board,.fl-body,.pm-track,.ir-list,.ir-life ol")].map(el=>[el.scrollLeft,el.scrollTop]);
  const [name,id]=current.path;
  if(!tabs.includes(name))return;
  workTabs.set(name,current);
  if(name==="投后管理")postTabs.set(section(current.path),current);
  if(name==="数据穿透")fundViews.set(fundScope(id),current);
  if(name==="投资报告"&&$("#iv-type")){
   const subject=id||$("#iv-root option[selected]")?.value||$("#iv-root option")?.value;
   const kind=$(".iv-type-list .active").dataset.v;
   reports.set(JSON.stringify([subject,kind]),current);
   if(subject!=="sample")lastBusinessReport=current;
  }
  if((fund()||proj())&&!id)lists.set(name,current);
 }
 function open(path,restore=null,root=false){
  const hash="#"+path.map(encodeURIComponent).join("/");
  if(hash===location.hash&&!restore&&!root){
   document.body.classList.remove("reveal");
   render();
   return;
  }
  pending={hash,restore,root};
  if(hash===location.hash)route();
  else location.hash=hash;
 }
 function parentFor(path){
  if(!current)return null;
  const [name,id]=path,previous=current.path;
  if(name===previous[0]&&isExample(path)!==isExample(previous)){
   if(isExample(path))return current;
   if(current.parent?.path[0]===name)return current.parent.parent;
  }
  if(name===previous[0]&&(!hasSubject(path)||id===previous[1]))return current.parent;
  // Following a link back to an ancestor must not create a pair of circular return links.
  for(let entry=current.parent;entry;entry=entry.parent){
   if(entry.path[0]===name&&(!hasSubject(path)||entry.path[1]===id))return entry.parent;
  }
  return current;
 }
 function enter(path){
  const next=pending?.hash===location.hash?pending:null;
  pending=null;
  const saved=window.history.state?.yeda;
  const previous=next?next.restore:visits.get(saved?.id);
  let parent=null;
  if(previous)parent=previous.parent;
  else if(next&&!next.root)parent=parentFor(path);
  else if(!next&&saved?.source)parent={path:saved.source};
  const previousId=next?current?.id:saved?.previous;
  current={path,parent,id:!next&&saved?.id||crypto.getRandomValues(new Uint32Array(2)).join("-")};
  visits.set(current.id,current);
  if(visits.size>120)visits.delete(visits.keys().next().value);
  window.history.replaceState({yeda:{id:current.id,previous:previousId,source:parent?.path}}, "");
  return previous?.state;
 }
 function resume(entry,name){
  if(entry)open(entry.path,entry);
  else open([name,"","",""],null,true);
 }
 function close(name){
  tabs=tabs.filter(t=>t!==name);
  workTabs.delete(name);
  lists.delete(name);
  if(name==="投后管理")postTabs.clear();
  if(name==="数据穿透")fundViews.clear();
  if(name==="投资报告"){reports.clear();lastBusinessReport=null}
  if(page!==name)return menu();
  const next=tabs.at(-1)||"首页";
  resume(workTabs.get(next),next);
 }
 function switchSection(name){
  if(section(current.path)===name)return;
  const path=postTabs.get(name)?.path||["投后管理","",name,""];
  open(path);
 }
 function switchFundScope(scope){
  if(scope===fundScope(rid))return;
  const saved=fundViews.get(scope);
  if(saved)return open(saved.path,{state:saved.state,parent:current.parent});
  if(scope==="all-sample")return navigate("数据穿透",scope,"持仓对比","2026-06-30","2026-03-31");
  navigate("数据穿透",scope==="single"?(rid==="all-sample"?"sample":""):scope,"",sub);
 }
 function switchReport(kind){
  const subject=$("#iv-root").value;
  const saved=reports.get(JSON.stringify([subject,kind]));
  if(saved)return open(saved.path,{state:saved.state,parent:current.parent});
  navigate("投资报告",subject,kind);
 }
 function leaveReportExample(){
  if(lastBusinessReport)return resume(lastBusinessReport,"投资报告");
  navigate("投资报告","",group,sub);
 }
 function setCollection(year,term,mode){
  current.path=["投后管理",year,"收集中心",term,mode];
 }
 return {remember,enter,open,source,drawPath,setCollection,close,switchSection,switchFundScope,switchReport,leaveReportExample,
  back:()=>{
   if(current?.parent?.id&&window.history.state?.yeda?.previous===current.parent.id)window.history.back();
   else resume(current?.parent,page);
  },
  list:()=>resume(lists.get(page),page),
  tab:name=>{if(name!==page)resume(workTabs.get(name),name)}};
})();
function navigate(n,id="",g="",s="",mode=""){
 workspaceNav.open([n,id,g,s,...(mode?[mode]:[])]);
}
function route(){
 const view=$("#view"),previousPage=page,previousGroup=group;
 const oldScroll=view.scrollTop;
 const previousSource=JSON.stringify(workspaceNav.source());
 const active=document.activeElement;
 const postTab=active.closest(".post-tabs");
 const recordStrip=[".rv-tabs",".rv-subtabs",".rv-modes"].find(strip=>active.closest(".rv-header "+strip));
 const previousLeft=$(".post-tabs")?.scrollLeft||0;
 workspaceNav.remember();
 let values;
 try{values=location.hash.slice(1).split("/").map(decodeURIComponent)}
 catch{values=["首页"];notice("链接格式错误，已返回工作台")}
 [page,rid="",group="",sub="",detailMode=""]=values;
 if(!(page==="经营管理"&&typeof ops!=="undefined"&&ops.enabled())&&!investor.pages.includes(page)&&page!=="募资管理"&&page!=="投后管理"&&page!=="财报总览"&&(!Object.hasOwn(db,page)||!Array.isArray(db[page])))page="首页";
 if(!tabs.includes(page))tabs.push(page);
 for(const [n,,...kids] of groups)if(kids.includes(page))opened.add(n);
 if(proj()&&group==="投后管理"&&sub==="现金流"){group="权益管理";sub="资金流水";detailMode="post"}
 if(proj()&&group==="投后管理"&&sub==="退出计划"){group="投资退出";detailMode="post"}
 const state=workspaceNav.enter([page,rid,group,sub,detailMode]);
 query=filter="";facets={};chosenCategory="";advanced=post=false;number=1;size=fund()?5:10;
 docFilter={folder:"",name:"",uploader:""};
 if(state){
  ({query,filter,advanced,number,size,post,work,projectView,fundView,chosenCategory}=state);
  facets={...state.facets};docFilter={...state.docFilter};
 }
 document.body.classList.remove("reveal");
 document.querySelectorAll("dialog[open]").forEach(dialog=>dialog.close());
 const samePost=previousPage==="投后管理"&&page===previousPage;
 const sameFilter=active.closest(".post-content")&&active.id;
 if(samePost&&$(".post-content")&&previousSource===JSON.stringify(workspaceNav.source())){
  cloud.switchPost();
  workspaceNav.drawPath();
 }
 else render();
 revealMenuItem();
 if(recordStrip)$(".rv-header "+recordStrip+" [aria-pressed=true]")?.focus({preventScroll:true});
 if(sameFilter&&samePost)document.getElementById(sameFilter)?.focus({preventScroll:true});
 if(state?.reading&&$("#read-mode"))$("#read-mode").click();
 if(state?.lens)fundLens.restore(view,state.lens);
 if(state?.light)view.querySelector('[data-health="'+state.light+'"]')?.click();
 if(state?.blocks)view.querySelectorAll(".rv-block,.iv-nest,.ir-life details,.ir-list details").forEach((el,i)=>{
  if(i<state.blocks.length)el.open=state.blocks[i];
 });
 if(state?.branches)view.querySelectorAll(".iv-toggle").forEach((el,i)=>{
  if(i<state.branches.length)investor.setBranch(el,state.branches[i]);
 });
 if(state?.scrolls){
  view.querySelectorAll(".tablewrap,.cy-board,.fl-body,.pm-track,.ir-list,.ir-life ol").forEach((el,i)=>{
   if(state.scrolls[i])el.scrollTo(...state.scrolls[i]);
  });
 }
 const tab=$('.post-tabs [aria-pressed="true"]');
 if(tab){
  const strip=tab.parentElement;
  strip.scrollLeft=previousLeft;
  revealButton(tab);
  if(postTab)tab.focus({preventScroll:true});
 }
 const limit=tab?$(".post-panel").getBoundingClientRect().top-view.getBoundingClientRect().top+view.scrollTop:0;
 const keep=samePost&&(previousGroup===group||postTab);
 view.scrollTop=state?.scroll??(keep?(previousGroup===group?oldScroll:Math.min(oldScroll,limit)):0);
}
function revealButton(button){
 if(!button)return;
 const strip=button.closest(".post-tabs,.rv-tabs,.rv-subtabs,.categoryNav,#tabs");
 const bounds=strip.getBoundingClientRect(),rect=button.getBoundingClientRect();
 if(rect.left<bounds.left)strip.scrollLeft+=rect.left-bounds.left-6;
 else if(rect.right>bounds.right)strip.scrollLeft+=rect.right-bounds.right+6;
}
function revealMenuItem(){
 const nav=$("#menu"),selected=nav.querySelector(".on");
 if(!selected||!nav.clientHeight)return;
 const area=nav.getBoundingClientRect(),rect=selected.getBoundingClientRect();
 if(rect.top<area.top)nav.scrollTop+=rect.top-area.top-5;
 else if(rect.bottom>area.bottom)nav.scrollTop+=rect.bottom-area.bottom+5;
}
function revealActiveTabs(){
 for(const selector of ["#tabs .on",".post-tabs [aria-pressed=true]",".rv-header .rv-tabs .active",".rv-header .rv-subtabs .active",".categoryNav .active"]){
  revealButton($(selector));
 }
}
window.addEventListener("resize",()=>{revealActiveTabs();revealMenuItem()});
function menu(){const nav=$("#menu"),pos=nav.scrollTop;nav.innerHTML=groups.map(([n,ic,...kids])=>'<button data-a="'+(kids.length?"group":"nav")+'" data-v="'+n+'" class="'+(page===n?"on":"")+'"><i>'+ic+'</i>'+n+(kids.length?'<em>'+(opened.has(n)?"⌃":"⌄")+'</em>':"")+'</button>'+(opened.has(n)?kids.map(c=>btn(pageLabel(c),"nav",c,"child "+(page===c?"on":""))).join(""):"")).join("");$("#tabs").innerHTML=tabs.map(n=>'<span class="'+(n===page?"on":"")+'">'+btn(pageLabel(n),"workspaceTab",n)+btn("×","closeTab",n)+'</span>').join("");cloud.shell();nav.scrollTop=pos;revealButton($("#tabs .on"))}
function table(cols,rows){return '<div class="tablewrap"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(cells=>'<tr>'+cells.map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table>'+(!rows.length?'<div class="empty">暂无数据</div>':"")+'</div>'}
let overviewScope="投前";
const overviewScopes=["投前","投后","对照"];
function overviewCards(after){
 const funds=db.自管基金.filter(r=>(r.基金状态!=="募集期")===after);
 const partners=db.参股基金.filter(r=>(r.基金状态!=="募集期")===after);
 const projects=db.直投项目管理.filter(r=>(inPostInvestment(r.项目状态))===after);
 function amount(rows,key){
  const value=rows.reduce((sum,row)=>sum+(key.startsWith("我方")?ownAmount(row,key.slice(2)):Number(row[key])||0),0);
  return value.toLocaleString();
 }
 const metrics=[
  ["自管基金","支",funds,"我方认缴","我方认缴","我方实缴","我方实缴"],
  ["参股基金","支",partners,"基金认缴","基金认缴规模","基金实缴","基金实缴规模"],
  ["直投项目","个",projects,"拟投金额","拟投资金额","累计出资","累计出资金额"],
  ["我负责的项目","个",projects.filter(r=>r.项目经理===actor()),"拟投金额","拟投资金额","累计出资","累计出资金额"]
 ];
 return '<div class="cards overviewCards">'+metrics.map(([label,unit,rows,left,k,right,l])=>
  '<div class="metric"><h3>'+label+'</h3><div class="metricCount">'+rows.length+'<small>'+unit+'</small></div>'+
  '<dl class="metricAmounts">'+[[left,k],[right,l]].map(([name,key])=>'<div><dt>'+name+'</dt><dd>'+amount(rows,key)+'</dd></div>').join("")+'</dl></div>').join("")+'</div>';
}
function overview(){
 const options=overviewScopes.map(s=>'<button type="button" data-a="overviewScope" data-v="'+s+'" aria-pressed="'+(s===overviewScope)+'">'+s+'</button>').join("");
 const stages=overviewScope==="对照"?["投前","投后"]:[overviewScope];
 return panel('<div class="overviewHead"><h1>投资总览</h1><div class="scopeSwitch" role="group" aria-label="统计阶段">'+options+'</div></div>'+
  stages.map(s=>'<div class="overviewCaption"><h2>'+s+'概况</h2><small>金额单位 · 万元</small></div>'+overviewCards(s==="投后")).join(""),"overview");
}
function dashboard(){
 return cloud.home()+panel(homeHeading("风险信息","riskReset")+riskTable(risks().slice(0,5)))+panel(homeHeading("日常工作","allWork")+'<div class="pills">'+["我的待办","我的申请","我的已办","我的知会","我的消息"].map(v=>btn(v,"worktab",v,work===v?"active":"")).join("")+'</div>'+table(["任务主题","提交人","当前节点","到达时间"],riskWork().slice(0,5)))+panel(homeHeading("项目跟进","allFollow")+table(["企业名称","事项名称","跟进日期"],db.项目跟进管理.slice(0,5).map(r=>[esc(r.企业全称),btn(r.事项名称,"followDetail",r.id,"link"),esc(r.跟进日期)])));
}
function tabButtons(arr,active,act){return '<div class="pills">'+arr.map(n=>btn(n,act,n,active===n?"active":"")).join("")+'</div>'}
const reportSource={"自管基金台账报表":"自管基金","参股基金台账报表":"参股基金","项目台账报表":"直投项目管理"};
function records(){
 if(reportSource[page])return ledgerRows();
 if(["基金现金流","管理费缴费通知"].includes(page)){const type=page==="基金现金流"?"现金流":"基金管理费";return ["自管基金","参股基金"].flatMap(n=>db[n].flatMap(f=>(db.notes[f.id]?.[type]||[]).map(r=>({...r,fundId:f.id,基金名称:f.基金名称,基金管理人:f.基金管理人,资金去向:r.类型,往来日期:r.发生时间,申请单号:r.单号||r.id.slice(0,8),流程状态:r.状态||"草稿"}))))}
 if(page==="项目现金流")return db.直投项目管理.flatMap(p=>{
  const notes=db.notes[p.id]||{}, entries=[...(notes.现金流||[]),...(notes.资金流水||[]).map(n=>({...n,发生时间:n.费用发生时间,类型:n.资金流向,"发生金额（万元）":n["费用金额（万元）"]})),...(notes.项目回收款||[]).map(n=>({...n,发生时间:n.时间,类型:"收款",资金类型:n.回收款类型,"发生金额（万元）":n["金额(万元)"]}))];
  return entries.map(r=>({...r,企业名称:p.企业全称,发生日期:r.发生时间,资金去向:r.类型}))});
 if(page==="市值统计")return db.股票列表.map(r=>({...r,投资经理:r.数据维护人,"股价（元/人民币）":r.当前股价,"当前持仓（股）":r.持仓股数,"期末市值（亿元/人民币）":[r.当前股价,r.持仓股数].every(v=>v!=null&&String(v).trim()!==""&&Number.isFinite(+v)&&+v>=0)?(+r.当前股价*+r.持仓股数/1e8).toFixed(6):"待核对"}));
 return db[page]||[];
}
function visibleRows(){return records().filter(r=>(!query||Object.entries(r).some(([k,v])=>(!k.startsWith("cf_")||customFields.defs(db,page).some(f=>f.key===k&&customFields.applies(f,r)))&&String(v).includes(query)))&&(!filter||Object.values(r).some(v=>String(v)===filter))&&Object.entries(facets).every(([k,v])=>facetMatches(r,k,v))&&(!proj()||!post||inPostInvestment(r.项目状态)))}
const readonly=()=>Boolean(reportSource[page])||["基金现金流","项目现金流","管理费缴费通知","市值统计","股票变动","项目跟进管理"].includes(page);
function toolbar(){
 const keyword=fund()?"基金名称":proj()?"项目名称/企业名称":page==="资源池"||page==="企业库"?"企业名称/企业简称":keyfield();
 const unique=[...new Set(records().map(r=>r.基金状态||r.项目状态||r.是否已入库||r.类型||r[keyfield()]).filter(Boolean))];
 return '<form class="panel tools" id="search"><label class="search-field"><input aria-label="关键字" name="q" value="'+esc(query)+'" placeholder="请输入'+esc(keyword)+'"></label>'+btn(advanced?"收起筛选":"更多筛选","more")+'<div class="spacer"></div><button class="primary">'+(fund()?"搜索":"查询")+'</button>'+btn("重置","reset","","tint")+(!readonly()&&!proj()&&!fund()?btn("新增","new","","primary"):"")+(page==="印章管理"?btn("打印","printSeals"):"")+(page==="资源池"?btn("跟进记录","nav","项目跟进管理"):"")+(reportSource[page]||["直投项目管理","企业库","印章管理","股票列表","股票变动","市值统计","项目跟进管理"].includes(page)?btn("导出","export"):"")+((advanced||["基金现金流","项目现金流","管理费缴费通知","股票列表","市值统计","股票变动","直投项目管理","项目跟进管理"].includes(page))?'<div class="advanced">'+(facetFields[page]||[]).map(dateFacet).join("")+customFields.inputs(page,{},true)+'</div>':"")+(advanced?'<div class="advanced"><label>筛选条件<select name="filter"><option value="">不限</option>'+unique.map(v=>'<option '+(filter===v?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label></div>':"")+'</form>';
}
function pager(total){const pages=Math.max(1,Math.ceil(total/size));return '<div class="pager"><small>共 '+total+' 条记录　第'+number+'/'+pages+'页</small>'+btn("‹","prev")+btn(number,"same","","active")+btn("›","next")+'<select aria-label="每页条数" id="size">'+[5,10,20,50].map(v=>'<option value="'+v+'" '+(size===v?'selected':'')+'>'+v+'条/页</option>').join("")+'</select><label>前往 <input id="jump" type="number" min="1" max="'+pages+'" value="'+number+'"> 页</label></div>'}
function card(r){
 const stages=fund()?fundStages:flowOrder(),status=fund()?r.基金状态:r.项目状态;
 const pairs=fund()?["基金管理人","基金经理","工商登记时间","基金类型","已投项目数","基金认缴规模","基金实缴规模","已投资金额"]:["管理平台","出资主体","项目经理","拟投资金额","首次出资日期","累计出资金额"];
 if(pendingInvestment(r))pairs[4]="投资轮次";
 return '<section class="box"><span class="mini">'+esc((r.基金简称||r.企业简称||r.基金名称||r.项目名称||"项").slice(0,2))+'</span><div class="boxbody"><div class="bar">'+btn((fund()?first(r.基金名称,r.基金简称):first(r.项目名称,r.企业全称)),"detail",r.id,"name")+(typeof recordGrid!=="undefined"?recordGrid.action("预览","preview",r.id):"")+'<small>'+esc(fund()?"最新编辑："+first(r.录入时间,r.工商登记时间):status)+'</small></div>'+'<div class="facts">'+pairs.map(k=>'<div><small>'+k+(/金额|规模/.test(k)?"（万元）":"")+'</small><strong>'+esc(/金额|规模/.test(k)&&r[k]!==""&&r[k]!=null&&Number.isFinite(+r[k])?(+r[k]).toLocaleString("zh-CN",{maximumFractionDigits:4}):first(r[k]))+'</strong></div>').join("")+'</div>'+(fund()?investor.hierarchy(r):"")+(proj()?btn("投前管理","detail",r.id)+btn("投后管理","postdetail",r.id)+(r.项目状态==="已终止"?"":btn("终止","terminate",r.id)):"")+'<div class="steps">'+stages.map(s=>'<span class="'+(s===status?"active":"")+'">'+s+'</span>').join("")+'</div></div></section>';
}
function actions(r){
 if(page==="资源池")return sourcingDesk.resource(r)+btn("企业查询","companyInfo",r.id,"link")+(r.是否已入库==="是"?"":btn("入库申请","admit",r.id,"link"))+btn("编辑","edit",r.id,"link")+btn("跟进","follow",r.id,"link")+btn("删除","remove",r.id,"link");
 if(page==="股票列表")return (team?.services.quotes?btn("更新行情","applyQuote",r.id,"link"):"")+btn("权益变更","stock",r.id,"link")+btn("编辑","edit",r.id,"link")+btn("删除","remove",r.id,"link");
 if(page==="股票变动")return btn("编辑","editChange",r.id,"link")+btn("删除","remove",r.id,"link");
 if(!readonly()||page==="项目跟进管理")return btn("编辑","edit",r.id,"link")+btn("删除","remove",r.id,"link");
 return "";
}
function listPage(){if(proj()&&group==="阶段回放"&&!scopedReader())return dealDesk.playback();
 if(page==="资源池"&&group==="投资机会"&&opportunityDesk.allowed())return opportunityDesk.screen();
 if(page==="资源池"&&!scopedReader()&&["项目互推","子基金遴选","外部征集"].includes(group))return sourcingDesk.screen();
 const rs=visibleRows();number=Math.max(1,Math.min(number,Math.ceil(rs.length/size)));const sliced=rs.slice((number-1)*size,number*size);const cols=(fields[page]||"名称").split(" ");if(page==="资源池"&&rs.some(r=>r.投资轮次)&&!cols.includes("投资轮次"))cols.splice(2,0,"投资轮次");const edit=!readonly()||["项目跟进管理","股票变动"].includes(page);
 const content=proj()&&projectView==="阶段看板"?cloud.board(rs):((proj()&&projectView==="列表视图")||(fund()&&fundView==="列表视图"))?recordGrid.view(rs):fund()||proj()?'<div class="bar"><span>全部结果</span><span>共 <b>'+rs.length+'</b> 个'+(fund()?"基金":"项目")+'</span></div>'+sliced.map(card).join("")+(!rs.length?'<div class="empty">暂无数据</div>':""):table(["序号",...cols,...(edit?["操作"]:[])],sliced.map((r,i)=>[String((number-1)*size+i+1),...cols.map((k,j)=>j===0?page==="管理费缴费通知"?btn(first(r[k]),"fee-open",JSON.stringify([r.fundId,r.id]),"link"):btn(first(r[k]),"viewRow",r.id,"link"):esc(first(r[k]))),...(edit?[actions(r)]:[])]));
 const intro=fund()||proj()?'<div class="cy-intro list-intro"><h1>'+esc(pageLabel(page))+'</h1>'+cloud.views()+(fund()?(page==="自管基金"&&!scopedReader()?sourcingDesk.link():"")+btn("基金对比","ir-compare")+btn("新增基金","new","","primary"):"")+'</div>':"";
 return (page==="资源池"&&!scopedReader()?sourcingDesk.tabs():"")+intro+(page==="管理费缴费通知"?feeDesk.summary(rs):"")+(fund()||proj()?cloud.summary(rs):"")+(proj()?panel(tabButtons(["全部项目","项目投后管理"],post?"项目投后管理":"全部项目","projectTab")+(!scopedReader()?dealDesk.button():"")+btn("财报收集进度","cyReports"),"cy-switch"):"")+toolbar()+panel((proj()?tabButtons(["阶段看板","卡片视图","列表视图"],projectView,"viewMode"):fund()?tabButtons(["卡片视图","列表视图"],fundView,"viewMode"):"")+content+(proj()&&projectView==="阶段看板"?"":pager(rs.length)))}
function kv(r,keys){return '<div class="detailgrid">'+keys.map(k=>'<div><small>'+esc(k)+'</small>'+esc(first(r[k]))+'</div>').join("")+'</div>'}
function currentGroups(){
 const postStages=flowOrder().filter(s=>db.settings?.customStages?.直投项目管理?.some(t=>t.phase==="在管投后"&&t.name===s));
 if(!proj())return {...detailGroups,...(!scopedReader()?{退出管理:[...detailGroups.退出管理,"清算核对"]}:{}),...(typeof quarterTrack!=="undefined"&&!scopedReader()?{"季度跟踪":quarterTrack.tabs}:{}),投资流程:flowOrder(page),基金投资情况:scopedReader()?detailGroups.基金投资情况:[...detailGroups.基金投资情况,"权益变更"]};
 const space=scopedReader()?{}:{"项目协同":[]};
 return projectDetailMode()==="post"?{"企业概况":[],...space,...projectPostGroups,...(postStages.length?{投资流程:postStages}:{})}:{"项目概况":[],...space,"投资流程":flowOrder(),"文档资料":["文档资料"]}}
function detailPage(r){const tree=currentGroups();if(!Object.hasOwn(tree,group))group=Object.keys(tree)[0];if(!tree[group].includes(sub))sub=tree[group][0]||"";
 const header=recordView.header(r,tree);
 if(fund()&&group==="退出管理"&&sub==="清算核对"&&!scopedReader())return header+liquidationDesk.view(r);
 if(fund()&&group==="季度跟踪")return header+quarterTrack.view(r);
 if(fund()&&group==="基金投资情况"&&sub==="权益变更")return header+equityHistory.view();
 if(proj()&&group==="项目协同")return header+projectSpace.view(r);
 if(!sub)return header+recordView.overview(r);
 const formFields=customFields.applicable(customFields.stageDefs(db,page,sub),r);
 const originalRows=db.notes[rid]?.[sub]||[],allNotes=fund()&&sub==="基金管理费"&&!scopedReader()?feeDesk.display(r,originalRows):originalRows,rows=allNotes.filter(n=>!query||Object.values(customFields.stageValues(page,sub,n)).some(v=>String(v).includes(query))),cols=(subFields[sub]||"事项名称 状态 填写人 填写时间 备注").split(" ");
 if(fund()&&["已投子基金信息","已投项目信息"].includes(sub))cols.splice(1,0,"权益比例（%）");
 cols.push(...formFields.map(f=>f.key));
 if(sub==="文档资料")return header+panel(documents(rows));
 number=Math.max(1,Math.min(number,Math.ceil(rows.length/size)));const start=(number-1)*size;
 const context=!query&&!allNotes.length?recordView.related(r):"";
 return header+(proj()&&sub==="项目决策"?meetingDesk.guide(r.id):"")+capitalDesk.screen(r)+(fund()&&sub==="基金业绩"&&!scopedReader()?performanceDesk.panelFor(r):"")+(!scopedReader()&&["委派人员","公司三会"].includes(sub)?governanceDesk.screen(r):"")+(fund()&&sub==="基金管理费"?feeDesk.summary(rows,r):"")+(proj()&&sub==="项目尽调"?diligenceDesk.screen(r):"")+(proj()&&sub==="项目出资"&&!scopedReader()?dealDesk.closing(r):"")+(proj()&&sub==="项目决策"?(!scopedReader()?dealDesk.decision(r):"")+diligenceDesk.summary(r)+committeeDesk.screen(r)+resolutionDesk.screen(r):"")+(proj()&&sub==="协议执行情况"?clauseDesk.screen(r)+resolutionDesk.screen(r,true):"")+(fund()&&sub==="基金分配"?payoutDesk.screen():"")+panel('<form class="queryline" id="noteQuery"><label>关键字<input name="q" value="'+esc(query)+'"></label><button>查询</button>'+btn("重置","reset")+'</form>'+'<div class="bar"><h3>'+esc(sub)+'</h3>'+btn(sub==="文档资料"?"上传文件":"新增","addNote","","primary")+'</div>'+(context||table(["序号",...cols.map(k=>formFields.find(f=>f.key===k)?.label||k),"操作"],rows.slice(start,start+size).map((n,i)=>[String(start+i+1),...cols.map((k,i)=>i===0?btn(first(n[k]),"noteInfo",n.id,"link"):sub==="基金业绩"&&i<=6&&!scopedReader()&&quarterly.index(n.基金季度)!=null?performanceDesk.source(first(n[k]),r,quarterly.index(n.基金季度),i-1):esc(first(n[k]))),(proj()?archiveDesk.rowLink(sub,n.id):"")+(sub==="文档资料"?btn("下载","download",n.id,"link"):sub==="重大风险事项"&&(n.任务编号||intakeCore.approvedRisk(n))?intakeDesk.riskAction(rid,n):((!governanceCore.linked(db,rid,sub,n.id)&&!(sub==="认缴/实缴信息"&&waterfall.linked(db,rid,n.id))&&!n.拟投编号&&!(sub==="已投项目信息"&&db.notes[rid]?.退出应收?.some(o=>o.edge===n.id))&&!n.receiptId&&!n.分配方案&&(!workflowSection()||!["审批中","审批通过"].includes(n.状态)))?(n.计提?"":btn("编辑","editNote",n.id,"link"))+(n.权益变更?.length?"":btn("删除","removeNote",n.id,"link")):"")+workflowAction(n))]))+pager(rows.length)));
}
function settings(){const cfg=page==="基础管理设置"?["不开启流程时默认提交状态","开启审批流程","支持历史数据导入","投后自动定期推送"]:["基金类型","投资流程环节","投资流程必要环节","投后管理功能","必要环节校验"];return (page==="业务流程设置"?approvalDesk.screen():customFields.screen())+panel(title(pageLabel(page))+(page==="业务流程设置"?"<p>以下保留历史配置说明，仅作记录。提交限制、必备材料和会签成员以上方审批路径为准。</p>":"")+'<form id="config">'+["自管基金","参股基金","直投项目"].map(n=>'<h3>'+n+'</h3><div class="fields">'+cfg.map(k=>input(n+" · "+k,db.settings[n+k],k.includes("状态")?["草稿","审批通过"]:page==="基础管理设置"?["是","否"]:null)).join("")+'</div><br>').join("")+'<button class="primary">保存配置</button></form>')}
function externalPage(){const local={"报表配置":templateView,"支付现金流":paymentsView,"投资建议书":proposalView,"易投AI":investmentChat,"行业配置":industryConfig,"行业报告":industryReports,"智能问数":investmentChat,"合同校验":contractScreen,"文档识别":recognitionScreen};if(local[page])return local[page]();return panel(title(page)+'<div class="empty">'+(page==="支付现金流"?"原系统此入口返回“该页面无法访问”。":page==="报表配置"?"原系统的报表配置服务返回 502，当前尚未接入报表设计器。":"此功能使用独立服务，当前本地版尚未接入。")+'</div>'+btn("返回首页","nav","首页"))}
function prepareReport(){
 const view=$("#view"),bar=$(".report-toolbar .bar"),doc=$(".iv-paper .qr");
 view.classList.remove("reading");
 if(!bar||!doc)return;
 const chapters=Array.from(doc.querySelectorAll(":scope > h2"));
 const index=document.createElement("select");
 index.id="report-index";index.setAttribute("aria-label","跳转报告章节");
 index.add(new Option("章节导航",""));
 for(const [i,h] of chapters.entries())index.add(new Option(h.textContent,i));
 index.onchange=()=>{
  if(index.value==="")view.scrollTop=0;
  else {
   const chapter=chapters[+index.value];
   chapter.tabIndex=-1;chapter.focus({preventScroll:true});chapter.scrollIntoView({block:"start"});
  }
 };
 const read=document.createElement("button");
 read.type="button";read.id="read-mode";read.textContent="阅读模式";read.setAttribute("aria-pressed","false");
 read.onclick=()=>{
  const open=view.classList.toggle("reading");
  read.textContent=open?"退出阅读":"阅读模式";
  read.setAttribute("aria-pressed",String(open));
  view.scrollTop=0;index.value="";
 };
 bar.querySelector(".spacer").before(index);
 bar.querySelector("[data-a='ivPrint']").before(read);
}
document.addEventListener("keydown",e=>{
 if(e.key!=="Escape"||$("dialog[open]"))return;
 if(document.body.classList.contains("reveal")){
  document.body.classList.remove("reveal");
  $('header [data-a="collapse"]').focus();
 }else if($("#view.reading"))$("#read-mode")?.click();
});
function render(){menu();const content=page==="经营管理"?ops.screen():page==="募资管理"?raiseDesk.screen():investor.pages.includes(page)?investor.screen(false,workspaceNav.source()):page==="投后管理"?cloud.aftercare():page==="财报总览"?statementAnalysis():page==="首页"?(weeklyDesk.home()?weeklyDesk.shell():scopedReader()?weeklyDesk.banner()+readerAdmin.home():dashboard()):page==="驾驶舱"?commandCenter.screen():page==="支付现金流"||groups.at(-1).slice(2).includes(page)?externalPage():["基础管理设置","业务流程设置"].includes(page)?settings():record()&&(fund()||proj())?detailPage(record()) :["文件分类配置","标签管理","行业图谱"].includes(page)?categories():page==="管理平台"?platformCards():reportSource[page]?ledgerPage():listPage();
 $("#view").dataset.page=page;
 $("#view").innerHTML=content;
 if(page==="首页")weeklyDesk.mount();
 if(page==="资源池"&&group==="投资机会")opportunityDesk.load();
 if(page==="驾驶舱"&&typeof strategyDesk!=="undefined")strategyDesk.calculate();
 prepareReport();
 teamControls();
 workspaceNav.drawPath();
 revealActiveTabs();
 if(page==="数据穿透"||page==="经营管理")portfolioMap.paint();
}
function input(k,v,choices,required=false){
 const opts=choices||(k==="项目状态"?flowOrder():options[k])||(/^是否/.test(k)?["是","否"]:null),name=' name="'+esc(k)+'" '+(required?"required":"");
 let control;
 if(opts)control='<select'+name+'><option value="">请选择</option>'+opts.map(o=>'<option '+(v===o?"selected":"")+'>'+esc(o)+'</option>').join("")+'</select>';
 else if(/说明|备注|经营范围|主营业务|简介|计划$|特色|融资需求|初步判断/.test(k))control='<textarea'+name+'>'+esc(v)+'</textarea>';
 else control='<input'+name+' type="'+(/日期$|时间$/.test(k)?"date":/金额|比例|股数|当前股价|持仓股数|规模|排序/.test(k)?'number" step="any':'text')+'" value="'+esc(v??"")+'" placeholder="请输入">';
 return '<label>'+esc(k)+(required?" *":"")+control+'</label>';
}
function modal(name,body,save=false,back=""){
 const dialog=$("#modal");
 const path=back?'<span class="dialog-back">'+back+'</span>':"";
 dialog.innerHTML='<form id="dialogForm"><h2>'+path+esc(name)+btn("×","dismiss")+'</h2><section>'+body+'</section><footer>'+btn("关闭","dismiss")+(save?' <button class="primary">保存</button>':"")+'</footer></form>';
 if(!save)formState=null;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 dialog.querySelector("form>section").scrollTop=0;
 dialog.querySelector("h2>button[data-a=dismiss]")?.setAttribute("aria-label","关闭窗口");
 if(dialog.querySelector("#rs-brand")&&db.settings.reportIdentity){
  for(const field of ["#rs-brand","#rs-theme"]){
   const el=dialog.querySelector(field);
   if(el){el.value=field==="#rs-brand"?db.settings.reportIdentity.brand:db.settings.reportIdentity.theme;el.disabled=true}
  }
  dialog.querySelector("#rs-brand").closest("label").insertAdjacentHTML("beforeend","<small>由机构模板统一设置</small>");
 }
}
function editor(mode,r={}){
 const forms={follow:fields.项目跟进管理.split(" "),stock:["发生日期","操作类型","直接持股主体股数变化量（股）","交易方式","原币币种"],admit:["项目名称","所属部门","项目经理","拟投资金额","出资主体","管理平台"],note:(subFields[sub]||"事项名称 状态 填写人 填写时间 备注").split(" ")};
 const keys=(mode==="editChange"?forms.stock:forms[mode])||(fund()?fundFields:["资源池","企业库"].includes(page)?enterpriseFields:(fields[page]||"名称").split(" "));

 let initial={...r};
 if(!r.id&&mode==="note"&&sub==="重大风险事项")initial.发生日期=day();
 if(mode==="follow")initial={企业全称:r.企业全称,事项名称:"",跟进日期:day(),记录人员:actor(),数据来源:"投前"};
 if(mode==="admit")initial={项目名称:r.企业简称+(r.投资轮次||"")+"投资项目",项目经理:r.项目经理};
 if(!team&&mode==="note"&&workflowSection()&&db.settings[(proj()?"直投项目":page)+"开启审批流程"]==="否"&&!r.id&&!db.settings.approvalRoutes?.some(x=>x.enabled&&x.module===page&&x.section===sub))initial.状态=db.settings[(proj()?"直投项目":page)+"不开启流程时默认提交状态"]||"草稿";
 if(mode==="new")initial={基金注册状态:"已注册",基金状态:fundStages[0],所属部门:"股权投资部",所属小组:"基金组",基金经理:actor(),录入人:actor(),录入时间:day(),填写时间:day(),填写人:actor()};
 formState={mode,id:r.id||"",keys};const must=mode==="note"?(sub==="重大风险事项"?["风险级别","风险内容","发生日期"]:[keys[0]]):mode==="stock"||mode==="editChange"?["发生日期","操作类型",stockDelta]:fund()?["基金名称","基金简称","基金状态","基金类型","基金经理"]:["资源池","企业库"].includes(page)&&["new","edit"].includes(mode)?["企业全称","企业简称"]:[keys[0]];
 modal(({follow:"添加跟进记录",stock:"权益变更",editChange:"编辑股票变动",admit:"入库申请",note:sub,new:fund()?"新增基金":page==="资源池"?"新增资源池企业":"新增"+page,edit:"编辑"+page})[mode],(mode==="new"&&proj()?committeeDesk.upload():"")+'<div class="fields">'+(mode==="note"?investor.extra(sub,r):"")+keys.map(k=>mode==="note"&&sub==="项目持仓估值"&&k==="项目名称"?'<input type="hidden" name="项目名称" value="'+esc(initial[k]||"")+'">':mode==="note"&&sub==="项目持仓估值"&&k==="估值基准日"?'<label>估值基准日 *<input type="date" name="估值基准日" required max="'+day()+'" value="'+esc(initial[k]||"")+'"></label>':mode==="note"&&workflowSection()&&k==="状态"?'<label>状态<input name="状态" value="'+esc(initial[k]||"草稿")+'" readonly></label>':input(k,initial[k],mode==="note"&&sub==="现金流"&&k==="业务类型"?[...new Set(["缴款通知","基金分配","项目回款","基金管理费","注资缴款","其他",initial[k]].filter(Boolean))]:null,must.includes(k)||(mode==="note"&&["集团出资权益","受托管理"].includes(sub)&&k!=="失效日期"))).join("")+(mode==="note"?customFields.inputs(page,initial,false,customFields.applicable(customFields.stageDefs(db,page,sub),record())):"")+(["new","edit","admit"].includes(mode)?customFields.inputs(mode==="admit"?"直投项目管理":page,initial):"")+'</div>' +((mode==="new"||mode==="edit")&&["资源池","企业库"].includes(page)?structures(initial,true):""),true);
 if(["new","edit","admit"].includes(mode))customFields.bindDepartment($("#dialogForm"),mode==="admit"?"直投项目管理":page);
}
function logs(id,what){db.notes[id]??={};(db.notes[id].变更记录??=[]).unshift({操作:what,填写人:actor(),填写时间:day()})}
function saveForm(v){
 if(("经度" in v||"纬度" in v)&&["直投项目管理","资源池","企业库"].includes(page))portfolioMap.coord(v);
 const {mode,id}=formState,rs=db[page],r=rs.find(z=>z.id===id);
 if(fund()&&["new","edit"].includes(mode)&&v.基金状态==="已清算"&&r?.基金状态!=="已清算")throw Error("请在退出管理的清算核对中提交报告，通过复核后登记已清算");
 if(fund()&&["note","removeNote"].includes(mode)&&id&&liquidation.linked(db,rid,id))throw Error("清算已引用此原件或流水，请保留原记录");
 if(mode==="equity")return equityHistory.save(v);
 if(["new","edit","admit"].includes(mode))customFields.validate(db,mode==="admit"?"直投项目管理":page,v);
 if(mode==="remove"&&page==="股票变动"){updateStockChange(owningStock(r),r,null);return}
 if(mode==="remove"&&page==="股票列表"&&db.股票变动.some(change=>owningStock(change)?.id===id))throw Error("请先处理该持仓的变动记录");
 if(mode==="terminate"){r.终止前状态=r.项目状态;r.项目状态="已终止";r.终止原因=v.终止原因;logs(id,"终止项目："+v.终止原因);return}
 if(mode==="remove"){
  if(fund()&&liquidation.books(db,id).length)throw Error("已有清算记录，请保留本基金档案");
  if((proj()||fund())&&(capitalBook.plans(db).some(x=>[x.fund,x.project].includes(id))||capitalBook.disposals(db).some(x=>x.f.id===id||x.r.project===id)))throw Error("此档案已关联投资计划或退出应收");
  if((proj()||fund())&&governanceCore.linked(db,id))throw Error("已有治理记录，请保留原档案");
  if(proj()&&projectArchive.active(db,id).length)throw Error("项目仍有资料引用，请先解除关联");
  if(page==="项目跟进管理"&&db.settings.archiveLinks?.some(x=>!x.removed&&x.section==="项目跟进"&&x.entry===id))throw Error("跟进记录仍有资料引用，请先解除关联");
  if(proj()&&dealCore.entries(db,r).length)throw Error("已关联交割记录的项目不可删除");
  if((fund()||proj())&&Object.entries(db.notes).some(([owner,notes])=>["已投子基金信息","已投项目信息"].some(k=>
   notes[k]?.some(n=>n.权益变更?.length&&(owner===id||n.关联档案===id)))))throw Error("档案已关联权益变更，请保留历史并登记失效日期");
  if(page==="直投项目管理"&&clauseBook.all(db,id).length)throw Error("已有投资条款的项目不可删除");if(page==="直投项目管理"&&db.settings.committees?.some(m=>m.project===id))throw Error("已有投委会记录的项目不可删除");if(page==="直投项目管理"&&committee.items(db,id).length)throw Error("已有尽调任务的项目不可删除");if((db.settings.fundraising||[]).some(x=>page==="自管基金"&&x.fund===id||page==="投资人库"&&x.investor===id))throw Error("存在募资记录，不可删除");if(page==="项目跟进管理")for(const owner of Object.values(db.notes)){if(owner.项目跟进)owner.项目跟进=owner.项目跟进.filter(n=>n.id!==id)}db[page]=rs.filter(z=>z.id!==id);return}
 if(mode==="new"){rs.unshift({...v,id:uid(),录入人:actor(),录入时间:day(),...(page==="资源池"?{是否已入库:"否"}:{})});return}
 if(mode==="edit"){
  if(fund()&&db.settings.receipts?.some(x=>x.owner===id&&x.lp)&&Object.hasOwn(v,"基金实缴规模")&&+v.基金实缴规模!==+r.基金实缴规模)throw Error("已核销缴款，基金实缴规模请按回单变更");
  if(proj()&&dealCore.active(db,r).length&&["累计出资金额","首次出资日期"].some(k=>Object.hasOwn(v,k)&&String(v[k])!==String(r[k])))throw Error("出资金额与日期由交割流水维护");
  Object.assign(r,v);if(page==="项目跟进管理"){for(const owner of Object.values(db.notes)){const n=owner.项目跟进?.find(x=>x.id===r.id);if(n)Object.assign(n,v)}}logs(id,"更新基本信息");return}
 if(mode==="admit"){if(r.是否已入库==="是")throw Error("该企业已入库");r.是否已入库="是";if(!db.企业库.some(e=>e.企业全称===r.企业全称))db.企业库.unshift({...r,id:uid()});db.直投项目管理.unshift({...r,...v,id:uid(),项目状态:"储备项目"});logs(id,"完成本地入库登记");return}
 if(mode==="follow"){const entry={...v,id:uid()},matches=db.直投项目管理.filter(p=>p.企业全称===entry.企业全称);if(matches.length===1){entry.projectId=matches[0].id;const notes=db.notes[entry.projectId]??={};(notes.项目跟进??=[]).unshift({...entry})}db.项目跟进管理.unshift(entry);return}
 if(mode==="stock"||mode==="editChange"){updateStockChange(mode==="stock"?r:owningStock(r),mode==="editChange"?r:null,v);return}
 if(["removeNote","note"].includes(mode)&&id){
  const row=db.notes[rid]?.[sub]?.find(x=>x.id===id);
  if(row?.receiptId||row?.拟投编号||sub==="已投项目信息"&&db.notes[rid]?.退出应收?.some(x=>x.edge===id))throw Error("已关联出资或回款，请保留原始记录");
  if(sub==="认缴/实缴信息"&&db.settings.receipts?.some(x=>x.owner===rid&&x.lp===id)&&(mode==="removeNote"||v.投资人名称!==row.投资人名称||+v["实缴金额（万元）"]!==+row["实缴金额（万元）"]))throw Error("已入账账户须按回单变更");
 }
 if(["removeNote","note"].includes(mode)&&id&&governanceCore.linked(db,rid,sub,id))throw Error("已关联治理记录，请保留原始档案");
 if(["removeNote","note"].includes(mode)&&proj()){
  if(mode==="removeNote"&&projectArchive.active(db,rid).some(x=>sub==="文档资料"?x.file===id:x.entry===id&&x.section===sub))throw Error("仍有资料引用，请先解除关联");
  const used=dealCore.active(db,record());
  if(sub==="资金流水"&&used.length&&[v.业务类型,db.notes[rid]?.资金流水?.find(x=>x.id===id)?.业务类型].includes("项目出资"))throw Error("出资流水已关联交割，请通过交割登记变更");
  if(sub==="协议签订"&&used.some(x=>x.contract===id))throw Error("请保留已关联交割的协议");
  if(sub==="文档资料"&&used.some(x=>x.history.some(e=>e.file===id)))throw Error("请保留确权原件");
 }
 if(mode==="removeNote"){if(sub==="文档资料"&&clauseBook.all(db,rid).some(t=>t.events.some(e=>e.file===id)))throw Error("已关联条款核查，请保留原件");if(sub==="文档资料"&&committee.items(db,rid).some(t=>t.history.some(h=>h.file===id)))throw Error("原件已关联尽调，请保留原件并上传新版本");if(db.notes[rid]?.[sub]?.find(n=>n.id===id)?.权益变更?.length)throw Error("已有权益变更，请登记失效日期保留历史");if(sub==="协议签订"&&clauseBook.all(db,rid).some(t=>t.contract===id))throw Error("已关联投资条款，不能删除");const notes=db.notes[rid];if(notes[sub].find(x=>x.id===id)?.募资来源)throw Error("已签署认缴记录不可删除");notes[sub]=notes[sub].filter(n=>n.id!==id);if(sub==="项目跟进")db.项目跟进管理=db.项目跟进管理.filter(n=>n.id!==id);logs(rid,"删除"+sub);return}
 if(mode==="note"){
  if(sub==="基金管理费"){
   const existing=db.notes[rid]?.基金管理费||[],q=quarterly.index(v.缴付期间);
   if(existing.find(n=>n.id===id)?.计提)throw Error("自动计提单请按原依据核对，草稿可删除后重算");
   if(existing.some(n=>n.id!==id&&n.缴付期间&&(n.缴付期间===v.缴付期间||q!=null&&quarterly.index(n.缴付期间)===q)))throw Error("此基金已登记该期间管理费");
  }
  if(id&&sub==="协议签订"&&clauseBook.all(db,rid).some(t=>t.contract===id&&t.name!==v.合同名称))throw Error("已关联投资条款，不能改名");investor.validate(v,id);customFields.validate(db,page,v,customFields.applicable(customFields.stageDefs(db,page,sub),record()));db.notes[rid]??={};const items=db.notes[rid][sub]??=[];const item=items.find(x=>x.id===id);if(item?.募资来源&&["投资人名称","认缴金额（万元）","投资角色"].some(k=>String(item[k])!==String(v[k])))throw Error("签约名称、角色与认缴金额不可修改");if(item)Object.assign(item,v);else items.unshift({...v,id:uid()});if(sub==="项目跟进"){const entry=item||items[0],global=db.项目跟进管理.find(n=>n.id===entry.id);if(global)Object.assign(global,v);else db.项目跟进管理.unshift({...entry,企业全称:record().企业全称,projectId:rid})}logs(rid,"更新"+sub)}
}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
function exportRows(){const schema=reportSource[page]?ledgerColumns(ledgerSchema()):null,cols=schema?["序号",...schema.map(c=>c.key)]:fields[page].split(" ");const cell=s=>{let v=String(s??"");if(/^[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};download(new Blob(["\ufeff"+[cols,...visibleRows().map((r,i)=>schema?[i+1,...schema.map(c=>ledgerValue(r,c))]:cols.map(k=>r[k]))].map(row=>row.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),page+".csv")}
function fileStore(mode,job){
 if(team)return sharedFileStore(job);
 return new Promise((ok,no)=>{
  const q=indexedDB.open(showingDemo?demoData.files:"equity-reference-documents",1);
  q.onupgradeneeded=()=>q.result.createObjectStore("files");
  q.onerror=()=>no(q.error);
  q.onsuccess=()=>{
   const dbx=q.result,tx=dbx.transaction("files",mode),files=tx.objectStore("files");
   const req=job(showingDemo&&mode==="readonly"?{get:id=>String(id).startsWith("demo-doc-")?{result:demoData.file(id)}:files.get(id)}:files);
   tx.oncomplete=()=>{dbx.close();ok(req.result)};
   tx.onabort=()=>{dbx.close();no(tx.error)};
  };
 });
}
document.addEventListener("click",async e=>{
 const el=e.target.closest("[data-a]");if(!el)return;const a=el.dataset.a,v=el.dataset.v,r=db[page]?.find(o=>o.id===v);
 switch(a){
 case "eqReview":equityHistory.review(v);return;
 case "eqChange":equityHistory.edit(v);return;
 case "eqToday":equityHistory.jump("");return;
 case "riskProject":$("#modal").close();navigate("直投项目管理",v,"投后管理","重大风险事项","post");return;
 case "riskReset":riskFilter={keyword:"",level:"",page:1};showRisks();return;
 case "riskSearch":riskFilter={keyword:$("#modal [name=关键字]").value.trim(),level:$("#modal [name=风险级别]").value,page:1};showRisks();return;
 case "riskPrev":case "riskNext":riskFilter.page+=a==="riskNext"?1:-1;showRisks();return;
 case "approvalClock":{
  const field=$("#approval-limit");
  if(!field.value||!field.reportValidity())return notice("请选择 1 至 365 个自然日");
  localStorage.setItem(demoData.storageKey("approval.limit."+actor()),field.value);
  render();notice("提醒已更新");
 }
 case "allWork":modal("日常工作",tabButtons(["我的待办","我的申请","我的已办","我的知会","我的消息"],work,"allWorkTab")+approvalClock()+table(workColumns,riskWork()));return;
 case "allWorkTab":work=v;render();modal("日常工作",tabButtons(["我的待办","我的申请","我的已办","我的知会","我的消息"],work,"allWorkTab")+approvalClock()+table(workColumns,riskWork()));return;
 case "allFollow":navigate("项目跟进管理");return;
 case "followDetail":modal("项目跟进",kv(db.项目跟进管理.find(r=>r.id===v),fields.项目跟进管理.split(" ")));return;
 case "ledgerSource":navigate(reportSource[page],v);return;
 case "measure":chartMeasure=v;render();return;
 case "printSeals":{const cols=fields.印章管理.split(" ");modal("印章列表",table(cols,visibleRows().map(r=>cols.map(k=>esc(first(r[k])))))+btn("打印","printNow","","primary"));return}
 case "printNow":window.print();return;
 case "folder":docFilter.folder=v;render();return;
 case "docReset":docFilter={...docFilter,name:"",uploader:""};render();return;
 case "downloadSelected":{const ids=[...document.querySelectorAll("[data-doc]:checked")].map(i=>i.dataset.doc);
  if(!ids.length){notice("请先选择文件");return}
  try{const files=await Promise.all(ids.map(id=>fileStore("readonly",s=>s.get(id))));if(files.some(f=>!f))throw Error("部分原文件不可用，请重新选择");
  if(files.length===1)download(files[0],files[0].name);else download(await documentArchive(files),"文档资料.zip")}catch(error){notice(error.message)}return}
 case "addStructure":el.closest("[data-section]").insertAdjacentHTML("beforeend",structureRow(v));return;
 case "dropStructure":el.closest(".structureRow").remove();return;
 case "terminate":formState={mode:"terminate",id:v};modal("终止项目",'<p>'+esc(r.项目名称)+'</p>'+input("终止原因","",null,true),true);return;
 case "submitStage":try{await approvalDesk.submit(v)}catch(err){showFailure(err)}return;
 case "job":jobDetail(v);return;
 case "approve":case "reject":if(team)await transition(a,v);else reviewStage(v,a==="approve");return;
 case "group":opened.has(v)?opened.delete(v):opened.add(v);menu();return;
 case "collapse":
  document.body.classList.toggle(innerWidth<996?"reveal":"hide");
  revealMenuItem();revealActiveTabs();return;
 case "full":if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();return;
 case "nav":
  if(el.closest("#menu,header"))workspaceNav.open([v,"","",""],null,true);
  else navigate(v);
  return;
 case "fundScope":workspaceNav.switchFundScope(v);return;
 case "businessReport":workspaceNav.leaveReportExample();return;
 case "reportKind":if($("#iv-type").value!==v)workspaceNav.switchReport(v);return;
 case "postSection":workspaceNav.switchSection(v);return;
 case "sourceBack":workspaceNav.back();return;
 case "rootBack":workspaceNav.open(JSON.parse(v),null,true);return;
 case "listBack":workspaceNav.list();return;
 case "workspaceTab":workspaceNav.tab(v);return;
 case "closeTab":workspaceNav.close(v);return;
 case "work":work="我的待办";navigate("首页");setTimeout(()=>$("#view [data-a=worktab]")?.scrollIntoView(),40);return;
 case "overviewScope":
  if(overviewScopes.includes(v)){overviewScope=v;render();document.querySelector('.scopeSwitch [aria-pressed="true"]')?.focus({preventScroll:true})}
  return;
 case "worktab":work=v;render();return;
 case "more":query=$("#search [name=q]").value;advanced=!advanced;render();return;
 case "category":chosenCategory=v;render();return;
 case "reset":facets={};query=filter="";number=1;render();return;
 case "next":number++;render();return;
 case "prev":number--;render();return;
 case "new":editor("new");return;
 case "editChange":case "edit":case "follow":case "admit":case "stock":editor(a,r);return;
 case "remove":formState={mode:"remove",id:v};modal("删除记录","确认删除本地记录「"+esc(r[keyfield()])+"」？",true);return;
 case "dismiss":$("#modal").close();return;
 case "detail":case "postdetail":
  if(fund())navigate(page,v);
  else navigate(page,v,a==="postdetail"?"企业概况":"项目概况","",a==="postdetail"?"post":"pre");
  return;
 case "viewMode":if(fund())fundView=v;else projectView=v;number=1;render();return;
 case "projectTab":post=v==="项目投后管理";number=1;render();return;
 case "archiveMode":
  if(projectDetailMode()!==v)navigate(page,rid,v==="post"?"企业概况":"项目概况","",v);
  return;
 case "detailGroup":if(group===v)return;navigate(page,rid,v,"",proj()?projectDetailMode():"");return;
 case "detailSub":if(sub===v)return;navigate(page,rid,group,v,proj()?projectDetailMode():group==="季度跟踪"?detailMode.split("~")[0]:"");return;
 case "history":modal("变更记录",table(["操作","填写人","填写时间"],(db.notes[rid]?.变更记录||[]).map(l=>[esc(l.操作),esc(l.填写人),esc(l.填写时间)])));return;
 case "viewRow":{const row=records().find(z=>z.id===v);modal(pageLabel(page),kv(row,["资源池","企业库"].includes(page)?enterpriseFields:(fields[page]||"名称").split(" "))+(["资源池","企业库"].includes(page)?structures(row,false):""));return}
 case "addNote":if(sub==="财务情况"){financeEditor(recordView.defaults());return}if(sub==="文档资料"){formState={mode:"upload"};modal("上传文件",'<label>附件<input type="file" name="file" required></label>'+input("类别",docFilter.folder||documentCategories([])[0],documentCategories(db.notes[rid]?.文档资料||[]),true),true)}else editor("note",{...recordView.defaults(),填写时间:day(),填写人:actor(),创建日期:day(),创建人:actor(),发起人:actor(),记录人员:actor(),数据来源:projectDetailMode()==="post"?"投后":"投前",状态:"草稿"});return;
 case "noteInfo":{if(fund()&&sub==="基金管理费"&&!scopedReader())return feeDesk.show(rid,v);const n=db.notes[rid][sub].find(x=>x.id===v);modal(sub,printNote(n,["已投子基金信息","已投项目信息"].includes(sub)?[...subFields[sub].split(" "),"权益比例（%）"]:sub==="财务情况"?["报表类型","报表期间","币种",...financialMetrics]:(subFields[sub]||"事项名称 状态 填写人 填写时间 备注").split(" "))+(n.files||[]).map(f=>btn(f.name,"download",f.id,"link")).join("")+archiveDesk.context(sub,n.id)+btn("打印","printNow"));return}
 case "editNote":{const n=db.notes[rid][sub].find(x=>x.id===v);if(sub==="财务情况")financeEditor(n);else editor("note",n);return}
 case "removeNote":formState={mode:"removeNote",id:v};modal("删除记录","确认删除这条"+esc(sub)+"记录？",true);return;
 case "download":{try{const f=await fileStore("readonly",s=>s.get(v));if(f)download(f,f.name);else notice("找不到原文件")}catch(err){showFailure(err)}return}
 case "export":exportRows();return;
 }
});
document.addEventListener("submit",async e=>{
 e.preventDefault();const f=e.target,fd=new FormData(f),v=Object.fromEntries(fd);
 if(f.id==="noteQuery"){query=v.q.trim();number=1;render();return}
 if(f.id==="documentQuery"){docFilter.name=v.文件名称.trim();docFilter.uploader=v.上传人.trim();render();return}
 if(f.id==="dialogForm"&&!formState){$("#modal [data-a=riskSearch]")?.click();return}
 if(f.id==="search"){for(const k of Object.keys(v).filter(k=>k.endsWith("日期开始"))){const end=v[k.slice(0,-2)+"结束"];if(v[k]&&end&&v[k]>end){notice("结束日期须晚于或等于开始日期");return}}query=v.q.trim();filter=v.filter||"";facets=Object.fromEntries(Object.entries(v).filter(([k])=>k.startsWith("facet-")).map(([k,x])=>[k.slice("facet-".length),x.trim()]));number=1;render();return}
 if(f.id==="config"){for(const [k,x] of Object.entries(v))db.settings[k.replace(" · ","")]=x;try{await persist();notice("配置已保存")}catch(err){showFailure(err)}return}
 if(f.id!=="dialogForm"||f.dataset.busy)return;f.dataset.busy="1";
 const backup=JSON.stringify(db),newFiles=[];
 if(team&&formState?.mode==="equity"){
  const [section,id]=JSON.parse(formState.id);
  try{await intakeDesk.mutation({...v,action:"equityChange",id,section,owner:formState.owner,prior:formState.prior})}
  catch(err){showFailure(err)}finally{delete f.dataset.busy}
  return
 }
 try{if(formState.mode==="financial"){const saved=await saveFinancial(f,v,newFiles);if(page==="财报总览")analysisSelection.report=saved.id}else if(formState.mode==="upload"){
 const file=fd.get("file"),id=uid();await fileStore("readwrite",s=>s.put(file,id));newFiles.push(id);db.notes[rid]??={};(db.notes[rid].文档资料??=[]).unshift({id,文件名称:file.name,类别:v.类别,附件类型:extension(file.name),上传人:actor(),上传时间:day()});logs(rid,"上传文档")
 }else {readStructures(f,v);saveForm(v);if((proj()||formState?.mode==="admit")&&!team)dealCore.capture(JSON.parse(backup),db,actor(),day())}await persist();$("#modal").close();render();notice("已保存")}
 catch(err){db=team?structuredClone(team.data):JSON.parse(backup);await Promise.allSettled(newFiles.map(id=>fileStore("readwrite",s=>s.delete(id))));showFailure(err)}finally{delete f.dataset.busy}
});
document.addEventListener("change",e=>{if(e.target.id==="size"){size=+e.target.value;number=1;render()}if(e.target.id==="jump"){number=Math.trunc(+e.target.value)||1;render()}});
document.addEventListener("input",e=>{if(e.target.id==="folderSearch")for(const row of document.querySelectorAll(".docTree button"))row.hidden=!row.textContent.includes(e.target.value.trim())});
document.addEventListener("change",e=>{if(e.target.id==="allDocs")for(const row of document.querySelectorAll("[data-doc]"))row.checked=e.target.checked;if(e.target.matches("[data-doc]"))$("#allDocs").checked=![...document.querySelectorAll("[data-doc]")].some(i=>!i.checked)});
if(showingDemo&&!savedData)demoData.documents(db);
window.addEventListener("hashchange",route);route();
