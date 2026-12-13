"use strict";
const cashAudit=(()=>{
 const fields={"退出应收":["收款","应收金额（万元）"],"缴款通知":["收款","本期应缴金额（万元）"],"基金管理费":["付款","本期应付管理费（万元）"],"基金分配":["付款","本期分配总金额（万元）"],"注资缴款":["付款","付款金额（万元）"]};
 const amount="发生金额（万元）";
 const key=(owner,section,entry)=>JSON.stringify([owner,section,entry]);
 const index=(rows,by)=>{
  const map=new Map();
  for(const row of rows){
   const k=by(row);
   if(!map.has(k))map.set(k,[]);
   map.get(k).push(row);
  }
  return k=>map.get(k)||[];
 };
 // Integer fen. 1 万元 = 1,000,000 分.
 function cents(v){
  const m=/^(\d+)(?:\.(\d{1,6})0*)?$/.exec(String(v??"").trim());
  if(!m||m[1].length>18)return null;
  return BigInt(m[1])*1000000n+BigInt((m[2]||"").padEnd(6,"0"));
 }
 function format(v){
  if(v==null)return "—";
  const n=v<0n?-v:v,frac=String(n%1000000n).padStart(6,"0").replace(/0+$/,"");
  return (v<0n?"−":"")+(n/1000000n).toLocaleString("zh-CN")+(frac?"."+frac:"");
 }
 const validDate=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const split=s=>["缴款通知","退出应收"].includes(s);
 function balance(data,owner,section,row,cut="9999-12-31"){
  const total=cents(row[fields[section][1]]);
  const receipts=(data.settings.receipts||[]).filter(r=>r.owner===owner&&r.entry===row.id&&r.section===section&&r.date<=cut);
  const paid=receipts.reduce((s,r)=>s+(cents(r.amount)??0n),0n);
  const remaining=(total??0n)-paid;
  const valid=total>0n&&remaining>=0n&&receipts.every(r=>cents(r.amount)>0n&&r.direction===fields[section][0])&&
   new Set(receipts.map(r=>r.reference)).size===receipts.length&&new Set(receipts.map(r=>r.id)).size===receipts.length;
  return {total,paid,remaining,receipts,valid};
 }
 function reconcile(data,fund="",start="",end=""){
  const receipts=data.settings.receipts||[],funds=[...data.自管基金,...data.参股基金];
  const records=funds.flatMap(f=>(data.notes[f.id]?.现金流||[]).map((r,i)=>({f,r,i})));
  const byReceipt=index(receipts,x=>x.id),byReference=index(receipts,x=>x.reference);
  const orderKey=x=>key(x.owner,x.section,x.entry);
  const byOrder=index(receipts,orderKey),links=index(records,x=>x.r.receiptId);
  const jobs=index(data.notes.daily||[],x=>key(x.objectId,x.sub,x.entryId));
  const orders=index(funds.flatMap(f=>Object.keys(fields).flatMap(s=>(data.notes[f.id]?.[s]||[]).map(row=>({row,k:key(f.id,s,row.id)})))),x=>x.k);
  const rows=[];
  function inspect(f,r,i,orphan){
   if(fund&&f.id!==fund)return;
   const date=r.发生时间,dated=validDate(date);
   if(dated&&(start&&date<start||end&&date>end))return;
   const issues=[],value=cents(r[amount]),inbound=r.类型==="收款";
   if(!dated)issues.push("日期缺失或无效");
   if(!inbound&&r.类型!=="付款")issues.push("方向无效");
   if(!value)issues.push("金额无效或超出分位精度");
   if(orphan)issues.push("回单无对应流水");
   if(r.receiptId&&links(r.receiptId).length>1)issues.push("重复关联同一回单");
   const included=!issues.length;
   const candidates=r.receiptId?byReceipt(r.receiptId):[];
   const receipt=orphan||(candidates.length===1&&candidates[0].owner===f.id?candidates[0]:null);
   let entry,history=[];
   if(r.receiptId&&!receipt)issues.push("回单缺失、重复或基金不符");
   if(receipt){
    const k=orderKey(receipt),match=orders(k),rule=Object.hasOwn(fields,receipt.section)&&fields[receipt.section];
    if(!receipt.reference||byReference(receipt.reference).length!==1)issues.push("回单编号缺失或重复");
    if(!split(receipt.section)&&byOrder(k).length!==1)issues.push("同一业务重复核销");
    if(!orphan&&(receipt.direction!==r.类型||receipt.date!==date||(receipt.section==="退出应收"?"项目回款":receipt.section)!==r.业务类型||cents(receipt.amount)!==value))issues.push("回单与流水不符");
    if(!rule||match.length!==1)issues.push("原业务单据缺失或不唯一");
    else{
     entry=match[0].row;
     if(entry.状态!=="审批通过")issues.push("单据未审批通过");
     const partial=split(receipt.section),exit=receipt.section==="退出应收";
     if(rule[0]!==receipt.direction||(partial?!balance(data,f.id,receipt.section,entry).valid:cents(entry[rule[1]])!==cents(receipt.amount)))issues.push("审批金额或方向与回单不符");
     const party=entry.投资人名称||entry.投资人||entry.出资主体;
     if(!orphan&&((party&&party!==r.往来单位)||(entry.投资人编号||receipt.lp||"")!==(r.投资人编号||"")))issues.push("往来单位或投资人不符");
     history=exit?jobs(key(entry.project,"退出决策",entry.decision)):jobs(k);
     if(exit){
      const ref=data.notes[entry.project]?.项目回收款?.filter(z=>z.receiptId===receipt.id)||[];
      if(ref.length!==1||ref[0].时间!==date||ref[0].退出编号!==entry.id||cents(ref[0]["金额(万元)"])!==value)issues.push("项目回收款与基金流水不符");
     }
     const passed=history.filter(j=>j.stage==="审批通过");
     if(passed.length!==1)issues.push("审批记录缺失或不唯一");
     else if(passed[0].submitted&&cents(passed[0].submitted[exit?"退出金额（万元）":rule[1]])!==cents(entry[rule[1]]))issues.push("提交时金额与回单不符");
    }
   }
   rows.push({f,r,date,value,inbound,included,issues,receipt,entry,history,orphan:!!orphan,
    status:issues.length?"待核对":receipt?"已核对":"手工流水",token:key(f.id,orphan?"receipt":"flow",orphan?orphan.id:[r.id||'',i])});
  }
  for(const {f,r,i} of records)inspect(f,r,i);
  const owners=new Map(funds.map(f=>[f.id,f]));
  for(const rec of receipts)if(!links(rec.id).some(x=>x.f.id===rec.owner))inspect(owners.get(rec.owner)||{id:rec.owner,基金名称:"原基金缺失"},{发生时间:rec.date,类型:rec.direction,业务类型:rec.section,[amount]:rec.amount},null,rec);
  rows.sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
  let income=0n,outlay=0n;
  for(const x of rows)if(x.included){if(x.inbound)income+=x.value;else outlay+=x.value}
  return {rows,income,outlay,net:income-outlay};
 }
 function example(){
  const f={id:"audit-demo",基金名称:"示例 · 先进制造一期"},notes={现金流:[]},receipts=[],daily=[];
  for(const [i,section,value,party] of [[1,"缴款通知","1200","示例产业集团"],[2,"基金分配","82.35","示例产业集团"],[3,"基金管理费","12.65","示例管理公司"]]){
   const [direction,field]=fields[section],date="2026-09-0"+(i+3),entry="order-"+i,id="bank-"+i;
   notes[section]=[{id:entry,投资人名称:party,[field]:value,状态:"审批通过"}];
   daily.push({objectId:f.id,sub:section,entryId:entry,stage:"审批通过",person:"经办甲",reviewer:"审批乙",date:"2026-09-01",submitted:{[field]:value,投资人名称:party},votes:[{node:0,actor:"风控专员",action:"approve",comment:"金额与协议一致",date:"2026-09-02"},{node:1,actor:"审批乙",action:"approve",comment:"同意办理",date:"2026-09-03"}]});
   receipts.push({id,owner:f.id,entry,section,date,direction,amount:value,reference:"模拟回单 00"+i,actor:"财务丙"});
   notes.现金流.push({id,receiptId:id,发生时间:date,类型:direction,业务类型:section,往来单位:party,[amount]:i===3?"12.60":value});
  }
  notes.现金流.push({id:"manual",发生时间:"2026-09-07",类型:"收款",业务类型:"利息",往来单位:"示例银行",[amount]:"0.36",备注:"手工登记利息"});
  return {自管基金:[f],参股基金:[],notes:{[f.id]:notes,daily},settings:{receipts}};
 }
 const demoId="__cash_example__";
 const range=()=>{const [a,b]=detailMode.split("~");return [validDate(a)?a:"",validDate(b)?b:""]};
 const get=()=>reconcile(rid===demoId?example():db,rid===demoId?"":rid,...range());
 const link=(title,id,metric="",period="")=>btn(title,"cloudGo",JSON.stringify(["驾驶舱",id,"财务分析",metric,period]),"link");
 function ledger(){
  const {rows,income,outlay,net}=get(),[a,b]=range();
  const cards=[["累计收款",format(income),x=>x.included&&x.inbound],["累计付款",format(outlay),x=>x.included&&!x.inbound],["收付净额",format(net),x=>x.included],["待核对",rows.filter(x=>x.issues.length).length+" 笔",x=>x.issues.length],["手工流水",rows.filter(x=>x.status==="手工流水").length+" 笔",x=>x.status==="手工流水"]];
  const current=cards.find(x=>x[0]===sub)||cards[2],list=rows.filter(current[2]);
  const actions='<div class="bar iv"><label>起始日 <input id="ca-start" type="date" value="'+a+'"></label><label>截止日 <input id="ca-end" type="date" value="'+b+'"></label>'+btn("查询","ca-range","","primary")+link("全部日期",rid,current[0])+(rid===demoId?"":link("查看回单穿透示例",demoId))+'</div>';
  return actions+'<div class="cc-grid ca-grid">'+cards.map(c=>'<button type="button" class="'+(c===current?"selected":"")+'" data-a="cloudGo" data-v="'+esc(JSON.stringify(["驾驶舱",rid,"财务分析",c[0],detailMode]))+'">'+c[0]+'　↘<strong>'+c[1]+'</strong></button>').join("")+'</div>'+
   '<div class="bar"><h3>'+current[0]+' · '+list.length+' 笔</h3><span>收款 '+format(income)+' − 付款 '+format(outlay)+' = 净额 '+format(net)+' 万元</span></div>'+
   '<p>按流水日期含首尾日。金额、日期、方向无效及重复关联同一回单的流水不计入收付，日期无效的记录始终列入待核对。单据差异保留账面金额。手工流水未匹配银行回单。</p>'+
   table(["基金","发生日期","业务 / 往来单位","方向","金额（万元）","核对结果","依据"],list.map(x=>[esc(x.f.基金简称||x.f.基金名称),esc(x.date||"—"),esc([x.r.业务类型,x.r.往来单位].filter(Boolean).join(" · ")),esc(x.r.类型),format(x.value),esc((x.included?"":"未计入 · ")+(x.issues.join("、")||x.status)),btn(x.receipt?"穿透回单":"查看依据","ca-open",x.token,"link")]))+
   (!list.length?'<p>当前范围没有符合条件的记录。</p>':"");
 }
 function evidence(receipt){
  return (receipt.files||[]).map(f=>btn("下载回单原件 · "+f.name,"download",f.id,"link")+(f.sha256?'<p style="overflow-wrap:anywhere">SHA-256 · '+esc(f.sha256)+'</p>':"")).join("")||"<p>未附银行回单原件</p>";
 }
 function inspect(x,back=""){
  const {r,f,receipt:c,entry,history}=x;
  const info=o=>kv(o,Object.keys(o));
  const row=o=>info(Object.fromEntries(Object.entries(o).filter(([k,v])=>!["id","receiptId","投资人编号","分配方案"].includes(k)&&v!=null&&typeof v!=="object")));
  const receiptValue=c?cents(c.amount):null;
  const delta=!x.orphan&&x.value!=null&&receiptValue!=null?x.value-receiptValue:0n;
  const diff=delta?'<p class="rv-tag pending">流水比回单'+(delta<0n?"少":"多")+format((delta<0n?-delta:delta)*10000n)+' 元</p>':"";
  const votes=history.map(j=>'<section class="desk-note"><b>'+esc([j.date,j.person+" 提交",j.stage].join(" · "))+'</b>'+
   (j.submitted?'<p>提交时明细</p>'+row(j.submitted):"")+
   (j.votes?.length?table(["级次","审批人","决定","意见","时间"],j.votes.map(v=>[v.node+1,esc(v.actor),v.action==="approve"?"通过":"退回",esc(v.comment||"—"),esc(v.date)])):'<p>'+esc([j.reviewer,j.reviewedAt].filter(Boolean).join(" · ")||"缺少审批人记录")+'</p>')+'</section>').join("");
  modal((rid===demoId?"模拟数据 · ":"")+"收付穿透 · "+x.status,'<div class="printDoc"><h3>'+esc(f.基金名称)+'</h3><p>'+esc(x.issues.join("；")||x.status)+' · '+(x.included?"计入账面收付":"未计入账面收付")+'</p>'+diff+'<h3>资金流水</h3>'+
   (x.orphan?"未找到对应流水":row(r))+'<h3>财务回单</h3>'+
   (c?info({回单编号:c.reference,日期:c.date,方向:c.direction,"金额（万元）":c.amount,财务确认人:c.actor,登记时间:c.at||"—"})+evidence(c):r.receiptId?"无法唯一匹配本基金回单":"手工流水，未关联回单")+
   (entry?'<h3>原始单据 · '+esc(c.section)+'</h3>'+row(entry)+'<h3>审批记录</h3>'+(votes||"无可核对的审批记录"):"")+'</div>'+
   (rid!==demoId&&c&&entry&&!x.issues.length?btn("收付款证明","receiptPrint",key(c.owner,c.section,c.entry),"link"):"")+btn("打印核对明细","printNow"),false,back);
 }
 if(typeof document!=="undefined")document.addEventListener("click",e=>{
  const el=e.target.closest('[data-a^="ca-"]');if(!el)return;
  if(el.dataset.a==="ca-range"){
   const a=$("#ca-start").value,b=$("#ca-end").value;
   if(a&&b&&a>b)return notice("起始日不能晚于截止日");
   navigate("驾驶舱",rid,"财务分析",sub,a+"~"+b);
  }else{
   const x=get().rows.find(t=>t.token===el.dataset.v);
   if(x)inspect(x);else notice("流水已变化，请刷新后重试");
  }
 });
 return {balance,split,reconcile,format,cents,fields,key,evidence,ledger,example,demoId,inspect};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=cashAudit;
