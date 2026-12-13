"use strict";
const payoutDesk=(()=>{
 const action=(label,key,id="",cls="link")=>btn(label,"wf-"+key,id,cls);
 const fmt=v=>Number(v).toLocaleString("zh-CN",{maximumFractionDigits:6});
 const persons=()=>db.notes[rid]?.["认缴/实缴信息"]||[];
 function lot(){
  return '<div class="wf-lot"><label>投资人<select name="lp"><option value="">请选择</option>'+persons().map(x=>'<option value="'+esc(x.id)+'">'+esc(x.投资人名称)+' · 实缴 '+esc(x["实缴金额（万元）"]||"—")+'</option>').join("")+'</select></label><label>实际出资日<input name="date" type="date"></label><label>未返还本金（万元）<input name="amount" type="number" min="0" step="0.000001"></label>'+action("移除","remove")+'</div>';
 }
 const transfers=()=>waterfall.list(db,rid);
 const plans=()=>(db.settings.distributions||[]).filter(x=>x.fund===rid);
 const type=x=>x.mode==="income"?"按份收益":x.mode==="capital"?"返本与分成":"手工测算";
 const holder=x=>persons().find(z=>z.id===x)?.投资人名称||"待核对";
 let selected="",asOf="";
 const cut=()=>selected===rid&&asOf?asOf:day();
 function comparison(){
  const [b,a]=plans().filter(x=>x.mode==="income"&&!x.cancelled);
  if(!a)return "";
  const rows=new Map([...a.book.rows,...b.book.rows].map(x=>[x.lp,x.name]));
  const delta=(x,y)=>{const n=Math.round((x-y)*1e6)/1e6;return n>0?"+"+fmt(n):fmt(n)};
  const cell=(plan,id)=>plan.book.rows.find(x=>x.lp===id)||{net:0,paid:0,reserved:0};
  const value=(plan,id)=>plan.result.allocations.find(x=>x.lp===id)?.total||0;
  modal("收益分配对比",'<p class="cp-note">最近两次有效的按份收益底稿 · 金额单位为万元。分配金额随份额和可分配资金变化。</p>'+
   table(["批次","登记日","可用份额","分配总额"],[a,b].map(x=>[esc(x.reference),esc(x.cut),fmt(x.book.total),fmt(x.proceeds)]))+
   '<h3>投资人变动</h3>'+table(["持有人","新增实缴","净转入变化","返本占用变化","上次收益","本次收益","收益变化"],[...rows].map(([id,name])=>{
    const before=cell(a,id),now=cell(b,id),v=value(a,id),w=value(b,id);
    return [esc(name),...["paid","net","reserved"].map(k=>delta(now[k],before[k])),fmt(v),fmt(w),"<b>"+delta(w,v)+"</b>"];
   }))+'<p class="cp-note">本期新增生效协议 · '+(b.book.transfers.filter(t=>!a.book.transfers.includes(t)).map(esc).join("、")||"无")+'</p>');
 }
 function register(book){
  return table(["投资人","累计实缴","净转入","返本已占用","可分配份额","占比"],book.rows.map(x=>[esc(x.name),fmt(x.paid),fmt(x.net),fmt(x.reserved),"<b>"+fmt(x.amount)+"</b>",book.total?(100*x.amount/book.total).toFixed(4)+"%":"—"]));
 }
 function current(){
  try{
   const b=waterfall.ledger(db,rid,cut());
   const outstanding=transfers().filter(x=>x.status==="待复核"&&x.date<=cut()).length;
   return '<div class="cp-totals">'+[["可分配份额（万元）",fmt(b.total)],["持有人",b.rows.filter(x=>x.amount).length+" 户"],["已生效转让",b.transfers.length+" 笔"],["待复核",outstanding+" 笔"]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join("")+'</div>'+register(b)+
    (outstanding?'<p class="cp-late">有待复核转让。确认前暂按原份额列示，分配草稿需在复核后生成。</p>':"");
  }catch(err){return '<p class="cp-late">'+esc(err.message)+'</p>'}
 }
 function screen(){
  if(scopedReader())return "";
  const moves=transfers().slice().reverse(),history=plans(),write=writable();
  const controls=(history.filter(x=>x.mode==="income"&&!x.cancelled).length>1?action("对比两次分配","compare"):"")+(write?action("登记份额转让","transfer","", "plain")+action("按登记日分配","allocate","","primary"):"");
  const book=panel('<div class="bar"><h3>资本账户</h3><div class="wf-tools">'+controls+'</div></div>'+
   '<div class="wf-tools"><label>份额登记日 <input type="date" id="wf-cut" value="'+esc(cut())+'" max="'+day()+'"></label>'+action("回到今天","today")+'<span>单位 · 万元</span></div>'+
   '<div id="wf-register">'+current()+'</div><p class="cp-note">按已核销出资计算，计入当日生效的已复核转让，扣除返本方案占用。原出资人的认缴和缴款记录保持不变。</p>'+
   (moves.length?'<h3>转让记录</h3>'+table(["协议编号","生效日","转让方","受让方","份额","状态","操作"],moves.map(t=>[esc(t.reference),esc(t.date),esc(t.sender),esc(t.buyer),fmt(t.amount),esc(t.status),action(t.status==="待复核"?"复核转让":"查看依据","review",t.id)])):""),"cp-book wf-book");
  const independent=!moves.some(x=>x.status!=="已退回")&&!history.some(x=>x.mode&&!x.cancelled);
  return book+panel('<div class="bar"><h3>分配方案 · 万元</h3>'+(independent&&write?action("多笔出资测算","new"):"")+'</div><p class="cp-note">收益按可用份额分配。返本与分成按各笔原出资日计息，生成草稿时占用本金，分别提交审批并核对回单。'+(independent?"独立手工测算仅适用于没有转让的历史账户。":"")+'</p>'+
   (history.length?table(["批次","登记日","口径","可分配","管理人所得","审批通过","操作"],history.map(x=>{
    const all=(db.notes[rid]?.基金分配||[]).filter(r=>r.分配方案===x.id);
    return [esc(x.reference),esc(x.cut),type(x),fmt(x.proceeds),fmt(x.result.gp),x.cancelled?"已撤回":all.filter(r=>r.状态==="审批通过").length+" / "+all.length,action("分配底稿","view",x.id)+(x.mode&&write&&!x.cancelled&&all.length&&all.every(r=>r.状态==="草稿")?action("撤回草稿","cancel",x.id):"")];
   })):""),"cp-book");
 }
 function transferForm(){
  const opts='<option value="">请选择</option>'+persons().map(p=>'<option value="'+esc(p.id)+'">'+esc(p.投资人名称)+'</option>').join("");
  modal("登记份额转让",'<p class="cp-note">转让已实缴、未返还的份额，按先进先出承接原始出资日。双方均须为本基金账户。转让价款由双方结算，不计入基金现金流。</p><div class="in-fields">'+
   '<label>转让方<select name="from">'+opts+'</select></label><label>受让方<select name="to">'+opts+'</select></label>'+
   '<label>生效日<input name="date" type="date" max="'+day()+'" value="'+cut()+'"></label><label>转让份额（万元）<input type="number" name="amount" step="0.000001"></label>'+
   '<label>协议编号<input name="reference" maxlength="160"></label><label>转让依据<input name="basis" maxlength="160" placeholder="协议条款或决议编号"></label></div>'+action("提交复核","submit","","primary"));
 }
 function review(t){
  const pending=t.status==="待复核";
  modal("份额转让 · "+t.status,'<h3>'+esc(t.sender)+' → '+esc(t.buyer)+'</h3><p>'+esc(t.date)+' 生效 · '+fmt(t.amount)+' 万元</p><p>'+esc(t.reference)+' · '+esc(t.basis)+'</p><p class="cp-note">'+esc(t.author)+' 登记于 '+esc(t.created)+'</p>'+
   (pending?'<div class="in-fields"><label>复核意见<input name="opinion" maxlength="160"></label></div><p class="cp-note">'+(team?"须由另一位审批人、财务或管理员复核。":"演示模式模拟另一名复核人。")+'</p>'+action("退回","reject",t.id)+action("确认转让","accept",t.id,"primary"):
    '<p>'+esc(t.reviewer)+' · '+esc(t.reviewed)+' · '+esc(t.opinion)+'</p>'));
 }
 const source=b=>'<details class="wf-source"><summary>查看登记日份额与原始回单</summary>'+register(b)+'<p>生效协议 · '+(b.transfers.map(esc).join("、")||"无")+'</p>'+table(["持有人","原出资日","剩余本金","原始回单"],b.rows.flatMap(x=>x.lots.map(l=>[esc(x.name),esc(l.date),fmt(l.amount),esc(l.ref)])))+'</details>';
 function allocate(){
  modal("按登记日分配",'<div id="wf-form"><div class="in-fields"><label>分配方式<select name="mode" id="wf-mode"><option value="income">按份收益分配</option><option value="capital">返本与分成</option></select></label>'+
   '<label>份额登记日<input name="cut" type="date" max="'+day()+'" value="'+cut()+'"></label><label>批次编号<input name="reference" maxlength="100"></label><label>可分配资金（万元）<input name="proceeds" type="number" step="0.000001"></label></div>'+
   '<div id="wf-terms" hidden><p class="cp-note">本金先返还，优先收益按原出资日和实际天数 / 365 计息，再追补与分成。本次独立结算，不含跨期追补、税费或回拨。</p><div class="in-fields"><label>年化门槛（%）<input name="hurdle" type="number" step="any" value="8"></label><label>管理人分成（%）<input name="carry" type="number" step="any" value="20"></label><label>管理人收款主体<input name="gp" maxlength="100"></label><label>计息方式<select name="compound"><option>单利</option><option>复利</option></select></label><label>管理人追补<select name="catchUp"><option>无追补</option><option>全额追补</option></select></label></div></div>'+
   '<p id="wf-income" class="cp-note">按登记日可用份额比例分配纯收益，尾差按最大余数分到分，不占用本金。</p>'+action("计算分配","preview","","primary")+'</div><div id="wf-result"></div>');
 }
 function summary(b,r){
  if(b.mode==="income")return '<p>'+esc(b.cut)+' · 收益 '+fmt(b.proceeds)+' 万元 · 本金不变</p>'+table(["投资人","可用份额","分配收益"],r.allocations.map(x=>[esc(x.name),fmt(b.book.rows.find(a=>a.lp===x.lp).amount),fmt(x.total)]));
  return '<p>'+esc(b.cut)+" · "+b.hurdle+"% 年化"+(b.compound?"复利":"单利")+" · "+b.carry+"% 分成 · "+(b.catchUp?"全额追补":"不追补")+'</p>'+table(["本金返还","优先收益","管理人追补","管理人超额分成","管理人合计"],[[r.returned,r.priority,r.catchup,r.share,r.gp].map(fmt)])+table(["投资人","返还本金","优先收益","超额收益","合计"],r.allocations.map(x=>[esc(x.name),...[x.capital,x.priority,x.excess,x.total].map(fmt)]))+'<p>待返本金 '+fmt(r.principal-r.returned)+' 万元 · 未满足优先收益 '+fmt(r.preferred-r.priority)+' 万元</p>';
 }
 function form(){
  if(!persons().length)throw Error("请先维护投资人认缴和实缴信息");
  modal("分配测算 · 金额单位为万元",'<div id="wf-form"><p>适用本次独立结算的未返还出资。按实际天数 / 365 计息，先返本金、再付优先收益、再追补与分成。剩余投资人收益按本金比例分配。不含以前批次的跨期追补、税费或回拨。</p><div class="in-fields"><label>分配批次编号<input name="reference" maxlength="100"></label><label>可分配资金<input type="number" name="proceeds" step="0.000001"></label><label>分配日<input type="date" name="cut" value="'+day()+'"></label><label>年化门槛（%）<input type="number" name="hurdle" step="any"></label><label>管理人分成（%）<input type="number" name="carry" step="any"></label><label>管理人收款主体<input name="gp" maxlength="100"></label><label>计息方式<select name="compound"><option>单利</option><option>复利</option></select></label><label>管理人追补<select name="catchUp"><option>无追补</option><option>全额追补</option></select></label></div><div id="wf-lots">'+lot()+'</div>'+action("＋ 添加出资","add")+action("计算分配","preview","","primary")+'</div><div id="wf-result"></div>');
 }
 function read(form){
  const data=new FormData(form),b=Object.fromEntries(data);
  if(b.mode==="income")return {mode:b.mode,reference:b.reference,cut:b.cut,proceeds:b.proceeds,action:"distribution",fund:rid};
  for(const k of ["hurdle","carry"]){if(b[k]==="")throw Error("请填写门槛和分成比例");b[k]=Number(b[k])}
  b.lots=data.getAll("lp").map((lp,i)=>({lp,amount:data.getAll("amount")[i],date:data.getAll("date")[i]}));
  return {...b,compound:b.compound==="复利",catchUp:b.catchUp==="全额追补",fund:rid,action:"distribution"};
 }
 const clear=()=>{$("#wf-result").innerHTML=""};
 document.addEventListener("input",e=>{if(e.target.closest("#wf-form"))clear()});
 document.addEventListener("change",e=>{
  if(e.target.id==="wf-mode"){
   $("#wf-terms").hidden=e.target.value==="income";$("#wf-income").hidden=!$("#wf-terms").hidden;clear();
  }
  if(e.target.id==="wf-cut"&&e.target.value){selected=rid;asOf=e.target.value;$("#wf-register").innerHTML=current()}
 });
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="wf-"]');if(!el||el.disabled)return;
  const a=el.dataset.a.slice(3);el.disabled=true;
  try{
   if(a==="compare")return comparison();
   if(a==="today"){asOf="";$("#wf-cut").value=day();$("#wf-register").innerHTML=current();return}
   if(a==="allocate")return allocate();
   if(a==="transfer")return transferForm();
   if(a==="review")return review(transfers().find(t=>t.id===el.dataset.v));
   if(a==="submit")return await intakeDesk.mutation({...Object.fromEntries(new FormData(el.form)),action:"lpTransfer",fund:rid});
   if(["accept","reject"].includes(a))return await intakeDesk.mutation({action:"lpReview",id:el.dataset.v,fund:rid,reject:a==="reject",opinion:el.form.elements.opinion.value});
   if(a==="cancel")return modal("撤回分配草稿",'<p>撤回后保留底稿，取消未提交的收款行并释放本金。</p><div class="in-fields"><label>撤回原因<input name="reason" maxlength="160"></label></div>'+action("确认撤回","revoke",el.dataset.v,"primary"));
   if(a==="revoke")return await intakeDesk.mutation({action:"lpRevoke",fund:rid,id:el.dataset.v,reason:el.form.elements.reason.value});
   if(a==="new")return form();
   if(a==="add"){$("#wf-lots").insertAdjacentHTML("beforeend",lot());return clear()}
   if(a==="remove"){el.closest(".wf-lot").remove();return clear()}
   if(a==="view"){
    const x=db.settings.distributions.find(x=>x.id===el.dataset.v);
    if(x.book)return modal("分配底稿 · "+x.reference,(x.cancelled?"<p>已撤回 · "+esc(x.cancelled.reason)+"</p>":"")+summary(x,x.result)+source(x.book)+(x.gp?"<p>管理人收款主体 · "+esc(x.gp)+"</p>":""));
    return modal("分配底稿 · "+x.reference,summary(x,x.result)+table(["出资人","出资日","计息本金"],x.lots.map(l=>[esc(x.result.allocations.find(p=>p.lp===l.lp).name),esc(l.date),fmt(l.amount)]))+'<p>管理人收款主体 · '+esc(x.gp||"—")+'</p>');
   }
   const b=read(el.form);
   if(a==="preview"){
    clear();const {result:r,book}=waterfall.preview(db,b);
    $("#wf-result").innerHTML=summary({...b,book},r)+(book?source(book):"")+action("按收款人生成分配草稿","save","","primary");return;
   }
   if(a==="save")await intakeDesk.mutation(b);
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {screen};
})();
