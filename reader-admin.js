"use strict";
const readerAdmin=(()=>{
 const act=(label,op,id="",style="link")=>btn(label,"scope-"+op,id,style);
 const kinds=["自管基金","参股基金","直投项目管理"];
 const name=(kind,row)=>kind===kinds[2]?row.项目名称:row.基金名称;
 let account="",config,objects,selected;
 const api=(action,args={})=>teamRequest("reader-scope",{user:account,action,...args});
 async function open(user){
  account=user;
  config=await api("list");
  if(config.revision!==team.revision){await refreshTeam();config=await api("list")}
  objects=kinds.flatMap(kind=>db[kind].map(row=>({kind,row,target:row.id,title:name(kind,row)})));
  const list=config.items.map(g=>{
   const current=objects.find(o=>o.kind===g.kind&&o.target===g.target&&o.title===g.title);
   const count=Object.values(g.fields).reduce((sum,v)=>sum+v.length,0);
   return [esc(g.kind),esc(g.title),count,Object.keys(g.files).length,Object.keys(g.reports).length,
    (current?act("调整","edit",String(objects.indexOf(current))):"档案变更，已失效")+act("撤销","revoke",g.key)];
  });
  modal("范围只读 · "+user,'<p>仅展示获授权档案的名称和勾选信息。没有授权时，业务范围为空。</p>'+
   (list.length?table(["类别","档案","字段","附件","报告","操作"],list):'<p>尚未授权任何档案。</p>')+
   '<div class="bar">'+act("新增档案授权","edit","","primary")+(list.length?act("撤销全部","clear"):"")+'</div>',false,act("返回成员","members"));
 }
 function edit(idx){
  if(!objects.length)throw Error("请先录入基金或项目");
  selected=idx===""?0:Number(idx);
  modal("配置访问范围 · "+account,'<div class="in-fields"><label>查找档案<input id="scope-search" placeholder="输入基金或项目名称"></label><label>授权档案<select id="scope-target"></select></label></div><div id="scope-fields"></div><div class="bar">'+act("保存当前档案授权","save","","primary")+'</div>',false,act("返回授权清单","back"));
  const select=$("#scope-target");
  function choices(){
   const q=$("#scope-search").value.trim().toLowerCase();
   select.innerHTML=objects.map((o,i)=>String(o.title||"").toLowerCase().includes(q)?'<option value="'+i+'" '+(selected===i?"selected":"")+'>'+esc(o.kind+" · "+o.title+" · "+o.target)+'</option>':"").join("");
   selected=select.value===""?-1:Number(select.value);fields();
  }
  $("#scope-search").oninput=choices;
  select.onchange=()=>{selected=+select.value;fields()};
  choices();
 }
 function fields(){
  const o=objects[selected],box=$("#scope-fields");
  if(!o){box.textContent="没有匹配的档案";return}
  const grant=config.items.find(g=>g.kind===o.kind&&g.target===o.target&&g.title===o.title);
  const section=(label,values,chosen,group=label)=>'<fieldset class="scope-group"><legend>'+esc(label)+'</legend><div class="rs-checks">'+values.map(([key,title])=>'<label><input type="checkbox" data-scope="'+esc(group)+'" value="'+esc(key)+'" '+(chosen.includes(key)?"checked":"")+'>'+esc(title)+'</label>').join("")+'</div></fieldset>';
  const docs=(db.notes[o.target]?.文档资料||[]).map(f=>[f.id,f.文件名称]);
  const signed=config.reports.filter(r=>r.fund===o.target&&r.fund_name===o.title).map(r=>[r.id,r.title+" · "+r.digest.slice(0,10)]);
  box.innerHTML='<p>名称和档案编号始终可见。所选字段含今后新增记录，投资关系仅显示双方均获授权的档案。切换档案前请先保存。</p>'+
   Object.entries(config.fields[o.kind]).map(([k,items])=>section(k,items.map(x=>[x,customFields.label(x)]),grant?.fields[k]||[])).join("")+
   (docs.length?section("单独授权附件原件",docs,Object.keys(grant?.files||{}),"files"):"")+
   (signed.length?'<p>签发报告包含完整历史内容，可能超出上述字段范围，仅勾选允许阅读的版本。</p>'+section("单独授权签发报告全文",signed,Object.keys(grant?.reports||{}),"reports"):"");
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="scope-"]');if(!el||el.disabled||team?.user.role!=="管理员")return;
  const a=el.dataset.a.slice(6),id=el.dataset.v;
  el.disabled=true;
  try{
   if(a==="members")return await members();
   if(a==="open")return await open(id);
   if(a==="restrict"){
    if(!confirm("将 "+id+" 从全库只读转为范围只读？当前登录立即失效，需逐项授权后才能查阅业务档案。"))return;
    account=id;await api("restrict");return await open(id);
   }
   if(a==="edit")return edit(id);
   if(a==="back")return await open(account);
   if(a==="save"){
    const o=objects[selected];if(!o)throw Error("请选择档案");
    const data={version:config.version,revision:config.revision,kind:o.kind,target:o.target,fields:{},files:[],reports:[]};
    for(const input of document.querySelectorAll("#scope-fields input:checked")){
     const k=input.dataset.scope;
     if(["files","reports"].includes(k))data[k].push(input.value);else (data.fields[k]??=[]).push(input.value);
    }
    await api(a,data);
   }else if(a==="clear"||a==="revoke"){
    if(!confirm(a==="clear"?"撤销该成员全部档案授权？":"撤销该档案及其附件和报告授权？"))return;
    await api(a,{version:config.version,key:id});
   }
   await open(account);notice("查阅范围已更新");
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 function home(){
  const entries=kinds.flatMap(kind=>db[kind].map(row=>({kind,row})));
  const fields=r=>Object.keys(r).filter(k=>!["id","关联档案"].includes(k));
  function section(title,rows){
   const cols=[...new Set(rows.flatMap(fields))];
   return '<h4>'+esc(title)+'</h4>'+table(cols.map(customFields.label),rows.map(r=>cols.map(k=>esc(r[k]??"—"))));
  }
  return '<section class="panel"><h2>我的授权档案 · '+entries.length+'</h2><p>展开档案查看已开放的字段与附件。签发报告按版本单独授权。</p></section>'+
   (entries.map(({kind,row})=>{
    const notes=db.notes[row.id]||{},files=notes.文档资料||[];
    const groups=Object.entries(notes).filter(([k,v])=>k!=="文档资料"&&v.length);
    return '<details class="scope-entry"><summary>'+esc(kind+" · "+name(kind,row))+'<small>业务明细 '+groups.length+' 类　附件 '+files.length+' 份</small></summary>'+
     section("基本信息",[row])+groups.map(([k,v])=>section(k,v)).join("")+
     files.map(f=>btn("下载 · "+f.文件名称,"download",f.id,"link")).join("")+'</details>';
   }).join("")||'<p class="scope-info">尚无可查阅档案，请联系管理员分配范围。</p>');
 }
 return {act,home};
})();
