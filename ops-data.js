"use strict";
const opsData=(()=>{
 const {btnOp:b,panelOf:card,metrics,note,badge}=ops;
 const journal=bankJournal,fmt=cashAudit.format;
 const sumTitle=["计入笔数","收款","付款","净额"];
 const fileOut=(text,name)=>download(new Blob([text],{type:"text/csv;charset=utf-8"}),name);
 const hash=async text=>{
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
 };
 let pending;
 function trial(c,file){
  const {lines,fresh,skipped,failed}=journal.inspect(c.s,c.q,file.text);
  const stats=journal.totals(fresh),ok=!failed&&fresh.length;
  if(failed)lines.sort((a,z)=>Number(!!z.error)-Number(!!a.error));
  const message=failed?"异常行已置顶，整批未写入。请按序号修正后重传。":!fresh.length?"全部已存在，无需导入。":"仅写入新增流水，净额 "+fmt(stats.net)+" 万元。";
  pending=null;
  modal("核对银行流水 · "+c.q,'<div class="op-trial">'+note(esc(file.name)+"　·　新增 "+fresh.length+" 笔　·　重复 "+skipped+" 笔　·　异常 "+failed+" 笔")+
   '<p class="'+(failed?"op-error":"op-note")+'">'+message+'</p>'+
   table(["序号","账户 / 流水","日期","往来单位","方向","金额（万元）","校验"],lines.map(({row:r,status,line,error})=>[line,esc(r.account||"")+"<br>"+esc(r.ref||""),esc(r.date||""),esc(r.party||""),esc(r.dir||""),esc(r.amount||""),badge(status,!!error)]))+
   '</div>');
  if(ok){
   pending={file,q:c.q,s:c.s};
   $("#dialogForm footer").insertAdjacentHTML("beforeend",b("确认导入 "+fresh.length+" 笔","bank-post","","primary"));
  }
 }
 function screen(c){
  const rows=journal.all(c.s).filter(x=>journal.inPeriod(x.date,c.q)).reverse().sort((a,z)=>z.date.localeCompare(a.date));
  const batch=ops.list("bankBatches").filter(x=>x.q===c.q).reverse(),totals=journal.totals(rows);
  const refs=new Map(),receipts=new Map();
  for(const x of journal.all(c.s))refs.set(x.ref,(refs.get(x.ref)||0)+1);
  for(const r of db.settings.receipts||[])receipts.set(r.reference,[...(receipts.get(r.reference)||[]),r]);
  function compare(x){
   const hits=receipts.get(x.ref)||[],r=hits[0];
   if(!hits.length)return "待认领";
   if(hits.length!==1||refs.get(x.ref)>1)return "编号多次出现";
   if(r.date!==x.date||r.direction!==x.dir)return "日期或方向不符";
   if(cashAudit.cents(r.amount)!==cashAudit.cents(x.amount))return "金额不符";
   const flow=db.notes[r.owner]?.现金流?.find(t=>t.receiptId===r.id);
   if(!flow?.往来单位)return "待核往来单位";
   return flow.往来单位===x.party?"要素相符":"往来单位不符";
  }
  const show=(data,demo)=>table(["日期","账户编号","流水号","往来单位","方向","金额（万元）","回单核对"],data.map(x=>{
   const check=demo?"未导入":compare(x);
   return [esc(x.date),esc(x.account),esc(x.ref),esc(x.party),x.dir,fmt(cashAudit.cents(x.amount)),badge(check,!demo&&check!=="要素相符")];
  }));
  return card("银行流水导入 · "+c.q,
   note("按账户编号和流水号去重。相同记录跳过，同号内容冲突会停止整批导入。这里只核对回单，不改动基金账簿。")+
   '<div class="op-row">'+b("选择 CSV","bank-file","","primary")+b("预览本季样例","bank-sample")+b("下载样表","bank-template")+
   '<input type="file" hidden id="op-bank-file" accept=".csv,text/csv"></div>'+
   note("UTF-8 编码，单份限 256 KB、1,000 笔。金额填正数，单位万元，最多六位小数。")+
   '<p class="op-error" id="op-bank-error" role="alert"></p>',ops.open("备份与核对 →","备份恢复","",c.q))+
   (rows.length?metrics([["本季流水",rows.length+" 笔",batch.length+" 个批次"],["收款",fmt(totals.income),"万元"],["付款",fmt(totals.outlay),"万元"],["净额",fmt(totals.net),"万元"]])+
    card("银行明细",note("按回单编号查找业务，核对日期、方向、金额与往来单位。编号有多笔匹配时需人工查验。")+show(rows,false))+
    card("导入批次",table(["导入时间","经办人","来源文件","新增","跳过","摘要 SHA-256","原件"],batch.map(x=>[esc(x.time),esc(x.by),esc(x.name),x.count,x.skipped,esc(x.hash.slice(0,12)),b("下载原件","bank-source",x.id,"link")]))):
    card("本季样例 · 尚未导入",show(journal.inspect(c.s,c.q,journal.sample(db,c.q)).fresh,true)));
 }
 async function action(c,a,id){
  const example=()=>({name:c.q+"-银行流水样表.csv",text:journal.sample(db,c.q)});
  if(a==="bank-template")return fileOut(example().text,example().name);
  if(a==="bank-sample")return trial(c,example());
  if(a==="bank-file"){
   const input=$("#op-bank-file");
   input.value="";
   input.onchange=async()=>{
    const file=input.files[0],err=$("#op-bank-error");
    if(!file)return;
    err.textContent="";
    try{
     if(!/\.csv$/i.test(file.name)||file.size>262144)throw Error("请选择 256 KB 以内的 CSV 文件");
     const text=new TextDecoder("utf-8",{ignoreBOM:true,fatal:true}).decode(await file.arrayBuffer());
     if(input.isConnected)trial(c,{name:file.name,text});
    }catch(e){err.textContent=e instanceof TypeError?"请将文件保存为 UTF-8 编码的 CSV":e.message}
   };
   input.click();return;
  }
  if(a==="bank-post"){
   const item=pending;
   if(!item||item.q!==c.q||item.s!==c.s)throw Error("数据已变更，请重新选择文件");
   const file={...item.file,hash:await hash(item.file.text)},batch=uid(),time=new Date().toLocaleString("sv-SE");
   if(!$("#modal[open] [data-a=op-bank-post]")||pending!==item)return;
   const {fresh,skipped}=journal.inspect(c.s,c.q,file.text);
   try{ops.save("银行流水增量导入",null,{期间:c.q,文件:file.name,新增:fresh.length,跳过:skipped,摘要:file.hash},
    s=>journal.post(s,c.q,file,batch,time,actor()))}
   catch(e){
    const msg=e.name==="QuotaExceededError"?"浏览器空间不足，本批未写入。":e.message;
    const el=$(".op-trial p:nth-child(2)");
    if(!el)throw e;
    el.className="op-error";el.textContent=msg;el.scrollIntoView({block:"center"});return;
   }
   pending=null;return;
  }
  if(a==="bank-source"){
   const x=ops.get("bankBatches",id);
   if(!x.text||await hash(x.text)!==x.hash)throw Error("原件摘要不符，请核对备份");
   fileOut(x.text,x.name);
  }
 }
 function summary(d,s,q){
  const x=journal.summary(d,s,q);
  return [["基金账簿",...x.business],["银行流水",...x.bank],["账簿待核对",x.exceptions],["导入批次",x.batches]];
 }
 function compare(before,after){
  const lines=before.flatMap(([title,...data],i)=>data.map((v,j)=>{
   const x=after[i][j+1];
   return [title+(data.length>1?" · "+sumTitle[j]:""),esc(v),esc(x),badge(v===x?"一致":"有变化",v!==x)];
  }));
  return table(["核对项目（万元）","备份","当前副本","比对"],lines);
 }
 function proof(c){
  if(demoData.mode!=="restore")return "";
  const meta=JSON.parse(localStorage.getItem(storage+".proof")||"null");
  if(!meta)return "";
  const now=summary(db,c.s,meta.q),same=JSON.stringify(now)===JSON.stringify(meta.before);
  return card("恢复核对 · "+meta.q,note("备份时间 "+esc(meta.time)+"　·　恢复时已核验档案、经营记录及 "+esc(meta.files)+" 份档案附件（银行 CSV 随经营记录保存）。副本可独立操作。")+
   '<p class="op-proof">'+badge(same?"本季合计一致":"副本合计已变化",!same)+"　SHA-256　"+esc(meta.hash)+'</p>'+
   compare(meta.before,now)+note("按发起演练时选择的季度核对。账簿按财务分析口径统计，银行流水为独立对账数据。")+
   '<div class="op-row">'+ops.open("核查银行流水 →","银行流水","",meta.q)+ops.jump("查看基金收付 →","驾驶舱","","财务分析","收付净额",meta.range)+"</div>",
   b("返回原演示库","restore-return","","primary"));
 }
 function back(){
  const m=JSON.parse(localStorage.getItem(storage+".proof")),url=new URL(location.href);
  url.searchParams.set("demo",m.mode);url.hash="经营管理//备份恢复//"+m.q;location.assign(url);
 }
 return {action,screen,proof,summary,back};
})();
