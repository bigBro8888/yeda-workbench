"use strict";
const capitalDesk=(()=>{
 const act=(label,op,v,cls="link")=>btn(label,"cp-"+op,JSON.stringify(v),cls);
 const jump=(label,...args)=>btn(label,"cloudGo",JSON.stringify(args),"link");
 const fundLink=(f,label,s)=>jump(label,db.自管基金.includes(f)?"自管基金":"参股基金",f.id,s==="已投项目信息"?"基金投资情况":"投资人管理",s);
 const project=(id,label)=>jump(label,"直投项目管理",id,"权益管理","项目回收款","post");
 const fmt=cashAudit.format,amt=x=>fmt(cashAudit.cents(x));
 const open=(title,desc,action,body)=>panel('<div class="bar"><h3>'+title+'</h3>'+action+'</div><p class="cp-note">'+desc+'</p>'+body,"cp-book");
 const metrics=items=>'<div class="cp-totals">'+items.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join("")+'</div>';
 const totals=rows=>metrics([["应收合计","total"],["已到账","paid"],["待收","remaining"],["其中逾期","late"]].map(([key,k])=>[key,fmt(rows.reduce((s,r)=>s+(k==="late"?r.due<day()?r.remaining:0n:r[k]||0n),0n))]));
 const overdue=o=>o.remaining>0n&&o.due<day();
 const status=o=>!o.valid?"待核对":overdue(o)?'<span class="cp-late">逾期 '+fmt(o.remaining)+'</span>':!o.remaining?"已收齐":o.paid?"部分到账":"待收款";
 const available=(id)=>{const used=new Set(capitalBook.disposals(db,id).map(x=>x.r.decision));return (db.notes[id]?.退出决策||[]).filter(x=>x.状态==="审批通过"&&!used.has(x.id))};
 function exit(r){
  const holdings=capitalBook.holdings(db,r.id,day()),ms=available(r.id),exits=capitalBook.disposals(db,r.id);
  if(!holdings.length&&!exits.length)return "";
  const orders=paymentOrders().filter(o=>o.project===r.id&&o.section==="退出应收");
  const action=writable()&&holdings.length&&ms.length?act("登记退出交割","exit",[r.id],"primary"):sub==="退出决策"?project(r.id,"查看项目回收款"):jump("查看退出决策","直投项目管理",r.id,"投资退出","退出决策","post");
  const detail=exits.length?totals(orders)+table(["出资基金 / 生效日","方式与依据","持股变动","结转成本","结转后成本","到期日","应收 / 已收","状态","操作"],exits.map(({r:x,f})=>{
   const o=orders.find(o=>o.owner===f.id&&o.entry===x.id);
   return [fundLink(f,f.基金简称||f.基金名称,"已投项目信息")+"<br>"+esc(x.effective),act(x.method,"trace",[x.id]),esc(x.before+"% → "+x.after+"%"),amt(x.released),amt(x.left),esc(o.due),fmt(o.total)+" / "+fmt(o.paid),status(o),paymentActions(o)];
  })):"";
  return open("退出交割与回款","先按获批决策登记交割，按转让比例结转持仓成本。以下金额单位为万元，仅统计已登记交割的应收和回单。",action,detail+
   (holdings.length?'<div class="cp-position">'+holdings.map(({f,n})=>'<div>'+fundLink(f,f.基金简称||f.基金名称,"已投项目信息")+"　现持 "+esc(n["权益比例（%）"])+"%　剩余成本 "+amt(intakeCore.costAt(n,day()))+'</div>').join("")+'</div>':""));
 }
 function calls(f){
  const orders=paymentOrders().filter(o=>o.section==="缴款通知"&&o.owner===f.id).sort((a,b)=>Number(overdue(b))-Number(overdue(a))||Number(!a.remaining)-Number(!b.remaining));
  if(!orders.length)return "";
  return open("缴款进度","按审批通过的通知逐笔核销，未付余额随回单更新。金额单位为万元。",fundLink(f,"查看认缴账户","认缴/实缴信息"),totals(orders)+
   table(["投资人","期数","截止日期","应缴","实收","未缴","进度","操作"],orders.map(o=>{
    const row=db.notes[f.id].缴款通知.find(n=>n.id===o.entry),lp=capitalBook.lp(db.notes[f.id],row);
    return [lp?act(lp.投资人名称,"lp",[f.id,lp.id]):esc(o.counterparty),esc(row.期数),esc(o.due),fmt(o.total),fmt(o.paid),fmt(o.remaining),status(o),paymentActions(o)];
   })));
 }
 function accounts(f){
  const rows=db.notes[f.id]?.["认缴/实缴信息"]||[];
  if(!rows.length)return "";
  return open("投资人账户","每支基金分别维护认缴协议、缴款和分配。点击投资人查看对应的协议和资金记录。",'<div>'+jump("份额转让与分配",db.自管基金.includes(f)?"自管基金":"参股基金",f.id,"运营管理","基金分配")+fundLink(f,"核对缴款进度","缴款通知")+"</div>",table(["投资人","协议编号","认缴（万元）","实缴（万元）","未实缴（万元）","操作"],rows.map(n=>{
   const c=contract(f,n),limit=cashAudit.cents(n["认缴金额（万元）"]),paid=cashAudit.cents(n["实缴金额（万元）"]);
   return [act(n.投资人名称,"lp",[f.id,n.id]),esc(c?.contract||"台账登记"),fmt(limit),fmt(paid),fmt(limit!=null&&paid!=null?limit-paid:null),act("对账明细","lp",[f.id,n.id])];
  })));
 }
 const contract=(f,n)=>(db.settings.fundraising||[]).find(c=>c.fund===f.id&&c.entry===n.id&&c.stage===4);
 function detail(fid,id){
  const f=allFunds().find(x=>x.id===fid),n=db.notes[fid],row=n["认缴/实缴信息"].find(x=>x.id===id),c=contract(f,row);
  const cross=c?.investor?(db.settings.fundraising||[]).filter(x=>x.stage===4&&x.investor===c.investor&&x.fund!==fid):[];
  const flows=(n.现金流||[]).filter(x=>x.receiptId&&x.投资人编号===id&&x.往来单位===row.投资人名称&&["基金分配","缴款通知"].includes(x.业务类型));
  modal(row.投资人名称+" · "+(f.基金简称||f.基金名称),'<div class="cp-lp">'+metrics([["认缴（万元）",amt(row["认缴金额（万元）"])],["实缴（万元）",amt(row["实缴金额（万元）"])],["收付记录",flows.length+" 笔"]])+
   (c?'<h3>本基金协议</h3>'+table(["类型","协议编号","生效日","认缴金额"],fundraising.versions(c).map(x=>[esc(x.kind),esc(x.contract),esc(x.effective),amt(x.after)])):"")+
   '<h3>已核销明细 · 万元</h3>'+table(["日期","业务","金额","回单编号"],flows.map(x=>[esc(x.发生时间),esc(x.业务类型),amt(x["发生金额（万元）"]),esc(db.settings.receipts?.find(r=>r.owner===fid&&r.id===x.receiptId)?.reference||x.备注||"待核对")]))+
   (cross.length?'<h3>同一投资人的其他基金</h3>'+cross.map(x=>act(allFunds().find(f=>f.id===x.fund)?.基金简称||x.contract,"lp",[x.fund,x.entry])).join(""):"")+
   '<p class="cp-note">'+(team?"外部查阅仅按管理员授予的基金、投资人账户和文件开放。":"浏览器演示仅供内部预览。对外查阅需在团队版按基金、账户和文件单独授权。")+'</p></div>');
 }
 function plans(r,byFund){
  const list=byFund?capitalBook.plans(db,null,r.id):capitalBook.plans(db,r.id);
  const approved=(db.notes[r.id]?.项目决策||[]).filter(x=>x.状态==="审批通过");
  const action=!byFund&&writable()&&approved.length?act("登记拟投基金","plan",[r.id],"primary"):"";
  if(!action&&!list.length)return "";
  return open("拟投与交割","拟投金额仅作计划。基金成立且付款完成确权后，才能转为实际持仓。金额单位为万元。",action,list.length?table([byFund?"项目":"基金","计划依据","拟投","已确权","转入持仓","状态","操作"],list.map(x=>{
   const f=allFunds().find(f=>f.id===x.fund),p=db.直投项目管理.find(p=>p.id===x.project),rows=capitalBook.closings(db,x);
   const ready=capitalBook.ready(f,day());
   return [byFund?jump(p.项目名称,"直投项目管理",p.id,"投资流程","项目决策","pre"):fundLink(f,f.基金简称||f.基金名称,"已投项目信息"),esc(x.basis),amt(x.amount),fmt(rows.reduce((s,r)=>s+cashAudit.cents(r.amount),0n)),amt(x.actual||0),x.edge?"已转实投":!ready?"待基金成立":rows.length?"待登记持仓":"待付款确权",
    x.edge?project(p.id,"查看持仓"):!ready?jump("查看基金",db.自管基金.includes(f)?"自管基金":"参股基金",f.id):rows.length&&writable()?act("转为实投","bind",[x.id]):jump("查看交割","直投项目管理",p.id,"投资流程","项目出资","pre")];
  })):"");
 }
 const select=(name,label,items)=>'<label>'+label+'<select name="'+name+'" required>'+items.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join("")+'</select></label>';
 const field=(name,label,type="text",extra="")=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" '+extra+'></label>';
 const basis=()=>'<label>登记依据<textarea required maxlength="500" name="basis"></textarea></label>';
 function editExit(id){
  const rows=capitalBook.holdings(db,id,day()),ms=available(id);
  modal("登记退出交割",'<div class="dd-fields">'+select("decision","已批准决策及应收金额",ms.map(x=>[x.id,x.事项名称+" · "+amt(x["退出金额（万元）"])+" 万元"]))+
   select("edge","持仓",rows.map(({f,n})=>[JSON.stringify([f.id,n.id]),(f.基金简称||f.基金名称)+" · "+n["权益比例（%）"]+"%"]))+select("method","退出方式",["股权转让","协议回购","上市减持","清算退出"].map(x=>[x,x]))+
   field("party","付款方")+field("date","交割生效日","date",'max="'+day()+'"')+field("due","回款截止日","date")+field("after","退出后持股比例（%，全部退出填 0）","number",'min="0" max="100" step="any"')+
   '<p id="cp-preview" aria-live="polite"></p>'+basis()+act("确认交割","saveExit",[id],"primary")+'</div>');
  const form=$("#dialogForm");
  form.oninput=()=>{
   const n=rows.find(x=>JSON.stringify([x.f.id,x.n.id])===form.elements.edge.value).n;
   try{
    const x=capitalBook.estimate(n,day(),form.elements.after.value);
    $("#cp-preview").textContent="结转 "+amt(x.released)+" 万元，剩余成本 "+amt(x.left)+" 万元";
   }catch(e){$("#cp-preview").textContent=e.message}
  };
 }
 function inbox(){
  if(scopedReader())return [];
  return paymentOrders().filter(o=>o.valid&&cashAudit.split(o.section)&&overdue(o)).map(o=>{
   const f=allFunds().find(f=>f.id===o.owner);
   return [o.due,o.section==="缴款通知"?"催缴":"退出催收",esc(o.name+" · 未收 "+fmt(o.remaining)+" 万元"),o.project?project(o.project,"查看回款"):fundLink(f,"查看通知","缴款通知")];
  });
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="cp-"]');if(!el||el.disabled)return;
  const [id,key]=JSON.parse(el.dataset.v),op=el.dataset.a.slice(3);
  try{
   el.disabled=true;
   if(op==="exit")return editExit(id);
   if(op==="lp")return detail(id,key);
   if(op==="trace"){
    const {f,r}=capitalBook.disposals(db).find(x=>x.r.id===id);
    return modal("退出交割依据",'<h3>'+esc(r.title)+'</h3><p>'+esc([f.基金简称,r.method,r.author,r.effective,r.basis].join(" · "))+'</p>'+metrics([["交割前成本",amt(r.book)],["结转成本",amt(r.released)],["交割后成本",amt(r.left)]])+'<p>按转让比例结转，精确至分。付款方为 '+esc(r.出资主体)+'。</p>');
   }
   if(op==="plan"){
    const ms=db.notes[id].项目决策.filter(x=>x.状态==="审批通过");
    return modal("登记拟投基金",'<div class="dd-fields">'+select("decision","已批准项目决策",ms.map(x=>[x.id,x.事项名称||x.事项标题||x.填写时间||"项目决策"]))+
     select("fund","拟出资基金",allFunds().map(f=>[f.id,(f.基金简称||f.基金名称)+" · "+f.基金状态]))+field("amount","拟投金额（万元）","number",'step="0.000001" min="0.000001"')+basis()+act("保存计划","savePlan",[id],"primary")+'</div>');
   }
   if(op==="bind")return modal("按已确权金额转入持仓",'<div class="dd-fields">'+field("rate","确权持股比例（%）","number",'step="any" min="0.0000000001" max="100"')+basis()+act("确认转入","saveBind",[id],"primary")+'</div>');
   if(!el.form.reportValidity())return;
   const v=Object.fromEntries(new FormData(el.form));
   if(op==="saveExit"){
    const [fid,eid]=JSON.parse(v.edge),{n,f}=capitalBook.holdings(db,id,day()).find(x=>x.f.id===fid&&x.n.id===eid);v.edge=eid;
    await intakeDesk.mutation({...v,action:"capExit",project:id,fund:f.id,prior:n["权益比例（%）"]});
   }else if(op==="savePlan")await intakeDesk.mutation({...v,action:"capPlan",project:id});
   else if(op==="saveBind"){
    const x=capitalBook.plans(db).find(x=>x.id===id);
    await intakeDesk.mutation({...v,action:"capBind",project:x.project,fund:x.fund,plan:id});
   }
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 function screen(r){
  if(scopedReader())return "";
  if(proj()&&["项目回收款","退出决策"].includes(sub))return exit(r);
  if(proj()&&sub==="项目决策"||fund()&&sub==="已投项目信息")return plans(r,fund());
  if(fund()&&sub==="缴款通知")return calls(r);
  if(fund()&&sub==="认缴/实缴信息")return accounts(r);
  return "";
 }
 return {screen,inbox};
})();
