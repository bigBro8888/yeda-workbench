"use strict";
const feeDesk=(()=>{
 const due="本期应付管理费（万元）",paid="实付管理费（万元）",bases=["基金实缴规模","基金认缴规模","已投资金额"];
 const money=n=>n==null||n===""||!Number.isFinite(Number(n))?"待核对":Number(n).toLocaleString("zh-CN",{maximumFractionDigits:6});
 const ref=(f,n)=>cashAudit.key(f.id,"基金管理费",n.id);
 const moduleOf=f=>db.自管基金.includes(f)?"自管基金":"参股基金";
 const periodKey=s=>quarterly.index(s);
 function calculate(f,b){
  const period=b.period,base=b.base,rate=String(b.rate),q=intakeCore.quarterNo(period);
  if(!Number.isFinite(q)||!bases.includes(base)||!f)throw Error("请选择基金、季度及计提基数");
  const principal=String(f[base]??"");
  if(!/^\d{1,12}(\.\d{1,6})?$/.test(principal)||!(+principal>0))throw Error("请先核对基金档案中的计提基数");
  if(!/^\d{1,3}(\.\d{1,6})?$/.test(rate)||+rate<=0||+rate>100)throw Error("年费率应大于 0 且不超过 100%");
  const y=Math.floor(q/4),m=(q%4)*3;
  const days=(Date.UTC(y,m+3,1)-Date.UTC(y,m,1))/86400000;
  const denom=(Date.UTC(y+1,0,1)-Date.UTC(y,0,1))/86400000;
  if(!["quarter","actual"].includes(b.method))throw Error("请选择计提方式");
  const actual=b.method==="actual",factor=actual?days:1,divisor=actual?denom:4;
  const micro=v=>BigInt(v.split(".")[0])*1000000n+BigInt((v.split(".")[1]||"").padEnd(6,"0"));
  const denominator=100000000n*BigInt(divisor);
  const cents=(micro(principal)*micro(rate)*BigInt(factor)+denominator/2n)/denominator;
  if(!cents||cents>BigInt(Number.MAX_SAFE_INTEGER))throw Error("请核对金额范围");
  return {period,base,principal,rate,method:b.method,factor,divisor,amount:cashAudit.format(cents).replaceAll(",","")};
 }
 const formula=a=>esc(a.base)+" "+money(a.principal)+" × "+esc(a.rate)+"% × "+a.factor+" / "+a.divisor+" = <b>"+money(a.amount)+" 万元</b>";
 const orders=f=>db.notes[f.id]?.基金管理费||[];
 const duplicate=(f,a)=>orders(f).some(n=>periodKey(n.缴付期间)===periodKey(a.period)||String(n.缴付期间).replace(/\s/g,"")===a.period.slice(0,4)+"年全年");
 function start(f){
  const fs=f?[f]:allFunds(),q=day().slice(0,4)+"Q"+Math.ceil(+day().slice(5,7)/3);
  modal("管理费计提",'<div class="fields" id="fee-fields"><label>基金<select name="fund">'+fs.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.基金简称||x.基金名称)+'</option>').join("")+'</select></label><label>缴付期间<select name="period">'+Array.from({length:14},(_,i)=>intakeCore.quarterCode(intakeCore.quarterNo(q)+2-i)).map(t=>'<option '+(t===q?"selected":"")+'>'+t+'</option>').join("")+'</select></label><label>计提基数<select name="base">'+bases.map(b=>'<option>'+b+'</option>').join("")+'</select></label><label>年费率（%）<input type="number" name="rate" step="any" value="'+(showingDemo?"1.2":"")+'"></label><label>计提方式<select name="method"><option value="quarter">按季均摊</option><option value="actual">实际天数 / 当年天数</option></select></label><label>合同条款或依据<input name="basis" maxlength="120" required></label></div><div class="eq-summary" id="fee-preview"></div><p>按当前档案基数计算完整季度，金额四舍五入到分。请核对合同及基数适用期间。生成后进入基金管理费草稿，不产生付款。</p>'+btn("生成计提单","fee-create","","primary")+(!team?'<details class="fee-auto"><summary>按季自动计提</summary><p>从所选缴付期间开始，按上述固定基数和费率计算。保存时及下次打开系统时，补算已结束季度。已有单据会跳过。</p><label>连续季度数<input type="number" min="1" max="20" name="count" value="4"></label> '+btn("启用季度规则","fee-schedule")+'</details>':""));
  const box=$("#fee-fields");
  box.oninput=()=>{
   const b=Object.fromEntries(new FormData(box.closest("form"))),fund=fs.find(x=>x.id===b.fund),out=$("#fee-preview");
   try{
    const a=calculate(fund,b),exists=duplicate(fund,a);
    out.innerHTML=formula(a)+(exists?"<p>本期已登记管理费，请核对原单。</p>":"");
    box.preview=exists?null:{a,fund};
   }catch(e){out.textContent=e.message;box.preview=null}
   $('#dialogForm [data-a="fee-create"]').disabled=!box.preview;
  };
  box.oninput();
 }
 function draft(f,a,basis,plan=""){
  const id=uid(),n={id,单号:"GL-"+a.period+"-"+id.slice(0,8),投资人:f.基金管理人,缴付期间:a.period,[due]:a.amount,[paid]:0,状态:"草稿",基金管理人:f.基金管理人,申请人:actor(),计提:{...a,basis,date:day(),plan}};
  ((db.notes[f.id]??={}).基金管理费??=[]).unshift(n);
  logs(f.id,"管理费计提 · "+n.单号+" · "+a.amount+" 万元");
  return n;
 }
 function accrue(today){
  const current=+today.slice(0,4)*4+Math.floor((+today.slice(5,7)-1)/3);
  let processed=0;
  for(const plan of db.settings.feePlans||[]){
   if(plan.paused||!plan.next||!Number.isFinite(intakeCore.quarterNo(plan.last)))continue;
   const f=allFunds().find(x=>x.id===plan.fund);
   if(!f?.基金管理人||f.基金管理人!==plan.manager||["已清算","已注销","已退出"].includes(f.基金状态)){
    plan.paused=true;plan.reason="档案缺失、管理人变更或基金终止，请核对";processed++;continue;
   }
   while(plan.next&&intakeCore.quarterNo(plan.next)<current&&intakeCore.quarterNo(plan.next)<=intakeCore.quarterNo(plan.last)){
    const period=plan.next,q=intakeCore.quarterNo(period);
    const a=calculate({[plan.base]:plan.principal},{...plan,period});
    const n=duplicate(f,a)?null:draft(f,a,plan.basis,plan.id);
    plan.runs.unshift({period,date:today,result:n?n.单号:"已有单据，跳过"});
    plan.next=q===intakeCore.quarterNo(plan.last)?"":intakeCore.quarterCode(q+1);
    processed++;
   }
  }
  return processed;
 }
 async function schedule(form,stopId=""){
  if(team||!writable())throw Error("此规则仅适用于浏览器本地档案");
  const old=structuredClone(db);
  try{
   const plans=db.settings.feePlans??=[];
   if(stopId){
    const p=plans.find(x=>x.id===stopId);
    if(!p||p.paused||!p.next)throw Error("该规则已结束");
    p.paused=true;p.reason="已停用";logs(p.fund,"停用季度计提 · "+p.basis);
   }else{
    const b=Object.fromEntries(new FormData(form)),f=allFunds().find(x=>x.id===b.fund),a=calculate(f,b);
    const count=Number(b.count),q=intakeCore.quarterNo(a.period);
    if(!b.basis.trim()||!f.基金管理人||!Number.isInteger(count)||count<1||count>20)throw Error("请核对合同依据、管理人和连续季度数（1 至 20）");
    const last=intakeCore.quarterCode(q+count-1);
    if(plans.some(p=>p.fund===f.id&&!p.paused&&p.next&&last>=p.next&&p.last>=a.period))throw Error("当前基金已有期间重叠的规则");
    plans.unshift({id:uid(),fund:f.id,manager:f.基金管理人,basis:b.basis.trim(),base:a.base,principal:a.principal,rate:a.rate,method:a.method,first:a.period,next:a.period,last,runs:[]});
    logs(f.id,"启用季度计提 · "+a.period+" 至 "+last+" · "+b.basis.trim());
    accrue(day());
   }
   await persist();
  }catch(e){db=old;throw e}
  render();plansView();
 }
 function plansView(){
  const rows=(db.settings.feePlans||[]).map(p=>{
   const f=allFunds().find(x=>x.id===p.fund);
   return [esc(f?.基金简称||f?.基金名称||"原基金"),esc(p.first+" 至 "+p.last),
    esc(p.base+" "+money(p.principal)+" 万元 × "+p.rate+"% · "+(p.method==="actual"?"实际天数":"均摊"))+"<br>"+esc(p.basis),
    esc(p.reason||(!p.next?"已完成":"待计提 "+p.next)),
    p.runs.length?'<details><summary>'+p.runs.length+' 季</summary>'+p.runs.map(x=>'<p>'+esc([x.period,x.date,x.result].join(" · "))+'</p>').join("")+"</details>":"尚未到期",
    p.next&&!p.paused?btn("停用","fee-stop",p.id,"link"):"—"];
  });
  modal("季度计提规则","<p>固定采用设置时确认的基数。每次打开系统补算已结束季度，跳过已有单据。停用保留历史单据，基数或费率变化时请停用后新建。</p>"+(rows.length?table(["基金","期间","计提依据","进度","执行记录","操作"],rows):"<p>尚未启用规则。在管理费计提中选择起始期间及连续季度数即可设置。</p>")+btn("管理费计提","fee-start","","primary"));
 }
 document.addEventListener("DOMContentLoaded",()=>{
  if(team||!db.settings.feePlans?.length)return;
  const old=structuredClone(db);
  try{
   if(accrue(day())){
    if(savedData!==localStorage.getItem(storage))throw Error("其他页面已修改档案，请刷新");
    localStorage.setItem(storage,JSON.stringify(db));render();notice("到期管理费已检查，请核对季度计提记录");
   }
  }catch(e){db=old;showFailure(e)}
 });
 async function create(form){
  const b=Object.fromEntries(new FormData(form)),f=allFunds().find(x=>x.id===b.fund),a=calculate(f,b);
  if(!writable()||duplicate(f,a)||JSON.stringify(a)!==JSON.stringify($("#fee-fields").preview?.a))throw Error("计提数据已变化或已登记，请重新核对");
  if(!b.basis.trim()||!f.基金管理人)throw Error("请补齐管理人和计提依据");
  const old=structuredClone(db);
  try{
    draft(f,a,b.basis.trim());
    await persist();
  }catch(e){db=team?structuredClone(team.data):old;throw e}
  $("#modal").close();navigate(moduleOf(f),f.id,"运营管理","基金管理费");render();notice("计提单已生成，请核对后提交审批");
 }
 function match(f,n,checks){
  const found=checks.filter(x=>x.f.id===f.id&&x.receipt?.section==="基金管理费"&&x.receipt.entry===n.id);
  const r=found[0];
  if(!r)return {status:n.状态==="审批通过"?(+n[paid]?"缺回单":"待付款"):n.状态||"草稿"};
  return {status:found.length===1&&!r.issues.length?"已核对":"待核对",r};
 }
 function display(f,rows){
  const checks=cashAudit.reconcile(db,f.id).rows;
  return rows.map(n=>{
   const {status,r}=match(f,n,checks);
   return status!=="已核对"?n:{...n,[paid]:r.receipt.amount,实际付款日期:r.date};
  });
 }
 function summary(rows,f){
  if(scopedReader())return "";
  const checks=cashAudit.reconcile(db).rows;
  const list=rows.map(n=>({n,...match(f||allFunds().find(x=>x.id===n.fundId),n,checks)}));
  const sums=kind=>list.filter(x=>x.status===kind).reduce((s,x)=>s+(+x.n[due]||0),0);
  return panel('<div class="bar"><h3>管理费对账</h3>'+(writable()?"<div>"+(!team?btn("季度规则","fee-plans")+" ":"")+btn("管理费计提","fee-start","","primary")+"</div>":"")+'</div><p>已审批待付　<b>'+money(sums("待付款"))+' 万元</b>　　 已核对　<b>'+money(sums("已核对"))+' 万元</b>　　 单据异常　<b>'+list.filter(x=>["缺回单","待核对"].includes(x.status)).length+' 笔</b></p><p class="eq-hint">点击单号查看计提依据、缴费通知及回单。已核对金额仅统计与审批单、现金流一致的回单。</p>');
 }
 function show(owner,id){
  const f=allFunds().find(x=>x.id===owner),n=f&&orders(f).find(x=>x.id===id);
  if(!n)throw Error("找不到原始计提单");
  const {r,status}=match(f,n,cashAudit.reconcile(db).rows),ok=n.状态==="审批通过";
  const pay=!ok?"":r?btn("收付款证明","receiptPrint",ref(f,n)):(!team||["管理员","财务"].includes(team.user.role))?btn("登记回单","receiptForm",ref(f,n)):"";
  modal("管理费单据",'<div class="printDoc fee-paper"><h3>管理费缴费通知'+(ok?"":"（草稿）")+'</h3><p>'+esc(n.单号||id)+'　'+esc(n.缴付期间)+(showingDemo?"　演示数据 · 不作付款凭证":"")+'</p><h3>'+esc(f.基金名称)+'</h3><p>基金管理人　'+esc(n.基金管理人||f.基金管理人)+'</p><p>本期应付　<b>'+money(n[due])+' 万元</b>　　'+esc(n.状态)+' · '+esc(status)+'</p>'+(n.计提?'<p>'+formula(n.计提)+'</p><p>依据　'+esc(n.计提.basis)+'　计提日期　'+esc(n.计提.date)+'</p>':'<p>依据　原业务登记金额</p>')+'<p>申请人　'+esc(n.申请人||"—")+'</p>'+(r?'<p>回单　'+esc(r.receipt.reference)+'　'+esc(r.date)+'　'+money(r.receipt.amount)+' 万元</p><p>'+esc(r.issues.join("、"))+'</p>':"")+'</div>'+btn("进入基金单据","fee-go",owner)+pay+(ok?btn("打印通知","printNow"):""));
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="fee-"]');if(!el||el.disabled)return;
  const {a,v}=el.dataset;el.disabled=true;
  try{
   if(a==="fee-start"&&writable())start(fund()?record():null);
   if(a==="fee-plans")plansView();
   if(a==="fee-schedule")await schedule(el.form);
   if(a==="fee-stop")await schedule(el.form,v);
   if(a==="fee-create")await create(el.form);
   if(a==="fee-open")show(...JSON.parse(v));
   if(a==="fee-go"){const f=allFunds().find(x=>x.id===v);$("#modal").close();navigate(moduleOf(f),v,"运营管理","基金管理费")}
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {summary,show,calculate,match,display};
})();