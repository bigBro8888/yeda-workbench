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
 function apply(db,b,user,today,id){
  check(["管理员","经办人"].includes(user.role),"无拟定分配权限");
  const fund=[...db.自管基金,...db.参股基金].find(f=>f.id===b.fund);
  check(fund,"请选择基金");const n=db.notes[fund.id]??={},result=compute(n,b);
  const plans=db.settings.distributions??=[];
  check(typeof b.reference==="string"&&b.reference.trim()&&b.reference.length<=100,"请填写分配批次编号");
  check(!plans.some(x=>x.fund===fund.id&&x.reference===b.reference.trim()),"批次编号重复");
  const payees=result.allocations.filter(x=>x.total>0);
  if(result.gp){
   check(typeof b.gp==="string"&&b.gp.trim()&&b.gp.length<=100,"请填写管理人收款主体");
   payees.push({name:b.gp.trim(),total:result.gp,lp:""});
  }
  const plan={id,fund:fund.id,reference:b.reference.trim(),author:user.name,created:today,result,cut:b.cut,proceeds:b.proceeds,carry:b.carry,hurdle:b.hurdle,compound:b.compound,catchUp:b.catchUp,gp:b.gp,lots:b.lots.map(({lp,date,amount})=>({lp,date,amount}))};
  plans.unshift(plan);
  const list=n.基金分配??=[];
  payees.forEach((x,i)=>list.unshift({id:id+"-"+i,分配方案:id,投资人编号:x.lp,投资人名称:x.name,"本期分配总金额（万元）":x.total,基金分配日期:b.cut,资金来源:plan.reference,事项名称:plan.reference+" · "+x.name,状态:"草稿",填写人:user.name}));
  (n.变更记录??=[]).unshift({操作:"分配草稿 · "+plan.reference,填写人:user.name,填写时间:today});
 }
 return {compute,split,apply,cents};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=waterfall;
