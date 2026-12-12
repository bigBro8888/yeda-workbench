"use strict";
const reportDrafts=(()=>{
 const signature=r=>[r.chapter,r.source,r.text];
 function capture(raw,rows){
  const refs={};
  for(const [_,id] of raw.matchAll(/〔依据([1-9]\d*)〕/g)){
   const row=rows[+id-1];
   if(row)refs[id]=signature(row);
  }
  return {raw,refs};
 }
 function restore(draft,rows){
  const index=new Map(),warnings=[];
  for(const r of rows){
   const key=JSON.stringify(signature(r));
   index.set(key,index.has(key)?null:r.id);
  }
  let moved=0;
  const raw=draft.raw.replace(/〔依据([1-9]\d*)〕/g,(token,id)=>{
   const saved=draft.refs[id],match=index.get(JSON.stringify(saved));
   if(!match){
    if(!warnings.some(w=>w.id===id))warnings.push({id,old:saved?.join(" · ")||"原编号无对应依据"});
    return "〔待核依据"+id+"〕";
   }
   if(+id!==match)moved++;
   return "〔依据"+match+"〕";
  });
  return {raw,warnings,moved};
 }
 async function connect({fund,kind,quarter,subject}){
  if(kind==="LP 运营报告")throw Error("该报告不开放个人草稿");
  if(team&&(fund==="sample"||!["管理员","经办人","财务"].includes(team.user.role)))return null;
  const account=actor(),scope=[fund,kind,quarter,subject],key=(typeof demoData==="undefined"?"yeda.privateNote.v1.":demoData.storageKey("yeda.privateNote.v1."))+JSON.stringify([account,...scope]);
  const local=()=>JSON.parse(localStorage.getItem(key)||'{"version":0,"draft":null}');
  const saved=team?await teamRequest("report-draft",{account,scope,action:"read"}):local();
  let version=saved.version;
  async function write(draft){
   if(team){
    const result=await teamRequest("report-draft",{account,scope,action:"save",version,draft});
    version=result.version;
   }else{
    if(local().version!==version)throw Error("另一窗口已保存新版本，请复制当前文字后重新打开撰稿窗口");
    localStorage.setItem(key,JSON.stringify({version:version+1,updated:new Date().toISOString(),draft}));
    version++;
   }
  }
  return {saved,write,where:team?"个人账号":"本机浏览器"};
 }
 function watch(store,rows,input,status){
  let timer,pending=null,last=store.saved.draft?.raw??"",dirty=false;
  function announce(msg){status.textContent=msg}
  async function flush(){
   clearTimeout(timer);
   while(pending)await pending;
   if(!dirty)return;
   if(last===input.value){dirty=false;announce("草稿无新修改 · "+store.where);return}
   const raw=input.value;
   pending=store.write(capture(raw,rows));
   try{
    await pending;last=raw;dirty=input.value!==last;
    announce(dirty?"有新修改待保存":"草稿已保存 · "+store.where);
   }finally{pending=null}
  }
  function queue(){
   dirty=true;clearTimeout(timer);announce("正在保存草稿…");
   timer=setTimeout(()=>flush().catch(err=>{announce("未保存 · "+err.message);if(!input.isConnected)notice(err.message)}),500);
  }
  function finish(){
   if(!dirty&&!pending)return;
   flush().catch(err=>notice("草稿未保存 · "+err.message));
  }
  function leaving(e){
   if(!dirty&&!pending)return;
   finish();
   if(team){e.preventDefault();e.returnValue=""}
  }
  return {queue,flush,finish,leaving,manual:()=>{dirty=true;return flush()}};
 }
 return {capture,restore,connect,watch};
})();
