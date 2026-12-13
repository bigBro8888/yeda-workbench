"use strict";
const liquidationDesk=(()=>{
 const L=liquidation;
 const calc=()=>L.balance(db,rid,day());
 const act=(t,a,v="",cls="link")=>btn(t,"lq-"+a,v,cls);
 const jump=(t,...path)=>btn(t,"cloudGo",JSON.stringify(path),"link");
 const num=t=>t==null?"待核对":(String(t).startsWith("-")?"−":"")+cashAudit.format(cashAudit.cents(String(t).replace(/^-/,"")));
 const note=t=>'<p class="cp-note">'+t+'</p>';
 const allowed=()=>writable()||team?.user.role==="财务",review=()=>!team||["管理员","审批人"].includes(team.user.role);
 const goDocs=()=>jump("前往文档资料",page,rid,"文档资料","文档资料");
 const get=id=>L.books(db,rid).find(x=>x.id===id);
 const field=(t,k,v="",type="text")=>'<label>'+t+'<input name="'+k+'" type="'+type+'" '+(type==="number"?'step="0.000001" min="0"':'maxlength="300"')+' value="'+esc(v)+'"></label>';
 const pick=(t,k,rows)=>'<label>'+t+'<select name="'+k+'">'+rows.map(([v,s])=>'<option value="'+esc(v)+'">'+esc(s)+'</option>').join("")+'</select></label>';
 const files=()=>pick("依据文件","file",[["","请选择本基金原件"],...(db.notes[rid]?.文档资料||[]).map(x=>[x.id,x.文件名称])]);
 const proof=x=>x.file?btn(x.fileName,"download",x.file,"link"):"";
 const tools=body=>'<div class="lq-actions">'+body+'</div>';
 const fields=body=>'<div class="in-fields">'+body+'</div>';
 const tabs=["待结单据","法律与其他事项","现金明细","在持资产","清算报告"];
 let selected="",tab=0,filter="";
 const pane=(m,i,fn)=>'<section class="lq-pane" data-index="'+i+'" '+(tab===i?"":"hidden")+'>'+fn(m)+'</section>';
 const due=v=>v&&/^\d{4}-\d\d-\d\d$/.test(v)&&v<day()?'<span class="cp-late">'+esc(v)+'</span>':esc(v||"—");
 const empty=s=>'<p class="lq-done">'+s+'</p>';
 function orders(m){
  const items=m.open.filter(x=>!filter||x.section===filter);
  return (filter?tools(esc(filter==="退出应收"?"应收回款":filter==="基金管理费"?"待结费用":filter)+act("查看全部待结单据","tab","0")):"")+note("列示未结清的单据和待审草稿。到账或付款后登记财务回单，余额随核销更新。")+
   (items.length?table(["类型","单据或对方","期限或期间","单据金额","已核销","待结","状态","操作"],items.map(x=>{
    const o=x.supplement?null:paymentOrders().find(y=>y.owner===rid&&y.entry===x.id&&y.section===x.section);
    return [x.supplement?esc(get(x.id).kind):x.section,act(x.name,x.supplement?"case":"order",x.supplement?x.id:JSON.stringify([x.section,x.id])),due(x.date),num(x.total),num(x.paid),'<b>'+num(x.remaining)+'</b>',esc(x.status),x.supplement?act("跟进","case",x.id):o?paymentActions(o):jump("查看业务单",page,rid,["缴款通知","注资缴款"].includes(x.section)?"投资人管理":"运营管理",x.section)];
   })):empty(filter?"本类单据已核清。":"未发现待结业务单据。"))+
   tools(jump("管理费对账",page,rid,"运营管理","基金管理费")+jump("分配方案",page,rid,"运营管理","基金分配")+jump("缴款通知",page,rid,"投资人管理","缴款通知"));
 }
 function order(key){
  const [section,id]=JSON.parse(key),x=calc().details.find(a=>a.section===section&&a.id===id);
  const row=db.notes[rid][section].find(z=>z.id===id);
  const p=x.project?jump("查看项目回收款","直投项目管理",x.project,"权益管理","项目回收款","post"):jump("打开原台账",page,rid,["缴款通知","注资缴款"].includes(section)?"投资人管理":"运营管理",section);
  modal(section+" · "+x.name,kv(row,Object.keys(row).filter(k=>!["id","project","edge","decision","分配方案","投资人编号"].includes(k)&&typeof row[k]!=="object"&&!/^[a-z]+$/i.test(k)))+
   (row.basis?note(esc(row.basis)):"")+note("已核销 "+num(x.paid)+" 万元　·　待结 "+num(x.remaining)+" 万元")+
   tools(p+(x.refs.length?btn("查看回单","receiptPrint",cashAudit.key(rid,section,id),"link"):"")));
 }
 function matters(m){
  return tools((allowed()?act("登记事项","new","","primary"):"")+goDocs())+note("登记尚未纳入业务单据的应收、费用和争议。诉讼及仲裁涉及的金额仅作风险提示。已在回款或管理费中登记的事项无需重复录入。")+
   (m.cases.length?table(["类别","编号","事项","责任人","跟进期限","涉及金额","状态","操作"],m.cases.map(x=>[x.kind,esc(x.ref),esc(x.title),esc(x.owner),x.status==="已办结"?esc(x.due):due(x.due),num(x.amount),x.status==="跟进中"&&x.due<day()?"逾期跟进":x.status,act(x.status==="待复核"?"办理复核":"查看事项","case",x.id)])):empty("尚未登记争议或补充收支，清算前仍需经办人核实。"));
 }
 function cash(m){
  const a=m.totals;
  return tools(jump("新增或核对现金流",page,rid,"运营管理","现金流"))+note("按本基金自成立以来登记的人民币流水列示。收款 "+num(a.income)+" 万元，付款 "+num(a.paid)+" 万元。存在异常时仅统计无异常记录，暂停显示现金净额。")+
   (m.lines.length?table(["日期","业务","往来单位","方向","金额","依据","核对"],m.lines.map(x=>[esc(x.date),esc(x.type),esc(x.party),esc(x.direction),num(x.amount),esc(x.ref||"—"),act(x.reason||x.status,"flow",x.key)])):empty("请核实基金账户及历史资金流水完整性。"));
 }
 function assets(m){
  return note("列示本基金尚未失效的直投和子基金持仓。部分退出仍保留在持清单。")+(m.assets.length?table(["持仓","投资类型","生效日期","失效日期","操作"],m.assets.map(x=>[esc(x.name),x.section==="已投项目信息"?"直投":"子基金",esc(x.start),esc(x.end),jump("查看投资关系",page,rid,"基金投资情况",x.section)])):empty("未发现仍有效的投资关系。"));
 }
 const blocked=m=>[m.open.length&&"待结单据 "+m.open.length+" 笔",m.assets.length&&"在持资产 "+m.assets.length+" 笔",m.disputes.length&&"法律事项 "+m.disputes.length+" 项",m.issues.length&&"异常 "+m.issues.length+" 项",m.totals.cash!=null&&m.totals.cash!=="0"&&"现金余额 "+num(m.totals.cash)+" 万元"].filter(Boolean);
 function conclusion(m){
  const f=record(),history=L.reports(db,rid);
  const closed=f.基金状态==="已清算",pending=history.find(x=>x.status==="待复核");
  return tools(act("打印核对表","print")+(allowed()&&!closed&&!pending?act("提交清算报告","report","","primary"):""))+
   note((!m.ready?"提交前请处理以下事项　"+blocked(m).join("　·　"):closed?"已登记清算日期 "+esc(f.清算日期||"待核对"):"当前台账已核平，仍需核实银行余额、争议、费用和资产处置。")+
    (!closed&&f.基金状态!=="清算期"?" 请在基金编辑中核实并转入清算期。":""))+
   (history.length?table(["提交日期","经办人","依据","状态","操作"],history.map(x=>[x.created,esc(x.author),esc(x.basis),x.status==="已办结"?"已通过":x.status,act(x.status==="待复核"?"复核报告":"归档底稿","case",x.id)])):note("报告通过独立复核后，系统登记“已清算”和清算日期。此操作不向外部机构报送。"));
 }
 function view(f){
  if(selected!==rid){tab=0;selected=rid;filter=""}
  if(["案件","报告"].includes(detailMode)&&!document.querySelector(".lq-tabs"))tab=detailMode==="报告"?4:1;
  const m=calc(),a=m.totals;
  const cards=[["未收退出及其他款",num(a.退出应收),0],["未结费用",num(a.基金管理费),0],["未决诉讼及仲裁",m.disputes.length+" 项",1],["未分配现金余额",num(a.available),2]];
  const summary='<div class="bar"><h3>清算前核对</h3>'+tools('<span>截至 '+day()+' · 万元</span>'+act("打印核对表","print")+(allowed()?act("登记事项","new","","primary"):""))+'</div>'+
   '<div class="lq-cards">'+cards.map(([title,v,i],k)=>'<button type="button" data-a="lq-tab" data-filter="'+(["退出应收","基金管理费"][k]||"")+'" data-v="'+i+'"><span>'+title+'　›</span><b>'+v+'</b></button>').join("")+'</div>'+
   '<div class="lq-math">'+[["账面现金",a.cash,2],["减　未结费用",a.基金管理费,0],["减　应付投资款",a.注资缴款,0],["减　已批待分配",a.基金分配,0],["剩余现金",a.available,2]].map(([t,v,i])=>'<div>'+t+act(num(v),"tab",i)+'</div>').join("")+'</div>'+
   note("按已批单据及补充登记核对。未收回款 "+num(a.退出应收)+" 万元、待缴出资 "+num(a.缴款通知)+" 万元均不计入余额。草稿不扣款。余额为账面测算，尚需银行对账。")+
   (m.issues.length?'<details class="lq-warn" open><summary>待核对异常 · '+m.issues.length+'</summary>'+m.issues.map(i=>note(esc(i))).join("")+'</details>':"");
  const counts=[m.open.length,m.cases.length,m.lines.length,m.assets.length,L.reports(db,rid).length];
  const body='<div class="lq-tabs">'+tabs.map((s,i)=>'<button type="button" data-a="lq-tab" data-v="'+i+'" aria-pressed="'+(tab===i)+'">'+s+' <small>'+counts[i]+'</small></button>').join("")+'</div>'+
   [orders,matters,cash,assets,conclusion].map((fn,i)=>pane(m,i,fn)).join("");
  return panel(summary,"cp-book lq-summary")+panel(body,"lq-book");
 }
 function open(){
  const n=db.notes[rid],risks=[...(n.风险信息||[]),...(n.重大风险事项||[])].filter(x=>x.id&&/诉讼|仲裁|涉诉/.test([x.风险类型,x.风险内容].join("")));
  modal("登记清算事项",note("仅补充台账未覆盖的事项。其他收支可按对方主体关联“其他”类现金流水。")+fields(
   pick("事项类别","kind",["诉讼","仲裁","其他应收","其他费用"].map(x=>[x,x]))+field("案件或单据编号","ref")+field("事项名称","title")+field("对方主体","party")+field("涉及金额（万元）","amount","","number")+field("跟进期限","due",day(),"date")+field("责任人","owner",actor())+field("登记依据","basis")+files()+(risks.length?pick("法律风险来源","risk",[["","独立登记"],...risks.map(x=>[x.id,x.风险内容])]):""))+tools(goDocs()+act("保存事项","save","","primary")));
 }
 function show(x){
  const report=x.kind==="清算报告";
  const meta=report?paper(x.snapshot,x.created,x.title)+note("提交时核实银行余额 "+num(x.cash)+" 万元，已确认资产、争议及分配情况。"):kv({事项编号:x.ref,责任人:x.owner,跟进期限:x.due,涉及金额:num(x.amount)+" 万元",对方主体:x.party,登记人:x.author},["事项编号","责任人","跟进期限","涉及金额","对方主体","登记人"]);
  let body=meta+note(esc(x.created+" · "+x.author+" · "+x.basis))+proof(x);
  if(x.history.length)body+=table(["日期","处理人","动作","说明","依据"],x.history.map(z=>[z.date,esc(z.actor),z.type,esc(z.note)+(z.due?" · "+z.due:""),z.flow?act("查看流水","line",JSON.stringify([x.id,z.flow])):proof(z)]));
  if(x.status==="跟进中"&&allowed()){
   let pay="";
   if(!L.legal(x)){
    const entries=calc().lines.filter(y=>y.id&&!y.reason&&y.direction===(x.kind==="其他费用"?"付款":"收款")&&y.type==="其他"&&y.party===x.party&&!L.linked(db,rid,y.id));
    pay=fields(pick("关联已入账流水","flow",[["","请选择同一对方的其他收付"],...entries.map(z=>[z.id,z.date+" · "+num(z.amount)+" 万元 · "+z.ref])]))+tools(jump("前往现金流",page,rid,"运营管理","现金流")+act("关联流水","pay",x.id));
   }
   body+='<h3>办理记录</h3>'+fields(field("处理说明","note")+field("下次跟进期限","due",x.due,"date"))+act("保存跟进","follow",x.id)+pay+fields(files())+tools(goDocs()+act("提交办结","finish",x.id,"primary"));
  }else if(x.status==="待复核"&&review()){
   body+=note(team?"须由经办人以外的审批人复核。":"演示模式模拟另一位复核人。")+fields(field("复核意见","note"))+tools(act("退回补充","reject",x.id)+act(report?"确认已清算":"确认办结","approve",x.id,"primary"));
  }
  modal((x.title||x.kind)+" · "+x.status,body);
 }
 function paper(m,date,title){
  const a=m.totals;
  return '<article class="printDoc lq-paper"><small>基金运营　 /　 清算核对　 ·　 '+date+(showingDemo?"　虚拟演示数据":"")+'</small><h2>'+esc(title)+'</h2><p>金额单位为人民币万元。'+(m.ready?"台账核平，须结合银行对账与法律核查。":"尚未结清　"+blocked(m).join("，"))+'</p>'+
   '<h3>一、资金核对</h3>'+table(["账面现金","未收退出款等","未结费用","应付投资款","待分配款","剩余现金"],[[a.cash,a.退出应收,a.基金管理费,a.注资缴款,a.基金分配,a.available].map(num)])+
   '<h3>二、收付底稿</h3>'+(m.details.length?table(["事项","审批或处理状态","总额","已结","待结","关联凭证"],m.details.map(x=>[esc(x.name),esc(x.status),num(x.total),num(x.paid),num(x.remaining),esc(x.refs.join("、")||"—")])):note("未登记业务单据。"))+
   '<h3>三、法律事项与补充收支</h3>'+(m.cases.length?table(["编号","事项","责任人","状态","依据"],m.cases.map(x=>[esc(x.ref),esc(x.title),esc(x.owner),x.status,esc(x.fileName)])):note("无已登记事项。"))+
   '<h3>四、在持资产与待核对事项</h3>'+note(esc([...m.assets.map(x=>x.name),...m.issues].join("、")||"未发现未结项。"))+
   '<h3>五、现金明细</h3>'+(m.lines.length?table(["日期","业务","对方","方向","金额","凭证或摘要"],m.lines.map(x=>[esc(x.date),esc(x.type),esc(x.party),esc(x.direction),num(x.amount),esc(x.ref)])):note("未登记现金流水。"))+'</article>';
 }
 function report(){
  const m=calc();
  if(!m.ready||record().基金状态!=="清算期")return modal("清算条件待核实",note(esc(blocked(m).join("　·　")))+(record().基金状态!=="清算期"?note("当前基金尚未转入清算期。"):""));
  modal("提交清算报告",note("请核对自成立以来全部流水和银行账户销户余额。复核通过后将登记已清算。")+fields(field("银行余额（万元）","cash","","number")+field("清算决议及对账依据","basis")+files())+
   '<label><input type="checkbox" name="attested"> 已核实全部银行账户、在持资产、债权债务及未决争议，已完成分配。</label>'+tools(goDocs()+act("提交复核","send","","primary")));
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="lq-"]');if(!el||el.disabled||scopedReader())return;
  const a=el.dataset.a.slice(3),id=el.dataset.v;
  try{
   if(a==="tab"){
    tab=Number(id);
    const next=el.dataset.filter||"";
    if(filter!==next){
     filter=next;$(".lq-pane[data-index='0']").innerHTML=orders(calc());
    }
    document.querySelectorAll(".lq-tabs button").forEach((b,i)=>b.setAttribute("aria-pressed",String(i===tab)));
    document.querySelectorAll(".lq-pane").forEach((b,i)=>b.hidden=i!==tab);
    return;
   }
   if(a==="case")return show(get(id));
   if(a==="new")return open();
   if(a==="report")return report();
   if(a==="order")return order(id);
   if(a==="print")return modal("清算核对表",btn("打印或保存 PDF","printNow","","primary")+paper(calc(),day(),record().基金名称));
   if(a==="flow"||a==="line"){
    const [parent,flow]=a==="line"?JSON.parse(id):["",id];
    const row=cashAudit.reconcile(db,rid).rows.find(x=>parent?x.r.id===flow:x.token===flow);
    if(row)return cashAudit.inspect(row,parent?act("返回清算事项","case",parent):"");
    throw Error("流水已变化，请刷新");
   }
   const action=({save:"liqOpen",pay:"liqPay",follow:"liqFollow",finish:"liqClose",approve:"liqReview",reject:"liqReview",send:"liqReport"})[a];
   if(!action)return;
   el.disabled=true;
   const b=Object.fromEntries(new FormData(el.form));
   const prev=tab;tab=a==="send"||get(id)?.kind==="清算报告"?4:1;
   try{await intakeDesk.mutation({...b,attested:b.attested==="on",action,id,fund:rid,reject:a==="reject"})}
   catch(err){tab=prev;throw err}
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 function inbox(){
  if(scopedReader())return [];
  return (db.settings.liquidations||[]).flatMap(x=>{
   const f=allFunds().find(f=>f.id===x.fund),pending=x.status==="待复核";
   const mine=x.status==="跟进中"&&(!team||x.owner===actor()||x.author===actor());
   if(!f||(!mine&&!(pending&&review()&&(!team||(x.history.at(-1)?.actor||x.author)!==actor()))))return [];
   return [[x.due||"待复核",pending?"清算复核":"清算跟进",esc((f.基金简称||f.基金名称)+" · "+x.title),
    jump("查看清算",db.自管基金.includes(f)?"自管基金":"参股基金",x.fund,"退出管理","清算核对",x.kind==="清算报告"?"报告":"案件")]];
  });
 }
 return {view,inbox};
})();
