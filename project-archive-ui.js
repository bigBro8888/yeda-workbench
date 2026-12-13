"use strict";
const archiveDesk=(()=>{
 const core=projectArchive,groups=core.sections,docs=()=>core.docs(db,rid),records=()=>core.entries(db,rid);
 const refs=()=>core.active(db,rid),doc=id=>docs().find(x=>x.id===id);
 const target=key=>records().find(r=>core.key(r)===key);
 const act=(label,op,val="",cls="link")=>btn(label,"ar-"+op,val,cls);
 const fileRefs=id=>refs().filter(x=>x.file===id);
 const rowRefs=key=>refs().filter(x=>core.key(x)===key);
 const fileLink=id=>act("业务引用 · "+fileRefs(id).length,"file",id);
 const rowLink=(section,id)=>groups.includes(section)&&id&&!scopedReader()?act("资料 · "+rowRefs(JSON.stringify([section,id])).length,"entry",JSON.stringify([section,id])):"";
 const project=()=>'<div class="ar-path"><span>所属项目</span>'+act(record().项目名称+" →","project")+'</div>';
 const heading=(label,extra="")=>'<div class="ar-head"><strong>'+esc(label)+'</strong>'+extra+'</div>';
 const list=(html,empty)=>'<div class="ar-list">'+(html||'<p>'+esc(empty)+'</p>')+'</div>';
 const line=(content,meta,controls="")=>'<div class="ar-line"><div>'+content+'<small>'+esc(meta.filter(Boolean).join(" · "))+'</small></div><div>'+controls+'</div></div>';
 const back=history=>history.length?act("‹ 返回"+history.at(-1).label,"back"):"";
 let history=[];
 function hub(){
  const ordered=[...docs()].sort((a,b)=>Number(b.类别==="会议纪要")-Number(a.类别==="会议纪要")||fileRefs(b.id).length-fileRefs(a.id).length);
  return project()+heading("项目原件 · "+ordered.length,act("打开文档资料","documents"))+
   '<input type="search" class="ar-search" placeholder="搜索文件、会议或事项" aria-label="搜索项目原件">'+
   list(ordered.map(f=>line(act(f.文件名称,"file",f.id),[f.类别,f.上传人,f.上传时间,...fileRefs(f.id).map(x=>x.section+" · "+x.title)],fileLink(f.id))).join(""),"请在文档资料中上传文件，或从具体业务归档附件。");
 }
 function file(id){
  const f=doc(id);if(!f)throw Error("本项目中找不到该文件");
  const items=fileRefs(id);
  const changes=(db.settings.archiveLinks||[]).filter(x=>x.project===rid&&x.file===id&&x.removed);
  return project()+'<div class="ar-original">'+heading(f.文件名称,act("下载原件","download",id,""))+'<small>'+esc([f.类别,f.上传人,f.上传时间].filter(Boolean).join(" · "))+'</small>'+
   (/\.txt$/i.test(f.文件名称)?'<details class="ar-text"><summary>预览文本</summary><pre></pre></details>':"")+'</div>'+
   heading("业务引用 · "+items.length,writable()?act("关联业务","pickRows",id,"primary"):"")+
   list(items.map(x=>{
    const entity=target(core.key(x));
    return line(act(x.section+" · "+(entity?.title||x.title),"entry",core.key(x)),[entity?.date,x.author+" 于 "+x.created+" 引用"],writable()?act("解除引用","remove",x.id):"");
   }).join(""),"此原件尚未关联项目事项。")+
   (changes.length?'<details class="ar-history"><summary>已解除的引用 · '+changes.length+'</summary>'+changes.map(x=>line(esc(x.section+" · "+x.title),[x.removedBy,x.removed])).join("")+'</details>':"");
 }
 function linked(key){
  const links=rowRefs(key);
  return '<div class="ar-linked">'+heading("关联原件 · "+links.length,writable()?act("引用或上传","pickFiles",key,""):"")+
   list(links.map(x=>line(act(x.name,"file",x.file),[x.created,x.author],act("下载原件","download",x.file)+(writable()?act("解除引用","remove",x.id):""))).join(""),"暂未引用项目原件。")+'</div>';
 }
 function business(key){
  const r=target(key);if(!r)throw Error("当前业务记录不可用");
  const x=r.row,chat=r.section==="讨论与交办";
  const keys=(subFields[r.section]||"").split(" ").filter(k=>k&&x[k]!=null&&x[k]!=="");
  const discussion=chat?'<p>'+esc(x.text)+'</p><small>'+esc([x.author,x.date,x.assignee,x.due].filter(Boolean).join(" · "))+'</small>'+
   (x.replies||[]).map(h=>line(esc(h.text),[h.author,h.date])).join("")+btn("展开讨论","ps-thread",x.id,"link"):"";
  const status=r.section==="重大风险事项"&&x.remedy?'<p>'+esc([x.remedy.status,x.remedy.owner,x.remedy.due].filter(Boolean).join(" · "))+'</p>':"";
  return project()+discussion+(chat?"":heading(r.title,act("打开业务列表","source",key))+kv(x,keys)+status)+linked(key);
 }
 function choose(values,empty){
  return '<input type="search" class="ar-search" aria-label="筛选可引用记录" placeholder="输入名称或日期筛选">'+
   list(values.map(([id,name,desc])=>'<label class="ar-line"><input type="checkbox" name="citation" value="'+esc(id)+'"><span>'+esc(name)+'<small>'+esc(desc)+'</small></span></label>').join(""),empty);
 }
 function picker(op,value){
  const byFile=op==="pickRows",current=byFile?doc(value):target(value);
  if(!current)throw Error("关联对象已失效");
  const options=byFile?records().filter(x=>!fileRefs(value).some(a=>core.same(x,a))).map(x=>[core.key(x),x.title,x.section+" · "+x.date]):
   docs().filter(x=>!rowRefs(value).some(a=>x.id===a.file)).map(x=>[x.id,x.文件名称,[x.类别,x.上传人,x.上传时间].filter(Boolean).join(" · ")]);
  return project()+heading(byFile?current.文件名称:current.title)+'<p>可多选。引用同一份原件，无需重复上传。</p>'+
   (byFile?"":'<div class="ar-upload"><label>直接归档新文件<input type="file" name="original"></label><label>类别<select name="category">'+["会议纪要","跟进材料","风险底稿","业务附件"].map(k=>'<option '+(k===({投后会议:"会议纪要",公司三会:"会议纪要",项目跟进:"跟进材料",重大风险事项:"风险底稿"}[current.section]||"业务附件")?"selected":"")+'>'+k+'</option>').join("")+'</select></label>'+act("上传并引用","upload",value,"")+'</div>')+
   choose(options,"暂无可新增的引用。")+(options.length?act("确认引用","save",value,"primary"):"");
 }
 function open(op,value,stack=[]){
  const row=op==="entry"&&target(value);
  let name,content;
  if(op==="hub"){name="纪要与附件";content=hub()}
  if(op==="file"){name="原件详情";content=file(value)}
  if(op==="entry"){name=row?.section;content=business(value)}
  if(["pickRows","pickFiles"].includes(op)){name=op==="pickRows"?"关联业务":"引用项目原件";content=picker(op,value)}
  if(op==="remove"){
   const x=refs().find(x=>x.id===value);if(!x)throw Error("引用已失效");
   name="解除引用";content=project()+'<p>'+esc(x.section+" · "+x.title)+'</p><p>解除与「'+esc(x.name)+'」的关联，保留原件及其他业务引用。</p>'+act("确认解除","unlink",value,"primary");
  }
  if(!content)throw Error("未找到资料");
  history=stack;
  modal(name,'<div class="ar-desk" data-op="'+op+'" data-label="'+esc(name)+'" data-id="'+esc(value)+'">'+content+'</div>',false,back(history));
  const details=$("#modal .ar-text");
  if(details)details.ontoggle=async()=>{
   if(!details.open)return;
   const pre=details.querySelector("pre");pre.textContent="正在读取…";
   try{
    const f=await fileStore("readonly",s=>s.get(value));
    if(!f)throw Error("原件已不可读取");
    pre.textContent=await f.slice(0,64000).text()+(f.size>64000?"\n仅预览前 64 KB":"");
   }catch(err){pre.textContent=err.message}
  };
 }
 function previous(){
  const x=history.pop();
  if(!x){$("#modal").close();return}
  open(x.op,x.value,history);
  const input=$("#modal .ar-search"),list=$("#modal .ar-list");
  if(input&&x.search){input.value=x.search;input.dispatchEvent(new Event("input",{bubbles:true}))}
  if(list)list.scrollTop=x.top||0;
 }
 async function update(op,value,button,box){
  const body={project:rid,action:"archiveLink"},far=box.dataset.op==="pickRows";
  const form=new FormData(button.form);
  let added;
  if(op==="unlink"){body.action="archiveUnlink";body.id=value}
  else if(op==="upload"){
   const f=form.get("original");
   if(!f?.size)throw Error("请选择非空文件");
   const [section,entry]=JSON.parse(value),file=uid();
   await fileStore("readwrite",s=>s.put(f,file));added=file;
   body.upload={id:file,name:f.name,category:form.get("category")};
   body.refs=[{file,section,entry}];
  }else{
   body.refs=form.getAll("citation").map(choice=>{
    const [section,entry]=JSON.parse(far?choice:value);
    return {section,entry,file:far?value:choice};
   });
   if(!body.refs.length)throw Error("请先勾选需要引用的记录");
   if(!team)for(const id of new Set(body.refs.map(x=>x.file))){
    const f=await fileStore("readonly",s=>s.get(id));
    if(!f?.size||f.name!==doc(id)?.文件名称)throw Error("原件不可用，请核对文档资料");
   }
  }
  const prior=$(".ps-space [aria-pressed=true]")?.dataset.psTab,q=$(".ps-space input")?.value;
  try{
   if(body.project!==rid||!box.isConnected)throw Error("页面已切换，请重新办理");
   await intakeDesk.mutation(body);
  }catch(err){
   if(added&&!core.docs(db,body.project).some(d=>d.id===added))await fileStore("readwrite",s=>s.delete(added));
   throw err;
  }
  if(body.project===rid){
   if(prior&&$(".ps-space")){
    $(".ps-space input").value=q||"";
    [...document.querySelectorAll("[data-ps-tab]")].find(t=>t.dataset.psTab===prior)?.click();
   }
   previous();notice(op==="unlink"?"已解除引用，原件保留":"已关联 "+body.refs.length+" 条记录");
  }
 }
 document.addEventListener("input",e=>{
  if(!e.target.matches(".ar-search"))return;
  const q=e.target.value.trim().toLowerCase();
  const box=e.target.nextElementSibling;
  box.querySelector(".ar-empty")?.remove();
  for(const el of box.querySelectorAll(".ar-line"))el.hidden=!el.textContent.toLowerCase().includes(q);
  if(box.querySelector(".ar-line")&&!box.querySelector(".ar-line:not([hidden])"))box.insertAdjacentHTML("beforeend",'<p class="ar-empty">未找到匹配记录，请调整关键字。</p>');
 });
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="ar-"]');if(!el||el.disabled||scopedReader())return;
  const op=el.dataset.a.slice(3),value=el.dataset.v,box=el.closest(".ar-desk");
  el.disabled=true;
  try{
   if(op==="back")return previous();
   if(op==="download"){
    const f=await fileStore("readonly",s=>s.get(value));
    if(!f||f.name!==doc(value)?.文件名称)throw Error("原件缺失或无法查阅");
    download(f,f.name);return;
   }
   if(op==="project"||op==="documents"||op==="source"){
    $("#modal").close();
    if(op==="project")return navigate("直投项目管理",rid,"企业概况","","post");
    if(op==="documents")return navigate("直投项目管理",rid,"文档资料","文档资料","post");
    const x=target(value),g=Object.keys(projectPostGroups).find(k=>projectPostGroups[k].includes(x.section));
    return navigate("直投项目管理",rid,g,x.section,"post");
   }
   if(["save","upload","unlink"].includes(op))return await update(op,value,el,box);
   const stack=box?[...history,{op:box.dataset.op,value:box.dataset.id,label:box.dataset.label,search:box.querySelector(".ar-search")?.value,top:box.querySelector(".ar-list")?.scrollTop}].slice(-8):[];
   if(!box&&el.closest("#modal")&&["pickFiles","remove","file"].includes(op)){
    const origin=el.closest(".ar-context")?.dataset.entry;
    if(origin)stack.push({op:"entry",value:origin,label:"业务记录"});
   }
   open(op,value,stack);
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 function context(section,id){
  if(!proj()||scopedReader()||!groups.includes(section)||!id)return "";
  const k=JSON.stringify([section,id]);return '<div class="ar-context" data-entry="'+esc(k)+'">'+linked(k)+'</div>';
 }
 return {context,rowLink,fileLink};
})();
