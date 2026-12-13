"use strict";
const quarterly=(()=>{
 const title="基金经营季报";
 const cost="累计投资成本（万元）",back="累计回款金额（万元）",irr="Net-IRR（%）",dpi="DPI（%）",tvpi="TVPI（%）";
 const keys=[cost,back,irr,dpi,tvpi,"MOIC"],labels=["累计投资成本","累计回款","净 IRR","DPI","TVPI","MOIC"];
 const amount=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)?null:+v;
 const fmt=v=>amount(v)===null?"—":(+v).toLocaleString("zh-CN",{maximumFractionDigits:2});
 const sign=v=>v==null?"—":(v>0?"+":"")+fmt(v);
 const qname=i=>Math.floor(i/4)+" 年 Q"+(i%4+1);
 function index(v){
  const m=String(v||"").trim().match(/^(\d{4})\s*(?:年|[-/])?\s*(?:第|Q)?\s*([一二三四1-4])\s*(?:季度|季|Q)?$/i);
  return m?Number(m[1])*4+"一二三四1234".indexOf(m[2])%4:null;
 }
 function sampleData(d){
  fundReturns.sample(d);
  const notes=d.notes[d.自管基金[0].id];
  notes.基金业绩=[[2025,4,120,0,4,0,104,1.06],[2026,1,150,10,5.8,1.43,108,1.11],[2026,2,180,25,8.2,3.57,113,1.17],[2026,3,200,40,7.4,5.71,111,1.15]].map(([y,q,...vs])=>({基金季度:y+"Q"+q,...Object.fromEntries(keys.map((k,i)=>[k,vs[i]]))}));
  const p=d.notes.P0;
  for(const [y,q,sales,profit] of [[2025,3,920,86],[2026,2,620,61],[2026,3,1080,74]]){
   p.财务情况.push({年度:String(y),期间:"一二三四"[q-1]+"季度",报表期间:y+"年 "+"一二三四"[q-1]+"季度",报表类型:"季度报表",币种:"人民币",本年累计营业收入:sales,本年累计净利润:profit});
  }
  p.重大风险事项.push({发生日期:"2026-09-18",风险级别:"中",风险内容:"原材料成本上升，需核对毛利率变化及主要订单报价。",状态:"跟进中"});
 }
 function cover(name,root,period,sample,status){
  const demo=sample||typeof showingDemo!=="undefined"&&showingDemo;
  const mark=demo?"模拟数据 · 非真实业绩":status;
  return '<div class="iv-doc qr"><div class="qr-cover"><small>'+esc(systemName)+' <span>'+esc(mark)+'</span></small>'+
   '<h1>'+esc(name)+'</h1><p>'+esc(root.基金名称)+'</p>'+
   '<div class="qr-imprint"><b>'+esc(period===day()?"截至 "+period:period)+'</b>'+(period===day()?"":'<span>编制日期　'+day()+'</span>')+'<span>金额单位　人民币万元，另注除外</span></div></div>';
 }
 const css=reportCharts.css+`
 .qr{font:14px/1.85 "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#21364e;max-width:1000px;margin:auto;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
 .qr *{box-sizing:border-box}
 .qr .qr-cover{isolation:isolate;position:relative;overflow:hidden;padding:23px 34px 21px;color:white;background:#112e4e;border-bottom:4px solid #b69a64;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 .qr .qr-cover:before,.qr .qr-cover:after{content:"";position:absolute;inset:0 0 0 auto;width:45%;z-index:-1;pointer-events:none}
 .qr .qr-cover:before{background:repeating-linear-gradient(90deg,#e3c79355 0 .8px,transparent 1px 8px),linear-gradient(120deg,transparent,#c4a66d1f);clip-path:polygon(35% 100%,35% 55%,70% 12%,70% 100%)}
 .qr .qr-cover:after{background:repeating-linear-gradient(90deg,#bdd7f43b 0 .8px,transparent 1px 7px),linear-gradient(70deg,transparent,#74acd737);clip-path:polygon(0 100%,0 85%,30% 48%,53% 72%,70% 50%,70% 12%,100% 39%,100% 100%)}
 .qr .qr-cover small,.qr .qr-imprint{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;line-height:1.5;font-weight:500;color:#d4e2ed}
 .qr .qr-cover small{color:#efdbb3;letter-spacing:2px;font-size:13px;justify-content:space-between}
 .qr .qr-cover small span{letter-spacing:1px;font-size:12px;background:#172d44b8;color:#f0dfbf;padding:3px 9px;border:1px solid #ddc18d80}
 .qr .qr-cover h1{font:700 34px/1.4 "STSong","SimSun","Songti SC",serif;letter-spacing:.09em;margin:21px 0 4px;color:white}
 .qr .qr-cover p{color:#edf3fa;font-size:15px;letter-spacing:.7px;margin:0;line-height:1.8}
 .qr .qr-imprint{margin-top:22px;border-top:1px solid #f0dab660;padding-top:12px;position:relative;gap:9px 22px}
 .qr .qr-imprint:before{content:"";position:absolute;top:-2px;left:0;width:50px;height:3px;background:#d4b77e}
 .qr .qr-cover b{color:#f0d39a;font-size:13px;letter-spacing:.5px}
 .qr .qr-imprint span:last-child{margin-left:auto}
 .qr h2{padding:0 0 8px;border:0;border-bottom:1px solid #bac8d5;color:#13375c;position:relative;letter-spacing:.6px;margin:27px 0 12px;font-size:19px;line-height:1.6;break-after:avoid;scroll-margin-top:80px}
 .qr h2:after{content:"";position:absolute;height:2px;bottom:-1px;left:0;width:40px;background:#a58650}
 .qr h3{color:#284866;font-size:15px;letter-spacing:.4px;margin:18px 0 6px;break-after:avoid}
 .qr p{margin:10px 0;color:#3b4f65;orphans:2;widows:2}
 .qr .qr-performance{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));break-inside:avoid;margin:18px 0;gap:18px}
 .qr .qr-performance>div{min-width:0;color:#39536a;font-size:13px}
 .qr .qr-performance b{font:600 24px/1.4 Cambria,serif;color:#143a5e;display:block}
 .qr .qr-performance i{display:block;position:relative;height:6px;background:#e5eaf0;margin:8px 0}
 .qr .qr-performance i:before{content:"";display:block;width:var(--progress);height:100%;background:#29537b}
 .qr .qr-performance div:last-child i:before{background:#a98952}
 .qr .qr-performance small{color:#566b7f;font-size:12px}
 .qr .qr-call+.qr-call{margin-top:-14px;padding-top:0}
 .qr .qr-call{background:#f4f7fa;padding:14px 19px;margin:14px 0;color:#223d58;border-left:3px solid #355c82;line-height:1.95;break-inside:avoid;text-align:justify}
 .qr .qr-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;margin:20px 0;border-block:1px solid #c6d2dd;break-inside:avoid}
 .qr .qr-kpi{padding:13px 16px;color:#50657b;font-size:13px;break-inside:avoid}
 .qr .qr-kpi:nth-child(n+4){border-top:1px solid #e1e7ed}
 .qr .qr-kpi:not(:nth-child(3n+1)){border-left:1px solid #e1e7ed}
 .qr .qr-kpi b{display:block;color:#12375b;font:650 23px/1.6 "Cambria","Songti SC","SimSun",serif}
 .qr .qr-kpi small{font-size:12px;color:#5f7081}
 .qr .qr-cover,.qr .qr-chart,.qr .qr-figure,.qr .qr-contents,.qr tr{break-inside:avoid}
 .qr .qr-target{display:block;break-after:avoid}
 .qr .qr-contents{margin:18px 0 26px;display:flex;gap:22px;padding:16px 0;border-block:1px solid #ced8e0;font-size:13px}
 .qr .qr-contents strong{letter-spacing:.18em;color:#775824;white-space:nowrap;padding:3px 0}
 .qr .qr-contents>div{display:grid;flex:1;grid-template-columns:repeat(auto-fit,minmax(min(100%,226px),1fr));gap:5px 18px}
 .qr .qr-contents a{display:flex;align-items:baseline;gap:12px;color:#264260;text-decoration:none;padding:3px 0;border-bottom:1px dotted #d3dce5}
 .qr .qr-contents b{color:#896938;font:600 13px Georgia,serif}
 .qr .qr-contents a:hover{text-decoration:underline}
 .qr .qr-chart svg{max-width:100%;height:auto}
 .qr h2,.qr h3{break-after:avoid}
 @media print{.qr .qr-contents{font-size:9pt}.qr .qr-contents>div{grid-template-columns:1fr 1fr}.qr thead{display:table-header-group}.qr p{widows:3;orphans:3}}
 @media(max-width:620px){.qr .qr-contents{display:block}}
 .qr .qr-note{color:#566b7f;font-size:12px;line-height:1.8}
 .qr .qr-figure{padding:10px 0;margin:16px auto 22px;max-width:820px;border-bottom:1px solid #d5dfe9}
 .qr .tablewrap{overflow:auto;margin:13px 0 20px;border:0;border-radius:0;box-shadow:none}
 .qr table{border-collapse:collapse;border-block:1px solid #8ca2b8;width:100%;font-size:13px;line-height:1.6}
 .qr .tablewrap :is(th,td){border:0;border-bottom:1px solid #dbe2e9;padding:10px 11px;color:#273e55;text-align:left;white-space:normal;vertical-align:middle;font-size:13px;min-width:0;overflow-wrap:anywhere}
 .qr .tablewrap th{background:#e8eef5;color:#173d60;font-weight:650;border-bottom:1px solid #acbfd1}
 .qr tr{break-inside:avoid}
 .qr tbody tr:nth-child(even) td{background:#f7f9fb}
 .qr tr:last-child td{border-bottom:1px solid #b4c5d5}
 .qr .qr-foot{padding:14px 0;color:#52677c;border-top:1px solid #acbcca;margin-top:28px;font-size:12px;break-inside:avoid}
 @media screen{
 .qr .tablewrap :is(th,td){min-width:77px}
 .qr .tablewrap :is(th,td):first-child{min-width:108px}
 .qr .tablewrap td button{white-space:normal;overflow-wrap:anywhere}
 body>.qr{margin:30px auto;padding:30px 36px;background:white;border:1px solid #dce4ed;box-shadow:0 8px 34px #0c274910}
 body:has(>.qr){background:#edf1f6}
 }
 @media screen and (max-width:740px){
 body>.qr{padding:10px;margin:0;border:0}
 .qr .qr-performance{grid-template-columns:1fr}
 .qr .qr-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
 .qr .qr-grid .qr-kpi{border:0;padding:9px 6px}
 .qr .qr-kpi b{font-size:18px}
 .qr .qr-cover{padding:17px}
 .qr .qr-cover small{gap:7px;letter-spacing:1px;font-size:12px}
 .qr .qr-cover small span{font-size:10px}
 .qr .qr-cover h1{font-size:25px}
 .qr .qr-cover p{font-size:13px}
 .qr .qr-imprint{gap:5px 10px;font-size:11px}
 .qr .qr-imprint span:last-child{margin-left:0}
 .qr .qr-call{padding:10px 13px}
 .qr table{min-width:440px}
 }
 @media print{
 @page {size:A4;margin:18mm 15mm 19mm;@bottom-center{content:counter(page)"　/　"counter(pages);color:#617386;font:9pt "Cambria",serif}}
 body:has(>.qr){width:auto!important;margin:0!important;background:white}
 .qr{max-width:none;font-size:10.5pt;line-height:1.75;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .qr .qr-cover{padding:17pt 21pt 15pt}
 .qr h2{font-size:14pt;margin:16pt 0 8pt}
 .qr .qr-imprint{font-size:8pt}
 .qr .qr-grid{margin:10pt 0}
 .qr .qr-grid .qr-kpi{padding:7pt 10pt;font-size:9pt}
 .qr .qr-kpi b{font-size:15pt}
 .qr .qr-kpi small{font-size:8pt}
 .qr .qr-call{padding:7pt 11pt}
 .qr .tablewrap{overflow:visible;margin:8pt 0}
 .qr .tablewrap table{min-width:0;table-layout:fixed}
 .qr .tablewrap :is(td,th,button){overflow-wrap:anywhere;white-space:normal;min-width:0;padding:4pt;font-size:8pt}
 .qr .tablewrap tr:has(th:nth-child(9)) th,.qr .tablewrap tr:has(td:nth-child(9)) td{padding:3pt;font-size:7pt}
 .qr thead{display:table-header-group}
 .qr .tablewrap:has(tr):not(:has(tr:nth-child(7))){break-inside:avoid}
 .qr .qr-figure{padding:0;margin:10pt auto;max-width:100%;overflow:visible}
 .qr .qr-figure svg{min-width:0;max-height:175mm}
 .qr .link{color:inherit;border:0;background:transparent;padding:0;font-size:inherit}
 }
 `;
 const units=i=>i<2?" 万元":i===5?" 倍":"%";
 const precise=v=>amount(v)==null?"—":Number(v).toLocaleString("zh-CN",{maximumFractionDigits:6});
 const measured=(v,i)=>amount(v)==null?"—":precise(v)+units(i);
 const sourceRows=(n,q)=>(n.基金业绩||[]).filter(r=>index(r.基金季度)===q);
 function audit(d,root,q,i,sample=false){
  const n=d.notes[root.id]||{},k=i===6?"RVPI（%）":keys[i],rows=sourceRows(n,q);
  const actual=rows.length===1?amount(rows[0][k]):null;
  const go=section=>sample?"":btn("打开"+section,"qr-source",section,"link");
  const series=[q,q-1,q-4].map((period,j)=>{
   const list=sourceRows(n,period),v=list.length===1?amount(list[0][k]):null;
   const change=actual==null||v==null||!j?"—":precise(actual-v)+(i>=2&&i<=4?" 个百分点":units(i));
   return [["本期","上季","上年同期"][j],qname(period),measured(v,i),change,list.length>1?"多份记录，暂停取值":!list.length?"未见记录":v==null?"字段缺失或无效":"唯一记录"];
  });
  let html='<div class="qr-proof"><p>'+esc(root.基金名称)+' · '+qname(q)+(sample?" · 独立示例":"")+'</p><h3>基金业绩 / '+esc(k)+'　'+go("基金业绩")+'</h3>'+
   table(["对比","季度","登记值","本期减对比期","取值依据"],series);
  if(rows.length)html+=table(["本期原始记录","季度原文","字段原值"],rows.map((r,j)=>[j+1,esc(r.基金季度),esc(r[k]??"—")]));
  const rule=["项目投资成本沿用业绩登记值，投资人实缴与项目投资成本口径不同。","项目回款沿用业绩登记值，基金向投资人的分配不等于项目回款。","净 IRR 按实际日期年化，实缴为负，分配和期末净资产为正，以 365 天为一年求净现值为零的收益率。","DPI = 累计分配 ÷ 累计实缴 × 100%","TVPI =（累计分配 + 期末净资产）÷ 累计实缴 × 100%","MOIC 沿用业绩表登记的投资倍数，未提供统一的投资成本和退出分子口径，无法独立复算。","RVPI = 期末净资产 ÷ 累计实缴 × 100%"][i];
  html+='<p class="qr-rule">'+rule+'</p>';
  const recorded=i<2||i===5;
  const a=fundReturns.analyze(d,root,q,index),v=i===6?a.rvpi:[a.irr,a.dpi,a.tvpi][i-2];
  const difference=v==null||actual==null?"—":precise(v-actual)+" 个百分点";
  if(!recorded)html+=table(["截至","业绩登记","按流水复算","复算减登记"],[[a.cut,measured(actual,i),measured(v,i),difference]])+
   '<p>累计实缴 '+measured(a.capital,0)+'　累计分配 '+measured(a.paid,0)+(i===3?"":"　期末净资产 "+measured(a.close,0))+'</p>';
  if(recorded)html+="<p>此项沿用登记值，尚无独立复算值。以下列出同一期间的相关凭证供核对，不能据此替代登记值。</p>";
  else if(v==null)html+=a.issues.filter(t=>!t.includes("期初")&&(i!==3||!t.includes("期末净资产"))).map(t=>'<p class="qr-alert">'+esc(t)+'</p>').join("");
  if(i!==3){
   const values=(n.基金估值||[]).filter(r=>index(r.定期估值季度)===q);
   html+='<h3>季末估值　'+go("基金估值")+'</h3>'+table(["季度","期末净资产（万元）","估值方式"],values.map(r=>[esc(r.定期估值季度),esc(r["期末净资产（万元）"]??"—"),esc(r.估值方式||"—")]));
  }
  const flows=n.现金流||[];
  const checks=sample?new Map():new Map(cashAudit.reconcile(d,root.id,"",a.cut).rows.filter(x=>!x.orphan).map(x=>[x.r,x]));
  const receipt=pos=>{
   const x=checks.get(flows[pos]);
   return x?btn(x.status+" · 查凭证","qr-receipt",String(pos),"link"):"—";
  };
  html+='<h3>投资人现金流　'+go("现金流")+'</h3><p>仅列截至季末的缴款和分配，金额按投资人视角显示。回单核对状态单列，流水复算不代表回单已确认。</p>'+
   table(["日期","业务","往来单位","金额（万元）","依据","凭证核对"],a.flows.map(f=>[esc(f.date),esc(f.type),esc(flows[f.position].往来单位||"—"),precise(f.value),esc(f.ref),receipt(f.position)]));
  if(a.rejected.length)html+='<h3>导致复算暂停的记录</h3>'+table(["日期","业务","原金额（万元）","原因","凭证核对"],a.rejected.map(({position,reason})=>{
   const r=flows[position];
   return [esc(r.发生时间||"—"),esc(r.业务类型||"—"),esc(r["发生金额（万元）"]??"—"),reason,receipt(position)];
  }));
  if(i===3)html+='<details class="wf-source"><summary>补充资料 · 估值和费用不参与 DPI 计算</summary>'+go("基金估值");
  html+='<h3>净资产变化 · 万元</h3>'+table(["期初净资产","本季实缴","本季分配","期末净资产","本季净损益"],[[a.open,a.inflow,a.outflow,a.close,a.delta].map(precise)])+
   '<p>本季净损益 = 期末净资产 − 期初净资产 − 本季实缴 + 本季分配。费用及税金以正数登记，在归因中扣除。未填写的因素保留为待核对。</p>'+
   table(["归因项目","计入损益","依据"],[...a.parts.map(([label,value])=>[label,precise(value==null?null:label==="费用及税金"?-value:value),value==null?"待补":qname(q)+" · 基金估值"]),["未解释差额",precise(a.gap),a.gap==null?"缺少有效的净损益":Math.abs(a.gap)>=0.0000005||a.parts.some(x=>x[1]==null)?"待核对":"已核平"]]);
  const fees=(n.基金管理费||[]).filter(x=>index(x.缴付期间)===q);
  const documents=fees.map(x=>{
   const payment=[...checks.values()].filter(y=>y.receipt?.section==="基金管理费"&&y.receipt.entry===x.id);
   const r=payment.length===1?payment[0]:null;
   return [esc(x.单号||x.id||"—"),esc(x.状态||"—"),precise(x["本期应付管理费（万元）"]),r?esc(r.date):"—",r?precise(r.receipt.amount):"—",r?receipt(flows.indexOf(r.r)):payment.length?"重复核销":"无当期回单"];
  });
  html+='<h3>管理费与核销　'+go("基金管理费")+'</h3><p>按计提期间列示当季管理费单和截至季末的回单。费用及税金还可能包括其他支出，不能以管理费付款替代估值费用或再次扣减净资产。</p>'+
   (fees.length?table(["单号","审批状态","应付","付款日","已付","核对"],documents):"<p>未找到本季度计提单，管理费待核对。</p>");
  const ledger=flows.map((r,pos)=>({r,pos})).filter(({r})=>["项目回款","注资缴款"].includes(r.业务类型)&&r.发生时间<=a.cut);
  if(ledger.length)html+="<h3>投资与回款 · 基金视角</h3>"+table(["日期","类别","交易对手","收付金额","核对"],ledger.map(({r,pos})=>[esc(r.发生时间),esc(r.业务类型),esc(r.往来单位),precise(r["发生金额（万元）"]),receipt(pos)]));
  return html+(i===3?"</details>":"")+"</div>";
 }
 let context=null;
 function trace(root,q,i,back=""){
  context={d:db,root,revision:team?.revision,kind:(d,r)=>d.自管基金.includes(r)?"自管基金":"参股基金",key:q+"/"+i,back};
  modal((labels[i]||"RVPI")+" · 指标追溯",audit(db,root,q,i),false,back);
 }
 if(typeof document!=="undefined")document.addEventListener("click",e=>{
  const button=e.target.closest('[data-a^="qr-"]');
  if(!button||!context)return;
  const {d,root,sample,kind}=context;
  if(!sample&&(d!==db||context.revision!==team?.revision))return notice("底稿已更新，请刷新报告后再核对");
  const {a,v}=button.dataset;
  if(a==="qr-source"){
   $("#modal").close();navigate(kind(d,root),root.id,"运营管理",v);return;
  }
  if(a==="qr-receipt"){
   const flow=d.notes[root.id].现金流[Number(v)];
   const x=cashAudit.reconcile(d,root.id).rows.find(x=>!x.orphan&&x.r===flow);
   if(!x)return notice("流水已变化，请重新核对");
   cashAudit.inspect(x,btn("返回指标核对","qr-trace",context.key,"link"));
   return;
  }
  const [q,i]=v.split("/").map(Number);
  context.key=v;
  modal((labels[i]||"RVPI")+" · 指标追溯",audit(d,root,q,i,sample),false,context.back);
 });
 function revenueWatch(d,projects,q){
  const rows=[];
  const threshold=d.settings.salesRule?.minimum??0;
  for(const p of projects){
   const task=(d.settings.collaboration||[]).find(t=>t.target===p.id&&t.sales?.last===q);
   const trend=intakeCore.salesTrend(d,p,"",task?.sales.minimum??threshold,q);
   if(!task&&!trend.hit)continue;
   const revised=task&&JSON.stringify(task.sales)!==JSON.stringify(trend);
   rows.push([esc(p.企业全称||p.项目名称),esc(trend.reason||trend.text)+(revised?"（交办后底稿有变）":""),esc((task?.sales.minimum??threshold)+"%"),esc(task?.assignee||"—"),esc(task?.due||"—"),esc(!task?"未交办":task.closed?"已销号":task.remedy?.status||"整改中")]);
  }
  return rows.length?'<h3>单季营收连降与跟进</h3><p class="qr-note">仅列季末关联项目中触发筛查或已有本季交办记录的企业。按年内累计差额还原单季，门槛为每次环比最低降幅。已交办取原规则，其余按生成时规则复算。进度为生成时状态，不计入新增重大风险。</p>'+table(["企业","复算依据","门槛","负责人","期限","进度"],rows):"";
 }
 function render({d,root,sample,projects,companies,issues,detail,summary,kind,exporting,controls}){
  const get=(r,k)=>d.notes[r.id]?.[k]||[];
  const data=get(root,"基金业绩"),invalid=data.filter(n=>index(n.基金季度)===null);
  const keyed=data.map(n=>index(n.基金季度)).filter(x=>x!==null);
  const dates=projects.flatMap(p=>get(p,"财务情况").filter(n=>n.报表类型==="季度报表").map(n=>index(n.年度+"年"+n.期间))).filter(x=>x!==null);
  const periods=[...new Set([...keyed,...dates])].sort((a,b)=>b-a);
  const now=new Date(),q=index(sub)??periods[0]??(now.getFullYear()*4+Math.floor(now.getMonth()/3)-1);
  const list=[...new Set([q,...periods,...Array.from({length:8},(_,i)=>now.getFullYear()*4+Math.floor(now.getMonth()/3)-i)])].sort((a,b)=>b-a);
  const options='<select id="iv-period" aria-label="季报基准季度">'+list.map(k=>'<option '+(k===q?"selected":"")+'>'+qname(k)+'</option>').join("")+'</select>';
  const review=fundReturns.analyze(d,root,q,index);
  const historical=investor.trace(d,root,review.cut);
  const dated=intakeCore.riskAt(d,review.cut,new Set(historical.rows.map(x=>x.t?.id)));
  companies=historical.companies;
  issues=historical.issues;
  projects=[...new Set(companies.flatMap(c=>[...c.projects]))];
  const percent=n=>n==null?"—":(n*100).toLocaleString("zh-CN",{maximumFractionDigits:6})+"%";
  summary=table(["底层企业","路径数","合计权益","穿透成本（万元）","行业"],companies.map(c=>[esc(c.p.企业全称||c.p.项目名称),c.paths.length,percent(c.total),fmt(c.exposure),esc(c.p.清科行业||"—")]));
  detail=table(["季末持有路径","本层比例","穿透比例","折算金额（万元）","依据"],historical.rows.map(x=>[esc(x.names.join(" → ")),percent(x.part),percent(x.total),fmt(x.exposure),esc(x.warning||(x.approx?"含实缴估算":x.part==null?"比例缺失":x.basis))]));
  const notes=invalid.length?["有 "+invalid.length+" 条基金业绩季度无法识别，未纳入。"]:[];
  function point(i){
   const found=data.filter(n=>index(n.基金季度)===i);
   if(found.length>1)notes.push(qname(i)+" 有多份业绩记录，须先确认版本。");
   return found.length===1?found[0]:{};
  }
  const cfg=reportStudio.prefs(),span=cfg.span,selected=cfg.metrics.map(k=>labels.indexOf(k)).filter(i=>i>=0);
  const history=Array.from({length:span},(_,i)=>point(q-span+1+i)),cur=history.at(-1),prev=history.at(-2);
  const useYear=cfg.compare!=="previous"||(cfg.blocks||[]).some(c=>/\{(去年同期|同比变动|同比点评)/.test(c.note));
  const yearBase=useYear?(span>=5?history.at(-5):point(q-4)):{};
  const comparisons=[];
  if(cfg.compare!=="year")comparisons.push(["较上季",prev]);
  if(cfg.compare!=="previous")comparisons.push(["较上年同期",yearBase]);
  const visible=i=>cfg.charts.includes(reportStudio.visuals[i]);
  const diff=(a,b)=>amount(a)===null||amount(b)===null?null:+a-b;
  const unit=units;
  if(!exporting)context={d,root,sample,kind,revision:team?.revision};
  const metric=(r,i,period,withUnit=true)=>{
   const text=fmt(r[keys[i]])+(withUnit&&amount(r[keys[i]])!==null?unit(i):"");
   if(exporting)return text;
   const tip=qname(period)+" "+labels[i]+" "+text+" · 查看底稿";
   return '<button type="button" class="qr-trace" data-a="qr-trace" data-v="'+period+'/'+i+'" title="'+esc(tip)+'" aria-label="'+esc(tip)+'">'+text+'</button>';
  };
  const delta=(i,v)=>v===null?"无可比数据":sign(v)+(i>=2&&i<5?" 个百分点":unit(i));
  const kpis=selected.map(i=>{
   const k=keys[i];
   const changes=comparisons.map(([label,base])=>'<small style="display:block">'+label+' '+delta(i,diff(cur[k],base[k]))+'</small>').join("");
   return '<div class="qr-kpi">'+labels[i]+'<b>'+metric(cur,i,q)+'</b>'+changes+'</div>';
  }).join("");
  const ticks=history.map((_,i)=>qname(q-span+1+i));
  const series=(k,name)=>({name,values:history.map(r=>amount(r[k]))});
  const chart=(visible(0)?reportCharts.trend("近"+({2:"两",4:"四",8:"八"}[span])+"季价值倍数",ticks,[series(tvpi,"TVPI")],"%"):"")+
   (visible(1)?reportCharts.trend("投资与回款",ticks,[series(cost,"累计成本"),series(back,"累计回款")],"万元"):"")+
   [[4,2],[5,3],[6,5]].map(([n,i])=>visible(n)?reportCharts.trend(reportStudio.visuals[n],ticks,[series(keys[i],labels[i])],unit(i).trim()):"").join("");
  const attribution=visible(2)?reportCharts.bars("本季损益构成",review.parts.map(([k])=>k),review.parts.map(([k,v])=>v==null?null:k==="费用及税金"?-v:v),"万元"):"";
  const ranked=companies.filter(c=>c.exposure!=null).sort((a,b)=>b.exposure-a.exposure);
  const concentrate=visible(3)&&ranked.length?reportCharts.bars("穿透成本前五企业",ranked.slice(0,5).map(c=>c.p.企业简称||c.p.企业全称||c.p.项目名称||"未命名"),ranked.slice(0,5).map(c=>c.exposure),"万元"):"";
  const at=(p,k)=>get(p,"财务情况").filter(n=>n.报表类型==="季度报表"&&index(n.年度+"年"+n.期间)===k);
  const src=(r,g,s,t)=>exporting||sample?esc(t):btn(t,"cloudGo",JSON.stringify([kind(d,r),r.id,g,s,kind(d,r)==="直投项目管理"?"post":""]),"link");
  const risks=[],signals=[],fin=[];
  const yoy=(a,b)=>diff(a,b)===null||+b<=0?"—":sign((a-b)/b*100)+"%";
  for(const p of projects){
   const a=at(p,q),b=at(p,q-4),label=p.企业全称||p.项目名称;
   if(a.length!==1){notes.push(label+(a.length?" 本季财报有多个版本，暂不比较。":" 缺本季财报。"))}
   else{
    const v=a[0],u=b.length===1&&v.币种&&b[0].币种===v.币种?b[0]:{};
    const s=yoy(v.本年累计营业收入,u.本年累计营业收入),m=yoy(v.本年累计净利润,u.本年累计净利润);
    fin.push([src(p,"财务情况","财务情况",label),esc(first(v.币种)),fmt(v.本年累计营业收入),s,fmt(v.本年累计净利润),m]);
    if(s!=="—"&&m!=="—")signals.push(esc(label)+" 的累计营收同比 "+s+"，累计净利润同比 "+m+"。"+(parseFloat(s)>0&&parseFloat(m)<0?"收入增长、利润下降，建议核对成本和费用明细。":""));
   }
   for(const n of get(p,"重大风险事项")){
    const m=String(n.发生日期||"").match(/^(\d{4})-(\d\d)-\d\d/);
    if(!m){notes.push(label+" 有风险记录缺少有效日期。");continue}
    if(+m[1]*4+Math.floor((+m[2]-1)/3)===q)risks.push([src(p,"投后管理","重大风险事项",label),esc(n.发生日期),esc(n.风险级别),esc(n.风险内容),esc(first(dated.find(t=>t.target===p.id&&t.risk===n.id)?.status,"历史状态待核"))]);
   }
  }
  const memo=comparisons.map(([label,base])=>{
   const comparable=[4,1,2,3,0,5].filter(i=>selected.includes(i)&&diff(cur[keys[i]],base[keys[i]])!==null);
   if(!comparable.length)return label+"缺少可比的业绩数据。";
   return comparable.slice(0,2).map(i=>{
    const k=keys[i],v=diff(cur[k],base[k]);
    return labels[i]+" "+label+(v===0?"持平":(v>0?"上升 ":"下降 ")+delta(i,Math.abs(v)).replace(/^\+/,""));
   }).join("，")+"。";
  }).join("");
  const basis=src(root,"运营管理","基金业绩","基金业绩底稿");
  const headline=selected.includes(0)&&amount(cur[keys[0]])!=null?"截至 "+review.cut+"，基金累计投资成本为 "+measured(cur[keys[0]],0)+"。":"";
  const coverage=projects.length?"季末关联 "+projects.length+" 个项目，其中 "+fin.length+" 个项目的季报已纳入分析"+(projects.length>fin.length?"，另有 "+(projects.length-fin.length)+" 个项目需核对报送情况":"")+"。":"尚无可核对的关联项目。";
  let body=cover("基金经营季报",root,qname(q),sample,"内部分析草稿")+
   '<h2>01　经营摘要</h2><div class="qr-call">'+headline+memo+coverage+"本季新增风险记录 "+risks.length+" 条。"+(signals[0]||"")+'</div><div class="qr-grid">'+kpis+'</div>'+
   '<h2>02　业绩变化与核对</h2>'+chart+'<p>'+basis+'　·　以下为业绩表登记值，流水复算结果单独列示。</p>'+table(["报告期",...selected.map(j=>labels[j])],history.map((r,i)=>[ticks[i],...selected.map(j=>metric(r,j,q-span+1+i))]))+
   '<p class="qr-note">累计回款与向投资人分配的金额分开核算。缺少逐笔估值、费用和现金流勾稽时，不将业绩变化归因于某家企业。</p>'+
   fundReturns.html(d,root,q,index,src,cur,exporting?null:(v,i)=>btn(v,"qr-trace",q+"/"+i,"link"))+attribution+fundReturns.positionHtml(d,root,fundReturns.end(q-1),review.cut,src)+'<h2>03　企业经营与风险</h2><p>季末关联项目中有 '+fin.length+' / '+projects.length+' 个项目的本季财报符合统计口径。金额单位为万元，按原币展示。</p>'+(fin.length?table(["企业","币种","累计营收","同比","累计净利润","同比"],fin):'<p>本季无符合统计口径的财报，未计算经营指标。详见复核清单。</p>')+signals.slice(1).map(s=>'<p>'+s+'</p>').join("")+
   '<p class="qr-note">同比采用上年同季累计值。缺报、币种不一致、上年基数非正或版本不唯一时不计算。风险按发生日期筛选，处置状态按季末已生效的整改记录还原。</p>'+(risks.length?table(["企业","发生日期","级别","风险内容","季末状态"],risks):'<p>按发生日期核对 '+projects.length+' 个项目的风险台账，本季度新增登记 0 条。</p>')+(q<now.getFullYear()*4+Math.floor(now.getMonth()/3)?revenueWatch(d,projects,q):"")+
   '<h2>04　当前持有关系与投资底稿</h2><p class="qr-note">截至 '+review.cut+'，按持有期登记筛选，未填生效日期的关系列入复核清单。折算金额为上级累计权益乘本层已投或实缴金额，各层不可直接累加。名称、行业取当前档案。</p>'+concentrate+summary+detail+
   '<h2>05　复核清单</h2>'+[...new Set([...notes,...review.issues,...(review.gap!=null&&Math.abs(review.gap)>0.00005?["未解释损益差额 "+review.gap.toFixed(4)+" 万元，请核对归因明细。"]:[]),...(review.parts.some(([,v])=>v==null)?["存在未填报的损益因素，不能视为零。"]:[]),...issues.map(x=>"投资关系待核对 · "+x),...(!Object.keys(cur).length?["缺少唯一的当季基金业绩底稿，请补齐或核对。"]:[]),"签发前核对季末持仓、估值依据、费用与分配流水。"])].map(x=>'<p>□　'+esc(x)+'</p>').join("")+'<div class="qr-foot">内部复核使用　·　'+qname(q)+'　/　'+esc(root.基金名称)+'</div></div>';
  function customChapter(c){
   const text=c.note.replace(/\{(基金|季度|项目数|已报项目数|待核项目数|新增风险数|经营概述|(?:上季|去年同期|环比变动|同比变动|环比点评|同比点评)?(?:累计投资成本|累计回款|净 IRR|DPI|TVPI|MOIC))\}/g,(_,k)=>{
    if(k==="基金")return root.基金名称;
    if(k==="季度")return qname(q);
    if(k==="项目数")return String(projects.length);
    if(k==="已报项目数")return String(fin.length);
    if(k==="待核项目数")return String(projects.length-fin.length);
    if(k==="新增风险数")return String(risks.length);
    if(k==="经营概述")return memo+"季末关联项目 "+projects.length+" 个，有唯一季报 "+fin.length+" 个，本季新增风险记录 "+risks.length+" 条。";
    const i=labels.findIndex(m=>k.endsWith(m)),field=keys[i];
    const period=k.slice(0,-labels[i].length);
    const ref=period==="去年同期"||period==="同比变动"||period==="同比点评"?yearBase:period?prev:cur;
    if(period.endsWith("点评")){
     const change=diff(cur[field],ref[field]),base=period==="环比点评"?"上季":"上年同期";
     if(change==null)return "缺少与"+base+"可比的数据";
     if(!change)return "与"+base+"持平";
     const magnitude=+Math.abs(change).toFixed(2)===0?"不足 0.01":fmt(Math.abs(change));
     return "较"+base+(change>0?"增加 ":"减少 ")+magnitude+(i>=2&&i<5?" 个百分点":unit(i));
    }
    if(period.endsWith("变动"))return delta(i,diff(cur[field],ref[field]));
    return amount(ref[field])==null?"暂无数据":fmt(ref[field])+unit(i);
   });
   let html='<h2>'+esc(c.title)+'</h2>'+(text?'<p style="white-space:pre-wrap">'+esc(text)+'</p>':"");
   if(c.source==="文字说明")return html;
   if(c.source==="基金业绩"){
    const ids=c.metrics.map(m=>labels.indexOf(m)),lines=ids.map(i=>series(keys[i],labels[i]));
    const suffix=unit(ids[0]).trim();
    if(c.style==="折线图")html+=reportCharts.trend(c.title,ticks,lines,suffix);
    if(c.style==="条形图")html+=reportCharts.bars(c.title,ticks,lines[0].values,suffix);
    return html+table(["季度",...ids.map(i=>labels[i]+"（"+unit(i).trim()+"）")],history.map((r,i)=>[ticks[i],...ids.map(j=>metric(r,j,q-span+1+i,false))]))+
     '<p class="qr-note">来源 · 基金业绩，按报告季度向前取 '+span+' 季。缺少记录、版本冲突或未填指标均显示为 —。</p>';
   }
   const values=[],costMode=c.source.endsWith("穿透成本"),industry=c.source==="行业穿透成本";
   let omitted=0;
   if(costMode){
    const grouped=new Map();
    for(const company of companies){
     if(company.exposure==null||company.paths.some(x=>x.exposure==null)){omitted++;continue}
     const label=industry?company.p.清科行业||"未分类":company.p.企业全称||company.p.项目名称||"未命名";
     if(industry)grouped.set(label,(grouped.get(label)||0)+company.exposure);
     else values.push([label,company.exposure]);
    }
    if(industry)values.push(...grouped);
   }else{
    for(const p of projects){
     const records=at(p,q),v=records[0];
     if(records.length!==1||v.币种!=="人民币"){omitted++;continue}
     const revenue=amount(v.本年累计营业收入),profit=amount(v.本年累计净利润);
     const value=c.source==="企业累计营收"?revenue:c.source==="企业累计净利润"?profit:revenue>0&&profit!=null?profit/revenue*100:null;
     if(!Number.isFinite(value)){omitted++;continue}
     values.push([p.企业全称||p.项目名称||"未命名",value]);
    }
   }
   values.sort((a,b)=>b[1]-a[1]);
   const suffix=c.source==="企业净利率"?"%":"万元",top=values.slice(0,10);
   if(c.style==="条形图"&&top.length)html+=reportCharts.bars(c.title,top.map(x=>x[0]),top.map(x=>x[1]),suffix);
   html+='<p class="qr-note">'+esc((costMode?"来源 · 季末穿透持仓，按企业合并路径，行业取当前档案。路径成本不全的企业不列入。":"来源 · 季末关联项目的当季人民币累计财报，按项目档案列示。缺报、多版本及指标无效不列入，净利率要求营收大于零。")+"未列入 "+omitted+" "+(costMode?"家企业":"个项目")+"。"+(c.style==="条形图"&&values.length>10?"图示前十，表列全部。":""))+'</p>';
   return html+(values.length?table([industry?"行业":costMode?"企业":"项目",c.source+"（"+suffix+"）"],values.map(([name,v])=>[esc(name),fmt(v)])):"<p>暂无符合口径的数据。</p>");
  }
  body=reportStudio.format(body,(cfg.blocks||[]).map(c=>({slot:c.slot,html:customChapter(c)})));
  if(exporting)return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(root.基金名称)+" · "+qname(q)+'</title><style>body{margin:4% auto;width:94%}'+css+'</style>'+body+'</html>';
  return controls(options)+reportStudio.tools()+panel('<style>'+css+'</style>'+body,"iv-paper");
 }
 return {render,title,index,sampleData,css,audit,trace,revenueWatch,cover};
})();
