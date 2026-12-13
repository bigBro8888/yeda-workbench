"use strict";
const reportStudio=(()=>{
 const names=["经营摘要","业绩变化与核对","现金流复算与损益归因","企业经营与风险","当前持有关系与投资底稿","复核清单"];
 const caption=n=>n===names[4]?"季末持有关系与投资底稿":n;
 const userKey=()=>(typeof demoData==="undefined"?"yeda.report.":demoData.storageKey("yeda.report."))+JSON.stringify([!!team,actor(),rid||db.自管基金[0]?.id||db.参股基金[0]?.id]);
 const get=(key,d)=>JSON.parse(localStorage.getItem(key)||"null")||d;
 const metrics=["累计投资成本","累计回款","净 IRR","DPI","TVPI","MOIC"];
 const visuals=["价值倍数","投资与回款","本季损益构成","穿透成本前五企业","净 IRR 趋势","DPI 趋势","MOIC 趋势"];
 // Upgrade only the previous default on read. Saved reports and custom issuer names stay intact.
 const brandName=value=>!value||value==="业达投资云"?systemName:value;
 const withBrand=cfg=>({...cfg,brand:brandName(cfg.brand)});
 const standard={title:"基金经营季报",sections:names,metrics,charts:visuals.slice(0,4),span:4,compare:"previous",theme:"navy",brand:systemName};
 const presets=[
  ["完整经营季报",standard],
  ["领导简报",{...standard,title:"季度经营简报",sections:[names[0],names[1],names[3],names[5]],metrics:metrics.slice(1,5),charts:visuals.slice(0,2),span:2,theme:"teal"}],
  ["投资组合复盘",{...standard,title:"投资组合复盘",sections:[names[0],names[4],names[2],names[3],names[1],names[5]],metrics:[metrics[0],metrics[4],metrics[5]],charts:[visuals[3],visuals[2],visuals[6]],compare:"both",span:8,theme:"plum"}],
  ["收益与分配分析",{...standard,title:"收益与分配分析",sections:[names[0],names[1],names[2],names[5]],metrics:metrics.slice(1),charts:[visuals[4],visuals[5],visuals[1],visuals[2]],compare:"both",span:8}],
  ["业绩与经营专题",{...standard,title:"业绩与经营专题",theme:"teal",sections:[names[0],names[3],names[5]],charts:[],blocks:[
   {title:"回款与总价值比较",source:"基金业绩",style:"折线图",metrics:["DPI","TVPI"],slot:1,note:"{季度}，{基金} 的 DPI 为 {DPI}，TVPI 为 {TVPI}，{环比点评TVPI}。"},
   {title:"行业资金分布",source:"行业穿透成本",style:"条形图",metrics:[],slot:1,note:""},
   {title:"盈利能力比较",source:"企业净利率",style:"条形图",metrics:[],slot:2,note:"按本年累计净利润与营业收入计算。"}
  ]}]
 ];
 const libraryKey=()=>(typeof demoData==="undefined"?"yeda.report.designs.":demoData.storageKey("yeda.report.designs."))+JSON.stringify([!!team,actor()]);
 const designs=()=>[...presets,...get(libraryKey(),[])];
 let temporary=null;
 const identity=()=>typeof db!=="undefined"&&db.settings?.reportIdentity||{};
 const prefs=()=>withBrand({...standard,...(temporary||get(userKey(),{})),...(!temporary&&identity())});
 function contents(cover,body){
  const links=[];
  const indexed=body.replace(/<h2>(.*?)<\/h2>/g,(heading,label)=>{
   const i=links.length+1;
   links.push('<a href="#qr-part-'+i+'"><b>'+String(i).padStart(2,"0")+'</b>'+label.replace(/^\d+　/,"").replace(/^分析说明 · 待人工复核$/,"补充分析说明")+'</a>');
   return '<i class="qr-target" id="qr-part-'+i+'"></i>'+heading;
  });
  return cover+(links.length?'<div class="qr-contents"><strong>报告目录</strong><div>'+links.join("")+'</div></div>':"")+indexed;
 }
 const formatButton=()=>typeof team!=="undefined"&&(!team||team.user?.role==="管理员")?btn("机构模板","rs-institution"):"";
 function filingTools(r){
  if(!team||scopedReader()||r.status!=="已签发")return "";
  if(r.filing)return '<p style="overflow-wrap:anywhere">封存件 · '+esc(r.filing.serial)+' · SHA-256 '+esc(r.filing.digest)+'</p>'+btn("下载封存件","rs-getSeal",r.id,"primary");
  return team.user.role==="管理员"||team.user.role==="审批人"&&actor()===r.reviewer?btn("报送稿封存","rs-teamSeal",r.id,"primary"):"";
 }
 function withTemplate(cfg,render){
  const previous=temporary;
  try{temporary=cfg;return render()}finally{temporary=previous}
 }
 const sources=["基金业绩","行业穿透成本","企业穿透成本","企业累计营收","企业累计净利润","企业净利率","文字说明"];
 const styles=["折线图","条形图","数据表"];
 const customKey="自定义分析";
 function tokens(special=false,project=false){
  const groups=special?[["报告字段",["基金","期间",...(project?["项目"]:[]),"图表摘要"]]]:
   [["业务摘要",["经营概述","基金","季度","项目数","已报项目数","待核项目数","新增风险数"]],
    ...["","上季","去年同期","环比变动","同比变动","环比点评","同比点评"].map(prefix=>[prefix||"本季",metrics.map(m=>prefix+m)])];
  return '<div class="rs-pair rs-insert"><select aria-label="动态分析字段">'+groups.map(([name,items])=>'<optgroup label="'+name+'">'+items.map(t=>'<option value="'+esc(t)+'">'+esc(t)+'</option>').join("")+'</optgroup>').join("")+'</select>'+btn("插入动态字段","rs-token")+'</div><small>'+(special?"图表摘要根据本章数据生成，文字说明章节没有图表。":"变动为两期差额，百分比指标以百分点列示。")+'</small>';
 }
 function editor(c={title:"投资成本与回款",source:sources[0],style:styles[0],metrics:metrics.slice(0,2),note:""}){
  const opts=(values,choice)=>values.map(v=>'<option '+(choice===v?"selected":"")+'>'+esc(v)+'</option>').join("");
  return '<section class="rs-extra"><div class="rs-line"><b>'+customKey+'</b>'+btn("上移","rs-up")+btn("下移","rs-down")+btn("移除","rs-removeBlock")+'</div>'+
   '<label>章节标题<input class="rs-name" maxlength="40" value="'+esc(c.title)+'"></label><div class="rs-pair"><label>数据来源<select class="rs-source">'+opts(sources,c.source)+'</select></label><label>展示方式<select class="rs-style">'+opts(styles,c.style)+'</select></label></div>'+
   '<div class="rs-checks">'+metrics.map(m=>'<label><input type="checkbox" value="'+esc(m)+'" '+(c.metrics.includes(m)?"checked":"")+'>'+esc(m)+'</label>').join("")+'</div>'+
   '<label>分析说明<textarea class="rs-comment" maxlength="800" placeholder="可插入 {基金}、{季度}、{TVPI} 等动态值">'+esc(c.note)+'</textarea></label>'+tokens()+'</section>';
 }
 function syncEditor(row){
  const source=row.querySelector(".rs-source").value,style=row.querySelector(".rs-style");
  const series=source===sources[0],plain=source===sources.at(-1);
  row.querySelector(".rs-checks").hidden=!series;
  style.parentElement.hidden=plain;
  style.options[0].disabled=!series;
  if(plain)style.value="数据表";
  else if(!series&&style.value==="折线图")style.value="条形图";
 }
 function readBlocks(){
  let slot=0;
  const blocks=[];
  for(const row of $("#rs-order").children){
   if(!row.classList.contains("rs-extra")){if(row.querySelector("input").checked)slot++;continue}
   const value=sel=>row.querySelector(sel).value.trim();
   const title=value(".rs-name"),source=value(".rs-source"),style=value(".rs-style"),note=value(".rs-comment");
   const selected=source===sources[0]?Array.from(row.querySelectorAll("input:checked"),input=>input.value):[];
   if(!title||source==="文字说明"&&!note)throw Error("请填写自定义章节标题和文字章节内容");
   if(source===sources[0]){
    if(!selected.length)throw Error(title+" · 请选择指标");
    if(style==="条形图"&&selected.length!==1)throw Error(title+" · 条形图限一个指标");
    if(style==="折线图"&&new Set(selected.map(m=>["万元","万元","%","%","%","倍"][metrics.indexOf(m)])).size>1)throw Error(title+" · 折线图请选择同一单位的指标，混合单位请用数据表");
   }
   blocks.push({title,source,style,note,metrics:selected,slot});
  }
  return blocks;
 }
 function insertBlocks(cfg){
  const container=$("#rs-order"),original=Array.from(container.children);
  for(const c of cfg.blocks||[]){
   const next=original[c.slot];
   if(next)next.insertAdjacentHTML("beforebegin",editor(c));else container.insertAdjacentHTML("beforeend",editor(c));
  }
  container.querySelectorAll(".rs-extra").forEach(syncEditor);
  container.addEventListener("input",e=>{if(e.target.matches(".rs-source"))syncEditor(e.target.closest(".rs-extra"))});
 }
 function readDesign(){
  const selected=selector=>Array.from(document.querySelectorAll(selector+" input:checked"),el=>el.value);
  const sections=selected("#rs-order > .rs-line"),chosen=selected("#rs-metrics");
  if(sections.length<2)throw Error("至少保留一个业务章节");
  if(!chosen.length)throw Error("至少保留一项业绩指标");
  return {blocks:readBlocks(),title:$("#rs-title").value.trim()||quarterly.title,brand:$("#rs-brand").value.trim()||standard.brand,theme:$("#rs-theme").value,sections,metrics:chosen,charts:selected("#rs-charts"),span:Number($("#rs-span").value),compare:$("#rs-compare").value};
 }
 // Preview selection belongs to this dialog only. The saved output always uses the full template.
 const selections=new WeakMap();
 function showPreview(html,box,refresh){
  const frame=$("#rs-preview"),doc=new DOMParser().parseFromString(html,"text/html");
  const headings=Array.from(doc.querySelectorAll(".iv-doc > h2"));
  const rows=Array.from(box.children).filter(row=>row.matches(".rs-extra")||box.id==="rs-parts"||row.querySelector("input").checked);
  const current=rows.indexOf(selections.get(frame));
  const old=frame.parentNode.querySelector(".rs-outline"),scroll=old?.scrollTop||0;
  old?.remove();
  const security='<meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'">';
  if(!headings.length||headings.length!==rows.length){frame.srcdoc=security+html;return}
  const bar=document.createElement("div");
  bar.className="rs-outline";
  bar.setAttribute("aria-label","预览章节与排序");
  const draw=i=>{
   selections.set(frame,rows[i]);
   bar.querySelectorAll("button").forEach((b,n)=>b.setAttribute("aria-pressed",String(n===i+1)));
   for(const child of box.children)child.classList.toggle("rs-selected",child===rows[i]);
   if(i<0){frame.srcdoc=security+html;return}
   const copy=doc.cloneNode(true),article=copy.querySelector(".iv-doc");
   let keep=false;
   const target=article.querySelectorAll(":scope > h2")[i];
   for(const node of Array.from(article.childNodes)){
    if(node.nodeName==="H2")keep=node===target;
    if((!keep&&node.nodeName!=="STYLE")||node.classList?.contains("qr-foot"))node.remove();
   }
   frame.srcdoc=security+copy.documentElement.outerHTML;
  };
  const move=(from,to)=>{
   if(from===to||!rows[from]||!rows[to])return;
   const r=rows[from];
   if(from<to)rows[to].after(r);else rows[to].before(r);
   selections.set(frame,r);
   refresh();
   const active=frame.parentNode.querySelector('.rs-outline [aria-pressed="true"]');
   active?.focus({preventScroll:true});
   active?.scrollIntoView({block:"nearest"});
  };
  let dragged=-1;
  const clear=()=>bar.querySelectorAll(".rs-target").forEach(b=>b.classList.remove("rs-target"));
  for(let i=-1;i<rows.length;i++){
   const b=document.createElement("button");
   b.type="button";
   b.textContent=i<0?"全文":String(i+1).padStart(2,"0")+" "+headings[i].textContent.replace(/^\d{2}　/,"");
   b.addEventListener("click",()=>draw(i));
   if(i>=0){
    b.draggable=true;
    b.title="拖到目标章节所在位置，或按 Alt + 左右方向键调整顺序";
    b.addEventListener("keydown",e=>{
     if(e.altKey&&["ArrowLeft","ArrowRight"].includes(e.key)){
      e.preventDefault();move(i,i+(e.key==="ArrowLeft"?-1:1));
     }
    });
    b.addEventListener("dragstart",e=>{dragged=i;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",b.textContent)});
    b.addEventListener("dragover",e=>{if(dragged<0)return;e.preventDefault();clear();b.classList.add("rs-target")});
    b.addEventListener("drop",e=>{e.preventDefault();clear();move(dragged,i);dragged=-1});
    b.addEventListener("dragend",()=>{clear();dragged=-1});
   }
   bar.append(b);
  }
  frame.before(bar);
  bar.scrollTop=scroll;
  draw(current);
 }
 function preview(){
  const cfg=readDesign();
  const html=withTemplate({...cfg,preview:true},()=>investor.screen(true));
  showPreview(html,$("#rs-order"),preview);
  $("#rs-status").textContent=(cfg.sections.length+cfg.blocks.length)+" 章 · "+cfg.metrics.length+" 项指标 · "+cfg.span+" 季趋势。点击章节预览，拖动排序或按 Alt + 左右方向键。预览不含补充分析稿，应用时清除未保存稿件。";
 }
 function template(cfg=prefs(),preset=-1){
  const order=[...cfg.sections,...names.filter(n=>!cfg.sections.includes(n))];
  const options=(items,id,value)=>'<select id="rs-'+id+'">'+items.map(([v,t])=>'<option value="'+esc(v)+'" '+(v===value?"selected":"")+'>'+esc(t)+'</option>').join("")+'</select>';
  const checks=(id,items,selected)=>'<div class="rs-checks" id="rs-'+id+'">'+items.map(n=>'<label><input type="checkbox" value="'+esc(n)+'" '+(selected.includes(n)?"checked":"")+'>'+esc(n)+'</label>').join("")+'</div>';
  const lines=order.map(n=>'<div class="rs-line"><label><input type="checkbox" value="'+esc(n)+'" '+(cfg.sections.includes(n)?"checked ":"")+(n===names[5]?"disabled":"")+'>'+esc(caption(n))+'</label>'+btn("上移","rs-up")+btn("下移","rs-down")+'</div>').join("");
  modal("季报模板设计",'<div class="rs-design"><div class="rs-config"><h3>套用模板</h3><div class="rs-pair">'+options(designs().map(([t],i)=>[i,t]),"preset",preset)+btn("载入","rs-load")+'</div>'+
   '<label>报告标题<input maxlength="48" id="rs-title" value="'+esc(cfg.title)+'"></label><label>出品机构<input id="rs-brand" maxlength="48" value="'+esc(cfg.brand)+'"></label>'+
   '<div class="rs-pair"><label>封面色'+options([["navy","深海蓝"],["teal","松石绿"],["plum","紫藤色"]],"theme",cfg.theme)+'</label><label>趋势期间'+options([2,4,8].map(i=>[i,"近 "+i+" 季"]),"span",cfg.span)+'</label></div>'+
   '<label>摘要对比'+options([["previous","较上季"],["year","较上年同期"],["both","同时显示环比和同比"]],"compare",cfg.compare)+'</label>'+
   '<h3>摘要卡片和业绩表</h3>'+checks("metrics",metrics,cfg.metrics)+'<h3>图表</h3>'+checks("charts",visuals,cfg.charts)+
   '<p>图表随所属章节显示。指标选择仅控制摘要卡片与业绩表，复算底稿保留完整口径。</p><h3>章节与顺序</h3>'+btn("添加分析章节","rs-addBlock")+btn("插入经营点评","rs-commentary")+'<p>最多 8 章。可插入 {基金}、{季度} 或带花括号的业绩指标名。保存为模板后，说明随模板复用，请避免写入固定期间结论。</p><div id="rs-order">'+lines+'</div>'+
   '<h3>保存为我的模板</h3><div class="rs-pair"><input aria-label="新模板名称" placeholder="输入新名称" maxlength="40" id="rs-save-name">'+btn("另存","rs-copy")+'</div><p>个人模板可在本浏览器跨基金复用。应用后只修改当前基金，既有定时任务需重新保存调度。</p></div>'+
   '<div class="rs-live"><p id="rs-status" role="status"></p><iframe title="报告实时预览" id="rs-preview" sandbox></iframe></div></div>'+
   '<div class="rs-tools">'+btn("恢复默认","rs-reset")+btn("应用模板","rs-apply","","primary")+'</div>');
  let timer;
  const refresh=()=>{
   clearTimeout(timer);
   timer=setTimeout(()=>{if(!form.isConnected)return;try{preview()}catch(err){clearPreview(err)}},180);
  };
  insertBlocks(cfg);
  const form=$("#dialogForm");form.addEventListener("input",e=>{if(!["rs-save-name","rs-preset"].includes(e.target.id))refresh()});
  preview();
 }
 let draft=null;
 const scope=()=>JSON.stringify([location.hash,team?.revision,day()]);
 const draftText=kind=>kind!=="LP 运营报告"&&draft?.kind===kind&&draft.scope===scope()?draft.text:"";
 const supplement=text=>text?'<h2>分析说明 · 待人工复核</h2><p style="white-space:pre-wrap">'+esc(text)+'</p>':"";
 function format(body,extras=[],settings=prefs(),text=draftText(quarterly.title)){
  const chunks=body.split(/(?=<h2>)/),cover=chunks.shift().replace("<h1>基金经营季报</h1>",()=>"<h1>"+esc(settings.title)+"</h1>").replace("<small>"+esc(systemName),()=>"<small>"+esc(brandName(settings.brand))).replace('class="qr-cover"',()=> 'class="qr-cover" style="background:'+({navy:"#112e4e",teal:"#075e5b",plum:"#463569"}[settings.theme]||"#112e4e")+'"');
  const parts=chunks.map((s,i)=>s.replace(/<h2>.*?<\/h2>/,"<h2>"+caption(names[i])+"</h2>").replace(/<div class="qr-foot">.*$/s,""));
  const foot=body.match(/<div class="qr-foot">.*$/s)?.[0]||"</div>";
  const extraNote=settings.preview?"":supplement(text);
  const chapters=settings.sections.filter(n=>names.includes(n)).map(n=>parts[names.indexOf(n)]);
  extras.forEach(({slot,html},i)=>chapters.splice(slot+i,0,html));
  return contents(cover,chapters.map((part,i)=>part.replace("<h2>","<h2>"+String(i+1).padStart(2,"0")+"　")).join("")+extraNote+foot);
 }
 const batchButton=kind=>["投资决策报告","项目退出分析报告"].includes(kind)||kind==="LP 运营报告"&&rid==="sample"||
  (team&&!["管理员","经办人","财务"].includes(team.user.role))?[]:[[kind==="LP 运营报告"?"批量编制投资人报告":"批量编制","batch"]];
 function renderBatchItem(cfg){
  const before=[rid,group,sub,detailMode,draft];
  try{
   rid=cfg.fund;group=cfg.kind;sub=cfg.quarter;detailMode=cfg.subject?"lp-"+cfg.subject:"";draft=null;
   const html=withTemplate(cfg.template,()=>investor.screen(true));
   if(!html||!html.startsWith("<!doctype html>"))throw Error("所选期间无匹配财报，请单独选择期间");
   return html;
  }finally{[rid,group,sub,detailMode,draft]=before}
 }
 function startBatch(){
  const lp=$("#iv-type").value==="LP 运营报告";
  const base=lp?{fund:$("#iv-root").value,kind:"LP 运营报告",quarter:$("#iv-period").value,
   subject:$("#iv-lp").value.slice(3),template:layoutPrefs("LP 运营报告"),revision:team?.revision}:snapshot();
  if(!batchButton(base.kind).length)throw Error("当前报告不可批量编制");
  const batch=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
  const funds=["自管基金","参股基金"].flatMap(type=>db[type].map(f=>({type,f,label:f.基金名称,selected:f.id===base.fund})));
  const owner=funds.find(x=>x.f.id===base.fund)?.f;
  if(lp&&(!owner||funds.filter(x=>x.f.id===base.fund).length!==1))throw Error("请选择唯一的业务基金");
  const rows=lp?(db.notes[base.fund]?.["认缴/实缴信息"]||[]).map((p,i)=>({
   f:owner,subject:p.id,label:p.投资人名称||"",type:"出资档案 "+(i+1)+" · "+(p.id||"无编号"),selected:!!p.id&&p.id===base.subject
  })):funds;
  if(lp&&!rows.length)throw Error("该基金暂无投资人档案");
  if(!rows.length)throw Error("暂无业务基金");
  const cfg={kind:base.kind,quarter:base.quarter,revision:base.revision,template:structuredClone(base.template),batch};
  const original=db,route=location.hash,stamp=day();
  const fixed=(cfg.template.blocks||[]).filter(x=>x.note).length;
  const period=base.quarter||(["基金投资报告","投后风险报告"].includes(base.kind)?"全部期间":"当前档案");
  modal("批量编制 · "+base.kind,'<div id="rs-batch"><p>'+esc(period)+" · "+esc(brandName(cfg.template.brand))+' · '+(team?"逐份保存为团队草稿":"逐份保存到本浏览器")+'，不自动签发或发送。</p>'+
   (lp?'<p>'+esc(owner.基金名称)+' · 使用基金通用 LP 模板，按档案编号及名称分别匹配收付。请逐份核对，签发后仍需单独授权。</p>':'<p>所有基金沿用当前模板，按各自档案取数，不带入个人分析稿。'+(fixed?"模板中有 "+fixed+" 段固定说明，请预览核对基金名称和数据。":"")+'</p>')+
   '<div class="bar"><input id="batch-search" placeholder="'+(lp?"搜索投资人或编号":"搜索基金")+'" aria-label="搜索名称"><select id="batch-filter" '+(lp?"hidden":"")+' aria-label="基金类型"><option value="">全部类型</option><option>自管基金</option><option>参股基金</option></select>'+
   '<button type="button" id="batch-all">全选筛选结果</button><button type="button" id="batch-none">清空选择</button></div>'+
   '<div style="max-height:36vh;overflow:auto">'+table(["选择",lp?"投资人":"基金名称",lp?"出资档案及编号":"类型","检查结果","操作"],rows.map(({type,label,selected},i)=>[
    '<input type="checkbox" data-pick="'+i+'" aria-label="'+esc(label)+'" '+(selected?"checked":"")+'>',esc(label||"未填名称"),esc(type),'<span data-result="'+i+'">未检查</span>','<button type="button" data-peek="'+i+'">预览</button>'
   ]))+'</div><div class="bar"><strong id="batch-status" role="status"></strong><button type="button" id="batch-check">检查所选</button><button type="button" class="primary" id="batch-run" disabled>生成所选</button><button type="button" id="batch-stop" hidden>停止后续生成</button>'+btn("版本与签发","rs-archive")+'</div><div id="batch-preview"></div></div>');
  const box=$("#rs-batch"),search=$("#batch-search"),filter=$("#batch-filter"),status=$("#batch-status"),check=$("#batch-check"),run=$("#batch-run"),stop=$("#batch-stop"),preview=$("#batch-preview");
  let busy=false,started=false,cancel=false;
  rows.forEach((r,i)=>{
   r.pick=box.querySelector('[data-pick="'+i+'"]');r.result=box.querySelector('[data-result="'+i+'"]');
   r.tr=r.pick.closest("tr");r.cfg={...cfg,fund:r.f.id,...(lp?{subject:r.subject}:{})};
  });
  const selected=()=>rows.filter(r=>r.pick.checked);
  function update(){
   const set=selected(),ready=set.filter(r=>r.ready&&!r.id),done=set.filter(r=>r.id);
   status.textContent="已选 "+set.length+" · 可生成 "+ready.length+" · 已保存 "+done.length+" · 异常 "+set.filter(r=>r.failed).length;
   check.disabled=busy||!set.length;run.disabled=busy||!ready.length||set.some(r=>!r.checked);
   run.textContent=(started?"继续生成":"生成通过检查的")+" "+ready.length+(lp?" 份":" 支");
   stop.hidden=!busy;
   for(const el of box.querySelectorAll("[data-pick],#batch-all,#batch-none"))el.disabled=busy||started;
   for(const el of box.querySelectorAll("[data-peek],[data-a]"))el.disabled=busy;
  }
  function show(){
   for(const r of rows)r.tr.hidden=!!((filter.value&&filter.value!==r.type)||![r.label,lp?r.subject:r.f.基金简称].some(x=>String(x||"").toLowerCase().includes(search.value.trim().toLowerCase())));
  }
  function verify(r){
   if(original!==db||route!==location.hash||day()!==stamp||team?.revision!==cfg.revision)throw Error("工作区已变化，请重新打开批量编制");
   if(funds.filter(x=>x.f.id===r.f.id).length!==1||!r.f.id||r.f.id==="sample")throw Error("基金编号无效或重复");
   if(lp&&(typeof r.subject!=="string"||!r.subject.trim()||typeof r.label!=="string"||!r.label.trim()||rows.filter(x=>x.subject===r.subject).length!==1))throw Error("投资人编号重复或档案不完整");
   const html=renderBatchItem(r.cfg);
   r.ready=true;r.failed=false;r.checked=true;
   const doc=paper(html);
   const count=doc.querySelector("[data-lp-count]")?.dataset.lpCount;
   if(lp&&count===undefined)throw Error("未找到投资人对账数据");
   if(!r.id)r.result.textContent=lp?(count==="0"?"无匹配收付 · 请核对":"已匹配 "+count+" 笔收付"):"可生成 · "+doc.querySelectorAll("h2").length+" 章";
   return html;
  }
  function fail(r,error){
   r.failed=true;r.checked=true;r.ready=false;r.result.textContent=error.message||"生成失败";
  }
  async function process(save){
   busy=true;cancel=false;started||=save;update();preview.replaceChildren();
   try{
    for(const r of selected()){
     if(cancel||!box.isConnected||!$("#modal").open)break;
     if(r.id||save&&!r.ready)continue;
     try{
      const html=verify(r);
      if(save){
       r.result.textContent="生成中…";
       if(team)r.id=(await api({...r.cfg,action:"batchItem"})).id;
       else{
        const id=uid(),title=[r.f.基金名称,cfg.kind,lp?r.label:"",cfg.quarter].filter(Boolean).join(" · ");
        const item={title,series:reportDiff.identity(r.cfg),batch,id,author:actor(),status:"本地留档",created:new Date().toLocaleString(),html};
        localStorage.setItem(key,JSON.stringify([item,...get(key,[])]));r.id=id;
       }
       r.result.textContent=team?"已生成草稿":"已留档";
       r.tr.lastElementChild.innerHTML=btn("查看版本","rs-open",r.id);
      }
     }catch(e){fail(r,e)}
     update();await new Promise(resolve=>setTimeout(resolve,0));
    }
   }finally{busy=false;update()}
  }
  search.oninput=filter.onchange=show;
  $("#batch-all").onclick=()=>{for(const r of rows)if(!r.tr.hidden)r.pick.checked=true;update()};
  $("#batch-none").onclick=()=>{for(const r of rows)r.pick.checked=false;update()};
  box.onchange=update;check.onclick=()=>process(false);run.onclick=()=>process(true);stop.onclick=()=>{cancel=true};
  box.onclick=e=>{
   const i=e.target.dataset.peek;if(i===undefined||busy)return;
   preview.replaceChildren();
   try{
    const frame=document.createElement("iframe");
    frame.title="批量报告预览";frame.setAttribute("sandbox","");frame.style="width:100%;height:40vh;border:1px solid #dde5ef";
    frame.srcdoc=verify(rows[i]);preview.append(frame);frame.scrollIntoView({block:"nearest"});
   }catch(error){fail(rows[i],error)}
   update();
  };
  update();
 }
 const tools=()=>'<div class="rs-tools">'+formatButton()+[["模板设计","template"],["AI 撰稿","ai"],["Word","word"],["PowerPoint","ppt"],["保存快照","save"],...(!team?[["报送稿封存","seal"]]:[]),...batchButton(quarterly.title),["版本与签发","archive"],["定时生成","schedule"]].map(([label,id])=>btn(label,"rs-"+id)).join("")+'</div>';
 const layoutKey=(kind,subject)=>userKey()+".layout."+kind+(subject?"."+JSON.stringify(subject):"");
 function layoutPrefs(kind,subject){
  if(temporary)return withBrand(temporary);
  if(typeof localStorage==="undefined")return {order:[]};
  const base=get(layoutKey(kind),{brand:systemName,theme:"navy",order:[]});
  return withBrand({...(subject?get(layoutKey(kind,subject),{brand:base.brand,theme:base.theme,order:base.order}):base),...identity()});
 }
 function layout(kind,raw,context,note=temporary?"":draftText(kind)){
  const cfg=layoutPrefs(kind,context?.project?.id||context?.subject),parts=raw.split(/(?=<h2>)/);
  const color={navy:"#112e4e",teal:"#075e5b",plum:"#463569"}[cfg.theme]||"#112e4e";
  const cover=parts.shift().replace("<small>"+esc(systemName),()=>"<small>"+esc(brandName(cfg.brand))).replace('class="qr-cover"',()=>'class="qr-cover" style="background:'+color+'"');
  const order=[...new Set([...(cfg.order||[]),...parts.keys()])].filter(i=>Number.isInteger(i)&&i>=0&&i<parts.length);
  const chapters=order.map(i=>parts[i]);
  for(const [i,c] of (cfg.blocks||[]).entries()){
   if(!context||(["投资决策报告","项目退出分析报告"].includes(kind)&&!context.project))continue;
   chapters.splice(c.slot+i,0,reportSections.render(kind,c,context));
  }
  return contents(cover,chapters.join("")+(kind==="LP 运营报告"?"":supplement(note)));
 }
 function designLayout(reset=false){
  const {kind,subject}=snapshot(),cfg=reset?{brand:systemName,theme:"navy",order:[]}:layoutPrefs(kind,subject);
  const html=withTemplate({order:[]},()=>investor.screen(true));
  const names=Array.from(new DOMParser().parseFromString(html,"text/html").querySelectorAll(".iv-doc > h2"),n=>n.textContent);
  if(!names.length)throw Error("请先选择报告对象");
  const order=[...new Set([...cfg.order,...names.keys()])].filter(i=>names[i]);
  const rows=order.map(i=>'<div class="rs-line" data-index="'+i+'"><label>'+esc(names[i])+'</label>'+btn("上移","rs-earlier")+btn("下移","rs-later")+'</div>').join("");
  modal(kind+" · 模板设计",'<div class="rs-design"><div class="rs-config"><label>出品机构<input id="rs-brand" maxlength="48" value="'+esc(cfg.brand)+'"></label><label>封面主题<select id="rs-theme"><option value="navy">深蓝</option><option value="teal">松绿</option><option value="plum">深紫</option></select></label><h3>章节顺序</h3>'+btn("添加分析章节","rs-addPart")+'<div id="rs-parts">'+rows+'</div><p>保留全部披露内容。模板按基金、报告类型及所选项目或投资人保存。固定说明会跨期间复用，已有计划需重新保存。模板不包含本次分析稿。</p></div><div class="rs-live"><p id="rs-status" role="status">实时预览</p><iframe title="报告实时预览" id="rs-preview" sandbox></iframe></div></div><div class="rs-tools">'+btn("恢复默认","rs-defaultLayout")+btn("应用模板","rs-saveLayout","","primary")+'</div>');
  reportSections.mount(kind,cfg.blocks||[]);
  $("#rs-theme").value=identity().theme||cfg.theme;
  $("#dialogForm").addEventListener("input",previewLayout);
  previewLayout();
 }
 function readLayout(){
  return {brand:$("#rs-brand").value.trim()||systemName,theme:$("#rs-theme").value,...reportSections.read()};
 }
 function clearPreview(err){
  $("#rs-status").textContent=err.message;
  $("#rs-preview").srcdoc="";
  $(".rs-outline")?.remove();
 }
 function previewLayout(){
  try{
   showPreview(withTemplate(readLayout(),()=>investor.screen(true)),$("#rs-parts"),previewLayout);
   $("#rs-status").textContent="点击章节单独预览，拖动排序，或按 Alt + 左右方向键。";
  }catch(err){clearPreview(err)}
 }
 async function plans(){
  const cfg=snapshot(),annual=["年度投资白皮书","国资返投报告"].includes(cfg.kind),lp=cfg.kind==="LP 运营报告";
  const rule=annual?"每年 1 月生成上一年度报告":lp?"每季首月生成上一季度的个人对账报告":cfg.kind==="母基金穿透报告"?"每季首月按上季末持仓汇总子基金报送":"每季首月按执行时的档案生成快照，财报取全部期间";
  const admin=team?.user.role==="管理员"&&cfg.fund!=="sample";
  const items=admin?(await api({action:"plans"})).items:[];
  const current=items.find(x=>x.fund===cfg.fund&&x.kind===cfg.kind&&x.subject===cfg.subject);
  const who=$("#iv-lp")?.selectedOptions[0]?.textContent||$("#rl-project")?.selectedOptions[0]?.textContent;
  modal("定时生成 · "+cfg.kind,'<p>'+esc($("#iv-root").selectedOptions[0].textContent+(who?" · "+who:""))+'</p><p>'+rule+'。指定日 09:00 后执行，错过时补本期。每期只生成一份待复核稿，不自动发送或授权。</p>'+(admin?'<label>生成日（1 至 28）<input id="rs-runDay" type="number" min="1" max="28" value="'+(current?.day||1)+'"></label>'+btn(current?"更新并启用当前计划":"启用当前计划","rs-planSave","","primary")+'<h3>全部专项报告计划</h3>'+items.map(x=>'<div class="rs-line"><label>'+esc([x.fund_name,x.kind,x.person,x.day+" 日",x.enabled?"启用":"暂停",x.result||"待执行"].filter(Boolean).join(" · "))+'</label>'+btn(x.enabled?"暂停":"启用",x.enabled?"rs-pausePlan":"rs-startPlan",x.id)+'</div>').join(""):'<p>请由团队管理员在业务基金中设置。演示数据不会创建后台任务。</p>'));
 }
 const versionTools=kind=>'<div class="rs-tools">'+formatButton()+[["模板设计","layout"],...(kind==="LP 运营报告"?[]:[["AI 撰稿","ai"]]),["定时生成","plans"],["Word","word"],["PowerPoint","ppt"],["保存快照","save"],...(!team?[["报送稿封存","seal"]]:[]),...batchButton(kind),["版本与签发","archive"]].map(([label,id])=>btn(label,"rs-"+id)).join("")+'</div>';
 const key=(typeof demoData==="undefined"?"yeda.report.archive.v1":demoData.storageKey("yeda.report.archive.v1"));
 const api=body=>teamRequest("report",body);
 function snapshot(){
  const kind=$("#iv-type").value,fund=$("#iv-root").value,quarter=$("#iv-period")?.value||"";
  const subject=$("#iv-lp")?.value.slice(3)||$("#rl-project")?.value||"";
  if(kind==="LP 运营报告"&&!subject)throw Error("请选择有效投资人");
  if(["投资决策报告","项目退出分析报告"].includes(kind)&&!subject)throw Error("请选择有效的关联项目");
  const base={kind,fund,quarter,subject,revision:team?.revision};
  return {...base,template:kind===quarterly.title?prefs():layoutPrefs(kind,subject),note:draftText(kind)};
 }
 function previousReview(r){
  const threads=team?r.threads||[]:notesFor(r.id);
  if(!threads.length&&!r.comment)return "";
  const chapters=r.chapters||["全文",...[...paper(r.html).querySelectorAll("h2,h3")].map(h=>h.textContent.trim())];
  const notes=threads.map(t=>'<details class="rd-section"><summary>'+esc(chapters[t.chapter]||"全文")+' · '+(t.closed?"原稿已解决":"原稿待处理")+'</summary>'+
   t.history.map(h=>'<p>'+esc([h.author,actions[h.action],h.at].join(" · "))+'</p><p>'+esc(h.text)+'</p>').join("")+'</details>').join("");
  return '<div class="rd-feedback"><b>基准稿复核记录 · '+threads.length+' 条批注</b>'+
   (r.comment?'<p>'+esc(r.reviewer||"复核人")+' · '+esc(r.comment)+'</p>':"")+
   '<p>以下记录仅供核对，当前稿的处理状态独立保存。</p>'+notes+'</div>';
 }
 async function checksum(html){
  if(!globalThis.crypto?.subtle)throw Error("校验封存文件需要 HTTPS 或本机预览");
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(html));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
 }
 async function verifyFile(r){
  if(r?.seal&&await checksum(r.html)!==r.seal)throw Error("封存文件校验不一致，请核查原始存档");
 }
 function prepareFile(){
  const cfg=snapshot(),html=investor.screen(true);
  if(!html)throw Error("请选择报告对象和期间");
  const owner=$("#iv-root").selectedOptions[0].textContent;
  const sample=showingDemo||cfg.fund==="sample";
  const title=[owner,cfg.kind,($("#iv-lp")||$("#rl-project"))?.selectedOptions[0]?.textContent,cfg.quarter].filter(Boolean).join(" · ");
  modal("报送稿封存",'<h3>'+esc(title)+'</h3><div id="filing-sheet" class="fields"><label>编制单位<input name="issuer" required maxlength="60" value="'+esc(cfg.template.brand||systemName)+'"></label><label>报送对象<input name="recipient" required maxlength="80"></label><label>文件编号<input name="serial" required maxlength="50"></label><label>编制人<input name="editor" required maxlength="32" value="'+esc(actor())+'"></label></div><label>报送说明<textarea id="filing-note" maxlength="600" rows="3" style="width:100%"></textarea></label><p>按当前报告生成 A4 报送封面，保留复核、签发栏。正文和封面一起计算 SHA-256，仅在本浏览器留档，不对外发送。</p>'+btn("确认封存","rs-freeze","","primary"),false,btn("返回报告","dismiss","","link"));
  $("#filing-sheet").source={cfg,html,title,sample};
 }
 async function freeze(){
  const box=$("#filing-sheet"),{cfg,html,title,sample}=box.source;
  const values=[...box.querySelectorAll("input")].map(i=>i.value.trim());
  if(values.some(x=>!x))throw Error("请补齐编制单位、报送对象、文件编号和编制人");
  const [issuer,recipient,serial,editor]=values;
  const cover=paper(html).querySelector(".qr-cover");
  const face='<section class="file-face"><header>'+esc(issuer)+'<span>'+esc(serial)+'</span></header><article><strong>'+ (sample?"演示材料 · 模拟数据 · 不得正式报送":"报送稿 · 待复核签发")+'</strong><h1>'+esc(cfg.kind)+'</h1><h2>'+esc(cover.querySelector("p").textContent)+'</h2><p>'+esc(cover.querySelector(".qr-imprint b").textContent)+'</p><p>报送对象　'+esc(recipient)+'</p><div>'+esc($("#filing-note").value.trim())+'</div></article><footer>编制　'+esc(editor)+'　　　复核　____________　　　签发　____________<p>编制日期　'+day()+'</p></footer></section>';
  const css='<style>@page{size:A4;margin:18mm}.file-face{box-sizing:border-box;display:flex;flex-direction:column;min-height:245mm;max-width:180mm;margin:0 auto 30px;color:#162f4b;font:16px/1.8 SimSun,serif;break-after:page;overflow-wrap:anywhere}.file-face header,.file-face footer{border-block:2px solid #213f61;padding:14px 0}.file-face span{float:right}.file-face article{flex:1;padding:30mm 0 18mm}.file-face h1{font-size:34px;letter-spacing:4px;border-bottom:1px solid #a18a5a}.file-face h2{font-size:20px}.file-face article div{white-space:pre-line}.file-face strong{font-size:14px;color:#75512b}.file-face footer{font-size:14px;border-bottom:0}@media print{.file-face{margin:0}}</style>';
  const content=html.replace('<div class="iv-doc qr">',m=>css+face+m);
  if(html===content)throw Error("未找到报告正文");
  const seal=await checksum(content),list=get(key,[]);
  if(list.some(x=>x.serial===serial))throw Error("此文件编号已经封存，请使用新编号");
  const r={id:uid(),serial,title:serial+" · "+title,series:reportDiff.identity(cfg),author:actor(),status:"报送稿已封存",created:new Date().toLocaleString(),html:content,seal};
  localStorage.setItem(key,JSON.stringify([r,...list]));
  openSnapshot(r,false);
 }
 async function compareSnapshots(id,base,cross=false){
  const list=team?(await api({action:"list"})).items:get(key,[]);
  const matches=cross?reportDiff.periods(list,id):reportDiff.earlier(list,id),current=list.find(r=>r.id===id);
  if(!matches.length||base&&!matches.some(r=>r.id===base))throw Error("没有同基金、对象、报告类型与期间的可比旧稿");
  const selected=base||matches[0].id;
  const load=k=>team?api({action:"read",id:k}):list.find(x=>x.id===k);
  const [old,now]=await Promise.all([load(selected),load(id)]);
  await Promise.all([verifyFile(old),verifyFile(now)]);
  const choices=matches.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===selected?"selected":"")+'>'+esc([cross?JSON.parse(r.series)[3]:"",r.created,r.author,r.status,r.id.slice(0,8)].filter(Boolean).join(" · "))+'</option>').join("");
  modal(cross?"跨期对比":"版本对比",'<div class="rd-view"><h3>'+esc(current.title)+'</h3><div class="bar"><label>选择基准稿 <select id="rd-base">'+choices+'</select></label>'+btn("更新对比",cross?"rs-cross":"rs-compare",id)+'</div>'+
   previousReview(old)+reportDiff.render(old,now)+'<div class="bar">'+btn("查看基准稿","rs-open",selected)+btn("查看当前稿","rs-open",id)+
   (team&&now.status==="待复核"&&now.author!==actor()&&["管理员","审批人"].includes(team.user.role)?btn("复核当前稿","rs-review",id,"primary"):"")+'</div></div>',false,btn("返回版本列表","rs-archive","","link"));
  $("#modal").scrollTop=0;
 }
 async function delivery(){
  const {items}=await teamRequest("report-delivery",{});
  const states=["未授权","已授权待调阅","已调阅待确认","已收悉","授权已失效"];
  const counts=states.map(s=>items.filter(r=>r.status===s).length);
  const display=t=>t?esc(t.slice(0,19).replace("T"," ")):"—";
  modal("LP 报告交付跟踪",'<p>仅列已签发版本。未授权按版本计，其余按版本和账号计。调阅表示成功获取报告，收悉由账号主动确认，不代表认可内容。</p>'+
   '<div class="bar"><input id="delivery-query" aria-label="搜索报告或账号" placeholder="搜索报告、版本号或账号"><select id="delivery-filter" aria-label="交付状态"><option value="">全部状态</option>'+
   states.map((s,i)=>'<option value="'+s+'">'+s+'（'+counts[i]+'）</option>').join("")+'</select>'+btn("刷新","rs-delivery")+'</div><div id="delivery-results"></div>',false,btn("返回版本列表","rs-archive","","link"));
  const query=$("#delivery-query"),filter=$("#delivery-filter"),box=$("#delivery-results");
  function draw(){
   const q=query.value.trim().toLowerCase();
   const rows=items.filter(x=>(!filter.value||x.status===filter.value)&&[x.title,x.account,x.id].some(s=>s.toLowerCase().includes(q)));
   box.innerHTML='<p>共 '+rows.length+' 条记录</p>'+table(["报告及版本","账号","状态","授权时间","首次调阅","确认收悉","操作"],rows.map(x=>[
    esc(x.title)+'<br><small>'+esc(x.id.slice(0,10))+' · 签发 '+display(x.reviewed)+'</small>',esc(x.account||"—"),esc(x.status),display(x.granted),display(x.opened),display(x.confirmed),btn("查看版本","rs-open",x.id)
   ]));
  }
  query.oninput=filter.onchange=draw;draw();
 }
 async function archive(){
  const list=team?(await api({action:"list"})).items:get(key,[]);
  const seen=new Set(),comparable=new Set();
  for(let i=list.length-1;i>=0;i--){
   const r=list[i];if(!r.series)continue;
   if(seen.has(r.series))comparable.add(r.id);
   seen.add(r.series);
  }
  modal(scopedReader()?"授权签发报告":"历史版本与签发",'<p>'+(scopedReader()?"仅显示管理员单独授权的历史版本。":team?"提交后由其他审批人或管理员复核。LP 报告签发后仍需管理员逐版授权。已开启邮件推送的定时季报按配置发送。":"浏览器本地快照，正式签发需登录团队版。")+'</p>'+(team?.user.role==="管理员"?btn("LP 报告交付跟踪","rs-delivery"):"")+'<div class="ir-versions">'+table(["报告","创建时间","编制人","状态","操作"],list.map(r=>[esc(r.title),esc(r.created),esc(r.author),esc(r.status)+((team?r.pending:notesFor(r.id).filter(t=>!t.closed).length)||0?" · 待处理批注 "+(team?r.pending:notesFor(r.id).filter(t=>!t.closed).length):"")+(r.reviewer?" · "+esc(r.reviewer):""),btn("查看","rs-open",r.id)+btn("下载","rs-file",r.id)+(reportDiff.periods(list,r.id).length?btn("跨期对比","rs-cross",r.id):"")+(comparable.has(r.id)?btn("版本对比","rs-compare",r.id):"")+(team&&r.status==="草稿"&&r.author===actor()?btn("提交","rs-submit",r.id):"")+(team&&r.status==="待复核"&&r.author!==actor()&&["管理员","审批人"].includes(team.user.role)?btn("复核","rs-review",r.id):"")]))+'</div>');
 }
 const reviewKey=id=>key+".review."+id;
 const notesFor=id=>get(reviewKey(id),[]);
 const actions={annotate:"提出",reply:"回复",resolve:"已解决",reopen:"重新打开"};
 function paper(html){
  const t=document.createElement("template");t.innerHTML=html;
  return t.content;
 }
 function annotatePane(r){
  if(!r.threads)return "";
  const editable=!team||["草稿","待复核"].includes(r.status);
  const canClose=t=>!team||t.author===actor()||r.author!==actor()&&["管理员","审批人"].includes(team.user.role);
  const pending=r.threads.filter(t=>!t.closed).length;
  return '<div class="rs-discuss"><b>章节审稿 · '+pending+' 项待处理</b><p>'+(team?"未处理批注会阻止签发。":"仅保存在此浏览器。")+'批注不随报告导出。</p><label>定位章节<select id="rs-chapter">'+r.chapters.map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join("")+'</select></label>'+
   (editable?'<textarea rows="3" id="rs-idea" placeholder="写下需核对的数据或修改建议" aria-label="新批注" maxlength="1000"></textarea>'+btn("添加批注","rs-annotate",r.id,"primary"):"")+
   r.threads.map(t=>'<article data-topic="'+t.chapter+'" data-thread="'+esc(t.id)+'"><b>'+esc(r.chapters[t.chapter])+'</b> · '+(t.closed?"已解决":"待处理")+
    t.history.map(e=>'<small>'+esc(e.author+" · "+actions[e.action]+" · "+e.at)+'</small><div>'+esc(e.text)+'</div>').join("")+
    (editable?'<textarea aria-label="处理意见" placeholder="回复或填写处理依据" rows="2" maxlength="1000"></textarea>'+
     (!t.closed?btn("回复","rs-reply",t.id):"")+(canClose(t)?btn(t.closed?"重新打开":"标记解决",t.closed?"rs-reopen":"rs-resolve",t.id):""):"")+'</article>').join("")+'<p data-no-comments>此处暂无批注</p></div>';
 }
 function focusChapter(r,i){
  let html=r.html;
  if(i){
   const content=paper(html),heads=content.querySelectorAll("h2,h3"),head=heads[i-1];
   if(!head)throw Error("未找到该章节，请查看全文");
   const next=[...heads].slice(i).find(h=>h.tagName==="H2"||head.tagName==="H3");
   const range=document.createRange();range.selectNodeContents(content);range.setStartBefore(head);
   if(next)range.setEndBefore(next);
   const wrap=document.createElement("div");wrap.className="qr iv";
   wrap.append(range.cloneContents());
   html=[...content.querySelectorAll("style")].map(s=>s.outerHTML).join("")+wrap.outerHTML;
  }
  $("#rs-frame").srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;">'+html;
  if(!r.threads)return;
  for(const el of document.querySelectorAll(".rs-discuss article"))el.hidden=!!i&&+el.dataset.topic!==i;
  $(".rs-discuss [data-no-comments]").hidden=!!$(".rs-discuss article:not([hidden])");
 }
 async function discuss(a,v,b){
  const box=b.closest(".rs-proof"),r=box.report,el=b.closest("article"),chapter=+$("#rs-chapter").value;
  const t=el?r.threads.find(x=>x.id===v):null;
  const text=(el?el.querySelector("textarea"):$("#rs-idea")).value.trim();
  if(!text||text.length>1000)throw Error("请填写 1 至 1000 字意见");
  const comment=$("#rs-comment")?.value||"";
  const unsent=new Map([...box.querySelectorAll("textarea")].filter(x=>x.value&&x!== (el?el.querySelector("textarea"):$("#rs-idea"))).map(x=>[x.closest("article")?.dataset.thread||"",x.value]));
  if(team){
   await api({action:a,id:r.id,chapter,thread:t?.id,version:t?.history.length,text});
  }else{
   const list=notesFor(r.id);
   const topic=t?list.find(x=>x.id===v):{id:uid(),author:actor(),chapter,closed:false,history:[]};
   if(!topic||t&&topic.history.length!==t.history.length)throw Error("批注有更新，请重新打开");
   topic.history.push({author:actor(),at:new Date().toLocaleString(),action:a,text});
   topic.closed=a==="resolve";
   if(!t)list.unshift(topic);
   localStorage.setItem(reviewKey(r.id),JSON.stringify(list));
  }
  const updated=team?await api({action:"read",id:r.id}):r;
  if(!box.isConnected)return;
  openSnapshot(updated,box.review&&updated.status==="待复核",chapter);
  if($("#rs-comment"))$("#rs-comment").value=comment;
  for(const x of document.querySelectorAll(".rs-discuss textarea"))x.value=unsent.get(x.closest("article")?.dataset.thread||"")||"";
 }
 function checkChildren(r){
  if(team)return r.childCheck;
  if(!r.series)return;
  let scope;
  try{scope=JSON.parse(r.series)}catch{return}
  if(!Array.isArray(scope))return;
  const [fund,kind,,quarter]=scope;
  if(kind!=="母基金穿透报告"||fund==="sample"||!/^20\d{2}Q[1-4]$/.test(quarter))return;
  const root=[...db.自管基金,...db.参股基金].find(f=>f.id===fund);
  if(!root)return {error:"原基金档案已不可用，无法核对报送。"};
  return {fund,quarter,html:reportLibrary.childChapter(db,investor.trace(db,root).rows,quarter,root)};
 }
 function childRows(html){
  const heading=[...paper(html).querySelectorAll("h2")].find(h=>h.textContent==="子基金季度报送"&&
   (h.nextElementSibling?.matches(".qr-call")||h.nextElementSibling?.textContent==="当前持仓没有可识别的下级基金。"));
  if(!heading)return null;
  const lead=heading.nextElementSibling;
  if(lead.matches("p"))return [];
  const grid=lead.nextElementSibling?.querySelector("table");
  if(!grid||grid.rows[0]?.cells.length!==7)return null;
  const positions=new Map(),flows=new Map();
  for(let block=lead.nextElementSibling;block&&!block.matches("h2");block=block.nextElementSibling){
   for(const tag of block.querySelectorAll("[data-flow-fund]")){
    const id=tag.dataset.flowFund;
    if(!flows.has(id))flows.set(id,[]);
    flows.get(id).push(Array.from(tag.closest("tr").cells,c=>c.textContent).slice(1).join(" · "));
   }
   for(const tag of block.querySelectorAll("[data-position-fund]")){
    const id=tag.dataset.positionFund;
    if(!positions.has(id))positions.set(id,[]);
    positions.get(id).push(Array.from(tag.closest("tr").cells,c=>c.textContent).slice(1).join(" · "));
   }
  }
  return Array.from(grid.tBodies[0].rows,row=>{
   const id=row.querySelector("[data-child-id]")?.dataset.childId;
   return {id,values:[...Array.from(row.cells,c=>c.textContent),(positions.get(id)||[]).sort().join("；")||"未附",(flows.get(id)||[]).sort().join("；")||"未附"]};
  });
 }
 function childNotice(r){
  if(scopedReader()||!r.html.includes("<h2>子基金季度报送</h2>"))return "";
  try{
   const check=checkChildren(r);
   if(!check)return "";
   if(check.error)return "<p>"+esc(check.error)+"</p>";
   const old=childRows(r.html),live=childRows(check.html);
   if(!old||!live)throw Error();
   const byId=old.concat(live).every(x=>x.id);
   const map=rows=>new Map(rows.map(x=>[byId?x.id:x.values[0],x.values]));
   const a=map(old),b=map(live),changes=[];
   if(a.size!==old.length||b.size!==live.length)return "<p>存在同名或重复基金，无法自动核对，请人工复核。</p>";
   const labels=["名称","路径数","报送状态","期末净资产","上季净资产","较上季增减","入账日","随报直投持仓","季度项目流水"];
   for(const id of new Set([...a.keys(),...b.keys()])){
    const before=a.get(id),after=b.get(id),fund=esc((after||before)[0]);
    if(!before||!after)changes.push([fund,"持仓范围",before?"已纳入":"未纳入",after?"已纳入":"未纳入"]);
    else labels.forEach((label,i)=>{
     if(before[i]!==after[i])changes.push([fund,label,esc(before[i]),esc(after[i])]);
    });
   }
   function duplicateRows(html){
    const start=paper(html).querySelector("[data-overlap-summary]");
    if(!start)return null;
    const lines=[start.textContent];
    for(let x=start.nextElementSibling;x&&!x.matches("h2,[data-overlap-end]");x=x.nextElementSibling){
     for(const row of x.querySelectorAll("tbody tr"))lines.push([...row.cells].map(c=>c.textContent).join(" · "));
    }
    return lines;
   }
   const prior=duplicateRows(r.html),current=duplicateRows(check.html);
   if(prior&&current){
    const diff=(a,b)=>{
     const counts=new Map();
     for(const line of b)counts.set(line,(counts.get(line)||0)+1);
     return a.filter(line=>{
      if(!counts.get(line))return true;
      counts.set(line,counts.get(line)-1);return false;
     });
    };
    const removed=diff(prior,current),added=diff(current,prior);
    if(removed.length||added.length)changes.push(["跨基金核对","重复投资明细",esc(removed.join("；")||"—"),esc(added.join("；")||"—")]);
   }
   const title=check.quarter+" 子基金报送 · "+(team?"底稿版本 "+check.revision:"当前本地台账");
   if(!changes.length)return "<p>"+esc(title)+" · 与快照列示一致</p>";
   const jump=team&&team.revision!==check.revision?"请先刷新工作区再编制。":btn("打开最新报告","rs-childLatest",r.id);
   return '<details open class="fl-warn"><summary>'+esc(title)+" · "+changes.length+" 项变化</summary>"+
    '<p>金额单位为万元。原快照保持不变，新报告使用当前模板，需重新核对分析稿。'+jump+'</p>'+
    table(["子基金","变化项","快照","当前"],changes)+"</details>";
  }catch{return "<p>子基金报送核对失败，请人工复核。</p>"}
 }
 function openSnapshot(r,review,chapter=0){
  if(!team){
   r.chapters=["全文",...[...paper(r.html).querySelectorAll("h2,h3")].map(x=>x.textContent.trim().slice(0,120)||"未命名章节")];
   r.threads=notesFor(r.id);
  }
  const feedback=review?'<label>复核意见（退回必填）<textarea id="rs-comment" maxlength="1000" style="width:100%"></textarea></label>':r.comment?'<p>复核意见 · '+esc(r.comment)+'</p>':"";
  const access=r.access?.length?'<h3>授权账号调阅记录</h3><p>次数统计成功获取报告的请求，不代表已阅读或同意。</p>'+table(["账号","首次获取","最近获取","次数"],r.access.map(x=>[esc(x.account),esc(x.first_at),esc(x.last_at),x.opens])):"";
  modal("版本预览",filingTools(r)+'<p>'+esc(r.title+" · "+r.status+" · "+r.created+(r.digest?" · 底稿版本 "+r.revision+" · SHA-256 "+r.digest.slice(0,16)+"…":"")+(r.reviewer?" · "+r.reviewer+" "+r.reviewed:"")+(r.delivery?" · 邮件"+r.delivery:""))+'</p>'+(r.seal?'<p style="overflow-wrap:anywhere">已核验 SHA-256　'+esc(r.seal)+'</p>'+btn("下载封存件","rs-file",r.id,"primary")+btn("返回版本列表","rs-archive"):"")+childNotice(r)+'<div class="rs-proof"><iframe id="rs-frame" title="只读快照" sandbox style="border:1px solid #ddd;width:100%;height:50vh"></iframe>'+annotatePane(r)+'</div>'+feedback+access+(review?btn("退回","rs-reject",r.id)+btn("确认签发","rs-approve",r.id,"primary"):""),false,r.seal?"":btn("返回版本列表","rs-archive","","link"));
  const box=$(".rs-proof");box.report=r;box.review=review;
  if(r.threads){
   const picker=$("#rs-chapter");
   picker.value=String(chapter);
   let selected=chapter;
   const ideas=new Map();
   picker.onchange=()=>{
    const input=$("#rs-idea");
    if(input){ideas.set(selected,input.value);input.value=ideas.get(+picker.value)||""}
    selected=+picker.value;
    focusChapter(r,selected);
   };
  }
  focusChapter(r,chapter);
 }
 const showDraft=async()=>{
  const cfg=snapshot(),{kind}=cfg;
  if(kind==="LP 运营报告"||scopedReader())throw Error("当前报告不开放撰稿");
  const before=scope(),article=$(".qr"),store=await reportDrafts.connect(cfg);
  if(before!==scope()||article!==$(".qr"))throw Error("报告已切换，请重新打开撰稿窗口");
  const previous=draftText(kind)?draft.raw:"";
  reportEvidence.open(article,previous,team?.services.model,(raw,text)=>{
   if(scope()!==before)throw Error("报告版本已变化，请重新生成");
   draft={kind,scope:before,raw,text};$("#modal").close();render();
  },store);
 };
 async function action(a,v,b){
  const close=()=>$("#modal").close();
  if(a==="institution"){
   const style=identity();
   modal("机构模板",'<p>统一当前工作区所有基金报告的出品单位与封面色。章节沿用各报告的设计，历史版本和已配置的调度保持原样。</p><div class="fields"><label>出品机构<input id="org-title" maxlength="48" required value="'+esc(style.brand||systemName)+'"></label><label>封面主题<select id="org-color"><option value="navy">深蓝</option><option value="teal">松绿</option><option value="plum">深紫</option></select></label></div><p>'+(team?"保存后团队成员同步即可使用。":"设置保存在本浏览器当前数据空间。")+'</p>'+btn("应用机构模板","rs-applyOrg","","primary")+(style.brand?btn("恢复各报告设置","rs-clearOrg"):""));
   $("#org-color").value=style.theme||"navy";return;
  }
  if(a==="applyOrg"||a==="clearOrg"){
   if(team&&team.user.role!=="管理员")throw Error("仅管理员可配置机构模板");
   const brand=$("#org-title").value.trim(),theme=$("#org-color").value;
   if(a==="applyOrg"&&!brand)throw Error("请填写机构名称");
   const old=db;
   db=structuredClone(db);
   if(a==="clearOrg")delete db.settings.reportIdentity;
   else db.settings.reportIdentity={brand,theme};
   try{await persist()}catch(e){db=old;throw e}
   close();render();notice("报告模板已更新");return;
  }
  if(team&&a==="teamSeal"){
   const r=$(".rs-proof").report;
   return modal("报送稿封存",'<h3>'+esc(r.title)+'</h3><p>签发人　'+esc(r.reviewer)+'　'+esc(r.reviewed)+'</p><div class="fields"><label>报送对象<input required id="org-target" maxlength="80"></label><label>文件编号<input required id="org-number" maxlength="50"></label></div><p>将原始签发快照与签发记录一并封存，每版限一次。不会发送给外部，也不会改变访问授权。</p>'+btn("确认封存","rs-confirmSeal",v,"primary"),false,btn("返回版本","rs-open",v,"link"));
  }
  if(team&&a==="confirmSeal"){
   await api({action:"seal",id:v,serial:$("#org-number").value.trim(),recipient:$("#org-target").value.trim()});
   return openSnapshot(await api({action:"read",id:v}),false);
  }
  if(team&&a==="getSeal"){
   const item=await api({action:"filing",id:v});
   if(await checksum(item.html)!==item.digest)throw Error("封存件校验未通过");
   return download(new Blob([item.html],{type:"text/html;charset=utf-8"}),item.serial+"-签发存档件.html");
  }
  if(!team&&a==="seal")return prepareFile();
  if(!team&&a==="freeze")return freeze();
  if(a==="cross")return compareSnapshots(v,$("#rd-base")?.value,true);
  if(a==="layout"||a==="defaultLayout")return designLayout(a==="defaultLayout");
  if(a==="addPart"){
   const box=$("#rs-parts"),kind=snapshot().kind;
   if(box.querySelectorAll(".rs-extra").length>=8)throw Error("最多添加 8 个分析章节");
   box.firstElementChild.insertAdjacentHTML("afterend",reportSections.editor(kind));
   box.firstElementChild.nextElementSibling.querySelector("select").focus();
   previewLayout();return;
  }
  if(a==="dropPart"){b.closest(".rs-extra").remove();previewLayout();return}
  if(a==="earlier"||a==="later"){
   const row=b.closest(".rs-extra")||b.closest(".rs-line"),up=a==="earlier",other=up?row.previousElementSibling:row.nextElementSibling;
   if(other){if(up)other.before(row);else other.after(row);previewLayout()}
   return;
  }
  if(a==="saveLayout"){
   const layout=readLayout();
   if(layout.blocks.some(x=>x.source==="文字说明"&&!x.note))throw Error("请填写文字说明内容");
   const target=snapshot();
   if(target.note&&!confirm("应用模板将清除当前未保存的分析稿，继续吗？"))return;
   localStorage.setItem(layoutKey(target.kind,target.subject),JSON.stringify(layout));draft=null;close();render();return}
  if(a==="plans")return plans();
  if(a==="planSave"){await api({...snapshot(),note:"",action:"planSave",day:Number($("#rs-runDay").value)});return plans()}
  if(a==="pausePlan"||a==="startPlan"){await api({action:"planToggle",id:v,enabled:a==="startPlan"});return plans()}
  if(a==="template")return template();
  if(a==="load"){
   const choice=designs()[Number($("#rs-preset").value)];
   if(choice)template(withBrand({...standard,...choice[1]}),Number($("#rs-preset").value));
   return;
  }
  if(a==="copy"){
   const name=$("#rs-save-name").value.trim();
   if(!name||designs().some(([n])=>n===name))throw Error("请填写未使用的模板名称");
   const cfg=readDesign();
   localStorage.setItem(libraryKey(),JSON.stringify([...get(libraryKey(),[]),[name,cfg]]));
   template(cfg);$("#rs-preset").value=String(designs().length-1);notice("已另存为个人模板");return;
  }
  if(a==="token"){
   const row=b.closest(".rs-extra"),input=row.querySelector(".rs-comment"),field=row.querySelector(".rs-insert select").value;
   if(field==="图表摘要"&&row.querySelector(".rs-source").value==="文字说明")throw Error("请选择图表数据源后再插入图表摘要");
   const token="{"+field+"}";
   if(input.value.length+token.length-(input.selectionEnd-input.selectionStart)>input.maxLength)throw Error("分析说明超过字数限制");
   input.setRangeText(token,input.selectionStart,input.selectionEnd,"end");
   input.focus();input.dispatchEvent(new Event("input",{bubbles:true}));return;
  }
  if(a==="addBlock"||a==="commentary"){
   if($("#rs-order").querySelectorAll(".rs-extra").length>=8)throw Error("最多添加 8 个分析章节");
   const first=$("#rs-order").firstElementChild;
   const summary=a==="commentary"?{title:"管理人经营点评",source:"基金业绩",style:"折线图",metrics:["DPI","TVPI"],note:"{季度}，{基金}的 TVPI 为 {TVPI}，{环比点评TVPI}，{同比点评TVPI}。DPI 为 {DPI}，{环比点评DPI}。\n季末共关联 {项目数} 个项目，其中 {已报项目数} 个有唯一季报，待核 {待核项目数} 个。本季新增风险记录 {新增风险数} 条。"}:undefined;
   first.insertAdjacentHTML("afterend",editor(summary));
   syncEditor(first.nextElementSibling);
   selections.set($("#rs-preview"),first.nextElementSibling);
   first.nextElementSibling.querySelector(".rs-name").focus();
   preview();return;
  }
  if(a==="removeBlock"){b.closest(".rs-extra").remove();preview();return}
  if(a==="up"||a==="down"){const r=b.closest(".rs-extra")||b.parentNode;if(a==="up")r.previousElementSibling?.before(r);else r.nextElementSibling?.after(r);preview();return}
  if(a==="apply"||a==="reset"){
   if(a==="reset")localStorage.removeItem(userKey());
   else{
    localStorage.setItem(userKey(),JSON.stringify(readDesign()));
   }
   draft=null;close();render();return;
  }
  if(a==="ai")return await showDraft();
  if(a==="word"||a==="ppt")return reportOffice.exportFile(a,$(".qr"));
  if(a==="batch")return startBatch();
  if(a==="save"){
   const cfg=snapshot();
   if(team){if(cfg.fund==="sample")throw Error("独立演示数据不进入团队签发库");await api({...cfg,action:"create"})}
   else{
    const html=investor.screen(true);
    if(!html)throw Error("报告对象或期间无效，请重新选择");
    const object=$("#iv-lp")||$("#rl-project");
    const title=[$("#iv-root").selectedOptions[0]?.textContent,cfg.kind,object?.selectedOptions[0]?.textContent,cfg.quarter].filter(Boolean).join(" · ");
    localStorage.setItem(key,JSON.stringify([{title,series:reportDiff.identity(cfg),id:uid(),author:actor(),status:"本地留档",created:new Date().toLocaleString(),html},...get(key,[])]));
   }
   return archive();
  }
  if(Object.hasOwn(actions,a))return discuss(a,v,b);
  if(a==="compare")return compareSnapshots(v,$("#rd-base")?.value);
  if(a==="childLatest"){
   const report=$(".rs-proof")?.report;
   if(!report||report.id!==v||scopedReader())return;
   const check=checkChildren(report);
   if(!check||check.error||team&&team.revision!==check.revision)throw Error("请刷新后重新核对报告");
   close();navigate("投资报告",check.fund,"母基金穿透报告",check.quarter);return;
  }
  if(a==="delivery")return delivery();
  if(a==="archive")return archive();
  if(["open","review","file"].includes(a)){
   const r=team?await api({action:"read",id:v}):get(key,[]).find(x=>x.id===v);
   await verifyFile(r);
   if(a==="file")return download(new Blob([r.html],{type:"text/html;charset=utf-8"}),r.title+"-"+r.id.slice(0,8)+".html");
   return openSnapshot(r,a==="review");
  }
  if(["submit","approve","reject"].includes(a)){await api({action:a,id:v,comment:$("#rs-comment")?.value||""});return archive()}
  if(a==="schedule"){
   if(!team||team.user.role!=="管理员"||rid==="sample")return modal("季度调度","请由团队管理员在业务基金中设置季度任务。独立示例与本地演示不推送。");
   const cfg=await api({action:"config",fund:snapshot().fund});
   modal("季度调度",'<p>每季度首月指定日 09:00 后生成上一季度草稿。服务恢复后补本季度到期任务。采用当前模板，不包含手写稿。</p><label>日期<input id="rs-day" type="number" min="1" max="28" value="'+cfg.day+'"></label><label><input type="checkbox" id="rs-enable" '+(cfg.enabled?"checked":"")+'>启用生成</label><label><input id="rs-mail" type="checkbox" '+(cfg.mail?"checked ":"")+(cfg.recipient?"":"disabled")+'>签发后推送至 '+esc(cfg.recipient||"未配置专用收件人")+'</label><p>推送仅适用于定时生成并经复核签发的版本。失败后请查看任务记录。</p>'+btn("保存调度","rs-config","","primary"));return;
  }
  if(a==="config"){
   await api({action:"configure",fund:snapshot().fund,template:prefs(),day:Number($("#rs-day").value),enabled:$("#rs-enable").checked,mail:$("#rs-mail").checked});
   close();notice("季度调度已保存");
  }
 }
 document.addEventListener("click",async e=>{
  const link=e.target.closest(".qr-contents a");
  if(link){
   e.preventDefault();
   const h=link.closest(".qr").querySelector(link.hash)?.nextElementSibling;
   if(h){h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:"start"})}
   return;
  }
  const b=e.target.closest('[data-a^="rs-"]');if(!b||b.disabled)return;
  b.disabled=true;
  try{await action(b.dataset.a.slice(3),b.dataset.v,b)}catch(err){showFailure(err)}finally{b.disabled=false}
 });
 window.addEventListener("hashchange",()=>{draft=null});
 function decisionVersions(project){
  return get(key,[]).filter(r=>{
   try{
    const [fund,kind,id]=JSON.parse(r.series);
    return fund&&fund!=="sample"&&kind==="投资决策报告"&&id===project&&!!r.html;
   }catch{return false}
  });
 }
 return {decisionVersions,batchButton,tokens,layout,format,tools,versionTools,names,prefs,withTemplate,metrics,visuals,presets};
})();
