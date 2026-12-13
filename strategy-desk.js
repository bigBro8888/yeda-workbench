"use strict";
const strategyDesk=(()=>{
 const M=strategyMath,{name,val,sum,total,label}=M;
 const num=(n,s="")=>Number.isFinite(n)?n.toLocaleString("zh-CN",{maximumFractionDigits:2})+s:"—";
 const ratio=x=>num(x,"%"),times=x=>Number.isFinite(x)?x.toFixed(3)+"×":"—";
 const go=(t,...path)=>btn(t,"cloudGo",JSON.stringify(path),"link");
 const action=(t,a,id="",cls="")=>btn(t,"sd-"+a,id,cls);
 const jump=f=>go(name(f),db.自管基金.includes(f)?"自管基金":db.参股基金.includes(f)?"参股基金":"直投项目管理",f.id);
 const note=t=>'<p class="sd-note">'+t+'</p>';
 const head=(t,controls="")=>'<div class="sd-head"><h3>'+t+'</h3>'+controls+'</div>';
 const kpis=items=>'<div class="sd-kpi">'+items.map(([t,v,s])=>'<div><span>'+t+'</span><strong>'+v+'</strong><small>'+s+'</small></div>').join("")+'</div>';
 const pick=(title,k,list,v)=>'<label>'+title+'<select data-sd="'+k+'">'+list.map(([id,t])=>'<option value="'+esc(id)+'" '+(String(id)===String(v)?"selected":"")+'>'+esc(t)+'</option>').join("")+'</select></label>';
 const input=(k,t,v,type="number")=>'<label>'+t+'<input data-field="'+k+'" type="'+type+'" step="any" value="'+esc(v)+'" required></label>';
 const pack=(title,body="")=>panel('<div class="sd">'+title+body+'</div>');
 const tabs=["组合模拟","现金流预测","产业链图谱","数据质量","集团合并报告"];
 function stats(list,key){
  const groups=new Map();
  for(const c of list){
   const k=c.p[key]||"未分类";
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(c);
  }
  return [...groups].map(([k,rows])=>({k,rows,amount:total(rows,"exposure")})).sort((a,b)=>(b.amount??-1)-(a.amount??-1));
 }
 function distribution(cs,axis){
  const rows=stats(cs,axis),max=Math.max(1,...rows.map(x=>x.amount||0));
  return '<div class="sd-hist">'+rows.map(({k,amount,rows})=>'<details><summary><span>'+esc(k)+'</span><i><em style="width:'+100*(amount||0)/max+'%"></em></i><b>'+num(amount)+'</b></summary>'+rows.map(c=>'<div>'+jump(c.p)+'　'+num(c.exposure)+' 万元　'+c.paths.length+' 条路径</div>').join("")+'</details>').join("")+'</div>';
 }
 function reportingPeriod(fs){
  const dates=M.periods(db,fs,day());
  const qs=typeof quarterTrack!=="undefined"&&!scopedReader()?quarterTrack.periods():dates;
  return {qs,q:qs.find(i=>label(i)===detailMode)??dates[0]};
 }
 function leadership(root,fs,sub){
  const {qs,q}=reportingPeriod(fs);
  const a=M.portfolio(db,fs,q),cs=a.entities,known=cs.filter(c=>c.exposure!=null);
  const targets=new Set(cs.flatMap(c=>c.paths.map(x=>x.t.id)));
  const open=intakeCore.riskAt(db,a.cut,targets).filter(x=>x.status!=="已销号");
  const trend=[q-3,q-2,q-1,q].map(i=>i===q?a:M.portfolio(db,fs,i));
  const flag=(a.excluded.length?"剔除 "+a.excluded.length+" 支嵌套基金":"无重复下级基金")+(a.pending.length?" · "+a.pending.length+" 支未成立":"");
  const scope=pick("统计季度","quarter",qs.map(i=>[i,label(i)]),q);
  const chart=reportCharts.trend("组合回报变化",trend.map(x=>x.cut.slice(2,7)),[{name:"总价值倍数",values:trend.map(x=>x.tvpi)},{name:"累计分配倍数",values:trend.map(x=>x.dpi)}],"倍");
  const riskDetails=open.length?'<details class="sd-alert"><summary>查看 '+open.length+' 条季末未销号事项</summary>'+table(["项目","状态","事项","责任人","整改期限"],open.map(r=>[go(r.name,"直投项目管理",r.target,"投后管理","重大风险事项","post"),esc(r.status),esc(r.text),esc(r.owner||"未分派"),esc(r.due)]))+'</details>':"";
  return '<section class="sd">'+head("组合全景",(typeof quarterTrack!=="undefined"&&!scopedReader()&&root?go("季度跟踪",db.自管基金.includes(root)?"自管基金":"参股基金",root.id,"季度跟踪","企业报送",label(q)):"")+(typeof ops!=="undefined"&&ops.enabled()?ops.open("领导汇报","领导汇报","",label(q)):"")+scope)+kpis([
   ["期末净资产 · 万元",num(a.nav),a.roots.length+" 支上层基金 · "+flag],
   ["组合净 IRR",performanceDesk.action(ratio(a.irr),fs.map(f=>f.id),q,2),"合并投资人流水复算"],
   ["底层企业",cs.length+" 家",known.length+" 家可核对折算成本"],
   ["季末未销号",open.length+" 项","其中逾期 "+open.filter(x=>x.late).length+" 项"]
  ])+'<div class="sd-split"><div class="sd-box qr">'+chart+'</div><div class="sd-box">'+head("穿透成本 · 万元",pick("分类","axis",[["清科行业","行业"],["运营主体所在地","地区"]],"清科行业"))+'<div class="sd-axis">'+distribution(cs,"清科行业")+'</div></div></div>'+
  (typeof quarterTrack!=="undefined"&&!scopedReader()?quarterTrack.dashboard(a,q):"")+riskDetails+(a.issues.length?'<details class="sd-alert"><summary>需复核的穿透关系 · '+a.issues.length+' 项</summary>'+a.issues.map(x=>note(esc(x))).join("")+'</details>':"")+note('上述为季度管理口径。各季分别剔除已选基金中的下级基金，底层企业按信用代码或档案编号归并，属性取当前档案。'+go("查看合并底稿","驾驶舱",root?.id||"","集团合并报告","",label(q)))+
  '<div class="sd-head"><h3>当前档案汇总</h3><small>逐档相加，含母子基金</small></div></section>';
 }
 function policy(root,fs){
  const year=/^20\d\d$/.test(detailMode)?detailMode:day().slice(0,4);
  const rows=fs.map(f=>{
   const m=policyDesk.model(db,f.id,year),goal=val(f["返投目标金额（万元）"]);
   const claims=(db.settings.policyClaims||[]).filter(x=>x.fund===f.id&&x.status==="已认定");
   const done=sum(claims.map(x=>({n:+x.amount})),"n");
   const gap=goal>0?Math.max(0,goal-done):null;
   return {f,m,done,gap,rate:goal>0?100*done/goal:null};
  }).sort((a,b)=>(b.gap??-1)-(a.gap??-1));
  const lag=rows.filter(x=>x.gap>0);
  return pack(head("返投缺口与招商考核 · "+year+" 年",go("打开认定明细","驾驶舱",root?.id||"","国资绩效","已认定",year)),
   note("返投为存续期已认定金额，缺口按基金逐支计算，超额部分不冲抵其他基金。招商按年度目标核算。"+lag.length+" 支未达返投目标，尚差 "+num(sum(lag,"gap"))+" 万元。")+
   table(["基金","返投进度","尚差（万元）","落地家数","到位资金","就业","区内税收","核对"],rows.map(({f,m,gap,rate})=>[jump(f),ratio(rate),num(gap),...m.metrics.map(x=>'<span class="'+(x.rate==null?"sd-gray":x.rate>=100?"sd-ok":"sd-low")+'">'+ratio(x.rate)+'</span>'),go("查看年度台账","驾驶舱",f.id,"国资绩效","",year)]))+
   note("招商四列展示完成率，未登记目标或缺少认定实绩的项目显示 — 。年度选择沿用下方招商绩效台账。"));
 }
 function groupPaper(fs,q){
  if(!fs.length)return note("请至少选择一支基金。");
  const a=M.portfolio(db,fs,q),cfg=db.settings.reportIdentity;
  const known=a.entities.filter(c=>c.exposure!=null);
  const roots=a.roots.map(r=>name(r.f)).join("、")||"无";
  const exclusions=a.excluded.map(r=>esc(name(r.f))).join("、")||"无";
  const notes=a.rows.filter(x=>!a.pending.includes(x)).flatMap(x=>x.issues.map(s=>name(x.f)+" · "+s)).concat(a.issues);
  const proof=(text,i)=>performanceDesk.action(text,fs.map(f=>f.id),q,i);
  const rows=a.rows.map(x=>[esc(name(x.f)),a.roots.includes(x)?"纳入":a.pending.includes(x)?"未成立":"下级剔除",num(x.capital),num(x.paid),num(x.close),...[ratio(x.irr),ratio(x.dpi),ratio(x.tvpi),times(x.moic)].map((v,i)=>performanceDesk.source(v,x.f,q,[2,3,4,5][i]))]);
  const sorted=stats(a.entities,"清科行业").filter(x=>x.amount!=null);
  const body=quarterly.cover("集团多基金合并报告",{基金名称:"投资组合经营分析 · "+fs.length+" 支基金"},label(q),showingDemo,"内部分析稿")+
   '<h2>一、组合经营摘要</h2><div class="qr-call">截至 '+a.cut+'，纳入 '+esc(roots)+'。同一组合下剔除的下级基金为 '+exclusions+(a.pending.length?"。未成立且无出资流水的基金不纳入收益计算，涉及 "+a.pending.map(x=>esc(name(x.f))).join("、"):"")+'。共有 '+a.entities.length+' 家底层企业，'+known.length+' 家可计量的折算成本为 '+num(total(known,"exposure"))+' 万元。</div>'+
   table(["实际出资","累计分配","期末净资产","当季净损益","净 IRR","DPI","TVPI"],[[num(a.capital),num(a.paid),num(a.nav),proof(num(a.delta),4),proof(ratio(a.irr),2),proof(times(a.dpi),3),proof(times(a.tvpi),4)]])+
   '<h2>二、收益与纳入范围</h2>'+table(["基金","范围","实缴","分配","净资产","净 IRR","DPI","TVPI","MOIC"],rows)+
   '<p>明细 DPI 与 TVPI 用百分比列示。MOIC 取台账，净 IRR 按实际缴款、分配及季末净资产合并复算。缺少可靠流水或估值时，相关合计留空。按持有关系剔除整支下级基金，未办理会计抵销，不等同于集团自有权益或合并财务报表。</p>'+
   '<h2>三、底层持仓与产业分布</h2>'+(sorted.length?reportCharts.bars("按行业归集穿透成本",sorted.map(x=>x.k),sorted.map(x=>x.amount),"万元"):"")+
   table(["企业","行业","来源基金","路径数","折算成本"],a.entities.map(c=>[esc(name(c.p)),esc(c.p.清科行业||"未分类"),esc([...new Set(c.paths.map(p=>p.names[0]))].join("、")),c.paths.length,num(c.exposure)+(c.est?"（含估算）":"")]))+
   '<h2>四、数据复核</h2><p>持有关系按有效日期筛选，归并依据为信用代码，缺失时按档案编号。缺少成本的企业不计入已知成本。下级基金仍列示单体数据供检查。</p>'+
   (notes.length?notes.map(t=>'<p>'+esc(t)+'</p>').join(""):"<p>当前未发现流水或穿透规则异常，仍须核对原始凭证和关联范围。</p>")+(typeof quarterTrack!=="undefined"&&!scopedReader()?quarterTrack.appendix(a,q):"");
  return reportStudio.withTemplate({brand:cfg?.brand||systemName,theme:cfg?.theme||"navy",order:[]},()=>reportStudio.layout("集团多基金合并报告",body,null,""))+"</div>";
 }
 function groupScreen(fs){
  const {qs,q}=reportingPeriod(fs);
  const check=fs.map(f=>'<label><input type="checkbox" checked data-fund-pick value="'+esc(f.id)+'">'+esc(name(f))+'</label>').join("");
  return pack(head("集团多基金合并报告",(typeof ops!=="undefined"&&ops.enabled()?ops.open("内部往来抵销","合并抵销","",label(q)):"")+pick("报告季度","group-period",qs.map(i=>[i,label(i)]),q))+
   '<div class="sd-funds">'+check+'</div><div class="sd-bar">'+action("全选","all")+action("清空选择","none")+'<span class="spacer"></span>'+action("Word","word")+action("PowerPoint","ppt")+action("下载合并报告","html","","primary")+'</div>'+
   note("每次选取后即时重算。导出仅生成内部分析稿，未触发签发或外发。")+'<style>'+quarterly.css+'</style><div class="sd-report">'+groupPaper(fs,q)+'</div>');
 }
 function scenario(fs){
  const qs=M.periods(db,fs,day()),q=qs[0];
  const check=fs.map(f=>'<label><input type="checkbox" checked data-sim-fund value="'+esc(f.id)+'">'+esc(name(f))+'</label>').join("");
  const fields=[["invest","新增实缴并投资",0],["exit","退出净资产比例（%）",20],["premium","退出溢折价（%）",5],["growth","留存资产涨跌（%）",8],["fee","退出费用率（%）",1],["date","情景截止日",fundReturns.end(q+4),"date"]];
  return pack(head("投资与退出模拟",pick("基准季度","basis",qs.map(i=>[i,label(i)]),q))+
   (fs.length>1?'<details><summary>选择测算基金 · 默认全部</summary><div class="sd-funds">'+check+'</div></details>':"")+
   note("按组合整体试算，同选母子基金只计上层。假设基准日追加实缴并全额投入，原净资产按比例在截止日退出并分配，留存及新增投资按区间涨跌重估。不含期间其他分配或税费。")+
   '<div class="sd-inputs">'+fields.map(x=>input(...x)).join("")+'</div><div class="sd-bar">'+action("保守","preset","-15")+action("基准","preset","0")+action("积极","preset","15")+action("重新测算","calculate","","primary")+'</div><div class="sd-result" aria-live="polite"></div>');
 }
 function simulation(fs,q,v){
  if(!fs.length)throw Error("请至少选择一支测算基金。");
  const group=M.portfolio(db,fs,q);
  const a={...group,close:group.nav,flows:group.roots.flatMap(x=>x.flows)};
  const scope=note("纳入 "+esc(a.roots.map(x=>name(x.f)).join("、")||"无")+"　·　剔除下级 "+a.excluded.length+" 支。");
  if(a.tvpi==null)return scope+note("缺少可靠的基准数据，请核对合并报告中的流水、估值和持有关系。");
  const s=M.simulate(a,v);
  const fmtRow=(name,cap,paid,close,dpi,tvpi,irr)=>[name,num(cap),num(paid),num(close),times(dpi),times(tvpi),ratio(irr)];
  const variants=[-10,0,10].filter(x=>v.growth+x>=-100).map(x=>{
   const growth=v.growth+x,r=M.simulate(a,{...v,growth});
   return fmtRow(x?"涨跌 "+ratio(growth):"所选情景",r.capital,r.paid,r.residual,r.dpi,r.tvpi,r.irr);
  });
  return scope+kpis([["预计净回款",num(s.proceeds),"扣除退出费用"],["剩余净值",num(s.residual),v.date],["总价值倍数",times(s.tvpi),"基准 "+times(a.tvpi)],["模拟净 IRR",ratio(s.irr),"基准 "+ratio(a.irr)]])+
   head("敏感性分析 · 留存资产涨跌上下浮动 10 个百分点")+table(["情景","实缴","累计分配","剩余净值","DPI","TVPI","净 IRR"],[fmtRow(a.cut,a.capital,a.paid,a.close,a.dpi,a.tvpi,a.irr),...variants])+
   note("金额单位为人民币万元。分配后再追加实缴可能导致现金流多次变号，此时净 IRR 留空，请对照总价值倍数。参数为演示假设，不写入业务记录。");
 }
 function cash(f){
  const audited=cashAudit.reconcile(db,f.id,"",day()),base=Number(audited.net)/1e6;
  const fields=[["opening","可用期初余额",Math.max(0,base)],["reserve","最低现金储备",500],["investment","每月新增付款",500],["collection","每月预计回款",200],["rate","回款兑现率（%）",90],["delay","回款延迟（月）",1]];
  return pack(head("未来十二个月资金平衡",jump(f))+note("截至今日台账净流入 "+num(base)+" 万元，"+audited.rows.filter(x=>x.issues.length).length+" 条待核对。期初暂取非负净流入，请改填银行可用余额。假设款项仅填写尚未计入单据的部分。")+
   '<div class="sd-inputs">'+fields.map(x=>input(...x)).join("")+'</div><div class="sd-bar">'+action("更新预测","calculate","","primary")+action("导出月度明细","cash-export")+'</div><div class="sd-result" aria-live="polite"></div>');
 }
 function balance(f,v){
  const {items,missing}=M.pending(db,[f]),rows=M.forecast(day(),items,v),first=rows.find(r=>r.gap>0);
  const graph=reportCharts.trend("月末可用资金与最低储备",rows.map(r=>r.period.slice(2)),[{name:"预计余额",values:rows.map(x=>x.cash)},{name:"最低储备",values:rows.map(()=>v.reserve)}],"万元");
  const detail=items.filter(x=>x.date.slice(0,7)<=rows.at(-1).period);
  return kpis([["首个储备缺口",first?.period||"无","按月末余额"],["最大储备缺口",num(Math.max(...rows.map(x=>x.gap))),"万元"],["到期单据",detail.length+" 笔",missing.length+" 笔信息不全"],["期末余额",num(rows.at(-1).cash),"万元"]])+
   '<style>'+quarterly.css+'</style><div class="qr">'+graph+'</div>'+
   '<details><summary>查看单据和假设</summary>'+note("未结清的已审批单据仅计入未收付余额，逾期归入本月，管理费按季末。回款延迟仅影响假设回款。请核实手工流水是否与单据重复。")+
   table(["业务","日期","方向","待收付余额"],[...detail.map(x=>[x.k==="退出应收"?go("退出应收 · "+x.x.出资主体,"直投项目管理",x.x.project,"权益管理","项目回收款","post"):x.k==="缴款通知"?go("缴款通知 · "+x.x.投资人名称,db.自管基金.includes(x.f)?"自管基金":"参股基金",x.f.id,"投资人管理","缴款通知"):x.k,x.date,x.dir,num(x.amount)]),...missing.map(x=>[x.k,"信息不全","未计入",esc(x.x.单号||x.x.id)])])+'</details>'+
   table(["月份","期初","单据收款","预计回款","单据付款","新增付款","期末","储备缺口"],rows.map(x=>[x.period,...[x.open,x.incoming,x.back,x.out,x.investment,x.cash].map(n=>num(n)),x.gap?'<b class="sd-low">'+num(x.gap)+'</b>':"0"]));
 }
 function quality(fs,ps){
  const qs=M.periods(db,fs,day()),q=qs.find(i=>label(i)===detailMode)??qs[0],rows=M.quality(db,fs,ps,q);
  const types=["全部","档案","穿透","收益","流水","财报"];
  const filter=types.includes(sub)?sub:"全部",items=rows.filter(x=>filter==="全部"||filter===x.type);
  return pack(head("数据质量检查",pick("复核季度","quarter",qs.map(i=>[i,label(i)]),q))+
   note("档案和流水按当前台账检查，收益、穿透和财报按所选季度检查。复核后在来源页面修改，返回时重新检查。")+
   '<div class="sd-bar">'+types.map(k=>btn(k+" "+(k==="全部"?rows.length:rows.filter(x=>x.type===k).length),"cloudGo",JSON.stringify(["驾驶舱",rid,"数据质量",k,label(q)]),k===filter?"active":"")).join("")+action("导出问题清单","quality-export")+'</div>'+
   '<div class="sd-issues">'+(items.length?table(["类型","主体","需核对事项","操作"],items.map(({type,r,msg})=>[type,jump(r),esc(msg),type==="财报"?go("财务情况","直投项目管理",r.id,"财务情况","财务情况","post"):type==="穿透"?go("持仓路径","数据穿透",r.id,"投资路径",fundReturns.end(q)):type==="流水"?go("核对流水","驾驶舱",r.id,"财务分析"):type==="收益"?go("查看季报","投资报告",r.id,"基金经营季报",label(q)):jump(r)])):"本次检查未发现该类问题。")+'</div>'+head("材料采集",writable()?action("批量识别财报","batch","","primary"):"")+note("按报送任务匹配企业、基金和季度，预览各字段来源后打开原填报表。"));
 }
 function pageContent(current,root,fs,ps){
  if(current==="数据质量")return quality(fs,ps);
  if(current==="产业链图谱")return enterpriseDesk.chain(ps);
  if(!fs.length)return panel("请先登记基金。");
  if(current==="集团合并报告")return groupScreen(fs);
  if(current==="组合模拟")return scenario(fs);
  if(!root)return pack(head("选择测算基金")+note("请选择单支基金建立情景，切换基金后恢复初始假设。")+
   table(["基金","认缴","实缴","已投资","操作"],fs.map(f=>[jump(f),num(val(f.基金认缴规模)),num(val(f.基金实缴规模)),num(val(f.已投资金额)),go("开始测算","驾驶舱",f.id,current)])));
  return cash(root);
 }
 const rootFund=()=>allFunds().find(f=>f.id===rid);
 function calculate(){
  const box=$(".sd-result");
  if(!box)return;
  const fields=[...box.closest(".sd").querySelectorAll("[data-field]")];
  const v=Object.fromEntries(fields.map(i=>[i.dataset.field,i.type==="date"?i.value:val(i.value)]));
  try{
   const f=rootFund()||allFunds()[0];
   const picks=[...document.querySelectorAll("[data-sim-fund]")];
   const fs=picks.length?picks.filter(x=>x.checked).map(x=>allFunds().find(y=>y.id===x.value)).filter(Boolean):[f];
   box.innerHTML=group==="组合模拟"?simulation(fs,+$('[data-sd="basis"]').value,v):balance(f,v);
  }catch(error){box.textContent=error.message}
 }
 function refreshPaper(){
  const ids=[...document.querySelectorAll("[data-fund-pick]:checked")].map(x=>x.value);
  $(".sd-report").innerHTML=groupPaper(allFunds().filter(f=>ids.includes(f.id)),+$('[data-sd="group-period"]').value);
  document.querySelectorAll(".sd-bar [data-a]").forEach(b=>{if(["sd-html","sd-word","sd-ppt"].includes(b.dataset.a))b.disabled=!ids.length});
 }
 function csv(title,t){
  if(!t)return notice("当前没有可导出记录");
  const cell=v=>'"'+(/^\s*[=+@-]/.test(v)&&!/^-\d+(\.\d+)?$/.test(v)?"'":"")+v.replaceAll('"','""')+'"';
  const data=[...t.rows].map(r=>[...r.cells].map(c=>cell(c.innerText.trim())).join(",")).join("\r\n");
  download(new Blob(["\ufeff"+data],{type:"text/csv;charset=utf-8"}),title+".csv");
 }
 function saveHtml(doc,title){
  const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+quarterly.css+' body{padding:2%}</style>'+doc.outerHTML+'</html>';
  download(new Blob([html],{type:"text/html;charset=utf-8"}),title+".html");
 }
 document.addEventListener("change",e=>{
  const b=e.target,k=b.dataset.sd;
  if(k==="quarter")navigate("驾驶舱",rid,group||"集团领导",sub,label(+b.value));
  if(k==="axis"){
   const fs=rootFund()?[rootFund()]:allFunds();
   $(".sd-axis").innerHTML=distribution(M.portfolio(db,fs,+$('[data-sd="quarter"]').value).entities,b.value);
  }
  if(b.hasAttribute("data-sim-fund"))calculate();
  if(k==="basis"){
   $('[data-field="date"]').value=fundReturns.end(+b.value+4);
   calculate();
  }
  if(k==="group-period"||b.hasAttribute("data-fund-pick"))refreshPaper();
 });
 document.addEventListener("input",e=>{if(e.target.matches(".sd-inputs input"))calculate()});
 document.addEventListener("click",async e=>{
  const b=e.target.closest('[data-a^="sd-"]');if(!b||b.disabled)return;
  const a=b.dataset.a.slice(3);
  try{
   if(a==="calculate")return calculate();
   if(a==="preset"){
    $('[data-field="growth"]').value=b.dataset.v;
    $('[data-field="premium"]').value=+b.dataset.v/2;
    return calculate();
   }
   if(a==="all"||a==="none"){
    document.querySelectorAll("[data-fund-pick]").forEach(x=>x.checked=a==="all");return refreshPaper();
   }
   if(a==="cash-export"&&!$(".sd-result > .tablewrap table"))return notice("请先核对预测参数");
   if(a==="cash-export")return csv(name(rootFund()||allFunds()[0])+"-月度资金预测",$(".sd-result > .tablewrap:last-child table"));
   if(a==="quality-export")return csv("数据质量检查",$(".sd-issues table"));
   if(["html","ppt","word"].includes(a)){
    const copy=$(".sd-report .qr").cloneNode(true);
    copy.querySelectorAll('[data-a="perf-proof"]').forEach(b=>b.replaceWith(b.textContent));
    if(a==="html")return saveHtml(copy,"集团多基金合并报告-"+label(+$('[data-sd="group-period"]').value));
    return await reportOffice.exportFile(a,copy);
   }
   if(a==="batch")return enterpriseDesk.batch();
  }catch(err){notice(err.message)}
 });
 return {tabs,pageContent,leadership,policy,calculate,action,saveHtml,groupPaper};
})();
