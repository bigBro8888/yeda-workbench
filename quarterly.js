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
 const css=reportCharts.css+`
 .qr{font:14px/1.65 "Microsoft YaHei",sans-serif;color:#192f48;max-width:1080px;margin:auto}
 .qr .qr-cover{background:#112e4e;color:white;padding:28px 32px;border-radius:10px;border-left:6px solid #2bbaa8;print-color-adjust:exact}
 .qr .qr-cover small,.qr .qr-cover p{color:#bbd9ed;margin:0;letter-spacing:.6px}
 .qr .qr-cover h1{font-size:28px;margin:12px 0 4px;color:white}
 .qr .qr-cover b{color:#75ead4}
 .qr .qr-call{background:#edf6fa;border-left:3px solid #278776;padding:13px 18px;margin:16px 0;color:#204b60}
 .qr h2{margin:24px 0 12px;color:#163a60;font-size:17px;break-after:avoid}
 .qr .qr-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
 .qr .qr-kpi{border:1px solid #dde6ef;border-radius:8px;padding:12px 16px;color:#607084;break-inside:avoid}
 .qr .qr-kpi b{display:block;font-size:23px;color:#132f52}
 .qr .qr-kpi small{font-size:12px}
 .qr .qr-row{display:grid;grid-template-columns:86px 1fr 72px;align-items:center;gap:10px;margin:9px 0;font-size:13px}
 .qr .qr-track{background:#ebf1f6;border-radius:3px}
 .qr .qr-row i{display:block;height:12px;background:#6891e5;border-radius:3px;print-color-adjust:exact}
 .qr .qr-row:last-child i{background:#139888}
 .qr .qr-row b{text-align:right}
 .qr .qr-chart{padding:12px 16px;border:1px solid #dfe7ef;border-radius:8px;break-inside:avoid}
 .qr .qr-chart p{margin:0 0 9px}
 .qr .qr-chart,.qr .qr-cover,.qr .qr-call{break-inside:avoid}
 .qr .qr-note{color:#65778c;font-size:12px}
 .qr .tablewrap{overflow:auto;margin:10px 0}
 .qr table{border-collapse:collapse;width:100%;font-size:13px}
 .qr td,.qr th{border:1px solid #dde6ef;padding:9px;text-align:left}
 .qr th{background:#eff4f8}.qr tr{break-inside:avoid}
 .qr .qr-foot{padding:14px 0;color:#5d7084;border-top:1px solid #dce4eb}
 @media(max-width:670px){.qr .qr-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.qr .qr-cover{padding:15px}.qr .qr-cover h1{font-size:21px}.qr .qr-kpi{padding:8px}.qr .qr-kpi b{font-size:18px}.qr .qr-chart{padding:8px}.qr .qr-row{grid-template-columns:74px 1fr 52px;gap:4px}.qr table{min-width:470px}}
 @media print{.qr .tablewrap{overflow:visible}.qr table{min-width:0;table-layout:fixed}.qr td,.qr th{overflow-wrap:anywhere;padding:5px;font-size:10px}.qr .qr-grid{grid-template-columns:repeat(3,1fr)}}
 `;
 const units=i=>i<2?" 万元":i===5?" 倍":"%";
 const precise=v=>amount(v)==null?"—":Number(v).toLocaleString("zh-CN",{maximumFractionDigits:6});
 const measured=(v,i)=>amount(v)==null?"—":precise(v)+units(i);
 const sourceRows=(n,q)=>(n.基金业绩||[]).filter(r=>index(r.基金季度)===q);
 function audit(d,root,q,i,sample=false){
  const n=d.notes[root.id]||{},k=keys[i],rows=sourceRows(n,q);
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
  const rule=["项目投资成本沿用业绩登记值，投资人实缴与项目投资成本口径不同。","项目回款沿用业绩登记值，基金向投资人的分配不等于项目回款。","净 IRR 按实际日期年化，实缴为负，分配和期末净资产为正，以 365 天为一年求净现值为零的收益率。","DPI = 累计分配 ÷ 累计实缴 × 100%","TVPI =（累计分配 + 期末净资产）÷ 累计实缴 × 100%","MOIC 沿用业绩登记的投资倍数，未用基金净资产或 TVPI 替代。"][i];
  html+='<p class="qr-rule">'+rule+'</p>';
  if(i<2||i===5)return html+'<p>此项仅核对原始登记与季度变化，尚无独立复算值。</p></div>';
  const a=fundReturns.analyze(d,root,q,index),v=[a.irr,a.dpi,a.tvpi][i-2];
  const difference=v==null||actual==null?"—":precise(v-actual)+" 个百分点";
  html+=table(["截至","业绩登记","按流水复算","复算减登记"],[[a.cut,measured(actual,i),measured(v,i),difference]])+
   '<p>累计实缴 '+measured(a.capital,0)+'　累计分配 '+measured(a.paid,0)+(i===3?"":"　期末净资产 "+measured(a.close,0))+'</p>';
  if(v==null)html+=a.issues.filter(t=>!t.includes("期初")&&(i!==3||!t.includes("期末净资产"))).map(t=>'<p class="qr-alert">'+esc(t)+'</p>').join("");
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
  return html+"</div>";
 }
 let context=null;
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
   cashAudit.inspect(x);
   $("#dialogForm footer").insertAdjacentHTML("afterbegin",btn("返回指标核对","qr-trace",context.key,"link"));
   return;
  }
  const [q,i]=v.split("/").map(Number);
  context.key=v;
  modal(labels[i]+" · 指标追溯",audit(d,root,q,i,sample));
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
  companies=historical.companies;
  issues=historical.issues;
  projects=[...new Set(companies.flatMap(c=>[...c.projects]))];
  const percent=n=>n==null?"—":(n*100).toLocaleString("zh-CN",{maximumFractionDigits:6})+"%";
  summary=table(["底层企业","路径数","合计权益","穿透成本（万元）","行业"],companies.map(c=>[esc(c.p.企业全称||c.p.项目名称),c.paths.length,percent(c.total),fmt(c.exposure),esc(c.p.清科行业||"—")]));
  detail=table(["季末持有路径","本层比例","穿透比例","折算金额（万元）","依据"],historical.rows.map(x=>[esc(x.names.join(" → ")),percent(x.part),percent(x.total),fmt(x.exposure),esc(x.warning||(x.approx?"含实缴估算":x.part==null?"比例缺失":"登记"))]));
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
    if(+m[1]*4+Math.floor((+m[2]-1)/3)===q)risks.push([src(p,"投后管理","重大风险事项",label),esc(n.发生日期),esc(n.风险级别),esc(n.风险内容),esc(first(intakeCore.riskState(n)))]);
   }
  }
  const memo=comparisons.map(([label,base])=>{
   const comparable=[4,1,2,3,0,5].filter(i=>selected.includes(i)&&diff(cur[keys[i]],base[keys[i]])!==null);
   if(!comparable.length)return label+"缺少可比的业绩数据。";
   return comparable.slice(0,2).map(i=>{
    const k=keys[i],v=diff(cur[k],base[k]);
    return labels[i]+label+(v===0?"持平":"变化 "+delta(i,v));
   }).join("，")+"。";
  }).join("");
  const basis=src(root,"运营管理","基金业绩","基金业绩底稿");
  let body='<div class="iv-doc qr"><div class="qr-cover"><small>业达投资云　/　'+(sample?"独立模拟数据 · 非真实业绩":"内部分析草稿")+'</small><h1>'+esc(root.基金名称)+'</h1><p><b>'+qname(q)+'</b>　基金经营季报　·　生成于 '+day()+'</p></div>'+
   '<h2>01　经营摘要</h2><div class="qr-call">'+memo+'本季新增风险记录 '+risks.length+' 条。季末关联项目中，'+fin.length+' / '+projects.length+' 个项目具备唯一季报。'+(signals[0]||"")+'</div><div class="qr-grid">'+kpis+'</div>'+
   '<h2>02　业绩变化与核对</h2>'+chart+'<p>'+basis+'　·　以下为业绩表登记值，流水复算结果单独列示。</p>'+table(["报告期",...selected.map(j=>labels[j])],history.map((r,i)=>[ticks[i],...selected.map(j=>metric(r,j,q-span+1+i))]))+
   '<p class="qr-note">累计回款与向投资人分配的金额分开核算。缺少逐笔估值、费用和现金流勾稽时，不将业绩变化归因于某家企业。</p>'+
   fundReturns.html(d,root,q,index,src,cur)+attribution+fundReturns.positionHtml(d,root,fundReturns.end(q-1),review.cut,src)+'<h2>03　企业经营与风险</h2><p>季末关联项目中有 '+fin.length+' / '+projects.length+' 个项目具备唯一的本季财报。金额单位为万元，按原币展示。</p>'+table(["企业","币种","累计营收","同比","累计净利润","同比"],fin)+signals.slice(1).map(s=>'<p>'+s+'</p>').join("")+
   '<p class="qr-note">同比采用上年同季累计值。缺报、币种不一致、上年基数非正或版本不唯一时不计算。风险按发生日期筛选，处置状态为当前记录。</p>'+table(["企业","发生日期","级别","风险内容","当前状态"],risks)+(q<now.getFullYear()*4+Math.floor(now.getMonth()/3)?revenueWatch(d,projects,q):"")+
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
 return {render,title,index,sampleData,css,audit,revenueWatch};
})();
