"use strict";
const positionReview=(()=>{
 const K=intakeCore;
 const value=v=>v==null?"—":esc(String(v).replace(/(\.\d*?)0+$/,"$1").replace(/\.$/,""));
 const prior=(t,v)=>v.positionCheck?v.positionCheck.base:K.positionBase(db,t);
 function movements(delta){
  if(!delta.rows.length)return "";
  const rows=delta.rows.map(({a,b,label,delta:amount,byName})=>[
   esc((b||a).name)+(a&&b&&a.name!==b.name?"<small>原名 "+esc(a.name)+"</small>":"")+"<small>"+esc(byName?"仅按名称比对，请核实":(b||a).code)+"</small>",
   esc(label),value(a?.cost),value(b?.cost),value(amount),value(a?.share),value(b?.share)
  ]);
  return table(["直投企业","变动","上季已投","本季已投","已投变化","上季权益 %","本季权益 %"],rows);
 }
 function summary(delta,base,period){
  const heading='<div class="pr-state"><strong>'+esc(delta.state)+'</strong><span>'+esc(period)+' · 金额单位为万元</span></div>';
  const breakdown=base?'<div class="pr-balance">'+[["上季已投",delta.opening],["新增持仓",delta.entered],["在持调整",delta.adjusted],["移出持仓",delta.left],["本季已投",delta.closing]].map(([k,x])=>'<div>'+k+'<b>'+value(x)+'</b></div>').join("")+'</div>'+
   '<p>对照 '+esc(base.period)+' 已入账持仓，共 '+delta.changes+' 家发生变化。移出金额按上期累计已投列示，不代表本季收回现金。</p>':
   '<p>缺少上季可比的已审核持仓，仅列本期已投 '+value(delta.closing)+' 万元。未把本期持仓全部当成新增。</p>';
  return '<div class="pr-check">'+heading+breakdown+movements(delta)+'</div>';
 }
 function option(t){
  if(t.exchange||t.kind!=="子基金"||!db.自管基金.some(f=>f.id===t.target))return "";
  try{
   const {rows,base,delta}=K.positionAudit(db,t,day());
   const last=t.submissions?.at(-1)?.positionCheck;
   return '<details class="pr-option" open><summary>季末直投持仓 · '+rows.length+' 家</summary>'+
    summary(delta,base,t.period)+
    '<p>根据已登记的投资关系、出资与权益变动计算。请先在基金档案修正差异，再提交本期确认。</p>'+
    '<label><input id="in-positions" type="checkbox" data-state="'+esc(delta.state)+'"> 确认'+esc(delta.state)+'并附送本期持仓</label>'+
    '<p>未勾选将按未披露处理。审核后仅获授权的机构可读取本期明细。</p>'+
    '<label>持仓核对说明（内部）<textarea id="in-position-note" maxlength="500" placeholder="填写变动依据或需要复核的事项">'+esc(last?.reason||"")+'</textarea></label></details>';
  }catch(e){return '<p>未附季末持仓 · '+esc(e.message)+'</p>'}
 }
 function version(t,v){
  if(t.kind!=="子基金")return "";
  if(!Array.isArray(v.positions))return '<p>本版未披露季末直投持仓。</p>';
  const base=prior(t,v),delta=K.deltaPositions(base?.rows,v.positions);
  return summary(delta,base,t.period)+(v.positionCheck?.reason?'<p>持仓核对说明 · '+esc(v.positionCheck.reason)+'</p>':"")+
   (v.positionReview?'<p>复核意见 · '+esc(v.positionReview)+'</p>':"");
 }
 function reviewNote(t){
  if(t.kind!=="子基金")return "";
  const v=t.submissions?.at(-1);
  let alert="";
  if(v?.positionCheck&&!t.exchange){
   try{
    const current=K.positionAudit(db,t,day());
    if(JSON.stringify(current.rows)!==JSON.stringify(v.positions)||JSON.stringify(current.base)!==JSON.stringify(v.positionCheck.base))
     alert="确认后数据发生变化，请退回重新确认。";
   }catch(e){alert=e.message}
  }
  return (alert?'<p class="pr-warning">'+esc(alert)+'</p>':"")+
   '<label>母基金复核意见（内部）<textarea maxlength="500" id="pr-opinion" placeholder="核实变动、回款与持有关系，记录复核依据"></textarea></label>';
 }
 function status(x){
  const t=x.t,v=t?.submissions?.at(-1);
  if(!x.ready||!v?.approved||!Array.isArray(v.positions))return {state:!x.ready?"待核对":"未披露",count:null};
  const delta=K.deltaPositions(prior(t,v)?.rows,v.positions);
  return {state:delta.state,count:v.positions.length,changes:delta.changes,cost:delta.closing};
 }
 function cell(x){
  const info=status(x);
  if(info.count==null)return esc(info.state);
  return btn(info.state,"inbox-view",x.t.id,"link")+'<small>'+info.count+' 家'+(info.changes==null?"":" · 变动 "+info.changes+" 家")+'</small>';
 }
 function report(m){
  if(!m.funds.length)return "";
  const rows=m.funds.map(x=>{
   const v=status(x);
   return [esc(strategyMath.name(x.p)),esc(v.state),value(v.count),value(v.changes),value(v.cost)];
  });
  return '<h2>子基金直投持仓核对</h2><p>按各子基金已审核报送的直投明细列示，未披露或未完成审核的不计为零。持仓变化与上季已审核明细比较，不跨基金汇总。</p>'+
   table(["子基金","核对结果","本季企业数","变动企业数","本季累计已投"],rows);
 }
 return {option,version,reviewNote,cell,report,status};
})();
