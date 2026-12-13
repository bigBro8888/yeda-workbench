"use strict";
const intakeDesk=(()=>{
 const tasks=()=>db.settings.intake||[];
 const button=(text,action,id="",style="link")=>btn(text,"inbox-"+action,id,style);
 const late=t=>["待填报","已退回"].includes(t.status)&&t.due<day();
 const pending=t=>["待填报","已退回"].includes(t.status);
 const reviewable=t=>t.status==="待审核"&&(!team||(["管理员","审批人"].includes(team.user.role)&&t.submitter!==actor()));
 const mine=t=>reviewable(t)||pending(t)&&writable()&&(t.manager===actor()||showingDemo&&t.kind==="子基金");
 function taskActions(t){
  if(reviewable(t))return button("审核","review",t.id);
  if(!pending(t)||!writable())return "";
  return button("填报","form",t.id)+button("催办","reminder",t.id)+button("延期","extend",t.id)+(team?button("填报链接","link",t.id):"");
 }
 const jump=(text,filter)=>btn(text,"cloudGo",JSON.stringify(["投后管理","","报送任务",filter]),sub===filter?"active":"");
 function screen(){
  if(sub==="经营指标")return indicatorDesk.screen();
  const all=tasks(),shown=all.filter(t=>!sub||(sub==="逾期"?late(t):t.status===sub));
  const tabs=["","待填报","逾期","待审核","已退回","整改中","已完成","已取消"].map(s=>jump((s||"全部")+" "+all.filter(t=>!s||(s==="逾期"?late(t):t.status===s)).length,s)).join("");
  const rows=shown.map(t=>{
   const actions=button("详情","view",t.id)+taskActions(t)+(t.status==="整改中"?button(t.remedy?.status||"待分派","resolve",t.id):"");
   return [esc(t.period),esc(t.kind)+(indicatorDesk.version(t)?"<br><small>"+esc(indicatorDesk.version(t))+"</small>":""),esc(t.name),esc(t.manager),esc(t.due),'<span class="rv-tag '+(late(t)?"pending":"")+'">'+esc(t.status)+(late(t)?" · 逾期":"")+'</span>',esc(t.reminded||"—"),esc(intakeCore.alertFor(t,day())||"—"),actions];
  });
  const done=all.filter(t=>["整改中","已完成"].includes(t.status)).length;
  return '<div class="cy-intro"><div><h2>季度报送</h2><span>'+(team?"团队工作区 · 外部链接仅开放单个任务":"本地演示 · 可模拟填报和审核，外部链接需团队版")+'</span></div><div>'+indicatorDesk.link()+(team?.user.role==="管理员"?button("机构互联","links"):"")+(writable()?btn("批量识别财报","ed-batch")+button("单次采集","plan")+button("新建按季计划","cycle","","primary"):"")+'</div></div>'+panel('<div class="cy-summary">'+[["任务总数",all.length],["已入账",done],["逾期待报",all.filter(late).length],["风险待整改",all.filter(t=>t.status==="整改中").length]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join("")+'</div><div class="bar iv"><div class="pills">'+tabs+'</div></div>'+table(["季度","类型","填报主体","负责人","截止日","状态","上次催办","站内提醒","操作"],rows))+planList();
 }
 const plans=()=>db.settings.intakePlans||[];
 function planList(){
  const items=plans();
  if(!items.length)return "";
  const rows=items.map(p=>{
   const can=p.next&&(!team||team.user.role==="管理员"||actor()===p.author);
   const next=p.next?intakeCore.calendar(p.next,p.days):null;
   return [esc(p.name),esc(p.owner),p.targets.length,esc(p.first+" – "+p.last),p.paused?"已暂停":p.next?"执行中":"已完成建单",next?esc(p.next+" · "+next.open):"—",p.runs.reduce((n,r)=>n+r.created,0),button("执行记录","runs",p.id)+(can?button(p.paused?"恢复并补建":"暂停",p.paused?"cycleResume":"cyclePause",p.id):"")];
  });
  return panel('<div class="bar"><h3>按季采集 · '+items.length+' 项计划</h3>'+(!team||team.user.role==="管理员"?button("立即检查","cycleTick"):"")+'</div><p>'+(team?"后台每小时检查。":"本地演示需点击「立即检查」。")+'暂停仅影响后续建单，恢复时补建遗漏季度，原截止日不变。已有任务仍按原规则提醒。</p>'+table(["计划","负责人","主体","采集季度","状态","下次建单","累计建单","操作"],rows));
 }
 function runs(id){
  const p=plans().find(x=>x.id===id);
  if(!p)throw Error("计划不存在");
  const byId=new Map([...db.直投项目管理,...db.自管基金,...db.参股基金].map(r=>[r.id,r.企业全称||r.项目名称||r.基金名称]));
  const body=p.runs.map(r=>'<h3>'+esc(r.period)+' · '+esc(r.date)+' · 建单 '+r.created+' 项，跳过 '+r.skipped.length+' 项</h3>'+table(["主体","结果"],[...tasks().filter(t=>t.schedule===id&&t.period===r.period).map(t=>[esc(t.name),esc(t.status)]),...r.skipped.map(x=>[esc(x.name),"跳过 · "+esc(x.reason)])])).join("");
  modal("执行记录 · "+p.name,'<p>'+esc(p.author+" 于 "+p.created+" 创建，负责人 "+p.owner)+'</p><p>季末后 '+p.days+' 天截止，提前 '+p.lead+' 天提醒，逾期后每 '+p.repeat+' 天提醒。</p><p>采集范围 · '+p.targets.map(k=>esc(byId.get(k)||"档案缺失")).join("、")+'</p>'+(p.history||[]).map(h=>'<p>'+esc(h.date+" · "+h.actor+" · "+h.label)+'</p>').join("")+(body||"<p>尚未到建单日。</p>"));
 }
 function preview(){
  const el=document.getElementById("in-preview");
  if(!el)return;
  const first=intakeCore.quarterNo(val("first")),last=intakeCore.quarterNo(val("last")),days=Number(val("days"));
  if(!Number.isInteger(first)||!(last>=first&&last-first<12)||!Number.isInteger(days)||days<1||days>90){el.textContent="请检查季度范围和截止天数";return}
  const n=document.querySelectorAll(".in-list input:checked").length;
  el.textContent="已选 "+n+" 个主体，共 "+(last-first+1)+" 季。"+Array.from({length:last-first+1},(_,i)=>{
   const key=intakeCore.quarterCode(first+i),dates=intakeCore.calendar(key,days);
   return key+" · "+(dates.open<=day()?"保存时建单":dates.open+" 建单")+"，"+dates.due+" 截止"+(dates.due<day()?"（已逾期）":"");
  }).join(" ｜ ");
 }
 function cycleFields(code,people){
  const choices=Array.from({length:16},(_,i)=>intakeCore.quarterCode(code+i));
  const select=(k,label,current)=>'<label>'+label+'<select id="in-'+k+'">'+choices.map(q=>'<option '+(q===current?"selected":"")+'>'+q+'</option>').join("")+'</select></label>';
  const number=(k,label,v,max,min=1)=>'<label>'+label+'<input id="in-'+k+'" type="number" min="'+min+'" max="'+max+'" value="'+v+'"></label>';
  return '<div class="in-fields"><label>计划名称<input id="in-name" maxlength="60" value="投后季度采集"></label><label>站内负责人<select id="in-owner">'+people.map(x=>'<option '+(x===actor()?"selected":"")+'>'+esc(x)+'</option>').join("")+'</select></label>'+
   select("first","首个季度",choices[1])+select("last","最后季度",choices[4])+number("days","季末后几天截止",15,90)+number("lead","提前几天提醒",3,89,0)+number("repeat","逾期提醒间隔（天）",3,30)+'</div><p id="in-preview" role="status"></p><p>每季结束次日建单。提醒仅在站内显示，外部填报链接须另行生成。'+(team?"":"本地版需手动检查计划。")+'</p>';
 }
 document.addEventListener("input",e=>{if(e.target.closest("#dialogForm")&&document.getElementById("in-preview"))preview()});
 async function plan(recurring=false){
  const people=recurring&&team?await teamRequest("colleagues"):[actor()];
  const now=new Date(),code=now.getFullYear()*4+Math.floor(now.getMonth()/3)-1;
  now.setDate(now.getDate()+14);
  const funds=[...db.自管基金,...db.参股基金],children=new Set(funds.flatMap(f=>(db.notes[f.id]?.已投子基金信息||[]).map(n=>investor.resolve(db,"已投子基金信息",n))).filter(Boolean));
  const choose=(list,k)=>'<h3>'+k+' · '+list.length+'</h3>'+list.map(r=>'<label class="in-target"><input type="checkbox" name="target" value="'+esc(r.id)+'"> '+esc(r.基金名称||r.项目名称)+(db.settings.indicatorPlans?.some(s=>s.target===r.id)?" · 分期指标":"")+' · '+esc(r.基金经理||r.项目经理||"未分配")+'</label>').join("");
  modal(recurring?"新建按季采集计划":"单次采集",(recurring?cycleFields(code,people):'<div class="bar"><label>报送季度<input id="in-period" value="'+Math.floor(code/4)+'Q'+(code%4+1)+'"></label><label>截止日<input type="date" id="in-due" min="'+day()+'" value="'+now.toLocaleDateString("sv-SE")+'"></label></div><p>勾选本期报送主体。创建后可逐项生成填报链接，不会自动发送消息。</p>')+'<div class="in-list">'+choose(db.直投项目管理.filter(r=>r.项目状态!=="全部退出"),"企业项目")+choose([...children],"已关联子基金")+choose(db.自管基金.filter(f=>!children.has(f)),"其他自管基金")+'</div>'+button(recurring?"启用计划":"创建任务",recurring?"cycleCreate":"create","","primary"));
  if(recurring)preview();
  else{
   const input=$("#in-period");
   const sync=()=>{
    const period=input.value.trim();
    for(const box of document.querySelectorAll(".in-list input[name=target]")){
     const id=box.value,company=db.直投项目管理.some(p=>p.id===id);
     const schema=intakeCore.schemaFor(db,id,period);
     const reason=tasks().some(t=>t.target===id&&t.period===period&&t.status!=="已取消")?"已有任务":intakeCore.existing(db,id,period,company)?"已有底稿":"";
     box.disabled=!!reason;
     if(reason)box.checked=false;
     const label=box.closest("label");
     let tip=label.querySelector("small");
     if(!tip){tip=document.createElement("small");label.append(tip)}
     tip.textContent=reason?" · "+reason:schema?.items.length?" · V"+schema.version+"（"+schema.items.length+" 项）":"";
    }
   };
   input.addEventListener("input",sync);sync();
  }
 }
 const val=id=>document.getElementById("in-"+id).value;
 function flowEditor(t){
  if(t.exchange||t.kind!=="子基金"||!db.自管基金.some(f=>f.id===t.target))return "";
  const ids=new Set((db.notes[t.target]?.已投项目信息||[]).map(n=>n.关联档案));
  const projects=db.直投项目管理.filter(p=>ids.has(p.id));
  if(!projects.length)return "";
  const row=x=>'<div class="in-fields" data-flow-row><label>项目<select data-f="project">'+projects.map(p=>'<option value="'+esc(p.id)+'" '+(x.project===p.id?"selected":"")+'>'+esc(p.企业全称||p.项目名称)+'</option>').join("")+
   '</select></label><label>类型<select data-f="type">'+intakeCore.flowTypes.map(v=>'<option '+(x.type===v?"selected":"")+'>'+v+'</option>').join("")+
   '</select></label><label>发生日<input type="date" data-f="date" value="'+esc(x.date||"")+'"></label><label>金额（万元）<input data-f="amount" inputmode="decimal" value="'+esc(x.amount||"")+'"></label><label>凭证编号<input data-f="ref" maxlength="100" value="'+esc(x.ref||"")+'"></label><button type="button" data-flow-remove>移除本笔</button></div>';
  const old=t.submissions?.at(-1)?.flows||[];
  return '<details '+(old.length?"open":"")+'><summary>项目投资与回款流水（选填）</summary><p>逐笔对照原件登记。审核后已获流水授权的机构可读取企业、信用代码、日期、类型、金额。凭证编号仅供内部复核。</p><div id="in-flowRows">'+old.map(row).join("")+'</div><template id="in-flowTemplate">'+row({})+'</template><button type="button" data-flow-add>添加流水</button></details>';
 }
 document.addEventListener("click",e=>{
  if(e.target.closest("[data-flow-add]"))$("#in-flowRows").append($("#in-flowTemplate").content.cloneNode(true));
  if(e.target.closest("[data-flow-remove]"))e.target.closest("[data-flow-row]").remove();
 });
 function flowTable(rows){
  const totals=intakeCore.flowTotals(rows);
  return '<p>项目流水 · 投资付款 '+totals[0]+'，退出回款 '+totals[1]+'，现金分红 '+totals[2]+'，净流入 '+totals[3]+' 万元</p>'+
   table(["企业","信用代码","日期","类型","金额（万元）","凭证编号"],rows.map(x=>[esc(x.name),esc(x.code||"—"),esc(x.date),esc(x.type),esc(x.amount),esc(x.ref||"来源机构保留")]));
 }
 async function compareOriginal(fileId,trigger){
  const task=tasks().find(t=>t.submissions?.some(v=>v.recognition?.file===fileId));
  const submission=task?.submissions.find(v=>v.recognition?.file===fileId);
  const target=trigger.closest(".read-audit").querySelector(".read-result");
  if(!submission||scopedReader())throw Error("当前无可查阅的原件");
  const trace=submission.recognition;
  target.textContent="正在核对原件摘要…";
  try{
   const file=await fileStore("readonly",s=>s.get(fileId));
   if(!file||await digestOriginal(file)!==trace.sha256)throw Error("原件缺失或内容已变化");
   const sheets=await intakeReader.readFile(file,msg=>target.textContent=msg);
   if(!target.isConnected)return;
   const scans=new Map();let matched=0;
   const rows=trace.fields.map(x=>{
    const unit=x.manualUnit?x.unit:"";
    if(!scans.has(unit))scans.set(unit,intakeReader.scan(sheets,task.kind,task.period,unit));
    const hit=scans.get(unit).items.find(r=>r.key===x.key&&r.source===x.source);
    const same=hit&&hit.raw===x.raw&&hit.unit===x.unit&&hit.value===x.initial;
    if(same)matched++;
    return [esc(x.key),esc(hit?.excerpt||"请下载原件核对"),same?"一致":'<span class="read-reason">需人工核对</span>'];
   });
   target.innerHTML='<p>原件摘要一致　·　重新识别与首次回填一致 '+matched+' / '+rows.length+' 项。请另行复核人工修订依据。</p>'+
    table(["填报项","原件所在行（节选）","复读结果"],rows);
  }catch(err){target.textContent="无法复核 · "+err.message}
 }
 function recognition(v){
  const trace=v.recognition;if(!trace)return "";
  const changes=trace.fields.filter(x=>x.reason).length;
  const rows=trace.fields.map(x=>[
   esc(x.key),esc(x.source)+(x.periodKnown?"":"<br>期间由填报人确认"),
   esc(x.raw)+(/(亿元|万元|千元|元|人)$/.test(x.raw)?"":" "+esc(x.unit))+(x.manualUnit?"<br>手选单位":"")+(x.deSpaced?"<br>已核对数字间隔":""),
   esc(x.initial),esc(x.final??"留空"),x.reason?'<span class="read-reason">'+esc(x.reason)+'</span>':"一致"
  ]);
  return '<div class="read-audit"><strong>原件回填 · '+rows.length+' 项　人工修订 '+changes+' 项</strong>'+
   '<p>填报人 '+esc(v.actor)+"　"+esc(v.date)+'　·　识别值和报送值以万元或人计</p>'+
   table(["填报项","原件位置","原文数字","识别值","报送值","修订依据"],rows)+
   '<small>原件 SHA-256　'+esc(trace.sha256)+'</small>'+
   button("对照原件所在行","recheck",trace.file)+'<div class="read-result" role="status"></div></div>';
 }
 function versions(t){
  const list=t.submissions||[];
  return list.map((v,i)=>{
   const old=list[i-1]?.values;
   const changed=old?[...new Set([...Object.keys(old),...Object.keys(v.values)])].filter(k=>String(old[k]??"")!==String(v.values[k]??"")):[];
   const files=v.files.map(f=>btn("下载原件 · "+f.name,"download",f.id,"link")).join("")||"未附原件";
   const diff=old?(changed.length?table(["修订项","上次","本次"],changed.map(k=>[esc(indicatorDesk.name(t,k)),esc(old[k]??"—"),esc(v.values[k]??"—")])):"填报值未变化"):"";
   return '<details '+(i===list.length-1?'open':'')+'><summary>'+esc(["第 "+(i+1)+" 版",v.date,v.actor,v.reason?"已退回":v.approved?"已入账":"待审核"].filter(Boolean).join(" · "))+'</summary><p>'+files+'</p>'+recognition(v)+positionReview.version(t,v)+(v.flows?flowTable(v.flows):'')+diff+
    indicatorDesk.comments(t,v.corrections)+(v.reason?'<p>'+esc((v.reviewer||"审核人")+" 退回 · "+v.reason)+'</p>':"")+
    (i<list.length-1?table(["历史填报项","原值"],Object.entries(v.values).map(([k,x])=>[esc(indicatorDesk.name(t,k)),esc(x)])):"")+'</details>';
  }).reverse().join("");
 }
 function details(t){
  return '<p>'+esc([t.name,t.period,t.status,"截止 "+t.due,indicatorDesk.version(t)].filter(Boolean).join(" · "))+'</p>'+(t.values?table(["填报项","报送值"],Object.entries(t.values).map(([k,v])=>[esc(indicatorDesk.name(t,k)),esc(v)])):"")+versions(t)+t.history.map(h=>'<p>'+esc(h.date+" · "+h.actor+" · "+h.label)+'</p>').join("");
 }
 async function mutation(body){
  if(team)await sharedSave("intake",body);
  else{
   const copy=structuredClone(db);
   intakeCore.apply(copy,body,{name:actor(),role:"管理员",local:true},day(),uid());
   localStorage.setItem(storage,JSON.stringify(copy));db=copy;
  }
  $("#modal").close();render();notice("任务已更新");
 }
 function riskAction(target,row){
  if(scopedReader())return "";
  const manual=intakeCore.approvedRisk(row);
  if(!manual&&!row.任务编号)return "";
  return button((manual?intakeCore.riskState(row):row.状态||"查看")+" · 处置","resolve",manual?intakeCore.manualId(target,row):row.任务编号);
 }
 function cases(){
  return intakeCore.riskDetails(db,day());
 }
 function portfolio(from){
  const limited=scopedReader(),sample=rid==="sample"&&!limited;
  const data=sample?investor.example(true):db;
  const kinds=["自管基金","参股基金"];
  const matches=sample?[data.自管基金[0]]:kinds.flatMap(k=>data[k].filter(f=>f.id===rid));
  const root=matches.length===1?matches[0]:null;
  const go=(label,...dest)=>btn(label,"cloudGo",JSON.stringify(dest),"link");
  const options=kinds.flatMap(k=>db[k].map(f=>'<option value="'+esc(f.id)+'"'+(f===root?' selected':'')+'>'+esc(k+' · '+f.基金名称)+'</option>'));
  const selector='<label>查看基金 <select id="risk-fund"><option value="">请选择基金</option>'+options.join("")+(limited?"":'<option value="sample"'+(sample?' selected':'')+'>独立示例 · 多层投资</option>')+'</select></label>';
  const heading='<div class="cy-intro"><div><h2>组合投后风险</h2><span>'+esc(root?(sample?"多层投资示例 · ":"")+root.基金名称:"当前在投项目")+'</span></div>'+selector+'</div>';
  if(!root)return heading+panel(rid?"当前可见基金中找不到该档案。":"选择基金以查看它直接和间接持有的项目。");

  const {companies,issues}=investor.trace(data,root);
  const projects=new Map();
  for(const company of companies){
   for(const path of company.paths){
    const p=path.t;
    if(!projects.has(p.id))projects.set(p.id,{project:p,paths:[]});
    projects.get(p.id).paths.push(path.names.join(" → "));
   }
  }
  const fundKind=data.自管基金.includes(root)?"自管基金":"参股基金";
  const actions=go("查看持有路径","数据穿透",rid)+(sample||from?.[0]===fundKind&&from[1]===rid?"":go("基金档案",fundKind,rid))+(limited?"":go("投后风险报告","投资报告",rid,"投后风险报告"));
  const scope=panel('<div class="bar risk-links"><strong>'+day()+(limited?' · 授权范围可见 ':' · 当前持仓覆盖 ')+companies.length+' 家底层企业、'+projects.size+' 个项目档案</strong><div>'+actions+'</div></div>'+
   (projects.size?'<p class="fl-note">同一项目经多条路径持有时，每条风险事项只计一次。</p>':"")+
   (issues.length?'<details class="fl-warn"><summary>持有路径待核对 · '+issues.length+'</summary>'+issues.map(s=>'<p>'+esc(s)+'</p>').join("")+'</details>':""));
  if(!projects.size)return heading+scope+panel('<p>当前可见的投资关系尚未关联到在投项目。</p>'+
   (!sample&&writable()?go("维护已投项目",fundKind,rid,"基金投资情况","已投项目信息")+go("维护下级基金",fundKind,rid,"基金投资情况","已投子基金信息"):""));

  const formal=limited?[]:intakeCore.riskDetails(data,day(),projects);
  const key=(target,id)=>JSON.stringify([target,id]);
  const linkedNotes=new Set(formal.filter(x=>x.risk).map(x=>key(x.target,x.risk)));
  const linkedTasks=new Set(formal.filter(x=>x.id).map(x=>key(x.target,x.id)));
  const records=[];
  for(const [target] of projects){
   for(const note of data.notes[target]?.重大风险事项||[]){
    if(linkedNotes.has(key(target,note.id))||linkedTasks.has(key(target,note.任务编号)))continue;
    records.push({target,text:note.风险内容,level:note.风险级别,source:["项目登记",note.发生日期].filter(Boolean).join(" · "),status:note.状态,record:true});
   }
  }
  const all=[...formal,...records];
  const filters={"全部事项":()=>true,"未销号整改":x=>!x.record&&x.status!=="已销号","已逾期":x=>x.late,"待复核":x=>!x.record&&x.status==="待复核","已销号":x=>!x.record&&x.status==="已销号","仅登记":x=>x.record};
  const selected=!limited&&Object.hasOwn(filters,sub)?sub:"全部事项";
  const tabs=limited?"":'<div class="pills">'+Object.entries(filters).map(([title,test])=>btn(title+" "+all.filter(test).length,"cloudGo",JSON.stringify(["投后管理",rid,"组合风险",title]),title===selected?"active":"")).join("")+'</div>';
  const active=all.filter(filters[selected]).sort((a,b)=>Number(!!b.late)-Number(!!a.late)||(a.due||"9999").localeCompare(b.due||"9999"));
  const rows=active.map(x=>{
   const {project,paths}=projects.get(x.target);
   const name=project.项目名称||project.企业全称||project.id;
   const source=(sample?esc(name):go(name,"直投项目管理",project.id,"投后管理","重大风险事项","post"))+
    '<details><summary>持有路径 · '+paths.length+'</summary>'+paths.map(path=>'<p>'+esc(path)+'</p>').join("")+'</details>';
   const cells=[source,esc(x.text||"—"),esc(x.level||"—"),esc(x.source),esc(x.status||"—")+(x.late?' <span class="rv-tag pending">逾期</span>':"")];
   if(limited)return cells;
   const history=sample&&x.events?.length?'<details><summary>处置记录</summary>'+x.events.map(e=>'<p>'+esc([e.date,e.actor,e.reason].filter(Boolean).join(" · "))+'</p>').join("")+'</details>':"";
   return [...cells,esc(x.owner||"—"),esc(x.due||"—"),!sample&&x.id?button("查看处置","resolve",x.id):history||"—"];
  });
  const columns=["项目与持有路径","风险事项","级别","来源","当前状态",...(limited?[]:["责任人","整改期限","处置"])];
  return heading+scope+panel('<div class="bar"><h3>'+(limited?"授权风险记录":"项目风险与整改")+'</h3></div>'+tabs+
   (rows.length?table(columns,rows):'<p>当前范围没有符合条件的风险事项。</p>'));
 }
 function register(){
  const all=cases(),filter=detailMode||"未销号";
  const views={"未销号":x=>x.status!=="已销号","待分派":x=>x.status==="待分派","我负责":x=>x.owner===actor()&&x.status!=="已销号","已逾期":x=>x.late,"待复核":x=>x.status==="待复核","已退回":x=>x.status==="已退回","已销号":x=>x.status==="已销号"};
  const pills=Object.entries(views).map(([k,test])=>btn(k+" "+all.filter(test).length,"cloudGo",JSON.stringify(["投后管理","","风险监测",sub,k]),k===filter?"active":"")).join("");
  const rows=all.filter(views[filter]||views["未销号"]).sort((a,b)=>(a.due||"").localeCompare(b.due||"")).map(x=>[esc(x.name),esc(x.source),esc(x.text),esc(x.owner||"待指定"),esc(x.due||"—"),esc(x.status)+(x.late?' <span class="rv-tag pending">逾期</span>':""),button("查看处置","resolve",x.id)]);
  return panel('<div class="bar iv"><h3>风险整改台账</h3><div class="pills">'+pills+'</div></div>'+(rows.length?table(["项目","来源","风险事项","责任人","整改期限","进度","操作"],rows):'<p>当前范围没有整改记录。审批通过的手工风险、季度财报风险和已交办的预警会进入台账。</p>'));
 }
 async function digestOriginal(file){
  const digest=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
 }
 async function resolve(id){
  const x=cases().find(r=>r.id===id);
  if(!x)throw Error("整改事项不存在");
  const role=team?.user.role||"管理员",review=x.status==="待复核",active=x.status!=="已销号";
  const assign=active&&!review&&["管理员","经办人"].includes(role);
  const people=assign?(team?await teamRequest("colleagues"):[actor()]):[];
  const send=active&&!review&&x.owner&&(!team||x.owner===actor());
  const canReview=review&&["管理员","审批人"].includes(role)&&(!team||x.events.at(-1)?.actor!==actor());
  const labels={riskAssign:"分派整改",riskSubmit:"提交整改",riskReturn:"退回补正",riskApprove:"通过销号"};
  const history=x.events.map(e=>'<section class="desk-note"><b>'+esc([e.date,e.actor,labels[e.action],e.owner,e.due].filter(Boolean).join(" · "))+'</b><p>'+esc(e.reason)+'</p>'+(e.evidence?'<p>核验依据 · '+esc(e.evidence)+'</p>':"")+(e.files||[]).map(f=>btn("下载 · "+f.name,"download",f.id,"link")).join("")+'</section>').join("");
  const inputBox=(name,label,max=500)=>'<label>'+label+'<textarea maxlength="'+max+'" id="in-'+name+'"></textarea></label>';
  modal("风险整改 · "+x.status,'<h3>'+esc(x.name+" · "+x.source)+'</h3><p>' +esc(x.text)+'</p>'+(x.governance?governanceDesk.trace(x.governance):"")+(x.salesTask?riskMonitor.evidence(x.salesTask):"")+(x.manual?'<p>登记审批已通过 · '+esc(x.approval?[x.approval.person+" 提交",x.approval.reviewer,(x.approval.reviewedAt||x.approval.date||"").slice(0,10)].filter(Boolean).join(" · "):"原档案未记录审批明细")+'</p>':"")+'<p>'+esc([x.owner||"待指定责任人",x.due,x.late?"已逾期":"",team?"":"本地演示可模拟双人复核"].filter(Boolean).join(" · "))+'</p>'+history+(!history&&x.prior?'<p>'+esc(x.prior)+'</p>':"")+
   (send?'<h3>整改反馈</h3>'+inputBox("reason","措施及结果",1000)+inputBox("proof","凭证编号或核验依据")+'<label>整改附件（'+(x.governance?"必填":"可选")+'，最多 8 MB）<input id="riskFile" type="file" accept=".pdf,.xlsx,.png,.jpg,.jpeg"></label>'+button("提交复核","riskSubmit",id,"primary"):"")+
   (canReview?inputBox("reason","复核意见")+button("退回补正","riskReturn",id)+button("通过并销号","riskApprove",id,"primary"):review?"<p>等待其他审批人或管理员独立复核。</p>":"")+
   (assign?'<details '+(!x.owner?"open":"")+'><summary>'+(x.owner?"调整分派或期限":"分派整改")+'</summary><div class="in-fields"><label>责任人<select id="in-owner"><option value="">请选择</option>'+people.map(p=>'<option '+(p===x.owner?"selected":"")+'>'+esc(p)+'</option>').join("")+'</select></label><label>整改期限<input id="in-deadline" type="date" min="'+day()+'" value="'+esc(x.due)+'"></label></div>'+inputBox("instruction","整改要求或调整原因")+button("确认分派","riskAssign",id,"primary")+'</details>':""));
 }
 const exchange=body=>teamRequest("fund-links",{...body,revision:team.revision});
 async function links(message=""){
  const {peers,items}=await exchange({action:"list"});
  const options=peers.map(p=>'<option>'+esc(p)+'</option>').join("");
  const funds=rows=>rows.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.基金名称)+'</option>').join("");
  const all=[...db.自管基金,...db.参股基金],linked=new Set(all.flatMap(f=>(db.notes[f.id]?.已投子基金信息||[]).map(n=>n.关联档案)));
  const now=new Date(),period=intakeCore.quarterCode(now.getFullYear()*4+Math.floor(now.getMonth()/3)-1);
  const list=table(["方向","机构","本地基金","授权范围","最近检查","操作"],items.map(x=>[
   x.direction,esc(x.peer),esc(x.name),esc([x.source,x.first+" 至 "+x.last,"估值",x.positions?"季度持仓":"",x.flows?"项目流水":""].filter(Boolean).join(" · "))+
   (x.direction==="授权"&&x.active?'<p>授权编号 <code>'+esc(x.id)+'</code></p>':""),
   esc([x.checked,x.result].filter(Boolean).join(" ")),(x.active?(x.direction==="接收"?button("立即同步","linkSync",x.id):"")+button("停用","linkStop",x.id):"已停用")+button("查看记录","linkHistory",x.id)]));
  modal("机构互联",(message?'<p role="status">'+esc(message)+'</p>':"")+
   (peers.length?'<label>合作机构 <select id="in-peer">'+options+'</select></label>'+
    '<details><summary>授权对方读取自管基金</summary><p>授权季度内，合作机构可读取经审核、与底稿一致的净资产、损益、收入及税费，包含后续入账的数据。附件与人员不共享。</p><label><input type="checkbox" id="in-sharePositions"> 同时授权读取经审核附送的季末直投持仓（企业名称、信用代码、累计投资金额、权益比例）</label><label><input type="checkbox" id="in-shareFlows"> 同时授权读取季度项目流水（企业、信用代码、日期、类型、金额）</label>'+
    '<div class="bar"><select aria-label="授权基金" id="in-grantFund">'+funds(db.自管基金)+'</select><label>起始季度<input id="in-first" value="'+period+'"></label><label>结束季度<input id="in-last" value="'+period+'"></label>'+button("生成授权编号","linkGrant")+'</div></details>'+
    '<details><summary>接收对方基金数据</summary><p>每小时检查一次。已审核数据写入本地待审核任务，已有填报不会被覆盖。</p><div class="bar"><label>授权编号<input id="in-remote"></label><label>本地下级基金<select id="in-localFund">'+funds(all.filter(f=>linked.has(f.id)))+'</select></label>'+button("核对来源并订阅","linkSubscribe")+'</div></details>':
    '<p>尚未配置合作机构。请由双方运维人员设置 YEDA_FUND_PEERS 后重启团队服务。</p>')+list);
 }
 async function linkAction(a,id){
  if(a==="links")return links();
  if(a==="linkHistory"){
   const {items}=await exchange({action:"history",id});
   return modal("机构互联记录",button("‹ 返回机构互联","links")+'<p>最近 200 条授权、读取和同步变更记录。停用后保留既有档案。</p>'+
    table(["时间","经办人或机构","操作"],items.map(x=>[esc(x.at),esc(x.actor),esc(x.event)])));
  }
  if(a==="linkStop"){
   if(!confirm("停用后将停止这条连接。已接收的记录会保留。"))return;
   await exchange({action:"stop",id});return links("已停用");
  }
  if(a==="linkSync"){
   const result=await exchange({action:"sync",id});
   await refreshTeam();return links(result.result);
  }
  const peer=val("peer");
  if(a==="linkGrant"){
   const flows=$("#in-shareFlows").checked,positions=$("#in-sharePositions").checked,fund=val("grantFund"),first=val("first"),last=val("last");
   if(!fund||!confirm("确认授权 "+peer+" 读取 "+$("#in-grantFund").selectedOptions[0].textContent+" "+first+" 至 "+last+" 的已审核估值指标"+(positions?"及季度持仓明细":"")+(flows?"及项目流水":"")+"？"))return;
   const result=await exchange({action:"grant",peer,fund,first,last,positions,flows});
   return links("请通过双方认可的渠道交付授权编号 "+result.id);
  }
  const remote=val("remote").trim(),fund=val("localFund");
  if(!fund)throw Error("请先建立下级基金关联");
  const name=$("#in-localFund").selectedOptions[0].textContent;
  const info=await exchange({action:"inspect",peer,remote});
  if(!confirm("来源 "+peer+" · "+info.source+"（"+info.first+" 至 "+info.last+"）"+"估值"+(info.positions?"及季度持仓明细":"")+(info.flows?"及项目流水":"")+"\n接收至 "+name+"\n确认基金对应并开启每小时同步？"))return;
  await exchange({action:"subscribe",peer,remote,fund,...info});return links("已订阅，可立即同步或等待下次检查。");
 }
 async function action(a,id,trigger){
  if(a==="recheck")return compareOriginal(id,trigger);
  if(["links","linkHistory","linkGrant","linkSubscribe","linkSync","linkStop"].includes(a))return linkAction(a,id);
  if(a==="resolve")return resolve(id);
  if(a==="riskAssign")return mutation({action:a,id,owner:val("owner"),due:val("deadline"),reason:val("instruction")});
  if(a==="riskApprove"&&!team){
   const x=cases().find(r=>r.id===id);
   if(x?.governance){
    const f=x.events.at(-1).files?.[0],original=f&&await fileStore("readonly",s=>s.get(f.id));
    if(!original||original.name!==f.name||original.size!==f.size||f.sha256&&await digestOriginal(original)!==f.sha256)throw Error("未找到对应的整改原件，请退回补正");
   }
  }
  if(a==="riskReturn"||a==="riskApprove")return mutation({action:a,id,reason:val("reason")});
  if(a==="riskSubmit"){
   const file=$("#riskFile").files[0],body={action:a,id,reason:val("reason"),evidence:val("proof")};
   if(!body.reason.trim()||!body.evidence.trim())throw Error("请填写整改措施和核验依据");
   if(!file)return mutation(body);
   const upload=await intakeCore.evidence(file);
   if(team)return mutation({...body,upload});
   const key=uid(),meta={id:key,name:file.name,size:file.size};
   if(cases().find(r=>r.id===id)?.governance){
    const signatures={png:"89504e470d0a1a0a",jpg:"ffd8ff",jpeg:"ffd8ff",pdf:"255044462d",xlsx:"504b0304"};
    const head=Array.from(new Uint8Array(await file.slice(0,8).arrayBuffer()),x=>x.toString(16).padStart(2,"0")).join("");
    if(!head.startsWith(signatures[file.name.split(".").at(-1).toLowerCase()]))throw Error("原件格式与扩展名不符");
    if(crypto.subtle)meta.sha256=await digestOriginal(file);
   }
   await fileStore("readwrite",s=>s.put(file,key));
   return mutation({...body,files:[meta]});
  }
  if(a==="plan"||a==="cycle")return plan(a==="cycle");
  if(a==="runs")return runs(id);
  if(["cyclePause","cycleResume","cycleTick"].includes(a))return mutation({action:a,id});
  if(a==="cycleCreate")return mutation({action:a,name:val("name"),first:val("first"),last:val("last"),days:+val("days"),lead:+val("lead"),repeat:+val("repeat"),owner:val("owner"),targets:Array.from(document.querySelectorAll(".in-list input:checked"),el=>el.value)});
  if(a==="create")return mutation({action:a,period:val("period").trim(),due:val("due"),targets:Array.from(document.querySelectorAll(".in-list input:checked"),el=>el.value)});
  const t=tasks().find(x=>x.id===id);if(!t)throw Error("任务不存在");
  const op=(text,key)=>button(text,key,id,"primary");
  const reason='<label>处理意见<textarea id="in-reason" maxlength="500"></textarea></label>';
  if(a==="view")return modal("任务详情",details(t)+(t.risk?button("查看风险处置","resolve",id):"")+(pending(t)&&writable()?button("取消本次任务","cancel",id):""));
  if(a==="review")return modal("审核报送",details(t)+positionReview.reviewNote(t)+indicatorDesk.review(t)+reason+button("退回修改","reject",id)+op("确认审核并入账","approve"));

  if(a==="extend"){
   const next=new Date(Date.parse(t.due)+86400000).toISOString().slice(0,10);
   return modal("延长填报期限",'<p>'+esc(t.name+" · "+t.period+" · "+t.status)+'</p><p>当前截止日 '+esc(t.due)+'。仅调整本期任务，原填报版本和催办记录保留。</p>'+
    '<label>新截止日<input id="in-due" type="date" required min="'+esc(next>day()?next:day())+'" data-prior="'+esc(t.due)+'"></label>'+
    '<label>延期依据<textarea id="in-reason" required maxlength="300" placeholder="请填写沟通结果或审批依据"></textarea></label>'+op("确认延期","extendFiling"));
  }
  if(a==="extendFiling")return mutation({action:a,id,due:val("due"),prior:$("#in-due").dataset.prior,reason:val("reason")});
  if(a==="reminder"){
   const message=t.name+"，"+t.period+" "+(t.status==="已退回"?"报送已退回，请补正":"经营数据待填报，请提交")+
    (late(t)?"。截止日 "+t.due+" 已过，请尽快处理。":"。请于 "+t.due+" 前完成。")+(t.reason?" 退回原因 · "+t.reason:"");
   return modal("催办记录",'<p>请在联系填报人后登记。系统不会代发消息。</p><textarea readonly>'+esc(message)+'</textarea>'+op("已催办，登记日期","remind"));
  }
  if(a==="link")return modal("外部填报授权",'<p>持链接者可查看本任务的填报内容并提交一次。重新生成后原链接失效。请通过可信渠道交给指定填报人。</p>'+button("撤销现有链接","revoke",id)+op("生成新链接","issue"));
  if(a==="issue"||a==="revoke"){
   const res=await teamRequest("intake",{action:a,id,revision:team.revision});
   return modal("外部填报授权",res.token?'<p>请复制保存，关闭后无法再次查看。跨设备访问需要可访问的团队服务地址。</p><textarea readonly>'+esc(location.origin+"/fill#"+res.token)+'</textarea>':"链接已撤销");
  }
  if(a==="form"){modal("填报 · "+t.period,'<p>'+esc(t.name)+' · 金额单位为人民币万元，人数单位为人</p>'+(t.reason?'<p>退回原因 · '+esc(t.reason)+'</p>':"")+indicatorDesk.inputs(t)+flowEditor(t)+positionReview.option(t)+'<label>本次原件（选填，PDF、XLSX、PNG、JPG，限 8 MB，重报请重新选择）<input id="intakeEvidence" type="file" accept=".pdf,.xlsx,.png,.jpg,.jpeg"></label>'+op("提交审核","submit"));
   intakeReader.mount($("#intakeEvidence"),t);return;
  }
  if(a==="submit"){
   const input=$("#intakeEvidence"),file=input.files[0],body={action:a,id,values:Object.fromEntries(new FormData($("#dialogForm")))};
   body.recognition=await intakeReader.capture(input);
   const flows=[...document.querySelectorAll("#in-flowRows [data-flow-row]")].map(row=>Object.fromEntries([...row.querySelectorAll("[data-f]")].map(el=>[el.dataset.f,el.value])));
   if(flows.length){intakeCore.projectFlows(db,t,flows,day());body.flows=flows}
   body.attachPositions=!!$("#in-positions")?.checked;
   if(body.attachPositions){
    body.positionState=$("#in-positions").dataset.state;
    body.positionReason=$("#in-position-note").value;
   }else if($("#in-position-note")?.value.trim())throw Error("请确认附送本期持仓，或清空内部持仓说明");
   intakeCore.taskValues(t,body.values);
   if(!file)return mutation(body);
   const upload=await intakeCore.evidence(file);
   if(!input.isConnected||input.files[0]!==file)throw Error("原件已更换，请重新提交");
   if(team)return mutation({...body,upload});
   const key=uid(),meta={id:key,name:file.name,size:file.size};
   if(body.recognition)meta.sha256=body.recognition.sha256;
   await fileStore("readwrite",s=>s.put(file,key));
   try{return await mutation({...body,files:[meta]})}
   catch(error){if(!db.settings.intake?.some(x=>x.files?.some(f=>f.id===key)))await fileStore("readwrite",s=>s.delete(key));throw error}
  }
  if(a==="approve"&&!team&&t.submissions?.at(-1)?.recognition){
   const trace=t.submissions.at(-1).recognition;
   const file=await fileStore("readonly",s=>s.get(trace.file));
   if(!file||await digestOriginal(file)!==trace.sha256)throw Error("报送原件缺失或已变化，请退回补正");
  }
  if(a==="cancel"&&!confirm("确认取消任务并使链接失效？"))return;
  return mutation({action:a,id,...(a==="approve"&&$("#pr-opinion")?{positionReview:$("#pr-opinion").value}:{}),...(a==="reject"?{reason:val("reason"),corrections:indicatorDesk.corrections()}:{})});
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="inbox-"]');if(!el||el.disabled)return;
  el.disabled=true;
  try{await action(el.dataset.a.slice(6),el.dataset.v,el)}catch(err){showFailure(err)}finally{el.disabled=false}
 });
 document.addEventListener("change",e=>{
  if(e.target.id==="risk-fund")navigate("投后管理",e.target.value,"组合风险");
 });
 return {taskActions,mine,openForm:id=>action("form",id),screen,mutation,register,resolve,cases,riskAction,portfolio};
})();
