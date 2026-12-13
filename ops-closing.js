"use strict";
// A review belongs to a specific quarter, correction round, subject and source values.
const opsClosing=(()=>{
 const {btnOp:b,open,jump,panelOf:card,note,metrics,badge,form,num,M}=ops;
 const time=()=>new Date().toLocaleString("sv-SE",{hour12:false});
 const version=c=>c.s.closed[c.q]?.version||1;
 const stamp=()=>localStorage.getItem(storage);
 let seen,stale=false;
 window.addEventListener("storage",e=>{if(e.key===storage||e.key===null)stale=true});
 function coverage(scope){
  return '<p>底层企业按季末持仓归并，'+scope.ready.length+' / '+scope.firms.length+' 家报表齐备。本年累计营业收入 '+num(scope.sales)+' 万元，净利润 '+num(scope.profit)+' 万元。按企业全额统计，不折算基金权益。缺报或存在冲突的企业不计入合计。</p>';
 }
 function basis(c,z,type,id,entry){
  const subject=c.xs.find(x=>x.p.id===id),f=c.a.rows.find(x=>x.f.id===id);
  const n=db.notes[id]||{};
  switch(type){
   case "报送":case "财报":
    return [entry?.matches.map(t=>[t.id,t.status,t.due,t.values]),entry?.records??n.财务情况?.filter(x=>x.报表类型==="季度报表"&&quarterly.index(x.年度+"年"+x.期间)===c.idx)];
   case "异常变动":return [subject?.sales,ops.get("goal",id+c.q).sales];
   case "估值":return [ops.get("valuation",id+c.q),subject?.values[0],f?.close];
   case "抵销":return z.pending.map(t=>[t.f.id,t.x.id,t.x.发生时间,t.x.往来单位,t.x.业务类型,t.cash]);
   case "流水":case "跨表复核":case "收益":case "勾稽":
    return [f?.capital,f?.paid,f?.close,f?.delta,f?.gap,z.flows.filter(t=>t.f.id===id).map(t=>[t.x.id,t.x.发生时间,t.cash,t.x.类型,t.x.业务类型])];
   case "档案":return subject?.p.统一社会信用代码||[f?.f.基金认缴规模,f?.f.基金实缴规模,f?.f.已投资金额];
   default:return f?.graph.rows.map(x=>[x.t?.id,x.share,x.amount,x.warning]);
  }
 }
 function ledger(c,findings,scope,z){
  const entries=[...scope.firms,...scope.funds],ordinals=new Map();
  return findings.map(([type,name,msg,id])=>{
   const item=entries.find(x=>x.projects.some(p=>p.id===id));
   const ref=JSON.stringify([c.q,version(c),type,id,msg,JSON.stringify(basis(c,z,type,id,item))]);
   const n=ordinals.get(ref)||0;ordinals.set(ref,n+1);
   const key=ref+"#"+n,record=ops.get("closeReview",key);
   const parent=item?.paths[0]?.chain[0];
   return {key,type,name,msg,id,parent:parent?.id||"",status:"待核对",events:[],...record};
  });
 }
 function section(rows){
  if(!rows.length)return "<p>本次检查未发现异常，仍须复核原件。</p>";
  return table(["类型","主体","复核事项","结论","依据与说明"],rows.map(x=>[x.type,x.name,x.msg,x.status,[x.evidence,x.decision].filter(Boolean).join(" · ")||"待复核"].map(esc)));
 }
 function route(c,x){
  const f=c.fs.find(f=>f.id===x.id),p=c.ps.find(p=>p.id===x.id);
  const root=c.fs.find(f=>f.id===x.parent);
  const pageFor=f=>db.自管基金.includes(f)?"自管基金":"参股基金";
  if(["财报","报送"].includes(x.type)){
   if(root)return jump("跟进报送",pageFor(root),root.id,"季度跟踪",p?"企业报送":"子基金报送",c.q+"~待跟进");
   if(p)return jump("查财报","直投项目管理",p.id,"财务情况","财务情况","post");
  }
  if(x.type==="抵销")return open("查流水","合并抵销","",c.q);
  if(x.type==="估值")return open("查估值","估值管理",f?"基金净资产":"",c.q);
  if(x.type==="异常变动")return open("查预测","投决复盘","",c.q);
  if(x.type==="穿透"&&f)return jump("查路径","数据穿透",f.id,"投资路径",c.cut);
  if(x.type==="自有权益")return jump("查权益","数据穿透","","集团自有权益",c.cut);
  if(f&&["收益","勾稽","跨表复核"].includes(x.type))return jump("查季报","投资报告",f.id,quarterly.title,c.q);
  if(f&&x.type==="流水")return jump("查流水",pageFor(f),f.id,"运营管理","现金流");
  if(f||p)return jump("查档案",p?"直投项目管理":pageFor(f),x.id);
  return jump("查组合","驾驶舱","","集团领导","",c.q);
 }
 const pending=x=>["跟进中","待复核","已退回"].includes(x.status);
 const overdue=x=>pending(x)&&x.due<day();
 function details(x){
  return '<strong>'+esc(x.name)+'</strong>'+note(esc(x.type+" · "+x.msg))+
   (x.owner?note(esc(x.owner+" · 限期 "+x.due)):"")+
   (x.events.length?table(["时间","经办人","操作","记录"],x.events.map(e=>[e.time,e.by,e.action,e.note].map(esc))):"");
 }
 function diffs(frozen,live){
  if(!frozen?.model)return [];
  const old=frozen.model.blocks;
  const changed=Object.keys(live.blocks).filter(k=>k!=="质量检查"&&live.blocks[k]!==old[k]);
  const sources=report=>JSON.stringify([report.issues,report.qualityNote,report.ledger?.map(x=>x.key.replace(/^\["[^"]+",\d+,/,""))]);
  if(sources(frozen.model)!==sources(live))changed.push("质量检查");
  return changed;
 }
 function filingStatus(c,m,live){
  const frozen=c.s.closed[c.q],changes=diffs(frozen,live);
  if(!frozen?.locked)return note("本期尚未关账，当前为内部草稿。"+open("前往关账","季度关账","",c.q));
  return note("已采用第 "+version(c)+" 版关账底稿。"+(changes.length?"当前台账已有变化，涉及"+esc(changes.join("、"))+"。请核对更正范围。":"")+open("查看关账依据","季度关账","",c.q));
 }
 function view(c,m){
  seen=stamp();
  const lock=c.s.closed[c.q],frozen=lock?.locked,changed=diffs(lock,m);
  const rows=frozen&&lock.model.ledger?lock.model.ledger:m.ledger;
  const pendingRows=rows.filter(pending),waiting=rows.filter(x=>x.status==="待核对");
  const filters={全部:rows,待核对:waiting,跟进中:rows.filter(x=>["跟进中","已退回"].includes(x.status)),待复核:rows.filter(x=>x.status==="待复核"),逾期:rows.filter(overdue),已复核:rows.filter(x=>["已复核","集中复核"].includes(x.status))};
  const selected=Object.hasOwn(filters,sub)?sub:"全部";
  const items=filters[selected];
  const bar='<div class="oc-filters">'+Object.entries(filters).map(([k,v])=>b(k+" "+v.length,"focus",k,selected===k?"active":"")).join("")+'</div>';
  const controls=x=>{
   const i=rows.indexOf(x);
   let out=route(c,x);
   if(!frozen&&x.type!=="汇总"){
    if(x.status==="待核对")out+=b("交办","issue-assign",i,"link")+b("说明","issue-note",i,"link");
    if(["跟进中","已退回"].includes(x.status))out+=b("提交依据","issue-note",i,"link")+b("改派","issue-assign",i,"link");
    if(x.status==="待复核")out+=b("复核","issue-decide",i,"link");
   }
   if(x.events.length)out+=b("记录","issue-log",i,"link");
   return out;
  };
  const grid=items.length?table(["主体与类型","核对事项","负责人 / 期限","进度","操作"],items.map(x=>[
   '<b>'+esc(x.name)+'</b><small>'+esc(x.type)+'</small>',esc(x.msg),esc(x.owner||"—")+(x.due?'<small>'+esc(x.due)+'</small>':""),badge(x.status+(overdue(x)?" · 逾期":""),pending(x)||x.status==="待核对"),controls(x)])):note(rows.length?"当前筛选没有匹配事项。":"检查通过。");
  const past=ops.list("closeReview").filter(x=>x.q===c.q&&!m.ledger.some(r=>r.key===x.id));
  const history=past.length?'<details class="oc-history"><summary>已变更的底稿与往期复核记录 · '+past.length+'</summary>'+past.map(x=>'<details><summary>'+esc("第 "+x.version+" 版 · "+x.name+" · "+x.status)+'</summary>'+details(x)+'</details>').join("")+'</details>':"";
  const versions=ops.list("closedPeriod").filter(r=>r.q===c.q).sort((a,b)=>b.version-a.version);
  return metrics([["报送期间",c.q,"第 "+version(c)+" 版 · "+(frozen?"已锁定":"编制中")],["质量提示",rows.length+" 项","未处理 "+waiting.length+" 项"],["处理中",pendingRows.length+" 项","逾期 "+filters.逾期.length+" 项"],["底稿状态",changed.length?"已有变化":frozen?"已封存":"待复核",frozen?"采用关账快照":"按当前台账检查"]])+
   card("季度关账检查",(lock?note(esc([lock.by,lock.time,lock.reason].join(" · "))):"")+
    (frozen?filingStatus(c,lock.model,m):note("先核对原始档案。已交办或退回的事项需完成复核，来源数据修正后重新检查。其余提示可在关账时集中说明。"))+
    '<div class="oc-list">'+bar+grid+'</div>'+history+versionTable(c,versions,lock,m),
    jump("查看数据质量","驾驶舱","","数据质量","",c.q)+(frozen?open("监管报送","监管报送","",c.q):"")+b(frozen?"更正解锁":"复核关账","close","","primary"));
 }
 function versionTable(c,versions,lock,m){
  const different=diffs(lock,m).length;
  if(!versions.length&&!different)return "";
  const all=different?[{...lock,id:"active"},...versions]:versions;
  return '<div class="oc-versions"><h3>关账版本对照</h3>'+note("按当次封存口径对照当前台账。已签批的报送原件请在监管报送的历史归档中下载。")+
   table(["版本","封存时间","经办人","复核说明","更正原因","操作"],all.map(v=>[
    "第 "+esc(v.version||1)+" 版",esc(v.time),esc(v.by),esc(v.reason),esc(v.correction||"当前锁定版"),b("对照台账","issue-compare",v.id,"link")
   ]))+'</div>';
 }
 function compare(c,m,id){
  const v=id==="active"?c.s.closed[c.q]:ops.get("closedPeriod",id);
  if(!v?.model||id!=="active"&&v.q!==c.q)throw Error("未找到本期关账版本");
  const changed=diffs(v,m),prior=v.model.figures;
  const numbers=prior?table(["指标","封存值","台账值","变化"],Object.entries(m.figures).map(([k,val])=>{
   const prev=prior[k],diff=val==null||prev==null?null:val-prev;
   return [esc(k),num(prev),num(val),diff==null?"无法比较":diff===0?"持平":(diff>0?"+":"")+num(diff)];
  })):note("该历史版本没有独立指标记录。");
  modal("第 "+esc(v.version||1)+" 版与当前台账 · "+c.q,note("封存于 "+esc(v.time)+" · "+esc(v.by))+numbers+
   note(changed.length?"变动章节 · "+esc(changed.join("、")):"各章节与封存内容一致。")+
   '<details><summary>当次复核事项</summary>'+v.model.blocks.质量检查+'</details>');
 }
 function checkSource(){
  if(stale||stamp()!==seen)throw Error("原始业务档案已在其他窗口更新，请刷新后重新核对");
 }
 function writeReview(c,x,label,values,comment){
  checkSource();
  const trail={action:label,note:comment,by:actor(),time:time()};
  const next={q:c.q,version:version(c),name:x.name,type:x.type,msg:x.msg,owner:x.owner,due:x.due,evidence:x.evidence,...values,events:[...x.events,trail]};
  ops.save([c.q,x.name,label].join(" · "),x.status,trail,s=>(s.records.closeReview??={})[x.key]=next);
 }
 function action(c,m,a,id){
  if(c.tab!=="季度关账"||!m)return false;
  const old=c.s.closed[c.q],lock=!old?.locked,ver=version(c);
  const x=(old?.locked&&old.model.ledger||m.ledger)[+id];
  if(a==="issue-compare"){compare(c,m,id);return true}
  if(a==="issue-log"&&x){modal("复核记录",details(x));return true}
  if(!lock&&a!=="close")throw Error("已关账，请先发起更正");
  checkSource();
  if(a==="close"){
   if(lock&&c.a.nav==null)throw Error("无法确认净资产，暂停关账");
   const unfinished=m.ledger.filter(pending),batch=m.ledger.filter(r=>r.status==="待核对");
   if(lock&&unfinished.length){
    modal("仍有 "+unfinished.length+" 项未完成复核",note("请先核对以下事项。已修正的数据会从本期清单移出，原处理记录保留。")+table(["主体","问题","进度"],unfinished.map(r=>[r.name,r.msg,r.status].map(esc))));
    return true;
   }
   form(lock?"关账复核":"更正解锁",[["reason",lock?"复核结论及提示处理说明":"更正原因"]],{},v=>{
    checkSource();
    const seal={...v,by:actor(),time:time(),locked:lock,version:lock?ver:ver+1};
    ops.save((lock?"关账 ":"更正 ")+c.q,old?.time,seal,s=>{
     if(lock){
      const rows=m.ledger.map(r=>r.status!=="待核对"?r:{...r,status:"集中复核",decision:v.reason,events:[{action:"集中复核",by:seal.by,time:seal.time,note:v.reason}]});
      const model={...m,ledger:rows,seal,blocks:{...m.blocks,质量检查:section(rows)+m.qualityNote}};
      s.closed[c.q]={...seal,model};
     }else{
      for(const row of old.model.ledger||[])if(row.status==="集中复核"){
       (s.records.closeReview??={})[row.key]={q:c.q,version:ver,type:row.type,name:row.name,status:row.status,msg:row.msg,events:row.events};
      }
      (s.records.closedPeriod??={})[c.q+"-"+ver]={...old,version:ver,q:c.q,correction:v.reason};
      s.closed[c.q]=seal;
      for(const k of Object.keys(s.records.filing||{}))if(k.endsWith(c.q))s.records.filing[k]={status:"需重报",comment:"期间已更正，原件见历史归档"};
     }
    });
   },lock?note("将按第 "+ver+" 版封存报告底稿。以下 "+batch.length+" 项采用本次集中说明。原始台账可继续更新。")+(batch.length?table(["主体","核对事项"],batch.map(r=>[esc(r.name),esc(r.msg)])):""):note("更正后须重新复核。待审稿作废，已归档原件和复核记录保留。"),lock?"确认关账":"确认解锁");
   return true;
  }
  if(!x||x.type==="汇总")throw Error("请刷新后重新核对");
  if(a==="issue-assign"&&["待核对","跟进中","已退回"].includes(x.status)){
   form("交办核对事项",[["owner","责任人"],["due","办理期限","date"],["request","核对要求"]],{owner:x.owner||"",due:x.due||new Date(Date.parse(day())+7*86400000).toISOString().slice(0,10)},v=>{
    if(v.due<day())throw Error("办理期限不能早于今天");
    writeReview(c,x,x.owner?"改派":"交办",{...v,status:"跟进中"},[v.owner,v.due,v.request].join(" · "));
   },details(x)+note("仅记录本机演示待办，不发送外部消息。"),"确认交办");
  }else if(a==="issue-note"&&["待核对","跟进中","已退回"].includes(x.status)){
   form("提交核对依据",[["evidence","依据、核对结果及影响说明"]],{evidence:x.evidence||""},v=>writeReview(c,x,"提交依据",{owner:x.owner||actor(),status:"待复核",...v},v.evidence),details(x),"提交复核");
  }else if(a==="issue-decide"&&x.status==="待复核"){
   form("复核核对结果",[["status","模拟复核结论",["已复核","已退回"]],["decision","复核意见"]],{},v=>writeReview(c,x,v.status,v,v.decision),details(x),"确认复核");
  }else throw Error("该事项已变化，请重新核对");
  return true;
 }
 return {ledger,coverage,section,view,filingStatus,action};
})();
