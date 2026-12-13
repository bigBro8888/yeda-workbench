"use strict";
const enterpriseDesk=(()=>{
 const {name,val}=strategyMath;
 const fmt=(v,s="")=>val(v)==null?"—":Number(v).toLocaleString("zh-CN",{maximumFractionDigits:2})+s;
 const b=(t,a,v="",cls="")=>btn(t,"ed-"+a,v,cls);
 const rows=p=>db.notes[p.id]?.产业关系||[];
 const people=()=>db.直投项目管理;
 const find=id=>people().find(x=>x.id===id);
 const kinds=["上游供应商","下游客户","股东"];
 const jump=(p,t)=>btn(t,"cloudGo",JSON.stringify(["直投项目管理",p.id]),"link");
 function seedEdges(p,i){
  const location=p.运营主体所在地||"滨海";
  const pair=({"集成电路":["晶圆与封装材料","终端设备制造"],"高端通用设备":["精密铸件","海洋工程服务"],"生物医药":["医用原料","医疗器械经销"],"人工智能":["算力设备","工业应用集成"]})[p.清科行业]||["配套部件","行业应用"];
  return [{kind:kinds[0],company:location+"云岭配套有限公司",segment:pair[0]},
   ...(i%4===2?[]:[{kind:kinds[1],company:"海澜"+location+"实业有限公司",segment:pair[1]}]),
   {kind:kinds[2],company:p.企业简称+"创始团队持股平台",segment:"创始股东"}].map((x,j)=>({...x,id:p.id+"-link-"+j,evidence:"模拟访谈及股东名册 · "+p.id+" / "+(j+1)}));
 }
 function chain(ps){
  const sectors=[...new Set(ps.map(p=>p.清科行业||"未分类"))];
  const sector=sectors.includes(sub)?sub:"";
  const pool=ps.filter(p=>!sector||(p.清科行业||"未分类")===sector);
  const p=pool.find(x=>x.id===detailMode)||pool.find(x=>rows(x).length)||pool[0];
  if(!p)return panel("当前基金未关联可见的直投项目。");
  const select=(title,k,list,current)=>'<label>'+title+'<select data-chain="'+k+'">'+list.map(([id,t])=>'<option value="'+esc(id)+'" '+(current===id?"selected":"")+'>'+esc(t)+'</option>').join("")+'</select></label>';
  const links=(x,k)=>rows(x).filter(r=>r.kind===k);
  const column=k=>'<div><strong>'+k+'</strong>'+(links(p,k).map(r=>{
   const matches=people().filter(x=>x.企业全称===r.company);
   return '<article><b>'+esc(r.company)+'</b><p>'+esc(r.segment)+'</p><small>'+esc(r.evidence)+'</small>'+(matches.length===1?b("查看同名项目","profile",matches[0].id,"link"):"")+'</article>';
  }).join("")||'<article>缺少已登记关系<br>请核对尽调底稿</article>')+'</div>';
  return panel('<div class="sd"><div class="sd-head"><h3>产业链图谱</h3>'+select("行业","sector",[["","全部行业"],...sectors.map(s=>[s,s])],sector)+select("中心企业","project",pool.map(r=>[r.id,name(r)]),p.id)+'</div>'+
   '<div class="sd-chain">'+column(kinds[0])+'<div><strong>项目企业</strong><article><b>'+esc(name(p))+'</b><p>'+esc(p.主营业务)+'</p>'+b("企业全景","profile",p.id,"link")+' '+jump(p,"项目档案")+'</article></div>'+column(kinds[1])+'</div>'+
   '<div class="sd-head"><h3>上下游覆盖 · '+pool.length+' 个项目</h3>'+(writable()?b("维护关系","edit",p.id,"primary"):"")+'</div>'+
   '<p class="sd-note">仅显示登记的直接关系。缺口表示资料待补，不代表企业不存在该类客户或供应商。同名档案须核对统一社会信用代码。</p>'+
   table(["项目","行业","供应商","客户","资料缺口","操作"],pool.map(x=>{
    const gaps=kinds.slice(0,2).filter(k=>!links(x,k).length);
    return [b(name(x),"profile",x.id,"link"),esc(x.清科行业),links(x,kinds[0]).length,links(x,kinds[1]).length,esc(gaps.join("、")||"两侧已登记"),btn("定位","cloudGo",JSON.stringify(["驾驶舱",rid,"产业链图谱",sector,x.id]),"link")];
   }))+'</div>');
 }
 function edit(p){
  const row=x=>'<div class="ed-line"><select aria-label="关系">'+kinds.map(k=>'<option '+(k===x.kind?"selected":"")+'>'+k+'</option>').join("")+'</select>'+[["company","企业或股东名称"],["segment","环节或身份"],["evidence","依据及编号"]].map(([key,t])=>'<input required maxlength="150" placeholder="'+t+'" aria-label="'+t+'" value="'+esc(x[key]||"")+'">').join("")+b("移除","remove","","link")+'</div>';
  modal("产业关系 · "+name(p),'<p>请填写关系主体、环节及核实依据。保存后更新该项目档案。</p><div id="ed-lines">'+rows(p).map(row).join("")+'</div>'+b("添加一行","add")+' '+b("保存关系","save",p.id,"primary"));
  const box=$("#ed-lines");box.template=row({});
  box.original=JSON.stringify(rows(p));
  if(!rows(p).length)box.innerHTML=box.template;
 }
 async function save(p){
  if(!writable()||!p)return;
  const el=$("#ed-lines"),changed=new Set();
  if(el.original!==JSON.stringify(rows(p)))throw Error("记录已变化，请重新打开核对");
  const entries=[...el.querySelectorAll(".ed-line")].map(line=>{
   const [kind,company,segment,evidence]=[...line.querySelectorAll("input,select")].map(i=>i.value.trim());
   const key=JSON.stringify([kind,company]);
   if(!company||!segment||!evidence||changed.has(key))throw Error("请补齐各列并核对重复主体");
   changed.add(key);
   return {id:rows(p).find(r=>r.kind===kind&&r.company===company)?.id||uid(),kind,company,segment,evidence};
  });
  if(entries.length<rows(p).length&&!confirm("确认移除未保留的关系记录？"))return;
  const old=db;db=structuredClone(db);
  (db.notes[p.id]??={}).产业关系=entries;
  logs(p.id,"更新产业关系");
  try{await persist()}catch(e){db=old;throw e}
  $("#modal").close();render();notice("已更新产业关系");
 }
 function financial(p){
  const {current:c,last,currency}=projectProfile.model(db,p);
  if(!c)return "<p>未找到可识别的财务报表，请补齐原件。</p>";
  const list=[c,last].filter(Boolean);
  return '<p>金额单位 · '+esc(currency||"币种待核")+'万元。营业收入和净利润为本年累计值。</p>'+table(["期间","营业收入","净利润","净利率","总资产","资产负债率","核对"],list.map(x=>[esc(x.text),fmt(x.sales),fmt(x.profit),fmt(x.margin,"%"),fmt(x.assets),fmt(x.leverage,"%"),esc(x.gap||"已登记")]))+
    (last?.sales>0&&c.sales!=null?'<p>营业收入同比变动 '+fmt((c.sales/last.sales-1)*100,"%")+'。</p>':"");
 }
 function company(p){
  const n=db.notes[p.id]||{},all=rows(p);
  const risks=(n.重大风险事项||[]).filter(intakeCore.openRisk);
  const investments=allFunds().flatMap(f=>(db.notes[f.id]?.已投项目信息||[]).filter(x=>investor.resolve(db,"已投项目信息",x)===p).map(x=>[esc(name(f)),esc(x.生效日期),esc(x.失效日期||"未登记结束"),fmt(x["权益比例（%）"],"%"),fmt(x["累计已投金额（万元）"])]));
  const rounds=n.后续融资情况||[];
  return '<h2>企业与业务</h2><p>'+esc([p.统一社会信用代码,p.清科行业,p.运营主体所在地,p.项目状态,p.项目经理].filter(Boolean).join("　·　"))+'</p><p>'+esc(p.主营业务||p.经营范围||"主营业务待核实")+'</p>'+
   (all.length?table(["关系","主体","环节或身份","核实依据"],all.map(x=>[esc(x.kind),esc(x.company),esc(x.segment),esc(x.evidence)])):"<p>尚未登记股东或上下游资料。</p>")+
   '<h2>投资与融资</h2>'+(investments.length?table(["直接投资方","生效日","截止日","登记权益","累计已投"],investments):"<p>尚无直接投资记录。</p>")+
   (rounds.length?table(["融资时间","轮次","出资主体","融资总额","投后估值"],rounds.map(r=>[esc(r.融资时间),esc(r.企业融资轮次),esc(r.出资主体),fmt(r["本轮融资总金额（万元）"]),fmt(r["本轮融资后估值（万元）"])])):"")+
   '<h2>经营与财务</h2>'+financial(p)+'<h2>风险与跟进</h2>'+
   (risks.length?table(["日期","级别","风险内容"],risks.map(r=>[esc(r.发生日期),esc(r.风险级别),esc(r.风险内容)])):"<p>无未关闭的已登记重大风险。</p>")+
   (n.项目跟进||[]).slice(0,3).map(r=>'<p>'+esc([r.跟进日期,r.事项名称,r.跟进内容].filter(Boolean).join("　"))+'</p>').join("");
 }
 function profile(p){
  modal("企业全景 · "+name(p),'<div class="sd"><div class="sd-bar">'+jump(p,"项目档案")+b("生成尽调报告","dd",p.id,"primary")+'</div><style>'+quarterly.css+'</style><div class="qr">'+company(p)+'</div></div>');
 }
 function paper(p,source=""){
  const tasks=committee.brief(db,p.id),todo=tasks.filter(committee.attention),signals=riskMonitor.signals(db,day()).filter(x=>x.owner===p.id);
  const raw=quarterly.cover("项目尽职调查报告",{基金名称:name(p)},day(),showingDemo,"核查底稿 · 待复核")+
   '<h2>核查摘要</h2><div class="qr-call">已登记 '+tasks.length+' 项专项核查，完成复核 '+tasks.filter(x=>x.status==="已复核").length+' 项。'+(tasks.length?todo.length+" 项须在上会前说明。":"尚未建立专项任务。")+'系统筛查出 '+signals.length+' 条需关注线索。仅基于当前档案及所选材料生成，结论须由经办人复核。</div>'+
   company(p)+'<h2>专项核查结论</h2>'+(tasks.length?table(["专项","事项","负责人","状态","结论及依据"],tasks.map(x=>[esc(x.area),esc(x.title),esc(x.owner),esc(x.status),esc([x.level,x.finding,x.basis,x.review].filter(Boolean).join(" · "))])):"<p>请先分配尽调任务。</p>")+
   '<h2>需跟进事项</h2>'+todo.map(x=>'<p>'+esc([x.area,x.title,x.owner,x.due,x.status].join(" · "))+'</p>').join("")+
   signals.map(x=>'<p>'+esc([x.type,x.level,x.body].join(" · "))+'</p>').join("")+
   (!signals.length&&!todo.length?"<p>当前没有触发跟进规则的记录，仍需核查原件。</p>":"")+source;
  return reportStudio.layout("项目尽职调查报告",raw,null,"")+"</div>";
 }
 function diligence(p){
  modal("尽调报告 · "+name(p),'<div class="sd"><div class="sd-bar"><label>补充材料<input type="file" accept=".pdf,.docx,.txt,.xlsx" id="ed-source"></label>'+b("解析材料","parse",p.id)+b("下载尽调报告","download",p.id,"primary")+'</div><p class="sd-note" id="ed-status">本机提取主体信息与风险关键词，命中内容附在报告末尾。仅本次预览，不改动原档。</p><style>'+quarterly.css+'</style><div id="ed-paper">'+paper(p)+'</div></div>',false,b("返回企业全景","profile",p.id,"link"));
  $("#ed-source").onchange=()=>{$("#ed-paper").innerHTML=paper(p);$("#ed-status").textContent="请点击解析材料核对原件。"};
 }
 async function parse(p){
  const input=$("#ed-source"),file=input.files[0],status=$("#ed-status");
  if(!file?.size||file.size>8388608||!/\.(pdf|docx|txt|xlsx)$/i.test(file.name))throw Error("请选择 8 MB 以内的 PDF、DOCX、TXT 或 XLSX");
  status.textContent="正在本机提取…";
  const text=await extractText(file,undefined,"\f");
  if(!input.isConnected||!$("#modal").open||file!==input.files[0])return;
  if(!text.trim())throw Error("未提取到正文，请核对原件");
  const hit=[p.企业全称,p.统一社会信用代码].some(x=>x&&text.replace(/\s/g,"").includes(x));
  if(!hit)throw Error("原件未识别到该企业全称或信用代码，未并入报告");
  const excerpts=text.split("\f").flatMap((page,i)=>page.split(/\r?\n/).flatMap((line,j)=>line.split(/[。；]+/).map(s=>({s:s.trim(),pos:(/\.pdf$/i.test(file.name)?"第 "+(i+1)+" 页 · ":"")+"提取行 "+(j+1)})))).filter(({s})=>/股东|注册资本|实缴|融资|营收|营业收入|负债|净利润|担保|诉讼|失信|质押|逾期|仲裁|处罚|违约|冻结/.test(s));
  const appendix='<h2>材料摘录</h2><p>'+esc(file.name)+' · 共 '+excerpts.length+' 条关键词命中，最多展示前 20 条，每条限 240 字。命中不代表风险成立。</p>'+excerpts.slice(0,20).map(x=>'<p>'+esc(x.pos+"　"+x.s.slice(0,240))+'</p>').join("");
  $("#ed-paper").innerHTML=paper(p,appendix);
  status.textContent="已匹配企业，提取 "+excerpts.length+" 条，请核对上下文后下载。";
 }
 let queue=[],batchToken=0;
 const openTasks=()=> (db.settings.intake||[]).filter(t=>["待填报","已退回"].includes(t.status));
 async function sample(){
  if(!showingDemo||team||!writable())return;
  const t=openTasks().find(x=>x.kind==="企业"&&x.status==="待填报"&&!x.values);
  if(!t)throw Error("目前没有空白的企业报送任务，请先创建任务");
  const picker=$("#ed-files");if(!picker||picker.disabled)return;
  await loadLocalScript("zip.min.js");
  const zip=new JSZip(),ns="http://schemas.openxmlformats.org/",rel=ns+"officeDocument/2006/relationships";
  const link=(kind,path)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+path+'"/></Relationships>';
  zip.file("[Content_Types].xml",'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.file("_rels/.rels",link("officeDocument","xl/workbook.xml"));
  zip.file("xl/_rels/workbook.xml.rels",link("worksheet","worksheets/sheet1.xml"));
  const main=ns+"spreadsheetml/2006/main";
  zip.file("xl/workbook.xml",'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="季度财报" sheetId="1" r:id="rId1"/></sheets></workbook>');
  const rows=[[t.name],[t.period+"　演示财报"],["金额单位：千元"],["本年累计营业收入",12800],["本年累计净利润",860],["总资产",34700],["总负债",12900],["从业人数",206]];
  const body=rows.map(([key,val],i)=>'<row r="'+(i+1)+'"><c r="A'+(i+1)+'" t="inlineStr"><is><t>'+esc(key)+'</t></is></c>'+(val==null?"":'<c r="B'+(i+1)+'"><v>'+val+'</v></c>')+'</row>').join("");
  zip.file("xl/worksheets/sheet1.xml",'<worksheet xmlns="'+main+'"><cols><col min="1" max="1" width="40" customWidth="1"/></cols><sheetData>'+body+'</sheetData></worksheet>');
  const blob=await zip.generateAsync({type:"blob"});
  if(picker.isConnected&&!picker.disabled)await loadFiles([new File([blob],t.period+"-季度财报示例.xlsx")]);
 }
 function batch(){
  if(!writable())return notice("仅有填报权限的成员可导入");
  modal("批量识别财报",'<div class="sd"><p>每份材料对应一个待填报或退回的季度任务。选择含主体全称及季度的原件，逐份确认后带入表单。已有数字保留，提交审核前请核对原件。</p><div class="sd-bar"><input id="ed-files" type="file" multiple accept=".pdf,.xlsx,.png,.jpg,.jpeg">'+(showingDemo&&!team?b("载入演示财报","sample"):"")+b("清空队列","clear")+'</div><p id="ed-progress" role="status"></p><div id="ed-fileset"></div><details><summary>可填报任务 · '+openTasks().length+' 项</summary>'+table(["主体","季度","状态"],openTasks().map(t=>[esc(t.name),esc(t.period),esc(t.status)]))+'</details><p class="sd-note">一次最多 12 份，每份不超过 8 MB。识别在本机完成，队列保留到清空或刷新。提交时将原件随表单交给原有审核流程。</p></div>');
  $("#ed-files").onchange=e=>loadFiles([...e.target.files]);
  drawQueue();
 }
 function drawQueue(){
  const target=$("#ed-fileset");if(!target)return;
  const available=openTasks();
  target.innerHTML=queue.map((x,i)=>{
   const t=available.find(t=>t.id===x.id),duplicated=t&&queue.some(y=>x!==y&&y.id===x.id);
   const items=x.items||[];
   const status=x.error||(duplicated?"同一任务存在多份原件，请移除重复项":!t?"已处理或任务已更新":!items.length?"未识别到有效字段":items.length+" 项候选");
   return '<article class="ed-row"><div class="sd-head"><strong>'+esc(x.file.name)+'</strong><span>'+esc(status)+'</span>'+b("移除","drop",i,"link")+'</div>'+
   (t?'<p>'+esc(t.name+" · "+t.period)+'</p>':"")+
   (x.warnings||[]).map(s=>'<p class="sd-low">'+esc(s)+'</p>').join("")+
   (t&&items.length&&!duplicated?table(["选取","字段","原值","识别值（万元或人）","原件位置"],items.map((item,j)=>{
    const old=t.values?.[item.key],skip=old!=null&&old!=="";
    return [skip?"保留已填值":'<input aria-label="'+esc(item.key)+'" type="checkbox" data-index="'+j+'" '+(item.periodKnown&&!item.deSpaced?"checked":"")+'>',esc(item.key),esc(old??"—"),(item.deSpaced?esc(item.raw)+" → ":"")+esc(item.value),esc(item.source)+(item.deSpaced?" · 请核对数字间隔":"")];
   }))+b("带入填报表","use",i,"primary"):"")+'</article>';
  }).join("");
 }
 async function loadFiles(files){
  const token=++batchToken,progress=$("#ed-progress"),input=$("#ed-files");
  if(files.length+queue.length>12){progress.textContent="队列最多 12 份，请先移除部分材料";input.value="";return}
  input.disabled=true;
  for(const [i,file] of files.entries()){
   if(token!==batchToken||!progress.isConnected||!$("#modal").open)return;
   progress.textContent="正在识别 "+(i+1)+" / "+files.length;
   const row={file};
   try{
    if(!file.size||file.size>8388608||!/\.(xlsx|pdf|png|jpe?g)$/i.test(file.name))throw Error("文件类型或大小不符合要求");
    const sheets=await intakeReader.readFile(file);
    const text=sheets.map(s=>s.name+"\n"+s.rows.map(x=>x.cells.join(" ")).join("\n")).join("\n").replace(/\s/g,"");
    const periods=intakeReader.periods(text);
    if(periods.size!==1)throw Error("需有且仅有一个季度，请按季度拆分");
    const tasks=openTasks().filter(t=>t.name&&text.includes(t.name.replace(/\s/g,""))&&periods.has(t.period));
    if(tasks.length!==1)throw Error(tasks.length?"匹配到多个任务，请单独填报":"未匹配待填报任务，请核对季度和主体全称");
    const t=tasks[0];
    if((db.settings.intake||[]).some(y=>y.target!==t.target&&y.name&&text.includes(y.name.replace(/\s/g,""))))throw Error("材料包含其他报送主体，请拆分后重新核对");
    const result=intakeReader.scan(sheets,t.kind,t.period);
    Object.assign(row,{id:t.id,subject:t.target,period:t.period,...result});
   }catch(e){row.error=e.message}
   if(token!==batchToken||!progress.isConnected||!$("#modal").open)return;
   queue.push(row);
  }
  drawQueue();progress.textContent="识别完毕，请逐项核对";input.disabled=false;input.value="";
 }
 async function fill(but,index){
  const x=queue[index],task=openTasks().find(t=>t.id===x.id&&x.subject===t.target&&x.period===t.period);
  if(!task||$("#ed-files").disabled||!writable()||queue.filter(y=>y.id===x.id).length!==1)throw Error("任务已更新或存在重复原件，请重新核对");
  const selected=[...but.closest(".ed-row").querySelectorAll("input:checked")].map(i=>x.items[+i.dataset.index]);
  if(!selected.length)throw Error("请先勾选需填入的字段");
  await intakeDesk.openForm(task.id);
  const file=$("#intakeEvidence"),transfer=new DataTransfer();
  transfer.items.add(x.file);file.files=transfer.files;
  intakeReader.applyBatch(file,selected);
  file.closest("label").after(Object.assign(document.createElement("p"),{textContent:"已带入原件和所选字段，确认无误后再提交。"}));
  $("#dialogForm footer").insertAdjacentHTML("afterbegin",b("返回识别队列","batch","","link"));
 }
 document.addEventListener("change",e=>{
  const k=e.target.dataset.chain;
  if(k)navigate("驾驶舱",rid,"产业链图谱",k==="sector"?e.target.value:sub,k==="sector"?"":e.target.value);
 });
 document.addEventListener("click",async e=>{
  const but=e.target.closest('[data-a^="ed-"]');
  if(!but||but.disabled||scopedReader())return;
  const op=but.dataset.a.slice(3),id=but.dataset.v,p=find(id);
  but.disabled=true;
  try{
   if(op==="profile"&&p)return profile(p);
   if(op==="edit"&&p&&writable())return edit(p);
   if(op==="add")return $("#ed-lines").insertAdjacentHTML("beforeend",$("#ed-lines").template);
   if(op==="remove")return but.closest(".ed-line").remove();
   if(op==="save")return await save(p);
   if(op==="dd"&&p)return diligence(p);
   if(op==="parse"&&p)return await parse(p);
   if(op==="download"&&p)return strategyDesk.saveHtml($("#ed-paper .qr"),name(p)+"-尽职调查报告");
   if(op==="batch")return batch();
   if(op==="sample")return await sample();
   if(op==="clear"){queue=[];batchToken++;return batch()}
   if(op==="drop"){queue.splice(+id,1);return drawQueue()}
   if(op==="use")return await fill(but,+id);
  }catch(error){
   const status=$("#ed-status")||$("#ed-progress");if(status)status.textContent=error.message;
   else showFailure(error);
  }finally{but.disabled=false}
 });
 return {batch,chain,seedEdges};
})();
