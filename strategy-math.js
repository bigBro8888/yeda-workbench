"use strict";
// Project and fund analyses never change the source ledgers.
const strategyMath=(()=>{
 const val=x=>x==null||!String(x).trim()||!Number.isFinite(+x)?null:+x;
 const sum=(list,key)=>list.reduce((a,x)=>a+x[key],0);
 const total=(list,key)=>list.length&&list.every(x=>Number.isFinite(x[key]))?sum(list,key):null;
 const label=i=>Math.floor(i/4)+"Q"+(i%4+1);
 const ended=now=>Number(now.slice(0,4))*4+Math.floor((Number(now.slice(5,7))-1)/3)-1;
 const name=f=>f.基金简称||f.企业全称||f.基金名称||f.项目名称||f.id;
 const valid=t=>/^\d{4}-\d\d-\d\d$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString().slice(0,10)===t;
 function periods(d,fs,now){
  const last=ended(now);
  const dates=fs.flatMap(f=>(d.notes[f.id]?.基金估值||[]).map(x=>quarterly.index(x.定期估值季度))).filter(i=>i!=null&&i<=last);
  return [...new Set(dates.length?dates:[last])].sort((a,b)=>b-a);
 }
 function portfolio(d,fs,q){
  const cut=fundReturns.end(q),nested=new Set(),issues=new Set(),companies=new Map();
  const rows=[...new Set(fs)].map(f=>{
   const graph=investor.trace(d,f,cut);
   for(const r of graph.rows)if(r.k==="已投子基金信息"&&r.t&&!r.warning)nested.add(r.t);
   graph.issues.forEach(x=>issues.add(x));
   const a=fundReturns.analyze(d,f,q,quarterly.index);
   const perf=(d.notes[f.id]?.基金业绩||[]).filter(x=>quarterly.index(x.基金季度)===q);
   return {f,graph,...a,moic:perf.length===1?val(perf[0].MOIC):null};
  });
  // Do not let a pre-formation proposal hide the returns of operating funds.
  const pending=rows.filter(x=>!nested.has(x.f)&&x.f.基金状态==="募集期"&&!x.f.成立时间&&val(x.f.基金实缴规模)===0&&!x.flows.length&&!x.rejected.length&&x.close==null&&!x.graph.rows.length&&!(d.notes[x.f.id]?.现金流||[]).length);
  const roots=rows.filter(x=>!nested.has(x.f)&&!pending.includes(x)),excluded=rows.filter(x=>nested.has(x.f));
  for(const {graph} of roots)for(const c of graph.companies){
   const k=investor.entityKey(c.p);
   if(!companies.has(k))companies.set(k,{p:c.p,paths:[]});
   companies.get(k).paths.push(...c.paths);
  }
  const entities=[...companies.values()].map(c=>({...c,exposure:total(c.paths,"exposure"),est:c.paths.some(x=>x.estimatedCost)}));
  const cycle=rows.some(x=>x.graph.rows.some(r=>r.warning==="循环关联"));
  if(cycle)issues.add("存在循环持有关系，已暂停汇总。请先修正来源档案。");
  const capital=cycle?null:total(roots,"capital"),paid=cycle?null:total(roots,"paid"),nav=cycle?null:total(roots,"close");
  const ok=capital>0&&paid!=null&&nav!=null&&roots.every(r=>r.tvpi!=null);
  return {rows,roots,excluded,pending,entities:cycle?[]:entities,cut,capital,paid,nav:ok?nav:null,
   irr:ok?fundReturns.xirr([...roots.flatMap(r=>r.flows.map(x=>[x.date,x.value])),[cut,nav]]):null,
   tvpi:ok?(nav+paid)/capital:null,dpi:capital>0&&paid!=null?paid/capital:null,
   delta:ok?total(roots,"delta"):null,issues:[...issues]};
 }
 function simulate(a,{date,invest,exit,premium,growth,fee}){
  if(!valid(date)||date<=a.cut||![invest,exit,premium,growth,fee].every(x=>Number.isFinite(x)&&Math.abs(x)<=1e10)||
   invest<0||exit<0||exit>100||premium< -100||growth< -100||fee<0||fee>100)throw Error("请检查测算日期、投资额和比例。退出比例与费用在 0 至 100 之间，涨跌不能低于 −100%。");
  if(!a.capital||a.tvpi==null)throw Error("请先补齐基准季度净资产和投资人流水。");
  const proceeds=a.close*exit/100*(1+premium/100)*(1-fee/100);
  const residual=(a.close*(1-exit/100)+invest)*(1+growth/100);
  const capital=a.capital+invest,paid=a.paid+proceeds;
  return {capital,paid,proceeds,residual,tvpi:(residual+paid)/capital,dpi:paid/capital,
   irr:fundReturns.xirr([...a.flows.map(x=>[x.date,x.value]),[a.cut,-invest],[date,proceeds+residual]])};
 }
 function pending(d,fs){
  const items=[],missing=[],receipts=new Set((d.settings.receipts||[]).map(r=>cashAudit.key(r.owner,r.section,r.entry)));
  for(const f of fs){
   const n=d.notes[f.id]||{};
   for(const [k,[dir,key]] of Object.entries(cashAudit.fields))for(const x of n[k]||[]){
    if(x.状态!=="审批通过")continue;
    if(cashAudit.split(k)){
     const b=cashAudit.balance(d,f.id,k,x),date=x.缴款截止日期||x.到期日;
     if(!b.valid||b.remaining&&!valid(date))missing.push({f,k,x});
     else if(b.remaining)items.push({f,k,x,date,amount:Number(b.remaining)/1e6,dir});
     continue;
    }
    if(receipts.has(cashAudit.key(f.id,k,x.id)))continue;
    const amount=val(x[key]),paid=k==="基金管理费"?val(x["实付管理费（万元）"]||0):0;
    const q=quarterly.index(x.缴付期间||"");
    const date=({"缴款通知":x.缴款截止日期,"基金分配":x.基金分配日期,"注资缴款":x.预计付款日期||x.实际付款日期,"基金管理费":q==null?"":fundReturns.end(q)})[k];
    if(amount===null||amount<=0||paid==null||paid<0||paid>amount||!valid(date)){missing.push({f,k,x});continue}
    if(amount>paid)items.push({f,k,date,amount:amount-paid,dir});
   }
  }
  return {items,missing};
 }
 const month=(today,i)=>new Date(Date.UTC(+today.slice(0,4),Number(today.slice(5,7))-1+i,1)).toISOString().slice(0,7);
 function forecast(now,items,{opening,reserve,investment,collection,delay,rate}){
  if(![opening,reserve,investment,collection,delay,rate].every(x=>Number.isFinite(x)&&x>=0&&x<=1e10)||!Number.isInteger(delay)||delay>12||rate>100)throw Error("请填写非负金额、0 至 12 的整数延迟月数和 0 至 100 的到账比例。");
  let cash=opening;
  return Array.from({length:12},(_,i)=>{
   const period=month(now,i);
   const entries=items.filter(x=>x.date.slice(0,7)===period||(!i&&x.date.slice(0,7)<period));
   const incoming=sum(entries.filter(x=>x.dir==="收款"),"amount");
   const out=sum(entries.filter(x=>x.dir==="付款"),"amount");
   const back=i>=delay?collection*rate/100:0;
   const open=cash;cash=Math.round((cash+incoming+back-out-investment)*1e6)/1e6;
   return {period,open,incoming,back,out,investment,cash,gap:Math.max(0,reserve-cash)};
  });
 }
 function quality(d,fs,ps,q){
  const rows=[],add=(type,r,msg,section="")=>rows.push({type,r,msg,section});
  const keys=new Map(),cut=fundReturns.end(q);
  for(const p of ps){
   const key=investor.entityKey(p);
   if(!key.startsWith("code:"))add("档案",p,"未登记统一社会信用代码，跨项目汇总仅能按档案识别");
   else if(keys.has(key))add("档案",p,"与 "+name(keys.get(key))+" 同码，核对是否为多次投资");
   keys.set(key,p);
   const sheets=(d.notes[p.id]?.财务情况||[]).filter(r=>r.报表类型==="季度报表"&&quarterly.index(r.年度+"年"+r.期间)===q);
   if(!sheets.length&&intakeCore.managed(d,p.项目状态)&&(!p.首次出资日期||p.首次出资日期<=cut))add("财报",p,label(q)+" 缺少季度报表","财务情况");
   if(sheets.length>1)add("财报",p,label(q)+" 存在多份季度报表","财务情况");
   for(const r of sheets){
    const missing=["本年累计营业收入","本年累计净利润","总资产","总负债"].filter(k=>val(r[k])===null);
    if(missing.length)add("财报",p,"缺少 "+missing.join("、"),"财务情况");
    if([r.总资产,r.总负债,r.所有者权益].every(x=>val(x)!=null)&&Math.abs(+r.总资产-r.总负债-r.所有者权益)>.010001)add("财报",p,"资产与负债、所有者权益不平衡","财务情况");
   }
  }
  for(const f of fs){
   if(["基金认缴规模","基金实缴规模","已投资金额"].some(k=>val(f[k])==null||+f[k]<0)||+f.基金实缴规模>+f.基金认缴规模)add("档案",f,"认缴、实缴或已投金额缺失或异常");
   for(const msg of investor.trace(d,f,cut).issues)add("穿透",f,msg);
   for(const msg of fundReturns.analyze(d,f,q,quarterly.index).issues)add("收益",f,msg);
  }
  for(const r of cashAudit.reconcile(d).rows)if(fs.includes(r.f)&&r.issues.length)add("流水",r.f,r.date+" · "+r.issues.join("、"));
  return rows;
 }
 return {val,sum,total,label,ended,name,periods,portfolio,simulate,pending,forecast,quality,valid};
})();
