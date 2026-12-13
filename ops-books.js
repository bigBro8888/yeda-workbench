"use strict";
const opsBooks=(()=>{
 const {btnOp:b,jump,source,panelOf:card,note,badge,metrics,select,form,put,get,list,num,ratio,sum,viewTitle,M}=ops;
 const pct=(x,y)=>x==null||y==null||!y?"待核":num(100*(x-y)/Math.abs(y),"%");

 const edit=(k,t,id)=>b(t,k,id,"link");
 const company=x=>[x.p.id,viewTitle(x.p)];
 const amount=(k,t)=>[k,t,"number"];
 const money=f=>M.val(f["发生金额（万元）"]);
 function reviews(c){
  const xs=c.active.map(x=>({...x,g:get("goal",x.p.id+c.q)}));
  const count=xs.filter(x=>x.sales!=null&&x.g.sales!=null);
  const lag=count.filter(x=>x.sales<x.g.sales);
  const metric=(t,key)=>[t,num(sum(count,x=>x[key])), "目标 "+num(sum(count,x=>x.g[key]))];
  const val=x=>x.values[0]?.估值基准日===c.cut?x.value:null;
  return metrics([["已投项目",xs.length,"截至 "+c.cut],metric("可比累计营收","sales"),["营收未达标",lag.length+" 家","可比 "+count.length+" 家"],["待补预测或财报",xs.length-count.length,"不按零处理"]])+
   card("投决假设与实际表现",note("本年累计口径。差异率为实际减目标后除以目标绝对值。点击偏差分析核对预测依据与经营变化。")+
    table(["企业","营收目标","实际营收","营收差异","利润差异","估值差异","操作"],xs.map(x=>[source(x.p),num(x.g.sales),num(x.sales),badge(pct(x.sales,x.g.sales),x.sales!=null&&x.sales<x.g.sales),pct(x.profit,x.g.profit),pct(val(x),x.g.value),edit("review","偏差分析",x.p.id)+edit("goal","维护预测",x.p.id)])));
 }
 function alerts(c){
  const rule=get("rule","main"),data=c.a.entities.filter(x=>x.exposure!=null),base=sum(data,x=>x.exposure);
  const rows=[];
  for(const [k,title,key] of [["firm","单一企业","企业全称"],["sector","行业","清科行业"],["city","地区","运营主体所在地"]]){
   const groups=new Map();
   for(const x of data){
    const name=x.p[key]||"未分类",id=k==="firm"?investor.entityKey(x.p):name;
    if(!groups.has(id))groups.set(id,{name,xs:[]});groups.get(id).xs.push(x);
   }
   for(const {name,xs} of groups.values()){
    const total=sum(xs,x=>x.exposure),limit=rule[k];
    const deny=(k==="sector"?rule.deny:k==="city"?rule.regions:"")?.split(/[,，、]/).map(s=>s.trim()).includes(name);
    const status=deny?"限制清单":!base?"待核":total>limit*base/100?"超限":"范围内";
    rows.push({title,name,total,limit,base,status,xs});
   }
  }
  return rows.sort((a,b)=>Number(a.status==="范围内")-Number(b.status==="范围内")||b.total-a.total);
 }
 function limits(c){
  const rows=alerts(c),rule=get("rule","main"),alertsOnly=rows.filter(x=>x.status!=="范围内");
  return metrics([["需核对",alertsOnly.length+" 项","管理规则试算"],["企业上限",num(rule.firm,"%"),"单一企业"],["行业上限",num(rule.sector,"%"),rule.deny],["区域上限",num(rule.city,"%"),rule.regions]])+
   card("持仓集中度检查",note("按季末已知穿透成本计算。"+c.a.entities.filter(x=>x.exposure==null).length+" 家成本不全。限制清单匹配行业及城市全称。仅提醒，不阻止原业务审批。")+
   table(["对象","名称","折算成本","占比","上限","结果","涉及企业"],(sub==="异常"?alertsOnly:rows).map(x=>[x.title,esc(x.name),num(x.total),ratio(x.total,x.base),num(x.limit,"%"),badge(x.status,x.status!=="范围内"),x.xs.map(y=>source(y.p)).join(" ")])),select("sub","范围",["全部","异常"],sub)+b("拟投检查","precheck")+b("配置限额","rule","","primary"));
 }
 function budgets(c,year=c.year,cut=c.cut){
  return c.fs.map(f=>{
   const budget=get("budget",f.id+year),cash=(db.notes[f.id]?.现金流||[]).filter(r=>r.类型==="付款"&&r.发生时间?.startsWith(year)&&r.发生时间<=cut);
   const actual=kind=>sum(cash.filter(r=>r.业务类型===kind),money);
   const paid=actual("注资缴款"),fee=actual("基金管理费"),payout=actual("基金分配");
   return {f,budget,paid,fee,payout,cash};
  });
 }
 function annual(c){
  const y=/^20\d\d$/.test(sub)?sub:c.year,cut=y===c.year?c.cut:y+"-12-31";
  const rows=budgets(c,y,cut);
  const plan=sum(rows,x=>x.budget.investment),paid=sum(rows,x=>x.paid);
  return metrics([["投资计划",num(plan),y+" 年度"],["投资已执行",num(paid),"余额 "+num(plan-paid)+" · "+ratio(paid,plan)],["管理费已付",num(sum(rows,x=>x.fee)),"年度预算 "+num(sum(rows,x=>x.budget.fee))],["已分配",num(sum(rows,x=>x.payout)),"截至 "+cut]])+
   card("年度预算执行",note("基金逐支统计，不抵销内部投资。管理费和分配列按实际付款 / 年度预算展示。")+
    table(["基金","投资计划","实际投资","剩余","执行率","管理费","分配","核对"],rows.map(x=>[source(x.f),num(x.budget.investment),num(x.paid),x.budget.investment==null?"待编制":badge(num(x.budget.investment-x.paid),x.paid>x.budget.investment),ratio(x.paid,x.budget.investment),num(x.fee)+" / "+num(x.budget.fee),num(x.payout)+" / "+num(x.budget.payout),edit("budget","编制",x.f.id)+edit("payments","付款明细",x.f.id)])),select("sub","预算年度",[...new Set([...c.qs.map(x=>x.slice(0,4)),String(+c.year+1)])],y));
 }
 function exits(c){
  return c.active.map(x=>{
   const proposal=get("exit",x.p.id),ledger=(x.n.项目回收款||[]).filter(z=>z.状态==="审批通过"&&/转让|回购|清算|退出|减持/.test(z.回收款类型)&&z.时间<=c.cut);
   const sales=capitalBook.disposals(db,x.p.id).filter(({r})=>r.effective<=c.cut);
   const plan=sales.length?{...proposal,date:sales.map(({r})=>r.到期日).sort()[0],method:[...new Set(sales.map(({r})=>r.method))].join("、"),stage:"交割应收",expected:sum(sales,y=>+y.r["应收金额（万元）"])+sum(ledger.filter(z=>!z.退出编号),z=>+z["金额(万元)"])}:proposal;
   const paid=sum(ledger,z=>z["金额(万元)"]),due=Math.max(0,(plan.expected??0)-paid);
   return {...x,plan,paid,due,late:sales.length?sales.some(({f,r})=>r.到期日<c.cut&&cashAudit.balance(db,f.id,"退出应收",r,c.cut).remaining>0n):plan.date<c.cut&&due>.005,ledger};
  }).sort((x,y)=>(x.plan.date||"9999").localeCompare(y.plan.date||"9999"));
 }
 function exitView(c){
  const xs=exits(c);
  const rows=xs.filter(x=>sub==="未收齐"?x.due>0:sub==="逾期"?x.late:true);
  return metrics([["计划退出总额",num(sum(xs,x=>x.plan.expected)),"登记方案"],["实际退出回款",num(sum(xs,x=>x.paid)),"剔除现金分红"],["待收",num(sum(xs,x=>x.due)),"逐笔核对"],["逾期",xs.filter(x=>x.late).length+" 家","截至 "+c.cut]])+
   card("退出时间表",table(["计划日期","企业","方式","阶段","计划金额","已收","待收","操作"],rows.map(x=>[esc(x.plan.date),source(x.p),esc(x.plan.method),badge(x.late?"逾期":x.plan.stage||"待登记",x.late),num(x.plan.expected),num(x.paid),num(x.plan.expected==null?null:x.due),edit("exit","方案",x.p.id)+edit("compare","比选与回款",x.p.id)])),select("sub","状态",["全部","未收齐","逾期"],sub));
 }
 function valuationSubjects(c,funds){
  if(!funds)return c.active;
  return c.a.rows.map(r=>{
   const values=(db.notes[r.f.id]?.基金估值||[]).filter(x=>quarterly.index(x.定期估值季度)!=null&&quarterly.index(x.定期估值季度)<=c.idx)
    .map(x=>({...x,估值基准日:fundReturns.end(quarterly.index(x.定期估值季度)),"最新整体估值（万元）":x["期末净资产（万元）"],"未退出部分公允价值（万元）":x["在投估值（万元）"]})).sort((a,z)=>z.估值基准日.localeCompare(a.估值基准日));
   return {p:r.f,values,value:r.close};
  });
 }
 function valuations(c){
  const funds=sub==="基金净资产";
  const xs=valuationSubjects(c,funds).map(x=>{
   const id=x.p.id+c.q,r=get("valuation",id),prior=x.values.find(y=>y.估值基准日<c.cut);
   const current=x.values[0]?.估值基准日===c.cut?x.value:null,prev=M.val(prior?.["最新整体估值（万元）"]);
   const n=r.amount??current;
   return {...x,id,r,current,prev,n,flag:n!=null&&prev>0&&n<.9*prev};
  });
  return card(funds?"基金净资产复核":"项目估值复核",note("相对最近一期下调超过 10% 时提示复核。审批通过值存入独立复核簿，保留原始台账。已关账季度须先更正。")+
   table([funds?"基金":"企业","上期","当季原值","建议值","变化","方法","状态","操作"],xs.map(x=>[source(x.p),num(x.prev),num(x.current),num(x.r.amount),badge((x.flag?"减值关注 ":"")+pct(x.n,x.prev),x.flag),esc(x.r.method||x.values[0]?.估值方式),esc(x.r.status||"待提交"),(x.r.status==="待复核"?edit("approve","复核",x.p.id):edit("valuation","调整",x.p.id))+edit("history","历史",x.p.id)])),select("sub","估值对象",["项目估值","基金净资产"],sub));
 }
 function growth(c){
  const xs=c.active.filter(x=>x.row.id&&x.base.id),keys=["本年累计营业收入","本年累计净利润","就业人数","缴纳税费"];
  const id=xs.find(x=>x.p.id===sub)||xs[0];
  if(!id)return card("企业成长","该季度无可比企业");
  const x=id;
  return metrics(keys.map(k=>[k,num(M.val(x.row[k])), "较投资当季 "+pct(M.val(x.row[k]),M.val(x.base[k]))]))+
   card("企业成长对照",note("投资当季与所选季度对比，营收、利润和税费均为年初至该季度累计值。跨不同季度时累计时长不同。缺少任一期报表的 "+(c.active.length-xs.length)+" 家未列入。")+
   table(["指标",M.label(x.initial),c.q,"变动"],[["企业整体估值",M.val(x.p.投后估值),x.values[0]?.估值基准日===c.cut?x.value:null],...keys.map(k=>[k,M.val(x.base[k]),M.val(x.row[k])])].map(([k,a,z])=>[k,num(a),num(z),pct(z,a)]))+source(x.p),select("sub","企业",xs.map(company),x.p.id))+
   card("组合企业贡献",table(["企业","所属行业","就业人数","区内就业","区内税费","核对"],xs.map(r=>[source(r.p),esc(r.p.清科行业),num(M.val(r.row.就业人数)),num(M.val(r.row.其中区内就业人数)),num(M.val(r.row.其中区内缴纳税费)),edit("focus","查看成长",r.p.id)])));
 }
 function leads(c){
  const rows=list("lead").filter(l=>c.ps.some(p=>p.id===l.id)),done=rows.filter(l=>l.stage==="已落地"),funds=[...new Set(rows.map(l=>l.source))];
  const names=["接洽","洽谈","考察","已签约","已落地","终止"];
  const chosen=names.includes(sub)?rows.filter(r=>r.stage===sub):rows;
  return metrics([["招商资源",rows.length+" 个","关联投资档案"],["已落地",done.length+" 家","当前状态"],["实际到资",num(sum(done,l=>l.paid)),"已落地"],["新增就业",num(sum(done,l=>l.jobs)," 人"),"已落地登记"]])+
   card("招商项目库",note("按当前招商台账展示。选择已有投资项目登记招商进展，承诺与实际分列，正式返投认定在国资绩效中办理。")+
   table(["企业","目标区域","来源基金","进度","落地期限","到资 / 承诺","就业 / 目标","税收 / 目标","负责人","操作"],chosen.map(l=>[source(c.ps.find(p=>p.id===l.id)),esc(l.area),esc(l.source),badge(l.stage),esc(l.deadline),num(l.paid)+" / "+num(l.plan),num(l.jobs)+" / "+num(l.targetJobs),num(l.tax)+" / "+num(l.targetTax),esc(l.owner),edit("lead","跟进",l.id)])),select("sub","进度",["全部",...names],sub)+b("关联招商项目","newLead","","primary"))+
   card("基金招商贡献排名",table(["来源基金","落地企业","实际到资","就业","税费"],funds.map(f=>[f,done.filter(l=>l.source===f)]).map(([f,r])=>[esc(f),r.length,...["paid","jobs","tax"].map(k=>sum(r,x=>x[k]))]).sort((a,b)=>b[2]-a[2])),jump("核对返投认定","驾驶舱","","国资绩效"));
 }
 function mapView(c){
  const all=c.a.entities.map(e=>({...e,...c.xs.find(x=>x.p===e.p),projects:[e.p]})),filters=sub.split("|");
  const keys=["province","city","district","industry"];
  const filter=(x,i)=>!filters[i]||(i===3?x.p.清科行业:x[keys[i]])===filters[i];
  let xs=all,controls="";
  keys.forEach((k,i)=>{
   const opts=[...new Set(xs.map(x=>i===3?x.p.清科行业:x[k]).filter(Boolean))];
   controls+=select("map",["省份","城市","区县","行业"][i],[["","全部"],...opts],filters[i]);
   xs=xs.filter(x=>filter(x,i));
  });
  const regions=[...new Set(all.map(x=>x.city))];
  const claims=(db.settings.policyClaims||[]).filter(r=>r.status==="已认定");
  const paths=x=>'<p>'+source(x.p)+'　'+esc(x.p.清科行业)+'　'+num(x.exposure)+' 万元　'+[...new Set(x.paths.map(path=>path.r))].map(source).join(" ")+'</p>';
  const trend=c.qs.slice().reverse().map(q=>({q,a:M.portfolio(db,c.fs,quarterly.index(q)).entities.filter(y=>xs.some(x=>x.p===y.p))}));
  return card("投资布局",'<div class="op-row">'+controls+'</div>'+note("选择季度回看当期持仓。区县为演示归属，烟台为本地。下图使用项目登记坐标，重合位置合并显示。")+
   metrics([["已投企业",xs.length,"穿透去重"],["已知成本",num(sum(xs,x=>x.exposure)),"万元"],["本地企业",xs.filter(x=>x.city==="烟台").length,"烟台"],["外地企业",xs.filter(x=>x.city!=="烟台").length,"含待核地区"]])+
   portfolioMap.map(xs,x=>source(x),paths,filters[4]==="world")+
   table(["地区","企业","产业","穿透成本","当前返投认定额","操作"],regions.map(r=>[r,xs.filter(x=>x.city===r)]).filter(([,v])=>v.length).map(([r,v])=>[esc(r),v.map(x=>source(x.p)).join(" "),esc([...new Set(v.map(x=>x.p.清科行业))].join("、")),num(sum(v,x=>x.exposure)),num(sum(claims.filter(l=>v.some(x=>x.p.id===l.project)&&l.region===r),l=>l.amount)),edit("focus","聚焦",v[0].province+"|"+r)])),edit("focus","重置范围",""))+
   card("所选企业历史布局",'<div class="qr">'+reportCharts.trend("历史持仓成本",trend.map(t=>t.q),[{name:"穿透成本",values:trend.map(t=>sum(t.a,x=>x.exposure))}],"万元")+'</div>');
 }
 function filterMap(c,e){
  const all=[...document.querySelectorAll('[data-ops=map]')],i=all.indexOf(e);
  ops.route(c.tab,all.map((x,j)=>j>i?"":x.value).join("|"));
 }
 document.addEventListener("click",e=>{
  const b=e.target.closest(".op .pm-map button");
  if(!b)return;
  if(b.dataset.mapScale)ops.route("投资地图",[...document.querySelectorAll('[data-ops=map]')].map(x=>x.value).concat(b.dataset.mapScale).join("|"));
  else if(b.dataset.point){
   const row=b.closest(".pm-map").querySelectorAll(".pm-item")[+b.dataset.point];
   row.open=true;row.scrollIntoView({block:"nearest"});
  }
 });
 function screen(c){
  return ({"投决复盘":reviews,"投资限额":limits,"年度预算":annual,"估值管理":valuations,"退出管理":exitView,"企业成长":growth,"投资地图":mapView,"招商管理":leads})[c.tab]?.(c);
 }
 const txt=["reason","依据及说明"];
 function action(c,a,id){
  const funds=c.tab==="估值管理"&&sub==="基金净资产";
  const x=(funds?valuationSubjects(c,true):c.xs).find(x=>x.p.id===id),p=x?.p,subject=p?viewTitle(p):"",key=id+c.q,goal=get("goal",key);
  const year=/^20\d\d$/.test(sub)?sub:c.year;
  const blocked=()=>{if(c.s.closed[c.q]?.locked)throw Error("本季度已关账，请先在季度关账中发起更正")};
  const editRow=(title,k,index,defs,defaults={},desc="",transform=x=>x)=>form(title,defs,get(k,index,defaults),v=>put(k,index,transform(v),title),desc);
  switch(a){
   case "goal":blocked();editRow("投决假设 · "+subject,"goal",key,[amount("sales","营收目标"),["profit","利润目标","number",-1e10],amount("value","整体估值目标"),txt]);break;
   case "review":{
    const v=x.values[0]?.估值基准日===c.cut?x.value:null;
    const rows=[["营收",goal.sales,x.sales],["净利润",goal.profit,x.profit],["整体估值",goal.value,v]];
    const body=note(esc(goal.reason||"预测依据待录入"))+table(["指标","目标","实际","差额","偏差率"],rows.map(([t,g,n])=>[t,num(g),num(n),num(n==null||g==null?null:n-g),pct(n,g)]))+note("低于目标的指标　"+(rows.filter(([,g,n])=>n!=null&&n<g).map(r=>r[0]).join("、")||"已知数据中无"))+source(p);
    if(c.s.closed[c.q]?.locked)modal(esc(subject)+" · 已关账",body+note(esc(get("review",key).reason)));
    else editRow("偏差分析 · "+subject,"review",key,[["reason","原因及措施"],["owner","责任人"],["due","复查日期","date"]],{owner:p.项目经理},body);
    break;
   }
   case "precheck":{
    const defs=[["project","拟投企业",c.xs.map(company)],["amount","新增穿透成本","number",.01]];
    form("拟投资限额检查",defs,{project:c.ps[0]?.id,amount:500},v=>{
     put("proposal",v.project+c.q,{...v,result:$("#op-limits").innerText},"记录拟投试算");
    },note("按新增折算成本叠加到本季持仓，不改变投资台账。")+'<div id="op-limits"></div>',"保存试算");
    const calc=()=>{
     const d=new FormData($("#dialogForm")),p=c.ps.find(x=>x.id===d.get("project")),n=Number(d.get("amount"));
     if(!p||!(n>0)){$("#op-limits").textContent="请输入正数";return}
     const items=[...c.a.entities,{p,exposure:n}],test=alerts({...c,a:{...c.a,entities:items}}).filter(a=>a.xs.includes(items.at(-1)));
     $("#op-limits").innerHTML=table(["维度","投前占比","投后占比","上限","结果"],test.map(t=>[esc(t.name),ratio(t.total-n,t.base-n),ratio(t.total,t.base),num(t.limit,"%"),badge(t.status,t.status!=="范围内")]));
    };
    $("#dialogForm").oninput=calc;calc();break;
   }
   case "rule":editRow("集中度及限制清单","rule","main",[...["单一企业","单一行业","单一城市"].map((t,i)=>[["firm","sector","city"][i],t+"上限（%）","number",0,100]),["deny","限制行业（逗号分隔）"],["regions","限制城市（逗号分隔）"]]);break;
   case "budget":editRow(year+" 年度预算","budget",id+year,[amount("investment","投资预算"),amount("fee","管理费预算"),amount("payout","分配预算"),["owner","责任人"],txt]);break;
   case "payments":{
    const r=budgets(c,year,year===c.year?c.cut:year+"-12-31").find(x=>x.f.id===id);
    modal("付款明细 · "+year,source(r.f)+table(["日期","事项","往来单位","金额","参考号"],r.cash.map(t=>[esc(t.发生时间),esc(t.业务类型),esc(t.往来单位),num(money(t)),esc(t.备注)])));break;
   }
   case "exit":editRow("退出方案 · "+subject,"exit",id,[["date","预计退出或回购日","date"],["method","拟退出方式",["股权转让","协议回购","上市减持","清算"]],amount("expected","累计计划回款"),["stage","进度",["方案讨论","签约","分期收款","已交割"]],["owner","责任人"],["memo","安排及风险"]]);break;
   case "compare":{
    const r=exits(c).find(y=>y.p===p),cost=+p.累计出资金额;
    const assumptions=get("alternatives",id,{a:95,b:100,c:112,fee:2});
    const defs=[...["股权转让","协议回购","上市减持"].map((t,i)=>amount("abc"[i],t+"兑付率（%）")),["fee","剩余回款费用率（%）","number",0,100]];
    form("退出比选 · "+subject,defs,assumptions,v=>put("alternatives",id,v,"更新退出比选"),note("已收 "+num(r.paid)+" 万元，待收 "+num(r.due)+" 万元。按剩余价款与费用假设比较，不含分红。")+
     table(["回收日期","方式","已收金额"],r.ledger.map(t=>[esc(t.时间),esc(t.回收款类型),num(+t["金额(万元)"])]))+'<div id="op-scenarios"></div>');
    const calc=()=>{
     const data=Object.fromEntries(new FormData($("#dialogForm")));
     $("#op-scenarios").innerHTML=table(["方案","预计合计净回款","相对出资损益","回收倍数"],["转让","回购","减持"].map((t,i)=>{
      const cash=r.paid+r.due*data["abc"[i]]/100*(1-data.fee/100);
      return [t,num(cash),num(cash-cost),num(cash/cost,"×")];
     }));
    };$("#dialogForm").oninput=calc;calc();break;
   }
   case "valuation":blocked();editRow("估值调整 · "+subject,"valuation",key,[["method","估值方法",funds?["净资产法","份额净值法","调整净资产法"]:["市场法","收益法","成本法","最近融资法"]],amount("amount",funds?"基金期末净资产":"企业整体估值"),txt],{amount:x.value},note("提交后进入模拟复核。"),v=>({method:v.method,amount:v.amount,reason:v.reason,author:actor(),date:day(),status:"待复核"}));break;
   case "approve":{
    blocked();const r=get("valuation",key);
    form("估值复核 · "+subject,[["status","模拟审批",["已批准","已退回"]],["comment","审批意见"]],{...r,status:"已批准"},v=>put("valuation",key,{...v,reviewer:"模拟复核岗",reviewDate:day()},"估值复核"),note(esc([r.method,num(r.amount),r.author,r.reason].join(" · "))));break;
   }
   case "history":modal("估值历史 · "+esc(subject),table(["估值日","方法",funds?"期末净资产":"整体估值",funds?"在投估值":"公允价值"],x.values.map(v=>[esc(v.估值基准日),esc(v.估值方式),num(M.val(v["最新整体估值（万元）"])),num(M.val(v["未退出部分公允价值（万元）"]))]))+table(["调整期","建议值","依据","审批状态","意见"],list("valuation").filter(v=>v.id.slice(0,-6)===id).map(v=>[v.id.slice(-6),num(v.amount),esc(v.reason),esc(v.status),esc(v.comment)]))+ops.open("查看历次变动","操作审计",id));break;
   case "newLead":{
    const opts=c.xs.filter(x=>!get("lead",x.p.id).stage).map(company);
    if(!opts.length){modal("关联招商项目",note("当前项目均已关联。请在直投项目管理新增档案，或点击跟进更新现有项目。")+jump("直投项目管理","直投项目管理"));break}
    form("选择招商项目",[["id","企业",opts]],{},r=>action(c,"lead",r.id));break;
   }
   case "lead":editRow("招商跟进 · "+subject,"lead",id,[["area","目标区域"],["source","来源基金"],["stage","进度",["接洽","洽谈","考察","已签约","已落地","终止"]],["deadline","承诺落地日","date"],amount("plan","承诺到资"),amount("paid","实际到资"),amount("targetJobs","就业目标"),amount("jobs","实际就业"),amount("targetTax","税收目标"),amount("tax","实际税收"),["owner","责任人"],["memo","跟进与凭证"]],{source:p.出资主体,owner:p.项目经理});break;
   default:return false;
  }
  return true;
 }
 return {screen,action,alerts,budgets,exits,filterMap};
})();
