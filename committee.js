"use strict";
const committee=(()=>{
 const dimensions=[["产业契合",25],["团队能力",20],["技术壁垒",20],["财务质量",20],["退出可行性",15]];
 const normalize=v=>String(v||"").normalize("NFKC").replace(/[\s·，,。-]/g,"").toLowerCase();
 function duplicates(db,p){
  const code=normalize(p.统一社会信用代码),company=normalize(p.企业全称),title=normalize(p.项目名称);
  return db.直投项目管理.filter(r=>r.id!==p.id&&(code&&normalize(r.统一社会信用代码)===code||company&&normalize(r.企业全称)===company||title&&normalize(r.项目名称)===title));
 }
 function parse(text){
  const result={};
  for(const [field,aliases] of Object.entries({企业全称:"公司名称|企业全称|企业名称",项目名称:"项目名称",主营业务:"主营业务|核心业务",投资轮次:"投资轮次|融资轮次",拟投资金额:"拟投资金额|计划投资金额",投前估值:"投前估值",投后估值:"投后估值",统一社会信用代码:"统一社会信用代码"})){
   const m=text.match(new RegExp("(?:^|[\\n\\r；;])\\s*(?:"+aliases+")\\s*[：:]\\s*([^\\n\\r；;]{1,240})"));
   if(!m)continue;
   if(/金额|估值/.test(field)){
    const a=m[1].trim().replace(/[,，]/g,"").match(/^(\d+(?:\.\d+)?)\s*(亿元|万元|元)$/);
    if(a&&Number.isFinite(+a[1]))result[field]=String(+a[1]*({"亿元":1e4,"万元":1,"元":.0001}[a[2]]));
   }else result[field]=m[1].trim();
  }
  return result;
 }
 function score(values){
  if(!Array.isArray(values)||values.length!==dimensions.length||!values.every(n=>Number.isInteger(n)&&n>=0&&n<=100))throw Error("请为每项填写 0 至 100 的整数评分");
  return values.reduce((s,n,i)=>s+n*dimensions[i][1],0)/100;
 }
 const areas=["业务","财务","法律","技术","团队","合规"];
 const checklist=["核实核心客户、收入来源与重大合同","核对财报、银行流水及债务","核对股权沿革、诉讼与权利限制","核验核心技术、知识产权及授权","访谈核心团队并核实关联关系","核验经营资质及监管事项"];
 const items=(db,project)=>(db.settings.diligence||[]).filter(t=>t.project===project);
 function brief(db,project){
  return items(db,project).map(t=>{
   const s=t.history.filter(h=>h.action==="ddSubmit").at(-1);
   const trail=t.history.filter(h=>["ddSubmit","ddReturn","ddApprove"].includes(h.action)).map(h=>({...h}));
   const pending=t.status!=="已复核"&&trail.some(h=>h.action==="ddReturn");
   return {trail,pending,project:t.project,area:t.area,title:t.title,owner:t.owner,due:t.due,status:t.status,level:s?.level||"",finding:s?.finding||"",basis:s?.basis||"",file:s?.fileName||"",review:t.history.slice(t.history.lastIndexOf(s)+1).find(h=>["ddApprove","ddReturn"].includes(h.action))?.comment||""};
  });
 }
 const attention=t=>t.status!=="已复核"||t.level==="高风险";
 function diligence(db,b,user,today,id){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const clean=(s,msg,max=1000)=>{check(typeof s==="string"&&s.trim()&&s.trim().length<=max,msg);return s.trim()};
  const who=user.name,all=db.settings.diligence??=[],writer=["管理员","经办人"].includes(user.role);
  const existing=all.find(x=>x.id===b.id);
  const project=b.action==="ddCreate"?b.project:existing?.project;
  const p=db.直投项目管理.find(x=>x.id===project);
  check(p,"未找到尽调项目");
  const event={date:today,actor:who,action:b.action};
  const validate=(owner,due)=>{
   check(user.local?owner===who:user.people?.includes(owner),"请选择有效的团队成员");
   check(/^20\d\d-\d\d-\d\d$/.test(due)&&Number.isFinite(Date.parse(due))&&new Date(due).toISOString().slice(0,10)===due&&due>=today,"请核对尽调截止日");
  };
  if(b.action==="ddCreate"){
   check(writer,"无权分配尽调");
   check(Array.isArray(b.tasks)&&b.tasks.length&&b.tasks.length<=20,"请提供 1 至 20 项核查任务");
   const titles=new Set(items(db,project).filter(t=>t.status!=="已复核").map(t=>t.area+"|"+t.title));
   const tasks=b.tasks.map(({area,title,owner,due},i)=>{
    check(areas.includes(area),"尽调类别无效");
    validate(owner,due);
    title=clean(title,"请核对任务标题",160);
    check(!titles.has(area+"|"+title),"存在重复的未完成任务");
    titles.add(area+"|"+title);
    return {id:id+"-"+i,area,title,owner,due,project,status:"待核查",history:[{...event,owner,due}]};
   });
   all.unshift(...tasks);
  }else{
   const t=existing;
   check(t,"尽调任务不存在");
   if(b.action==="ddAssign"){
    check(writer&&["待核查","已退回"].includes(t.status),"当前任务不能转派");
    validate(b.owner,b.due);
    event.comment=clean(b.comment,"请填写调整原因");
    event.owner=t.owner=b.owner;event.due=t.due=b.due;
   }else if(b.action==="ddSubmit"){
    check(t.owner===who&&["待核查","已退回"].includes(t.status),"仅负责人可提交待核查或退回的任务");
    check(["未见异常","需关注","高风险"].includes(b.level),"请标注核查结果");
    event.level=b.level;
    event.finding=clean(b.finding,"请填写核查结论");
    if(t.status==="已退回")event.reply=clean(b.reply??b.finding,"请回复退回意见");
    event.basis=clean(b.basis,"请填写核查依据");
    if(b.file){
     const docs=(db.notes[project]?.文档资料||[]).filter(r=>r.id===b.file&&r.文件名称);
     check(docs.length===1,"只能选择本项目的有效归档材料");
     event.file=b.file;event.fileName=docs[0].文件名称;
    }
    t.status="待复核";
   }else{
    check(["ddApprove","ddReturn"].includes(b.action)&&t.status==="待复核","当前状态不可复核");
    check(["管理员","审批人"].includes(user.role)&&(user.local||who!==t.owner),"须由其他审批成员复核");
    const prior=t.history.at(-1);
    if(b.action==="ddApprove"&&prior.file)check((db.notes[project]?.文档资料||[]).some(r=>r.id===prior.file&&r.文件名称===prior.fileName),"关联材料已变化，请退回重新提交");
    event.comment=clean(b.comment,"请填写复核意见");
    if(user.local)event.actor="模拟复核员";
    t.status=b.action==="ddApprove"?"已复核":"已退回";
   }
   t.history.push(event);
  }
  const n=db.notes[project]??={};
  (n.变更记录??=[]).unshift({操作:"项目尽调 · "+(existing?existing.title+" · "+existing.status:"新增 "+b.tasks.length+" 项"),填写人:event.actor,填写时间:today});
 }
 const conditionTypes=["签约前提","出资前提","交割事项","投后承诺","其他事项"];
 const validDate=v=>typeof v==="string"&&/^20\d\d-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 function conditions(m){
  return [...(m.conditions||[]),...(m.followups||[])].map(c=>{
   const log=(m.execution||[]).filter(e=>e.condition===c.id);
   const owner=log.filter(e=>e.action==="resAssign").at(-1)?.owner||c.owner;
   const last=log.at(-1);
   const status=m.status!=="已通过"?(m.status==="表决中"?"待表决":"未生效"):({resSubmit:"待验收",resReturn:"已退回",resAccept:"已验收"})[last?.action]||"待执行";
   return {...c,originalOwner:c.owner,owner,status,log};
  });
 }
 function resolutionTasks(db,project){
  return (db.settings.committees||[]).filter(m=>m.status==="已通过"&&(!project||m.project===project)).flatMap(m=>conditions(m).map(t=>({...t,meeting:m.id,project:m.project,subject:m.subject})));
 }
 function parseConditions(rows,min,user,id,existing=[]){
  if(!Array.isArray(rows)||rows.length>20)throw Error("一次最多登记 20 项执行条件");
  const seen=new Set(existing.map(x=>normalize(x.title)));
  return rows.map((r,i)=>{
   const title=typeof r.title==="string"?r.title.trim():"";
   if(!conditionTypes.includes(r.kind)||!normalize(title)||title.length>300||seen.has(normalize(title)))throw Error("请核对执行事项类型和内容，不可重复");
   if(!validDate(r.due)||r.due<min)throw Error("截止日不能早于会议日或登记日");
   if(!(user.local?r.owner===user.name:user.people?.includes(r.owner)))throw Error("请选择有效的执行负责人");
   seen.add(normalize(title));
   return {id:id+"-"+i,kind:r.kind,title,due:r.due,owner:r.owner};
  });
 }
 function executeResolution(db,m,b,user,today,id){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const required=(v,msg)=>{check(typeof v==="string"&&v.trim()&&v.trim().length<=1200,msg);return v.trim()};
  check(m?.status==="已通过","仅已通过决议可以跟踪执行");
  const writer=["管理员","经办人"].includes(user.role);
  const who=user.name,all=conditions(m);
  let label="",by=who;
  if(b.action==="resAdd"){
   check(writer,"无权补充执行事项");
   const [row]=parseConditions([b.task],today,user,id,all);
   const reason=required(b.comment,"请说明会后补录依据");
   (m.followups??=[]).push({...row,reason,added:today,by:who});
   label="会后补录 · "+row.title;
  }else{
   const t=all.find(x=>x.id===b.condition);
   check(t&&t.status!=="已验收","事项不存在或已验收");
   const event={id,condition:t.id,actor:who,action:b.action,date:today,comment:required(b.comment,"请填写处理意见或执行结果")};
   const fileOk=(file,name)=>file&&(db.notes[m.project]?.文档资料||[]).find(r=>r.id===file&&r.文件名称&&(!name||r.文件名称===name));
   if(b.action==="resAssign"){
    check(writer&&t.status!=="待验收","验收期间不可转派或当前成员无权限");
    check(user.people?.includes(b.owner)&&b.owner!==t.owner,"请选择不同的团队成员");
    event.owner=b.owner;
   }else if(b.action==="resSubmit"){
    check(t.owner===who&&t.status!=="待验收","仅责任人可以提交待执行或已退回事项");
    event.basis=required(b.basis,"请填写履约证明或核查依据");
    if(b.file){
     const doc=fileOk(b.file);
     check(doc,"归档文件不属于本项目或已移除");
     event.file=doc.id;event.fileName=doc.文件名称;
    }
   }else{
    const prior=t.log.at(-1);
    check(["resAccept","resReturn"].includes(b.action)&&t.status==="待验收"&&prior.id===b.submission,"提交版本已变化，请刷新后重试");
    check(["审批人","管理员"].includes(user.role)&&(user.local||who!==prior.actor),"需由另一位审批成员验收");
    if(b.action==="resAccept"&&prior.file)check(fileOk(prior.file,prior.fileName),"归档材料已变化，请退回重新提交");
    if(user.local)event.actor=by="模拟验收员";
    event.submission=prior.id;
   }
   (m.execution??=[]).push(event);
   label=({resAssign:"转派",resSubmit:"提交验收",resReturn:"退回",resAccept:"已验收"})[b.action]+" · "+t.title;
  }
  const n=db.notes[m.project]??={};
  (n.变更记录??=[]).unshift({操作:"决议执行 · "+label,填写人:by,填写时间:today});
 }
 const rules=["固定票数","过半数","三分之二","全票"];
 const simulation=["模拟委员甲","模拟委员乙","模拟委员丙","模拟委员丁"];
 function tally(m){
  const recused=m.recusals?.length||0,eligible=m.members.length-recused;
  const policy=m.rule||rules[0],yes=m.votes.filter(v=>v.choice==="同意").length;
  const needed=policy==="过半数"?Math.floor(eligible/2)+1:policy==="三分之二"?Math.ceil(eligible*2/3):policy==="全票"?eligible:m.threshold;
  return {policy,eligible,recused,yes,needed,quorum:m.quorum||1,insufficient:eligible<(m.quorum||1)||eligible<needed}
 }
 function apply(db,b,user,today,id){
  if(b.action.startsWith("dd"))return diligence(db,b,user,today,id);
  const meetings=db.settings.committees??=[],who=user.local&&b.action==="vote"&&simulation.includes(b.as)?b.as:user.name;
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const text=(v,max=2000)=>typeof v==="string"&&v.trim()&&v.length<=max;
  let m=b.action==="convene"?null:meetings.find(x=>x.id===b.id);
  const r=db.直投项目管理.find(x=>x.id===(m?.project||b.project));
  check(r,"关联项目不存在");
  const writer=["管理员","经办人"].includes(user.role);
  if(b.action.startsWith("res"))return executeResolution(db,m,b,user,today,id);
  if(b.action==="convene"){
   check(writer,"无发起权限");
   check(!meetings.some(x=>x.project===r.id&&x.status==="表决中"),"项目已有会议在表决");
   check(text(b.subject,120)&&text(b.memo)&&text(b.place,160),"请填写议题、地点和决策依据");
   check(/^\d{4}-\d\d-\d\d$/.test(b.date)&&new Date(b.date).toISOString().slice(0,10)===b.date&&b.date>=today,"请检查会议日期");
   check(Array.isArray(b.members)&&b.members.length>0&&b.members.length<=50&&new Set(b.members).size===b.members.length&&b.members.every(x=>user.local?(x===who||simulation.includes(x)):x!==who&&user.eligible?.includes(x)),"请选择本次参会审批成员，发起人不得参与表决");
   const rule=b.rule??rules[0],quorum=b.quorum??1;
   check(rules.includes(rule),"请选择表决规则");
   check(Number.isInteger(quorum)&&quorum>=1&&quorum<=b.members.length,"最低有效人数须在参会人数以内");
   if(rule===rules[0])check(Number.isInteger(b.threshold)&&b.threshold>=1&&b.threshold<=b.members.length,"请检查通过票数");
   const repeats=duplicates(db,r);
   check(!repeats.length||text(b.explanation,500),"有同名或同信用代码项目，请记录查重结论");
   m={id,project:r.id,subject:b.subject,place:b.place,date:b.date,members:b.members,threshold:b.threshold,author:who,created:today,memo:b.memo,values:b.values,score:score(b.values),votes:[],status:"表决中",duplicates:repeats.map(x=>x.项目名称),explanation:repeats.length?b.explanation:"",snapshot:{项目名称:r.项目名称,企业全称:r.企业全称,拟投资金额:r.拟投资金额,投前估值:r.投前估值,投资轮次:r.投资轮次,项目状态:r.项目状态}};
   m.rule=rule;m.quorum=quorum;
   m.threshold=tally(m).needed;
   m.originalThreshold=m.threshold;
   if(b.deadline){
    check(validDate(b.deadline)&&b.deadline>=m.date,"表决截止日不能早于会议日");
    m.deadline=b.deadline;
   }
   m.conditions=parseConditions(b.conditions??[],m.date,user,id);
   m.diligence=brief(db,r.id);
   if(m.diligence.some(attention)){
    check(text(b.disposition,1000),"请说明未结尽调或高风险事项的上会处理方案");
    m.disposition=b.disposition.trim();
   }
   if(user.local&&b.packet){
    m.packet={version:1+meetings.filter(x=>x.project===r.id&&x.packet).length,files:b.packet};
   }
   meetings.unshift(m);
  }else{
   check(m&&m.status==="表决中","当前会议已结束或不存在");
   check(text(b.comment,1000),"请填写处理意见");
   if(b.action==="extend"){
    check(writer&&m.author===who,"仅发起人可调整表决期限");
    check(validDate(b.deadline)&&b.deadline>=(m.date>today?m.date:today)&&(!m.deadline||b.deadline>m.deadline),"请设置晚于原期限且不早于今天和会议日的新期限");
    (m.extensions??=[]).push({actor:who,date:today,from:m.deadline||"",to:b.deadline,reason:b.comment.trim()});
    m.deadline=b.deadline;
   }else if(b.action==="withdraw"){
    check(writer&&m.author===who,"仅发起人可撤回");
    m.status="已撤回";m.reason=b.comment;
   }else{
    check(b.action==="vote"&&["审批人","管理员"].includes(user.role)&&m.members.includes(who)&&(user.local||m.author!==who),"无本次会议表决权限");
    check(today>=m.date,"会议日期尚未到达");
    check(!m.deadline||m.deadline>=today,"表决期限已过，请发起人延期或撤回");
    check(![...m.votes,...(m.recusals||[])].some(v=>v.actor===who),"已表决或回避，不可重复提交");
    if(b.choice==="回避"){
     (m.recusals??=[]).push({actor:who,date:today,choice:b.choice,comment:b.comment.trim()});
    }else{
     check(["同意","不同意","弃权"].includes(b.choice),"请选择表决意见");
     m.votes.push({actor:who,date:today,choice:b.choice,comment:b.comment});
    }
    const count=tally(m);
    m.threshold=count.needed;
    if(count.insufficient)m.status="需重议";
    else if(m.votes.length===count.eligible)m.status=count.yes>=count.needed?"已通过":"未通过";
   }
   if(m.status!=="表决中")m.closed=today;
  }
  const n=db.notes[r.id]??={};
  (n.变更记录??=[]).unshift({操作:"投委会 · "+m.subject+" · "+(b.action==="extend"?"延期至 "+m.deadline:b.choice==="回避"?"声明回避 · "+m.status:m.status),填写人:who,填写时间:today});
 }
 return {rules,simulation,tally,conditionTypes,conditions,resolutionTasks,areas,checklist,items,brief,attention,dimensions,duplicates,score,parse,apply};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=committee;
