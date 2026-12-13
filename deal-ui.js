"use strict";
const dealDesk=(()=>{
 const action=(label,cmd,id="",style="link")=>btn(label,"dl-"+cmd,id,style);
 const jump=(label,p,stage)=>btn(label,"cloudGo",JSON.stringify(["直投项目管理",p,"投资流程",stage,"pre"]),"link");
 const fmt=n=>Number(n).toLocaleString("zh-CN",{maximumFractionDigits:6});
 const option=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
 const pick=(key,label,options)=>'<label>'+esc(label)+'<select name="'+key+'" required><option value="">请选择</option>'+options+'</select></label>';
 const summary=items=>'<div class="dl-stats">'+items.map(([label,value])=>'<div>'+esc(label)+'<strong>'+esc(value)+'</strong></div>').join("")+'</div>';
 const phase="阶段回放";
 function playback(){
  const dates=detailMode.split("~"),start=dates[0]||"2023-01-01",end=dates[1]||day();
  const result=dealCore.replay(db,start,end,sub),stages=[...new Set([...flowOrder(),"已终止",...result.byStage.keys()])];
  const overview=dealCore.replay(db,start,end,"").rows;
  const stage=sub||"储备项目",groupRows=overview.filter(r=>r.visits.some(x=>x.stage===stage)),order=flowOrder();
  const advanced=groupRows.filter(r=>r.history.slice(r.history.findIndex(v=>v.stage===stage&&v.date>=start)+1).some(x=>order.indexOf(x.stage)>order.indexOf(stage)));
  const ratio=groupRows.length?(advanced.length*100/groupRows.length).toFixed(1)+"%":"—";
  const conversion=order.includes(stage)&&order.indexOf(stage)<order.length-1?'<div class="dl-vote">'+esc(stage)+'　进入 '+groupRows.length+' 个　截至期末曾进入后续阶段 '+advanced.length+' 个　转化率 <b>'+ratio+'</b>　期末终止 '+groupRows.filter(r=>r.endStage==="已终止").length+' 个</div>':"";
  const missing=db.直投项目管理.filter(x=>!dealCore.timeline(db,x).length).length;
  const filters='<div class="src-filters">'+[["",overview.length],...stages.map(k=>[k,result.byStage.get(k)||0])].map(([name,n])=>action((name||"全部")+" "+n,"filter",name,sub===name?"selected":"")).join("")+'</div>';
  const body=table(["项目","本期进入轨迹","首次进入所选阶段","期末阶段","操作"],result.rows.map(({p,visits,endStage})=>{
   const entered=visits.find(x=>!sub||x.stage===sub);
   return [jump(p.项目名称,p.id,endStage==="已终止"?(p.终止前状态||"储备项目"):endStage),'<div class="dl-path">'+visits.map(v=>esc(v.stage)).join(" → ")+'</div>',esc(entered.date),esc(endStage),action("查看历程","history",p.id)]
  }));
  return '<div class="sourcing dl-desk">'+action("← 返回直投项目管理","list")+'<div class="src-head"><div><h1>阶段回放</h1><p>按进入日期统计，跨阶段分别计数，同一项目重复进入同一阶段只计一次。</p></div></div>'+
   panel('<form id="dl-range"><label>起始日期 <input required type="date" name="start" value="'+esc(start)+'"></label><label>截至 <input required type="date" name="end" value="'+esc(end)+'"></label><button class="primary">回放</button></form>'+
    summary([["期间进入项目",overview.length],["首次进入储备",overview.filter(x=>x.history[0].date>=start&&x.history[0].stage==="储备项目").length],["期末已出资或退出",overview.filter(x=>["项目出资","部分退出","全部退出"].includes(x.endStage)).length],["期末已终止",overview.filter(x=>x.endStage==="已终止").length]])+
    (missing?'<p>'+missing+' 个项目缺少进入日期，未计入本期统计。</p>':"")+filters+conversion+body)+'</div>'
 }
 function pathFor(p,amount){
  if(!Number.isFinite(Number(amount))||Number(amount)<=0)return "请输入有效的拟投资金额";
  let rule;
  try{
   const row=db.notes[p.id]?.项目决策?.find(r=>["草稿","已退回"].includes(r.状态))||{};
   rule=approvalDesk.match("直投项目管理","项目决策",row,{...p,拟投资金额:amount})
  }catch(e){return esc(e.message)}
  if(!rule)return "未配置匹配路径，按项目审批设置办理";
  return (rule.branch?'<small>'+esc(approvalConditions.describe(rule.branch))+'</small>':"")+
   rule.nodes.map((x,i)=>'<span>'+esc((i+1)+" 级 · "+(x.mode==="all"?"会签":"或签")+" "+x.members.join("、"))+'</span>').join(" → ")
 }
 function decision(p){
  const versions=(db.notes.daily||[]).filter(j=>j.objectId===p.id&&j.module==="直投项目管理"&&j.sub==="项目决策");
  const rows=versions.map((j,i)=>["V"+(versions.length-i),esc(j.date),esc(j.name),esc(j.route?.observed?.拟投资金额?.value||j.submitted?.拟投资金额||"未留存"),esc(j.route?.nodes?.map(n=>n.members.join("、")).join(" → ")||"常规流程"),esc(j.stage),btn("查看议案","job",j.id,"link")]);
  return panel('<div class="bar"><h3>分层决策与议案版本</h3>'+action("阶段历程","history",p.id)+'</div>'+
   '<div class="dl-trial"><label>拟投资金额（万元）<input type="number" step="0.000001" min="0" id="dl-amount" value="'+esc(p.拟投资金额)+'"></label><div><small>路径试算 · 不修改档案</small><div id="dl-route">'+pathFor(p,p.拟投资金额)+'</div></div></div>'+
   (rows.length?table(["版本","提交时间","议案","拟投（万元）","审批路径","进度","操作"],rows):'<p>提交项目决策申请后，在此留存各次提交的议案和审核进度。</p>'),"dl-desk sourcing")
 }
 const review=r=>r.status==="待复核"&&(!team||["审批人","管理员"].includes(team.user.role)&&r.history.at(-1).actor!==actor());
 const canSubmit=r=>["待确权","已退回"].includes(r.status)&&r.owner===actor();
 function inbox(){
  return (db.settings.closings||[]).filter(x=>!x.void&&(review(x)||canSubmit(x))).map(x=>[x.due,review(x)?"确权复核":"交割确权",esc(db.直投项目管理.find(p=>p.id===x.project)?.项目名称+" · "+fmt(x.amount)+" 万元"),jump("办理",x.project,"项目出资")])
 }
 function closing(p){
  const rows=dealCore.entries(db,p),active=rows.filter(x=>!x.void),outstanding=active.filter(x=>x.status!=="已确权"),candidates=dealCore.candidates(db,p,day()),blockers=dealCore.blockers(db,p);
  const total=dealCore.total(db,p),sum=active.reduce((s,x)=>s+dealCore.cents(x.amount),0)/1e6;
  const tableRows=rows.map(x=>[esc(x.date),esc(x.fundName)+'<small>'+esc(x.reference)+'</small>',fmt(x.amount),esc(x.contractName),esc(x.owner)+'<small>'+esc(x.due)+'</small>','<span class="src-state" data-status="'+(x.status==="已确权"?"已入选":"待查重")+'">'+esc(x.status)+'</span>',action("查看","detail",x.id)+(canSubmit(x)?action("提交确权","proof",x.id):review(x)?action("复核","review",x.id):"")]);
  const checks=[...blockers.map(x=>"待验收 · "+x.title),...(!db.notes[p.id]?.协议签订?.some(x=>x.状态==="审批通过")?["请先审批投资协议"]:[]),...(!db.notes[p.id]?.项目出资?.some(x=>x.状态==="审批通过")?["出资申请尚未通过审批"]:[])];
  if(!dealCore.cents(total)&&!candidates.length&&!active.length)checks.push("暂无可关联的基金注资缴款回单");
  if(dealCore.cents(total)!==dealCore.cents(p.累计出资金额))checks.push("有效出资流水与项目档案金额不一致，请核对存量明细");
  return panel('<div class="bar"><h3>交割与确权</h3><div>'+jump("投资协议",p.id,"协议签订")+jump("决议条件",p.id,"项目决策")+(writable()&&candidates.length?action("关联回单","attach","","primary"):"")+'</div></div>'+
   summary([["有效出资（万元）",fmt(total)],["已关联回单（万元）",fmt(sum)],["待关联回单",candidates.length+" 笔"],["尚未确权",outstanding.length+" 笔"]])+
   (checks.length?'<div class="dl-watch">'+checks.map(esc).join("　·　")+'</div>':"")+
   (tableRows.length?table(["付款日期","出资基金 / 回单","金额（万元）","投资协议","跟进人 / 截止","确权进度","操作"],tableRows):"")+
   (candidates.length?'<details open><summary>待关联基金付款 · '+candidates.length+' 笔</summary>'+table(["回单编号","付款日","金额（万元）"],candidates.map(r=>[esc(r.reference),esc(r.date),fmt(r.amount)]))+'</details>':"")+
   '<p>关联已核销的基金回单，优先匹配项目已有的同日同额流水。确权复核仅登记证明，持股比例以基金权益登记为准。</p>',"dl-desk sourcing")
 }
 function details(x){
  const labels={dealAttach:"关联回单",dealProof:"提交证明",dealApprove:"复核通过",dealReturn:"退回",dealUndo:"解除关联"};
  return '<div class="src-summary">'+esc(x.contractName+" · "+x.reference+" · "+fmt(x.amount)+" 万元")+'</div>'+x.history.map(h=>'<div><b>'+esc(labels[h.action]+"　"+h.actor+" · "+h.date)+'</b><p>'+esc(h.note)+'</p>'+(h.file?esc("确权日 "+h.effective)+"　"+btn(h.name,"download",h.file,"link"):"")+'</div>').join("")
 }
 function form(label,cmd,body,x){
  modal(label,'<div class="src-form">'+body+'<label>办理依据<textarea name="reason" required maxlength="600"></textarea></label><div>'+(cmd==="review"?'<button value="dealReturn">退回补证</button> ':"")+'<button class="primary" value="'+esc(cmd==="review"?"dealApprove":cmd)+'">'+label+'</button></div></div>');
  const f=$("#dialogForm");f.dataset.deal=x?.id||"";f.dataset.project=rid
 }
 function flowOptions(){
  const p=record(),r=dealCore.candidates(db,p,day()).find(x=>x.id===$("#dl-receipt select").value),links=dealCore.active(db,p);
  const matches=r?dealCore.flows(db,p).filter(x=>x.费用发生时间===r.date&&dealCore.cents(r.amount)===dealCore.cents(x["费用金额（万元）"])&&!links.some(l=>l.flow===x.id)):[];
  $("#dl-flow").innerHTML=!r?"":matches.length?pick("flow","匹配已有项目流水",matches.map(x=>option(x.id,x.费用发生时间+" · "+x["费用金额（万元）"]+" 万元 · "+(x.备注||x.id))).join("")):"将按此回单生成一笔项目出资流水。"
 }
 async function open(cmd,id){
  if(cmd==="list")return navigate("直投项目管理");
  if(cmd==="play")return navigate("直投项目管理","",phase);
  if(cmd==="filter")return navigate("直投项目管理","",phase,id,detailMode||"2023-01-01~"+day());
  if(cmd==="backfill"){
   const project=db.直投项目管理.find(p=>p.id===id),trail=dealCore.timeline(db,project);
   const choices=trail.length?[...flowOrder(),"已终止"].filter(s=>s!==trail[0].stage):[project.项目状态];
   form("补录阶段","dealHistory",'<p>'+esc(project.项目名称)+' · '+(trail.length?"仅可补录 "+esc(trail[0].date)+" 之前的阶段":"先登记当前阶段的进入日期，再按倒序补录")+'</p>'+pick("stage","阶段",choices.map(s=>option(s,s)).join(""))+'<label>进入日期<input name="date" type="date" required max="'+day()+'"></label>');
   $("#dialogForm").dataset.project=id;return
  }
  if(cmd==="history"){
   const project=db.直投项目管理.find(p=>p.id===id),history=dealCore.timeline(db,project);
   return modal(project.项目名称+" · 阶段历程",(writable()?action("补录阶段","backfill",id):"")+(history.length?table(["进入日期","原阶段","进入阶段","经办人","依据"],history.map(x=>[esc(x.date),esc(x.from||"—"),esc(x.stage),esc(x.by),esc(x.reason||"阶段变更")])):"暂无已记录的阶段变化"))
  }
  const p=record(),x=dealCore.entries(db,p).find(t=>t.id===id);
  if(cmd==="attach"){
   const people=team?await teamRequest("colleagues"):[actor()];
   const rec=dealCore.candidates(db,p,day()).map(t=>option(t.id,[t.date,t.reference,fmt(t.amount)+" 万元"].join(" · "))).join("");
   if(p.id!==rid)return;
   return form("关联回单","dealAttach",pick("contract","已审批协议",(db.notes[p.id]?.协议签订||[]).filter(x=>x.状态==="审批通过").map(x=>option(x.id,x.合同名称)).join(""))+'<div id="dl-receipt">'+pick("receipt","基金付款回单",rec)+'</div><div id="dl-flow"></div>'+pick("owner","确权跟进人",people.map(n=>option(n,n)).join(""))+'<label>确权截止日<input name="due" type="date" required></label>')
  }
  if(!x)throw Error("找不到该笔交割");
  if(cmd==="detail")return modal("交割记录",'<div class="src-form">'+details(x)+(writable()&&["待确权","已退回"].includes(x.status)?action("解除关联","undo",id):"")+'</div>');
  if(cmd==="undo")return form("确认解除关联","dealUndo",details(x)+'<p>保留基金回单及办理历史。'+(x.created?"撤销本次生成的项目流水并重算金额。":"保留原有项目流水。")+'</p>',x);
  if(cmd==="proof")return form("提交确权","dealProof",details(x)+'<label>确权日期<input type="date" name="date" required min="'+x.date+'" max="'+day()+'"></label>'+pick("file","本项目确权原件",(db.notes[p.id]?.文档资料||[]).map(d=>option(d.id,d.文件名称)).join("")),x);
  if(cmd==="review")return form("复核通过","review",details(x),x)
 }
 document.addEventListener("click",e=>{
  const b=e.target.closest('[data-a^="dl-"]');if(!b)return;
  e.stopImmediatePropagation();open(b.dataset.a.slice(3),b.dataset.v).catch(showFailure)
 },true);
 document.addEventListener("input",e=>{if(e.target.id==="dl-amount")$("#dl-route").innerHTML=pathFor(record(),e.target.value)});
 document.addEventListener("change",e=>{if(e.target.closest("#dl-receipt"))flowOptions()});
 document.addEventListener("submit",async e=>{
  const f=e.target;
  if(f.id!=="dl-range"&&f.dataset.deal===undefined)return;
  e.preventDefault();e.stopImmediatePropagation();
  const body=Object.fromEntries(new FormData(f));
  if(f.id==="dl-range"){
   if(body.start>body.end)return notice("起始日期不能晚于截至日期");
   return navigate("直投项目管理","",phase,"",body.start+"~"+body.end)
  }
  if(f.dataset.lock||!e.submitter)return;
  f.dataset.lock="1";
  try{
   const action=e.submitter.value;
   if(action==="dealProof"&&!team&&!(await fileStore("readonly",s=>s.get(body.file)))?.size)throw Error("无法读取确权原件");
   await intakeDesk.mutation({...body,action,id:f.dataset.deal,project:f.dataset.project})
  }catch(err){showFailure(err)}finally{delete f.dataset.lock}
 },true);
 return {playback,decision,closing,inbox,button:()=>action(phase,"play","","")}
})();
