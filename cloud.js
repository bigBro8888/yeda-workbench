"use strict";
// Presentation and drill-downs share the existing records, routes and permission checks.
const cloud = (() => {
 const project="直投项目管理", kinds=["自管基金","参股基金",project];
 const palette=["#2967e5","#099f97","#d58b2c","#646add","#5aa7de","#2869cc","#56b6b1","#8b9bb7"];
 const paths=[
 "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 "M3 7l9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4",
 "M2 9l10-6 10 6H2 M5 12v6 M12 12v6 M19 12v6 M2 21h20",
 "M3 6h7l2 2h9v12H3z M9 6V4h5v2",
 "M3 8h17l-4-4 M21 16H4l4 4",
 "M4 3h12l4 4v14H4z M8 16v-3 M12 16V9 M16 16v-5",
 "M4 20V10 M12 20V4 M20 20v-7",
 "M11 3a9 9 0 1 0 10 10H11z M14 3v7h7a8 8 0 0 0-7-7z",
 "M5 17V9a7 7 0 0 1 14 0v8l2 1H3z M10 21h4",
 "M3 4h18v6H3z M3 14h18v6H3z M7 7h1 M7 17h1",
 "M3 7h5m4 0h9M3 17h9m4 0h5 M8 5h4v4H8z M12 15h4v4h-4z",
 "M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10z",
 "M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
 "M3 4h18v16H3z M9 4v16 M5.8 8h.2m-.2 4h.2",
 "M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18 M7 16l2 2 4-4",
 "M3 9V4h5 M16 4h5v5 M3 15v5h5 M16 20h5v-5",
 "M3 20h18M5 20V6l9-3v17m0-12 5 1v11M9 9h1m-1 4h1m-1 4h1",
 "M4 5h16v12H9l-5 4zM8 9h8M8 13h5",
 "M2 19 12 3l10 16H2z M12 9v4m0 3v.1",
 "M3 12h17m-6-6 6 6-6 6",
 "M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3",
 "M12 2l3.1 6.3 7 1-5 5 1.2 7-6.3-3.4-6.3 3.4 1.2-7-5-5 7-1z"
 ];
 const icon=i=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[i]+'"/></svg>';
 const fmt=n=>Number(n).toLocaleString("zh-CN",{maximumFractionDigits:2});
 const name=r=>first(r.基金名称,r.项目名称,r.企业全称);
 const jump=(label,...args)=>btn(label,"cloudGo",JSON.stringify(args),"link");
 const head=(label,extra="")=>'<div class="cy-head"><h2>'+esc(label)+'</h2>'+extra+'</div>';
 const empty=t=>'<div class="cy-empty">'+esc(t)+'</div>';
 const nav=(n,label=n)=>btn(label,"nav",n,"link");
 const titleFor=n=>n==="首页"?"工作台":pageLabel(n);
 const dialog=document.createElement("dialog");
 dialog.id="cy-dialog";
 document.body.append(dialog);
 function popup(label,body){
  dialog.innerHTML=head(label,btn("×","cyClose"))+body;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
 }
 function shell(){
  if(!$("#cy-search")){
   $(".product").outerHTML='<strong id="cy-page"></strong><button id="cy-search" data-a="cyFind">'+icon(12)+'<span>搜索基金、项目、功能</span><kbd>Ctrl K</kbd></button>';
   $("#identity").before(Object.assign(document.createElement("button"),{id:"cy-ai",innerHTML:icon(11)+" AI 助手"}));
   $("#cy-ai").dataset.a="nav";$("#cy-ai").dataset.v="易投AI";
  }
  const inPost=proj()&&!!record()&&projectDetailMode()==="post";
  const parent=groups.find(g=>g.slice(2).includes(page));
  const category=inPost?"投后管理":page==="下级基金"?"数据穿透":parent?.[0]||(page==="首页"?"个人空间":page==="驾驶舱"||page==="管理费缴费通知"?"运营与分析":"投资业务");
  $("#cy-page").innerHTML='<span>'+esc(category)+'</span>'+esc(titleFor(page));
  $('header [data-a="collapse"]').innerHTML=icon(13);
  $('header [data-a="work"]').innerHTML=icon(14)+'<span>日常工作</span>';
  $('header [data-a="full"]').innerHTML=icon(15);
  $("#identity").dataset.initial=Array.from(window.demoAccess?.name||actor())[0];
  $("#cy-search").setAttribute("aria-label","搜索基金、项目、功能");
  $("#cy-ai").setAttribute("aria-label","AI 助手");
  if(!team&&!$("#data-mode")){
   const mode=document.createElement("select");
   mode.id="data-mode";mode.setAttribute("aria-label","数据来源");
   mode.add(new Option("演示数据","1"));
   mode.add(new Option("验收演示","review"));
   mode.add(new Option("组合演示","strategy"));
   mode.add(new Option("报送演示","indicators"));
   mode.add(new Option("子基金季报演示","filing"));
   mode.add(new Option("返投认定演示","returns"));
   mode.add(new Option("上会材料演示","meeting"));
   mode.add(new Option("经营周报演示","weekly"));
   mode.add(new Option("项目档案演示","archives"));
   mode.add(new Option("部门表单演示","forms"));
   mode.add(new Option("财报识别演示","reading"));
   mode.add(new Option("外部数据演示","feeds"));
   mode.add(new Option("初筛演示","screening"));
   mode.add(new Option("投决演示","deals"));
   mode.add(new Option("治理演示","governance"));
   mode.add(new Option("资金演示","capital"));
   mode.add(new Option("分配演示","allocation"));
   mode.add(new Option("清算演示","liquidation"));
   mode.add(new Option("受托与出资演示","relations"));
   if(demoData.mode==="restore"||localStorage.getItem("yeda.showcase.restore.v1"))mode.add(new Option("恢复演练","restore"));
   if(demoData.hasPrevious)mode.add(new Option("上版演示","previous"));
   mode.add(new Option("本地档案","0"));
   mode.value=demoData.mode;
   mode.title=showingDemo?"虚拟数据，仅供演示。切换到本地档案可查看原有数据":"当前使用本地档案。切换到演示数据可查看完整的模拟业务";
   mode.addEventListener("change",()=>{
    const url=new URL(location.href);
    url.searchParams.set("demo",mode.value);
    // The visited URL owns its selection, even when restored from the browser cache.
    mode.value=demoData.mode;
    location.assign(url);
   });
   $("#identity").before(mode);
  }
  document.title=titleFor(page)+" · "+systemName;
  $("#menu").querySelectorAll("button:not(.child)").forEach((b,i)=>{
   const [n,,...kids]=groups[i];
   b.querySelector("i").innerHTML=icon(i);
   if(!i)b.lastChild.textContent="工作台";
   if(kids.includes(page))b.classList.add("cy-parent");
   if([0,1,4,9].includes(i))b.insertAdjacentHTML("beforebegin",'<small>'+({0:"个人空间",1:"投资业务",4:"运营与分析",9:"组织与工具"})[i]+'</small>');
  });
  const anchor=$('#menu [data-v="现金流"]').previousElementSibling;
  anchor.insertAdjacentHTML("beforebegin",'<button data-a="nav" data-v="投后管理" class="'+(page==="投后管理"||inPost?"on":"")+'"><i>'+icon(7)+'</i>投后管理</button>');
  if(!scopedReader())anchor.insertAdjacentHTML("beforebegin",'<button data-a="nav" data-v="募资管理" class="'+(page==="募资管理"?"on":"")+'"><i>'+icon(2)+'</i>募资管理</button>');
  investor.pages.slice(1).forEach((n,i)=>anchor.insertAdjacentHTML("beforebegin",'<button data-a="nav" data-v="'+n+'" class="'+(page===n?"on":"")+'"><i>'+icon([6,5][i])+'</i>'+n+'</button>'));
  if(typeof ops!=="undefined"&&ops.enabled()){
   anchor.insertAdjacentHTML("afterend",'<button data-a="op-home" data-v="经营管理" class="'+(page==="经营管理"?"on":"")+'"><i>'+icon(16)+'</i>经营管理</button>');
   if(page==="经营管理")$("#cy-page").innerHTML="<span>经营管理</span>"+esc(ops.tabs.includes(group)?group:ops.tabs[0]);
  }
  if(inPost){
   $('#menu [data-v="直投项目管理"]')?.classList.remove("on");
   $('#menu [data-v="项目管理"]')?.classList.remove("cy-parent");
  }
  if(page==="下级基金")$('#menu [data-v="数据穿透"]').classList.add("on");
  personal.shell();
  $("#menu .on")?.setAttribute("aria-current","page");
  $("#tabs .on [data-a=workspaceTab]")?.setAttribute("aria-current","page");
  const star=$('#menu [data-a="desk-library"] i');if(star)star.innerHTML=icon(21);
  for(const button of document.querySelectorAll('#tabs [data-a="closeTab"]'))button.setAttribute("aria-label","关闭"+titleFor(button.dataset.v));
  const homeTab=$('#tabs [data-v="首页"]');if(homeTab)homeTab.textContent="工作台";
 }
 function find(q=""){
  const term=q.trim().toLowerCase();
  const matches=t=>t.toLowerCase().includes(term);
  const out=groups.flatMap(([n,,...kids])=>kids.length?kids:[n]).concat("投后管理",scopedReader()?[]:["募资管理"],investor.pages.slice(1)).filter(n=>matches(n+titleFor(n)));
  $("#cy-results").innerHTML=personal.search(term)+(typeof ops!=="undefined"&&ops.enabled()?ops.tabs.filter(t=>matches("经营管理"+t)).map(t=>jump(t,"经营管理","",t)).join(""):"")+kinds.map(k=>{
   const list=db[k].filter(r=>matches([name(r),r.基金简称,r.企业全称,r.企业简称,r.项目经理,r.基金经理].join(" ")));
   return list.length?head(k+" · "+list.length)+list.slice(0,30).map(r=>jump(name(r),k,r.id)).join("")+(list.length>30?"请缩小搜索范围，仅显示前 30 条":""):"";
  }).join("")+(out.length?head("功能入口")+out.map(n=>nav(n,titleFor(n))).join(""):"")||empty("没有匹配的记录");
 }
 function distribution(rows,key,k){
  const buckets=new Map();
  for(const r of rows){const label=r[key]||"未填写";buckets.set(label,(buckets.get(label)||0)+1)}
  let offset=0;
  const stops=[],legend=[];
  for(const [label,count] of buckets){
   const color=palette[stops.length%palette.length],end=offset+count/rows.length*100;
   stops.push(color+" "+offset+"% "+(end-Math.min(.6,(end-offset)/10))+"%, white 0 "+end+"%");offset=end;
   legend.push('<button data-a="cySlice" data-v="'+esc(JSON.stringify([k,key,label]))+'"><i style="background:'+color+'"></i>'+esc(label)+'<b>'+count+' 支</b><small>'+fmt(100*count/rows.length)+'%</small></button>');
  }
  if(k===project&&rows.length)return '<div class="cy-bars">'+[...buckets].sort(([a],[b])=>flowOrder().indexOf(a)-flowOrder().indexOf(b)).map(([label,count],i)=>'<button data-a="cySlice" data-v="'+esc(JSON.stringify([k,key,label]))+'"><span>'+esc(label)+'</span><span><i style="width:'+100*count/Math.max(...buckets.values())+'%;background:'+(intakeCore.managed(db,label)?"#18a59e":"#3977e7")+'"></i></span><b>'+count+' 个</b></button>').join("")+'</div>';
  return '<div class="cy-mix"><div class="cy-ring" style="background:conic-gradient('+(stops.join(",")||"#e9edf4 0% 100%")+')"><div><b>'+rows.length+'</b>'+(k===project?"个项目":"支基金")+'</div></div><div class="cy-legend">'+(legend.join("")||"暂无记录")+'</div></div>';
 }
 function mix(){
  return '<div class="cy-grid">'+panel(head("项目阶段",btn("项目看板 →","cyBoard","","link"))+distribution(db[project],"项目状态",project))+panel(head("基金分布",nav("驾驶舱","经营分析 →"))+distribution(allFunds(),"基金状态","基金"))+'</div>';
 }
 function metrics(items){
  return '<div class="cy-metrics">'+items.map(([label,value,hint,action,v,i],idx)=>{
   const tag=action?"button":"div";
   return '<'+tag+' class="cy-stat" style="--tone:'+palette[idx]+'" '+(action?'data-a="'+action+'" data-v="'+esc(v)+'"':'')+'><span>'+icon(i)+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(hint)+'</small></'+tag+'>';
  }).join("")+'</div>';
 }
 function home(){
  const jobs=(db.notes.daily||[]).filter(j=>team?canReview(j):j.type==="我的待办");
  return '<div class="cy-intro"><div><h1>'+esc(window.demoAccess?.name||actor())+'，你好</h1><span>'+new Date().toLocaleDateString("zh-CN",{month:"long",day:"numeric",weekday:"long"})+' · '+(team?"团队工作区":"演示工作区")+'</span></div><div>'+personal.action("导出日历","calendar")+btn("投后管理","nav","投后管理")+btn("财报收集进度","cyReports")+btn("打开项目看板","cyBoard","","primary")+'</div></div>'+
  metrics([["基金认缴总额",fmt(total(allFunds(),"基金认缴规模")),"万元 · "+allFunds().length+" 支基金","nav","驾驶舱",1],
   ["直投累计出资",fmt(total(db[project],"累计出资金额")),"万元 · "+db[project].length+" 个项目","nav",project,3],
   ["我的待办",jobs.length,"查看日常工作","work","",5],["风险记录",risks().length,"查看风险明细","riskReset","",8]])+weeklyDesk.banner()+investmentReview.reminders()+mix()+personal.home()+committeeDesk.home();
 }
 const sections=["在管项目","收集中心","报送任务","风险监测","组合风险","外部数据","财务报表","项目跟进","重大风险事项","投后会议","定期报告","已退出"];
 function postData(){
  const all=db[project].filter(r=>inPostInvestment(r.项目状态));
  const live=all.filter(r=>r.项目状态!=="全部退出");
  const notes=(r,k)=>db.notes[r.id]?.[k]||[];
  const section=sections.includes(group)?group:sections[0];
  return {all,live,notes,section};
 }
 function switchPost(){
  const {section,all,live,notes}=postData();
  for(const button of document.querySelectorAll(".post-tabs button")){
   button.setAttribute("aria-pressed",String(button.dataset.v===section));
  }
  const body=$(".post-content");
  body.setAttribute("aria-label",section);
  body.innerHTML=aftercareBody(section,all,live,notes);
 }
 function aftercare(){
  const {section,all,live,notes}=postData();
  const tabs=sections.map(k=>'<button type="button" data-a="postSection" data-v="'+k+'" aria-pressed="'+(section===k)+'">'+k+'</button>').join("");
  const metric=(label,value,hint,k,i)=>[label,value,hint,"postSection",k,i];
  const stats=metrics([
   metric("在管项目",live.length,"个项目","在管项目",3),
   metric("累计出资",fmt(total(live,"累计出资金额")),"万元 · 在管项目","在管项目",1),
   metric("重大风险事项",live.reduce((s,r)=>s+notes(r,"重大风险事项").length,0),"条记录","重大风险事项",8),
   metric("已退出",all.length-live.length,"个项目","已退出",5)
  ]);
  const heading='<div class="cy-intro"><div><h1>投后管理</h1><span>跟踪已出资及部分退出项目的经营、报送与风险</span></div>'+btn("财报收集进度","cyReports","","primary")+'</div>';
  const content=aftercareBody(section,all,live,notes);
  return heading+stats+'<section class="panel post-panel"><div class="post-tabs" role="group" aria-label="投后管理栏目">'+tabs+'</div>'+
   '<div class="post-content" role="region" aria-label="'+section+'">'+content+'</div></section>';
 }
 function aftercareBody(section,all,live,notes){
  if(section==="组合风险")return intakeDesk.portfolio(workspaceNav.source());
  if(section==="风险监测")return riskMonitor.screen();
  if(section==="外部数据")return externalDesk.screen();
  if(section==="报送任务")return intakeDesk.screen();
  if(section==="收集中心")return recordView.collection();
  const open=(r,label,g,k)=>jump(label,project,r.id,g,k,"post");
  const rows=section==="已退出"?all.filter(r=>r.项目状态==="全部退出"):live;
  const cards=rows.map(r=>{
   const ledger=notes(r,"财务情况").slice().sort((a,b)=>String(b.填写时间).localeCompare(String(a.填写时间)));
   const current=ledger[0],risk=notes(r,"重大风险事项"),badge=first(r.企业简称,r.项目名称).slice(0,2);
   const actions=[["项目跟进 ("+notes(r,"项目跟进").length+")","投后管理","项目跟进",17],["财务报表","财务情况","财务情况",6],["重大风险 ("+risk.length+")","投后管理","重大风险事项",18],["投后会议","投后管理","投后会议",14],["定期报告","投后管理","定期报告",20],["退出计划","投资退出","退出计划",19]];
   return '<section class="cy-company"><div class="company-line"><div class="rv-id">'+esc(badge)+'</div><div class="company-name"><h2>'+open(r,name(r),"企业概况","")+'<small>'+esc(r.项目状态)+'</small></h2><span>'+esc(first(r.清科行业))+'　/　'+esc(first(r.运营主体所在地))+'</span></div>'+
    '<div><span>项目经理</span><b>'+esc(first(r.项目经理))+'</b></div><div><span>累计出资（万元）</span><b>'+(r.累计出资金额!=null&&r.累计出资金额!==""?fmt(r.累计出资金额):"—")+'</b></div><div><span>最新财报</span><b>'+esc(first(current?.报表期间,"待补录"))+'</b></div></div>'+
    '<div class="cy-actions">'+actions.map(([label,g,k,i])=>open(r,label,g,k).replace(">"+esc(label),">"+icon(i)+esc(label))).join("")+'</div></section>';
  }).join("");
  const spec={"财务报表":["财务情况","报表期间","报表类型","填写时间"],"项目跟进":["投后管理","事项名称","跟进类型","跟进日期"],"重大风险事项":["投后管理","风险内容","风险级别","发生日期"],"投后会议":["投后管理","会议名称","会议类型","会议时间"],"定期报告":["投后管理","报告标题","报告分类","上传日期"]}[section];
  let content=cards||empty("暂无"+section+"记录");
  if(spec){
   const [g,...fields]=spec,k=section==="财务报表"?"财务情况":section;
   content=table(["项目",...fields,"操作"],rows.flatMap(r=>{
    const entries=notes(r,k);
    return (entries.length?entries:[{}]).map(n=>[esc(name(r)),...fields.map(f=>esc(first(n[f]))),open(r,entries.length?"查看明细":"打开档案",g,k)+(k==="重大风险事项"?(intakeDesk.riskAction(r.id,n)||esc(n.状态||"")):"")]);
   }));
  }
  return content;
 }
 function board(rows){
  const stages=[...new Set([...flowOrder(),...rows.map(r=>r.项目状态||"未填写")])];
  return '<div class="cy-board">'+stages.map((s,i)=>{
   const list=rows.filter(r=>(r.项目状态||"未填写")===s);
   return '<section style="--tone:'+palette[i%8]+'">'+head(s,'<b>'+list.length+'</b>')+'<small>拟投 '+fmt(total(list,"拟投资金额"))+' 万元</small>'+list.map(r=>'<div>'+btn(name(r),"detail",r.id,"link")+'<p>'+esc(first(r.企业全称))+'</p><strong>'+fmt(Number(r.拟投资金额)||0)+' 万元</strong><p>'+esc(first(r.项目经理,"未指定经理"))+'</p>'+btn("投前","detail",r.id)+btn("投后","postdetail",r.id)+'</div>').join("")+'</section>';
  }).join("")+'</div>';
 }
 function summary(rows){
  const keys=fund()?["基金认缴规模","基金实缴规模","已投资金额"]:["拟投资金额","累计出资金额"];
  return metrics([["筛选结果",rows.length,fund()?"支基金":"个项目",null,null,3],...keys.map((k,i)=>[k,typeof scopedReader==="function"&&scopedReader()&&(!rows.length||rows.some(r=>r[k]==null||r[k]===""))?"—":fmt(total(rows,k)),"万元",null,null,i+1])]);
 }
 function history(){
  const rows=Object.entries(db.notes[rid]||{}).flatMap(([k,list])=>Array.isArray(list)?list.map(r=>[first(r.填写时间,r.发生日期,r.跟进日期,r.发生时间,r.时间,""),k,first(r.事项名称,r.操作,r.报表期间,r.文件名称,r.合同名称,r.项目名称,r.基金名称,r.状态),first(r.填写人,r.上传人,r.经办人)]):[]);
  rows.sort((a,b)=>String(b[0]).localeCompare(String(a[0])));
  popup("业务动态 · "+name(record()),table(["日期","业务类别","事项","记录人"],rows.map(row=>row.map(esc))));
 }
 const today=new Date();
 let year=today.getFullYear()-1,period="全年";
 function reportRows(){
  return db[project].filter(r=>intakeCore.managed(db,r.项目状态)).map(r=>[r,(db.notes[r.id]?.财务情况||[]).some(n=>String(n.年度)===String(year)&&n.期间===period)]);
 }
 function exportMissing(){
  const rows=reportRows().filter(([,done])=>!done).map(([r])=>[year,period,name(r),r.企业全称,r.项目经理,"待补"]);
  const cell=x=>{const t=String(x??"");return '"'+(/^\s*[=+@-]/.test(t)?"'":"")+t.replaceAll('"','""')+'"'};
  const csv=[["年度","期间","项目","企业","项目经理","状态"],...rows].map(row=>row.map(cell).join(",")).join("\r\n");
  download(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),"待补财报-"+year+period+".csv");
 }
 function reports(){
  const list=reportRows();
  const missing=list.filter(([,done])=>!done);
  popup("投后财报收集进度",'<div class="bar"><input aria-label="报告年度" id="cy-year" type="number" min="1900" max="9999" value="'+year+'"><select aria-label="报告期间" id="cy-period">'+["全年","上半年","下半年","一季度","二季度","三季度","四季度"].map(x=>'<option '+(x===period?"selected":"")+'>'+x+'</option>').join("")+'</select>'+btn("查询","cyCheck")+(missing.length?btn("导出待补清单","cyExport"):"")+'</div><p>'+year+'年 '+period+' · 已录入 '+(list.length-missing.length)+' / '+list.length+' · 待补 '+missing.length+'</p><p class="muted">统计项目出资、部分退出阶段的项目，以财务情况中同年度、同期间的记录为准。</p>'+table(["项目","项目经理","进度","财务情况"],list.sort((a,b)=>Number(a[1])-Number(b[1])).map(([r,done])=>[esc(name(r)),esc(first(r.项目经理)),done?"已录入":"待补",jump("打开",project,r.id,"财务情况","财务情况","post")])));
 }
 const viewKey=()=>(typeof demoData==="undefined"?"yeda.views.":demoData.storageKey("yeda.views."))+JSON.stringify([team?.user.id||actor(),page]);
 function saved(){
  try{return JSON.parse(localStorage.getItem(viewKey())||"[]")}catch{return []}
 }
 function views(){
  return '<div class="cy-views">'+btn("保存当前视图","cySaveView")+saved().map((x,i)=>'<span>'+btn(x.label,"cyLoad",i,"link")+btn("×","cyDrop",i,"link")+'</span>').join("")+'</div>';
 }
 function saveViews(list){
  try{localStorage.setItem(viewKey(),JSON.stringify(list));dialog.close();render()}catch{notice("浏览器无法保存个人视图")}
 }
 function handle(a,v){
  switch(a){
   case "cySaveView":popup("保存当前视图",'<p>保存已应用的查询条件及视图模式，仅在此浏览器中可见。</p><input id="cy-view-name" maxlength="30" placeholder="输入视图名称"> '+btn("保存","cyStore","","primary"));$("#cy-view-name").focus();break;
   case "cyStore":{
    const label=$("#cy-view-name").value.trim();
    if(!label||saved().some(x=>x.label===label)){$("#cy-view-name").setCustomValidity("请填写未使用的名称");$("#cy-view-name").reportValidity();return}
    saveViews([...saved(),{label,query,filter,facets,advanced,post,projectView,fundView,grid:recordGrid.get()}]);break;
   }
   case "cyDrop":popup("移除个人视图",'<p>移除「'+esc(saved()[v]?.label)+'」？业务记录会保留。</p>'+btn("移除","cyRemove",v,"primary"));break;
   case "cyRemove":saveViews(saved().filter((_,i)=>i!==Number(v)));break;
   case "cyLoad":{
    const item=saved()[v];if(!item)return;
    ({query,filter,facets,advanced}=item);
    if(proj())({post,projectView}=item);
    if(fund())fundView=item.fundView||"卡片视图";
    if(item.grid)recordGrid.save(item.grid);
    number=1;render();break;
   }
   case "cyFind":popup("全局搜索",'<input autocomplete="off" id="cy-query" placeholder="基金、企业、合同、人员、文档或报告"><div id="cy-results"></div>');find();$("#cy-query").focus();break;
   case "cyBoard":projectView="阶段看板";post=false;navigate(project);break;
   case "cloudGo":navigate(...JSON.parse(v));break;
   case "cySlice":{
    const [k,field,label]=JSON.parse(v);
    popup(label+" · "+field,table(["名称","类别","负责人"],(k===project?[project]:kinds.slice(0,2)).flatMap(n=>db[n].filter(r=>(r[field]||"未填写")===label).map(r=>[jump(name(r),n,r.id),n,esc(first(r.基金经理,r.项目经理))]))));break;
   }
   case "cyExport":exportMissing();break;
   case "cyReports":reports();break;
   case "cyCheck":if($("#cy-year").value&&$("#cy-year").reportValidity()){year=Number($("#cy-year").value);period=$("#cy-period").value;reports()}break;
   case "cyHistory":history();break;

  }
 }
 document.addEventListener("input",e=>{if(e.target.id==="cy-query")find(e.target.value)});
 document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!$("dialog[open]")){e.preventDefault();handle("cyFind")}});
 document.addEventListener("click",e=>{
  if(document.body.classList.contains("reveal")&&!e.target.closest("aside")){document.body.classList.remove("reveal");e.preventDefault();e.stopImmediatePropagation();return}
  const b=e.target.closest("[data-a]");if(!b)return;
  const {a,v}=b.dataset;
  if(dialog.contains(b)&&!["cyCheck","cyStore","cyExport"].includes(a))dialog.close();
  if(a.startsWith("cy")||a==="cloudGo"){e.stopImmediatePropagation();handle(a,v)}
 },true);
 window.addEventListener("hashchange",()=>dialog.close());
 return {aftercare,switchPost,views,shell,home,board,summary,mix};
})();
