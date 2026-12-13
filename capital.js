"use strict";
const capitalBook=(()=>{
 const node=typeof module!=="undefined"&&module.exports;
 const cash=()=>node?require("./cash-audit.js"):cashAudit;
 const core=()=>node?require("./intake-core.js"):intakeCore;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const date=d=>typeof d==="string"&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const validText=(s,k)=>{check(typeof s==="string"&&s.trim()&&s.length<=500,"请核对"+k);return s.trim()};
 const value=v=>cash().cents(v);
 const money=n=>cash().format(n).replaceAll(",","");
 const amount=v=>{const n=value(v);check(n>0n&&n<1000000000000000000000n,"金额须大于零，单位万元，最多六位小数");return n};
 const funds=d=>[...d.自管基金,...d.参股基金];
 const projects=d=>d.直投项目管理||[];
 const lpKey="认缴/实缴信息",paid="实缴金额（万元）",commit="认缴金额（万元）",stake="权益比例（%）",cost="累计已投金额（万元）",returned="累计已退出金额（万元）";
 const stage=(d,p,s,when,by,reason)=>{
  if(p.项目状态===s)return;
  const history=((d.settings.projectTimeline??={})[p.id]??=[]);
  history.push({from:p.项目状态,stage:s,date:when,by,reason,capital:true});
  p.项目状态=s;
 };
 const active=(n,t)=>n.生效日期&&n.生效日期<=t&&(!n.失效日期||n.失效日期>t);
 const holdings=(d,project,t)=>funds(d).flatMap(f=>(d.notes[f.id]?.已投项目信息||[]).filter(n=>n.关联档案===project&&active(n,t)).map(n=>({f,n})));
 const disposals=(d,project)=>funds(d).flatMap(f=>(d.notes[f.id]?.退出应收||[]).filter(r=>!project||r.project===project).map(r=>({r,f})));
 const plans=(d,project,fund)=>(d.settings.allocations||[]).filter(x=>(!project||x.project===project)&&(!fund||x.fund===fund));
 const ready=(f,t)=>!!f&&!!f.基金状态&&date(f.成立时间)&&f.成立时间<=t&&!["募集期","清算期","已清算","已退出","已注销"].includes(f.基金状态);
 const closings=(d,plan)=>(d.settings.closings||[]).filter(x=>x.fund===plan.fund&&x.project===plan.project&&!x.void&&x.status==="已确权");
 function lp(n,r){
  const rows=(n[lpKey]||[]).filter(p=>p.投资人名称===r.投资人名称&&(!r.投资人编号||r.投资人编号===p.id));
  return rows.length===1?rows[0]:null;
 }
 function confirm(d,b,user,today,id){
  const {section,owner}=b,exiting=section==="退出应收",f=funds(d).find(x=>x.id===owner),n=d.notes[owner];
  check(["管理员","财务"].includes(user.role),"请由财务人员登记回单");
  check(f&&(exiting||section==="缴款通知"),"无效的收款事项");
  const row=n?.[section]?.find(x=>x.id===b.entry);
  check(row&&row.状态==="审批通过","该事项须先通过审批");
  const jobs=(d.notes.daily||[]).filter(j=>j.objectId===(exiting?row.project:owner)&&j.sub===(exiting?"退出决策":section)&&j.entryId===(exiting?row.decision:row.id));
  check(user.local||(!jobs.some(j=>j.person===user.name)&&row.author!==user.name),"经办人与财务确认人须为不同成员");
  const reference=validText(b.reference,"银行回单编号"),receipts=d.settings.receipts??=[];
  check(reference.length<=100&&!receipts.some(x=>x.reference?.trim()===reference),"回单编号重复或过长");
  check(date(b.date)&&b.date<=today&&(!exiting||b.date>=row.effective),"请核对到账日期，不得晚于今天或早于退出生效日");
  const order=cash().balance(d,owner,section,row);
  check(order.valid&&order.remaining>0n,"单据已结清或账款异常，请核对");
  const part=amount(b.amount??money(order.remaining));
  check(part<=order.remaining,"本次到账超出待收余额");
  const rec={id,owner,section,entry:row.id,date:b.date,amount:money(part),direction:"收款",reference,actor:user.name,at:new Date().toISOString(),split:true};
  const flow={id,receiptId:id,类型:"收款",发生时间:b.date,"发生金额（万元）":rec.amount,业务类型:exiting?"项目回款":section,往来单位:row.投资人名称||row.出资主体,备注:"回单 "+reference};
  if(exiting){
   const edge=n.已投项目信息.find(x=>x.id===row.edge&&x.关联档案===row.project);
   check(edge&&d.notes[row.project],"退出对应的投资档案已变化");
   const prior=value(edge[returned]??0);
   check(prior!=null,"请核对已回收金额");
   edge[returned]=money(prior+part);
   flow.退出编号=row.id;
   (d.notes[row.project].项目回收款??=[]).unshift({id,receiptId:id,时间:b.date,回收款类型:row.method,"金额(万元)":rec.amount,状态:"审批通过",业务类型:"项目回款",往来单位:flow.往来单位,退出编号:row.id,出资基金:owner,备注:reference,填写人:user.name,填写时间:today});
  }else{
   const holder=lp(n,row);
   if(holder){
    const old=value(holder[paid]??0),base=f.基金实缴规模==null?n[lpKey].reduce((s,x)=>s+(value(x[paid])??0n),0n):value(f.基金实缴规模);
    const legacy=holder[commit]==null&&b.amount==null&&part===order.total;
    check(old!==null&&base!==null&&(legacy||old+part<=amount(holder[commit])),"请核对实缴金额，累计实缴不得超过认缴");
    check(!value(f.基金认缴规模)||base+part<=value(f.基金认缴规模),"累计实缴超过基金认缴规模");
    holder[paid]=money(old+part);
    f.基金实缴规模=money(base+part);
    rec.lp=flow.投资人编号=holder.id;
   }else check(!row.投资人编号&&!n[lpKey]?.length&&part===order.total,"请先核对本基金唯一的认缴账户");
  }
  receipts.push(rec);(n.现金流??=[]).unshift(flow);
  return rec;
 }
 function estimate(n,t,after){
  const rate=v=>{const a=String(v).split(".");check(/^\d{1,3}(\.\d{1,10})?$/.test(String(v))&&+v<=100,"请填写 0 至 100 的持股比例");return BigInt(a[0]+(a[1]||"").padEnd(10,"0"))};
  const before=core().equityAt(n,t),old=rate(before),next=rate(after);
  check(old>next,"退出后持股须低于当前持股，全部退出填 0");
  const book=amount(core().costAt(n,t)),released=(book*(old-next)+old/2n)/old;
  check(released>0n&&(!next||book>released),"本次结转或余量不足一分，请核对");
  return {before:String(before),after:String(after),book:money(book),released:money(released),left:money(book-released)};
 }
 function apply(d,b,user,today,id){
  if(b.action==="capReceipt")return confirm(d,b,user,today,id);
  check(["管理员","经办人"].includes(user.role),"无投资登记权限");
  const p=projects(d).find(x=>x.id===b.project),f=funds(d).find(x=>x.id===b.fund);
  check(p&&f,"请核对投资项目及基金");
  check(!["已终止","全部退出"].includes(p.项目状态),"项目已退出或已终止");
  const n=d.notes[f.id]??={},target=d.notes[p.id]??={},basis=validText(b.basis,"登记依据"),author=user.name;
  const log=label=>(n.变更记录??=[]).unshift({操作:label+" · "+p.项目名称+" · "+basis,填写人:author,填写时间:today});
  if(b.action==="capPlan"){
   const order=target.项目决策?.find(x=>x.id===b.decision&&x.状态==="审批通过");
   check(order,"请选择已获批准的项目决策");
   check(!plans(d,p.id,f.id).length&&!holdings(d,p.id,today).some(x=>x.f===f),"已有拟投或实投关系");
   const limit=amount(b.amount),others=plans(d,p.id).reduce((s,x)=>s+amount(x.amount),0n);
   check(limit+others<=amount(p.拟投资金额),"合计拟投超过项目拟投资金额");
   (d.settings.allocations??=[]).push({id,project:p.id,fund:f.id,decision:order.id,amount:money(limit),basis,author,date:today});
   log("拟投登记");return;
  }
  if(b.action==="capBind"){
   const plan=plans(d,p.id,f.id).find(x=>x.id===b.plan);
   check(plan&&!plan.edge&&ready(f,today),"基金尚未成立、仍在募集或该计划已转实投");
   const rows=closings(d,plan);
   check(rows.length&&!holdings(d,p.id,today).some(x=>x.f===f),"须有已确权交割且无重复持仓");
   const paid=rows.reduce((s,r)=>s+amount(r.amount),0n);
   check(paid<=amount(plan.amount),"已确权金额超过拟投额度");
   const start=rows.map(r=>r.date).sort()[0];
   check(start>=f.成立时间&&start>=plan.date&&start<=today,"交割时间早于基金成立、拟投登记或晚于今天");
   check(/^\d{1,3}(\.\d{1,10})?$/.test(String(b.rate))&&+b.rate>0&&+b.rate<=100,"请填写有效持股比例");
   check(!(n.已投项目信息||[]).some(e=>e.关联档案===p.id&&(!e.失效日期||e.失效日期>start)),"同一期间已有该项目持仓");
   const sum=value(f.已投资金额??0);check(sum!=null,"基金已投资金额无效");
   f.已投资金额=money(sum+paid);
   (n.已投项目信息??=[]).push({id,关联档案:p.id,项目名称:p.项目名称,项目状态:"项目出资",生效日期:start,首次出资日期:start,[stake]:String(b.rate),[cost]:money(paid),[returned]:0,拟投编号:plan.id});
   Object.assign(plan,{edge:id,actual:money(paid),closingIds:rows.map(r=>r.id),by:author,converted:today,confirmation:basis});
   f.已投项目数=new Set(n.已投项目信息.map(x=>x.关联档案||x.项目名称)).size;
   if(!["项目出资","部分退出"].includes(p.项目状态))stage(d,p,"项目出资",start,author,basis);
   log("拟投转实投");return;
  }
  check(b.action==="capExit","无效资金动作");
  const decision=target.退出决策?.find(x=>x.id===b.decision&&x.状态==="审批通过");
  check(decision&&!disposals(d,p.id).some(x=>x.r.decision===b.decision),"请选择未执行的已批准退出决策");
  const expected=amount(decision["退出金额（万元）"]);
  check(date(b.date)&&b.date<=today&&date(b.due)&&b.due>=b.date&&(!date(decision.填写时间)||b.date>=decision.填写时间),"请核对决策、生效及应收日期");
  check(["股权转让","协议回购","上市减持","清算退出"].includes(b.method),"请选择退出方式");
  const edge=holdings(d,p.id,today).find(x=>x.f===f&&x.n.id===b.edge)?.n;
  check(edge&&!edge.失效日期&&b.date>(edge.权益变更?.at(-1)?.date||edge.生效日期),"请核对当前持仓，退出生效日须晚于上次权益变更");
  const detail=estimate(edge,b.date,b.after),party=validText(b.party,"付款方");
  check(String(b.prior)===detail.before,"持股已变化，请刷新");
  if(+detail.after){
   const change=core().changeEquity(edge,{type:"部分转让",date:b.date,basis,after:b.after},author,today);
   change.released=detail.released;change.exit=id;
  }else edge.失效日期=b.date;
  edge.项目状态=+detail.after?"部分退出":"全部退出";
  const status=holdings(d,p.id,today).length?"部分退出":"全部退出";
  stage(d,p,status,b.date,author,basis);
  (n.退出应收??=[]).push({id,project:p.id,edge:edge.id,decision:decision.id,title:decision.事项名称,method:b.method,effective:b.date,到期日:b.due,出资主体:party,"应收金额（万元）":money(expected),状态:"审批通过",author,date:today,basis,...detail});
  log("退出生效");
 }
 return {lp,plans,ready,closings,disposals,holdings,estimate,apply,confirm,money};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=capitalBook;
