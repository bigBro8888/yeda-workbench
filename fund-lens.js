"use strict";
const fundLens=(()=>{
 const modes=["投资路径","企业明细","子基金报送","企业经营","产业分布","区域分布","多路持有","关系图","投资地图","持仓对比","收益贡献"];
 const fmt=n=>n==null?"待核对":n.toLocaleString("zh-CN",{maximumFractionDigits:4});
 const pct=n=>n==null?"—":(n*100).toLocaleString("zh-CN",{maximumFractionDigits:6})+"%";
 const name=p=>p.基金简称||p.基金名称||p.企业全称||p.项目名称||p.id;
 const periodMode=m=>m==="持仓对比"||m==="收益贡献";
 const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&s<=day()&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const warnings=issues=>issues.length?'<details class="fl-warn"><summary>'+issues.length+' 项待核对，以下结果仅覆盖可识别路径</summary>'+issues.map(x=>'<p>'+esc(x)+'</p>').join("")+'</details>':"";
 function breakdown(c,demo){
  return table(["路径及来源","上级累计权益","末层在投成本（万元）","穿透成本（万元）","穿透权益"],c.paths.map(x=>[
   esc(x.names.join(" → "))+(x.source?" · "+esc(x.source.code)+" · "+esc(x.source.n.登记依据):"")+(demo?"":btn("查底稿","cloudGo",JSON.stringify([x.module,x.r.id,"基金投资情况",x.k]),"link")),
   pct(x.share)+(x.estimatedCost?"（估算）":""),esc(x.amount??"—"),fmt(x.exposure),pct(x.total)+(x.approx?"（估算）":"")]));
 }
 function reverse(d,p){
  const result=investor.groupTrace(d),c=result.companies.find(x=>investor.entityKey(x.p)===investor.entityKey(p));
  if(!c&&p.项目状态==="全部退出"){
   const last=[...d.自管基金,...d.参股基金].flatMap(f=>d.notes[f.id]?.已投项目信息||[])
    .filter(x=>x.关联档案===p.id&&validDate(x.失效日期)).map(x=>x.失效日期).sort().at(-1);
   if(last){
    const asOf=new Date(Date.parse(last)-86400000).toISOString().slice(0,10);
    const past=investor.groupTrace(d,asOf),holder=past.companies.find(x=>investor.entityKey(x.p)===investor.entityKey(p));
    if(holder)return '<p>项目已全部退出。下表为 '+asOf+' 的历史持有路径，已从当前持仓中扣除。</p>'+breakdown(holder,false)+warnings(past.issues);
   }
  }
  if(!c&&pendingInvestment(p)){
   return '<p class="fl-note">项目处于'+esc(p.项目状态)+'阶段，尚未出资，未计入集团持仓。</p>'+
    table(["拟出资主体","拟投资项目","投资轮次","拟投金额（万元）"],[[esc(p.出资主体),esc(p.企业简称||p.企业全称),esc(p.投资轮次),fmt(+p.拟投资金额)]]);
  }
  const own=investor.ownTrace(d),stake=own.companies.find(x=>investor.entityKey(x.p)===investor.entityKey(p));
  const extra=stake?'<details class="fl-group"><summary>集团自有权益 '+pct(stake.total)+' · 归属成本 '+fmt(stake.exposure)+' 万元 · '+stake.paths.length+' 条路径</summary><p>仅含已登记的集团直接出资，按主体与基金比例逐层折算。</p>'+breakdown(stake,false)+warnings(own.issues)+'</details>':"";
  const delegated=investor.mandates(d).filter(({f})=>c?.paths.some(x=>x.chain.includes(f)));
  const remit=delegated.length?'<p class="fl-note">涉及受托管理 · '+delegated.map(({f,n})=>esc(name(f)+"（"+n.协议编号+"）")).join("、")+"。受托协议不产生集团自有权益。"+(stake?"":"未查到集团自有资金持有本企业的路径。")+"</p>":"";
  return remit+extra+(c?'<p>管理组合 · 经 '+new Set(c.paths.map(x=>x.chain[0])).size+' 支顶层管理基金、'+c.paths.length+' 条路径持有 · 穿透成本 '+fmt(c.exposure)+' 万元 · 权益 '+pct(c.total)+'</p>'+breakdown(c,false):'<p>未找到从顶层管理基金出发的有效持有路径。</p>')+warnings(result.issues);
 }
 function comparison(d,root,demo,end,start,profit=false){
  end=validDate(end)?end:day();
  const last=new Date(end+"T00:00:00Z");
  last.setUTCMonth(Math.floor(last.getUTCMonth()/3)*3,0);
  start=validDate(start)&&start<end?start:last.toISOString().slice(0,10);
  const picker='<div class="fl-head"><label>对比起点 <input data-from type="date" required max="'+end+'" value="'+start+'"></label><b>至 '+end+'</b></div>';
  if(profit)return picker+fundReturns.positionHtml(d,root,start,end,(r,g,s,t)=>demo?esc(t):btn(t,"cloudGo",JSON.stringify([d.自管基金.includes(r)?"自管基金":"参股基金",r.id,g,s]),"link"));
  const {changes,issues}=investor.compare(d,root,start,end);
  const amount=c=>c?fmt(c.exposure):"无持仓";
  const diff=changes.filter(x=>x.status!=="未变");
  return picker+
   '<p class="fl-note">按两日有效的登记关系比较，缺少生效日期的路径不参与。成本变动不代表投资收益或现金流。'+(root?"":"各期按当日顶层管理基金计算，层级变化也会影响结果。")+'</p>'+
   warnings(issues)+'<p>'+changes.length+' 家企业中 '+diff.length+' 家发生变化 · 金额单位为万元</p>'+
   [...diff,...changes.filter(x=>x.status==="未变")].map(x=>'<details class="fl-group"><summary>'+esc(name(x.p))+' · '+x.status+(x.old&&x.now?'　权益 '+pct(x.old.total)+' → '+pct(x.now.total):'')+'　'+amount(x.old)+' → '+amount(x.now)+'　差额 '+(x.delta>0?"+":"")+fmt(x.delta)+'</summary>'+[[start,x.old],[end,x.now]].map(([date,c])=>'<p>'+date+' · '+(c?c.paths.length+' 条路径 · 权益 '+pct(c.total):"无持仓")+'</p>'+(c?breakdown(c,demo):"")).join("")+'</details>').join("");
 }
 function equityView(d,demo,cut,branch=""){
  const {companies,selected,branches,issues}=investor.ownTrace(d,cut,branch);
  const known=companies.filter(c=>c.exposure!=null);
  const select='<label>组织范围 <select data-branch><option value="">全部已登记主体</option>'+branches.map(x=>'<option '+(x===branch?"selected":"")+'>'+esc(x)+'</option>').join("")+'</select></label>';
  const metrics=[["出资主体",new Set(selected.map(s=>s.code)).size],["直接出资基金",new Set(selected.map(s=>s.f)).size],["底层企业",companies.length],["已知归属成本 · 万元",known.length?fmt(known.reduce((n,c)=>n+c.exposure,0)):"—"]];
  const source=table(["组织路径 / 主体编码","出资主体","直接出资基金","集团持有主体","主体持有基金","折算比例","有效期（不含截止日）","登记依据"],selected.map(({f,n,path,code,weight})=>[esc(path)+" · "+esc(code),esc(n.出资主体),demo?esc(name(f)):btn(name(f),"cloudGo",JSON.stringify([d.自管基金.includes(f)?"自管基金":"参股基金",f.id,"投资人管理","集团出资权益"]),"link"),pct(+n["集团持有比例（%）"]/100),pct(+n["基金权益比例（%）"]/100),pct(weight),esc(n.生效日期)+" 至 "+esc(n.失效日期||"长期"),esc(n.登记依据)]));
  return '<div class="fl-head">'+select+'<input data-find type="search" placeholder="搜索企业、主体或基金" aria-label="搜索自有资金路径"></div><div class="fl-kpi">'+metrics.map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join("")+'</div>'+
   '<p class="fl-note">仅按已登记的直接出资计算。集团持有主体比例 × 主体持有基金比例 × 后续路径比例，逐层折算。归属成本取末层项目剩余在投成本按上级权益分摊，不等同于实际付款。成本完整的企业 '+known.length+' / '+companies.length+' 家。'+(companies.some(c=>c.paths.some(x=>x.approx))?"部分路径含实缴比例估算。":"")+'</p>'+
   warnings(issues)+'<details class="fl-group" '+(selected.length?"":"open")+'><summary>直接出资底稿 · '+selected.length+' 条</summary><p>在自管基金或参股基金的「投资人管理 → 集团出资权益」登记。组织路径用 / 分层，集团持有比例填写各级持股连乘后的比例。请勿把基金间投资重复登记为集团直接出资。</p>'+source+'</details>'+
   companies.sort((a,b)=>(b.exposure??-1)-(a.exposure??-1)).map(c=>'<details class="fl-group" data-match="'+esc([...c.projects].flatMap(p=>[p.企业全称,p.项目名称,p.统一社会信用代码]).concat(c.paths.flatMap(x=>[...x.names,x.source.code])).join(" ").toLowerCase())+'"><summary>'+esc(name(c.p))+' · '+c.paths.length+' 条路径 · 集团权益 '+pct(c.total)+' · 归属成本 '+fmt(c.exposure)+' 万元</summary>'+breakdown(c,demo)+'</details>').join("")+'<p data-empty '+(companies.length?"hidden":"")+'>此范围暂无可识别的企业持有路径。</p>';
 }
 function mandateView(d,demo,cut,roots){
  const mandates=investor.mandates(d,cut),funds=[...new Set(mandates.map(x=>x.f))];
  const own=investor.ownTrace(d,cut),direct=new Set(own.selected.map(s=>s.f)),indirect=new Set();
  if(funds.length)for(const f of direct){
   for(const x of investor.trace(d,f,cut).rows)if(x.k==="已投子基金信息"&&x.t&&!x.warning&&x.total>0)indirect.add(x.t);
  }
  const link=(f,t,...parts)=>demo?esc(t):btn(t,"cloudGo",JSON.stringify([d.自管基金.includes(f)?"自管基金":"参股基金",f.id,...parts]),"link");
  const cards=funds.map(f=>{
   const rows=mandates.filter(x=>x.f===f).map(x=>x.n);
   const graph=investor.trace(d,f,cut),companies=graph.companies.map(c=>name(c.p));
   const sources=[direct.has(f)&&"直接出资",indirect.has(f)&&"间接持有"].filter(Boolean);
   const badge=sources.length?sources.join("、"):"未查到集团出资路径";
   const keys=[name(f),f.基金名称,...companies,...rows.flatMap(n=>[n.协议编号,n.委托方,n.受托主体,n.受托范围])];
   return '<section class="fl-mandate" data-match="'+esc(keys.join(" ").toLowerCase())+'"><div class="fl-head"><strong>'+link(f,name(f))+'</strong><span>'+badge+'</span><small>'+(roots.includes(f)?"顶层纳入":"不单独起算")+'</small>'+
    link(f,"协议台账","日常管理","受托管理")+'</div>'+
    table(["协议编号","委托方","受托主体","受托范围","有效期（不含截止日）"],rows.map(n=>[esc(n.协议编号),esc(n.委托方),esc(n.受托主体),esc(n.受托范围),esc(n.生效日期)+" 至 "+esc(n.失效日期||"长期")]))+
    '<p>底层企业 '+companies.length+' 家　'+esc(companies.join("、"))+'　'+(demo?"":btn("查看投资路径","cloudGo",JSON.stringify(["数据穿透",f.id,"投资路径",cut]),"link"))+'</p>'+warnings(graph.issues)+'</section>';
  });
  return '<div class="fl-head"><b>有效协议 '+mandates.length+' 份 · 受托基金 '+funds.length+' 支</b><input type="search" data-find placeholder="基金、委托方、协议或企业" aria-label="搜索受托基金"></div>'+
   '<p class="fl-note">受托协议只决定管理范围。集团自有权益按实际登记的出资链计算。在基金详情的「日常管理 → 受托管理」维护协议。</p>'+
   warnings(own.issues)+cards.join("")+'<p data-empty '+(cards.length?"hidden":"")+'>'+(cards.length?"没有匹配的受托基金。":"所选日期没有生效的受托协议。")+'</p>';
 }
 function groupView(d,demo,cut,start,mode){
  if(mode==="集团自有权益"){
   return '<div class="fl fl-all"><div class="fl-head"><b>集团自有权益 · '+(validDate(cut)?cut:"当前")+'</b><label>基准日 <input data-end type="date" max="'+day()+'" value="'+(validDate(cut)?cut:"")+'"></label><button data-all="当前">回到当前</button></div><div class="fl-nav"><button data-all="企业反查">管理组合</button><button data-all="受托管理">受托管理</button><button aria-pressed="true" data-all="集团自有权益">集团自有权益</button></div><div data-equity>'+equityView(d,demo,validDate(cut)?cut:"",start||"")+'</div></div>';
  }
  cut=validDate(cut)?cut:"";
  const {roots,companies,issues}=investor.groupTrace(d,cut);
  const known=companies.filter(c=>c.exposure!=null),multi=companies.filter(c=>c.paths.length>1);
  const options=["企业反查","受托管理","集团自有权益","多路持有","持仓对比","收益贡献"];
  if(!options.includes(mode))mode=options[0];
  const head='<div class="fl fl-all"><div class="fl-head"><b>集团穿透 · '+(validDate(cut)?cut:"当前")+'</b><label>基准日 <input data-end type="date" max="'+day()+'" value="'+cut+'"></label><button data-all="当前">回到当前</button></div>'+
   '<div class="fl-kpi">'+[["顶层管理基金",roots.length],["底层企业",companies.length],["多路持有",multi.length],["已知成本 · 万元",known.length?fmt(known.reduce((s,c)=>s+c.exposure,0)):"—"]].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join("")+'</div>'+
   '<p class="fl-note">从自管基金和有效受托基金出发，已在下级的基金不重复起算。按统一社会信用代码归并，缺失时按项目编号区分。'+known.length+' / '+companies.length+' 家成本完整。'+(companies.some(c=>c.paths.some(x=>x.estimatedCost))?"含实缴比例估算。":"")+'此处为管理组合口径，不代表集团自有资金权益。</p>'+
   '<details><summary>查看纳入的顶层基金</summary>'+roots.map(f=>demo?esc(name(f)):btn(name(f),"cloudGo",JSON.stringify(["数据穿透",f.id,"投资路径",cut]),"link")).join("　")+'</details>'+
   '<div class="fl-nav">'+options.map(m=>'<button data-all="'+m+'" aria-pressed="'+(m===mode)+'">'+m+'</button>').join("")+'</div>';
  if(mode==="受托管理")return head+mandateView(d,demo,cut,roots)+"</div>";
  if(periodMode(mode))return head+comparison(d,null,demo,cut,start,mode==="收益贡献")+'</div>';
  const list=mode==="多路持有"?multi:companies;
  return head+warnings(issues)+'<div class="fl-head"><input type="search" data-find placeholder="企业、信用代码或基金名称" aria-label="搜索持有路径"></div>'+
   list.sort((a,b)=>(b.exposure??-1)-(a.exposure??-1)).map(c=>'<details class="fl-group" data-match="'+esc([...c.projects].flatMap(p=>[p.企业全称,p.项目名称,p.统一社会信用代码]).concat(c.paths.flatMap(x=>x.names)).join(" ").toLowerCase())+'"><summary>'+esc(name(c.p))+' · '+new Set(c.paths.map(x=>x.chain[0])).size+' 支顶层基金 · '+c.paths.length+' 条路径 · 权益 '+pct(c.total)+' · 成本 '+fmt(c.exposure)+' 万元</summary>'+breakdown(c,demo)+'</details>').join("")+'<p data-empty '+(list.length?"hidden":"")+'>没有匹配的企业。</p></div>';
 }
 function groupUpdate(box,mode){
  const end=box.querySelector("[data-end]"),from=box.querySelector("[data-from]");
  const branch=box.querySelector("[data-branch]")?.value||"";
  if(mode==="当前")return navigate(page,rid,group,"",branch);
  if(mode==="集团自有权益"&&end.reportValidity())return navigate(page,rid,mode,end.value,branch);
  if(!end.reportValidity())return;
  if(from&&periodMode(mode)&&(!from.reportValidity()||from.value>=(end.value||day()))){
   if(document.activeElement===end)return navigate(page,rid,mode,end.value);
   return notice("对比起点须早于基准日");
  }
  const last=typeof showingDemo!=="undefined"&&showingDemo&&rid==="all"&&periodMode(mode)&&!from?demoData.comparisonDate:"";
  navigate(page,rid,mode,end.value||last,from?.value||"");
 }
 document.addEventListener("change",e=>{
  if(e.target.matches(".fl-all [data-branch]"))navigate(page,rid,group,sub,e.target.value);
 });
 document.addEventListener("input",e=>{
  if(!e.target.matches(".fl-all [data-find]"))return;
  const box=e.target.closest(".fl-all"),q=e.target.value.trim().toLowerCase();
  for(const el of box.querySelectorAll("[data-match]"))el.hidden=!el.dataset.match.includes(q);
  box.querySelector("[data-empty]").hidden=!!box.querySelector("[data-match]:not([hidden])");
 });
 document.addEventListener("click",e=>{
  const b=e.target.closest(".fl-all [data-all]");
  if(b)groupUpdate(b.closest(".fl-all"),b.dataset.all);
 });
 function groups(companies,mode){
  const map=new Map();
  for(const c of companies){
   const labels=new Set([...c.projects].map(p=>mode==="产业分布"?p.清科行业||p.所属行业:p.运营主体所在地||p.被投企业注册地));
   const key=labels.size===1?[...labels][0]||"未填报":"多档案口径不一";
   if(!map.has(key))map.set(key,[]);
   map.get(key).push(c);
  }
  return [...map].map(([key,list])=>({key,list,value:list.some(c=>c.exposure==null)?null:list.reduce((s,c)=>s+c.exposure,0)})).sort((a,b)=>(b.value??-1)-(a.value??-1));
 }
 function operating(d,companies,cut,branch="",period="",filter=""){
  const end=cut||day(),branches=new Map(),periods=new Set();
  const key=x=>x.chain.length===2?"direct":"via:"+x.chain[1].id;
  const amount=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)?null:+v;
  function term(r){
   if(!/^20\d\d$/.test(r.年度))return "";
   if(r.报表类型==="年度报表")return r.年度+"-12-31"<=end?r.年度+"年度":"";
   const q=r.报表类型==="季度报表"?quarterly.index(r.年度+"年"+r.期间):null;
   return q!=null&&r.年度+["-03-31","-06-30","-09-30","-12-31"][q%4]<=end?r.年度+"Q"+(q%4+1):"";
  }
  const notes=(p,k)=>d.notes[p.id]?.[k]||[];
  for(const c of companies){
   for(const x of c.paths)branches.set(key(x),key(x)==="direct"?"本基金直投":"经 "+name(x.chain[1]));
   for(const p of c.projects)for(const r of notes(p,"财务情况"))if(term(r))periods.add(term(r));
  }
  const periodsList=[...periods].sort().reverse();
  if(!periods.has(period))period=periodsList[0]||"";
  const previous=period?String(+period.slice(0,4)-1)+period.slice(4):"";
  const list=[];
  for(const c of companies){
   const paths=c.paths.filter(x=>!branch||key(x)===branch);
   if(!paths.length)continue;
   const projects=[...new Set(paths.map(x=>x.t))];
   const sheets=projects.flatMap(p=>notes(p,"财务情况"));
   function read(t){
    const rows=t?sheets.filter(r=>term(r)===t):[];
    if(rows.length!==1)return {gap:rows.length?"多份待核":"未见报表"};
    const r=rows[0];
    if(r.币种!=="人民币")return {gap:"币种待核"};
    const sales=amount(r.本年累计营业收入),profit=amount(r.本年累计净利润);
    return {sales,profit,gap:sales==null||profit==null?"字段不全":""};
   }
   const risks=projects.flatMap(p=>notes(p,"重大风险事项").filter(r=>!r.发生日期||r.发生日期<=end));
   const current=read(period),prior=read(previous);
   const cost=paths.some(x=>x.exposure==null)?null:paths.reduce((s,x)=>s+x.exposure,0);
   list.push({projects,paths,cost,current,prior,risks,read});
  }
  const visible=list.filter(x=>filter==="缺报或待核"?x.current.gap:filter==="亏损"?x.current.profit<0:filter==="有风险记录"?x.risks.length:true);
  return {branches,periodsList,period,list,visible};
 }
 function business(d,companies,cut,demo,branch="",period="",filter=""){
  const {branches,periodsList,period:selected,list,visible}=operating(d,companies,cut,branch,period,filter);
  const select=(label,attr,options,value)=>'<label>'+label+' <select data-business="'+attr+'">'+options.map(([k,v])=>'<option value="'+esc(k)+'"'+(k===value?" selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label>';
  const controls=select("投资来源","branch",[["","全部路径"],...branches],branch)+select("经营期间","period",periodsList.length?periodsList.map(k=>[k,k]):[["","无可见报表"]],selected)+select("筛选","filter",["","缺报或待核","亏损","有风险记录"].map(k=>[k,k||"全部企业"]),filter);
  const money=n=>n==null?"—":fmt(n);
  const delta=(a,b)=>a==null||b==null||b<=0?"不可比":pct((a-b)/b);
  const jump=(p,k)=>demo?"":btn(k,"cloudGo",JSON.stringify(["直投项目管理",p.id,k==="财务情况"?k:"投后管理",k,"post"]),"link");
  const cards=visible.map(x=>{
   const {projects,paths,cost,current:a,prior:b,risks}=x;
   const history=periodsList.filter(k=>k<=selected&&k.slice(4,5)===selected.slice(4,5)).slice(0,8);
   const row=(k,r)=>[k,money(r.sales),money(r.profit),r.sales>0&&r.profit!=null?pct(r.profit/r.sales):"—",r.gap||"完整"];
   return '<details class="fl-business-card"><summary><b>'+esc(name(projects[0]))+'</b><span>'+paths.length+' 条路径 · 成本 '+money(cost)+(paths.some(p=>p.estimatedCost)?"（估算）":"")+'</span><span>营收 '+money(a.sales)+'<small>同比 '+delta(a.sales,b.sales)+'</small></span><span>净利润 '+money(a.profit)+'<small>同比 '+delta(a.profit,b.profit)+'</small></span><em>'+[a.gap,a.profit<0?"亏损":"",risks.length?risks.length+" 条风险记录":""].filter(Boolean).join(" · ")+'</em></summary>'+
    '<h4>持有路径</h4>'+breakdown({paths},demo)+'<h4>经营历史 · 最近八个可选同类期间</h4>'+table(["期间","累计营收","累计净利润","净利率","报表核对"],history.map(k=>row(k,x.read(k))))+
    (risks.length?'<h4>重大风险 · 当前处理状态</h4>'+table(["发生日期","级别","内容","状态"],risks.map(r=>[r.发生日期,r.风险级别,r.风险内容,intakeCore.riskState(r)].map(v=>esc(v||"—")))):"")+
    (demo?btn("多期经营示例","pp-demo","","link"):projects.map(p=>'<p>'+esc(name(p))+'　'+btn("企业经营画像","cloudGo",JSON.stringify(["直投项目管理",p.id,"企业概况","","post"]),"link")+jump(p,"财务情况")+jump(p,"重大风险事项")+'</p>').join(""))+'</details>';
  }).join("");
  return '<div class="fl-business">'+controls+'</div><p class="fl-note">所选来源共 '+list.length+' 家企业，'+list.filter(x=>!x.current.gap).length+' 家财报字段完整，筛选后 '+visible.length+' 家。金额为万元，财报按企业全额展示，成本仅合计所选路径。持仓和风险发生日截至基准日，风险含日期未填的可见记录，处理状态取当前值。经营期间只切换财报，季度取年内累计。</p>'+(cards||'<p>没有符合筛选条件的企业。</p>');
 }
 document.addEventListener("change",e=>{
  const el=e.target.closest("[data-business]");
  if(!el)return;
  const box=el.closest(".fl"),demo=box.dataset.demo==="1",d=demo?investor.example():db;
  const root=[...d.自管基金,...d.参股基金].find(f=>f.id===box.dataset.fund);
  const cut=box.querySelector("input[type=date]").value;
  const args=["branch","period","filter"].map(k=>box.querySelector('[data-business="'+k+'"]').value);
  box.querySelector(".fl-body").innerHTML=business(d,investor.trace(d,root,cut).companies,cut,demo,...args);
  box.querySelector('[data-business="'+el.dataset.business+'"]').focus({preventScroll:true});
 });
 function position(d,x,cut){
  if(x.warning||!x.t||x.k!=="已投项目信息")return null;
  const end=cut||day(),start=x.n.生效日期;
  if(!start)return {gap:"持有关系未填生效日"};
  const marks=(d.notes[x.r.id]?.项目持仓估值||[]).filter(v=>v.关联档案===x.t.id&&validDate(v.估值基准日)&&v.估值基准日>=start&&v.估值基准日<=end);
  if(!marks.length)return {gap:"本段持有期内暂无估值"};
  const date=marks.reduce((s,v)=>s>v.估值基准日?s:v.估值基准日,""),latest=marks.filter(v=>v.估值基准日===date);
  if(latest.length!==1)return {gap:date+" 同日多份估值待核"};
  const amount=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)||+v<0?null:+v;
  const fair=amount(latest[0]["未退出部分公允价值（万元）"]),paid=amount(latest[0]["累计回收金额（万元）"]);
  return {date,fair,paid,basis:latest[0].估值依据};
 }
 function panorama(d,root,rows,jump,cut,sample){
  const top=[],stack=[];
  for(const x of rows){
   const node={x,children:[]};
   (x.depth===1?top:stack[x.depth-2].children).push(node);
   stack[x.depth-1]=node;stack.length=x.depth;
  }
  const money=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)||+v<0?"—":fmt(+v)+" 万元";
  const item=(k,v)=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>';
  function draw({x,children}){
   const fund=x.k==="已投子基金信息",label=x.names.at(-1),mark=position(d,x,cut);
   const type=fund?(x.t?(d.自管基金.includes(x.t)?"自管":"参股"):"基金"):(x.depth===1?"直投":"间接");
   const status=x.warning||(!x.t?"未关联":fund?x.t.基金状态:x.t.项目状态);
   const record=x.t&&!x.warning?jump(x.t):esc(label);
   const note=x.warning||[x.part===null?"直接权益待核":"",x.approx?"含实缴估算":""].filter(Boolean).join(" · ");
   const facts=item("直接权益",pct(x.part))+item("穿透权益",pct(x.total))+
    (fund?item("上级认缴",money(x.n["我方认缴规模（万元）"]))+item("上级实缴",money(x.n["我方实缴规模（万元）"]))+
      item("该基金认缴",money(x.n["基金认缴规模（万元）"]))+item("该基金实缴",money(x.n["基金实缴规模（万元）"])):
      item("直接投资成本",money(x.amount))+item("本路径成本",money(x.exposure))+
      (mark?.date?item("未退出公允价值",money(mark.fair))+item("累计回收",money(mark.paid)):""));
   const events=(x.n.权益变更||[]).filter(e=>!cut||e.date<=cut);
   const trail=events.length?'<details><summary>权益变更记录 · '+events.length+'</summary>'+
    events.slice().reverse().map(e=>'<p>'+esc(e.date+"　"+e.type+(e.round?" · "+e.round+" · "+e.amount+" 万元":"")+"　"+e.before+"% → "+e.after+"%")+'<br>'+esc(e.basis)+'</p>').join("")+'</details>':"";
   const detail='<details class="fp-info"><summary>持仓详情</summary><div><p>'+esc(x.names.join(" → "))+'</p><div class="fp-facts">'+facts+'</div><p>比例依据　'+esc(x.basis)+'</p>'+trail+'<p>有效期　'+esc(x.n.生效日期||"未填")+' 至 '+esc(x.n.失效日期||"长期")+(x.n.失效日期?"（不含）":"")+'</p>'+
    (mark?'<p>'+esc(mark.gap||("直接持有人估值日 "+mark.date+" · "+(mark.basis||"未填估值依据")))+'</p>':"")+
    (status?'<p>'+esc(x.warning?"关系异常":"当前档案状态")+'　'+esc(status)+'</p>':"")+'</div></details>';
   return '<div class="fp-node" data-fp-name="'+esc([label,x.t?.企业全称,x.t?.项目名称,x.t?.基金名称,x.t?.基金简称].filter(Boolean).join(" "))+'"><div class="fp-line">'+
    (children.length?'<button type="button" aria-expanded="true" aria-label="展开或收起'+esc(label)+'" data-fp="branch">−</button>':'<span class="fp-dot">•</span>')+
    '<span class="fp-kind '+(fund?"":"fp-project")+'">'+type+'</span><div class="fp-name">'+record+(children.length?'<small>下一级 '+children.length+' 条</small>':"")+'</div>'+
    '<div class="fp-value"><small>穿透权益 '+pct(x.total)+'</small><b>'+(x.estimatedCost?"约 ":"")+money(x.exposure)+'</b></div>'+detail+'</div>'+
    (note?'<div class="fp-note">'+esc(note)+'</div>':"")+
    (children.length?'<div class="fp-children">'+children.map(draw).join("")+'</div>':"")+'</div>';
  }
  return '<div class="fp"><div class="fp-bar"><strong>'+esc(name(root))+'</strong><input type="search" aria-label="搜索投资路径" placeholder="搜索基金或项目"><button type="button" data-fp="all">全部展开</button><button type="button" data-fp="first">仅看一级</button></div><div class="fp-hint">金额为本路径折算成本。'+(sample?"独立示例不关联实际档案。":"点击名称打开档案。")+'持仓详情列示直接持有人的登记值。</div><div class="fp-empty" hidden>未找到匹配的基金或项目</div>'+top.map(draw).join("")+'</div>';
 }
 function fold(button,open){
  button.setAttribute("aria-expanded",String(open));button.textContent=open?"−":"+";
  button.closest(".fp-node").querySelector(":scope > .fp-children").hidden=!open;
 }
 document.addEventListener("click",e=>{
  const b=e.target.closest("[data-fp]");if(!b)return;
  if(b.dataset.fp==="branch")return fold(b,b.getAttribute("aria-expanded")!=="true");
  const area=b.closest(".fp");
  area.querySelectorAll('[data-fp="branch"]').forEach(x=>fold(x,b.dataset.fp==="all"));
 });
 document.addEventListener("input",e=>{
  if(!e.target.matches(".fp input[type=search]"))return;
  const area=e.target.closest(".fp"),q=e.target.value.trim().toLowerCase();
  const nodes=[...area.querySelectorAll(".fp-node")];
  for(const node of nodes.reverse()){
   node.hidden=!!q&&!node.dataset.fpName.toLowerCase().includes(q)&&!node.querySelector(".fp-node:not([hidden])");
   const b=node.querySelector(':scope > .fp-line > [data-fp="branch"]');
   if(!b)continue;
   if(q){b.dataset.original??=b.getAttribute("aria-expanded");fold(b,true)}
   else if(b.dataset.original){fold(b,b.dataset.original==="true");delete b.dataset.original}
  }
  area.querySelector(".fp-empty").hidden=nodes.some(n=>!n.hidden);
 });
 function childData(d,rows,cut,selected="",report=false){
  const {quarterNo,quarterCode,fields}=intakeCore,asOf=cut||day();
  const latest=Number(asOf.slice(0,4))*4+Math.floor((Number(asOf.slice(5,7))-1)/3)-1;
  const funds=new Map();
  for(const x of rows){
   if(x.k!=="已投子基金信息"||x.warning||!x.t)continue;
   if(!funds.has(x.t.id))funds.set(x.t.id,{fund:x.t,paths:[],byQuarter:new Map()});
   funds.get(x.t.id).paths.push(x.names.join(" → "));
  }

  const periods=new Set(Array.from({length:8},(_,i)=>quarterCode(latest-i)));
  const metrics=fields("子基金");
  for(const t of d.settings?.intake||[]){
   const f=funds.get(t.target),q=quarterNo(t.period);
   if(!f||t.kind!=="子基金"||!Number.isFinite(q)||q>(report?quarterNo(selected):latest)||t.status==="已取消")continue;
   const entries=(d.notes[t.target]?.基金估值||[]).filter(e=>e.任务编号===t.id&&e.定期估值季度===t.period);
   if(cut&&(t.status!=="已完成"||!entries.some(e=>validDate(e.填写时间)&&e.填写时间<=cut)))continue;
   periods.add(t.period);
   const entry=entries.length===1?entries[0]:null;
   const verified=t.status==="已完成"&&entry&&metrics.every(k=>(entry[k]??"")===(t.values?.[k]??""))&&
    typeof entry[metrics[0]]==="string"&&entry[metrics[0]].trim()!==""&&Number.isFinite(+entry[metrics[0]]);
   const filing=t.submissions?.at(-1);
   const positions=verified&&filing?.approved&&Array.isArray(filing.positions)?filing.positions:[];
   const flows=verified&&filing?.approved&&Array.isArray(filing.flows)?filing.flows:[];
   const item={t,positions,disclosed:!!(verified&&filing?.approved&&Array.isArray(filing.positions)),flows,entry:verified?entry:null,status:verified?"已入账":t.status==="已完成"?"底稿待核对":t.status};
   f.byQuarter.set(t.period,f.byQuarter.has(t.period)?{status:"重复任务待核对"}:item);
  }
  const period=report||periods.has(selected)?selected:quarterCode(latest),prev=quarterCode(quarterNo(period)-1);
  const list=[...funds.values()].map(f=>({...f,current:f.byQuarter.get(period),previous:f.byQuarter.get(prev)?.entry}));
  const booked=list.filter(f=>f.current?.entry).length;
  return {periods,period,prev,list,booked,metrics};
 }
 function overlap(d,root,period,cut=""){
  const q=intakeCore.quarterNo(period),end=new Date(Date.UTC(Math.floor(q/4),(q%4+1)*3,0)).toISOString().slice(0,10);
  const {rows}=investor.trace(d,root,end);
  const {list}=childData(d,rows,cut,period,true);
  const reported=new Set(),seen=new Set(),entries=[],codes=new Map(),names=new Map();
  function add(fund,x,source){
   const raw=String(x.code||"").trim().toUpperCase(),code=/^[0-9A-Z]{18}$/.test(raw)?raw:"";
   const title=String(x.name||"").trim();
   const normalized=title.normalize("NFKC").replace(/\s+/g,"").replace(/(股份有限公司|有限责任公司|有限公司)$/,"").toUpperCase();
   const cost=x.cost!=null&&String(x.cost).trim()&&Number.isFinite(+x.cost)&&+x.cost>=0?+x.cost:null;
   const item={fund,title,code,cost,source};
   entries.push(item);
   for(const [bucket,key] of [[codes,code],[names,normalized]]){
    if(!key)continue;
    if(!bucket.has(key))bucket.set(key,[]);
    bucket.get(key).push(item);
   }
  }
  for(const {fund,current} of list){
   if(!current?.disclosed)continue;
   reported.add(fund.id);
   for(const x of current.positions)add(fund,x,"审核报送");
  }
  for(const r of rows){
   if(r.k!=="已投项目信息"||!r.t||reported.has(r.r.id)||seen.has(r.n))continue;
   seen.add(r.n);
   add(r.r,{name:r.t.企业全称||r.t.项目名称,code:r.t.统一社会信用代码,cost:"cumulative" in r?r.cumulative:intakeCore.investedAt(r.n,end)},"本地台账");
  }
  const matches=[],possible=[];
  const count=items=>new Set(items.map(i=>i.fund.id)).size;
  for(const [code,items] of codes){
   const funds=count(items);
   if(funds<2)continue;
   const duplicate=funds!==items.length;
   const total=duplicate||items.some(i=>i.cost===null)?null:items.reduce((s,i)=>s+i.cost,0);
   matches.push({code,items,funds,duplicate,total});
  }
  for(const items of names.values()){
   if(count(items)<2||items.every(x=>x.code&&x.code===items[0].code))continue;
   possible.push(items);
  }
  matches.sort((a,b)=>b.funds-a.funds||(b.total??-1)-(a.total??-1));
  return {end,matches,possible,covered:new Set([...reported,...entries.map(x=>x.fund.id)]).size,missing:entries.filter(i=>!i.code).length,reported:reported.size};
 }
 function overlapView(d,root,period,cut=""){
  const {end,matches,possible,covered,missing,reported}=overlap(d,root,period,cut);
  const label=x=>esc(x.fund.基金名称||x.fund.基金简称||x.fund.id);
  const lines=matches.flatMap(({items,code,total,duplicate,funds})=>items.map((x,i)=>[
   esc(x.title),esc(code),label(x),x.source,fmt(x.cost),i?"—":duplicate?"同基金重复待核对":total===null?"成本待核对":fmt(total)+"（"+funds+" 支）"
  ]));
  const clues=possible.flatMap((items,i)=>items.map(x=>[i+1,esc(x.title),esc(x.code||"缺失或格式异常"),label(x),x.source]));
  return '<p class="qr-call" data-overlap-summary>跨基金重复投资核对 · '+end+' 季末，覆盖 '+covered+' 支有持仓记录或确认空仓的基金，其中 '+reported+' 支采用审核报送。跨基金同码企业 '+matches.length+' 家，近似名称待核对 '+possible.length+' 组，缺有效格式代码 '+missing+' 条。</p>'+
   (lines.length?table(["企业","统一社会信用代码","投资基金","来源","累计已投（万元）","同码合计（万元）"],lines):"")+
   (clues.length?table(["待核组","近似名称","信用代码","投资基金","来源"],clues):"")+
   '<p class="fl-note" data-overlap-end>按季末有效关系核对，本基金与各级子基金按实际投资主体计数。子基金优先采用已审核随报持仓，未附时使用本地季末台账。合计为各基金全额投入，不计为母基金穿透成本。信用代码仅核对格式，名称相近不合并。</p>';
 }
 function childReports(d,root,rows,jump,cut,selected=""){
  const {periods,period,prev,list,booked,metrics}=childData(d,rows,cut,selected),asOf=cut||day();
  if(!list.length){
   const direct=rows.filter(x=>x.depth===1&&x.k==="已投项目信息"&&x.t&&!x.warning);
   if(!direct.length)return '<p class="fl-note">该持仓范围没有已关联的下级基金。</p>';
   return '<p class="fl-note">本层仅有直投持仓，无下级基金报送任务。以下为直投企业截至基准日的财报登记情况。</p>'+
    table(["直投项目","最近报告期","填报日期","填报人"],direct.map(x=>{
     const report=(d.notes[x.t.id]?.财务情况||[]).filter(n=>n.填写时间&&n.填写时间<=asOf).sort((a,b)=>b.填写时间.localeCompare(a.填写时间))[0];
     return [jump(x.t),esc(report?.报表期间||"待收集"),esc(report?.填写时间||"—"),esc(report?.填写人||"—")];
    }));
  }
  const cells=list.map(({fund,paths,current,previous})=>{
   const {t,entry,status}=current||{},nav=entry?+entry[metrics[0]]:null;
   const change=entry&&previous?nav-Number(previous[metrics[0]]):null;
   const late=t&&["已退回","待填报"].includes(status)&&t.due<asOf;
   const more='<details><summary>'+paths.length+' 条路径</summary>'+paths.map(p=>'<p>'+esc(p)+'</p>').join("")+'</details>';
   const source=entry?'<details><summary>'+esc(entry.填写时间||"入账明细")+'</summary>'+metrics.map(k=>'<p>'+esc(k)+'　'+(entry[k]==null?"—":fmt(+entry[k]))+'</p>').join("")+'<p>审核人　'+esc(t.reviewer||"—")+'</p></details>':"";
   const holdings=current?.positions?.length?'<details><summary>季末直投持仓 · '+current.positions.length+' 家</summary>'+
    table(["企业","信用代码","累计已投（万元）","权益比例（%）"],current.positions.map(x=>[esc(x.name),esc(x.code||"—"),fmt(+x.cost),fmt(+x.share)]))+'</details>':entry?(current.disclosed?" · 已确认空仓":" · 持仓未披露"):"";
   const flows=current?.flows||[];
   const cash=flows.length?'<details><summary>项目流水 · '+flows.length+' 笔</summary><p>净流入 '+intakeCore.flowTotals(flows)[3]+' 万元</p>'+
    table(["企业","日期","类型","金额（万元）"],flows.map(x=>[esc(x.name),esc(x.date),esc(x.type),esc(x.amount)]))+'</details>':"";
   return [jump(fund)+more,esc(status||(cut?"无可见入账":"无可见任务"))+(late?" · 逾期":""),esc(t?.manager||"—"),esc(t?.due||"—"),
    nav===null?"—":fmt(nav),change===null?"—":(change>0?"+":"")+fmt(change),source+holdings+cash+(t&&!cut?btn("任务详情","inbox-view",t.id,"link"):"")];
  });
  return '<div class="fl-head"><b>已入账 '+booked+' / '+list.length+' 支</b><label>报送季度 <select data-child-period>'+[...periods].sort().reverse().map(p=>'<option '+(p===period?"selected":"")+'>'+p+'</option>').join("")+'</select></label></div>'+
   '<p class="fl-note">按'+(cut?esc(cut)+"持仓及当日已入账记录":"当前持仓及可见报送任务")+'统计，同一基金只列一次。净资产为子基金全额，较上季为与 '+prev+' 的差额，缺少可比底稿时留空。</p>'+
   table(["下级基金","报送进度","负责人","截止日","期末净资产（万元）","较上季（万元）","来源"],cells)+overlapView(d,root,period,cut);
 }
 function graphHistory(d,root,cut){
  // Walk the full reachable set so a disposed holding still has a frame.
  const end=cut||day(),dates=new Set([end]),seen=new Set();
  function walk(r){
   if(!r||seen.has(r))return;
   seen.add(r);
   for(const k of ["已投子基金信息","已投项目信息"]){
    for(const x of d.notes[r.id]?.[k]||[]){
     for(const t of [x.生效日期,x.失效日期,...(x.权益变更||[]).map(e=>e.date)]){
      if(t&&validDate(t)&&t<=end)dates.add(t);
     }
     if(k==="已投子基金信息")walk(investor.resolve(d,k,x));
    }
   }
  }
  walk(root);
  const frames=[...dates].sort();
  if(!cut)frames.push("");
  return frames;
 }
 function graphFrame(root,jump,snapshot){
  const {rows,companies}=snapshot;
  const ranked=companies.slice().sort((a,b)=>(b.exposure??-1)-(a.exposure??-1));
  const total=ranked.reduce((n,c)=>n+(c.exposure||0),0);
  const choices=ranked.map((c,i)=>'<option value="'+i+'">'+esc(name(c.p))+' · '+fmt(c.exposure)+' 万元</option>').join("");
  const parts=new Map(rows.map(r=>[r.n,r.part]));
  const info=ranked.map((c,i)=>{
   const direct=c.paths.filter(p=>p.depth===1).length;
   const paths=c.paths.map(p=>'<li>'+esc(p.names.join(" → "))+'　'+(p.depth>1?p.chain.slice(1).map((_,j)=>pct(parts.get(p.links[j]))).join(" × ")+' = ':"")+pct(p.total)+'　·　'+fmt(p.exposure)+' 万元</li>').join("");
   return '<div class="ir-company" hidden data-key="'+esc(investor.entityKey(c.p))+'"><strong>'+jump(c.p)+'</strong>　直投 '+direct+' 条 / 间接 '+(c.paths.length-direct)+' 条　合计权益 '+pct(c.total)+'　折算成本 '+fmt(c.exposure)+' 万元　占已知成本 '+(c.exposure!=null&&total?(100*c.exposure/total).toFixed(2)+"%":"—")+(c.paths.some(p=>p.approx)?"（含估算）":"")+'<ol>'+paths+'</ol></div>';
  }).join("");
  return '<div class="ir-controls"><b>最终投向 · '+ranked.length+' 家企业</b><select aria-label="选择底层企业"><option value="">全部路径 · 按折算成本排列</option>'+choices+'</select><span>已知成本 '+(ranked.some(c=>c.exposure!=null)?fmt(total)+" 万元":"待核对")+'</span></div>'+info+
   (rows.length?portfolioMap.graph(root,rows,jump):'<p>本日无有效路径</p>')+warnings(snapshot.issues);
 }
 function graphView(d,root,jump,cut){
  const frames=graphHistory(d,root,cut);
  return '<div class="ir-history"><div class="ir-controls"><b>持仓回放</b><button type="button" data-step="-1">上一步</button><button type="button" data-step="play">播放变更</button><button type="button" data-step="1" disabled>下一步</button><input type="range" aria-label="持仓时间轴" min="0" max="'+(frames.length-1)+'" value="'+(frames.length-1)+'"><output>'+(cut||"当前")+'</output></div><p>按生效、权益变更与失效日回放，仅更新下方关系图与投向。选择企业可突出全部持有路径。</p><div class="ir-frame">'+graphFrame(root,jump,investor.trace(d,root,cut))+'</div></div>';
 }
 function selectEntity(box,selected){
  box.querySelectorAll(".ir-company").forEach(x=>x.hidden=x.dataset.key!==selected);
  const graph=box.querySelector(".pm-graph");
  if(!graph)return;
  const source=graphSource(box);
  if(!source)return;
  const {d,root,jump}=source;
  const date=box.querySelector("output").textContent;
  const snapshot=investor.trace(d,root,date==="当前"?"":date);
  const paths=snapshot.companies.find(c=>investor.entityKey(c.p)===selected)?.paths||[];
  const links=new Set(paths.flatMap(x=>x.links));
  const rows=snapshot.rows.filter(r=>links.has(r.n)&&paths.some(x=>r.links.every((n,i)=>x.links[i]===n)));
  const zoom=graph.querySelector(".pm-network").style.zoom;
  graph.outerHTML=portfolioMap.graph(root,selected?rows:snapshot.rows,jump);
  box.querySelector(".pm-network").style.zoom=zoom;
  if(selected)box.querySelectorAll(".pm-node,.pm-network path").forEach(el=>el.classList.add("ir-selected"));
 }
 function graphSource(box){
  const lens=box.closest(".fl"),sample=lens.dataset.demo==="1",d=sample?investor.example():db;
  const root=[...d.自管基金,...d.参股基金].find(f=>f.id===lens.dataset.fund);
  if(!root)return;
  const jump=p=>sample?esc(name(p)):btn(name(p),"cloudGo",JSON.stringify([d.自管基金.includes(p)?"自管基金":d.参股基金.includes(p)?"参股基金":"直投项目管理",p.id]),"link");
  return {d,root,jump};
 }
 function historyInput(box,step){
  const source=graphSource(box);
  if(!source)return;
  const {d,root,jump}=source;
  const lens=box.closest(".fl");
  const frames=graphHistory(d,root,lens.querySelector("input[type=date]").value);
  const slider=box.querySelector("input[type=range]"),play=box.querySelector('[data-step="play"]'),out=box.querySelector(".ir-frame");
  function stop(){clearInterval(box.timer);box.timer=null;play.textContent="播放变更"}
  function draw(index){
   if(!box.isConnected){stop();return}
   slider.value=index;
   const pos=+slider.value,t=frames[pos];
   box.querySelector("output").textContent=t||"当前";
   box.querySelector('[data-step="-1"]').disabled=pos===0;
   box.querySelector('[data-step="1"]').disabled=pos===frames.length-1;
   const focus=box.preferredEntity;
   const old=out.querySelector(".pm-track");
   const top=old?.scrollTop,left=old?.scrollLeft;
   out.innerHTML=graphFrame(root,jump,investor.trace(d,root,t));
   const track=out.querySelector(".pm-track");
   if(track&&old){track.firstChild.style.zoom=old.firstChild.style.zoom;track.scrollTop=top||0;track.scrollLeft=left||0}
   const i=[...out.querySelectorAll(".ir-company")].findIndex(x=>x.dataset.key===focus);
   if(i>=0){out.querySelector("select").value=i;selectEntity(box,focus)}
   if(pos===frames.length-1)stop();
  }
  const playing=box.timer;stop();
  if(step==="play"){
   if(playing||frames.length<2)return;
   if(+slider.value>=frames.length-1)draw(0);
   play.textContent="暂停";
   box.timer=setInterval(()=>draw(+slider.value+1),1700);
  }else draw(+slider.value+Number(step));
 }
 document.addEventListener("click",e=>{
  const b=e.target.closest(".ir-history [data-step]");
  if(b)historyInput(b.closest(".ir-history"),b.dataset.step);
 });
 document.addEventListener("input",e=>{
  const box=e.target.closest(".ir-history");
  if(!box)return;
  if(e.target.type==="range")historyInput(box,0);
  if(e.target.matches("select")){
   const v=e.target.value;
   box.preferredEntity=v===""?"":box.querySelectorAll(".ir-company")[+v]?.dataset.key;
   selectEntity(box,box.preferredEntity);
  }
 });
 function view(d,root,sample=false,compact=false,mode=modes[0],cut="",world=false,start=""){
  const {rows,companies,issues}=investor.trace(d,root,cut);
  const multi=companies.filter(c=>c.paths.length>1),known=companies.filter(c=>c.exposure!=null);
  const total=known.reduce((s,c)=>s+c.exposure,0);
  const jump=p=>sample?esc(name(p)):btn(name(p),"cloudGo",JSON.stringify([d.自管基金.includes(p)?"自管基金":d.参股基金.includes(p)?"参股基金":"直投项目管理",p.id]),"link");
  const summary=[["下级基金",new Set(rows.filter(x=>x.k==="已投子基金信息"&&!x.warning).map(x=>x.t.id)).size],["底层企业",companies.length],["多路持有",multi.length],["已知穿透成本 · 万元",known.length?fmt(total):"—"]];
  const explain='<p class="fl-note">穿透成本按各路径上级累计权益 × 末层项目剩余在投成本计算，不重复累加基金实缴。'+known.length+' / '+companies.length+' 家企业有完整成本。'+(rows.some(r=>r.estimatedCost)?"含按实缴比例估算的路径。":"")+(cut?"按生效日（含）至失效日（不含）筛选，权益和追加投资按生效日回溯，期初成本取登记值，企业属性取当前档案。":"未填日期的关系仅计入当前视图。")+'</p>';
  const paths=c=>'<details><summary>'+jump(c.p)+' · '+c.paths.length+' 条路径 · '+fmt(c.exposure)+' 万元</summary>'+c.paths.map(r=>'<p>'+esc(r.names.join(" → "))+'　'+fmt(r.exposure)+' 万元'+(r.estimatedCost?"（估算）":"")+'</p>').join("")+'</details>';
  let body="";
  if(periodMode(mode))body=comparison(d,root,sample,cut,start,mode==="收益贡献");
  else if(mode==="子基金报送")body=childReports(d,root,rows,jump,cut,start);
  else if(mode==="企业经营")body=business(d,companies,cut,sample);
  else if(mode==="关系图")body=graphView(d,root,jump,cut);
  else if(mode==="投资地图")body=portfolioMap.map(companies,jump,paths,world);
  else if(mode===modes[0]){
   body=panorama(d,root,rows,jump,cut,sample);
  }else if(mode===modes[1]){
   body=table(["企业","行业","地区","路径","穿透权益","穿透成本（万元）"],companies.map(c=>[jump(c.p),esc(c.p.清科行业||c.p.所属行业||"—"),esc(c.p.运营主体所在地||c.p.被投企业注册地||"—"),c.paths.length,(c.paths.some(r=>r.approx)?"估算 ":"")+pct(c.total),fmt(c.exposure)]));
  }else if(mode==="多路持有")body=multi.length?multi.map(paths).join(""):'<p class="fl-note">本期各企业均通过单一路径持有，以下为逐家核对结果。</p>'+companies.map(paths).join("");
  else{
   const data=groups(companies,mode),max=Math.max(1,...data.map(g=>g.value||0));
   body=data.map(g=>'<details class="fl-group"><summary>'+esc(g.key)+' · '+g.list.length+' 家 <b>'+fmt(g.value)+' 万元</b><i style="width:'+100*(g.value||0)/max+'%"></i></summary>'+g.list.map(paths).join("")+'</details>').join("");
  }
  return '<div class="fl" data-fund="'+esc(root.id)+'" data-demo="'+Number(sample)+'" data-small="'+Number(compact)+'"><div class="fl-head"><b>'+(cut?"持仓回溯 · "+cut:"当前持仓")+'</b><label>基准日 <input aria-label="持仓基准日" type="date" max="'+day()+'" value="'+esc(cut)+'"></label><button type="button" data-lens="当前">回到当前</button></div><div class="fl-kpi">'+summary.map(([t,v])=>'<div>'+t+'<strong>'+v+'</strong></div>').join("")+'</div><div class="fl-nav">'+modes.map(m=>'<button type="button" data-lens="'+m+'" aria-pressed="'+(m===mode)+'">'+m+'</button>').join("")+'</div><div class="fl-body">'+(rows.length||mode==="关系图"||periodMode(mode)?body:'<p class="fl-note">此期间没有可展示的持有关系。</p>')+'</div>'+explain+(issues.length?'<details class="fl-warn"><summary>'+issues.length+' 条路径待核对</summary>'+issues.map(i=>'<p>'+esc(i)+'</p>').join("")+'</details>':"")+'</div>';
 }
 function update(el,mode,world=false){
  const box=el.closest(".fl"),sample=box.dataset.demo==="1",d=sample?investor.example():db;
  const root=[...d.自管基金,...d.参股基金].find(f=>f.id===box.dataset.fund);
  const date=box.querySelector("input");
  if(mode!=="当前"&&!date.reportValidity())return;
  const from=box.querySelector("[data-from]");
  const selectedPeriod=mode==="子基金报送"?box.querySelector("[data-child-period]")?.value||"":"";
  if(periodMode(mode)&&from&&(!from.reportValidity()||from.value>=(date.value||day()))){
   if(el===date)from.value="";
   else return notice("对比起点须早于基准日");
  }
  const last=typeof showingDemo!=="undefined"&&showingDemo&&!sample&&periodMode(mode)&&!from?demoData.comparisonDate:"";
  if(page==="数据穿透"){
   const selected=mode==="当前"?box.querySelector('[aria-pressed="true"]').dataset.lens:mode;
   const target=mode==="当前"?"":date.value||last;
   if(target!==sub||selected!==group||mode==="当前"||periodMode(mode)||selectedPeriod!==""){
    navigate(page,rid,selected,target,world?"world":periodMode(mode)?from?.value||"":selectedPeriod);return;
   }
  }
  box.outerHTML=view(d,root,sample,box.dataset.small==="1",mode==="当前"?box.querySelector('[aria-pressed="true"]').dataset.lens:mode,mode==="当前"?"":date.value||last,world,periodMode(mode)?from?.value:selectedPeriod);
  if(mode==="投资地图"||mode==="当前")portfolioMap.paint();
 }
 document.addEventListener("click",e=>{const scale=e.target.closest(".fl [data-map-scale]");if(scale)return update(scale,"投资地图",scale.dataset.mapScale==="world");const el=e.target.closest(".fl [data-lens]");if(el)update(el,el.dataset.lens)});
 document.addEventListener("change",e=>{if(e.target.matches(".fl [data-child-period]"))return update(e.target,"子基金报送");if(e.target.closest(".fl-all")){if(e.target.matches("input[type=date]"))groupUpdate(e.target.closest(".fl-all"),group||"企业反查");return}if(e.target.matches(".fl input[type=date]"))update(e.target,e.target.closest(".fl").querySelector('[aria-pressed="true"]').dataset.lens)});
 function capture(container){
  const box=container.querySelector(".fl");
  if(!box)return null;
  const mode=box.querySelector('[data-lens][aria-pressed=true]')?.dataset.lens;
  const value=selector=>box.querySelector(selector)?.value||"";
  const history=box.querySelector(".ir-history");
  return {frame:history?.querySelector("output")?.textContent,entity:history?.preferredEntity,zoom:history?.querySelector(".pm-network")?.style.zoom,mode,cut:value("input[type=date]"),world:!!box.querySelector('[data-map-scale="fit"]'),
   start:value("[data-from],[data-child-period]"),query:value("[data-find],.fp input[type=search]"),
   filters:[...box.querySelectorAll("[data-business]")].map(el=>el.value),
   collapsed:[...box.querySelectorAll('[data-fp="branch"]')].map(el=>(el.dataset.original||el.getAttribute("aria-expanded"))==="false"),
   expanded:[...box.querySelectorAll("details")].map(el=>el.open)};
 }
 function restore(container,state){
  let box=container.querySelector(".fl");
  if(!box)return;
  if(state.mode){
   const demo=box.dataset.demo==="1",data=demo?investor.example():db;
   const root=[...data.自管基金,...data.参股基金].find(f=>f.id===box.dataset.fund);
   if(!root)return;
   const {cut,mode,world,start}=state;
   if(page!=="数据穿透"){
    box.outerHTML=view(data,root,demo,box.dataset.small==="1",mode,cut,world,start);
    box=container.querySelector(".fl");
    if(mode==="投资地图")portfolioMap.paint();
   }
   const history=box.querySelector(".ir-history");
   if(mode==="关系图"&&history&&state.frame){
    const index=graphHistory(data,root,cut).indexOf(state.frame==="当前"?"":state.frame);
    if(index>=0)history.querySelector("input[type=range]").value=index;
    history.preferredEntity=state.entity;
    historyInput(history,0);
    const net=history.querySelector(".pm-network");
    if(net&&state.zoom)net.style.zoom=state.zoom;
   }
   if(mode==="企业经营"&&state.filters.length){
    box.querySelector(".fl-body").innerHTML=business(data,investor.trace(data,root,cut).companies,cut,demo,...state.filters);
   }
  }
  box.querySelectorAll('[data-fp="branch"]').forEach((el,i)=>{if(state.collapsed[i])fold(el,false)});
  box.querySelectorAll("details").forEach((el,i)=>{if(state.expanded[i])el.open=true});
  const input=box.querySelector("[data-find],.fp input[type=search]");
  if(input&&state.query){
   input.value=state.query;
   input.dispatchEvent(new Event("input",{bubbles:true}));
  }
 }
 return {overlap,overlapView,childData,view,position,groups,modes,groupView,reverse,operating,capture,restore};
})();
