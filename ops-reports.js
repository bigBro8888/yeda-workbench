"use strict";
const opsCivic=(()=>{
 const {btnOp:b,jump,source,panelOf:card,note,badge,metrics,select,form,put,get,list,num,ratio,sum,viewTitle,M}=ops;
 const docs={
  政府汇报材料:["经营概况","年度进展","招商贡献","风险事项","后续安排","附件目录"],
  年度投资白皮书:["经营概况","回报趋势","年度进展","产业布局","重点案例","招商贡献","后续安排"],
  专项审计报告:["经营概况","资金核对","内部抵销","审批记录","质量检查","附件目录"],
  集团合并分析报告:["经营概况","基金明细","内部抵销","自有权益","产业布局","质量检查"],
  监管报送表:["经营概况","基金明细","资金核对","招商贡献","质量检查","附件目录"],
  领导会议简报:["经营概况","年度进展","重点案例","风险事项","后续安排"]
 };
 const routes={"经营概况":"驾驶舱","年度进展":"年度预算","招商贡献":"招商管理","风险事项":"投后管理","后续安排":"投决复盘","附件目录":"操作审计","回报趋势":"驾驶舱","产业布局":"投资地图","重点案例":"企业成长","资金核对":"驾驶舱","内部抵销":"合并抵销","审批记录":"操作审计","质量检查":"季度关账","基金明细":"自管基金","自有权益":"数据穿透"};
 const para=s=>"<p>"+esc(s)+"</p>";
 function balance(c){
  const flows=c.fs.flatMap(f=>(db.notes[f.id]?.现金流||[]).filter(x=>M.valid(x.发生时间)&&x.发生时间<=c.cut&&M.val(x["发生金额（万元）"])>0).map(x=>({f,x,cash:+x["发生金额（万元）"]})));
  const peers=(name)=>c.fs.filter(f=>name&&[f.基金名称,f.基金简称].includes(name));
  const inner=flows.filter(t=>peers(t.x.往来单位).length>0);
  const pairs=[],pending=[],used=new Set();
  const idCount=new Map();
  for(const {x} of flows)idCount.set(x.receiptId||x.id,(idCount.get(x.receiptId||x.id)||0)+1);
  const match=(p,r)=>p.f!==r.f&&p.x.类型==="付款"&&r.x.类型==="收款"&&
    ((p.x.业务类型==="注资缴款"&&r.x.业务类型==="缴款通知")||(p.x.业务类型==="基金分配"&&r.x.业务类型==="项目回款"))&&
    p.x.发生时间===r.x.发生时间&&p.cash===r.cash&&
    [p,r].every(t=>{const id=t.x.receiptId||t.x.id;return id&&idCount.get(id)===1&&peers(t.x.往来单位).length===1})&&
    peers(p.x.往来单位)[0]===r.f&&peers(r.x.往来单位)[0]===p.f;
  for(const t of inner){
   const xs=inner.filter(r=>match(t,r));
   if(xs.length===1&&inner.filter(p=>match(p,xs[0])).length===1){
    pairs.push([t,xs[0]]);used.add(t);used.add(xs[0]);
   }
  }
  for(const x of inner)if(!used.has(x))pending.push(x);
  const gross=dir=>sum(flows.filter(r=>r.x.类型===dir),r=>r.cash);
  const cancel=sum(pairs,([p])=>p.cash),own=investor.ownTrace(db,c.cut);
  return {gross,cancel,pairs,pending,own,flows};
 }
 function checks(c,z){
  const errors=M.quality(db,c.fs,c.ps,c.idx).map(r=>[r.type,M.name(r.r),r.msg]);
  for(const {f,gap,delta} of c.a.rows){
   if(delta!=null&&gap!=null&&Math.abs(gap)>.01)errors.push(["勾稽",M.name(f),"损益构成与净资产变动差 "+num(gap)]);
  }
  for(const x of c.a.rows){
   const n=db.notes[x.f.id]||{};
   const review=get("valuation",x.f.id+c.q);
   if(review.status==="待复核")errors.push(["估值",M.name(x.f),"基金净资产调整待复核"]);
   if(review.status==="已批准"&&x.close!=null&&Math.abs(review.amount-x.close)>.01)errors.push(["估值",M.name(x.f),"净资产复核值与原始底稿差 "+num(review.amount-x.close)+" 万元"]);
   const dateRoll=(n.基金估值||[]).filter(v=>quarterly.index(v.定期估值季度)===c.idx);
   if(dateRoll.length===1){
    const fair=M.val(dateRoll[0]["整体估值（万元）"]);
    if(fair!=null&&x.close!=null&&Math.abs(fair-x.close)>.01)errors.push(["跨表复核",M.name(x.f),"估值表整体估值与经营摘要净资产差 "+num(fair-x.close)+" 万元，请核对口径"]);
   }
   const flows=z.flows.filter(t=>t.f===x.f);
   for(const [title,code,dir,value] of [["实际出资","缴款通知","收款",x.capital],["累计分配","基金分配","付款",x.paid]]){
    const total=sum(flows.filter(t=>t.x.业务类型===code&&t.x.类型===dir),t=>t.cash);
    if(value!=null&&Math.abs(total-value)>.01)errors.push(["跨表复核",M.name(x.f),title+"与资金核对明细不符"]);
   }
  }
  const industry=sum(c.a.entities.filter(x=>x.exposure!=null),x=>x.exposure);
  if(!Number.isFinite(industry)||c.a.entities.some(x=>x.exposure==null))errors.push(["产业布局","集团","成本未完整覆盖，行业金额仅含已知部分"]);
  for(const x of c.active){
   const plan=get("goal",x.p.id+c.q);
   if(plan.sales>0&&x.sales!=null&&Math.abs(x.sales-plan.sales)/plan.sales>.3)errors.push(["异常变动",M.name(x.p),"营收偏离投决预测超过 30%"]);
   const valuation=get("valuation",x.p.id+c.q);
   if(valuation.status==="已批准"&&x.value!=null&&Math.abs(valuation.amount-x.value)>.01)errors.push(["估值",M.name(x.p),"复核批准金额与原始估值不一致，原值保留待调整"]);
   if(valuation.status==="待复核")errors.push(["估值",M.name(x.p),"尚未复核"]);
   if(x.values[0]?.估值基准日!==c.cut)errors.push(["估值",M.name(x.p),"缺少本季估值"]);
  }
  for(const m of z.own.issues)errors.push(["自有权益","集团",m]);
  if(z.pending.length)errors.push(["抵销","集团",z.pending.length+" 笔集团内流水待核对"]);
  if(!c.a.roots.length||c.a.nav==null)errors.push(["汇总","集团","无有效净资产，暂停关账"]);
  return errors;
 }
 function consolidate(c){
  const z=balance(c),{pairs,pending,cancel,gross,own}=z;
  return metrics([["内部抵销",num(cancel),pairs.length+" 组成对流水"],["抵销后收款",num(gross("收款")-cancel),"累计"],["抵销后付款",num(gross("付款")-cancel),"累计"],["待核对",pending.length+" 笔","未抵销"]])+
   card("集团内部现金往来",note("截至季末，双方基金、收付方向、业务类型、日期、金额和凭证标识均符合规则且唯一时，等额扣减两边累计收付。按管理口径试算，不改动原始凭证，未做资产负债及损益抵销。")+
    table(["付款基金","收款基金","日期","金额","付款凭证","收款凭证"],pairs.map(([p,r])=>[source(p.f),source(r.f),esc(p.x.发生时间),num(p.cash),esc(p.x.备注),esc(r.x.备注)]))+
    '<details><summary>待核对的内部收付 · '+pending.length+'</summary>'+table(["基金","往来单位","日期","方向","金额"],pending.map(({f,x,cash})=>[source(f),esc(x.往来单位),esc(x.发生时间),esc(x.类型),num(cash)]))+'</details>',ops.open("预览合并报告","报告设计","集团合并分析报告",c.q))+
   card("集团归属权益",note("从集团直接出资比例逐层穿透。同一企业多条路径汇总，合计异常时保留待核。")+
    table(["企业","归属比例","归属成本","路径数"],own.companies.map(t=>[source(t.p),ratio(t.total,1),num(t.exposure),t.paths.length])),jump("展开组织路径","数据穿透","","集团自有权益",c.cut));
 }
 function chapters(c){
  const {a,q,cut,year}=c,z=balance(c),issues=checks(c,z);
  const bgt=opsBooks.budgets(c),exits=opsBooks.exits(c),risks=intakeCore.riskAt(db,cut,new Set(c.active.map(x=>x.p.id))).filter(r=>r.status!=="已销号");
  const leads=list("lead").filter(l=>l.stage==="已落地"),cases=c.active.filter(x=>x.row.id).sort((x,y)=>y.sales-x.sales).slice(0,5);
  const funds=a.rows.map(r=>[esc(M.name(r.f)),a.roots.includes(r)?"纳入":"下级单列",num(r.capital),num(r.paid),num(r.close),num(r.irr,"%")]);
  const hist=Array.from({length:4},(_,i)=>M.portfolio(db,c.fs,c.idx-3+i));
  const industries=[...new Set(a.entities.map(x=>x.p.清科行业||"未分类"))].map(k=>[k,a.entities.filter(x=>(x.p.清科行业||"未分类")===k)]);
  const jobs=(db.notes.daily||[]).filter(x=>x.date&&x.date<=cut&&x.date.startsWith(year));
  const explain="统计截至 "+cut+"，共 "+a.rows.length+" 支基金，纳入 "+a.roots.length+" 支上层基金，单列 "+a.excluded.length+" 支下级基金。";
  const summary=para(explain+"底层企业 "+a.entities.length+" 家，期末净资产 "+num(a.nav)+" 万元。")+
   table(["实际出资","累计分配","净资产","净 IRR","TVPI"],[[num(a.capital),num(a.paid),num(a.nav),num(a.irr,"%"),num(a.tvpi,"×")]]);
  const pending=list("review").filter(v=>v.id.endsWith(q));
  const blocks={
   经营概况:summary,
   基金明细:table(["基金","范围","实缴","分配","期末净资产","净 IRR"],funds),
   年度进展:para(year+" 年初至 "+cut+" 各基金逐支汇总。投资预算 "+num(sum(bgt,x=>x.budget.investment))+" 万元，已付投资款 "+num(sum(bgt,x=>x.paid))+" 万元。")+
    table(["业务","情况"],[["募资","季末累计实缴 "+num(a.capital)+" 万元（上层基金）"],["投资","底层持仓 "+a.entities.length+" 家"],["管理","季末未销号 "+risks.length+" 项"],["退出","截至季末已收退出款 "+num(sum(exits,x=>x.paid))+" 万元"]]),
   回报趋势:reportCharts.trend("近四季回报",hist.map(x=>x.cut.slice(2,7)),[{name:"TVPI",values:hist.map(x=>x.tvpi)},{name:"DPI",values:hist.map(x=>x.dpi)}],"倍"),
   产业布局:table(["行业","底层企业","已知成本"],industries.map(([k,xs])=>[esc(k),xs.length,num(sum(xs,x=>x.exposure))])),
   重点案例:para("按本年累计营业收入选取可比企业。")+
    table(["企业","主要业务","营业收入","净利润","就业"],cases.map(x=>[esc(viewTitle(x.p)),esc(x.p.主营业务),num(x.sales),num(x.profit),num(M.val(x.row.就业人数))])),
   招商贡献:para("招商台账编制时现状，按当前登记状态统计。已落地 "+leads.length+" 家，实际到资 "+num(sum(leads,l=>l.paid))+" 万元。")+
    table(["关联项目","区域","实际到资","就业","税费"],leads.map(l=>[esc(c.ps.find(p=>p.id===l.id)?.企业简称),esc(l.area),num(l.paid),num(l.jobs),num(l.tax)])),
   风险事项:risks.length?table(["项目","风险","状态","责任人"],risks.map(r=>[esc(r.name),esc(r.text),esc(r.status),esc(r.owner||"待分派")])):para("季末无已登记未销号风险。"),
   后续安排:para("逐项复核 "+issues.length+" 项数据提示，跟进 "+risks.length+" 项未销号风险。对照退出时间表核实待收金额 "+num(sum(exits,x=>x.due))+" 万元。")+
    pending.map(r=>para([r.owner,r.reason,r.due].join(" · "))).join(""),
   资金核对:para("累计收款 "+num(z.gross("收款"))+" 万元，累计付款 "+num(z.gross("付款"))+" 万元。各基金逐支统计。")+
    table(["基金","收款","付款","流水笔数"],c.fs.map(f=>{const xs=z.flows.filter(t=>t.f===f);return [esc(M.name(f)),...["收款","付款"].map(k=>num(sum(xs.filter(t=>t.x.类型===k),t=>t.cash))),xs.length]})),
   内部抵销:para("唯一匹配的内部收付各扣除 "+num(z.cancel)+" 万元，抵销后收款 "+num(z.gross("收款")-z.cancel)+" 万元，付款 "+num(z.gross("付款")-z.cancel)+" 万元。待核 "+z.pending.length+" 笔。仅抵销现金往来，未编制会计合并报表。")+
    table(["付款方","收款方","金额","凭证索引"],z.pairs.map(([p,r])=>[esc(M.name(p.f)),esc(M.name(r.f)),num(p.cash),esc(p.x.备注+" / "+r.x.备注)])),
   自有权益:table(["企业","集团归属权益","归属成本","路径数"],z.own.companies.map(t=>[esc(M.name(t.p)),ratio(t.total,1),num(t.exposure),t.paths.length])),
   审批记录:para("本年截至季末发起 "+jobs.length+" 项，列示时间最近的 20 项，状态为编制时现状。")+
    table(["时间","事项","经办人","状态"],jobs.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,20).map(j=>[j.date,j.name,j.person,j.stage].map(esc))),
   质量检查:issues.length?table(["类型","主体","复核事项"],issues.map(r=>r.map(esc))):para("本次检查未发现异常，仍须复核原件。"),
   附件目录:para("以下为来源索引，原件保存在对应档案中。")+
    table(["基金","文件","上传日期"],c.fs.flatMap(f=>(db.notes[f.id]?.文档资料||[]).filter(r=>r.文件名称?.includes(q)).map(r=>[esc(M.name(f)),esc(r.文件名称),esc(r.上传时间)])))
  };
  return {blocks,issues};
 }
 const template=type=>get("template",type,{brand:"示例投资集团",theme:"navy",order:docs[type],recipient:"集团办公室",cycle:"季度",due:15,serial:"经营综报"});
 const types=Object.keys(docs);
 function report(c,type,model,custom=template(type)){
  const body=custom.order.map((s,i)=>"<h2>"+String(i+1).padStart(2,"0")+"　"+s+"</h2>"+model.blocks[s]).join("");
  const label=custom.recipient+"　·　"+custom.serial+"〔"+c.year+"〕"+c.q.slice(-2)+"　·　"+custom.cycle;
  const raw=quarterly.cover(type,{基金名称:label},c.q,true,"")+body+para("内部模拟稿　·　截止 "+c.cut+"　·　"+model.issues.length+" 项复核提示。历史期间采用当时持仓及编制时档案。");
  return reportStudio.withTemplate({brand:custom.brand,theme:custom.theme,order:[]},()=>reportStudio.layout(type,raw,null,""))+"</div>";
 }
 const actions=()=>b("Word","docx")+b("PPT","pptx")+b("下载报告","html","","primary");
 function traces(c,order){
  return '<div class="op-sources">来源追溯　'+order.map(s=>{
   const t=routes[s];
   return ops.tabs.includes(t)?ops.open(s,t,"",c.q):jump(s,t,"",s==="自有权益"?"集团自有权益":s==="资金核对"?"财务分析":s==="风险事项"?"风险监测":"",s==="自有权益"?c.cut:"",c.q);
  }).join("")+'</div>';
 }
 function designer(c,type,m){
  const cfg=template(type),order=[...cfg.order,...Object.keys(routes).filter(k=>!cfg.order.includes(k))];
  return card("报告设计",'<div class="op-design"><div><div class="op-row">'+b("版式与报送单位","config",type)+b("恢复默认","reset",type)+'</div>'+note("勾选章节，拖动条目或使用上下键调整顺序。预览随修改更新。")+
   '<div id="op-order">'+order.map(k=>'<div draggable="true" data-key="'+k+'"><label><input type="checkbox" '+(cfg.order.includes(k)?"checked":"")+'> '+k+'</label>'+b("↑","up",k)+b("↓","down",k)+'</div>').join("")+'</div>'+b("保存章节","layout",type,"primary")+'</div><div class="op-paper">'+report(c,type,m)+'</div></div>'+traces(c,order),select("template","模板",types,type)+actions());
 }
 function closeView(c,m){
  const lock=c.s.closed[c.q],frozen=lock?.locked,changed=frozen&&JSON.stringify(m)!==JSON.stringify(lock.model);
  return metrics([["报送期间",c.q,frozen?"已锁定":"编制中"],["质量提示",m.issues.length+" 项","含缺报与勾稽差异"],["审批流水",c.s.audit.length+" 条","经营管理操作"],["底稿状态",changed?"已有变化":frozen?"已封存":"待复核","经营管理口径"]])+
   card("季度关账检查",note("关账保存本中心各报告章节的当期快照，锁定本季复盘与估值。原始业务台账可继续更新，变动后需更正并重新关账才计入锁定报告。")+
    (lock?note(esc([lock.by,lock.time,lock.reason].join(" · "))):"")+
    (m.issues.length?table(["类型","主体","核对事项"],m.issues.map(x=>x.map(esc))):badge("检查通过")),
    jump("查看数据质量","驾驶舱","","数据质量","",c.q)+b(frozen?"更正解锁":"复核关账","close","","primary"));
 }
 const pathTo=(t,q)=>ops.open(t,"报告设计",t,q);
 function filing(c,type,m){
  const r=get("filing",type+c.q),cfg=r.config&&["待审核","已通过","已归档"].includes(r.status)?r.config:template(type),due=new Date(Date.parse(c.cut)+cfg.due*86400000).toISOString().slice(0,10);
  const allowed=!!c.s.closed[c.q]?.locked;
  const stage=r.status||"待编制";
  return card("报送计划",metrics([["报送单位",cfg.recipient,cfg.cycle],["计划截止",due,"期末后 "+cfg.due+" 天"],["审批状态",stage,allowed?"期间已关账":"须先关账"],["复核事项",m.issues.length+" 项",c.q]])+
   note("模拟签批，仅保存本机档案。审批后归档提交时的原文，不向外部发送。")+
   (r.comment?note(esc(r.comment)):"")+
   (m.issues.length?'<details><summary>查看报送前复核事项 · '+m.issues.length+'</summary>'+table(["检查","主体","说明"],m.issues.map(r=>r.map(esc)))+'</details>':"")+traces(c,cfg.order)+
   '<div class="op-row">'+pathTo(type,c.q)+b("报送设置","config",type)+
   (stage==="待审核"?b("审核报送","check",type,"primary"):stage==="已通过"?b("确认归档","archive",type,"primary"):stage==="已归档"?badge("已归档"):b("提交报送","send",type,"primary"))+
   b("历史归档","archives",type)+actions()+'</div>'+
   '<div class="op-paper">'+(r.html&&["待审核","已通过","已归档"].includes(stage)?r.html:report(c,type,m))+'</div>',select("template","报送模板",types,type));
 }
 function deck(c,m){
  const arr=docs.领导会议简报,i=arr[+sub]?+sub:0,k=arr[i];
  return '<section class="op-deck"><div class="op-row"><b>集团经营会议　/　'+c.q+'　·　模拟数据</b>'+b("全屏","full")+b("导出汇报 PPT","deck")+'</div><div class="op-slide"><small>0'+(i+1)+'　/　0'+arr.length+'</small><h2>'+k+'</h2>'+m.blocks[k]+traces(c,[k])+'</div><div class="op-row">'+arr.map((s,j)=>b(s,"slide",j,i===j?"active":"")).join("")+'</div></section>';
 }
 let current,drag;
 function screen(c){
  const tab=c.tab;
  if(tab==="合并抵销")return consolidate(c);
  if(!["季度关账","监管报送","报告设计","领导汇报"].includes(tab))return;
  const live=chapters(c),frozen=c.s.closed[c.q],m=frozen?.locked?frozen.model:live;
  const type=types.includes(sub)?sub:tab==="监管报送"?"监管报送表":types[0];
  current={c,m,type};
  return '<style>'+quarterly.css+'</style>'+(tab==="季度关账"?closeView(c,live):tab==="领导汇报"?deck(c,m):
   (frozen?.locked?note("已采用 "+esc(frozen.time)+" 关账底稿。"):"")+(tab==="监管报送"?filing(c,type,m):designer(c,type,m)));
 }
 function preview(){
  const {c,m,type}=current;
  const order=[...document.querySelectorAll("#op-order input:checked")].map(x=>x.closest("[data-key]").dataset.key);
  if(!order.length)throw Error("至少保留一章");
  $(".op-paper").innerHTML=report(c,type,m,{...template(type),order});
  return order;
 }
 document.addEventListener("change",e=>{if(e.target.closest("#op-order"))try{preview()}catch(err){e.target.checked=true;notice(err.message)}});
 document.addEventListener("dragstart",e=>{drag=e.target.closest("#op-order [data-key]");if(drag)e.dataTransfer.setData("text/plain",drag.dataset.key)});
 document.addEventListener("dragover",e=>{if(drag&&e.target.closest("#op-order"))e.preventDefault()});
 document.addEventListener("drop",e=>{
  const row=e.target.closest("#op-order [data-key]");
  if(!drag||!row||row===drag||!drag.isConnected)return;
  e.preventDefault();if(drag.compareDocumentPosition(row)&4)row.after(drag);else row.before(drag);preview();drag=null;
 });
 document.addEventListener("dragend",()=>drag=null);
 function slide(i){
  const {c,m}=current;
  const wrap=$(".op-deck"),s=docs.领导会议简报,idx=(i+s.length)%s.length,k=s[idx];
  wrap.querySelector(".op-slide").innerHTML='<small>0'+(idx+1)+'　/　0'+s.length+'</small><h2>'+k+'</h2>'+m.blocks[k]+traces(c,[k]);
  wrap.querySelectorAll("[data-a=op-slide]").forEach(b=>b.classList.toggle("active",+b.dataset.v===idx));
 }
 document.addEventListener("keydown",e=>{
  const active=$(".op-deck .active");
  if(active&&!$("#modal").open&&["ArrowLeft","ArrowRight"].includes(e.key)&&!e.target.matches("select,input")){
   e.preventDefault();slide(+active.dataset.v+(e.key==="ArrowLeft"?-1:1));
  }
 });
 async function action(c,a,id,but){
  const {m,type}=current||{},key=type+c.q,r=get("filing",key);
  const target=$(".op-paper .qr");
  switch(a){
   case "close":{
    const old=c.s.closed[c.q],lock=!old?.locked;
    if(lock&&c.a.nav==null)throw Error("无法确认净资产，暂停关账");
    form(lock?"关账复核":"更正解锁",[["reason",lock?"复核结论及提示处理说明":"更正原因"]],{},v=>{
     const x={...v,by:actor(),time:new Date().toLocaleString("sv-SE"),locked:lock};
     ops.save((lock?"关账 ":"更正 ")+c.q,old?.time,x,s=>{
      s.closed[c.q]=lock?{...x,model:m}:x;
      if(!lock)for(const [k,z] of Object.entries(s.records.filing||{}))if(k.endsWith(c.q))s.records.filing[k]={status:"需重报",comment:"期间已更正，原件见历史归档"};
     });
    },note(lock?"请确认已人工复核 "+m.issues.length+" 项提示。关账后报送使用本次快照。":"更正后待审稿作废，已归档原件保留。"),lock?"确认关账":"确认解锁");break;
   }
   case "config":{
    const cfg=template(id),colors=[["navy","海军蓝"],["teal","松石绿"],["plum","紫檀"]];
    form("版式与报送设置",[["brand","编制单位"],["theme","封面",colors],["recipient","报送单位"],["serial","文件前缀"],["cycle","周期",["季度","半年","年度"]],["due","期末后天数","number",1,365]],cfg,v=>{
     if(!Number.isInteger(v.due))throw Error("请填写整数天数");
     put("template",id,v,"更新报送设置");
    });break;
   }
   case "up":case "down":{
    const row=but.closest("[data-key]");
    if(a==="up")row.previousElementSibling?.before(row);else row.nextElementSibling?.after(row);
    preview();break;
   }
   case "layout":put("template",id,{...template(id),order:preview()},"保存章节顺序");break;
   case "reset":put("template",id,{...template(id),order:docs[id]},"还原章节");break;
   case "send":{
    const config=template(type);
    if(!c.s.closed[c.q]?.locked)throw Error("请先完成本季关账");
    if(config.cycle==="年度"&&!c.q.endsWith("4")||config.cycle==="半年"&&![1,3].includes(c.idx%4))throw Error("该季度不在设定的报送周期内");
    put("filing",key,{status:"待审核",author:actor(),time:day(),config,html:report(c,type,m)},"提交模拟报送");break;
   }
   case "check":form("模拟审核",[["status","结论",["已通过","已退回"]],["comment","审核意见"]],{...r,status:"已通过"},v=>put("filing",key,{...v,reviewer:"模拟审核岗"},"报送审核"));break;
   case "archive":{
    if(r.status!=="已通过")throw Error("需要先审核");
    const item={...r,status:"已归档",archived:day(),type,q:c.q};
    ops.save("报送归档 "+key,r.status,item.status,s=>{s.records.filing[key]=item;(s.records.archive??={})[uid()]=item});break;
   }
   case "archives":modal("报送历史归档",table(["期间","报告","接收单位","归档日","操作"],list("archive").map(x=>[esc(x.q),esc(x.type),esc(x.config.recipient),esc(x.archived),b("下载原件","original",x.id)])));break;
   case "original":{
    const item=get("archive",id),box=document.createElement("div");box.innerHTML=item.html;
    strategyDesk.saveHtml(box.firstElementChild,item.type+"-"+item.q);break;
   }
   case "html":strategyDesk.saveHtml(target,type+"-"+c.q);break;
   case "docx":case "pptx":await reportOffice.exportFile(a==="docx"?"word":"ppt",target);break;
   case "slide":slide(+id);break;
   case "full":if(document.fullscreenElement)await document.exitFullscreen();else await $(".op-deck").requestFullscreen();break;
   case "deck":{
    const temp=document.createElement("div");temp.className="op-hidden-print";temp.innerHTML=report(c,"领导会议简报",m,{...template("领导会议简报"),order:docs.领导会议简报});
    document.body.append(temp);
    try{await reportOffice.exportFile("ppt",temp.querySelector(".qr"))}finally{temp.remove()}break;
   }
   default:return false;
  }
  return true;
 }
 return {screen,action,balance,checks};
})();
