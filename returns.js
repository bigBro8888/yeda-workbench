"use strict";
// The investor perspective uses only actual contributions and distributions.
const fundReturns=(()=>{
 const num=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)?null:+v;
 const fmt=v=>v==null?"—":v.toLocaleString("zh-CN",{maximumFractionDigits:4});
 const end=q=>new Date(Date.UTC(Math.floor(q/4),(q%4+1)*3,0)).toISOString().slice(0,10);
 const nav="期末净资产（万元）";
 const factors=["估值损益","已实现损益","利息及其他收入","汇兑损益","费用及税金"];
 const field=k=>k+"（万元）";
 function xirr(flows){
  const days=new Map();
  for(const [date,v] of flows)days.set(date,(days.get(date)||0)+v);
  const series=[...days].filter(([,v])=>v!==0).sort(([a],[b])=>a.localeCompare(b));
  if(series.length<2||series[0][1]>=0||series.at(-1)[1]<=0)return null;
  // Multiple sign changes may produce competing roots. Leave these for review.
  if(series.some(([,v],i)=>i&&v<0&&series[i-1][1]>0))return null;
  const first=Date.parse(series[0][0]);
  const f=r=>series.reduce((s,[date,v])=>s+v*Math.exp(-r*((Date.parse(date)-first)/31536000000)),0);
  let lo=-15,hi=15;
  if(!(f(lo)>0&&f(hi)<0))return null;
  for(let i=0;i<100;i++){const mid=(lo+hi)/2;if(f(mid)>0)lo=mid;else hi=mid}
  return Math.expm1((lo+hi)/2)*100;
 }
 function analyze(d,root,q,index){
  const n=d.notes[root.id]||{},cut=end(q),last=end(q-1),issues=[],seen=new Set(),flows=[],rejected=[];
  let bad=false;
  for(const [position,r] of (n.现金流||[]).entries()){
   const reject=reason=>{bad=true;rejected.push({position,reason})};
   if(!["缴款通知","基金分配"].includes(r.业务类型)){
    if(!["项目回款","基金管理费","注资缴款","其他"].includes(r.业务类型)&&(!r.发生时间||r.发生时间<=cut))reject("业务类型无法识别");
    continue;
   }
   const date=r.发生时间,v=num(r["发生金额（万元）"]),key=r.receiptId||r.id;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date){reject("日期无效");continue}
   if(date>cut)continue;
   const incoming=r.业务类型==="缴款通知";
   if(!key||seen.has(key)||!(v>0)||r.类型!==(incoming?"收款":"付款")){
    reject(!key?"缺少流水标识":seen.has(key)?"重复流水或回单":!(v>0)?"金额无效":"收付方向不符");continue
   }
   seen.add(key);flows.push({position,date,value:incoming?-v:v,ref:r.备注||key,type:r.业务类型});
  }
  flows.sort((a,b)=>a.date.localeCompare(b.date));
  const valuation=i=>(n.基金估值||[]).filter(x=>index(x.定期估值季度)===i);
  const a=valuation(q),b=valuation(q-1),cur=a.length===1?a[0]:{},prev=b.length===1?b[0]:{};
  const close=num(cur[nav]),open=num(prev[nav]);
  if(close==null||close<0)issues.push("缺少唯一且有效的期末净资产，无法计算 TVPI 和净 IRR。RVPI 也需要有效净资产。");
  if(bad)issues.push("存在未识别业务类型、重复流水、日期异常、金额或方向错误，暂停计算。");
  const sum=(inflow,period=false)=>flows.filter(x=>(x.value<0)===inflow&&(!period||x.date>last)).reduce((s,x)=>s+Math.abs(x.value),0);
  const capital=sum(true),paid=sum(false),valid=capital>0&&!bad;
  if(!capital)issues.push("缺少已确认的投资人实缴流水。");
  const ok=valid&&close!==null&&close>=0;
  const irr=ok?xirr([...flows.map(x=>[x.date,x.value]),[cut,close]]):null;
  if(ok&&irr===null)issues.push("现金流日期或符号分布不足以确认唯一年化收益率。");
  const rounded=v=>Number(v.toFixed(6))||0;
  const delta=ok&&open!==null&&open>=0?rounded(close-open-sum(true,true)+sum(false,true)):null;
  if(open==null||open<0)issues.push("缺少唯一且有效的期初净资产，无法核对本季净损益。");
  const parts=factors.map(k=>[k,num(cur[field(k)])]);
  const known=parts.reduce((s,[k,v])=>s+(k==="费用及税金"?-1:1)*(v??0),0);
  return {cut,open,close,capital:valid?capital:null,paid:valid?paid:null,dpi:valid?paid/capital*100:null,tvpi:ok?(paid+close)/capital*100:null,rvpi:ok?close/capital*100:null,irr,flows,rejected,issues,parts,delta,gap:delta===null?null:rounded(delta-known),inflow:bad?null:sum(true,true),outflow:bad?null:sum(false,true)};
 }
 function html(d,root,q,index,src,cur,link=null){
  const a=analyze(d,root,q,index),percent=v=>v==null?"—":fmt(v)+"%";
  const dif=(v,b)=>v==null||num(b)===null?"—":fmt(v-num(b))+" 个百分点";
  const metrics=[["净 IRR",a.irr,"Net-IRR（%）"],["DPI",a.dpi,"DPI（%）"],["RVPI",a.rvpi,"RVPI（%）"],["TVPI",a.tvpi,"TVPI（%）"]];
  return '<h2>现金流复算与损益归因</h2><p>截至 '+a.cut+'，累计实缴 '+fmt(a.capital)+' 万元，向投资人分配 '+fmt(a.paid)+' 万元，期末净资产 '+fmt(a.close)+' 万元。</p>'+
   table(["指标","按流水复算","业绩登记","差异"],metrics.map(([k,v,key],j)=>[k,...[percent(v),percent(num(cur[key])),dif(v,cur[key])].map(t=>link?link(t,[2,3,6,4][j]):t)]))+
   '<p class="qr-note">以投资人视角复算。实缴为负，分配和期末净资产为正，按实际日期年化（365 天）。只计入现金流中业务类型为缴款通知、基金分配的记录，项目回款不作分配。多次正负转换时不自动选根。MOIC 沿用登记值。</p>'+
   a.issues.map(x=>'<p>待核对 · '+x+'</p>').join("")+
   table(["期初净资产","本季实缴","本季分配","期末净资产","本季净损益"],[[a.open,a.inflow,a.outflow,a.close,a.delta].map(fmt)])+
   table(["项目","登记金额（万元）"],[...a.parts.map(([k,v])=>[k,fmt(v)]),["未解释差额",fmt(a.gap)]])+
   '<p class="qr-note">净损益等于期末减期初，再扣除实缴并加回分配。费用及税金按正数扣减，其余按有符号金额计算。未解释差额保留在复核清单，空白因素不作已核实零值。仅适用于无其他资本变动的同币种口径。</p>'+
   '<p>'+src(root,"运营管理","基金估值","估值及归因底稿")+'　'+src(root,"运营管理","现金流","现金流底稿")+'</p>'+
   table(["发生日期","业务","投资人视角（万元）","依据"],a.flows.map(f=>[esc(f.date),esc(f.type),fmt(f.value),esc(f.ref)]));
 }
 function sample(d){
  const n=d.notes[d.自管基金[0].id];
  n.现金流=[["2025-06-30",700],["2026-03-12",-10],["2026-06-20",-15],["2026-09-17",-15]].map(([date,v],i)=>({id:"demo-"+i,发生时间:date,业务类型:v>0?"缴款通知":"基金分配",类型:v>0?"收款":"付款","发生金额（万元）":Math.abs(v),备注:"模拟回单 "+(i+1)}));
  n.基金估值=[["2025Q4",728],["2026Q1",746],["2026Q2",766],["2026Q3",737]].map(([k,v])=>({定期估值季度:k,[nav]:v}));
  factors.forEach((k,i)=>n.基金估值[3][field(k)]=[-18,6,1,0,3][i]);
 }
 // Each valuation belongs to the fund that actually holds the project.
 function contributions(d,root,start,cut){
  const comparison=investor.compare(d,root,start,cut);
  const key=x=>JSON.stringify(x.chain.map(r=>r.id));
  function snapshot(result,date){
   const points=new Map();
   for(const c of result.companies)for(const x of c.paths){
    const records=(d.notes[x.r.id]?.项目持仓估值||[]).filter(n=>n.关联档案===x.t.id&&n.估值基准日===date);
    const v=records.length===1?records[0]:null;
    const fair=num(v?.["未退出部分公允价值（万元）"]),received=num(v?.["累计回收金额（万元）"]);
    const reason=records.length>1?"估值重复":!v?"缺少同日估值":!String(v.估值依据||"").trim()?"缺少估值依据":
     fair==null||received==null||fair<0||received<0?"估值或回收不完整":x.exposure==null?"缺少成本或上级权益":x.estimatedCost?"上级权益为估算值":"";
    const item={x,date,v,reason,fair,received,cost:x.cumulative*x.share,gain:null};
    if(!reason)item.gain=(fair+received)*x.share-item.cost;
    points.set(key(x),item);
   }
   return points;
  }
  const before=snapshot(comparison.before,start),after=snapshot(comparison.after,cut),rows=[];
  for(const id of new Set([...before.keys(),...after.keys()])){
   const a=before.get(id),b=after.get(id),x=(b||a).x;
   let reason=!a?"期初无此路径":!b?"期末无此路径":a.reason?"期初"+a.reason:b.reason?"期末"+b.reason:"";
   if(!reason){
    const continuous=a.x.links.every((n,i)=>n===b.x.links[i]||i===x.links.length-1&&n.失效日期===x.n.生效日期);
    if(!continuous||a.x.share!==b.x.share)reason="持有区间或上级权益变化";
    else if(b.received<a.received)reason="累计回收减少";
    else if(b.cost<a.cost)reason="累计成本减少";
   }
   rows.push({a,b,x,reason,delta:reason?null:b.gain-a.gain});
  }
  const valid=rows.filter(r=>r.delta!==null);
  const sum=valid.length?valid.reduce((s,r)=>s+r.delta,0):null;
  return {rows,sum,covered:valid.length,issues:comparison.issues};
 }
 function positionHtml(d,root,start,cut,src){
  const {rows,sum,covered,issues}=contributions(d,root,start,cut);
  if(!rows.length)return '<p>两期均未找到可核对的项目持仓路径。</p>';
  const money=v=>v==null?"—":(v>0?"+":"")+fmt(v);
  const label=x=>x.names.join(" → ");
  const name=x=>x.t.企业全称||x.t.项目名称;
  const good=rows.filter(r=>r.delta!==null).sort((a,b)=>b.delta-a.delta);
  const leaders=[good[0]?.delta>0?"正贡献最大的是 "+label(good[0].x)+"（"+money(good[0].delta)+" 万元）":"",good.at(-1)?.delta<0?"负贡献最大的是 "+label(good.at(-1).x)+"（"+money(good.at(-1).delta)+" 万元）":""].filter(Boolean);
  const totals=new Map();
  for(const r of rows){
   const k=investor.entityKey(r.x.t);
   if(!totals.has(k))totals.set(k,{name:name(r.x),known:0,total:0,sum:0});
   const t=totals.get(k);t.total++;
   if(!r.reason){t.known++;t.sum+=r.delta}
  }
  return '<h3>项目收益贡献 · '+esc(start)+' 至 '+esc(cut)+'</h3><p class="qr-call">可比路径 '+covered+' / '+rows.length+'，已核对路径贡献合计 '+money(sum)+' 万元。'+esc(leaders.join("。"))+(leaders.length?"。":"")+'</p>'+
   '<p class="qr-note">累计毛损益 =（持仓公允价值 + 累计回收 − 累计已投）× 上级累计权益。本期贡献为折算后的估值变化加新增回收、减新增成本。仅采用直接持有基金在两个基准日的估值，未扣管理费、税费及其他基金层费用。未覆盖的路径不按零计算，结果不等同于基金净损益。</p>'+
   table(["企业","可比路径","本期贡献（万元）"],[...totals.values()].map(t=>[esc(t.name),t.known+" / "+t.total,t.known===t.total?money(t.sum):"待核对"]))+
   table(["投资路径","期初毛损益","期末毛损益","估值变化","新增回收","新增成本","本期贡献","复核"],rows.map(r=>[esc(label(r.x)),money(r.a?.gain),money(r.b?.gain),r.reason?"—":money((r.b.fair-r.a.fair)*r.x.share),r.reason?"—":money((r.b.received-r.a.received)*r.x.share),r.reason?"—":money(r.b.cost-r.a.cost),money(r.delta),esc(r.reason||"可比")+" "+src(r.x.r,"基金投资情况","项目持仓估值","估值底稿")]))+
   '<p>持仓底稿 · 估值、回收和已投为直接持有基金的原始金额，单位为万元。</p>'+
   table(["出资基金 / 项目","基准日","公允价值","累计回收","累计已投","上级权益","估值依据"],rows.flatMap(r=>[r.a,r.b].filter(Boolean).map(({x,v,fair,received,date})=>[esc(x.names.slice(-2).join(" / ")),esc(date),fmt(fair),fmt(received),fmt(x.cumulative),x.share==null?"—":fmt(x.share*100)+"%"+(x.estimatedCost?"（估算）":""),esc(v?.估值依据||"—")])) )+
   (issues.length?'<p class="qr-note">关系复核 · '+issues.map(esc).join("、")+'</p>':"");
 }
 return {analyze,xirr,html,sample,contributions,positionHtml,end};
})();
