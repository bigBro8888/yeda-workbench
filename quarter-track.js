"use strict";
// A quarter's holding perimeter is historical. Collection and remediation statuses are live.
const quarterTrack=(()=>{
 const M=strategyMath,nav="季度跟踪",tabs=["企业报送","子基金报送","风险整改","季度简报"];
 const {num,badge,metrics,note}=ops;
 const link=(title,...path)=>btn(title,"cloudGo",JSON.stringify(path),"link");
 const taskBtn=(label,key,id)=>btn(label,"inbox-"+key,id,"link");
 const action=(label,key,id="",cls="link")=>btn(label,"qt-"+key,id,cls);
 const fundPage=f=>db.自管基金.includes(f)?"自管基金":"参股基金";
 const ordinary=t=>["已完成","整改中"].includes(t.status);
 function periods(){
  const last=M.ended(day());
  const tasks=(db.settings.intake||[]).map(t=>intakeCore.quarterNo(t.period));
  const filings=db.直投项目管理.flatMap(p=>(db.notes[p.id]?.财务情况||[]).filter(r=>r.报表类型==="季度报表").map(r=>quarterly.index(r.年度+"年"+r.期间)));
  return [...new Set([last,...M.periods(db,allFunds(),day()),...tasks,...filings].filter(i=>Number.isFinite(i)&&i<=last))].sort((a,b)=>b-a);
 }
 function model(root,selection,snapshot){
  const options=periods();
  const [wanted,filter,level]=selection.split("~"),i=options.find(x=>M.label(x)===wanted)??options[0],q=M.label(i),cut=fundReturns.end(i);
  const graph=snapshot||investor.trace(db,root,cut),children=new Map();
  for(const x of graph.rows)if(x.k==="已投子基金信息"&&x.t&&!x.warning){
   if(!children.has(x.t))children.set(x.t,[]);
   children.get(x.t).push(x);
  }
  const tasks=(db.settings.intake||[]).filter(t=>t.period===q&&t.status!=="已取消");
  function entry(kind,projects,paths){
   const org=kind==="企业",p=projects[0],matches=tasks.filter(t=>t.kind===kind&&projects.some(r=>r.id===t.target));
   const records=projects.flatMap(r=>{
    const n=db.notes[r.id]||{};
    return org?(n.财务情况||[]).filter(s=>s.报表类型==="季度报表"&&quarterly.index(s.年度+"年"+s.期间)===i):
     (n.基金估值||[]).filter(s=>quarterly.index(s.定期估值季度)===i);
   });
   const reports=org?[]:(db.notes[p.id]?.定期报告||[]).filter(r=>quarterly.index(String(r.报告年度)+r.报告季度)===i);
   const doc=reports.length>0;
   const t=matches[0],r=records[0],fields=intakeCore.fields(kind).slice(0,org?4:1);
   let issue="";
   if(records.length>1||matches.length>1)issue="同季多份底稿或任务";
   else if(r&&org&&r.币种!=="人民币")issue="需核实币种";
   else if(r&&fields.some(k=>M.val(r[k])==null))issue="缺少必填指标";
   else if(t&&ordinary(t)&&(!r||r.任务编号!==t.id||(org?fields:intakeCore.fields(kind)).some(k=>M.val(r[k])!==M.val(t.values?.[k]))))issue="入账记录与审核结果不符";
   else if(!org&&t&&ordinary(t)&&!reports.some(d=>d.任务编号===t.id))issue="缺少对应的审核季报";
   else if(t&&!ordinary(t)&&(r||doc))issue="已有同季度档案，请核对后处理";
   else if(!r&&doc)issue="有定期报告，缺少估值";
   else if(!r&&!t&&projects.length>1)issue="同一企业有多份档案，请指定报送主体";
   const ready=!!r&&!issue,status=issue?"待核对":ready?t?"已入账":"已有底稿":t?.status||"未下发";
   let previous="";
   if(org&&!ready){
    const older=projects.flatMap(r=>db.notes[r.id]?.财务情况||[]).filter(s=>s.报表类型==="季度报表")
     .map(row=>({row,date:quarterly.index(row.年度+"年"+row.期间)})).filter(s=>s.date!=null&&s.date<i);
    const last=older.sort((a,b)=>b.date-a.date).find(({date,row})=>older.filter(s=>s.date===date).length===1&&row.币种==="人民币"&&fields.every(k=>M.val(row[k])!=null));
    previous=last?M.label(last.date):"无可比档案";
   }
   return {kind,projects,paths,p,t,r,matches,records,issue,ready,status,previous,
    overdue:!ready&&t&&["待填报","已退回"].includes(status)&&t.due<day(),
    amount:ready?M.val(r[fields[0]]):null,profit:org&&ready?M.val(r[fields[1]]):null};
  }
  const firms=graph.companies.map(x=>entry("企业",[...x.projects],x.paths));
  const funds=[...children].map(([p,paths])=>entry("子基金",[p],paths));
  const ids=new Set(firms.flatMap(f=>f.projects.map(r=>r.id)));
  const historical=intakeCore.riskAt(db,cut,ids).filter(r=>r.status!=="已销号");
  const live=intakeCore.riskDetails(db,day(),ids).filter(r=>r.status!=="已销号");
  const ready=firms.filter(f=>f.ready),issues=[...graph.issues];
  const sales=M.total(ready,"amount"),profit=M.total(ready,"profit");
  return {root,q,cut,i,options,filter,direct:level==="直接",firms,funds,live,historical,issues,sales,profit,ready};
 }
 function badgeFor(x){
  const flag=x.overdue||x.issue||!x.ready;
  return badge(x.overdue?x.status+" · 逾期":x.status,flag)+(x.issue?'<small>'+esc(x.issue)+'</small>':"")+(x.previous?'<small>上次完整底稿 · '+esc(x.previous)+'</small>':"");
 }
 function trace(x){
  const paths=x.paths.map(r=>esc(r.names.join(" › ")));
  return '<details class="qt-trace"><summary>'+paths.length+' 条持有路径</summary>'+paths.map(s=>'<p>'+s+'</p>').join("")+'</details>';
 }
 function source(x){
  return x.projects.map(p=>x.kind==="企业"?link(M.name(p),"直投项目管理",p.id,"财务情况","财务情况","post"):link(M.name(p),fundPage(p),p.id,"运营管理","基金估值")).join(" ");
 }
 function controls(x){
  const {t,p}=x;
  if(!t&&!x.ready&&!x.issue&&writable())return action("下发任务","plan",p.id);
  const items=x.matches.map(t=>taskBtn("详情","view",t.id));
  if(!x.issue&&t){
   items.unshift(intakeDesk.taskActions(t));
   if(t.status==="整改中")items.unshift(taskBtn("处置","resolve",t.id));
  }
  if(x.r)items.push(action("查底稿","source",p.id));
  return items.join(" ")||source(x);
 }
 function ownFiling(m){
  const parents=allFunds().filter(f=>f!==m.root).flatMap(f=>investor.trace(db,f,m.cut).rows.filter(r=>r.depth===1&&r.t===m.root&&!r.warning));
  const records=(db.notes[m.root.id]?.基金估值||[]).filter(r=>quarterly.index(r.定期估值季度)===m.i);
  const navValue=records.length===1?M.val(records[0]["期末净资产（万元）"]):null;
  const reported=(db.notes[m.root.id]?.定期报告||[]).some(r=>quarterly.index(String(r.报告年度)+r.报告季度)===m.i);
  return '<h3>本基金报送情况</h3>'+note("该季末没有下级基金，无需向下派发任务。以下为本基金向出资方报送所需的档案。")+
   table(["本基金","报告期","期末净资产","定期报告"],[[esc(M.name(m.root)),m.q,link(navValue==null?"核对估值":num(navValue),page,rid,"运营管理","基金估值"),link(reported?"查看报告":"补充报告",page,rid,"日常管理","定期报告")]])+
   (parents.length?'<h3>直接出资基金</h3>'+table(["基金名称","实缴金额","持有比例","操作"],parents.map(x=>[esc(M.name(x.r)),num(x.amount),x.part==null?"—":num(x.part*100)+"%",link("查看上级报送进度",fundPage(x.r),x.r.id,nav,tabs[1],m.q)])):"");
 }
 function sliceFunds(m,direct=m.direct){
  return direct?m.funds.filter(x=>x.paths.some(r=>r.depth===1)):m.funds;
 }
 function selection(q,filter,direct){
  return q+(direct?"~"+(filter||"全部")+"~直接":filter&&filter!=="全部"?"~"+filter:"");
 }
 function fundProgress(m){
  const rows=sliceFunds(m),direct=sliceFunds(m,true).length;
  const count=status=>rows.filter(x=>x.status===status).length;
  const ready=rows.filter(x=>x.ready).length,late=rows.filter(x=>x.overdue).length;
  const lateReturns=rows.filter(x=>x.overdue&&x.status==="已退回").length;
  const choices=[["直接持有",direct,"direct"],["全部层级",m.funds.length,"all"]].map(([label,n,value])=>
   '<button type="button" data-a="qt-level" data-v="'+value+'" aria-pressed="'+(m.direct===(value==="direct"))+'">'+label+" "+n+'</button>').join("");
  return '<div class="qt-scope"><div role="group" aria-label="子基金层级">'+choices+'</div>'+
   '<span>按基金去重 · '+(m.direct?"仅本基金直接出资":"含间接持有")+'</span></div>'+
   metrics([["已齐备",ready+" / "+rows.length,"审核入账 "+count("已入账")+" · 已有底稿 "+count("已有底稿")],
    ["待填报",count("待填报")+" 支","已逾期 "+(late-lateReturns)+" · 未下发 "+count("未下发")],
    ["退回补报",count("已退回")+" 支","补报逾期 "+lateReturns+" 支"],
    ["待审核",count("待审核")+" 支","另有 "+count("待核对")+" 支待核对"]]);
 }
 function fundStatus(x){
  const t=x.t,v=t?.submissions?.at(-1),version=t?.submissions?.length;
  const hint=x.status==="已退回"?t.reason:x.status==="已入账"?[v?.reviewer||t.reviewer,v?.reviewDate].filter(Boolean).join(" · "):
   x.status==="待审核"?[v?.actor||t.submitter,v?.date].filter(Boolean).join(" · "):"";
  const details=[version?"第 "+version+" 版":"",hint].filter(Boolean).join(" · ");
  return badgeFor(x)+(details?'<small>'+esc(details)+'</small>':"");
 }
 function deadline(x){
  const t=x.t;
  if(!t)return "无任务";
  const last=t.extensions?.at(-1),days=x.overdue?Math.round((Date.parse(day())-Date.parse(t.due))/86400000):0;
  return esc(t.due)+(days?'<small class="qt-late">已逾期 '+days+' 天</small>':"")+
   (last?'<small>原期限 '+esc(last.prior)+'</small>':"")+
   (t.reminded?'<small>上次催办 '+esc(t.reminded)+'</small>':"");
 }
 function collection(m,org){
  const data=org?m.firms:sliceFunds(m),scope=org?"企业":"子基金";
  const modes={全部:data,待跟进:data.filter(x=>!x.ready),待审核:data.filter(x=>x.status==="待审核"),逾期:data.filter(x=>x.overdue),已齐备:data.filter(x=>x.ready)};
  if(!org){
   modes.待填报=data.filter(x=>x.status==="待填报");
   modes.已退回=data.filter(x=>x.status==="已退回");
   modes.未披露持仓=data.filter(x=>x.ready&&positionReview.status(x).state==="未披露");
  }
  const filter=Object.hasOwn(modes,m.filter)?m.filter:"全部";
  const list=modes[filter].slice().sort((a,b)=>Number(a.ready)-Number(b.ready)||Number(!!b.overdue)-Number(!!a.overdue));
  const kind=org?"累计营收":"期末净资产";
  const requests=data.filter(x=>x.status==="未下发");
  const bar='<div class="qt-bar">'+Object.entries(modes).map(([k,v])=>action(k+" "+v.length,"filter",k,k===filter?"active":"")).join("")+
   (writable()&&requests.length?action("批量下发","plan","","primary"):"")+'</div>';
  if(!org&&!m.funds.length)return ownFiling(m);
  if(!data.length)return note("截至 "+m.cut+"，该基金未登记有效的"+scope+"持仓。请核实关联档案及生效日期。");
  const rows=list.map(x=>[
   '<div class="qt-name">'+source(x)+(org?indicatorDesk.link(x.p.id,m.q):"")+trace(x)+'</div>',org?badgeFor(x):fundStatus(x),
   esc(x.t?.manager||x.p.项目经理||x.p.基金经理||"待指定"),
   deadline(x),
   num(x.amount),...(org?[num(x.profit)]:[positionReview.cell(x)]),'<div class="qt-actions">'+controls(x)+'</div>'
  ]);
  return bar+(rows.length?table([scope,"报送状态","负责人","截止日",kind,...(org?["净利润"]:["直投持仓"]),"操作"],rows):note("当前筛选无匹配记录。"))+
   note("持仓取季末有效关系，任务状态随办理进度更新。已齐备包括审核入账和已有的有效档案。"+(org?"同一企业按信用代码归并，档案冲突时不汇总。":"各层净资产单列，不与上层基金相加。"));
 }
 function checks(m){
  if(!m.firms.length)return "";
  const rows=m.firms.map(x=>{
   const assets=x.ready?M.val(x.r.总资产):null,debt=x.ready?M.val(x.r.总负债):null;
   const flags=[x.profit<0?"累计亏损":"",debt>assets?"负债超过资产":""].filter(Boolean);
   return [source(x),num(x.profit),num(assets),num(debt),badge(!x.ready?"报表待核对":flags.join("、")||"两项均未触发",!x.ready||flags.length>0),x.r?action("查底稿","source",x.p.id):link("跟进报送",page,rid,nav,tabs[0],m.q+"~待跟进")];
  });
  return '<h3>企业财务核查 · '+m.q+'</h3>'+note("按已齐备底稿检查累计亏损、负债超过资产两项指标。这里显示核查结果，整改进度以登记事项为准。")+
   table(["企业","累计净利润","总资产","总负债","核查结果","操作"],rows);
 }
 function risks(m){
  const rows=m.live.map(x=>[esc(x.name),esc(x.source),esc(x.text),badge(x.status,x.late),esc(x.owner||"待分派"),esc(x.due||"未设定"),taskBtn("处置","resolve",x.id)]);
  return '<h3>当前未销号 · '+rows.length+'</h3>'+note("覆盖季末持有企业的当前事项，包含季末后发现的风险。")+
   (rows.length?table(["企业","来源","事项","状态","责任人","期限","操作"],rows):badge("当前无未销号事项"))+
   '<h3>季末快照 · '+m.cut+'</h3>'+(m.historical.length?table(["企业","风险事项","季末进度","季末责任人"],m.historical.map(x=>[esc(x.name),esc(x.text),esc(x.status),esc(x.owner||"待分派")])):note("该季末无已登记未销号事项。"))+checks(m);
 }
 function gaps(m){
  const missing=m.firms.filter(x=>!x.ready);
  if(!missing.length)return "";
  const paths=missing.flatMap(x=>x.paths),cost=M.total(paths,"exposure");
  return '<p>经营合计未覆盖 '+missing.length+' 家企业，涉及 '+paths.length+' 条路径。对应穿透成本 '+num(cost)+' 万元。'+
   (paths.some(p=>p.estimatedCost)?"部分路径按实缴比例估算。":"")+'成本仅说明覆盖范围，未使用历史金额填补缺报。</p>'+
   table(["未纳入企业","本季情况","上次完整底稿","穿透成本（万元）"],missing.map(x=>[esc(M.name(x.p)),esc(x.issue||x.status),esc(x.previous),num(M.total(x.paths,"exposure"))]));
 }
 function paper(m){
  const name=M.name(m.root);
  const body=quarterly.cover("基金季度跟踪简报",{基金名称:name},m.q,showingDemo,"内部复核稿")+
   '<h2>报送覆盖与经营表现</h2><p>截至 '+m.cut+'，穿透至 '+m.firms.length+' 家企业、'+m.funds.length+' 支下级基金。编制时可核对 '+m.ready.length+' 家企业，合计本年累计营收 '+num(m.sales)+' 万元、净利润 '+num(m.profit)+' 万元。按企业全额统计，不按持股比例折算，不代表基金收益。</p>'+
   gaps(m)+indicatorDesk.appendix(m)+(m.issues.length?'<p>持仓复核　'+m.issues.map(esc).join("、")+'</p>':"")+
   [["底层企业经营数据",m.firms,true],["下级基金净资产",m.funds,false]].map(([k,rows,org])=>'<h2>'+k+'</h2>'+(rows.length?table(["主体","路径数","状态",org?"累计营收":"期末净资产",...(org?["净利润"]:[]),"依据"],rows.map(x=>[esc(M.name(x.p)),x.paths.length,esc(x.status),num(x.amount),...(org?[num(x.profit)]:[]),esc(x.issue||x.t?.id||x.r?.id||"待补")])):"<p>当季无有效持仓。</p>")).join("")+
   positionReview.report(m)+'<h2>风险与后续安排</h2><p>季末未销号 '+m.historical.length+' 项，编制日未销号 '+m.live.length+' 项。尚需跟进 '+[...m.firms,...m.funds].filter(x=>!x.ready).length+' 个报送主体。各层基金净资产不加总，未审核或有冲突的底稿不计入经营合计。</p>'+
   (m.live.length?table(["企业","事项","责任人","当前进度"],m.live.map(x=>[esc(x.name),esc(x.text),esc(x.owner||"待分派"),esc(x.status)])):"");
  return reportStudio.withTemplate({order:[],brand:db.settings.reportIdentity?.brand||systemName,theme:db.settings.reportIdentity?.theme||"navy"},()=>reportStudio.layout("基金季度跟踪简报",body,null,""))+"</div>";
 }
 function view(root){
  const m=model(root,detailMode);
  const summary=sub===tabs[1]&&m.funds.length?fundProgress(m):metrics([
   ["企业报表",m.ready.length+" / "+m.firms.length,"已齐备 · 按企业去重"],
   ["下级估值",m.funds.filter(x=>x.ready).length+" / "+m.funds.length,"已齐备 · 含间接持有"],
   ["累计营收",num(m.sales),"净利润 "+num(m.profit)+" 万元"],
   ["当前未销号",m.live.length+" 项","季末 "+m.historical.length+" 项"]
  ]);
  const reports=sub===tabs[3]&&'<div class="qt-bar">'+action("Word","word","","")+action("PPT","ppt","","")+action("下载简报","download","","primary")+'</div><style>'+quarterly.css+'</style><div id="qt-paper">'+paper(m)+'</div>';
  const chosen=sub===tabs[3]?reports:sub===tabs[2]?risks(m):collection(m,sub!==tabs[1]);
  const parts='<div class="qt-head"><div><h3>季度跟踪</h3><span>持仓截至 '+m.cut+'　·　人民币万元</span></div>'+
   link("查看驾驶舱","驾驶舱",root.id,"集团领导","",m.q)+link("基金经营季报","投资报告",root.id,quarterly.title,m.q)+
   '<label>报告期 <select id="qt-period">'+m.options.map(i=>'<option '+(m.i===i?"selected":"")+'>'+M.label(i)+'</option>').join("")+'</select></label></div>';
  return panel('<div class="qt sd">'+parts+summary+
   (m.issues.length?'<details class="sd-alert"><summary>持有关系需核对 · '+m.issues.length+'</summary>'+m.issues.map(t=>note(esc(t))).join("")+'</details>':"")+chosen+'</div>');
 }
 function plan(rows,m){
  if(!writable()||!rows.length)throw Error("未找到可下发主体，请重新核对本期档案");
  const due=new Date(Date.parse(day())+7*86400000).toISOString().slice(0,10);
  modal("下发季度任务 · "+m.q,'<div id="qt-plan">'+note("从本季尚无底稿和有效任务的主体中选择，提交后进入投后报送任务。系统不会自动向外部发送通知。")+
   '<label>填报截止日 <input type="date" required id="qt-due" min="'+day()+'" value="'+due+'"></label>'+
   rows.map(x=>'<label><input type="checkbox" name="target" value="'+esc(x.p.id)+'" checked> '+esc(M.name(x.p))+'</label>').join("")+
   action("确认下发","send",m.q,"primary")+'</div>');
 }
 function evidence(x,q){
  if(!x?.records.length)throw Error("底稿已更新，请重新核对");
  const keys=intakeCore.fields(x.kind);
  const data=x.records.map(r=>'<p>'+esc([r.任务编号?"报送入账":"档案录入",r.填写人,r.填写时间,r.id].filter(Boolean).join(" · "))+'</p>'+
   table(["项目","档案值","报送值"],keys.map(k=>[k,num(M.val(r[k]??r[({"从业人数":"就业人数","本年累计纳税额":"缴纳税费"})[k]])),x.t?num(M.val(x.t.values?.[k])):"—"]))+
   (r.files||[]).map(f=>btn(f.name,"download",f.id,"link")).join(" ")).join("");
  modal("底稿核对 · "+q,source(x)+trace(x)+data+(x.t?taskBtn("查看报送历史","view",x.t.id):""));
 }
 document.addEventListener("change",e=>{
  if(e.target.id==="qt-period")navigate(page,rid,nav,sub,selection(e.target.value,"",sub===tabs[1]&&detailMode.endsWith("~直接")));
 });
 document.addEventListener("click",async e=>{
  const b=e.target.closest('[data-a^="qt-"]');
  if(!b||b.disabled||group!==nav||!fund()||scopedReader())return;
  const k=b.dataset.a.slice(3),id=b.dataset.v,m=model(record(),detailMode),rows=sub===tabs[1]?sliceFunds(m):m.firms;
  b.disabled=true;
  try{
   if(k==="level")return navigate(page,rid,nav,sub,selection(m.q,"",id==="direct"));
   if(k==="filter")return navigate(page,rid,nav,sub,selection(m.q,id,sub===tabs[1]&&m.direct));
   if(k==="source")return evidence(rows.find(x=>x.p.id===id),m.q);
   if(k==="plan")return plan(rows.filter(x=>x.status==="未下发"&&(!id||x.p.id===id)),m);
   if(k==="send"){
    const targets=Array.from(document.querySelectorAll("#qt-plan input:checked"),x=>x.value);
    if(!targets.length||m.q!==id||!targets.every(key=>rows.some(x=>x.p.id===key&&x.status==="未下发")))throw Error("请选择本季尚未下发的主体");
    return await intakeDesk.mutation({action:"create",period:m.q,due:$("#qt-due").value,targets});
   }
   if(k==="download")return strategyDesk.saveHtml($("#qt-paper .qr"),M.name(m.root)+"-"+m.q+"-基金季度跟踪简报");
   if(k==="word"||k==="ppt")await reportOffice.exportFile(k,$("#qt-paper .qr"));
  }catch(err){showFailure(err)}finally{b.disabled=false}
 });
 function groupData(a,q){
  const snapshot={companies:a.entities.map(e=>({...e,projects:new Set(e.paths.map(x=>x.t))})),rows:a.roots.flatMap(x=>x.graph.rows),issues:a.issues};
  return model(null,M.label(q),snapshot);
 }
 function dashboard(a,q){
  const m=groupData(a,q);
  const pct=m.firms.length?Math.round(m.ready.length*100/m.firms.length):0;
  const pending=m.firms.filter(x=>!x.ready);
  const rows=pending.map(x=>{
   const f=x.paths[0].chain[0];
   return [source(x),badgeFor(x),esc(x.t?.manager||x.p.项目经理),link("进入"+M.name(f),fundPage(f),f.id,nav,tabs[0],m.q+"~待跟进")];
  });
  return '<section class="qt-roll"><div><b>企业季报覆盖　'+m.ready.length+' / '+m.firms.length+'</b><span class="qt-meter"><i style="width:'+pct+'%"></i></span></div>'+
   '<div>累计营收（万元）<b>'+num(m.sales)+'</b></div><div>净利润（万元）<b>'+num(m.profit)+'</b></div>'+
   (rows.length?'<details><summary>跟进 '+rows.length+' 家企业</summary>'+table(["企业","报送进度","负责人","跟进路径"],rows)+'</details>':badge(m.firms.length?"本季已齐备":"本季无持仓"))+
   '<small>按季末持仓归并企业，采用截至当前已核对的本年累计报表。企业全额统计，不按权益折算。</small></section>';
 }
 function appendix(a,q){
  const m=groupData(a,q);
  return '<h2>五、底层企业季度经营情况</h2><p>当前可核对 '+m.ready.length+' / '+m.firms.length+' 家企业。本年累计营收 '+num(m.sales)+' 万元，净利润 '+num(m.profit)+' 万元。采用企业全额口径，未按持有比例折算，不计入基金净损益。缺报及冲突数据不作零值处理。</p>'+gaps(m)+
    (m.firms.length?table(["企业","本期状态","营业收入","净利润","报送任务或底稿"],m.firms.map(x=>[esc(M.name(x.p)),esc(x.status),num(x.amount),num(x.profit),esc(x.issue||x.t?.id||x.r?.id||"待补")])):"");
 }
 return {periods,model,view,tabs,dashboard,appendix,groupData,gaps};
})();
