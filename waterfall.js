"use strict";
const waterfall=(()=>{
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const money=c=>Number((c/1e6).toFixed(6));
 function cents(v){
  check(/^\d{1,10}(\.\d{1,6})?$/.test(String(v)),"金额以万元填写，最多六位小数");
  const [a,b=""]=String(v).split("."),n=Number(a)*1e6+Number(b.padEnd(6,"0"));
  check(Number.isSafeInteger(n),"金额过大");return n;
 }
 function date(v){
  const t=Date.parse(v);
  check(typeof v==="string"&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v,"请核对实际出资日和分配日");
  return t;
 }
 function split(total,weights){
  if(!total)return weights.map(()=>0);
  const sum=weights.reduce((a,x)=>a+BigInt(x),0n);
  check(sum>0n,"缺少分配权重");
  const parts=weights.map((x,i)=>{const n=BigInt(total)*BigInt(x);return {i,amount:Number(n/sum),rem:n%sum}});
  const extra=total-parts.reduce((s,x)=>s+x.amount,0);
  for(const x of [...parts].sort((a,b)=>Number(b.rem-a.rem)||a.i-b.i).slice(0,extra))x.amount++;
  return parts.map(x=>x.amount);
 }
 function compute(fundNotes,b){
  const {hurdle,carry,compound,catchUp,lots}=b,cut=date(b.cut),pool=cents(b.proceeds);
  check(pool>0&&[hurdle,carry].every(x=>Number.isFinite(x)&&x>=0&&x<=100)&&carry<100,"分配金额须大于零，年化门槛为 0–100%，分成须小于 100%");
  check(typeof compound==="boolean"&&typeof catchUp==="boolean","请检查计息和追补选项");
  check(Array.isArray(lots)&&lots.length>0&&lots.length<=500,"请录入 1 至 500 笔未返还出资");
  const owners=fundNotes["认缴/实缴信息"]||[],map=new Map();
  for(const lot of lots){
   const person=owners.find(x=>x.id===lot.lp);
   check(person&&person.id&&person.投资人名称&&owners.filter(x=>x.投资人名称===person.投资人名称).length===1,"请核对投资人姓名、重名或缺失档案");
   const days=(cut-date(lot.date))/86400000,amount=cents(lot.amount);
   check(days>=0&&amount>0,"每笔未返还本金须大于零且出资日不晚于分配日");
   const years=days/365,rate=hurdle/100;
   if(!map.has(lot.lp))map.set(lot.lp,{lp:lot.lp,name:person.投资人名称,capital:0,pref:0});
   const x=map.get(lot.lp);x.capital+=amount;
   x.pref+=Math.round(amount*(compound?Math.expm1(years*Math.log1p(rate)):years*rate));
   check(x.capital<=cents(person["实缴金额（万元）"]),"未返还本金超过档案实缴 · "+x.name);
  }
  const rows=[...map.values()],principals=rows.map(x=>x.capital),prefs=rows.map(x=>x.pref);
  const principal=principals.reduce((a,b)=>a+b,0),pref=prefs.reduce((a,b)=>a+b,0);
  check(Number.isSafeInteger(principal)&&Number.isSafeInteger(pref),"合计金额过大，请核对期限和利率");
  const returned=Math.min(pool,principal),priority=Math.min(pool-returned,pref),available=pool-returned-priority;
  const catchup=catchUp?Math.min(available,Math.round(priority*carry/(100-carry))):0;
  const rest=available-catchup,share=Math.round(rest*carry/100),gp=share+catchup;
  const cap=split(returned,principals),pr=split(priority,prefs),extra=split(rest-share,principals);
  const allocations=rows.map((x,i)=>({lp:x.lp,name:x.name,capital:money(cap[i]),priority:money(pr[i]),excess:money(extra[i]),total:money(cap[i]+pr[i]+extra[i])}));
  return {principal:money(principal),preferred:money(pref),returned:money(returned),priority:money(priority),catchup:money(catchup),share:money(share),gp:money(gp),allocations};
 }
 const list=(d,f)=>(d.settings.lpTransfers||[]).filter(x=>x.fund===f);
 const batches=(d,f)=>(d.settings.distributions||[]).filter(x=>x.fund===f&&!x.cancelled);
 const text=(s,title)=>{check(typeof s==="string"&&s.trim()&&s.length<=160,"请填写"+title+"，最多 160 字");return s.trim()};
 // Stored units are ten thousand yuan. All internal amounts are integer fen.
 function ledger(d,f,cut){
  date(cut);
  const n=d.notes[f],accounts=new Map(),seen=new Set(),events=[];
  const receipts=new Map((d.settings.receipts||[]).filter(x=>x.owner===f&&x.section==="缴款通知").map(x=>[x.id,x]));
  for(const p of n["认缴/实缴信息"]||[]){
   check(p.id&&p.投资人名称&&!accounts.has(p.id),"请核对投资人编号和名称");
   accounts.set(p.id,{lp:p.id,name:p.投资人名称,paid:0,all:0,net:0,reserved:0,lots:[]});
  }
  for(const x of n.现金流||[]){
   if(x.业务类型!=="缴款通知")continue;
   const a=accounts.get(x.投资人编号),r=receipts.get(x.receiptId);
   check(a&&a.name===x.往来单位&&r&&r.date===x.发生时间&&r.direction==="收款"&&x.类型==="收款"&&!seen.has(r.id),"缴款回单与账户不匹配或重复，请核对支付现金流");
   const v=cents(x["发生金额（万元）"]);
   check(v>0&&v===cents(r.amount),"缴款回单金额不符");
   seen.add(r.id);date(r.date);a.all+=v;
   if(r.date<=cut){a.paid+=v;a.lots.push({date:r.date,ref:r.reference,amount:v})}
  }
  check(seen.size===receipts.size,"存在未关联流水的缴款回单");
  for(const p of n["认缴/实缴信息"]||[]){
   const a=accounts.get(p.id);
   check(cents(p["实缴金额（万元）"]||0)===a.all,a.name+"的实缴与已核销缴款不一致，请先核对回单");
  }
  function move(a,to,v){
   for(const l of a.lots.sort((x,y)=>x.date.localeCompare(y.date)||String(x.ref).localeCompare(String(y.ref)))){
    if(!v)break;
    const k=Math.min(l.amount,v);
    if(to&&k)to.lots.push({...l,amount:k});
    l.amount-=k;v-=k;
   }
   check(!v,"可用份额不足，请核对转让金额和已占用本金");
  }
  for(const t of list(d,f))if(t.status==="已复核"&&t.date<=cut)events.push({date:t.date,t});
  for(const b of batches(d,f).slice().reverse())if(b.mode==="capital"&&b.cut<=cut)events.push({date:b.cut,b});
  for(const {t,b} of events.sort((x,y)=>x.date.localeCompare(y.date))){
   if(t){
    const a=accounts.get(t.from),z=accounts.get(t.to),v=cents(t.amount);
    check(a&&z&&a.name===t.sender&&z.name===t.buyer,"转让双方档案发生变化，请核对");
    move(a,z,v);a.net-=v;z.net+=v;
   }else for(const r of b.result.allocations){
    const a=accounts.get(r.lp),v=cents(r.capital);
    check(a&&a.name===r.name,"请核对历史分配账户");
    move(a,null,v);a.reserved+=v;
   }
  }
  const rows=[...accounts.values()].map(a=>({lp:a.lp,name:a.name,paid:money(a.paid),net:money(a.net),reserved:money(a.reserved),amount:money(a.paid+a.net-a.reserved),
   lots:a.lots.filter(l=>l.amount).map(l=>({lp:a.lp,date:l.date,amount:money(l.amount),ref:l.ref}))}));
  const total=rows.reduce((s,x)=>s+cents(x.amount),0);
  check(Number.isSafeInteger(total),"份额合计超出精度范围");
  return {cut,rows,total:money(total),transfers:events.filter(e=>e.t).map(e=>e.t.reference)};
 }
 function transfer(d,b,u,today,id){
  const all=d.settings.lpTransfers??=[],review=b.action==="lpReview",f=b.fund;
  const t=review?all.find(x=>x.fund===f&&x.id===b.id):{id,fund:f,date:b.date,amount:money(cents(b.amount)),from:b.from,to:b.to,
   basis:text(b.basis,"转让依据"),reference:text(b.reference,"协议编号"),author:u.name,created:today,status:"待复核"};
  if(review){
   check(t&&t.status==="待复核","仅可复核待处理的转让");
   check(["管理员","审批人","财务"].includes(u.role)&&(u.local||t.author!==u.name),"须由另一名复核人确认");
   const result={reviewer:u.local?"演示复核人":u.name,reviewed:today,opinion:text(b.opinion,"复核意见")};
   if(b.reject===true){Object.assign(t,result,{status:"已退回"});return}
   Object.assign(t,result);
  }else{
   check(["管理员","经办人"].includes(u.role),"无登记转让权限");
   check(!list(d,f).some(x=>x.reference===t.reference&&x.status!=="已退回"),"转让协议编号重复");
  }
  date(t.date);
  check(t.date<=today&&t.amount>0,"转让须已生效且金额大于零");
  check(!batches(d,f).some(x=>x.cut>=t.date),"生效日已有分配底稿，请核对历史批次");
  check(!list(d,f).some(x=>x.status==="已复核"&&x.date>t.date),"不得早于已复核转让，请按生效日顺序登记");
  const book=ledger(d,f,t.date),a=book.rows.find(x=>x.lp===t.from),z=book.rows.find(x=>x.lp===t.to);
  check(a&&z&&a!==z,"请在本基金选择不同的转让双方");
  check(cents(a.amount)>=cents(t.amount),"转让方可用份额不足");
  if(review){
   check(t.sender===a.name&&t.buyer===z.name,"双方档案已变更，请退回重提");
   Object.assign(t,{before:a.amount,receivedBefore:z.amount,status:"已复核"});
  }else all.push({...t,sender:a.name,buyer:z.name});
 }
 function preview(d,b){
  const n=d.notes[b.fund];
  if(!b.mode){
   check(!list(d,b.fund).some(x=>x.status!=="已退回")&&!batches(d,b.fund).some(x=>x.mode),"已启用份额台账，请按登记日测算");
   return {result:compute(n,b),lots:b.lots};
  }
  check(["income","capital"].includes(b.mode),"请选择收益分配或本金瀑布");
  check(!list(d,b.fund).some(x=>x.status==="待复核"&&x.date<=b.cut),"登记日前有待复核转让，请先处理");
  check(!batches(d,b.fund).some(x=>x.cut>b.cut),"已有后续批次，请按日期顺序生成分配");
  check(!batches(d,b.fund).some(x=>!x.mode&&x.result.returned),"已有手工返本底稿，无法确认剩余本金");
  const book=ledger(d,b.fund,b.cut),rows=book.rows.filter(x=>x.amount>0),pool=cents(b.proceeds);
  check(pool>0&&rows.length,"请核对分配金额和登记日可用份额");
  const lots=rows.flatMap(x=>x.lots);
  if(b.mode==="income"){
   const parts=split(pool,rows.map(x=>cents(x.amount)));
   return {book,lots,result:{gp:0,returned:0,allocations:rows.map((x,i)=>({lp:x.lp,name:x.name,capital:0,total:money(parts[i])}))}};
  }
  const persons=rows.map(x=>({id:x.lp,投资人名称:x.name,"实缴金额（万元）":x.amount}));
  return {book,lots,result:compute({"认缴/实缴信息":persons},{...b,lots})};
 }
 function revoke(d,b,u,today){
  const plan=batches(d,b.fund).find(x=>x.id===b.id),n=d.notes[b.fund];
  check(plan&&plan.mode&&(u.role==="管理员"||u.name===plan.author),"请由经办人或管理员撤回");
  const rows=n.基金分配.filter(x=>x.分配方案===plan.id);
  check(rows.length&&rows.every(r=>r.状态==="草稿"&&!(d.notes.daily||[]).some(j=>j.objectId===b.fund&&j.entryId===r.id)),"仅可撤回全部未提交的分配草稿");
  check(plan.mode!=="capital"||(batches(d,b.fund)[0]===plan&&!list(d,b.fund).some(x=>x.status==="已复核"&&x.date>plan.cut)),"后续份额已引用本批次");
  plan.cancelled={by:u.name,on:today,reason:text(b.reason,"撤回原因")};
  n.基金分配=n.基金分配.filter(x=>x.分配方案!==plan.id);
 }
 function apply(db,b,user,today,id){
  const fund=[...db.自管基金,...db.参股基金].find(f=>f.id===b.fund);
  check(fund,"请选择基金");const n=db.notes[fund.id]??={};
  if(["lpTransfer","lpReview"].includes(b.action))return transfer(db,b,user,today,id);
  check(["管理员","经办人"].includes(user.role),"无拟定分配权限");
  if(b.action==="lpRevoke")return revoke(db,b,user,today);
  check(!b.mode||b.cut<=today,"登记日不得晚于今天");
  const {result,book,lots}=preview(db,b);
  const plans=db.settings.distributions??=[];
  check(typeof b.reference==="string"&&b.reference.trim()&&b.reference.length<=100,"请填写分配批次编号");
  check(!plans.some(x=>x.fund===fund.id&&x.reference===b.reference.trim()),"批次编号重复");
  const payees=result.allocations.filter(x=>x.total>0);
  if(result.gp){
   check(typeof b.gp==="string"&&b.gp.trim()&&b.gp.length<=100,"请填写管理人收款主体");
   payees.push({name:b.gp.trim(),total:result.gp,lp:""});
  }
  const plan={id,fund:fund.id,reference:b.reference.trim(),author:user.name,created:today,result,cut:b.cut,proceeds:b.proceeds,carry:b.carry,hurdle:b.hurdle,compound:b.compound,catchUp:b.catchUp,gp:b.gp,...(book?{book,mode:b.mode}:{}),lots:lots.map(({lp,date,amount})=>({lp,date,amount}))};
  plans.unshift(plan);
  const list=n.基金分配??=[];
  payees.forEach((x,i)=>list.unshift({id:id+"-"+i,分配方案:id,投资人编号:x.lp,投资人名称:x.name,"本期分配总金额（万元）":x.total,基金分配日期:b.cut,资金来源:plan.reference,事项名称:plan.reference+" · "+x.name,状态:"草稿",填写人:user.name}));
  (n.变更记录??=[]).unshift({操作:"分配草稿 · "+plan.reference,填写人:user.name,填写时间:today});
 }
 function linked(d,f,id){
  return list(d,f).some(x=>x.status!=="已退回"&&[x.from,x.to].includes(id))||batches(d,f).some(p=>p.book?.rows.some(x=>x.lp===id));
 }
 return {compute,split,apply,cents,ledger,preview,list,linked};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=waterfall;
