"use strict";
const reportSections=(()=>{
 const lp="LP 运营报告",memo="文字说明";
 const portfolio=["行业穿透成本","企业穿透成本","区域穿透成本"];
 const risk=["未关闭风险分级","整改进度分布"];
 const claims=["按地区认定返投","按项目认定返投"];
 const annual=["年度营业收入","年度净利润","年度净利率"];
 const single=["季度营收与利润","季度净利率","持仓估值变化"];
 const library={
  [lp]:["季度实缴与分配","累计实缴与分配"],
  "投资决策报告":[...single,...risk,memo],"项目退出分析报告":[...single,...risk,memo],
  "国资返投报告":[...claims,memo],"年度投资白皮书":[...annual,...portfolio,...claims,memo],
  "领导汇报材料":[...portfolio,...risk,...claims,memo],
  "母基金穿透报告":[...portfolio,...risk,memo],"投资组合分析报告":[...portfolio,...risk,memo],
  "基金投资报告":[...portfolio,...risk,"报表营收与利润",memo],
  "投后风险报告":[...risk,"报表营收与利润",memo]
 };
 const timeline=source=>[...single,...library[lp]].includes(source);
 const styles=source=>source===memo?["文字"]:timeline(source)?["折线图","数据表"]:["条形图","数据表"];
 const num=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)?null:+v;
 const fmt=v=>v==null?"—":v.toLocaleString("zh-CN",{maximumFractionDigits:6});
 const name=p=>p.企业全称||p.项目名称||"未命名";
 const quarter=i=>Math.floor(i/4)+"Q"+(i%4+1);
 function grouped(rows){
  const map=new Map();
  for(const [label,v] of rows)map.set(label,(map.get(label)||0)+v);
  return [...map];
 }
 function dataset(source,ctx,span){
  let unit="万元",labels=[source],rows=[],note="",axis="类别";
  if(library[lp].includes(source)){
   const {q,flows}=ctx;
   labels=["实缴","分配"];axis="季度";
   const cumulative=source==="累计实缴与分配";
   for(let i=q-span+1;i<=q;i++){
    const bucket=flows.filter(f=>{
     const at=Number(f.发生时间.slice(0,4))*4+Math.floor((Number(f.发生时间.slice(5,7))-1)/3);
     return cumulative?at<=i:at===i;
    });
    rows.push([quarter(i),...["收款","付款"].map(dir=>bucket.length?bucket.filter(f=>f.类型===dir).reduce((s,f)=>s+num(f["发生金额（万元）"]),0):null)]);
   }
   note="仅统计本投资人已匹配的回单流水。"+(cumulative?"自首笔匹配流水累计至各季末。":"按发生季度汇总。")+"无匹配流水显示为 —。";
  }else if(portfolio.includes(source)){
   const {companies}=ctx,known=companies.filter(c=>Number.isFinite(c.exposure));
   rows=known.map(c=>[source==="企业穿透成本"?name(c.p):source==="行业穿透成本"?c.p.清科行业||"未分类":c.p.运营主体所在地||"未填地区",c.exposure]);
   if(source!=="企业穿透成本")rows=grouped(rows);
   note=(ctx.year?ctx.year+" 年末":"当前")+"持仓按企业合并投资路径，分类采用当前档案。未计入成本不完整的企业 "+(companies.length-known.length)+" 家。";
  }else if(risk.includes(source)){
   const {d,projects}=ctx;
   if(ctx.riskCut){
    rows=grouped(source===risk[0]?ctx.progress.filter(t=>t.risk&&t.status!=="已销号").map(t=>[t.level||"未分级",1]):ctx.progress.map(t=>[t.status,1]));
    note="按 "+ctx.riskCut+" 的持仓与整改事件还原，仅列入可追溯的跟踪事项。";
   }else if(source===risk[0]){
    rows=grouped(projects.flatMap(p=>(d.notes[p.id]?.重大风险事项||[]).filter(intakeCore.openRisk).map(r=>[r.风险级别||"未分级",1])));
    note="按当前档案中的未关闭重大风险统计，不受财报期间限制。";
   }else{
    const ids=new Set(projects.map(p=>p.id));
    rows=grouped(intakeCore.riskDetails(d,day(),ids).map(t=>[t.status,1]));
    note="按当前项目整改台账统计，含已销号事项，不受财报期间限制。";
   }
   unit="项";
  }else if(claims.includes(source)){
   const {d,claims:items,year}=ctx;
   rows=grouped(items.filter(c=>num(c.amount)!=null).map(c=>[source===claims[0]?c.region||"未填地区":d.直投项目管理.find(x=>x.id===c.project)?.项目名称||"缺失项目",num(c.amount)]));
   note=(year?year+" 年内":"截至生成日累计")+"已认定返投，按本基金认定凭证汇总。";
  }else if(single.includes(source)){
   const {d,project}=ctx,valuation=source===single[2],groups=new Map();
   axis=valuation?"估值基准日":"报告季度";
   const data=d.notes[project.id]?.[valuation?"项目估值":"财务情况"]||[];
   for(const record of data){
    if(!valuation&&record.报表类型!=="季度报表")continue;
    const k=valuation?record.估值基准日:quarterly.index(record.年度+"年"+record.期间);
    if(valuation?!/^\d{4}-\d\d-\d\d$/.test(k)||!Number.isFinite(Date.parse(k))||new Date(k).toISOString().slice(0,10)!==k:k==null)continue;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(record);
   }
   labels=valuation?["剩余公允价值","已回收金额"]:source===single[0]?["累计营收","累计净利润"]:["净利率"];
   if(source===single[1])unit="%";
   let keys=[...groups.keys()].sort();
   if(!valuation&&keys.length)keys=Array.from({length:span},(_,i)=>Math.max(...keys)-span+1+i);
   for(const k of keys.slice(-span)){
    const list=groups.get(k)||[],v=list.length===1&&(valuation||list[0].币种==="人民币")?list[0]:{};
    const a=num(v.本年累计营业收入),b=num(v.本年累计净利润);
    rows.push([valuation?k:quarter(k),...valuation?[num(v["未退出部分公允价值（万元）"]),num(v["已回收金额（万元）"])]:source===single[0]?[a,b]:[a>0&&b!=null?100*b/a:null]]);
   }
   note=name(project)+" · "+(valuation?"取最近估值基准日，同日多版本留空。":"按季度报表的本年累计值列示，跨年重新累计。缺报、多版本、非人民币留空，净利率要求营收为正。");
  }else if(annual.includes(source)||source==="报表营收与利润"){
   const yearly=annual.includes(source);
   axis="项目";if(!yearly)labels=["营业收入","净利润"];
   if(source===annual[2])unit="%";
   const periods=yearly||ctx.filter?[]:ctx.projects.flatMap(p=>(ctx.d.notes[p.id]?.财务情况||[]).filter(r=>r.报表类型==="季度报表").map(r=>quarterly.index(r.年度+"年"+r.期间)).filter(k=>k!=null));
   const latest=periods.length?Math.max(...periods):null;
   for(const p of ctx.projects){
    const list=(ctx.d.notes[p.id]?.财务情况||[]).filter(r=>yearly?r.报表类型==="年度报表"&&+r.年度===ctx.year:ctx.filter?r.报表期间===ctx.filter:latest!=null&&r.报表类型==="季度报表"&&quarterly.index(r.年度+"年"+r.期间)===latest);
    const r=list.length===1&&list[0].币种==="人民币"?list[0]:{};
    const a=num(r.本年累计营业收入),b=num(r.本年累计净利润);
    rows.push([name(p),...yearly?[source===annual[0]?a:source===annual[1]?b:a>0&&b!=null?b/a*100:null]:[a,b]]);
   }
   note=(yearly?ctx.year+" 年度报表":ctx.filter||(latest==null?"全部期间无有效季度报表":"全部期间取组合最近报告季度 "+quarter(latest)))+"。缺报、多版本、非人民币留空，净利率要求营收为正。";
  }
  if(!timeline(source))rows.sort((a,b)=>(b[1]??-Infinity)-(a[1]??-Infinity));
  return {unit,labels,rows,note,axis};
 }
 function summary(source,data){
  if(!data)return "文字章节未绑定图表数据。";
  const {rows,labels,unit}=data;
  if(!rows.length)return "按本章统计范围，暂无可用记录。";
  const value=n=>n==null?"暂无数据":fmt(n)+unit;
  return labels.map((label,i)=>{
   const valid=rows.filter(r=>Number.isFinite(r[i+1]));
   if(!valid.length)return label+"暂无有效数据。";
   if(timeline(source)){
    const latest=rows.at(-1),previous=rows.at(-2),a=latest[i+1],b=previous?.[i+1];
    const reset=source==="季度营收与利润"&&previous&&latest[0].slice(0,4)!==previous[0].slice(0,4);
    const change=reset?"跨年累计值不作环比":a==null||b==null?"缺少相邻期可比值":a===b?"与前一期持平":"较"+previous[0]+(a>b?"增加":"减少")+fmt(Math.abs(a-b))+(unit==="%"?"个百分点":unit);
    return latest[0]+label+"为"+value(a)+"，"+change+"。";
   }
   const max=valid.reduce((m,r)=>Math.max(m,r[i+1]),-Infinity);
   const leaders=valid.filter(r=>r[i+1]===max);
   const top=leaders.slice(0,3).map(r=>r[0]).join("、")+(leaders.length>3?"等 "+leaders.length+" 个分组":"");
   const total=valid.reduce((s,r)=>s+r[i+1],0);
   const additive=[...risk,...claims,...portfolio].includes(source);
   const extra=additive?"合计"+value(total)+"，":"";
   const gap=valid.length<rows.length?"，另有 "+(rows.length-valid.length)+" 行缺少有效值":"";
   return label+"在表内有效记录中"+extra+(leaders.length>1?"并列最高":"最高")+"为"+top+"（"+value(max)+"）"+gap+"。";
  }).join("");
 }
 function render(kind,c,ctx){
  if(!library[kind]?.includes(c.source)||!styles(c.source).includes(c.style))throw Error("本报告不支持该分析来源或展示方式");
  const title=kind===lp?c.source:c.title||c.source;
  let html='<h2>'+esc(title)+'</h2>';
  const data=c.source===memo?null:dataset(c.source,ctx,c.span);
  if(kind!==lp&&c.note){
   const text=c.note.replace(/\{(基金|期间|项目|图表摘要)\}/g,(_,k)=>k==="图表摘要"?summary(c.source,data):k==="基金"?ctx.root.基金名称:k==="期间"?ctx.period:ctx.project?name(ctx.project):"未指定项目");
   html+='<p style="white-space:pre-wrap">'+esc(text)+'</p>';
  }
  if(c.source===memo)return html;
  const {rows,labels,unit,note,axis}=data;
  if(c.style==="折线图"&&rows.length)html+=reportCharts.trend(title,rows.map(r=>r[0]),labels.map((name,i)=>({name,values:rows.map(r=>r[i+1])})),unit);
  if(c.style==="条形图")for(const [i,label] of labels.entries()){
   const top=rows.filter(r=>r[i+1]!=null).sort((a,b)=>b[i+1]-a[i+1]).slice(0,10);
   if(top.length)html+=reportCharts.bars(labels.length>1?label:title,top.map(r=>r[0]),top.map(r=>r[i+1]),unit);
  }
  html+='<p class="qr-note">'+esc(note+(c.style==="条形图"&&rows.length>10?" 图示各指标前十，表列全部。":""))+'</p>';
  return html+(rows.length?table([axis,...labels.map(s=>esc(s+"（"+unit+"）"))],rows.map(([t,...vs])=>[esc(t),...vs.map(fmt)])):"<p>暂无符合口径的记录。</p>");
 }
 function editor(kind,c={}){
  const options=(items,pick)=>items.map(x=>'<option '+(x===pick?"selected":"")+'>'+esc(x)+'</option>').join("");
  const source=c.source||library[kind][0];
  return '<section class="rs-extra"><div class="rs-line"><b>自定义分析</b>'+btn("上移","rs-earlier")+btn("下移","rs-later")+btn("移除","rs-dropPart")+'</div>'+
   '<label>数据来源<select class="rs-source">'+options(library[kind],source)+'</select></label><div class="rs-pair"><label>展示方式<select class="rs-style">'+options(styles(source),c.style)+'</select></label><label '+(timeline(source)?"":"hidden")+'>最近期数<select class="rs-window">'+options([2,4,8],c.span||4)+'</select></label></div>'+
   (kind===lp?'<p>仅展示所选投资人的匹配流水，标题固定。</p>':'<label>章节标题<input maxlength="40" class="rs-name" placeholder="默认使用数据来源名称" value="'+esc(c.title||"")+'"></label><label>分析说明<textarea maxlength="800" class="rs-comment" placeholder="支持 {基金}、{期间}'+(library[kind].includes(single[0])?"、{项目}":"")+'">'+esc(c.note||"")+'</textarea></label>'+reportStudio.tokens(true,library[kind].includes(single[0])))+'</section>';
 }
 function mount(kind,blocks){
  const box=$("#rs-parts"),original=Array.from(box.children);
  for(const c of blocks){
   if(!library[kind].includes(c.source))continue;
   if(original[c.slot])original[c.slot].insertAdjacentHTML("beforebegin",editor(kind,c));
   else box.insertAdjacentHTML("beforeend",editor(kind,c));
  }
  box.oninput=e=>{
   if(!e.target.matches(".rs-source"))return;
   const row=e.target.closest(".rs-extra"),source=e.target.value;
   row.querySelector(".rs-style").innerHTML=styles(source).map(x=>'<option>'+x+'</option>').join("");
   row.querySelector(".rs-window").parentElement.hidden=!timeline(source);
  };
 }
 function read(){
  const order=[],blocks=[];
  for(const row of $("#rs-parts").children){
   if(row.dataset.index!=null){order.push(+row.dataset.index);continue}
   const v=s=>row.querySelector(s)?.value.trim()||"";
   blocks.push({slot:order.length,source:v(".rs-source"),style:v(".rs-style"),title:v(".rs-name"),note:v(".rs-comment"),span:+v(".rs-window")});
  }
  return {order,blocks};
 }
 return {library,render,editor,mount,read,summary};
})();
