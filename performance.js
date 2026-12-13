"use strict";
const performanceDesk=(()=>{
 const label=i=>strategyMath.label(i);
 const fmt=v=>Number.isFinite(v)?v.toLocaleString("zh-CN",{maximumFractionDigits:6}):"—";
 const percent=v=>fmt(v)+(Number.isFinite(v)?"%":"");
 const fName=f=>f.基金简称||f.基金名称;
 const action=(text,ids,q,i)=>btn(text,"perf-proof",JSON.stringify([ids,q,i]),"link");
 const source=(text,f,q,i)=>action(text,f.id,q,i);
 const metrics=[["净 IRR",2,"irr"],["DPI",3,"dpi"],["RVPI",6,"rvpi"],["TVPI",4,"tvpi"],["MOIC",5,"moic"]];
 function quarters(n){
  const ix=quarterly.index;
  const dates=[...(n.基金业绩||[]).map(x=>ix(x.基金季度)),...(n.基金估值||[]).map(x=>ix(x.定期估值季度))];
  return [...new Set(dates.filter(q=>q!=null))].sort((x,y)=>y-x);
 }
 function panelFor(f){
  const n=db.notes[f.id]||{},qs=quarters(n);
  if(!qs.length)return panel('<h3>业绩核对</h3><p class="cp-note">请登记业绩季度或季末估值后复算。无法据实缴规模推算投资人实际出资日期。</p>');
  const pick='<label>核对季度 <select id="pf-quarter">'+qs.map(q=>'<option value="'+q+'">'+label(q)+'</option>').join("")+'</select></label>';
  return panel('<div class="bar"><h3>收益与净资产核对</h3>'+pick+'</div><div id="pf-proof">'+detail(f,qs[0])+'</div>',"cp-book pf-book");
 }
 function detail(f,q){
  const n=db.notes[f.id],a=fundReturns.analyze(db,f,q,quarterly.index),rows=(n.基金业绩||[]).filter(x=>quarterly.index(x.基金季度)===q);
  const moic=rows.length===1?strategyMath.val(rows[0].MOIC):null;
  const tips=a.issues.slice();
  if(moic==null)tips.push(rows.length>1?"同季存在多份业绩，无法确定 MOIC。":"缺少当季有效的 MOIC 登记值。");
  const kpis=metrics.map(([name,i,k])=>{
   const v=i===5?fmt(moic)+(moic==null?"":"×"):percent(a[k]);
   return '<div><small>'+name+(i===5?" · 登记":"")+'</small><strong>'+source(v,f,q,i)+'</strong></div>';
  }).join("");
  const causes=[...a.parts.map(([k,v])=>[k,k==="费用及税金"&&v!=null?-v:v]),["未解释差额",a.gap]];
  const max=Math.max(1,...causes.map(x=>Math.abs(x[1]||0)));
  const bars=causes.map(([k,v])=>'<div class="pf-bar"><span>'+k+'</span><i><em class="'+(v<0?"pf-minus":"")+'" style="width:'+Math.abs(v||0)*50/max+'%"></em></i>'+source(v==null?"待补":fmt(v),f,q,4)+'</div>').join("");
  if(a.gap!=null&&Math.abs(a.gap)>=0.0000005)tips.push("净损益与已登记因素相差 "+fmt(a.gap)+" 万元，请核对估值底稿。");
  if(a.parts.some(x=>x[1]==null))tips.push("归因字段未填齐，差额仅与已填项目比较。");
  return '<p class="cp-note">截至 '+a.cut+'，按投资人现金流复算。点击数字查看计算口径、估值、管理费和原始回单。</p><div class="cp-totals">'+kpis+'</div>'+
   '<div class="pf-split"><div><h3>净资产变动 · 万元</h3>'+
   [["期初净资产",a.open],["加　本季实缴",a.inflow],["减　本季分配",a.outflow],["加　本季净损益",a.delta],["期末净资产",a.close]].map(([t,v])=>'<div class="pf-row">'+t+source(fmt(v),f,q,4)+'</div>').join("")+
   '</div><div><h3>本季损益归因 · 万元</h3>'+bars+'</div></div>'+
   (tips.length?'<p class="cp-note pf-alert">'+tips.map(esc).join("<br>")+'</p>':"");
 }
 function group(fs,q,i){
  const a=strategyMath.portfolio(db,fs,q),ids=fs.map(f=>f.id),tips=[...a.issues];
  if(a.irr==null)tips.push("组合净 IRR 待核对。请核实各基金净资产、实缴日期和现金流变号次数。");
  const rows=a.rows.map(x=>{
   if(a.roots.includes(x))tips.push(...x.issues.map(m=>fName(x.f)+" · "+m));
   return [esc(fName(x.f)),a.roots.includes(x)?"纳入":a.pending.includes(x)?"未成立":"下级剔除",fmt(x.capital),fmt(x.paid),fmt(x.close),btn("核对底稿","perf-nested",JSON.stringify([x.f.id,q,i]),"link")];
  });
  modal("组合收益底稿 · "+label(q),'<p class="cp-note">本期按上层基金合并，同一组合中的下级基金整支剔除。金额单位为万元。净 IRR 使用合并后的实际日期现金流及季末净资产，按 365 天年化。</p>'+
   table(["累计实缴","累计分配","净资产","净 IRR","DPI","TVPI"],[[fmt(a.capital),fmt(a.paid),fmt(a.nav),percent(a.irr),a.dpi==null?"—":fmt(a.dpi)+"×",a.tvpi==null?"—":fmt(a.tvpi)+"×"]])+
   '<p class="cp-note">DPI = 累计分配 ÷ 实缴。TVPI =（累计分配 + 净资产）÷ 实缴。点击基金底稿查证。</p>'+
   table(["基金","纳入范围","实缴","分配","净资产","操作"],rows)+
   tips.map(t=>'<p class="cp-note">'+esc(t)+'</p>').join(""));
  $("#dialogForm").dataset.groupTrace=JSON.stringify([ids,q,i]);
 }
 document.addEventListener("change",e=>{
  if(e.target.id==="pf-quarter")$("#pf-proof").innerHTML=detail(allFunds().find(f=>f.id===rid),Number(e.target.value));
 });
 document.addEventListener("click",e=>{
  const el=e.target.closest('[data-a="perf-proof"],[data-a="perf-nested"]');
  if(!el||scopedReader())return;
  const [ids,q,i]=JSON.parse(el.dataset.v);
  if(Array.isArray(ids))return group(allFunds().filter(f=>ids.includes(f.id)),q,i);
  const f=allFunds().find(x=>x.id===ids);
  if(!f)return notice("请刷新基金档案");
  const back=el.dataset.a==="perf-nested"?btn("返回组合底稿","perf-proof",el.form.dataset.groupTrace,"link"):"";
  quarterly.trace(f,q,i,back);
 });
 return {panelFor,action,source};
})();
