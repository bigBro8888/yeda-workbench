"use strict";
const meetingDesk=(()=>{
 const kind="投资决策报告";
 const request=body=>teamRequest("intake",{revision:team.revision,...body});
 const documents=id=>db.notes[id]?.文档资料||[];
 const required=id=>new Set(committee.brief(db,id).flatMap(t=>t.trail.map(h=>h.file)).filter(Boolean));
 const read=key=>fileStore("readonly",s=>s.get(key));
 const namesafe=s=>s.replace(/[\\/:*?"<>|]/g,"_").slice(0,115);
 const meetings=()=>db.settings.committees||[];
 const example=id=>showingDemo&&demoData.mode==="meeting"&&id==="P0";
 const permitted=m=>!team||team.user.role==="管理员"||team.user.role==="经办人"&&m.author===actor()||team.user.role==="审批人"&&m.members.includes(actor());
 function guide(id){
  if(!example(id))return "";
  const last=meetings().find(m=>m.project===id&&m.packet);
  return '<div class="mt-box"><div class="bar"><strong>上会材料演示 · 澄川智造</strong>'+
   (last?btn("查看上会材料 V"+last.packet.version,"ic-view",last.id,"primary"):btn("准备上会材料","ic-new",id,"primary"))+'</div><p>'+
   (last?"打开会议可预览报告、下载完整材料。修改项目档案后可再核对原件。":"会议表单已备好示例。核对报告和尽调底稿后，点击「确认发起」锁定本次材料。")+'</p></div>';
 }
 function prefill(id){
  if(!example(id))return;
  const f=$("#dialogForm"),scores=f.querySelectorAll("[name=score]");
  f.elements["会议地点"].value="第一会议室";
  f.elements["议题"].value="澄川智造 · 追加投资方案审议";
  f.elements["决策依据及风险说明"].value="根据经营数据与专项核查结果，审议增资方案。重点核实技术许可合同的控制权变更条款。";
  if(f.elements.ddPlan)f.elements.ddPlan.value="交割前取得许可方书面同意，提交法务复核。";
  f.querySelector("[name=member]").checked=true;
  scores.forEach((s,i)=>s.value=[86,82,91,85,80][i]);
  const file=f.querySelector("[name=meetingDoc]:enabled");if(file)file.checked=true;
  scores[0].dispatchEvent(new Event("input",{bubbles:true}));
 }
 let draft;
 async function hash(file){
  const bytes=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
 }
 function currentReport(r){
  const root=[...db.自管基金,...db.参股基金].find(x=>r.出资主体&&[x.基金名称,x.基金简称].includes(r.出资主体));
  if(!root)return;
  const html=reportLibrary.render({d:db,root,type:kind,exporting:true,decisionId:r.id,sample:showingDemo});
  if(html)return {id:"current",title:r.项目名称+" · "+kind,html,status:"上会稿",created:day(),author:actor()};
 }
 async function fields(r){
  const reports=team?await request({action:"meetingVersions",project:r.id}):reportStudio.decisionVersions(r.id);
  const live=!team&&currentReport(r),fixed=required(r.id);
  draft={project:r.id,reports:live?[live,...reports]:reports};
  const options=draft.reports.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.id==="current"?"按当前档案生成上会稿":[x.status,x.created,x.title,x.author].join(" · "))+'</option>');
  return '<h3>上会材料</h3><div class="mt-box"><label>投资决策报告<select name="meetingReport">'+
   (live?"":'<option value="">本次不附报告</option>')+options.join("")+(live?'<option value="">本次不附报告</option>':"")+
   '</select></label><p>可在投资报告中选择本项目并保存快照，再选取指定版本。尽调引用的原件自动随会保存。</p>'+
   '<div class="mt-docs">'+documents(r.id).map(x=>'<label><input type="checkbox" name="meetingDoc" value="'+esc(x.id)+'" '+(fixed.has(x.id)?"checked disabled":"")+'>'+esc(x.文件名称)+(fixed.has(x.id)?" · 尽调依据":"")+'</label>').join("")+'</div></div>';
 }
 async function convene(form,body){
  const project=body.project,report=form.get("meetingReport"),docs=form.getAll("meetingDoc");
  if(project!==draft?.project)throw Error("请重新打开本项目的会议表单");
  if(team)return intakeDesk.mutation({...body,report,docs});
  const packet=[],content=[];
  async function add(file,meta){
   if(!file?.size||file.name!==meta.name)throw Error("无法锁定原件，请核对 "+meta.name);
   const digest=await hash(file);
   if(meta.seal&&meta.seal!==digest)throw Error("报送稿校验失败，请重新核对");
   packet.push({...meta,key:uid(),size:file.size,digest});
   content.push(file);
  }
  if(report){
   const item=draft.reports.find(x=>x.id===report);
   if(!item?.html)throw Error("请重新选择报告版本");
   const {id,title,html,status,author,created,seal}=item,name=namesafe(title)+".html";
   await add(new File([html],name,{type:"text/html"}),{report:id,name,status,author,created,seal});
  }
  const fixed=required(project);
  for(const source of new Set([...fixed,...docs])){
   const doc=documents(project).find(x=>x.id===source);
   if(!doc)throw Error("尽调或所选附件已缺失，请核对项目档案");
   await add(await read(source),{source,name:doc.文件名称,status:fixed.has(source)?"尽调依据":"补充附件",author:doc.上传人,created:doc.上传时间});
  }
  if(packet.length)await fileStore("readwrite",s=>packet.map((x,i)=>s.add(content[i],x.key)).at(-1));
  try{await intakeDesk.mutation({...body,packet})}
  catch(error){
   if(packet.length&&!meetings().some(m=>m.packet?.files[0]?.key===packet[0].key))
    await fileStore("readwrite",s=>packet.map(x=>s.delete(x.key)).at(-1));
   throw error;
  }
 }
 function evidence(m,h){
  const x=m.packet.files.find(x=>x.source===h.file);
  if(!permitted(m))return esc(h.fileName);
  return x?btn("下载上会原件 · "+x.name,"mt-file",x.key,"link"):"未随会归档 · "+esc(h.fileName);
 }
 function view(m){
  if(!m.packet)return '<p>该历史会议未锁定材料。下方尽调链接指向当前项目档案。</p>';
  const {version,files}=m.packet;
  const allowed=permitted(m);
  const actions=allowed&&files.length?btn("下载全套材料","mt-zip",m.id):"";
  return '<div class="mt-box"><div class="bar"><strong>上会材料 V'+version+' · '+files.length+' 份</strong>'+actions+'</div>'+
   (files.length?'<p>按发起时的版本保存。'+(allowed?"预览和下载时核验每份原件。":"原件仅限发起人、参会委员及管理员查阅。")+'</p>':"<p>本次会议未附报告或原件。</p>")+
   files.map(x=>'<div class="mt-item"><div><b>'+esc(x.name)+'</b><small>'+esc([x.status,x.author,x.created,Math.ceil(x.size/1024)+" KB"].filter(Boolean).join(" · "))+'</small>'+
    '<details><summary>SHA-256 · '+esc(x.digest.slice(0,12))+'…</summary>'+esc(x.digest)+'</details></div>'+
    (allowed?(x.report?btn("预览报告","mt-view",x.key,"link"):"")+btn("下载","mt-file",x.key,"link"):"")+'</div>').join("")+
    '<div class="mt-reader"></div></div>';
 }
 async function original(m,x){
  let f;
  if(team){
   const result=await request({action:"meetingFile",id:m.id,key:x.key});
   f=new File([Uint8Array.from(atob(result.data),c=>c.charCodeAt(0))],x.name);
  }else f=await read(x.key);
  if(!f||f.size!==x.size||await hash(f)!==x.digest)throw Error("上会原件缺失或校验失败 · "+x.name);
  return f;
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="mt-"]');
  if(!el||el.disabled)return;
  const {a,v}=el.dataset,zip=a==="mt-zip";
  const m=meetings().find(m=>zip?m.id===v:m.packet?.files.some(x=>x.key===v));
  el.disabled=true;
  try{
   if(!m?.packet)throw Error("请重新打开会议");
   const {version,files}=m.packet;
   if(zip){
    const entries=[],lines=[m.subject,m.date+" · "+m.author+" · 上会材料 V"+version];
    for(const [i,x] of files.entries()){
     const name=(i+1)+"-"+x.name.replace(/[\\/]/g,"_");
     entries.push(new File([await original(m,x)],name));
     lines.push("",name,[x.status,x.author,x.created].filter(Boolean).join(" · "),"SHA-256 "+x.digest);
    }
    entries.push(new File(["\ufeff"+lines.join("\r\n")],"材料清单.txt"));
    download(await documentArchive(entries),namesafe(m.subject)+"-上会材料V"+version+".zip");
    return;
   }
   const x=files.find(x=>x.key===v),box=el.closest(".mt-box")?.querySelector(".mt-reader");
   if(a==="mt-view"&&box.childElementCount){box.replaceChildren();el.textContent="预览报告";return}
   const f=await original(m,x);
   if(a==="mt-view"&&x.report){
    const frame=document.createElement("iframe");
    frame.setAttribute("sandbox","");frame.title="上会报告原文";frame.srcdoc=await f.text();
    box.replaceChildren(frame);el.textContent="收起报告";box.scrollIntoView({block:"nearest"});
   }else download(f,x.name);
  }catch(error){showFailure(error)}finally{el.disabled=false}
 });
 return {fields,convene,evidence,view,guide,prefill};
})();
