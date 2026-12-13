"use strict";
// All projections read from the current (possibly scoped) workspace.
const investmentReview=(()=>{
 const fmt=n=>n==null?"待核":n.toLocaleString("zh-CN",{maximumFractionDigits:4});
 const pct=n=>n==null?"待核":(n*100).toLocaleString("zh-CN",{maximumFractionDigits:2})+"%";
 const number=x=>x==null||!String(x).trim()||!Number.isFinite(+x)||+x<0?null:+x;
 const name=r=>r.基金简称||r.基金名称||r.企业全称||r.项目名称||r.id;
 const routeTo=(text,...args)=>btn(text,"cloudGo",JSON.stringify(args),"link");
 const metrics=r=>{
  const [pledged,paid,used]=[r.基金认缴规模,r.基金实缴规模,r.已投资金额].map(number);
  return {pledged,paid,used,raised:pledged&&paid!=null?paid/pledged:null,ratio:paid&&used!=null?used/paid:null};
 };
 const bar=(n,label)=>'<div class="ir-meter"><div><span>'+label+'</span><b>'+pct(n)+'</b></div><div class="ir-track"><i style="width:'+Math.min(100,100*(n||0))+'%"></i></div></div>';
 function life(r){
  const n=db.notes[r.id]||{},m=metrics(r),events=[];
  const info=n.台账补录?.find(t=>t.report===page+"台账报表")?.values||{};
  function add(date,label,desc=""){
   if(/^\d{4}-\d\d-\d\d$/.test(date))events.push({date,label,desc});
  }
  for(const k of ["成立时间","工商登记时间","备案时间","投资期到期日","退出期到期日","延长期到期日","工商到期日期","清算日期","注销日期"]){
   add(r[k]||info["存续期 / "+k]||info["设立时间 / "+k],k);
  }
  for(const x of [...n.已投子基金信息||[],...n.已投项目信息||[]]){
   const label=x.基金名称||x.项目名称||"关联投资";
   add(x.生效日期,"投资生效",label);
   for(const e of x.权益变更||[])add(e.date,e.type,label);
   add(x.失效日期,"持有关系结束",label);
  }
  for(const t of n.现金流||[]){
   const amount=number(t["发生金额（万元）"]);
   add(t.发生时间,t.业务类型||t.类型,[t.往来单位,t.类型,amount===null?"金额待核":fmt(amount)+" 万元"].filter(Boolean).join(" · "));
  }
  const now=day(),list=events.sort((a,b)=>a.date.localeCompare(b.date)),future=list.filter(x=>x.date>now),past=list.filter(x=>x.date<=now).reverse();
  const line=x=>'<li><time>'+x.date+'</time><b>'+esc(x.label)+'</b><span>'+esc(x.desc)+'</span></li>';
  return '<div class="ir-life"><div class="ir-pair">'+bar(m.raised,"实缴 / 认缴")+bar(m.ratio,"已投资 / 实缴")+'</div><p>使用进度按基金档案累计金额计算，未扣除回款。'+(m.ratio>1?"已投资超过实缴，请核对循环投资及资金来源。":"")+'</p>'+
   '<div class="ir-milestones"><div>当前阶段<b>'+esc(r.基金状态||"待登记")+'</b></div><div>最近记录<b>'+(past.length?past[0].date+"　"+esc(past[0].label):"未登记")+'</b></div><div>下一节点<b>'+(future.length?future[0].date+"　"+esc(future[0].label):"未登记")+'</b></div></div>'+
   (list.length?'<details><summary>查看时间轴 · '+past.length+' 条记录，'+future.length+' 个计划节点</summary><ol>'+future.map(line).join("")+'<li class="ir-now"><time>'+now+'</time>今天 · 以下为历史记录</li>'+past.map(line).join("")+'</ol></details>':"")+'</div>';
 }
 function compare(id){
  const funds=[...db.自管基金,...db.参股基金],selected=id||funds[0]?.id;
  if(!funds.length)return notice("请先登记基金");
  const choices=funds.map(f=>'<label><input type="checkbox" value="'+esc(f.id)+'"> '+esc((db.自管基金.includes(f)?"自管":"参股")+" · "+name(f))+'</label>').join("");
  modal("基金对比",'<div class="ir-compare"><div class="ir-picks">'+choices+'</div><div class="ir-controls"><span>选择 1 至 6 支基金 · 金额单位为万元</span><select aria-label="对比排序"><option value="ratio">资金使用率从高到低</option><option value="paid">实缴从高到低</option><option value="used">已投资从高到低</option></select></div><div class="ir-result"></div><p>底层企业按各基金当前持仓分别去重，母子基金可能重叠，请勿直接加总。</p></div>');
  const root=$(".ir-compare"),boxes=[...root.querySelectorAll("input")];
  const ids=[selected,...funds.filter(f=>f.id!==selected).slice(0,2).map(f=>f.id)];
  boxes.forEach(b=>b.checked=ids.includes(b.value));
  root.onchange=()=>{
   const key=root.querySelector("select").value;
   const rows=funds.filter((f,i)=>boxes[i].checked).map(r=>({r,...metrics(r)})).sort((a,b)=>(b[key]??-1)-(a[key]??-1));
   boxes.forEach(b=>b.disabled=!b.checked&&rows.length>=6);
   root.querySelector(".ir-result").innerHTML=rows.length?table(["基金","阶段","认缴","实缴","已投资","实缴进度","资金使用率","底层企业"],rows.map(x=>[
    routeTo(name(x.r),db.自管基金.includes(x.r)?"自管基金":"参股基金",x.r.id),esc(x.r.基金状态),fmt(x.pledged),fmt(x.paid),fmt(x.used),pct(x.raised),bar(x.ratio,""),investor.trace(db,x.r).companies.length+" 家"
   ])):"请选择要对比的基金";
  };
  root.addEventListener("click",e=>{if(e.target.closest("[data-a=cloudGo]"))$("#modal").close()});
  root.onchange();
 }
 function healthRows(data,today,signals){
  const cases=intakeCore.riskDetails(data,today);
  // Scores are triage rules, not valuations. A delegated alert is counted once.
  return data.直投项目管理.filter(p=>intakeCore.managed(data,p.项目状态)).map(p=>{
   const tasks=cases.filter(c=>c.target===p.id&&c.status!=="已销号");
   const linked=new Set((data.settings.collaboration||[]).filter(t=>tasks.some(c=>c.id===t.id)).map(t=>t.signal));
   const alerts=signals.filter(x=>x.owner===p.id);
   const factors=tasks.map(c=>({title:c.text,loss:c.late?35:c.level==="高"?30:12,task:c}));
   for(const x of alerts){
    const delegated=linked.has(x.id);
    const factor=delegated?factors.find(f=>f.task?.id===(data.settings.collaboration||[]).find(t=>t.signal===x.id&&tasks.some(c=>c.id===t.id))?.id):null;
    const loss=x.level==="高"?30:x.level==="中"?15:x.level==="待核实"?0:8;
    if(factor){factor.loss=Math.max(factor.loss,loss);continue}
    factors.push({title:x.body,loss,alert:x});
   }
   const score=Math.max(0,100-factors.reduce((a,x)=>a+x.loss,0));
   const late=tasks.filter(c=>c.late).length;
   const color=late||score<70||factors.some(x=>x.loss>=30)?"红灯":score<90||alerts.some(x=>["材料缺口","重复财报"].includes(x.type)||x.level==="待核实")?"黄灯":"绿灯";
   return {p,score,late,color,factors,tasks};
  }).sort((a,b)=>b.late-a.late||a.score-b.score);
 }
 function health(signals){
  const now=day(),rows=healthRows(db,now,signals),targets=new Set(rows.map(x=>x.p.id));
  const trend=[];
  for(let i=5;i>=0;i--){
   const end=i?new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-i,0)).toISOString().slice(0,10):now;
   const open=intakeCore.riskAt(db,end,targets).filter(x=>x.status!=="已销号");
   trend.push({end,total:open.length,late:open.filter(x=>x.late).length});
  }
  const max=Math.max(1,...trend.map(x=>x.total));
  const figures=trend.map(t=>'<div title="'+t.end+'"><span>'+t.total+' / '+t.late+'</span><i style="height:'+Math.max(1,t.total*50/max)+'px"><em style="height:'+(t.total?100*t.late/t.total:0)+'%"></em></i>'+t.end.slice(2,7).replace("-",".")+'</div>').join("");
  const selected=detailMode==="已逾期"?4:0;
  const pills=["全部","红灯","黄灯","绿灯","已逾期"].map((label,i)=>{
   const count=rows.filter(x=>i===0||(i===4?x.late:x.color===label)).length;
   return '<button type="button" data-health="'+i+'" aria-pressed="'+(selected===i)+'">'+label+' '+count+'</button>';
  }).join("");
  const body=rows.map(x=>{
   const actions=x.factors.map(f=>{
    const t=f.task,a=f.alert;
    const link=t?btn(t.status+" · 查看处置","inbox-resolve",t.id,"link"):a.clause?btn("查看条款","cl-detail",a.clause,"link"):
     (db.settings.collaboration||[]).some(o=>o.signal===a.id&&o.target===a.owner)?routeTo("核对项目","直投项目管理",x.p.id,a.section,a.tab,"post"):writable()?btn("交办","watchAssign",a.id,"link"):"";
    return '<div><strong>−'+f.loss+'</strong> '+esc(f.title)+(t?'<p>'+esc([t.owner||"待分派",t.due,t.late?"逾期 "+Math.round((Date.parse(now)-Date.parse(t.due))/86400000)+" 天":""].filter(Boolean).join(" · "))+'</p>':"")+link+'</div>';
   }).join("");
   return '<details '+(selected&&!x.late?"hidden ":"")+'data-light="'+["","红灯","黄灯","绿灯"].indexOf(x.color)+'" data-late="'+x.late+'"><summary><b>'+x.color+' · '+x.score+'</b> '+esc(name(x.p))+'<span>'+x.tasks.length+' 项整改'+(x.late?"　逾期 "+x.late+" 项":"")+'</span></summary><div>'+routeTo("进入投后档案","直投项目管理",x.p.id,"企业概况","","post")+(actions||"　当前未触发筛查规则")+'</div></details>';
  }).join("");
  return panel('<div class="ir-health"><div class="ir-pair"><div><h3>企业健康评分</h3><p>按在管直投项目筛查，优先显示逾期事项。展开查看扣分和整改责任人。</p><details class="ir-rule"><summary>查看评分口径</summary>从 100 分起扣至 0 分。高风险扣 30，中等预警扣 15，关注扣 8，待核实线索不扣分。普通未销号事项扣 12，逾期扣 35，同一预警和交办取较高扣分。高风险、逾期或低于 70 红灯，低于 90、缺报、重复财报或待核实黄灯，其余绿灯。仅用于内部排查。</details></div><div><b>近六月未销号 / 逾期</b><div class="ir-trend">'+figures+'</div><small>当前在管范围 · 按月末还原有日期的记录，当月截至今天</small></div></div><div class="ir-controls">'+pills+'</div><div class="ir-list">'+body+'</div><p class="ir-empty">该范围暂无项目</p></div>');
 }
 document.addEventListener("click",e=>{
  const b=e.target.closest("[data-health],[data-a=ir-compare]");
  if(!b)return;
  if(b.dataset.a)return compare(b.dataset.v);
  const box=b.closest(".ir-health"),k=b.dataset.health;
  box.querySelectorAll("[data-health]").forEach(x=>x.setAttribute("aria-pressed",x===b));
  box.querySelectorAll("[data-light]").forEach(x=>x.hidden=k==="4"?!+x.dataset.late:k!=="0"&&x.dataset.light!==k);
 });
 function reminders(){
  const now=day(),active=new Set(db.直投项目管理.filter(p=>intakeCore.managed(db,p.项目状态)).map(p=>p.id));
  const due=intakeCore.riskDetails(db,now,active).filter(c=>c.status!=="已销号"&&c.due&&Number.isFinite(Date.parse(c.due))&&Date.parse(c.due)-Date.parse(now)<=7*86400000).sort((a,b)=>a.due.localeCompare(b.due));
  if(!due.length)return "";
  const late=due.filter(c=>c.late).length;
  return '<div class="ir-reminder"><b>投后整改</b><span>已逾期 '+late+' 项　7 天内到期 '+(due.length-late)+' 项</span><span>'+esc(due[0].name+' · '+(due[0].owner||"待分派")+' · '+due[0].due)+'</span>'+routeTo(late?"查看逾期整改":"查看整改台账","投后管理","","风险监测","",late?"已逾期":"未销号")+'</div>';
 }
 return {life,health,healthRows,metrics,reminders};
})();
