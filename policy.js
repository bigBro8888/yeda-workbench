"use strict";
const policyDesk=(()=>{
 const columns={landed:"本年新落地（家）",capital:"本年到位资金（万元）",jobs:"区内就业（人）",tax:"本年区内纳税（万元）"};
 const number=x=>x==null||String(x).trim()===""||!Number.isFinite(+x)?null:+x;
 const fmt=x=>x==null?"—":x.toLocaleString("zh-CN",{maximumFractionDigits:4});
 const entity=p=>String(p.统一社会信用代码||"").trim()?"code:"+String(p.统一社会信用代码).trim().toUpperCase():"id:"+p.id;
 const required=(ok,message)=>{if(!ok)throw Error(message)};
 const valid=(v,n=100)=>typeof v==="string"&&v.trim()&&v.length<=n;
 const name=p=>p.企业全称||p.项目名称||p.id;
 const records=d=>d.settings.policyResults||[];
 function finance(d,project,period){
  const rows=(d.notes[project]?.财务情况||[]).filter(r=>String(r.年度)===period.slice(0,4));
  const quarterly=rows.filter(r=>r.报表类型==="季度报表"&&r.期间==="一二三四"[Number(period[5])-1]+"季度");
  const annual=rows.filter(r=>r.报表类型==="年度报表");
  const list=period.endsWith("4")&&annual.length?annual:quarterly;
  if(list.length!==1)return {note:list.length?"同期财报不唯一":"无对应财报"};
  const r=list[0],rmb=r.币种==="人民币";
  const read=(...keys)=>keys.map(k=>number(r[k])).find(x=>x!==null)??null;
  return {note:r.报表类型+(rmb?"":" · 非明确人民币，税费留空"),id:r.id,jobs:read("其中区内就业人数"),tax:rmb?read("其中区内缴纳税费"):null,totalJobs:read("就业人数","从业人数"),totalTax:rmb?read("缴纳税费","本年累计纳税额"):null};
 }
 // Approved versions are immutable. The last effective version governs the landing date,
 // while recognition enters cumulative totals on the review date.
 const rules=d=>d.settings.returnRules||[];
 const claims=d=>d.settings.policyClaims||[];
 const norm=x=>String(x||"").normalize("NFKC").replace(/\s+/g,"").toUpperCase();
 const dateOk=x=>typeof x==="string"&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const versions=(d,fund)=>rules(d).filter(x=>x.fund===fund&&x.status==="已核准").sort((a,b)=>b.start.localeCompare(a.start));
 const at=(d,fund,date)=>versions(d,fund).find(r=>r.start<=date);
 function units(x,label){
  const s=String(x??"").trim();
  required(/^\d{1,11}(\.\d{1,4})?$/.test(s),label+"须为非负数，最多四位小数");
  const [a,b=""]=s.split(".");
  return BigInt(a)*10000n+BigInt(b.padEnd(4,"0"));
 }
 function manageRule(d,b,user,today,id){
  const list=d.settings.returnRules??=[],admin=user.role==="管理员",actor=user.name;
  if(b.action==="ruleFile"){
   const f=[...d.自管基金,...d.参股基金].find(x=>x.id===b.fund);
   required(f&&(admin||user.role==="经办人"),"请由经办人或管理员选择基金");
   required(valid(b.scope)&&norm(b.scope)&&valid(b.ref,160)&&valid(b.basis,500),"请填写认定口径编码、协议编号和条款依据");
   const last=versions(d,f.id)[0];
   required(!last||norm(last.scope)===norm(b.scope),"同一基金换版须沿用原认定口径");
   required(!list.some(r=>r.fund===f.id&&r.status==="待复核"),"该基金已有待复核的协议版本");
   required(dateOk(b.start)&&(!last||b.start>last.start),"生效日须晚于上一版本的生效日");
   required(!b.end||dateOk(b.end)&&b.end>=b.start,"截止日不能早于生效日");
   required(valid(b.regions,500),"请填写适用地区");
   const regions=b.regions.split(/[,，、\n]/).map(v=>v.trim()).filter(Boolean);
   required(regions.length&&regions.length===new Set(regions.map(norm)).size,"请填写不重复的适用地区");
   const rate=units(b.rate,"认定比例"),cap=b.cap===""||b.cap==null?null:units(b.cap,"单项上限");
   required(rate>0n&&rate<=100000000n&&(cap===null||cap>0n),"比例须大于 0 且不超过 10000%，上限须为正数或留空");
   list.unshift({id,fund:f.id,fundName:f.基金名称,scope:norm(b.scope),ref:b.ref.trim(),basis:b.basis.trim(),regions,
    start:b.start,end:b.end||"",rate:Number(b.rate),cap:cap===null?null:Number(b.cap),revision:(last?.revision||0)+1,author:actor,date:today,status:"待复核"});
   return;
  }
  const r=list.find(v=>v.id===b.id);
  required(r?.status==="待复核"&&(admin||user.role==="审批人")&&(user.local||actor!==r.author),"须由其他审批人或管理员复核协议");
  required(valid(b.reason,500),"请填写复核意见");
  const ok=b.action==="ruleApprove";
  if(ok){
   required([...d.自管基金,...d.参股基金].some(f=>f.id===r.fund),"基金档案已移除");
   required(!claims(d).some(c=>c.fund===r.fund&&c.status==="已认定"&&c.calc?.landedOn>=r.start),"生效日会覆盖已认定项目，请核对历史版本");
  }
  Object.assign(r,{status:ok?"已核准":"已退回",reviewer:actor,reviewed:today,reason:b.reason.trim()});
 }
 function quote(d,fund,source,today){
  const row=source&&records(d).find(x=>x.id===source);
  required(row&&row.fund===fund&&row.status==="已认定"&&!row.target&&["已落地","已投产"].includes(row.stage),"请选择本基金已认定的落地或投产记录");
  const p=d.直投项目管理.find(x=>x.id===row.project);
  required(p&&entity(p)===row.key,"企业标识已变化，请先核对招商档案");
  required(dateOk(row.landedOn)&&row.landedOn<=today&&dateOk(row.reviewed)&&row.reviewed<=today,"请核对落地日期及招商复核时间");
  const peers=records(d).filter(x=>!x.target&&x.fund===fund&&x.status==="已认定"&&x.key===row.key&&x.landedOn);
  required(peers.every(x=>x.landedOn===row.landedOn&&norm(x.region)===norm(row.region)),"同期或跨期落地日期、地区不一致，请先核对招商档案");
  const rule=at(d,fund,row.landedOn);
  required(rule&&(!rule.end||row.landedOn<=rule.end),"落地日不在有效协议期间内");
  required(rule.regions.some(x=>norm(x)===norm(row.region)),"落地区域不在 V"+rule.revision+" 约定范围内");
  const base=units(row.capital,"到位资金");
  const weighted=base*units(rule.rate,"认定比例")/1000000n;
  const cap=rule.cap==null?weighted:units(rule.cap,"单项上限");
  const limit=weighted<cap?weighted:cap;
  required(limit>0n&&limit<=999999999999999n,"可认定金额须大于零且在支持的金额范围内");
  return {source:row.id,period:row.period,project:p.id,key:row.key,company:row.company,region:row.region,landedOn:row.landedOn,
   proof:row.evidence,capital:row.capital,scope:rule.scope,rule:rule.id,revision:rule.revision,ref:rule.ref,start:rule.start,end:rule.end,
   rate:rule.rate,cap:rule.cap,limit:Number(limit)/10000};
 }
 function checkOnce(d,c,ignore){
  for(const x of claims(d)){
   if(x===ignore||x.status==="已退回")continue;
   required(norm(x.evidence)!==norm(c.evidence),"该凭证已有申报，请核对重复认定");
   const key=x.key||x.calc?.key||entity(d.直投项目管理.find(p=>p.id===x.project)||{id:x.project});
   const sameScope=x.calc&&c.calc?norm(x.calc.scope)===norm(c.calc.scope):x.fund===c.fund;
   required(!sameScope||!(x.project===c.project||norm(key)===norm(c.key)),"同一认定口径已有该落地项目的申报或认定，请核对原记录");
  }
 }
 function claim(d,b,user,today,id){
  const list=d.settings.policyClaims??=[],actor=user.name,admin=user.role==="管理员";
  const fund=k=>[...d.自管基金,...d.参股基金].find(x=>x.id===k);
  if(b.action==="claim"){
   const f=fund(b.fund);
   required(f&&(admin||user.role==="经办人"),"请选择有效基金及项目");
   const calc=versions(d,f.id).length||b.source?quote(d,f.id,b.source,today):null;
   const p=d.直投项目管理.find(x=>x.id===(calc?calc.project:b.project)),region=calc?calc.region:b.region;
   required(p&&valid(region)&&valid(b.evidence,500)&&valid(b.basis,500),"请填写项目、地区、依据及凭证编号");
   const amount=units(b.amount,"申报金额");
   required(amount>0n&&(!calc||amount<=units(calc.limit,"可认定金额")),calc?"申报金额须为正且不能超过可认定上限 "+fmt(calc.limit)+" 万元":"请填写有效的返投金额");
   const item={id,fund:f.id,project:p.id,key:entity(p),company:name(p),amount:Number(b.amount),region:region.trim(),evidence:b.evidence.trim(),
    basis:b.basis.trim(),author:actor,date:today,status:"待审核",...(calc?{calc}:{})};
   checkOnce(d,item);list.unshift(item);return;
  }
  const item=list.find(x=>x.id===b.id);
  required(item&&item.status==="待审核"&&(admin||user.role==="审批人")&&(user.local||actor!==item.author),"须由另一位审批人或管理员复核");
  required(valid(b.reason,500),"请填写认定意见");
  const ok=b.action==="recognize";
  if(ok){
   const p=d.直投项目管理.find(x=>x.id===item.project);
   required(fund(item.fund)&&p&&(!item.key||item.key===entity(p)),"基金或项目档案已变化，请退回重报");
   if(item.calc){
    const updated=quote(d,item.fund,item.calc.source,today);
    required(Object.keys(updated).every(k=>updated[k]===item.calc[k]),"协议或落地依据已变化，请退回重报");
   }else required(!versions(d,item.fund).length,"协议已启用，请退回后关联落地记录重报");
   checkOnce(d,{...item,key:entity(p)},item);
  }
  Object.assign(item,{status:ok?"已认定":"已退回",reason:b.reason.trim(),reviewer:actor,reviewed:today});
 }
 function apply(d,b,user,today,id){
  const list=d.settings.policyResults??=[],actor=user.name,admin=user.role==="管理员";
  if(b.action==="impactApprove"||b.action==="impactReject"){
   const item=list.find(x=>x.id===b.id);
   required(item?.status==="待审核"&&(admin||user.role==="审批人")&&(user.local||actor!==item.author),"须由其他审批人或管理员复核");
   required(valid(b.reason,500),"请填写复核意见");
   const ok=b.action==="impactApprove";
   if(ok){
    required([...d.自管基金,...d.参股基金].some(f=>f.id===item.fund),"基金档案已移除");
    if(item.project){
     const p=d.直投项目管理.find(p=>p.id===item.project);
     required(p&&entity(p)===item.key,"项目档案或企业标识已变化，请退回重报");
     const actual=finance(d,item.project,item.period);
     required(["note","id","jobs","tax","totalJobs","totalTax"].every(k=>item.source[k]===actual[k]),"财报数据已变化，请退回重报");
    }
    if(item.replaces){
     const previous=list.find(x=>x.id===item.replaces);
     required(previous?.status==="已认定","被修订记录已变化");
     previous.status="已替代";previous.replacedBy=item.id;
    }
   }
   Object.assign(item,{status:ok?"已认定":"已退回",reviewed:today,reviewer:actor,reason:b.reason.trim()});
   return;
  }
  required(admin||user.role==="经办人","无绩效申报权限");
  const target=b.action==="impactTarget";
  const f=[...d.自管基金,...d.参股基金].find(x=>x.id===b.fund);
  required(f&&typeof b.period==="string"&&(target?/^20\d\d$/:/^20\d\dQ[1-4]$/).test(b.period),"请核对基金和期间");
  required(valid(b.evidence,200)&&valid(b.basis,500),"请填写凭证编号和依据");
  const entry={id,period:b.period,fund:f.id,fundName:f.基金名称,author:actor,date:today,evidence:b.evidence.trim(),basis:b.basis.trim(),status:"待审核",target};
  const year=b.period.slice(0,4);
  if(target)required(Object.keys(columns).some(k=>number(b[k])>0),"请至少设置一项正数年度目标");
  if(!target){
   const p=d.直投项目管理.find(x=>x.id===b.project);
   required(p&&valid(b.region)&&["已签约","已落地","已投产"].includes(b.stage),"请核对企业、区域及阶段");
   const cut=new Date(Date.UTC(+year,Number(b.period[5])*3,0)).toISOString().slice(0,10);
   required(cut<=today,"只能申报已结束季度");
   if(b.stage!=="已签约")required(typeof b.landedOn==="string"&&/^\d{4}-\d\d-\d\d$/.test(b.landedOn)&&Number.isFinite(Date.parse(b.landedOn))&&new Date(b.landedOn).toISOString().slice(0,10)===b.landedOn&&b.landedOn<=cut,"请填写季末前有效的落地日期");
   Object.assign(entry,{project:p.id,key:entity(p),company:name(p),industry:p.清科行业||p.所属行业||"未分类",region:b.region.trim(),stage:b.stage,landedOn:b.stage==="已签约"?"":b.landedOn,source:finance(d,p.id,b.period)});
   required(!list.some(x=>!x.target&&x.period.startsWith(year)&&["已认定","待审核"].includes(x.status)&&(x.key===entry.key||x.project===p.id)&&(x.fund!==f.id||x.key!==entry.key)),"同一企业同年只能归属一个牵头基金，企业标识变化须先核对");
  }
  for(const k of Object.keys(columns)){
   if(k==="landed"&&!target)continue;
   const value=number(b[k]);
   required(["string","number"].includes(typeof b[k])&&value!=null&&value>=0&&value<1e12&&(!["landed","jobs"].includes(k)||Number.isInteger(value)),"请核对"+columns[k]+"，无发生额填 0");
   entry[k]=value;
  }
  if(!target){
   required(entry.landedOn||!(entry.jobs||entry.tax||entry.capital),"签约未落地不计入当地贡献");
   const {totalJobs,totalTax}=entry.source;
   required((totalJobs==null||entry.jobs<=totalJobs)&&(totalTax==null||entry.tax<=totalTax),"区内就业或纳税超过财报总数，请核对");
  }
  const same=list.filter(x=>x.target===target&&x.fund===f.id&&x.period===entry.period&&x.key===entry.key);
  required(!same.some(x=>x.status==="待审核"),"该期间已有待审核记录");
  const prior=same.find(x=>x.status==="已认定");
  required((prior?.id||"")===(b.replaces||""),"该期间已有认定，请从记录中发起更正");
  if(prior)entry.replaces=prior.id;
  required(!list.some(x=>x.status!=="已退回"&&x.evidence===entry.evidence&&x.id!==entry.replaces),"凭证编号已使用，请核对");
  list.unshift(entry);
 }
 function model(d,fund,year){
  const history=records(d).filter(x=>(!fund||x.fund===fund)&&x.period.startsWith(year));
  const current=history.filter(x=>x.status==="已认定"),targets=current.filter(x=>x.target);
  const latest=new Map();
  for(const x of current.filter(x=>!x.target))if(!latest.has(x.key)||latest.get(x.key).period<x.period)latest.set(x.key,x);
  const rows=[...latest.values()].map(x=>({...x,landed:Number(x.landedOn.startsWith(year))}));
  const sum=(items,k)=>items.reduce((s,x)=>s+x[k],0);
  const metrics=Object.keys(columns).map(k=>{
   const goal=sum(targets,k),covered=rows.filter(x=>targets.some(t=>t.fund===x.fund&&t[k]>0));
   return {k,goal:targets.length?goal:null,value:rows.length?sum(rows,k):null,eligible:covered.length?sum(covered,k):null,rate:goal&&covered.length?100*sum(covered,k)/goal:null};
  });
  const group=k=>[...new Set(rows.map(x=>x[k]))].map(label=>{
   const items=rows.filter(x=>x[k]===label);
   return [label,items.length,...Object.keys(columns).map(c=>sum(items,c))];
  });
  return {rows,history,targets,metrics,industry:group("industry"),region:group("region")};
 }
 function report(d,fund,year){
  const m=model(d,fund,year);
  const part=(label,groups)=>table([label,"企业数",...Object.values(columns)],groups.map(([n,...values])=>[esc(n),...values.map(fmt)]));
  return '<h2>'+esc(year)+' 年招商与产业绩效</h2><p>按牵头基金归属，同一企业取年内最新已认定季度。就业为季末人数，资金与税费为年内累计。只计入已认定记录，未申报不作零处理。完成率分子仅计入对应指标有正数年度目标的基金。</p>'+
   table(["指标","年度目标","全部已认定","有目标基金实绩","完成率"],m.metrics.map(x=>[columns[x.k],fmt(x.goal),fmt(x.value),fmt(x.eligible),x.rate==null?"—":fmt(x.rate)+"%"]))+
   (m.rows.length?'<p>共 '+m.rows.length+' 家企业，已落地或投产 '+m.rows.filter(r=>r.landedOn).length+' 家，其中已投产 '+m.rows.filter(r=>r.stage==="已投产").length+' 家。数据截至各行所列季度，阶段按最近一次认定展示。</p>'+
   reportCharts.bars("本年到位资金 · 按产业",m.industry.map(x=>x[0]),m.industry.map(x=>x[3]),"万元")+part("产业",m.industry)+part("区域",m.region)+
   '<h3>最新认定明细</h3>'+table(["企业","季度","阶段","落地日","区域","到位资金","区内就业","区内纳税","凭证"],m.rows.map(r=>[esc(r.company),esc(r.period),esc(r.stage),esc(r.landedOn||"—"),esc(r.region),fmt(r.capital),fmt(r.jobs),fmt(r.tax),esc(r.evidence)])):'<p>本年度暂无已认定的招商绩效记录。</p>')+
   (m.targets.length?table(["目标基金",...Object.values(columns),"凭证"],m.targets.map(r=>[esc(r.fundName),...Object.keys(columns).map(k=>fmt(r[k])),esc(r.evidence)])):"");
 }
 function dashboard(root){
  const now=day().slice(0,4),year=/^20\d\d$/.test(detailMode)?detailMode:now;
  const m=model(db,root?.id,year),years=[...new Set([year,now,String(+now-1),...records(db).map(x=>x.period.slice(0,4))])].sort().reverse();
  const button=(label,a,id="")=>btn(label,"impact-"+a,id,"link");
  const options=years.map(y=>'<option '+(y===year?"selected":"")+'>'+y+'</option>').join("");
  return panel('<div class="bar"><h3>招商绩效台账</h3><select id="impact-year" aria-label="绩效年度">'+options+'</select><div>'+
   (root?btn("查看国资报告","cloudGo",JSON.stringify(["投资报告",root.id,"国资返投报告",year]),"link"):"")+
   (writable()?button("申报年度目标","target")+btn("登记招商进展","impact-new","","primary"):"")+'</div></div>'+
   '<div class="qr">'+report(db,root?.id,year)+'</div><h3>申报及更正记录 · 待审核 '+m.history.filter(r=>r.status==="待审核").length+'</h3>'+
   table(["期间","牵头基金","项目 / 目标","凭证","申报人","状态","操作"],m.history.map(x=>[esc(x.period),esc(x.fundName),esc(x.company||"年度目标"),esc(x.evidence),esc(x.author),esc(x.status),button("查看复核","view",x.id)+(writable()&&x.status==="已认定"?button("更正","edit",x.id):"")])) );
 }
 function form(target,r={}){
  const now=day(),q=Number(now.slice(0,4))*4+Math.floor((+now.slice(5,7)-1)/3)-1;
  const year=/^20\d\d$/.test(detailMode)?detailMode:now.slice(0,4);
  const period=r.period||(target?year:year<now.slice(0,4)?year+"Q4":intakeCore.quarterCode(q));
  const select=(key,list,value)=>'<select name="'+key+'">'+list.map(([k,text])=>'<option value="'+esc(k)+'" '+(value===k?"selected":"")+'>'+esc(text)+'</option>').join("")+'</select>';
  const field=(k,label,type="text",value=r[k])=>'<label>'+label+'<input type="'+type+'" name="'+k+'" value="'+esc(value??"")+'" '+(type==="number"?'min="0" step="any"':"")+'></label>';
  const funds=[...db.自管基金,...db.参股基金].map(f=>[f.id,f.基金名称+" · "+f.id]);
  const ps=db.直投项目管理.map(p=>[p.id,name(p)+" · "+p.id]);
  const stage=["已签约","已落地","已投产"].map(s=>[s,s]);
  modal((r.id?"更正":"申报")+(target?"年度目标":"招商绩效"),'<p>按年度指定唯一牵头基金。资金与区内税费按年内累计填写，金额单位为人民币万元，无发生额填 0。更正经复核后替代原版本。</p><div class="in-fields" id="impact-form">'+
   '<label>牵头基金'+select("fund",funds,r.fund||rid)+'</label>'+field("period",target?"年度":"季度（如 2026Q3）","text",period)+
   (target?"":'<label>项目'+select("project",ps,r.project)+'</label><label>招商阶段'+select("stage",stage,r.stage)+'</label>'+field("region","落地区域")+field("landedOn","实际落地日","date")+'<div id="impact-source" style="grid-column:1/-1"></div>')+
   Object.entries(columns).filter(([k])=>target||k!=="landed").map(([k,v])=>field(k,v,"number")).join("")+field("evidence","凭证编号","text",r.id?"":undefined)+
   '<label>认定依据或更正说明<textarea name="basis">'+esc(r.basis||"")+'</textarea></label></div>'+btn("提交复核",target?"impact-impactTarget":"impact-impactFile",r.id||"","primary"));
  if(r.id)for(const key of ["fund","project","period"])if($("#dialogForm").elements[key])$("#dialogForm").elements[key].disabled=true;
  if(!target)source();
 }
 function source(fill=false){
  const f=$("#dialogForm").elements,v=finance(db,f.project.value,f.period.value);
  $("#impact-source").innerHTML='<p>'+esc(v.note)+' · 区内就业 '+fmt(v.jobs)+' 人 · 区内纳税 '+fmt(v.tax)+' 万元</p>'+btn("从财报填入空白项","impact-fill","","link");
  if(fill)for(const k of ["jobs","tax"])if(f[k].value===""&&v[k]!=null)f[k].value=v[k];
 }
 function review(r){
  const differences=r.source?["jobs","tax"].filter(k=>r.source[k]!=null&&r.source[k]!==r[k]).map(k=>columns[k]+"与财报不一致"):[];
  const rows=[["牵头基金",r.fundName],["期间",r.period],["主体",r.company||"年度目标"],["区域",r.region],["阶段",r.stage],["落地日期",r.landedOn],...Object.entries(columns).map(([k,label])=>[label,r[k]]),["凭证",r.evidence],["依据",r.basis],["申报",r.author+" · "+r.date],["状态",r.status],["复核意见",r.reason],["复核人",r.reviewer],["复核日期",r.reviewed]];
  const prev=records(db).find(x=>x.id===r.replaces);
  const original={"牵头基金":"fundName","期间":"period","主体":"company","区域":"region","阶段":"stage","落地日期":"landedOn","凭证":"evidence","依据":"basis","申报":"author","状态":"status","复核意见":"reason","复核人":"reviewer"};
  modal("绩效复核",table(["项目","申报值",...(prev?["原认定值"]:[])],rows.filter(([,v])=>v!=null).map(([k,v])=>[esc(k),esc(v),...(prev?[esc(prev[original[k]||Object.keys(columns).find(c=>columns[c]===k)]??"—")]:[])]))+
   (r.source?'<p>申报时财报 · '+esc(r.source.note)+' · 区内就业 '+fmt(r.source.jobs)+' 人 · 区内纳税 '+fmt(r.source.tax)+' 万元</p><p>'+differences.join("、")+'</p>':"")+
   (r.status==="待审核"&&(!team||["管理员","审批人"].includes(team.user.role)&&actor()!==r.author)?'<label>复核意见<textarea id="impact-reason"></textarea></label>'+btn("退回","impact-impactReject",r.id)+btn("确认认定","impact-impactApprove",r.id,"primary"):""));
 }
 if(typeof document!=="undefined"){
  document.addEventListener("change",e=>{
   if(e.target.id==="impact-year")navigate("驾驶舱",rid,"国资绩效",sub,e.target.value);
   if(e.target.closest("#impact-form")&&["period","project"].includes(e.target.name)&&$("#impact-source"))source();
  });
  document.addEventListener("click",async e=>{
   const el=e.target.closest('[data-a^="impact-"]');if(!el||el.disabled)return;
   const action=el.dataset.a.slice(7),id=el.dataset.v,r=records(db).find(x=>x.id===id);
   el.disabled=true;
   try{
    if(action==="target"||action==="new")return form(action==="target");
    if(action==="edit")return form(r.target,r);
    if(action==="view")return review(r);
    if(action==="fill")return source(true);
    if(action==="impactApprove"||action==="impactReject")return await intakeDesk.mutation({action,id,reason:$("#impact-reason").value});
    const values=Object.fromEntries(new FormData($("#dialogForm")));
    await intakeDesk.mutation({...values,action,replaces:id,fund:r?.fund||values.fund,period:r?.period||values.period,project:r?.project||values.project});
   }catch(err){showFailure(err)}finally{el.disabled=false}
  });
 }
 return {manageRule,claim,quote,versions,rules,apply,model,finance,columns,fmt,dashboard,report};

})();
if(typeof module!=="undefined"&&module.exports)module.exports=policyDesk;
