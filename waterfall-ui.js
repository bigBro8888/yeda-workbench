"use strict";
const payoutDesk=(()=>{
 const action=(label,key,id="",cls="link")=>btn(label,"wf-"+key,id,cls);
 const fmt=v=>Number(v).toLocaleString("zh-CN",{maximumFractionDigits:6});
 const persons=()=>db.notes[rid]?.["认缴/实缴信息"]||[];
 function lot(){
  return '<div class="wf-lot"><label>投资人<select name="lp"><option value="">请选择</option>'+persons().map(x=>'<option value="'+esc(x.id)+'">'+esc(x.投资人名称)+' · 实缴 '+esc(x["实缴金额（万元）"]||"—")+'</option>').join("")+'</select></label><label>实际出资日<input name="date" type="date"></label><label>未返还本金（万元）<input name="amount" type="number" min="0" step="0.000001"></label>'+action("移除","remove")+'</div>';
 }
 function screen(){
  const plans=(db.settings.distributions||[]).filter(x=>x.fund===rid);
  return panel('<div class="bar"><h3>分配方案 · 万元</h3>'+action("多笔出资测算","new","","primary")+'</div><p class="muted">按各笔出资的剩余本金和实际天数测算。生成分配草稿后，各收款主体分别提交审批、核对回单。</p>'+(plans.length?table(["批次","分配日","可分配","管理人所得","审批通过","操作"],plans.map(x=>{const all=(db.notes[rid]?.基金分配||[]).filter(r=>r.分配方案===x.id);return [esc(x.reference),esc(x.cut),fmt(x.proceeds),fmt(x.result.gp),all.filter(r=>r.状态==="审批通过").length+" / "+all.length,action("分配底稿","view",x.id)]})):""));
 }
 function summary(b,r){
  return '<p>'+esc(b.cut)+" · "+b.hurdle+"% 年化"+(b.compound?"复利":"单利")+" · "+b.carry+"% 分成 · "+(b.catchUp?"全额追补":"不追补")+'</p>'+table(["本金返还","优先收益","管理人追补","管理人超额分成","管理人合计"],[[r.returned,r.priority,r.catchup,r.share,r.gp].map(fmt)])+table(["投资人","返还本金","优先收益","超额收益","合计"],r.allocations.map(x=>[esc(x.name),...[x.capital,x.priority,x.excess,x.total].map(fmt)]))+'<p>待返本金 '+fmt(r.principal-r.returned)+' 万元 · 未满足优先收益 '+fmt(r.preferred-r.priority)+' 万元</p>';
 }
 function form(){
  if(!persons().length)throw Error("请先维护投资人认缴和实缴信息");
  modal("分配测算 · 金额单位为万元",'<div id="wf-form"><p>适用本次独立结算的未返还出资。按实际天数 / 365 计息，先返本金、再付优先收益、再追补与分成。剩余投资人收益按本金比例分配。不含以前批次的跨期追补、税费或回拨。</p><div class="in-fields"><label>分配批次编号<input name="reference" maxlength="100"></label><label>可分配资金<input type="number" name="proceeds" step="0.000001"></label><label>分配日<input type="date" name="cut" value="'+day()+'"></label><label>年化门槛（%）<input type="number" name="hurdle" step="any"></label><label>管理人分成（%）<input type="number" name="carry" step="any"></label><label>管理人收款主体<input name="gp" maxlength="100"></label><label>计息方式<select name="compound"><option>单利</option><option>复利</option></select></label><label>管理人追补<select name="catchUp"><option>无追补</option><option>全额追补</option></select></label></div><div id="wf-lots">'+lot()+'</div>'+action("＋ 添加出资","add")+action("计算分配","preview","","primary")+'</div><div id="wf-result"></div>');
 }
 function read(form){
  const data=new FormData(form),b=Object.fromEntries(data);
  for(const k of ["hurdle","carry"]){if(b[k]==="")throw Error("请填写门槛和分成比例");b[k]=Number(b[k])}
  b.lots=data.getAll("lp").map((lp,i)=>({lp,amount:data.getAll("amount")[i],date:data.getAll("date")[i]}));
  return {...b,compound:b.compound==="复利",catchUp:b.catchUp==="全额追补",fund:rid,action:"distribution"};
 }
 const clear=()=>{$("#wf-result").innerHTML=""};
 document.addEventListener("input",e=>{if(e.target.closest("#wf-form"))clear()});
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="wf-"]');if(!el||el.disabled)return;
  const a=el.dataset.a.slice(3);el.disabled=true;
  try{
   if(a==="new")return form();
   if(a==="add"){$("#wf-lots").insertAdjacentHTML("beforeend",lot());return clear()}
   if(a==="remove"){el.closest(".wf-lot").remove();return clear()}
   if(a==="view"){
    const x=db.settings.distributions.find(x=>x.id===el.dataset.v);
    return modal("分配底稿 · "+x.reference,summary(x,x.result)+table(["出资人","出资日","计息本金"],x.lots.map(l=>[esc(x.result.allocations.find(p=>p.lp===l.lp).name),esc(l.date),fmt(l.amount)]))+'<p>管理人收款主体 · '+esc(x.gp||"—")+'</p>');
   }
   const b=read(el.form);
   if(a==="preview"){
    clear();const r=waterfall.compute(db.notes[rid],b);
    $("#wf-result").innerHTML=summary(b,r)+action("按收款人生成分配草稿","save","","primary");return;
   }
   if(a==="save")await intakeDesk.mutation(b);
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {screen};
})();
