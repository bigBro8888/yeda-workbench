"use strict";
const opsAdmin=(()=>{
 const {btnOp:b,form,select,note,panelOf:card,metrics,put,get,list,viewTitle,num,sum,M}=ops;
 const orgName=id=>get("org",id).name||"—";
 function scope(c,id){
  const user=get("access",id),org=get("org",user.org);
  if(!org.name)return [];
  const funds=c.fs.filter(f=>user.fund==="*"||f.id===user.fund);
  const projects=new Set(funds.flatMap(f=>investor.trace(db,f,c.cut).companies.flatMap(x=>[...x.projects])));
  return c.ps.filter(p=>projects.has(p)&&(user.project==="*"||user.project===p.id));
 }
 function roles(c){
  const orgs=list("org"),tree=(id,level=0)=>orgs.filter(x=>x.parent===id).map(o=>'<li><div>'+esc(o.name)+'　<small>'+esc(o.manager)+'</small>'+b("设置","org",o.id,"link")+'</div><ul>'+tree(o.id,level+1)+'</ul></li>').join("");
  const users=list("access");
  return card("集团组织架构",'<ul class="op-org">'+tree("")+'</ul>',b("新增组织","org","","primary"))+
   card("成员授权演练",note("选择基金和项目后生成独立的授权预览。此处仅模拟成员看到的数据，当前演示账号始终可以访问全部档案。实际访问控制由团队服务执行。")+
    table(["成员","所属组织","可见项目","金额字段","附件","操作"],users.map(u=>[esc(u.name),esc(orgName(u.org)),scope(c,u.id).length,esc(u.amount),esc(u.files),b("配置","access",u.id,"link")+b("成员视角","preview",u.id,"link")])),b("新增成员","access","","primary"));
 }
 function changes(c){
  const items=c.s.audit.map((r,i)=>({...r,index:i}));
  for(const p of [...c.fs,...c.ps])for(const r of db.notes[p.id]?.变更记录||[])items.push({by:r.填写人,time:r.填写时间,action:M.name(p)+" · "+r.操作});
  items.sort((a,z)=>String(z.time).localeCompare(String(a.time)));
  return card("操作审计",'<input type="search" id="op-find" placeholder="按人员、日期、事项查找" value="'+esc(sub)+'">'+note("经营管理记录保留前后值。原档案历史仅展示已登记信息。浏览器记录可清理，不用于正式审计。")+
   '<div id="op-audit">'+table(["操作时间","经办人","事项","记录"],items.map(r=>[esc(r.time),esc(r.by),esc(r.action),r.index==null?"历史摘要":b("查看变化","diff",r.index,"link")]))+'</div>',b("下载筛选结果","auditCsv"));
 }
 function filterAudit(){
  const q=$("#op-find")?.value.trim();
  if(q!=null)document.querySelectorAll("#op-audit tbody tr").forEach(r=>r.hidden=!r.textContent.includes(q));
 }
 document.addEventListener("input",e=>{if(e.target.id==="op-find")filterAudit()});
 const backupKey=()=>storage+".ops-snapshots";
 function store(name,mode,operation){
  return new Promise((ok,no)=>{
   const request=indexedDB.open(name,1);
   request.onerror=()=>no(request.error);
   request.onupgradeneeded=()=>request.result.createObjectStore("files");
   request.onsuccess=()=>{
    const con=request.result,tx=con.transaction("files",mode);
    let done;
    try{done=operation(tx.objectStore("files"))}catch(error){tx.abort();con.close();no(error);return}
    tx.oncomplete=()=>{con.close();ok(done())};tx.onabort=()=>{con.close();no(tx.error)};
   };
  });
 }
 const all=key=>store(key,"readonly",s=>{const keys=s.getAllKeys(),data=s.getAll();return ()=>keys.result.map((k,i)=>[k,data.result[i]])});
 const read=id=>store(backupKey(),"readonly",s=>{const entry=s.get(id);return ()=>entry.result});
 async function hash(v){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
 }
 async function fingerprint(snapshot){
  const hashes=[];
  for(const [id,f] of snapshot.files){
   const h=await crypto.subtle.digest("SHA-256",await f.arrayBuffer());
   hashes.push([id,f.name,f.type,f.size,[...new Uint8Array(h)]]);
  }
  return hash(snapshot.data+snapshot.ops+JSON.stringify(hashes));
 }
 async function snapshot(c){
  const item={time:new Date().toLocaleString("sv-SE"),data:JSON.stringify(db),ops:JSON.stringify(c.s),files:await all(demoData.files)};
  item.hash=await fingerprint(item);
  if(JSON.stringify(c.s)!==item.ops||JSON.stringify(db)!==item.data)throw Error("备份过程中档案已更新，请重新创建");
  const id=uid();
  await store(backupKey(),"readwrite",s=>{s.put(item,id);return ()=>true});
  ops.save("创建本机备份",null,{id,hash:item.hash},()=>{});
 }
 async function history(){
  const target=$("#op-copies");if(!target)return;
  try{
   const items=await all(backupKey());
   target.innerHTML=items.length?table(["备份时间","业务数据","上传文件","校验摘要","操作"],items.sort((a,b)=>b[1].time.localeCompare(a[1].time)).map(([id,r])=>[esc(r.time),num((r.data.length+r.ops.length)/1024," K 字符"),r.files.length,esc(r.hash.slice(0,12)),b("校验","verify",id,"link")+b("恢复演练","restore",id)])):note("首次演练请先创建备份，正常使用的档案将保持原样。");
  }catch(e){target.textContent=e.message}
 }
 function backups(c){
  const view=demoData.mode==="restore";
  if(!view)queueMicrotask(history);
  const [business,bank]=opsData.summary(db,c.s,c.q);
  return opsData.proof(c)+card("季度收付 · "+c.q,
    table(["数据范围","计入笔数","收款（万元）","付款（万元）","净额（万元）"],[business,bank])+
    note("统计季度决定核对范围，备份保留全部期间。银行流水独立核对，不重复计入基金收付。"),ops.open("查看银行流水 →","银行流水","",c.q))+
   (view?changes(c):card("浏览器备份与恢复",note("将演示档案、经营记录和上传附件保存在此浏览器。内置文档由样本生成。清理站点存储会清除备份。")+
    note("演练只覆盖上次的独立副本。写入后重新读取并校验全部内容，按上方季度核对笔数与收付合计。")+'<div id="op-copies"></div>',b("创建备份","backup","","primary")));
 }
 async function restore(r,c){
  if(demoData.mode==="restore")throw Error("请从原演示库发起恢复");
  const before=opsData.summary(JSON.parse(r.data),JSON.parse(r.ops),c.q);
  if(!confirm("在独立副本恢复并核对 "+c.q+"，覆盖上一次的演练副本，保留当前演示档案。继续吗？"))return;
  const id="yeda.showcase.restore.v1",aux=id+".operation.v1",proof=id+".proof",files="yeda-showcase-restore-files";
  const keys=[id,aux,proof],previous=keys.map(k=>localStorage.getItem(k)),oldFiles=await all(files);
  const putFiles=entries=>store(files,"readwrite",s=>{s.clear();for(const [k,f] of entries)s.put(f,k);return ()=>true});
  let written=false;
  try{
   localStorage.setItem(id,r.data);localStorage.setItem(aux,r.ops);
   await putFiles(r.files);written=true;
   const fresh={data:localStorage.getItem(id),ops:localStorage.getItem(aux),files:await all(files)};
   if(await fingerprint(fresh)!==r.hash)throw Error("恢复后的内容校验不符");
   const after=opsData.summary(JSON.parse(fresh.data),JSON.parse(fresh.ops),c.q);
   if(JSON.stringify(after)!==JSON.stringify(before))throw Error("恢复前后季度合计不符");
   const range=c.year+"-"+String(+c.q.slice(-1)*3-2).padStart(2,"0")+"-01~"+c.cut;
   localStorage.setItem(proof,JSON.stringify({q:c.q,range,before,mode:demoData.mode,files:fresh.files.length,time:r.time,hash:r.hash}));
  }catch(e){
   keys.forEach(k=>localStorage.removeItem(k));
   previous.forEach((v,i)=>{if(v!=null)localStorage.setItem(keys[i],v)});
   if(written)await putFiles(oldFiles);
   throw e;
  }
  const url=new URL(location.href);url.searchParams.set("demo","restore");url.hash="经营管理//备份恢复//"+c.q;location.assign(url);
 }
 function bridge(c){
  const jobs=list("job");
  const events=list("event"),bank=list("bank");
  return card("飞书协同演练",note("本页仅使用本机模拟数据。审批、待办和日历在此处理，可下载日程文件。不会向飞书、征信平台或银行发送数据。")+
    table(["事项","责任人","渠道","截止日","进度","操作"],jobs.map(r=>[ops.open(r.title,r.link),esc(r.owner),esc(r.channel),esc(r.due),esc(r.status),b("日历","ics",r.id,"link")+(["待审批","待办理"].includes(r.status)?b("办理","handle",r.id):"")])),b("创建协同","job","","primary"))+
    card("企业事件与行情",note("模拟工商、司法和行情变动。按企业匹配，确认后生成跟进待办。")+
    (events.length?table(["关联企业","日期","来源","事项","操作"],events.map(x=>[esc(x.name),esc(x.date),esc(x.kind),esc(x.text),x.done?"已转待办":b("生成待办","assign",x.id)])):note("可同步三条模拟事件，重复同步会按事件编号去重。")),b("同步模拟事件","events"))+
    card("银企流水核对",note("按回单号、金额、方向与日期逐笔核对，重复凭证和差异记录保留待查。仅在演练区生成凭证清单。")+
    (bank.length?table(["银行流水号","日期","金额","方向","差异","凭证"],bank.map(x=>[esc(x.ref),esc(x.date),num(x.amount),esc(x.dir),esc(x.issue||"一致"),x.issue?"待核":esc(x.voucher)])):note("使用现有回单构造对账样本，含一笔金额差异。")),ops.open("导入银行流水 →","银行流水","",c.q)+b("模拟银行对账","bank")+b("下载凭证","vouchers"));
 }
 function screen(c){
  if(c.tab==="操作审计"||c.tab==="备份恢复"&&demoData.mode==="restore")queueMicrotask(filterAudit);
  return ({"组织权限":roles,"操作审计":changes,"银行流水":opsData.screen,"备份恢复":backups,"协同与对接":bridge})[c.tab]?.(c);
 }
 function sync(c){
  const records=c.ps.slice(0,3).map((p,i)=>({id:"evt-"+p.id,name:M.name(p),project:p.id,date:c.cut,kind:["工商","司法","行情"][i],text:["登记负责人变更，核实授权","新增合同纠纷线索，核实案情","可比行业指数模拟下调 6%，复核估值"][i]}));
  ops.save("模拟事件同步",null,records.map(r=>r.id),s=>{for(const r of records)(s.records.event??={})[r.id]??=r});
 }
 function bankSync(){
  const entries=(db.settings.receipts||[]).filter(r=>r.reference);
  const sample=entries.slice(0,12).map((r,i)=>({id:"bank"+i,ref:r.reference,date:r.date,dir:r.direction,amount:Number(r.amount)+(i===1?1:0)}));
  const rows=sample.map((r,i)=>{
   const hits=entries.filter(t=>t.reference===r.ref);
   const issue=hits.length!==1?"重复回单":hits[0].date!==r.date||hits[0].direction!==r.dir?"日期或方向不符":Number(hits[0].amount)!==r.amount?"金额不符":"";
   return {...r,issue,voucher:issue?"":"模拟记字-"+String(i+1).padStart(3,"0")};
  });
  ops.save("模拟银行对账",null,{总数:rows.length,差异:rows.filter(x=>x.issue).length},s=>s.records.bank=Object.fromEntries(rows.map(x=>[x.id,x])));
 }
 async function action(c,a,id){
  if(a==="restore-return")return opsData.back();
  if(a.startsWith("bank-"))return opsData.action(c,a,id);
  switch(a){
   case "org":{
    const forbidden=new Set([id]);
    for(let i=0;i<list("org").length;i++)for(const o of list("org"))if(id&&forbidden.has(o.parent))forbidden.add(o.id);
    const choices=list("org").filter(o=>!forbidden.has(o.id)).map(o=>[o.id,o.name]);
    if(id==="root")choices.push(["","集团根节点"]);
    form("组织设置",[["name","组织名称"],...(id==="root"?[]:[["parent","上级组织",choices]]),["manager","负责人"]],get("org",id),r=>put("org",id||uid(),r,"组织设置"));break;
   }
   case "access":{
    const who=get("access",id),checks=c.ps.map(p=>{
     const docs=db.notes[p.id]?.文档资料||[];
     return docs.length?'<details><summary>'+esc(viewTitle(p))+' · '+docs.length+'</summary>'+docs.map(d=>'<label><input type="checkbox" name="doc" value="'+esc(d.id)+'" '+(who.docs?.includes(d.id)?"checked":"")+'>'+esc(d.文件名称)+'</label>').join("")+'</details>':"";
    }).join("");
    form("成员查阅范围",[["name","演示成员"],["org","组织",list("org").map(o=>[o.id,o.name])],["fund","基金及其下级",[["*","全部基金"],...c.fs.map(f=>[f.id,M.name(f)])]],["project","可见项目",[["*","基金范围内全部"],...c.ps.map(p=>[p.id,M.name(p)])]],["amount","金额字段",["隐藏","可见"]],["files","文档附件",["不可见","仅勾选附件","可查阅"]]],who,r=>{
     const docs=new FormData($("#dialogForm")).getAll("doc");
     if(r.files==="仅勾选附件"&&!docs.length)throw Error("请先勾选允许查阅的文件");
     put("access",id||uid(),{...r,docs},"配置查阅权限");
    });
    $(".op-fields").insertAdjacentHTML("afterend",'<details class="op-grants"><summary>逐份授权附件 · 仅勾选模式生效</summary>'+checks+'</details>');break;
   }
   case "preview":{
    const r=get("access",id),files=["仅勾选附件","可查阅"].includes(r.files),amount=r.amount==="可见";
    modal(esc(r.name)+" · 成员视角",note("仅展示授权交集，按季度末有效的穿透关系筛选。")+
     table(["项目","行业",...(amount?["出资额"]:[]),...(files?["文档"]:[])],scope(c,id).map(p=>[esc(M.name(p)),esc(p.清科行业),...(amount?[num(+p.累计出资金额)]:[]),...(files?[(db.notes[p.id]?.文档资料||[]).filter(x=>r.files==="可查阅"||r.docs?.includes(x.id)).map(x=>btn(x.文件名称,"download",x.id,"link")).join(" ")]:[])])));break;
   }
   case "diff":{
    const row=c.s.audit[+id];modal("变更详情",note(esc(row.action))+'<div class="op-diff">'+[row.before,row.after].map((v,i)=>'<div><b>'+(i?"变更后":"变更前")+'</b><pre>'+esc(JSON.stringify(v,(k,v)=>k==="html"?"归档正文见报送记录":v,2))+'</pre></div>').join("")+'</div>');break;
   }
   case "auditCsv":{
    const rows=[...document.querySelectorAll("#op-audit tr:not([hidden])")].map(r=>[...r.cells].slice(0,3).map(x=>'"'+x.innerText.replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(","));
    download(new Blob(["\ufeff"+rows.join("\r\n")],{type:"text/csv"}),"操作审计.csv");break;
   }
   case "backup":await snapshot(c);break;
   case "restore":case "verify":{
    const item=await read(id);if(!item||await fingerprint(item)!==item.hash)throw Error("备份校验不符");
    if(a==="restore")await restore(item,c);else modal("备份校验通过",note("SHA-256")+"<code>"+item.hash+"</code>");break;
   }
   case "events":sync(c);break;
   case "bank":bankSync();break;
   case "vouchers":{
    const ok=list("bank").filter(r=>!r.issue);if(!ok.length)throw Error("请先完成模拟银行对账");
    download(new Blob([JSON.stringify(ok,null,2)],{type:"application/json"}),"模拟财务凭证.json");break;
   }
   case "assign":{
    const t=get("event",id),job={title:t.name+" · "+t.text,owner:"投资部",status:"待办理",due:day(),channel:"模拟待办",link:t.kind==="行情"?"估值管理":"投决复盘"};
    ops.save("事件转待办",t,job,s=>{s.records.event[id].done=true;s.records.job[uid()]=job});break;
   }
   case "job":form("新建模拟协同",[["title","事项"],["link","关联功能",ops.tabs],["channel","渠道",["飞书审批","飞书待办","飞书消息","飞书日历"]],["owner","负责人"],["due","截止日","date"]],{},v=>put("job",uid(),{...v,status:v.channel==="飞书审批"?"待审批":"待办理"},"新建协同"));break;
   case "handle":{
    const r=get("job",id);form("办理事项",[["status","办理结果",r.status==="待审批"?["通过","退回"]:["已办理"]],["comment","处理说明"]],r,v=>put("job",id,v,"办理协同"),note(esc(r.title)));break;
   }
   case "ics":{
    const r=get("job",id),clean=s=>s.replace(/[\r\n,;\\]/g," ");
    const ics=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Yeda//Demo//ZH","BEGIN:VEVENT","UID:"+clean(id)+"@demo.local","DTSTAMP:"+new Date().toISOString().replace(/[-:]/g,"").slice(0,15)+"Z","DTSTART;VALUE=DATE:"+r.due.replaceAll("-",""),"SUMMARY:模拟 "+clean(r.title),"END:VEVENT","END:VCALENDAR",""].join("\r\n");
    download(new Blob([ics],{type:"text/calendar"}),"模拟日程.ics");break;
   }
  }
 }
 return {screen,action};
})();
