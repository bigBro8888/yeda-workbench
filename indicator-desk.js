"use strict";
const indicatorDesk=(()=>{
 const base="报送任务",tab="经营指标",K=intakeCore;
 const op=(label,k,id="",style="link")=>btn(label,"ind-"+k,id,style);
 const link=(target="",q="")=>btn(tab,"cloudGo",JSON.stringify(["投后管理","",base,tab,target+(q?"~"+q:"")]),"link");
 const defs=t=>t.indicators?.items||[];
 const name=(t,key)=>{
  const r=defs(t).find(x=>x.key===key);
  return r?r.name+"（"+r.unit+"）":key;
 };
 const comments=(t,items)=>!items?.length?"":'<div class="ind-back">'+items.map(x=>'<p><b>'+esc(name(t,x.key))+'</b>　'+esc(x.note)+'</p>').join("")+'</div>';
 function inputs(t){
  const rows=defs(t);
  const labels=K.fields(t.kind).map((k,i)=>({key:k,name:k,required:i<(t.kind==="企业"?4:1)}));
  const field=r=>{
   const note=t.corrections?.find(x=>x.key===r.key)?.note;
   return '<label class="'+(note?"ind-correct":"")+'"><span>'+esc(name(t,r.key))+(r.required?" *":"")+'</span>'+
    (r.definition?'<small>'+esc(r.definition+" · "+r.format)+'</small>':"")+
    (r.key==="说明"?'<textarea name="说明">'+esc(t.values?.说明||"")+'</textarea>':
    '<input type="number" step="'+(r.format==="非负整数"?"1":"any")+'" name="'+esc(r.key)+'" value="'+esc(t.values?.[r.key]??"")+'">')+
    (note?'<strong>请补正 · '+esc(note)+'</strong>':"")+'</label>';
  };
  return '<div class="in-fields">'+labels.map(field).join("")+
   (rows.length?'<h4 class="ind-caption">经营指标 · 模板第 '+esc(t.indicators.version)+' 版</h4>'+rows.map(field).join(""):"")+field({key:"说明"})+'</div>';
 }
 function review(t){
  return '<details class="ind-comments"><summary>按字段退回 · 可选多项</summary><p>填写需要补正的字段。其余项目留空，整单退回时只填写处理意见。</p>'+
   [...K.fields(t.kind),...defs(t).map(r=>r.key),"说明"].map(k=>'<label>'+esc(name(t,k))+'<input data-ind-note="'+esc(k)+'" maxlength="200" placeholder="请说明差异及补正要求"></label>').join("")+'</details>';
 }
 const corrections=()=>Array.from(document.querySelectorAll("#dialogForm [data-ind-note]"),n=>({key:n.dataset.indNote,note:n.value.trim()})).filter(x=>x.note);
 const version=t=>defs(t).length?"指标模板 V"+t.indicators.version:"";
 function appendix(m){
  const rows=m.ready.flatMap(x=>(x.r.经营指标||[]).filter(r=>known(r.value)).map(r=>[esc(x.p.企业简称||x.p.企业全称),esc(r.name),fmt(r.value),esc(r.unit),esc(r.definition),"V"+esc(r.version)]));
  if(!rows.length)return "";
  return '<h2>企业专项经营指标</h2><p>按本期报表所附模板列示，单位和范围因企业而异，不跨企业加总。</p>'+table(["企业","指标","本期值","单位","统计口径","模板"],rows);
 }
 const history=id=>(db.settings.indicatorPlans||[]).filter(s=>s.target===id);
 const company=p=>p.企业简称||p.企业全称||p.项目名称;
 const fmt=v=>v==null?"—":Number(v).toLocaleString("zh-CN",{maximumFractionDigits:3});
 const known=v=>v!=null&&String(v).trim()!==""&&Number.isFinite(+v);
 const same=(a,b)=>["name","unit","format","definition"].every(k=>a[k]===b[k]);
 function trend(p){
  const byQ=new Map(),num=quarterly.index;
  for(const r of db.notes[p.id]?.财务情况||[]){
   if(r.报表类型!=="季度报表")continue;
   const i=num(r.年度+"年"+r.期间);
   if(i!=null)byQ.set(i,byQ.has(i)?null:r);
  }
  const keys=[...byQ.keys()].sort((a,b)=>b-a);
  const latest=Math.max(strategyMath.ended(day()),...keys);
  const requested=K.quarterNo(detailMode.split("~")[1]);
  const issued=(db.settings.intake||[]).filter(t=>t.target===p.id&&t.status!=="已取消").map(t=>K.quarterNo(t.period));
  const ranges=[...new Set([latest,...keys,...issued,requested].filter(Number.isInteger))].sort((a,b)=>b-a);
  const selected=Number.isInteger(requested)?requested:latest;
  return '<div id="ind-trend"><div class="ind-line"><h3>季度经营表现</h3><label>报告季度 <select id="ind-period">'+ranges.map(q=>'<option value="'+q+'" '+(q===selected?"selected":"")+'>'+K.quarterCode(q)+'</option>').join("")+'</select></label></div><div id="ind-body">'+performance(p,byQ,selected)+'</div></div>';
 }
 function performance(p,byQ,i){
  const period=K.quarterCode(i),schema=K.schemaFor(db,p.id,period);
  const tasks=(db.settings.intake||[]).filter(t=>t.target===p.id&&t.status!=="已取消"&&t.period===period);
  const row=byQ.get(i),t=tasks[0];
  const fields=row?row.经营指标||[]:t?t.indicators?.items||[]:schema?.items||[];
  const shared=["本年累计营业收入","本年累计净利润"].map(name=>({name,unit:"万元",format:"数值",common:true,definition:"人民币，本年累计口径"}));
  const points=(f,q)=>{
   const record=byQ.get(q);
   if(!record)return null;
   if(f.common)return record.币种==="人民币"&&known(record[f.name])?+record[f.name]:null;
   const matches=(record.经营指标||[]).filter(r=>same(f,r));
   return matches.length===1&&known(matches[0].value)?+matches[0].value:null;
  };
  const compare=(n,old,r)=>{
   if(n==null||old==null)return "—";
   const change=n-old;
   if(r.format!=="百分比"&&old<=0)return "基数非正";
   return (change>0?"+":"")+fmt(r.format==="百分比"?change:100*change/old)+(r.format==="百分比"?" 个百分点":"%");
  };
  const rows=[...fields,...shared].map(r=>{
   const v=points(r,i),prev=points(r,i-1),prior=points(r,i-4);
   const qs=Array.from({length:8},(_,j)=>i-7+j);
   const chart=reportCharts.trend(r.name,qs.map(q=>K.quarterCode(q).slice(2)),[{name:"季度值",values:qs.map(q=>points(r,q))}],r.unit);
   return ['<details class="ind-point"><summary>'+esc(r.name)+'</summary><small>'+esc(r.definition)+'</small>'+chart+'</details>',esc(r.unit),fmt(v),fmt(prev),r.common&&i%4===0?"跨年重置":compare(v,prev,r),fmt(prior),compare(v,prior,r)];
  });
  const state=byQ.has(i)&&!row?"同季多份底稿，暂停对比":row?"档案已登记":t?t.status:"缺少本季报表";
  return '<div class="ind-line"><span>'+esc(state)+(fields.length?"　模板 V"+esc(fields[0].version||t?.indicators?.version||schema?.version):"　通用财务指标")+'</span>'+
   (t?btn("任务详情","inbox-view",t.id,"link"):"")+btn("查看财报","cloudGo",JSON.stringify(["直投项目管理",p.id,"财务情况","财务情况","post"]),"link")+'</div>'+
   table(["指标 / 八季趋势","单位","本期","上季","环比","上年同期","同比"],rows)+
   '<p>仅采用已登记的季度档案。缺报、同季重复或统计口径变更时留空。比率的变化用百分点表示，累计指标跨年不计算环比。</p>';
 }
 let focus;
 function screen(){
  const projects=db.直投项目管理;
  if(!projects.length)return panel("请先登记企业项目。");
  const p=projects.find(r=>r.id===detailMode.split("~")[0])||projects.find(r=>history(r.id).length)||projects[0];
  const versions=history(p.id);
  focus=p;
  const historyView=versions.map((v,i)=>'<details class="ind-version" '+(!i?"open":"")+'><summary>V'+v.version+'　'+esc(v.start)+' 起　·　'+v.items.length+' 项　·　'+esc(v.author)+"　"+esc(v.date)+'</summary>'+
   (v.items.length?table(["指标","单位","格式","填报要求","统计口径"],v.items.map(r=>[esc(r.name),esc(r.unit),esc(r.format),r.required?"必填":"选填",esc(r.definition)])):"仅采集通用财务指标")+'</details>').join("");
  return '<div class="ind"><style>'+reportCharts.css+'</style>'+panel('<div class="ind-line">'+btn("‹ 返回报送任务","cloudGo",JSON.stringify(["投后管理","",base]),"link")+
   '<h2>企业经营指标</h2><label>企业项目 <select id="ind-project">'+projects.map(r=>'<option value="'+esc(r.id)+'" '+(p===r?"selected":"")+'>'+esc(company(r))+(history(r.id).length?" · V"+history(r.id)[0].version:"")+'</option>').join("")+'</select></label>'+
   (writable()?op("配置指标","configure",p.id,"primary"):"")+'</div>')+panel(trend(p))+
   panel('<h3>采集模板 · '+esc(company(p))+'</h3><p>固定财务字段保持不变。新建任务按报送季度选取生效版本，已创建的任务保留原口径。</p>'+(historyView||"当前使用通用财务模板。"))+'</div>';
 }
 const row=r=>'<fieldset class="ind-field"><label>指标名称<input data-k="name" value="'+esc(r.name)+'" maxlength="24" placeholder="如季度产能"></label>'+
  '<label>单位<input data-k="unit" maxlength="10" value="'+esc(r.unit)+'" placeholder="万件"></label><label>格式<select data-k="format">'+["数值","非负数","非负整数","百分比"].map(v=>'<option '+(r.format===v?"selected":"")+'>'+v+'</option>').join("")+'</select></label>'+
  '<label><input type="checkbox" data-k="required" '+(r.required?"checked":"")+'> 必填</label>'+op("移除","remove")+
  '<label>统计口径<input data-k="definition" value="'+esc(r.definition)+'" maxlength="120" placeholder="统计范围、周期及计算方法"></label></fieldset>';
 function configure(id){
  const p=db.直投项目管理.find(x=>x.id===id),last=history(id)[0];
  if(!p||!writable())return;
  const next=K.quarterCode(strategyMath.ended(day())+1);
  modal("经营指标配置 · "+company(p),'<div class="ind" id="ind-config" data-id="'+esc(id)+'" data-base="'+(last?.version||0)+'"><div class="ind-line"><label>生效季度 <input id="ind-start" maxlength="6" value="'+esc(last?.start>next?last.start:next)+'"></label>'+op("新增指标","add")+'</div>'+
   '<p>仅影响此项目此后新建的任务。移除全部附加指标可恢复通用模板。每期最多 12 项。</p>'+
   '<div id="ind-items">'+(last?.items||[{}]).map(row).join("")+'</div><p role="alert"></p>'+op("发布第 "+((last?.version||0)+1)+" 版","save","","primary")+'</div>');
 }
 document.addEventListener("change",e=>{
  const el=e.target;
  if(el.id==="ind-project")navigate("投后管理","",base,tab,el.value+"~"+K.quarterCode(+$("#ind-period").value));
  if(el.id==="ind-period"&&focus)navigate("投后管理","",base,tab,focus.id+"~"+K.quarterCode(+el.value));
  if(el.matches('.ind-field [data-k=format]')&&el.value==="百分比")el.closest(".ind-field").querySelector("[data-k=unit]").value="%";
 });
 document.addEventListener("click",async e=>{
  const b=e.target.closest('[data-a^="ind-"]');
  if(!b||b.disabled||!writable())return;
  const el=$("#ind-config"),k=b.dataset.a.slice(4);
  b.disabled=true;
  try{
   if(k==="configure")return configure(b.dataset.v);
   if(!el)return;
   if(k==="remove")return b.closest("fieldset").remove();
   if(k==="add"){
    if(el.querySelectorAll("fieldset").length>=12)throw Error("每期最多 12 项");
    $("#ind-items").insertAdjacentHTML("beforeend",row({}));
    $("#ind-items fieldset:last-child input").focus();return;
   }
   if(k==="save"){
    const items=[...el.querySelectorAll("fieldset")].map(r=>Object.fromEntries([...r.querySelectorAll("[data-k]")].map(x=>[x.dataset.k,x.type==="checkbox"?x.checked:x.value])));
    await intakeDesk.mutation({action:"indicatorSave",target:el.dataset.id,base:+el.dataset.base,start:$("#ind-start").value.trim().toUpperCase(),items});
   }
  }catch(err){if(el)el.querySelector('[role=alert]').textContent=err.message;else showFailure(err)}
  finally{b.disabled=false}
 });
 return {appendix,link,screen,version,inputs,comments,review,corrections,name};
})();
