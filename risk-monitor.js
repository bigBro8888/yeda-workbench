"use strict";
const riskMonitor=(()=>{
 const num=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)?null:+v;
 const byId=(d,id)=>d.直投项目管理.find(r=>r.id===id);
 function signals(d,today){
  const rows=[];
  for(const p of d.直投项目管理){
   for(const t of d.settings.clauses||[]){
    if(t.project!==p.id)continue;
    const a=clauseBook.inspect(d,t,today);
    if(a.urgent)rows.push({id:p.id+"/clause-"+t.id,owner:p.id,name:p.企业全称||p.项目名称,type:"投资条款",date:t.due,body:[t.name,t.title,a.result.label,a.status,a.escalated?"已升级至 "+(t.supervisor||"审批组"):"",a.delta<0?"逾期 "+(-a.delta)+" 天":"剩余 "+a.delta+" 天"].filter(Boolean).join(" · "),level:a.high?"高":"关注",section:"投资协议",tab:"协议执行情况",clause:t.id});
   }
   if(!intakeCore.managed(d,p.项目状态))continue;
   const n=d.notes[p.id]||{},name=p.企业全称||p.项目名称;
   const add=(id,date,type,body,section,tab,level="关注",url="")=>rows.push({id:p.id+"/"+id,owner:p.id,name,type,date,body,level,section,tab,url});
   const trend=intakeCore.salesTrend(d,p,today,d.settings.salesRule?.minimum??0);
   if(trend.hit)add("sales-series-"+trend.period,trend.period,"营收连降",trend.text,"财务情况","财务情况","高");
   const finance=n.财务情况||[];
   const due=quarterly.index(today.slice(0,4)+"Q"+Math.ceil(Number(today.slice(5,7))/3))-1;
   const period=Math.floor(due/4)+"Q"+(due%4+1);
   const records=finance.filter(x=>x.报表类型==="季度报表"&&quarterly.index(x.年度+"年"+x.期间)!==null&&quarterly.index(x.年度+"年"+x.期间)<quarterly.index(today.slice(0,4)+"Q"+Math.ceil(Number(today.slice(5,7))/3)));
   const idx=x=>quarterly.index(x.年度+"年"+x.期间),cur=Math.max(-1,...records.map(idx)),list=records.filter(x=>idx(x)===cur);
   if(cur<due)add("no-report-"+period,today,"材料缺口","缺少 "+period+" 财务报表，请核对报送范围。","财务情况","财务情况");
   if(list.length>1)add("duplicates-"+cur,today,"重复财报","最新季度存在多个版本，暂不计算阈值。","财务情况","财务情况");
   else if(list.length){
    const x=list[0],prev=records.filter(y=>idx(y)===cur-4);
    const sales=num(x.本年累计营业收入),old=prev.length===1&&x.币种&&prev[0].币种===x.币种?num(prev[0].本年累计营业收入):null;
    const assets=num(x.总资产),debt=num(x.总负债),profit=num(x.本年累计净利润);
    const alert=(key,body,level)=>add(x.id+"-"+key,x.填写时间||x.年度+"-Q"+(cur%4+1),"财务预警",x.年度+" 年 Q"+(cur%4+1)+" · "+body,"财务情况","财务情况",level);
    if(old>0&&sales!==null&&sales<=old*.8)alert("sales","累计营收同比下降 "+((old-sales)/old*100).toFixed(1)+"%（"+old+" → "+sales+"，"+x.币种+"万元）","高");
    if(profit!==null&&profit<0)alert("profit","累计净利润为负，登记值 "+profit+" 万元","中");
    if(assets>0&&debt!=null&&debt/assets>=.8)alert("debt","资产负债率 "+(debt/assets*100).toFixed(1)+"%",debt>assets?"高":"中");
    else if(assets===0&&debt>0)alert("zero","总资产为零且存在负债","高");
   }
   for(const [k,dateField,g] of [["协议执行情况","提醒时间","投资协议"],["退出计划","预计退出日期","投资退出"]]){
    for(const x of n[k]||[]){
     const date=x[dateField],delta=(Date.parse(date)-Date.parse(today))/86400000;
     if(!Number.isFinite(delta)||delta>30||["已完成","已执行","已退出","已终止"].includes(x.执行情况||x.状态))continue;
     add(k+x.id,date,k,(x.协议名称||x.拟退出方式||k)+" · "+(delta<0?"逾期 "+(-delta)+" 天":"剩余 "+delta+" 天"),g,k,delta<0?"高":"关注");
    }
   }
   if(typeof governanceCore!=="undefined")for(const x of governanceCore.terms(d,p.id,today))if(x.alert){
    add("director-"+x.n.id,x.end,"委派任期",x.n.姓名+" · "+x.n.职务+" · "+x.status,"公司治理","委派人员",x.delta<0?"高":"关注");
    rows.at(-1).director=true;
   }
   const seen=new Set();
   for(const x of d.settings.watchFeed||[])if(x.project===p.id&&!seen.has(x.id)){
    seen.add(x.id);
    const decision=d.settings.collaboration?.find(t=>t.target===p.id&&t.governance?.feed?.id===x.id);
    add("feed-"+x.id,x.date,x.type,x.title+(x.type==="融资动态"||Object.hasOwn(x,"amount")?" · 金额"+externalDesk.amount(x.amount):"")+" · "+x.source+(x.fetchedAt?" · 采集于 "+externalDesk.date(x.fetchedAt):""),decision?"公司治理":"企业概况",decision?"公司三会":"",decision?decision.closed?"已销号":"已关联决议":"待核实",x.url);
    rows.at(-1).feed=x.id;
   }
  }
  return rows;
 }
 function points(s){
  return table(["季度","本年累计","上季累计","单季营收","单季环比"],s.points.map(x=>[x.quarter,x.cumulative,x.prior,x.amount,x.drop==null?"—":(-x.drop).toFixed(2)+"%"]));
 }
 function evidence(t){
  const current=intakeCore.refreshSales(db,t,day());
  const changed=JSON.stringify(t.sales)!==JSON.stringify(current);
  return '<details open><summary>交办底稿 · '+esc(t.sales.currency)+'万元 · 每季降幅门槛 '+t.sales.minimum+'%</summary>'+points(t.sales)+
   (changed?'<p class="fl-warn">底稿已变化，请核对原始预警与现有财报。'+esc(current.reason||current.text)+'</p>'+(current.reason?"":points(current)):'<p>原预警与当前财报一致。</p>')+'</details>';
 }
 function salesPanel(){
  const rule=db.settings.salesRule,scan=intakeCore.salesScan(db,day()),can=!team||team.user.role==="管理员";
  const hit=scan.filter(s=>s.hit).length,missing=scan.filter(s=>s.reason).length;
  return panel('<div class="bar"><h3>单季营收监测 · '+(scan[0]?.period||"在管项目")+'</h3><div>'+btn("计算示例","watchExample","","link")+(can?btn("交办规则","watchRule")+(rule?.enabled?btn("立即检查","watchRun","","primary"):""):"")+'</div></div>'+
   '<p>最近三个已结束季度，连续两次环比下降'+(rule?.minimum?"且每次降幅 ≥ "+rule.minimum+"%":"")+'。'+(rule?.enabled?(team?"每小时检查":"本机点击立即检查")+"，交办给 "+esc(rule.owner)+"，限 "+rule.days+" 天。":"自动交办未开启。")+'</p>'+
   '<details><summary>在管 '+scan.length+' 家　·　连续下降 '+hit+' 家　·　待核对 '+missing+' 家</summary>'+
    table(["在管项目","判断","核对依据","处置"],scan.map(s=>{
     const task=(db.settings.collaboration||[]).find(x=>x.target===s.p.id&&x.signal===s.signal);
     return [btn(s.p.企业全称||s.p.项目名称,"cloudGo",JSON.stringify(["直投项目管理",s.p.id,"财务情况","财务情况","post"]),"link"),s.reason?"待核对":s.hit?"连续下降":"未触发",esc(s.reason||s.text),task?btn(task.closed?"已销号":"查看处置","inbox-resolve",task.id,"link"):s.hit&&writable()?btn("交办","watchAssign",s.signal,"link"):"—"];
    }))+'</details>');
 }
 function prepareFeed(payload){
  if(!Array.isArray(payload?.items)||payload.items.length<1||payload.items.length>5000)throw Error("请选择含 1 至 5000 条 items 的 JSON 文件");
  const previous=new Map((db.settings.watchFeed||[]).map(x=>[x.id,x]));
  const rows=[];let skipped=0,unmatched=0;
  for(const [i,r] of payload.items.entries()){
   const fail=()=>{throw Error("第 "+(i+1)+" 条的字段、日期、信用代码或来源网址无效")};
   if(!["id","source","title","code","date","type","url"].every(k=>typeof r?.[k]==="string"&&r[k].trim()&&r[k].length<=500))fail();
   const code=r.code.toUpperCase().trim();
   if(!/^[A-Z0-9]{18}$/.test(code)||!externalDesk.kinds.includes(r.type)||!/^20\d\d-\d\d-\d\d$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date||r.date>day())fail();
   let url;try{url=new URL(r.url)}catch{fail()}
   if(url.protocol!=="https:"||url.username||url.password)fail();
   const amount=externalDesk.money(r.amount);
   const matches=db.直投项目管理.filter(p=>String(p.统一社会信用代码||"").trim().toUpperCase()===code);
   if(!matches.length)unmatched++;
   for(const p of matches){
    const id=JSON.stringify([p.id,r.source.trim(),r.id.trim()]);
    const item={project:p.id,id,date:r.date,title:r.title,type:r.type,url:url.href,source:r.source.trim()};
    if(amount!==null||r.type==="融资动态")item.amount=amount;
    if(previous.has(id)){
     if(externalDesk.stable(previous.get(id))!==externalDesk.stable(item))throw Error("第 "+(i+1)+" 条事件编号与已有内容冲突，请核对来源");
     skipped++;continue;
    }
    rows.push(item);previous.set(id,item);
   }
  }
  return {rows,skipped,unmatched};
 }
 function importFeed(){
  modal("导入外部风险线索",'<p>仅在本浏览器处理已授权的 JSON 数据。按统一社会信用代码匹配直投项目，按项目、来源和事件编号去重。支持工商变更、融资动态、司法风险、监管公告和舆情。可选金额 amount 以万元计，未披露请留空。导入后须人工核实。</p>'+btn("下载格式示例","watchTemplate","","link")+'<input id="feed-upload" type="file" accept=".json"><div id="feed-result" aria-live="polite"></div>');
  const file=$("#feed-upload"),out=$("#feed-result");
  file.onchange=async()=>{
   out.innerHTML="";out.payload=null;
   const f=file.files[0];if(!f)return;
   let data;
   try{
    if(f.size>4*1024*1024)throw Error("文件不能超过 4 MB");
    data=JSON.parse(await f.text());
    if(!file.isConnected||f!==file.files[0])return;
    const {rows,skipped,unmatched}=prepareFeed(data);
    out.payload=data;
    if(!rows.length){externalDesk.fileResult(f,data,{rows,skipped,unmatched});if(group==="外部数据")cloud.switchPost()}
    out.innerHTML='<p>新增 '+rows.length+' 条 · 重复 '+skipped+' 条 · 未匹配 '+unmatched+' 条</p>'+(rows.length?table(["项目","来源","事件（前 20 条）"],rows.slice(0,20).map(x=>[esc(byId(db,x.project).项目名称),esc(x.source),esc(x.date+" · "+x.title)]))+btn("确认导入","watchCommit","","primary"):"");
   }catch(err){
    if(!file.isConnected||f!==file.files[0])return;
    const reason=err instanceof SyntaxError?"JSON 格式无效":err.message;
    out.textContent=reason;
    try{externalDesk.fileResult(f,data,null,reason);if(group==="外部数据")cloud.switchPost()}catch{out.textContent+="，记录未保存"}
   }
  };
 }
 function timeline(){
  modal("整改历史查询",'<div class="eq-tools"><label>基准日<input type="date" id="watch-cut" required max="'+day()+'" value="'+day()+'"></label><label>状态<select id="watch-status"><option>全部</option><option>逾期</option><option>待分派</option><option>整改中</option><option>待复核</option><option>已退回</option><option>已销号</option></select></label></div><p class="eq-hint">按直投档案中可追溯的风险和预警交办记录还原。仅显示截至当日的处理意见。</p><div id="watch-trail"></div>');
  const cut=$("#watch-cut"),filter=$("#watch-status"),out=$("#watch-trail");
  function draw(){
   if(!cut.reportValidity()){out.textContent="请选择有效日期";return}
   const cases=intakeCore.riskAt(db,cut.value,new Set(db.直投项目管理.map(p=>p.id)));
   const rows=cases.filter(x=>filter.value==="全部"||(filter.value==="逾期"?x.late:x.status===filter.value));
   out.innerHTML='<p>共 '+cases.length+' 项 · 已销号 '+cases.filter(x=>x.status==="已销号").length+' 项 · 逾期 '+cases.filter(x=>x.late).length+' 项</p>'+
    (rows.length?table(["项目 / 事项","状态","责任人","整改期限","处理记录"],rows.map(x=>[
      esc(x.name)+"<br>"+esc(x.text),esc(x.status)+(x.late?" · 逾期":""),esc(x.owner||"—"),esc(x.due||"—"),
      x.events.length?'<details><summary>'+x.events.length+' 条</summary>'+x.events.map(e=>'<p>'+esc([e.date,e.actor,({riskAssign:"分派",riskSubmit:"提交",riskReturn:"退回",riskApprove:"销号"})[e.action],e.reason,e.evidence].filter(Boolean).join(" · "))+'</p>').join("")+'</details>':"—"
    ])):"<p>所选范围没有匹配的整改记录。</p>");
  }
  cut.onchange=filter.onchange=draw;draw();
 }
 function controls(x){
   const follow=(db.settings.collaboration||[]).find(t=>t.signal===x.id&&t.target===x.owner);
   let action=follow?btn((follow.closed?"已销号":follow.remedy?.status||"整改中")+" · "+follow.assignee,"inbox-resolve",follow.id,"link"):writable()?btn("交办","watchAssign",x.id,"link"):"—";
   if(x.director)action=btn("查看任期","cloudGo",JSON.stringify(["直投项目管理",x.owner,x.section,x.tab,"post"]),"link");
   else if(x.clause)action=btn("查看条款","cl-detail",x.clause,"link");
   else if(x.feed&&writable()&&(!follow||!follow.governance&&!follow.closed&&!follow.remedy))action=governanceDesk.verify(x.owner,x.feed)+"<br>"+action;
   return action;
 }
 function screen(){
  const rows=signals(db,day()),types=["全部",...new Set(rows.map(x=>x.type))];
  const filter=types.includes(sub)?sub:"全部";
  const choices=types.map(t=>btn(t+" "+rows.filter(x=>t==="全部"||x.type===t).length,"cloudGo",JSON.stringify(["投后管理","","风险监测",t,detailMode]),filter===t?"active":"")).join("");
  const records=rows.filter(x=>filter==="全部"||x.type===filter);
  return investmentReview.health(rows)+'<p class="muted">按最近已结束季度核对缺报，财务指标取最新可用季度 · 营收同比下降 ≥ 20%、净利润为负、资产负债率 ≥ 80% · 董事任期提前 60 天，普通事项提前 30 天，投资条款按各自提醒日</p>'+salesPanel()+intakeDesk.register()+panel('<div class="bar iv"><div class="pills">'+choices+'</div></div><p>预警用于筛查，请核对底稿后处理。外部数据按统一社会信用代码匹配，请逐条核实并关联决议。</p>'+btn("整改历史查询","watchTrail")+(!team?btn("导入风险线索","watchImport"):team?.user.role==="管理员"&&team.services.watch?btn("同步授权风险源","watchSync"):"")+table(["项目","信号","依据","时间","级别","跟进"],records.map(x=>{
   const source=btn(x.name,"cloudGo",JSON.stringify(["直投项目管理",x.owner,x.section,x.tab,"post"]),"link");
   const action=controls(x);
   return [source,esc(x.type),esc(x.body)+(x.url&&/^https:\/\//.test(x.url)?' <a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">来源</a>':""),esc(x.date),esc(x.level),action];
  })));
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="watch"]');if(!el||el.disabled)return;
  el.disabled=true;
  try{
   const {a,v}=el.dataset;
   if(a==="watchExample"){
    const p={id:"demo"},财务情况=[100,180,240].map((v,i)=>({年度:2026,期间:"一二三"[i]+"季度",报表类型:"季度报表",本年累计营业收入:v,币种:"人民币"}));
    const s=intakeCore.salesTrend({notes:{demo:{财务情况}}},p,"2026-10-01",db.settings.salesRule?.minimum||0);
    return modal("单季营收核对 · 独立示例",'<p>模拟累计营收持续增加，拆分后单季已连续下滑。每年一季度直接取当季值，此后用本季累计减去上季累计。金额单位为人民币万元。</p>'+points(s)+'<p>按当前规则'+(s.hit?"会触发":"未触发")+'预警。示例不会创建任务。</p>');
   }
   if(a==="watchRule"){
    const people=team?await teamRequest("colleagues"):[actor()],r=db.settings.salesRule;
    return modal("营收连降交办规则",'<p>适用于项目出资、部分退出及自定义在管投后阶段。缺报、多版本、币种不一致或环比基数非正时暂停判断。每个项目每个季度最多一单，停用保留已建任务。</p><div class="in-fields">'+input("负责人",r?.owner||people[0],people)+
     '<label>每次最低降幅（%）<input type="number" required name="minimum" min="0" max="100" value="'+(r?.minimum||0)+'"></label><label>整改天数<input type="number" name="days" required min="1" max="90" value="'+(r?.days||7)+'"></label></div><p>填 0 表示每季只要下降就触发。'+(team?"启用后每小时检查，生成站内整改待办。":"本地演示保存后需点击立即检查。")+'</p><label><input type="checkbox" name="enabled" '+(r?.enabled?"checked":"")+'>启用交办</label>'+btn("保存规则","watchSave","","primary"));
   }
   if(a==="watchSave"){
    if(!el.form.reportValidity())return;
    const raw=Object.fromEntries(new FormData(el.form));
    return await intakeDesk.mutation({action:"salesRule",owner:raw.负责人,minimum:+raw.minimum,days:+raw.days,enabled:!!raw.enabled});
   }
   if(a==="watchTrail")return timeline();
   if(!team&&a==="watchImport")return importFeed();
   if(!team&&a==="watchTemplate"){
    const code=db.直投项目管理[0]?.统一社会信用代码||"DEMO00000000000001";
    const data={items:[{id:"EXAMPLE-01",code,date:day(),type:"工商变更",source:"示例数据",title:"演示线索 · 经营范围变更待核实",url:"https://example.org/"}]};
    return download(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),"风险线索格式示例.json");
   }
   if(!team&&a==="watchCommit"){
    const data=$("#feed-result").payload,result=prepareFeed(data),{rows}=result;
    if(!rows.length)throw Error("没有新记录");
    externalDesk.fileResult($("#feed-upload").files[0],data,result);
    $("#modal").close();
    if(group==="外部数据")cloud.switchPost();
    else {navigate("投后管理","","风险监测","全部");render()}notice("已登记 "+rows.length+" 条待核实线索");return;
   }
   if(a==="watchRun")return await intakeDesk.mutation({action:"salesTick"});
   if(a==="watchSync"){
     try{const res=await teamRequest("watch",{});await refreshTeam();return notice("同步 "+res.count+" 项风险线索")}
     catch(err){if(group==="外部数据")cloud.switchPost();throw err}
    }
   const x=signals(db,day()).find(r=>r.id===v);
   if(!x)throw Error("线索已变化，请刷新");
   if(a==="watchAssign"){
    const people=team?await teamRequest("colleagues"):[actor()];
    modal("风险交办",'<p>'+esc(x.name+" · "+x.body)+'</p>'+input("负责人","",people)+input("截止日期","")+input("跟进说明","")+btn("确认交办","watchSend",v,"primary"));
   }
   if(a==="watchSend"){
    const f=Object.fromEntries(new FormData(el.form));
    if(!f.负责人)throw Error("请选择负责人");
    await intakeDesk.mutation({action:"comment",kind:"直投项目管理",target:x.owner,text:x.body+" · "+f.跟进说明,assignee:f.负责人,due:f.截止日期,signal:x.id});
   }
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {signals,screen,evidence,prepareFeed,controls};
})();
