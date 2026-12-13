"use strict";
const equityHistory=(()=>{
 const kinds=["已投子基金信息","已投项目信息"],key="权益比例（%）";
 const name=(k,n)=>n[k===kinds[0]?"基金名称":"项目名称"];
 const mobileTable=(headings,rows)=>table(headings,rows.map(row=>row.map((cell,i)=>
  '<span class="eq-key">'+headings[i]+'</span><div class="eq-value">'+cell+'</div>')));
 const pct=v=>v==null||v===""?"待核对":esc(v)+"%";
 const label=(k,n)=>name(k,investor.resolve(db,k,n)||n);
 const what=e=>esc(e.type+(e.released?" · 结转成本 "+Number(e.released)+" 万元":"")+(e.round?" · "+e.round+" · "+Number(e.amount)+" 万元":""))+(e.currency?'<small class="eq-fx">'+esc(e.foreignAmount+" 万 "+e.currency+" × "+e.fxRate+" CNY/"+e.currency)+'</small>':"");
 const delta=e=>{
  const diff=Number(e.after)-Number(e.before);
  return '<span class="eq-delta">'+(diff>0?"+":"")+Number(diff.toFixed(10))+" 个百分点</span>";
 };
 const list=()=>kinds.flatMap(k=>(db.notes[rid]?.[k]||[]).map(n=>({k,n})));
 const find=id=>list().find(x=>JSON.stringify([x.k,x.n.id])===id);
 const cut=()=>/^\d{4}-\d\d-\d\d$/.test(detailMode)&&detailMode<=day()?detailMode:day();
 function view(){
  const date=cut(),items=list(),rows=[],history=[];
  for(const {k,n} of items){
   const active=n.生效日期&&n.生效日期<=date&&(!n.失效日期||date<n.失效日期);
   const events=n.权益变更||[],asOf=events.filter(e=>e.date<=date);
   const last=asOf.at(-1),title=label(k,n);
   const rate=active?intakeCore.equityAt(n,date):null;
   const amount=k===kinds[1]?intakeCore.costAt(n,date):n["我方实缴规模（万元）"];
   const shown=amount==null||amount===""||!Number.isFinite(+amount)?"待核对":Number(amount).toLocaleString("zh-CN",{maximumFractionDigits:6});
   const open=btn(title,"cloudGo",JSON.stringify([page,rid,group,k]),"link");
   const kind=k===kinds[0]?"子基金":"直投";
   const state=!n.生效日期?"缺生效日":date<n.生效日期?"未生效":"已结束";
   const ref=JSON.stringify([k,n.id]);
   const details=btn("查看沿革","eqReview",ref,"link");
   const action=date===day()&&writable()&&n.关联档案&&active&&+rate>0?btn("登记变更","eqChange",ref,"link"):"";
   rows.push([open,kind,active?shown:"—",pct(events[0]?.before??n[key]),active?'<b>'+pct(rate)+'</b>':state,esc(active?last?.date||n.生效日期:"—"),active?esc(last?.type||"初始登记"):state,details+action]);
   for(const e of asOf)history.push({date:e.date,cells:[esc(e.date),esc(title),what(e),pct(e.before)+" → "+pct(e.after),delta(e),esc(e.basis),esc(e.actor)]});
  }
  const tools='<div class="eq-tools"><label>持仓基准日<input id="eq-cut" aria-label="持仓基准日" type="date" max="'+day()+'" value="'+date+'"></label>'+
    btn("回到今天","eqToday")+btn("按此日穿透","cloudGo",JSON.stringify(["数据穿透",rid,"投资路径",date]),"primary")+'</div>';
  return panel('<div class="bar"><h3>持有权益</h3>'+tools+'</div><p class="eq-hint">按本基金直接持有的比例列示。变更从生效当日起计，追加投资计入已投成本，现金收付单独记账。'+(date===day()?'':'回到今天可登记变更。')+'</p>'+
   (rows.length?mobileTable(["投资标的","类型","在投成本 / 实缴（万元）","初始比例","基准日比例","生效日期","最近事项","操作"],rows):
    '<p>先登记基金的直接投资关系。</p>'+kinds.map(k=>btn(k,"cloudGo",JSON.stringify([page,rid,group,k]))).join("")),"eq-panel")+
   (history.length?panel('<div class="bar"><h3>变更明细 · '+history.length+'</h3><span>截至 '+date+'</span></div>'+
    mobileTable(["生效日期","投资标的","变更类型","权益变化","变动幅度","登记依据","经办人"],history.sort((a,b)=>b.date.localeCompare(a.date)).map(x=>x.cells)),"eq-panel"):"");
 }
 function review(id){
  const {k,n}=find(id),events=n.权益变更||[];
  const rows=events.map(e=>[esc(e.date),what(e),pct(e.before)+" → "+pct(e.after),esc(e.basis),esc(e.actor),esc(e.recorded)]);
  rows.unshift([esc(n.生效日期||"待核对"),"初始登记",pct(events[0]?.before??n[key]),"投资关系档案","—","—"]);
  modal("权益沿革",'<h3>'+esc(label(k,n))+'</h3>'+table(["生效日","事项","直接权益","依据","经办人","登记日"],rows)+
   (n.失效日期?'<p>本段持有关系于 '+esc(n.失效日期)+' 失效。</p>':""));
 }
 function edit(id){
  if(!writable())return;
  const {k,n}=find(id),last=n.权益变更?.at(-1)?.date||n.生效日期;
  formState={mode:"equity",id,prior:n[key],owner:rid};
  modal("登记权益变更",'<div class="eq-summary"><small>'+esc(record().基金简称)+'　/　'+esc(k)+'</small><h3>'+esc(label(k,n))+'</h3>当前直接权益 <b>'+pct(n[key])+'</b>　自 '+esc(last)+' 起生效</div>'+
   '<div class="fields"><label>变更类型<select name="type">'+intakeCore.changeTypes.filter(t=>k===kinds[1]||t!=="追加投资").map(t=>'<option>'+t+'</option>').join("")+'</select></label>'+
   '<label>生效日期<input name="date" required type="date" max="'+day()+'" value="'+day()+'"></label>'+
   '<label>变更后权益比例（%）<input name="after" type="number" min="0.0000000001" max="100" step="any" required></label>'+
   '<label style="display:none" hidden data-round>投资轮次<input name="round" maxlength="40" placeholder="如 B 轮"></label><label style="display:none" hidden data-round>投资币种<select name="currency" disabled>'+intakeCore.currencies.map(c=>'<option>'+c+'</option>').join("")+'</select></label><label style="display:none" hidden data-round>追加投资（原币，万）<input type="number" min="0.000001" step="0.000001" name="amount" disabled></label><label style="display:none" hidden data-round>折算汇率（人民币 / 原币）<input type="number" name="fxRate" min="0.00000001" step="0.00000001" value="1" readonly disabled></label>'+
   '<label>变更依据<input name="basis" required maxlength="200" placeholder="协议编号、变更说明或凭证号"></label></div>'+
   '<p class="eq-hint">仅登记已发生的权益变化，按日期依次追加。追加投资会增加本基金已投成本，请另行核对付款流水。完全退出请在投资关系中设置失效日期。</p><div id="eq-preview" aria-live="polite"></div><p id="eq-convert" aria-live="polite"></p>',true);
 }
 function save(v){
  const {id,owner,prior}=formState,found=find(id);
  if(!writable()||owner!==rid||!found||prior!==found.n[key])throw Error("持仓已变化，请重新打开");
  const {k,n}=found;
  if(!investor.resolve(db,k,n))throw Error("请先核对关联档案");
  if(v.type==="追加投资"&&k!==kinds[1])throw Error("仅直投项目可登记追加投资");
  const e=intakeCore.changeEquity(n,v,actor(),day());
  if(e.amount&&record().已投资金额!=null&&Number.isFinite(+record().已投资金额))record().已投资金额=Number((+record().已投资金额+Number(e.amount)).toFixed(6));
  logs(rid,label(k,n)+" · "+e.type+(e.amount?" "+e.round+" "+e.amount+" 万元":"")+" "+e.before+"% → "+e.after+"% · "+e.date);
 }
 document.addEventListener("input",e=>{
  if(formState?.mode!=="equity"||e.target.name!=="after")return;
  const after=e.target.value,before=formState.prior;
  $("#eq-preview").innerHTML=after&&e.target.validity.valid?pct(before)+" → "+pct(after)+"　"+delta({before,after}):"";
 });
 const jump=date=>navigate(page,rid,"基金投资情况","权益变更",date);
 document.addEventListener("change",e=>{
  if(formState?.mode==="equity"&&e.target.name==="type"){
   const show=e.target.value==="追加投资";
   for(const label of document.querySelectorAll("#dialogForm [data-round]")){
    label.style.display=show?"":"none";label.hidden=!show;
    label.querySelector("input,select").disabled=!show;
    label.querySelector("input,select").required=show;
   }
  }
  if(e.target.id==="eq-cut"&&e.target.reportValidity())jump(e.target.value);
 });
 document.addEventListener("input",e=>{
  if(formState?.mode!=="equity"||!e.target.form||!$("#eq-convert"))return;
  const f=e.target.form;
  if(e.target.name==="currency"){
   const yuan=e.target.value==="CNY";
   f.elements.fxRate.readOnly=yuan;f.elements.fxRate.value=yuan?"1":"";
  }
  if(f.elements.type.value!=="追加投资"){$("#eq-convert").textContent="";return}
  try{
   const v=intakeCore.convertRound({currency:f.elements.currency.value,amount:f.elements.amount.value,fxRate:f.elements.fxRate.value});
   $("#eq-convert").textContent="折合人民币 "+Number(v.amount).toLocaleString("zh-CN",{maximumFractionDigits:6})+" 万元 · 按分四舍五入"
  }catch{$("#eq-convert").textContent="请按生效日的折算依据填写原币金额及汇率"}
 });
 return {view,review,edit,save,jump};
})();
