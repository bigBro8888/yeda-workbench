"use strict";
const investor=(()=>{
 const pages=["下级基金","数据穿透","投资报告"], child="已投子基金信息",holding="已投项目信息",project="直投项目管理";
 const ratio="权益比例（%）", paid="我方实缴规模（万元）",base="基金实缴规模（万元）",cost="累计已投金额（万元）";
 const num=x=>x==null||String(x).trim()===""||!Number.isFinite(Number(x))?null:Number(x);
 const fmt=x=>num(x)==null?"—":Number(x).toLocaleString("zh-CN",{maximumFractionDigits:6});
 const pct=x=>x==null?"待核对":fmt(x*100)+"%";
 const label=r=>r.基金简称||r.基金名称||r.项目名称||"未命名";
 const go=(t,...args)=>btn(t,"cloudGo",JSON.stringify(args),"link");
 const funds=d=>[...d.自管基金,...d.参股基金];
 const kind=(d,r)=>d.自管基金.includes(r)?"自管基金":d.参股基金.includes(r)?"参股基金":project;
 const entries=(d,r,k)=>d.notes[r.id]?.[k]||[];
 const pool=(d,k)=>k===child?funds(d):d[project];
 const nameKey=k=>k===child?"基金名称":"项目名称";
 function resolve(d,k,n){
  const matches=pool(d,k).filter(x=>n.关联档案?x.id===n.关联档案:n[nameKey(k)]&&(x[nameKey(k)]===n[nameKey(k)]||(k===child&&x.基金简称===n.基金名称)));
  return matches.length===1?matches[0]:null;
 }
 function example(withRisks=false){
  const d=seed(),[a,b]=d.自管基金,c=d.参股基金[2],p=d[project][0];
  const link=(r,k,t,percent,amount)=>{
   const list=((d.notes[r.id]??={})[k]??=[]);
   list.push({id:r.id+"-"+t.id,关联档案:t.id,生效日期:"2025-06-30",[nameKey(k)]:t[nameKey(k)],[ratio]:percent,[k===child?paid:cost]:amount,[base]:t.基金实缴规模});
  };
  Object.assign(p,{清科行业:"先进制造",运营主体所在地:"烟台",经度:"121.39",纬度:"37.54"});
  link(a,child,b,20,280);link(b,child,c,10,210);link(c,holding,p,5,150);link(a,holding,p,2,50);
  const snapshot=(f,date,fair,received)=>((d.notes[f.id].项目持仓估值??=[]).push({id:f.id+"-"+p.id+"-"+date,关联档案:p.id,项目名称:p.项目名称,估值基准日:date,"未退出部分公允价值（万元）":fair,"累计回收金额（万元）":received,估值依据:"模拟估值底稿 "+date}));
  snapshot(a,"2026-06-30",62,3);snapshot(a,"2026-09-30",55,5);
  snapshot(c,"2026-06-30",160,0);snapshot(c,"2026-09-30",180,5);
  if(withRisks){
   const risk={id:"demo-margin",任务编号:"demo-quarterly-risk",发生日期:"2026-09-18",风险级别:"中",风险内容:"原材料成本上升，需核对毛利率变化及主要订单报价。",状态:"整改待复核"};
   (d.notes[p.id].重大风险事项??=[]).push(risk);
   d.settings.intake=[{id:risk.任务编号,target:p.id,risk:risk.id,period:"2026Q3",status:"整改中",remedy:{owner:"投资经理甲",due:"2026-11-30",status:"待复核",events:[{date:"2026-11-26",actor:"投资经理甲",reason:"已补交主要订单报价及毛利率变动表，申请复核。"}]}}];
   d.settings.collaboration=[{id:"demo-warning",target:p.id,signal:"demo-contract",text:"补齐投后协议履约材料",date:"2026-10-08",closed:"2026-10-16",assignee:"投资经理乙",due:"2026-10-20",remedy:{status:"已销号",events:[{date:"2026-10-16",actor:"风控专员",reason:"已核对协议原件及履约证明。"}]}}];
  }
  return d;
 }
 const today=()=>new Date().toLocaleDateString("sv-SE");
 const active=(n,cut=today())=>(!n.生效日期||n.生效日期<=cut)&&(!n.失效日期||n.失效日期>cut);
 const current=(d,r,k)=>entries(d,r,k).filter(n=>active(n));
 // Hierarchy belongs to the current fund. Never infer ownership from a matching manager.
 function groupExample(){
  const d=example(),extra=d.自管基金[2],p=d[project][0];
  const put=(f,org,code,rate,part,start,end="")=>((d.notes[f.id]??={})[ownSection]??=[]).push({id:code+start,组织路径:"示例集团/"+org,出资主体:org,主体编码:code,[orgRate]:rate,[fundRate]:part,生效日期:start,失效日期:end,登记依据:"模拟出资协议"});
  put(d.自管基金[0],"投资公司","A",100,15,"2025-06-30","2026-04-01");
  put(d.自管基金[0],"投资公司","A",100,20,"2026-04-01");
  put(d.参股基金[2],"产业公司","B",60,10,"2025-06-30");
  Object.assign(extra,{基金简称:"滨海产业直投基金",基金名称:"滨海产业直投基金（模拟）"});
  (d.notes[extra.id]??={})[holding]=[{id:"group-sample",关联档案:p.id,项目名称:p.项目名称,生效日期:"2025-10-01",失效日期:"2026-04-01",[ratio]:1,[cost]:20}];
  return d;
 }
 function hierarchy(root,detail=false){
  const parents=funds(db).filter(f=>f!==root&&current(db,f,child).some(n=>resolve(db,child,n)===root));
  const delegated=entries(db,root,mandateSection).filter(n=>active(n));
  const remit=delegated.map(n=>'<div class="iv-up">受托管理　'+esc(n.委托方)+' → '+esc(n.受托主体)+'　'+esc(n.受托范围)+'　'+go(n.协议编号,kind(db,root),root.id,"日常管理",mandateSection)+'</div>').join("");
  const parentLine=parents.length?'<div class="iv-up">上级基金　'+parents.map(f=>go(label(f),kind(db,f),f.id)).join("　/　")+'</div>':"";
  const count=current(db,root,child).length,invested=current(db,root,holding).length;
  const manage=(r,k,text)=>go(text,kind(db,r),r.id,"基金投资情况",k);
  function branches(owner,path){
   return [child,holding].map(k=>current(db,owner,k).map(n=>{
    const item=resolve(db,k,n),cycle=item&&path.includes(item);
    const title=item?label(item):first(n[nameKey(k)]);
    const value=k===child?n[paid]:n.权益变更?.some(e=>e.released!=null)?intakeCore.costAt(n,today()):n.当前在投成本??n[cost];
    const stake=n.权益变更?.length?intakeCore.equityAt(n,today()):n[ratio];
    const status=k===child?first(item?.基金状态,n.状态):first(item?.项目状态,n.项目状态);
    const more=item&&!cycle&&k===child&&(current(db,item,child).length||current(db,item,holding).length);
    const info='<span class="iv-node-type">'+(k===child?"子基金":"项目")+'</span><strong>'+esc(title)+'</strong><small>'+esc(status)+'</small>';
    const amount='<span class="iv-edge">'+(k===child?"我方实缴":"在投成本")+' '+fmt(value)+(num(value)===null?"":" 万元")+(num(stake)!==null?" · 权益 "+fmt(stake)+"%":"")+'</span>';
    const action=cycle?"循环关联，已停止":item?go(k===child?"基金详情":"项目详情",kind(db,item),item.id):manage(owner,k,"核对关联");
    const row='<div class="iv-branch-row">'+(more?'<button class="iv-toggle" type="button" aria-expanded="true"><span>⌄</span>'+info+'</button>':'<div class="iv-leaf">'+info+'</div>')+amount+action+'</div>';
    return '<div class="iv-branch">'+row+(more?'<div class="iv-children">'+branches(item,[...path,item])+'</div>':"")+'</div>';
   }).join("")).join("");
  }
  const limited=typeof scopedReader==="function"&&scopedReader();
  const tools=limited?"":'<div class="iv-manage">'+manage(root,child,"管理下级基金")+manage(root,holding,"管理已投项目")+'</div>';
  if(!count&&!invested)return remit+parentLine+'<div class="iv-none">'+(limited?"当前授权范围没有可见的投资关系":"暂无已登记的下级基金或项目")+tools+'</div>';
  return remit+parentLine+'<details '+(detail?'':'open')+' class="iv-nest"><summary>直接下级基金 '+count+' 支　·　直接投资项目 '+invested+' 个</summary><div class="iv-children">'+branches(root,[root])+'</div>'+tools+'</details>';
 }
 function setBranch(toggle,open){
  toggle.setAttribute("aria-expanded",String(open));
  toggle.closest(".iv-branch").querySelector(":scope > .iv-children").hidden=!open;
 }
 document.addEventListener("click",e=>{
  const toggle=e.target.closest(".iv-toggle");
  if(toggle)setBranch(toggle,toggle.getAttribute("aria-expanded")!=="true");
 });
 const entityKey=p=>String(p.统一社会信用代码||"").trim()? "code:"+String(p.统一社会信用代码).trim().toUpperCase():"id:"+p.id;
 function reportCut(period){
  const q=quarterly.index(period);
  if(q!=null)return new Date(Date.UTC(Math.floor(q/4),(q%4+1)*3,0)).toISOString().slice(0,10);
  const m=String(period).match(/^(20\d\d)年\s*(全年|上半年|下半年|\d{1,2}月)$/);
  if(!m)return "";
  const month=m[2]==="上半年"?6:m[2].endsWith("月")?parseInt(m[2]):12;
  return month>=1&&month<=12?new Date(Date.UTC(+m[1],month,0)).toISOString().slice(0,10):"";
 }
 function trace(d,root,asOf=""){
  const cut=asOf||today();
  const rows=[],companies=new Map(),issues=[];
  function walk(r,path,share,estimated,links=[]){
   for(const k of [child,holding]){
    const seen=new Set();
    for(const n of entries(d,r,k)){
     const t=resolve(d,k,n),names=[...path.map(label),t?label(t):n[nameKey(k)]||"未命名"];
     if(!active(n,cut))continue;
     if(asOf&&!n.生效日期){issues.push(names.join(" → ")+" · 未填生效日期，未纳入历史穿透");continue}
     const restricted=asOf&&n.历史权益受限;
     const changes=n.权益变更||[],event=changes.filter(e=>e.date<=cut).at(-1);
     let direct=restricted?null:num(changes.length?intakeCore.equityAt(n,cut):n[ratio]);
     let basis=restricted?"历史比例未授权":event?event.date+" "+event.type:changes.length?"初始登记":"登记",warning="";
     if(!restricted&&!changes.length&&k===child&&direct===null&&num(n[base])>0&&num(n[paid])!==null){
      direct=num(n[paid])/num(n[base])*100;basis="实缴估算";
     }
     if(!t)warning="档案缺失或重名";
     else if(path.includes(t))warning="循环关联";
     else if(seen.has(t))warning="同一主体重复登记";
     if(t)seen.add(t);
     if(direct==null||direct<0||direct>100)direct=null;
     const part=direct===null?null:direct/100;
     const total=share===null||part===null||warning?null:share*part;
     const approx=estimated||basis==="实缴估算";
     const amount=num(k===child?n[paid]:(changes.some(e=>e.released!=null)||asOf&&(changes.length||n.历史成本受限))?intakeCore.costAt(n,cut):n.当前在投成本??n[cost]);
     if(asOf&&n.历史成本受限)issues.push(names.join(" → ")+" · 历史成本未授权");
     const exposure=warning||share===null||amount===null||amount<0?null:amount*share;
     const cumulative=k===holding&&changes.some(e=>e.released!=null)?num(intakeCore.investedAt(n,cut)):amount;
     const row={r,k,n,t,amount,cumulative,names,module:kind(d,r),chain:[...path,t],links:[...links,n],share,exposure,estimatedCost:estimated,part,total,basis,approx,warning,depth:path.length};
     rows.push(row);
     if(warning||part===null)issues.push(names.join(" → ")+" · "+(warning||(restricted?"历史比例未授权":"缺少有效权益比例")));
     if(warning)continue;
     if(k===child){walk(t,[...path,t],total,approx,row.links);continue}
     const key=entityKey(t);
     if(!companies.has(key))companies.set(key,{p:t,paths:[],projects:new Set()});
     const entity=companies.get(key);entity.paths.push(row);entity.projects.add(t);
    }
   }
  }
  walk(root,[root],1,false);
  return {rows,companies:aggregate(companies,issues),issues};
 }
 function aggregate(companies,issues){
  for(const c of companies.values()){
   c.exposure=c.paths.some(x=>x.exposure===null)?null:c.paths.reduce((sum,x)=>sum+x.exposure,0);
   c.total=c.paths.some(x=>x.total===null)?null:c.paths.reduce((sum,x)=>sum+x.total,0);
   if(c.total>1.000000001){issues.push(label(c.p)+" · 路径合计超过 100%");c.total=null}
  }
  return [...companies.values()];
 }
 const mandateSection="受托管理";
 function mandates(d,cut=""){
  return funds(d).flatMap(f=>entries(d,f,mandateSection).filter(n=>n.生效日期&&active(n,cut||today())).map(n=>({f,n})));
 }
 function checkMandate(v,id){
  for(const k of ["委托方","受托主体","受托范围","协议编号","生效日期"]){
   if(!String(v[k]||"").trim())throw Error("请填写"+k);
   v[k]=v[k].trim();
  }
  for(const date of [v.生效日期,v.失效日期].filter(Boolean)){
   if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error("请填写有效的协议日期");
  }
  if(v.失效日期&&v.失效日期<=v.生效日期)throw Error("失效日期须晚于生效日期");
  if(v.委托方===v.受托主体)throw Error("受托主体不能与委托方相同");
  if(entries(db,record(),mandateSection).some(n=>n.id!==id&&n.协议编号.trim().toUpperCase()===v.协议编号.toUpperCase()&&
     (!v.失效日期||n.生效日期<v.失效日期)&&(!n.失效日期||v.生效日期<n.失效日期)))throw Error("同一协议的受托期间重叠");
 }
 // A path is circular only when all its legs are active on at least one common day.
 function loops(f,from,until,visited){
  if(f.id===rid)return true;
  if(visited.has(f))return false;
  const path=new Set(visited).add(f);
  return entries(db,f,child).some(n=>{
   const a=n.生效日期>from?n.生效日期:from,b=n.失效日期&&(!until||n.失效日期<until)?n.失效日期:until;
   if(b&&b<=a)return false;
   const t=resolve(db,child,n);
   return t&&loops(t,a,b,path);
  });
 }
 function groupTrace(d,cut=""){
  const nested=new Set(),issues=new Set(),byRoot=new Map(),entities=new Map();
  // A mandate adds a management starting point only. It never creates an investment edge.
  const managed=[...new Set([...d.自管基金,...mandates(d,cut).map(x=>x.f)])];
  for(const f of managed){
   const result=trace(d,f,cut);
   byRoot.set(f,result);
   for(const x of result.rows)if(x.k===child&&x.t)nested.add(x.t);
   for(const issue of result.issues)if(issue.includes("循环关联"))issues.add(issue);
  }
  const roots=managed.filter(f=>!nested.has(f));
  for(const f of roots){
   const result=byRoot.get(f);
   for(const issue of result.issues)issues.add(issue);
   for(const c of result.companies){
    const key=entityKey(c.p);
    if(!entities.has(key))entities.set(key,{p:c.p,projects:new Set(),paths:[]});
    const combined=entities.get(key);
    for(const p of c.projects)combined.projects.add(p);
    combined.paths.push(...c.paths);
   }
  }
  const warnings=[...issues];
  return {roots,companies:aggregate(entities,warnings),issues:[...new Set(warnings)]};
 }
 const ownSection="集团出资权益",orgRate="集团持有比例（%）",fundRate="基金权益比例（%）";
 function verifyOwn(list){
  const date=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  for(const n of list){
   if(["组织路径","主体编码","出资主体","登记依据"].some(k=>!String(n[k]??"").trim())||n.组织路径.split("/").some(x=>!x.trim()))throw Error("请填写组织路径（用 / 分层）、出资主体、唯一主体编码及登记依据");
   if(!date(n.生效日期)||n.失效日期&&(!date(n.失效日期)||n.失效日期<=n.生效日期))throw Error("请填写生效日期，失效日应晚于生效日");
   if([orgRate,fundRate].some(k=>!/^\d{1,3}(\.\d{1,6})?$/.test(n[k])||+n[k]<=0||+n[k]>100))throw Error("两项比例须大于 0 且不超过 100，最多六位小数");
   const same=list.filter(x=>active(x,n.生效日期));
   if(new Set(same.map(x=>x.主体编码.trim().toUpperCase())).size!==same.length)throw Error("同一出资主体在本基金的有效期不能重叠");
   if(same.reduce((s,x)=>s+Number(x[fundRate]),0)>100.000000001)throw Error("同一期间的基金权益合计不可超过 100%");
  }
 }
 function ownTrace(d,cut="",branch=""){
  const entities=new Map(),issues=[],sources=[],branches=new Set(),at=cut||today(),seen=new Map(),conflicts=new Set();
  for(const f of funds(d)){
   const list=entries(d,f,ownSection);
   try{verifyOwn(list)}catch(e){issues.push(label(f)+" · "+e.message);continue}
   for(const n of list.filter(x=>active(x,at))){
    const path=n.组织路径.split("/").map(x=>x.trim()),code=n.主体编码.trim().toUpperCase(),key=JSON.stringify([path,n.出资主体.trim(),+n[orgRate]]);
    if(seen.has(code)&&seen.get(code)!==key)conflicts.add(code);
    seen.set(code,key);
    path.forEach((_,i)=>branches.add(path.slice(0,i+1).join("/")));
    sources.push({f,n,code,path:path.join("/"),weight:n[orgRate]*n[fundRate]/10000});
   }
  }
  for(const code of conflicts)issues.push(code+" · 同期组织、名称或集团持有比例冲突，已排除");
  const selected=sources.filter(s=>!conflicts.has(s.code)&&(!branch||s.path===branch||s.path.startsWith(branch+"/")));
  const cache=new Map();
  for(const s of selected){
   if(!cache.has(s.f))cache.set(s.f,trace(d,s.f,cut));
   const result=cache.get(s.f);
   issues.push(...result.issues);
   for(const c of result.companies){
    const key=entityKey(c.p);
    if(!entities.has(key))entities.set(key,{p:c.p,projects:new Set(),paths:[]});
    const item=entities.get(key);
    c.projects.forEach(p=>item.projects.add(p));
    for(const x of c.paths){
     const weighted=v=>v==null?null:v*s.weight;
     item.paths.push({...x,source:s,names:[s.path,s.n.出资主体,...x.names],share:weighted(x.share),total:weighted(x.total),exposure:weighted(x.exposure)});
    }
   }
  }
  const companies=aggregate(entities,issues);
  return {companies,issues:[...new Set(issues)],selected,branches:[...branches].sort()};
 }
 function compare(d,root,start,end){
  const at=date=>root?trace(d,root,date):groupTrace(d,date);
  const before=at(start),after=at(end);
  const index=result=>new Map(result.companies.map(c=>[entityKey(c.p),c]));
  const a=index(before),b=index(after),changes=[];
  const signature=c=>JSON.stringify(c.paths.map(x=>JSON.stringify([x.chain.map(r=>r.id),x.total,x.exposure,x.approx])).sort());
  const issues=[...new Set([...before.issues,...after.issues])];
  for(const key of new Set([...a.keys(),...b.keys()])){
   const old=a.get(key),now=b.get(key);
   const delta=old?.exposure===null||now?.exposure===null?null:(now?.exposure||0)-(old?.exposure||0);
   const status=!old?"新增持有":!now?"不再持有":signature(old)===signature(now)?"未变":delta===null?"变动待核对":delta>0?"成本增加":delta<0?"成本减少":"路径或权益变动";
   const transfer=old&&now&&now.paths.some(x=>x.n.权益变更?.some(e=>e.released!=null&&e.date>start&&e.date<=end));
   changes.push({old,now,delta,status:transfer&&delta!==0&&delta!=null?"路径或权益变动 · 部分转让 · "+status:status,p:(now||old).p});
  }
  return {changes,issues,before,after};
 }
 function extra(k,r){
  if(k==="项目持仓估值")return '<label>直接持有项目 *<select required name="关联档案" id="iv-link"><option value="">请选择基金已投项目</option>'+[...new Set(entries(db,record(),holding).map(n=>resolve(db,holding,n)).filter(Boolean))].map(p=>'<option value="'+esc(p.id)+'" '+(r.关联档案===p.id?"selected":"")+'>'+esc(p.项目名称+" · "+p.id)+'</option>').join("")+'</select></label><p>按本基金直接持有份额填报，金额为人民币万元。累计回收含本金和收益，未回收请填 0。</p>';
  if(![child,holding].includes(k))return "";
  return '<p class="muted">选择已有档案即可关联。金额与权益按本基金的实际份额填写。</p><label>关联档案<select name="关联档案" id="iv-link"><option value="">手工登记</option>'+pool(db,k).filter(t=>t.id!==rid).map(t=>'<option value="'+esc(t.id)+'" '+(t.id===r.关联档案?"selected":"")+'>'+esc(kind(db,t)+" · "+t[nameKey(k)]+" · "+t.id)+'</option>').join("")+'</select></label><label>权益比例（%）<input name="'+ratio+'" type="number" step="any" min="0" max="100" '+(r.id&&r.关联档案&&r.生效日期&&num(r[ratio])>0?"readonly title=请通过权益变更登记新比例 ":"")+'value="'+esc(r[ratio])+'"></label>';
 }
 function checkPosition(d,f,p,v,id,date){
  if(!p||!v.关联档案)throw Error("请选择直接持有项目");
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today())throw Error("请填写有效且不晚于今天的估值基准日");
  if(entries(d,f,holding).filter(n=>resolve(d,holding,n)===p&&active(n,date)&&n.生效日期).length!==1)throw Error("估值日须有唯一且已填生效日期的直接持有记录");
  if(entries(d,f,"项目持仓估值").some(n=>n.id!==id&&n.关联档案===p.id&&n.估值基准日===date))throw Error("本基金该项目同日已有估值");
  for(const k of ["未退出部分公允价值（万元）","累计回收金额（万元）"])if(num(v[k])===null||+v[k]<0)throw Error(k+" 须填写非负数");
  if(!String(v.估值依据||"").trim())throw Error("请注明估值依据或凭证编号");
 }
 function validate(v,id){
  if(sub===mandateSection)return checkMandate(v,id);
  if(sub===ownSection)return verifyOwn([...entries(db,record(),sub).filter(n=>n.id!==id),v]);
  if(sub==="项目持仓估值"){
   const p=resolve(db,holding,v),date=v.估值基准日;
   checkPosition(db,record(),p,v,id,date);
   v.项目名称=p.项目名称;
   return;
  }
  if(![child,holding].includes(sub))return;
  const original=entries(db,record(),sub).find(x=>id&&x.id===id);
  if(original){
   if(original.关联档案&&original.生效日期&&num(original[ratio])>0&&num(original[ratio])!==num(v[ratio]))throw Error("请通过权益变更登记新比例，以保留历史持仓");
   if(original.权益变更?.some(e=>e.type==="追加投资")&&num(v[cost])!==num(original[cost]))throw Error("已登记多轮成本，请通过权益变更追加投资");
   if(original.权益变更?.length&&(v.关联档案!==original.关联档案||v.生效日期!==original.生效日期||
     v.失效日期&&v.失效日期<=original.权益变更.at(-1).date))throw Error("已有权益变更，不可更换关联档案、修改起始日或截断变更记录");
  }
  const t=resolve(db,sub,v);
  if(sub===holding&&t&&!original&&db.settings.allocations?.some(x=>x.project===t.id&&x.fund===rid&&!x.edge))throw Error("请从拟投计划按确权交割转入持仓");
  if(v.关联档案&&!t)throw Error("关联档案不存在");
  if(v.失效日期&&(!v.生效日期||v.失效日期<=v.生效日期))throw Error("失效日期须晚于生效日期");
  if(!t)return;
  if(entries(db,record(),sub).some(n=>n.id!==id&&resolve(db,sub,n)===t&&(!n.失效日期||!v.生效日期||v.生效日期<n.失效日期)&&(!v.失效日期||!n.生效日期||n.生效日期<v.失效日期)))throw Error("已有同一期间的关联，请先结束上一段持有期");
  if(sub===child&&loops(t,v.生效日期||"",v.失效日期||"",new Set()))throw Error("不能形成循环投资关系");
  v.关联档案=t.id;
  v[nameKey(sub)]=t[nameKey(sub)];
 }
 document.addEventListener("change",e=>{
  if(e.target.id==="iv-link"){
   const t=pool(db,sub).find(x=>x.id===e.target.value);
   if(!t)return;
   const f=e.target.form.elements;
   f[nameKey(sub)].value=t[nameKey(sub)];
   if(sub===child){
    for(const k of ["基金认缴规模", "基金实缴规模"])f[k+"（万元）"].value=t[k]??"";
   }
  }
  if(e.target.id==="iv-type")workspaceNav.switchReport(e.target.value);
  if(e.target.id==="iv-root")navigate(page,e.target.value,group,sub);
  if(e.target.id==="iv-period")navigate(page,rid,group,e.target.value,detailMode);
  if(e.target.id==="iv-lp")navigate(page,rid,group,sub,e.target.value);
 });
 const opts=["基金投资报告","LP 运营报告","投后风险报告",quarterly.title,...reportLibrary.titles];
 const heading=t=>'<h2>'+esc(t)+'</h2>';
 function screen(exporting=false,from){
  const sample=rid==="sample",d=sample?example(page==="投资报告"&&group==="投后风险报告"):db,root=funds(d).find(f=>f.id===rid)||funds(d)[0];
  if(sample&&page==="投资报告"&&group!==quarterly.title&&group){
   const p=d[project][0],n=d.notes[root.id];
   if(group==="母基金穿透报告"){
    const child=d.自管基金[1];
    p.统一社会信用代码="913706000000000001";
    (d.notes[child.id].已投项目信息??=[]).push({id:"demo-exited",关联档案:p.id,生效日期:"2026-07-01",失效日期:"2026-09-15",[cost]:32,[ratio]:1});
    const movements=[["2026-07-01","投资付款","32"],["2026-08-15","现金分红","1.25"],["2026-09-20","退出回款","37.5"]].map(([date,type,amount],i)=>({project:p.id,date,type,amount,ref:"DEMO-PRIVATE-"+i}));
    for(const [period,nav] of [["2026Q2",9012],["2026Q3",8732.56]]){
     const actor={name:"填报",role:"管理员"},date="2026-10-08";
     intakeCore.apply(d,{action:"create",period,targets:[child.id],due:date},actor,date,period);
     const id=d.settings.intake[0].id;
     intakeCore.apply(d,{action:"submit",id,flows:period==="2026Q3"?movements:undefined,values:{"期末净资产（万元）":nav}},actor,date,"submit"+id);
     intakeCore.apply(d,{action:"approve",id},{name:"复核",role:"审批人"},date,"approve"+id);
    }
   }
   if(["投资决策报告","项目退出分析报告","基金投资报告","投后风险报告"].includes(group)){
    for(const [年度,期间,sales,profit] of [["2025","四季度",1250,126],["2026","一季度",310,26],["2026","二季度",620,61],["2026","三季度",1080,74]]){
     d.notes[p.id].财务情况.push({年度,期间,报表类型:"季度报表",报表期间:年度+"年 "+期间,币种:"人民币",本年累计营业收入:sales,本年累计净利润:profit});
    }
   }
   p.清科行业="先进制造";p.运营主体所在地="烟台";p.投资轮次="A 轮";p.投后估值=7500;
   d.notes[p.id].项目估值=[{估值基准日:"2026-09-30","未退出部分公允价值（万元）":260,"已回收金额（万元）":15}];
   d.notes[p.id].退出计划=[{预计退出日期:"2028-06-30",拟退出方式:"股权转让",状态:"评估中"}];
   root["返投目标金额（万元）"]=100;
   const base={fund:root.id,fundName:root.基金名称,status:"已认定",reviewed:"2026-10-15"};
   d.settings.policyResults=[
    {...base,id:"goal",target:true,period:"2026",landed:2,jobs:100,tax:50,capital:500,evidence:"模拟目标 01"},
    {...base,id:"actual",target:false,period:"2026Q3",project:p.id,key:entityKey(p),company:p.企业全称||p.项目名称,industry:"先进制造",region:"烟台开发区",stage:"已投产",landedOn:"2026-04-02",jobs:82,tax:36,capital:320,evidence:"模拟落地 01"}
   ];
   d.settings.policyClaims=[{fund:root.id,project:p.id,region:"烟台",evidence:"模拟凭证 01",amount:50,status:"已认定",reviewed:"2026-09-18"}];
   const sampleLP=n["认缴/实缴信息"]?.[0]?.id;
   n.现金流=[{receiptId:"demo-1",投资人编号:sampleLP,发生时间:"2025-06-30",类型:"收款",业务类型:"缴款通知",往来单位:"示例投资集团","发生金额（万元）":140},{receiptId:"demo-2",投资人编号:sampleLP,发生时间:"2026-09-17",类型:"付款",业务类型:"基金分配",往来单位:"示例投资集团","发生金额（万元）":8}];
  }
  const selector='<select id="iv-root" aria-label="选择基金">'+funds(db).map(f=>'<option value="'+esc(f.id)+'" '+(!sample&&root===f?"selected":"")+'>'+esc(kind(db,f)+" · "+f.基金名称)+'</option>').join("")+'<option value="sample" '+(sample?"selected":"")+'>独立示例 · 多层投资</option></select>';
  let top='<div class="cy-intro iv"><div><h1>'+page+'</h1><span>金额单位 · 万元</span></div>'+selector+'</div>';
  if(page==="数据穿透"){
   const all=rid==="all"||rid==="all-sample";
   const demo=rid==="all-sample";
   const scopes=[["单只基金","single"],["集团持仓","all"],["集团示例","all-sample"]];
   const nav='<div class="pills lens-scope">'+scopes.map(([label,id])=>btn(label,"fundScope",id,id===(all?rid:"single")?"active":"")).join("")+'</div>';
   if(all)return '<div class="cy-intro iv"><div><h1>数据穿透</h1><span>'+(demo?"独立演示数据":"集团持仓 · 自管基金与关联投资 · 万元")+'</span></div>'+nav+'</div>'+panel(fundLens.groupView(demo?groupExample():db,demo,sub,detailMode,group));
   top='<div class="cy-intro iv"><h1>数据穿透</h1>'+nav+selector+'</div>';
  }
  if(!sample&&rid&&!funds(d).some(f=>f.id===rid)){
   return top+panel("当前范围找不到这支基金。"+go("重新选择基金",page));
  }
  if(!root)return top+panel("暂无基金档案，"+go("新建基金请进入自管基金","自管基金")+"，或选择"+go("多层投资示例",page,"sample"));

  const key=sample?"sample":root.id;
  const link=(r,text=label(r))=>sample||exporting?esc(text):go(text,kind(d,r),r.id);
  const source=(r,k,t)=>sample||exporting?esc(t):go(t,kind(d,r),r.id,"基金投资情况",k);
  const riskReport=page==="投资报告"&&group==="投后风险报告";
  const riskDates=riskReport?[...new Set(d.直投项目管理.flatMap(p=>entries(d,p,"财务情况").map(n=>n.报表期间)).filter(t=>reportCut(t)&&reportCut(t)<=today()))].sort((a,b)=>reportCut(b).localeCompare(reportCut(a))):[];
  const riskCut=riskReport&&riskDates.includes(sub)?reportCut(sub):"";
  const cut=riskCut|| (page==="数据穿透"&&/^\d{4}-\d\d-\d\d$/.test(sub)&&sub<=today()&&Number.isFinite(Date.parse(sub))&&new Date(sub).toISOString().slice(0,10)===sub?sub:"");
  const {rows,companies,issues}=trace(d,root,cut);
  const children=rows.filter(x=>x.k===child),direct=children.filter(x=>x.depth===1);
  const projects=[...new Set(companies.flatMap(c=>[...c.projects]))];
  const archiveLink=from?.[0]===kind(d,root)&&from[1]===root.id?"":link(root,"基金档案");
  const relatedPages=pages.map(n=>btn(n,"cloudGo",JSON.stringify(page===n?[page,rid,group,sub,detailMode]:[n,key]),page===n?"active":"")).join("");
  const riskLink=page==="数据穿透"?go("当前组合投后风险","投后管理",key,"组合风险"):"";
  const header=top+panel('<div class="bar">'+heading(root.基金名称)+(sample?'<strong>独立演示数据 · 不写入业务库</strong>':archiveLink)+'</div><div class="pills">'+relatedPages+riskLink+'</div><div class="cy-summary">'+[["直接下级基金",direct.length],["下级基金档案",new Set(children.filter(x=>!x.warning).map(x=>x.t)).size],["底层企业",companies.length],["待核对",issues.length]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join("")+'</div>'+(sample?(cut?"当前按 "+esc(cut)+" 回溯示例持仓。":"示例包含两级子基金和同一企业的两条投资路径。"):'<div class="cy-actions">'+source(root,child,"维护下级基金")+source(root,holding,"维护已投项目")+go("查看多层示例",page,"sample")+'</div>'));
  const check=issues.length?'<details open class="iv-check"><summary>待核对事项 · '+issues.length+'</summary>'+issues.map(x=>'<p>'+esc(x)+'</p>').join("")+'</details>':"";
  const explanation='<p class="muted">比例沿路径逐层相乘，同一企业的不同路径相加。优先采用登记权益比例，缺失时仅对基金按我方实缴 ÷ 基金实缴估算。企业按统一社会信用代码归并，缺失时按项目编号区分。未关联或重复的路径不计入合计。结果仅供核对。</p>';
  const detail=table(["投资路径","本层比例","依据","穿透比例","本层实缴 / 已投","来源"],rows.map(x=>[esc(x.names.join(" → ")),pct(x.part),esc(x.warning||(x.part===null?"缺失":x.basis)),pct(x.total)+(x.approx&&x.total!==null?"（估算）":""),fmt(x.amount),source(x.r,x.k,"查看底稿")]));
  const summary=table(["底层企业","路径数","合计权益比例","行业","来源项目"],companies.map(c=>[esc(first(c.p.企业全称,c.p.项目名称)),c.paths.length,pct(c.total)+(c.total!==null&&c.paths.some(x=>x.approx)?"（估算）":""),esc(first(c.p.清科行业)),[...c.projects].map(p=>link(p)).join(" / ")]));
  if(page==="下级基金"){
   const up=funds(d).filter(f=>current(d,f,child).some(n=>resolve(d,child,n)===root));
   return header+panel(heading("上级基金")+(up.map(f=>link(f)).join(" / ")||"该基金处于当前投资结构的顶层。"))+
    panel(children.length?heading("各层基金明细")+table(["层级","上级基金","下级基金","基金实缴","我方实缴","本层比例","依据","操作"],children.map(x=>[x.depth,link(x.r),x.t?link(x.t,x.t.基金名称):esc(x.n.基金名称),fmt(x.n[base]),fmt(x.n[paid]),pct(x.part),esc(x.warning||(!x.t||x.part===null?"待核对":x.basis)),sample?"演示":(x.t?go("下钻","下级基金",x.t.id):"")+source(x.r,child,"明细")]))+check:
     heading("本层直投项目")+ '<p class="muted">本基金未登记下级基金，以下为本层直接持有的企业。</p>'+summary+detail+check);
  }
  if(page==="数据穿透"){
   const clues=d[project].filter(p=>p.出资主体&&[root.基金名称,root.基金简称].includes(p.出资主体)&&!projects.includes(p)&&!entries(d,root,holding).some(e=>resolve(d,holding,e)===p));
   const actions=sample?'<strong>独立演示数据</strong>':archiveLink+source(root,child,"维护下级基金")+source(root,holding,"维护已投项目")+go("查看多层示例",page,"sample");
   const context='<div class="lens-links"><div class="pills">'+relatedPages+riskLink+'</div><div class="cy-actions">'+actions+'</div></div>';
   return top+panel(context+fundLens.view(d,root,sample,false,fundLens.modes.includes(group)?group:"投资路径",cut,detailMode==="world",detailMode))+panel(heading((cut?cut+" · ":"")+"底层企业汇总")+summary+explanation)+panel(heading("逐层计算明细")+detail)+(!cut&&clues.length?panel(heading("出资主体同名线索")+'<p>以下项目仅匹配出资主体名称，未计入当前持仓。</p>'+table(["项目","当前阶段","拟投资金额（万元）"],clues.map(p=>[link(p),esc(first(p.项目状态)),fmt(p.拟投资金额)]))):"");
  }
  const type=opts.includes(group)?group:opts[3];
  const ordered=[opts[3],...opts.slice(0,3),...opts.slice(4)];
  const reportActions=sample?"":(typeof ops!=="undefined"&&ops.enabled()?ops.open("报告设计","报告设计"):"")+(typeof strategyDesk!=="undefined"&&!scopedReader()?go("集团合并报告","驾驶舱","","集团合并报告"):"")+archiveLink+go("查看示例",page,"sample",type,type===quarterly.title?"2026Q3":"");
  const reportTypes=ordered.map((t,i)=>([0,4,8].includes(i)?'<small>'+({0:"基金运营",4:"投资分析",8:"综合汇报"})[i]+'</small>':"")+btn(t,"reportKind",t,t===type?"active":"")).join("");
  const reportTop=exporting?"":'<div class="report-context"><h1>投资报告</h1>'+selector+'<div class="report-links">'+reportActions+relatedPages+go("当前组合投后风险","投后管理",key,"组合风险")+'</div></div>'+
   '<section class="panel report-types"><div class="iv-type-list" role="group" aria-label="报告类型">'+reportTypes+'</div></section>';
  const controls=select=>panel('<div class="bar iv"><select id="iv-type" aria-label="报告类型">'+ordered.map(t=>'<option '+(t===type?"selected":"")+'>'+esc(t)+'</option>').join("")+'</select>'+select+'<div class="spacer"></div>'+btn("打印 / PDF","ivPrint")+btn("下载报告","ivDownload",type,"primary")+'</div>',"report-toolbar");
  if(type===quarterly.title){
   if(sample)quarterly.sampleData(d);
   return reportTop+quarterly.render({d,root,sample,projects,companies,issues,detail,summary,kind,exporting,controls});
  }
  const dates=riskReport?riskDates:[...new Set(projects.flatMap(p=>entries(d,p,"财务情况").map(n=>n.报表期间)).filter(Boolean))].sort().reverse();
  const period=dates.includes(sub)?sub:"";
  if(exporting&&[opts[0],opts[2]].includes(type)&&sub&&!period)return "";
  const financial=projects.flatMap(p=>entries(d,p,"财务情况").filter(n=>!period||n.报表期间===period).map(n=>[link(p),esc(n.报表期间),esc(n.币种),fmt(n.本年累计营业收入),fmt(n.本年累计净利润),fmt(n.总资产),fmt(n.总负债)]));
  const related=new Map(projects.map(p=>[p.id,p]));
  const progress=riskCut?intakeCore.riskAt(d,riskCut,related):intakeCore.riskDetails(d,day(),related);
  const cases=progress.map(x=>{
   const latest=x.events.at(-1);
   return [link(related.get(x.target)),esc(x.text),esc(x.owner||(x.status==="待分派"?"待分派":"—")),esc(x.due||"—"),
    esc(x.status+(x.late?" · 逾期":"")),esc(latest?[latest.date,latest.actor,latest.reason].join(" · "):x.prior||"—")];
  });
  const risk=projects.flatMap(p=>entries(d,p,"重大风险事项").filter(n=>!riskCut||n.发生日期&&n.发生日期<=riskCut).map(n=>[link(p),esc(n.发生日期),esc(n.风险级别),esc(n.风险内容),esc(riskCut?progress.find(x=>x.target===p.id&&x.risk===n.id)?.status||"历史状态待核":intakeCore.riskState(n))]));
  const open=progress.filter(x=>x.status!=="已销号");
  const reviewText="截至 "+(riskCut||day())+"，纳入跟踪 "+cases.length+" 项，其中未销号 "+open.length+" 项，逾期 "+open.filter(x=>x.late).length+" 项。"+(riskCut?"按期末持仓和已登记的发生日、分派及复核记录回溯。缺少事项日期的不计入，无法还原的状态待核。":"含已销号记录。");
  const lp=entries(d,root,"认缴/实缴信息");
  const lpIndex=detailMode?lp.findIndex(n=>n.id&&"lp-"+n.id===detailMode):lp.length===1||(!sample&&typeof showingDemo!=="undefined"&&showingDemo)?0:-1;
  const recipient=lp[lpIndex];
  const lpSelect=type===opts[1]?'<label>报告对象 <select id="iv-lp"><option value="">请选择投资人</option>'+lp.map((n,i)=>'<option value="lp-'+esc(n.id)+'" '+(i===lpIndex?"selected":"")+'>'+esc(n.投资人名称)+' · '+(i+1)+'</option>').join("")+'</select></label>':"";
  if(type===opts[1]&&!recipient){
   if(exporting)return "";
   const bulk=lp.length&&!sample?reportStudio.batchButton(type).map(([label,id])=>btn(label,"rs-"+id)).join(""):"";
   return reportTop+controls(lpSelect+reportLibrary.lpPeriods(sub))+panel("<p>请选择一位投资人查看报告。未找到有效的出资记录时，请核对投资人管理档案。</p>"+bulk);
  }
  if(type===opts[1]||reportLibrary.titles.includes(type))return reportLibrary.render({d,root,type,sample,exporting,controls,top:reportTop,recipient,lpSelect});
  const operations=heading("出资与运营")+table(["基金认缴","基金实缴","已投资金额","基金经理","基金状态"],[[fmt(root.基金认缴规模),fmt(root.基金实缴规模),fmt(root.已投资金额),esc(root.基金经理),esc(root.基金状态)]]);
  const coverage=new Set(projects.filter(p=>entries(d,p,"财务情况").some(n=>!period||n.报表期间===period))).size;
  const levels=[...new Set(risk.map(row=>row[2]||"未分类"))];
  const chart=type===opts[2]?reportCharts.bars("风险记录分布",levels,levels.map(k=>risk.filter(x=>(x[2]||"未分类")===k).length),"条"):reportCharts.bars("按路径折算的企业投资成本",companies.slice().sort((a,b)=>(b.exposure??-1)-(a.exposure??-1)).slice(0,10).map(c=>c.p.企业简称||c.p.项目名称||"未命名"),companies.slice().sort((a,b)=>(b.exposure??-1)-(a.exposure??-1)).slice(0,10).map(c=>c.exposure),"万元");
  const body=reportStudio.layout(type,quarterly.cover(type,root,period||"全部期间",sample,"内部复核稿")+
   heading("管理摘要")+'<div class="qr-call">直接登记下级基金 '+direct.length+' 支，已关联底层企业 '+companies.length+' 家。财报覆盖 '+coverage+' / '+projects.length+' 个项目，重大风险记录 '+risk.length+' 条，关系待核对 '+issues.length+' 项。</div>'+
   '<p>按生成时的档案统计，财报筛选仅适用于企业财务数据。金额单位为万元。</p>'+chart+
   (type===opts[2]?"":operations+heading("投资组合")+summary+explanation)+heading("重大风险事项")+table(["项目","日期","级别","风险内容","状态"],risk)+(!riskCut&&d.settings.clauses?.length?clauseBook.report(d,projects,day()):"")+heading("企业财务 · "+esc(period||"全部期间"))+table(["项目","报表期间","币种","累计营收","累计净利润","总资产","总负债"],financial)+
   (type===opts[0]?heading("附录 · 投资路径")+detail:"")+(type===opts[2]?heading("整改进度与复核")+("<p>"+esc(reviewText)+"</p>")+table(["项目","事项","责任人","期限","状态","最近处理意见"],cases):""),{root,d,projects,companies,period:period||"全部期间",filter:period,riskCut,progress})+check+'<p>数据来源为基金档案、投资关系、项目财务及风险事项。空白或缺失数据不作零值处理。</p></div>';
  if(exporting)return '<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(type)+'</title><style>'+quarterly.css+'</style>'+body+'</html>';
  return reportTop+controls(lpSelect+'<select aria-label="财报期间" id="iv-period"><option value="">'+(riskReport?"当前持仓 · 全部期间":"全部期间")+'</option>'+dates.map(x=>'<option '+(period===x?"selected":"")+'>'+esc(x)+'</option>').join("")+'</select>')+reportStudio.versionTools(type)+panel('<style>'+quarterly.css+'</style>'+body,"iv-paper");
 }
 document.addEventListener("click",e=>{
  const b=e.target.closest('[data-a="ivDownload"],[data-a="ivPrint"]');if(!b)return;
  if(b.dataset.a==="ivPrint"){window.print();return}
  const html=screen(true);if(!html)return notice("请先选择一位投资人");
  download(new Blob([html],{type:"text/html;charset=utf-8"}),b.dataset.v+"-"+(rid==="sample"?"示例-":"")+day()+".html");
 });
 return {mandates,ownTrace,verifyOwn,entityKey,groupTrace,compare,resolve,hierarchy,setBranch,pages,extra,validate,screen,trace,example};
})();
