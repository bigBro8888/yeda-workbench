"use strict";
// Shared by the browser and the team workspace. Only verified cash is spendable.
const liquidation=(()=>{
 const audit=()=>typeof module!=="undefined"&&module.exports?require("./cash-audit.js"):cashAudit;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const text=(x,label)=>{check(typeof x==="string"&&x.trim()&&x.length<=300,"请填写"+label+"（最多 300 字）");return x.trim()};
 const dated=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const fen=x=>audit().cents(x);
 const value=n=>n==null?null:audit().format(n).replaceAll(",","").replace("−","-");
 const amount=x=>{const n=fen(x);check(n!=null,"金额须为非负数，单位万元，最多六位小数");return value(n)};
 const fund=(d,f)=>[...d.自管基金,...d.参股基金].find(x=>x.id===f);
 const books=(d,f)=>(d.settings.liquidations||[]).filter(x=>x.fund===f);
 const cases=(d,f)=>books(d,f).filter(x=>x.kind!=="清算报告");
 const reports=(d,f)=>books(d,f).filter(x=>x.kind==="清算报告");
 const legal=x=>["诉讼","仲裁"].includes(x.kind);
 const linked=(d,f,id)=>books(d,f).some(x=>x.file===id||x.history.some(e=>e.file===id||e.flow===id));
 const balance=(d,f,today)=>{
  const n=d.notes[f]||{},a=audit(),ledger=a.reconcile(d,f),issues=[],open=[],assets=[],lines=[];
  let income=0n,paid=0n,unreliable=false;
  for(const x of ledger.rows){
   const currency=x.r.资金类型;
   const reasons=[...x.issues];
   if(x.date>today)reasons.push("发生日晚于核对日");
   if(currency&&/美元|欧元|外币|港币|日元|USD|EUR|HKD|JPY/i.test(currency))reasons.push("需折算人民币");
   if(reasons.length){unreliable=true;issues.push((x.receipt?.reference||x.r.往来单位||"流水")+" · "+reasons.join("、"))}
   else if(x.inbound)income+=x.value;else paid+=x.value;
   lines.push({key:x.token,date:x.date||"",id:x.r.id||"",type:x.r.业务类型||"其他",party:x.r.往来单位||"",direction:x.r.类型||"",amount:value(x.value),ref:x.receipt?.reference||x.r.备注||"",reason:reasons.join("、"),status:x.status});
  }
  const buckets={退出应收:0n,基金管理费:0n,基金分配:0n,注资缴款:0n,缴款通知:0n};
  const details=[];
  for(const section of Object.keys(buckets)){
   const seen=new Set();
   for(const row of n[section]||[]){
    if(["已撤销","已作废","已取消"].includes(row.状态))continue;
    const b=a.balance(d,f,section,row),approved=row.状态==="审批通过";
    const name=row.title||row.单号||row.事项名称||row.投资人名称||row.出资主体||section;
    const valid=b.valid&&row.id&&!seen.has(row.id)&&b.receipts.every(r=>r.date<=today&&ledger.rows.some(x=>x.receipt===r&&!x.issues.length));
    if(!valid){issues.push(name+" · 请核对金额、单号和核销凭证");unreliable=true}
    seen.add(row.id);
    const item={section,id:row.id,name,date:row.到期日||row.缴款截止日期||row.缴付期间||row.基金分配日期||row.申请日期||"",status:row.状态||"待核对",party:row.投资人名称||row.投资人||row.出资主体||row.基金管理人||"",total:value(b.total),paid:value(b.paid),remaining:valid?value(b.remaining):null,approved,project:row.project||"",refs:b.receipts.map(x=>x.reference)};
    details.push(item);
    if(valid&&approved)buckets[section]+=b.remaining;
    if(!valid||!approved||b.remaining!==0n)open.push(item);
   }
  }
  const disputes=[],supplements=cases(d,f);
  for(const c of supplements){
   if(legal(c)){if(c.status!=="已办结")disputes.push(c);continue}
   const payments=c.history.filter(e=>e.flow);
   let remaining=fen(c.amount);
   for(const e of payments){
    const line=lines.find(l=>l.id===e.flow);
    if(!line||line.amount!==e.amount||line.reason||line.direction!==(c.kind==="其他费用"?"付款":"收款")){
     issues.push(c.ref+" · 结算流水已变化");unreliable=true;
    }else remaining-=fen(e.amount);
   }
   if(remaining<0n){issues.push(c.ref+" · 结算超额");unreliable=true}
   const section=c.kind==="其他费用"?"基金管理费":"退出应收";
   buckets[section]+=remaining;
   const item={section,id:c.id,name:c.title,party:c.party,date:c.due,total:c.amount,paid:value(fen(c.amount)-remaining),remaining:value(remaining),status:c.status,approved:true,supplement:true,refs:payments.map(x=>x.flow)};
   details.push(item);
   if(c.status!=="已办结"||remaining)open.push(item);
  }
  for(const section of ["已投项目信息","已投子基金信息"])for(const r of n[section]||[]){
   if(dated(r.失效日期)&&r.失效日期<=today&&dated(r.生效日期)&&r.生效日期<r.失效日期)continue;
   assets.push({section,id:r.id||"",name:r.项目名称||r.基金名称||"未命名投资",start:r.生效日期||"待补",end:r.失效日期||"在持",target:r.关联档案||""});
  }
  const warnings=[...(n.风险信息||[]),...(n.重大风险事项||[])].filter(x=>/诉讼|仲裁|涉诉/.test([x.风险类型,x.风险内容].join(""))&&!["已办结","已销号","已结案"].includes(x.状态));
  for(const r of warnings)if(!supplements.some(x=>legal(x)&&x.risk===r.id&&r.id))issues.push("待登记法律风险 · "+r.风险内容);
  if((d.settings.lpTransfers||[]).some(x=>x.fund===f&&x.status==="待复核"))issues.push("存在待复核份额转让");
  const net=income-paid,remaining=net-buckets.基金管理费-buckets.基金分配-buckets.注资缴款;
  const entry=fund(d,f);
  if(!lines.length)issues.push("未见现金流水，请先核对账户历史");
  if(entry?.基金状态==="募集期"&&!entry.成立时间)issues.push("基金尚未成立，请核对基金档案");
  if((d.settings.allocations||[]).some(x=>x.fund===f&&!x.edge))issues.push("尚有拟投关系未转入实投，请核对资金安排");
  const ready=!open.length&&!assets.length&&!disputes.length&&!issues.length&&net===0n;
  const totals={income:value(income),paid:value(paid),cash:unreliable?null:value(net),available:unreliable?null:value(remaining),...Object.fromEntries(Object.entries(buckets).map(([k,v])=>[k,value(v)]))};
  return {totals,open,assets,disputes,issues,details,lines,cases:structuredClone(supplements),ready};
 };
 function allowed(d,b,u,today,id){
  const f=fund(d,b.fund),author=u.name,writer=["管理员","经办人","财务"].includes(u.role);
  check(f&&f.id,"请选择有效的基金");
  const n=d.notes[f.id]??={},all=d.settings.liquidations??=[];
  const doc=()=>{
   const file=n.文档资料?.find(x=>x.id===b.file);
   check(file?.文件名称&&file.id,"请选择本基金档案中的依据文件");
   return {file:file.id,fileName:file.文件名称,...(b.proofDigest?{proofDigest:b.proofDigest}:{})};
  };
  const log=label=>(n.变更记录??=[]).unshift({操作:label,填写人:author,填写时间:today});
  const review=b.action==="liqReview";
  check(review?["审批人","管理员"].includes(u.role):writer,"当前角色无权执行清算操作");
  const base={id,author,fund:f.id,created:today,history:[]};
  if(b.action==="liqOpen"){
   const kind=b.kind,ref=text(b.ref,"事项编号");
   check(["其他应收","其他费用","诉讼","仲裁"].includes(kind),"请核对事项类型");
   check(!cases(d,f.id).some(x=>x.ref===ref),"事项编号重复");
   check(dated(b.due),"请填写跟进期限");
   const v=amount(b.amount);
   check(legal(b)||fen(v)>0n,"应收、费用金额须大于零");
   const risk=b.risk||"";
   if(risk)check(legal(b)&&[...(n.风险信息||[]),...(n.重大风险事项||[])].some(r=>r.id===risk)&&!cases(d,f.id).some(x=>x.risk===risk),"请核对法律风险来源");
   all.unshift({...base,kind,ref,risk,amount:v,title:text(b.title,"事项名称"),party:text(b.party,"对方主体"),owner:text(b.owner,"责任人"),basis:text(b.basis,"登记依据"),due:b.due,status:"跟进中",...doc()});
   return log("清算登记 · "+ref);
  }
  if(b.action==="liqReport"){
   check(f.基金状态==="清算期","请先将基金转入清算期");
   check(!reports(d,f.id).some(r=>r.status==="待复核"),"已有报告待复核");
   const snapshot=balance(d,f.id,today);
   check(snapshot.ready,"尚有未结事项、在持资产、核对异常或现金余额");
   check(b.attested===true&&amount(b.cash)===snapshot.totals.cash,"请核实银行余额并确认法律及资产清查结果");
   all.unshift({...base,kind:"清算报告",status:"待复核",basis:text(b.basis,"清算依据"),title:f.基金名称,cash:amount(b.cash),attested:true,snapshot,...doc()});
   return log("清算报告 · 提交复核");
  }
  const item=books(d,f.id).find(x=>x.id===b.id);
  check(item,"未找到本基金清算事项");
  const report=item.kind==="清算报告",event={date:today,actor:author,note:text(b.note,"处理说明")};
  if(review){
   const applicant=item.history.at(-1)?.actor||item.author;
   check(item.status==="待复核"&&(u.local||author!==applicant),"请由另一位审批人复核待处理事项");
   if(u.local)event.actor="演示复核人";
   if(b.reject===true)item.status=report?"已退回":"跟进中";
   else{
    if(report){
     const now=balance(d,f.id,today);
     check(f.基金状态==="清算期"&&item.title===f.基金名称&&now.ready&&JSON.stringify(item.snapshot)===JSON.stringify(now),"清算底稿已变化，请退回重提");
     f.基金状态="已清算";f.清算日期=today;
    }
    item.status="已办结";
   }
   event.type=b.reject===true?"退回":"复核通过";
  }else{
   check(!report&&item.status==="跟进中","该事项当前不可变更");
   if(b.action==="liqPay"){
    check(!legal(item),"法律事项请提交办结依据");
    const row=balance(d,f.id,today).lines.filter(x=>x.id===b.flow);
    const x=row[0];
    check(row.length===1&&x.id&&!x.reason&&x.direction===(item.kind==="其他费用"?"付款":"收款")&&x.type==="其他"&&x.party===item.party&&!linked(d,f.id,x.id),"请核对本基金同一对方、同方向且未占用的其他流水");
    const pending=fen(item.amount)-item.history.reduce((s,e)=>s+(e.flow?fen(e.amount):0n),0n);
    check(fen(x.amount)<=pending,"流水超过待结余额");
    Object.assign(event,{type:"关联流水",flow:x.id,amount:x.amount});
   }else if(b.action==="liqClose"){
    check(legal(item)||fen(item.amount)===item.history.reduce((s,e)=>s+(e.flow?fen(e.amount):0n),0n),"请先逐笔核对全部收付款");
    Object.assign(event,{type:"申请办结",...doc()});item.status="待复核";
   }else{
    check(b.action==="liqFollow"&&dated(b.due),"请核对跟进期限");
    Object.assign(event,{type:"跟进",prior:item.due,due:b.due});item.due=b.due;
   }
  }
  item.history.push(event);log("清算 · "+(item.ref||"清算报告")+" · "+event.type);
 }
 return {balance,books,cases,reports,linked,legal,apply:allowed};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=liquidation;
