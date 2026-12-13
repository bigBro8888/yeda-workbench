"use strict";
// Statements stay separate from approved business cash movements.
const bankJournal=(()=>{
 const cash=typeof module!=="undefined"&&module.exports?require("./cash-audit.js"):cashAudit;
 const header=["账户编号","流水号","日期","方向","金额（万元）","往来单位"];
 const need=(ok,msg)=>{if(!ok)throw Error(msg)};
 const inPeriod=(date,q)=>date?.slice(0,4)===q.slice(0,4)&&Math.ceil(+date.slice(5,7)/3)===+q.slice(-1);
 const identity=r=>JSON.stringify([r.account,r.ref]);
 const same=(a,b)=>["date","dir","amount","party"].every(k=>a[k]===b[k]);
 const all=s=>Object.values(s.records.statements||{});
 const value=n=>cash.format(n).replaceAll(",","");
 function parse(source){
  const text=source.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n"),rows=[];
  let line=[],field="",quoted=false,closed=false;
  for(const ch of text+"\n"){
   if(ch==='"'){
    if(quoted){quoted=false;closed=true}
    else if(closed){field+=ch;quoted=true;closed=false}
    else {need(!field,"引号位置有误，请检查 CSV");quoted=true}
   }else if(quoted)field+=ch;
   else if(ch===","||ch==="\n"){
    line.push(field.trim());field="";closed=false;
    if(ch==="\n"){
     if(line.length!==1||line[0])rows.push(line);
     line=[];
     need(rows.length<=1001,"单次最多 1,000 笔，请分批导入");
    }
   }else {need(!closed,"引号后有多余字符");field+=ch}
  }
  need(!quoted,"CSV 引号未闭合");
  need(JSON.stringify(rows.shift())===JSON.stringify(header),"表头应为 "+header.join("、"));
  need(rows.length,"文件没有明细行");
  return rows;
 }
 function inspect(s,q,text){
  const seen=new Map(all(s).map(x=>[identity(x),x]));
  const lines=parse(text).map((cols,i)=>{
   const [account,ref,date,dir,raw,party]=cols,amount=cash.cents(raw);
   const row={account,ref,date,dir,amount:amount==null?raw:value(amount),party};
   const key=identity(row),prior=seen.get(key);
   let error="";
   if(cols.length!==6||cols.some(x=>!x||x.length>120||/[\x00-\x1F]/.test(x)))error="缺项或格式有误";
   else if(!/^20\d\d-\d\d-\d\d$/.test(date)||new Date(date).toJSON()?.slice(0,10)!==date)error="日期无效";
   else if(!inPeriod(date,q))error="不属于 "+q;
   else if(!["收款","付款"].includes(dir))error="方向须为收款或付款";
   else if(!amount||!/^\d+(\.\d{1,6})?$/.test(raw))error="金额须为正数且精确到分";
   else if(prior&&!same(prior,row))error="同账户同号冲突";
   if(!error&&!prior)seen.set(key,row);
   return {row,line:i+1,error,status:error||(prior?"重复跳过":"新增")};
  });
  const fresh=lines.filter(x=>x.status==="新增").map(x=>x.row);
  const failed=lines.filter(x=>x.error).length,skipped=lines.length-fresh.length-failed;
  return {lines,fresh,failed,skipped};
 }
 function post(s,q,file,id,time,by){
  const {fresh,failed,skipped}=inspect(s,q,file.text);
  need(!failed,"本批次存在异常，未写入流水");
  need(fresh.length,"全部流水已存在");
  const batches=s.records.bankBatches??={},rows=s.records.statements??={};
  need(!Object.hasOwn(batches,id),"批次编号已存在");
  batches[id]={...file,time,by,q,count:fresh.length,skipped};
  fresh.forEach((x,i)=>rows[id+"-"+i]={...x,batch:id});
 }
 function totals(rows){
  let income=0n,outlay=0n;
  for(const row of rows){
   const n=cash.cents(row.amount);
   need(n>0n&&["收款","付款"].includes(row.dir),"流水金额或方向无效");
   if(row.dir==="收款")income+=n;else outlay+=n;
  }
  return {count:rows.length,income,outlay,net:income-outlay};
 }
 function summary(d,s,q){
  need(/^20\d\dQ[1-4]$/.test(q),"请核对统计季度");
  const months=["01-01","04-01","07-01","10-01"],ends=["03-31","06-30","09-30","12-31"];
  const y=q.slice(0,4)+"-",i=+q.slice(-1)-1;
  const a=cash.reconcile(d,"",y+months[i],y+ends[i]);
  const bank=totals(all(s).filter(x=>inPeriod(x.date,q)));
  const pack=x=>[x.count,cash.format(x.income),cash.format(x.outlay),cash.format(x.net)];
  return {q,business:pack({...a,count:a.rows.filter(x=>x.included).length}),bank:pack(bank),
   exceptions:a.rows.filter(x=>x.issues.length).length,batches:Object.values(s.records.bankBatches||{}).filter(x=>x.q===q).length};
 }
 function sample(d,q){
  const rows=(d.settings.receipts||[]).filter(r=>inPeriod(r.date,q)&&r.reference).slice(0,6).map(r=>{
   const x=d.notes[r.owner]?.现金流?.find(x=>x.receiptId===r.id);
   return ["模拟户-"+r.owner,r.reference,r.date,r.direction,r.amount,x?.往来单位||"示例托管户"];
  });
  const date=q.slice(0,4)+"-"+String(+q.slice(-1)*3).padStart(2,"0")+"-20";
  rows.push(["模拟户-01","BT-"+q+"-01",date,"收款","28.000001","示例投资人"],["模拟户-01","BT-"+q+"-02",date,"付款","0.52","示例托管行"]);
  return "\uFEFF"+[header,...rows].map(cols=>cols.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(",")).join("\r\n");
 }
 return {header,all,inspect,post,sample,summary,totals,inPeriod};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=bankJournal;
