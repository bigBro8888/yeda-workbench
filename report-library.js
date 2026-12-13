"use strict";
const reportLibrary=(()=>{
 const titles=["母基金穿透报告","投资组合分析报告","投资决策报告","项目退出分析报告","国资返投报告","领导汇报材料","年度投资白皮书"];
 const number=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)?null:+v;
 const fmt=n=>number(n)===null?"—":(+n).toLocaleString("zh-CN",{maximumFractionDigits:4});
 const pct=n=>n==null?"—":(n*100).toLocaleString("zh-CN",{maximumFractionDigits:2})+"%";
 const sum=(rows,k)=>rows.reduce((a,x)=>a+(number(x[k])??0),0);
 const h=t=>'<h2>'+esc(t)+'</h2>';
 const callout=t=>'<div class="qr-call">'+esc(t)+'</div>';
 const money=v=>number(v)==null?"待核对":fmt(v)+" 万元";
 const p=t=>'<p>'+esc(t)+'</p>';
 const name=r=>r.企业全称||r.项目名称||r.基金名称;
 // Keep this comparison inside the overview so existing custom chapter orders remain valid.
 function movement(d,root,q,cut){
  const start=new Date(Date.UTC(Math.floor(q/4),q%4*3,0)).toISOString().slice(0,10);
  const {changes,issues}=investor.compare(d,root,start,cut);
  const changed=changes.filter(c=>c.status!=="未变");
  const rate=c=>!c?"无持仓":c.total==null?"待核对":ownership(c.total);
  const intro="与 "+start+" 相比，"+(changed.length?changed.length+" 家企业的持有情况发生变化。":"可核对的持有路径、成本和权益均无变化。");
  const note=issues.length?"两期共 "+issues.length+" 项关系待核对，变动原因须结合底稿确认。":"";
  return callout(intro+note)+(changed.length?table(["底层企业","上季末权益","本期权益","持仓变化","本期登记事项"],changed.map(c=>{
   const events=new Set();
   for(const path of c.now?.paths||[])for(const link of path.links){
    for(const e of link.权益变更||[])if(e.date>start&&e.date<=cut)events.add(e.date+" "+e.type);
   }
   return [esc(name(c.p)),rate(c.old),rate(c.now),esc(c.status),esc([...events].sort().join("、")||(!c.now?"持有关系结束":!c.old?"持有关系生效":"请核对投资路径"))];
  }))+p("按两期末有效路径汇总权益。登记事项取自期末持有路径，关系结束不代表已收到退出款。"):"");
 }
 const ownership=n=>n==null?"—":(n*100).toLocaleString("zh-CN",{maximumFractionDigits:6})+"%";
 function childChapter(d,rows,quarter,root){
  const {prev,list,booked,metrics}=fundLens.childData(d,rows,"",quarter,true);
  const title=h("子基金季度报送");
  const overlap=fundLens.overlapView(d,root,quarter);
  if(!list.length){
   const direct=rows.filter(x=>x.depth===1&&x.k==="已投项目信息"&&x.t&&!x.warning);
   return title+p(direct.length?"本基金直接持有 "+direct.length+" 个项目，所选持仓范围内没有可识别的下级基金。本期按直投项目核对持仓。":"所选持仓范围内没有可识别的下级基金。")+overlap;
  }
  let comparable=0,down=0;
  const data=list.map(({fund,paths,current,previous})=>{
   const entry=current?.entry,nav=number(entry?.[metrics[0]]),prior=number(previous?.[metrics[0]]);
   const diff=nav!==null&&prior!==null?nav-prior:null;
   if(diff!==null){comparable++;if(diff<0)down++}
   const overdue=current?.t&&["待填报","已退回"].includes(current.status)&&current.t.due<day();
   return ['<span data-child-id="'+esc(fund.id)+'">'+esc(name(fund)||fund.id)+'</span>',paths.length,esc(current?.status||"无可见任务")+(overdue?" · 逾期":""),fmt(nav),fmt(prior),fmt(diff),esc(entry?.填写时间||"—")];
  });
  const holdings=list.flatMap(({fund,current})=>(current?.positions||[]).map(x=>['<span data-position-fund="'+esc(fund.id)+'">'+esc(name(fund)||fund.id)+'</span>',esc(x.name),esc(x.code||"—"),fmt(+x.cost),fmt(+x.share)]));
  const flows=list.flatMap(({fund,current})=>(current?.flows||[]).map(x=>({...x,fund})));
  const sums=intakeCore.flowTotals(flows);
  const cash=flows.length?p(quarter+" 随报项目流水（万元） · 投资付款 "+sums[0]+"，退出回款 "+sums[1]+"，现金分红 "+sums[2]+"，净流入 "+sums[3]+"。仅统计附报明细，子基金全额收付不代表母基金收益。")+
   table(["子基金","企业","信用代码","发生日期","类型","金额（万元）"],flows.map(x=>['<span data-flow-fund="'+esc(x.fund.id)+'">'+esc(name(x.fund)||x.fund.id)+'</span>',esc(x.name),esc(x.code||"—"),esc(x.date),esc(x.type),esc(x.amount)])):"";
  return title+callout(quarter+" 已入账 "+booked+" / "+list.length+" 支，未确认 "+(list.length-booked)+" 支。两季可比 "+comparable+" 支，其中净资产下降 "+down+" 支。")+
   table(["子基金","路径数","报送状态",quarter+" 净资产",prev+" 净资产","较上季增减","入账日"],data)+
   p("按生成时持仓归并下级基金，报送状态截至生成日。只列示审核通过且与估值底稿一致的基金全额净资产，不合计为母基金资产。增减包含出资与分配影响，不能直接作为投资收益。")+
   (holdings.length?p(quarter+" 子基金随报直投持仓 · 仅列审核时附送的明细，不重复计入上方穿透成本。")+table(["子基金","直投企业","信用代码","累计已投（万元）","权益比例（%）"],holdings):"")+cash+overlap;
 }
 function lpPeriods(value){
  const now=new Date(),latest=now.getFullYear()*4+Math.floor(now.getMonth()/3);
  const period=/^20[0-9]{2}Q[1-4]$/.test(value)?value:intakeCore.quarterCode(latest-1);
  const choices=new Set([period,...Array.from({length:12},(_,i)=>intakeCore.quarterCode(latest-i))]);
  return '<select id="iv-period" aria-label="报告期间">'+[...choices].map(v=>'<option '+(v===period?"selected":"")+'>'+v+'</option>').join("")+'</select>';
 }
 function render({d,root,type,sample,exporting,controls,top,recipient,lpSelect,decisionId}){
  const i=titles.indexOf(type),annual=i===6,lp=type==="LP 运营报告";
  const now=new Date(),year=/^20\d\d$/.test(sub)?+sub:now.getFullYear()-1;
  const q=quarterly.index(sub)??(now.getFullYear()*4+Math.floor(now.getMonth()/3)-1);
  const qlabel=Math.floor(q/4)+"Q"+(1+q%4);
  const end=new Date(Date.UTC(Math.floor(q/4),(q%4+1)*3,0)).toISOString().slice(0,10);
  const cut=annual?year+"-12-31":i===0&&end>day()?day():lp||i===0?end:"";
  const {rows,companies,issues}=investor.trace(d,root,cut);
  const projects=[...new Set(companies.flatMap(c=>[...c.projects]))];
  const get=(r,k)=>d.notes[r.id]?.[k]||[];
  const selector=(arr,value)=>'<select id="iv-period" aria-label="报告期间">'+[...new Set([value,...arr])].map(v=>'<option '+(v===value?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select>';
  let select="",period=day(),body="",scope;
  const exposure=companies.filter(c=>c.exposure!==null),cost=sum(exposure,"exposure");
  const breakdown=mode=>{
   const groups=fundLens.groups(companies,mode);
   return h(mode)+reportCharts.bars(mode+" · 前十",groups.slice(0,10).map(g=>String(g.key)),groups.slice(0,10).map(g=>g.value),"万元")+table(["分类","企业数","穿透成本","占已知成本比重"],groups.map(g=>[esc(g.key),g.list.length,fmt(g.value),pct(cost&&g.value!=null?g.value/cost:null)]));
  };
  const claims=(d.settings.policyClaims||[]).filter(c=>c.fund===root.id&&c.status==="已认定"&&(!cut||c.reviewed&&c.reviewed<=cut)&&(!annual||c.reviewed?.startsWith(String(year))));
  const target=number(root["返投目标金额（万元）"]),recognized=sum(claims,"amount");
  function attribution(){
   if(!exposure.length)return callout("没有成本完整的底层企业，无法拆分直投与间接投资。");
   const paths=exposure.flatMap(c=>c.paths),direct=paths.filter(x=>x.depth===1),indirect=paths.filter(x=>x.depth>1);
   const estimated=paths.filter(x=>x.estimatedCost).length;
   return callout("在可核对的企业中，直投成本 "+money(sum(direct,"exposure"))+"，经下级基金折算的间接成本 "+money(sum(indirect,"exposure"))+"。"+(estimated?"其中 "+estimated+" 条路径含实缴比例估算。":"")+(issues.length?"另有 "+issues.length+" 项投资关系待核对。":""));
  }
  function concentration(){
   if(!(cost>0))return callout("已知穿透成本合计未超过零，无法计算企业集中度。");
   const top=[...exposure].sort((a,b)=>b.exposure-a.exposure).slice(0,5);
   const first=top[0],leaders=exposure.filter(c=>c.exposure===first.exposure);
   return callout("按已知穿透成本统计，"+leaders.slice(0,3).map(c=>name(c.p)).join("、")+(leaders.length>3?"等 "+leaders.length+" 家":"")+(leaders.length>1?"并列第一，各占 ":"占比最高，为 ")+pct(first.exposure/cost)+"。"+(exposure.length>5?"前五家合计占 "+pct(sum(top,"exposure")/cost)+"。":""));
  }
  function info(){
   const shared=companies.filter(c=>c.paths.length>1).length;
   const verified=exposure.length===companies.length?"穿透成本合计 "+money(cost):exposure.length?exposure.length+" 家的穿透成本可核对，合计 "+money(cost):"穿透成本待核对";
   return callout(companies.length?"基金持有 "+companies.length+" 家底层企业，"+verified+"。"+(shared?"其中 "+shared+" 家通过多条路径持有，企业数已去重。":""):"当前档案未关联底层企业。");
  }
  function performance(){
   const size=number(root.基金认缴规模),paid=number(root.基金实缴规模),invested=number(root.已投资金额);
   const metrics=[["基金实缴率",paid,size,"实缴","认缴"],["实缴资金投资比例",invested,paid,"已投资","实缴"],["返投目标完成率",recognized,target,"已认定","目标"]];
   return '<div class="qr-performance">'+metrics.map(([label,n,total,left,right])=>{
    const rate=total>0&&n!=null?n/total:null;
    return '<div>'+label+'<b>'+pct(rate)+'</b>'+(rate===null?'':'<i style="--progress:'+Math.max(0,Math.min(100,rate*100))+'%"></i>')+'<small>'+left+' '+fmt(n)+' / '+right+' '+fmt(total)+'</small></div>';
   }).join("")+'</div>';
  }
  if(lp){
   period=qlabel;select=lpSelect+lpPeriods(qlabel);
   const counts=new Map();
   for(const row of get(root,"现金流"))if(row.receiptId)counts.set(row.receiptId,(counts.get(row.receiptId)||0)+1);
   const flows=get(root,"现金流").filter(x=>x.receiptId&&counts.get(x.receiptId)===1&&recipient.id&&x.投资人编号===recipient.id&&x.往来单位===recipient.投资人名称&&/^\d{4}-\d{2}-\d{2}$/.test(x.发生时间)&&Number.isFinite(Date.parse(x.发生时间))&&new Date(x.发生时间).toISOString().slice(0,10)===x.发生时间&&x.发生时间<=cut&&number(x["发生金额（万元）"])>0&&((x.业务类型==="缴款通知"&&x.类型==="收款")||(x.业务类型==="基金分配"&&x.类型==="付款")));
   scope={flows,q,subject:recipient.id};
   const contrib=sum(flows.filter(x=>x.类型==="收款"),"发生金额（万元）"),dist=sum(flows.filter(x=>x.类型==="付款"),"发生金额（万元）");
   const deal=recipient.募资来源&&(d.settings.fundraising||[]).find(x=>x.id===recipient.募资来源&&x.fund===root.id&&x.entry===recipient.id&&x.stage===4);
   const versions=deal?fundraising.versions(deal).filter(c=>c.effective<=cut):[];
   const asOf=deal?versions.at(-1)?.after:recipient["认缴金额（万元）"];
   const commitment=v=>number(v)==null?"—":Number(v).toLocaleString("zh-CN",{maximumFractionDigits:6});
   const ledger=deal?(versions.length?table(["生效日","变更类型","生效后认缴（万元）"],versions.map(c=>[esc(c.effective),esc(c.kind),commitment(c.after)])):p("季末尚无生效协议。")):"";
   body=h("投资人专属对账")+'<p data-lp-count="'+flows.length+'">报告对象 · '+esc(recipient.投资人名称)+'</p>'+table([deal?"季末认缴":"当前认缴","当前实缴","截至季末已匹配实缴","截至季末已匹配分配","匹配流水 DPI"],[[commitment(asOf),fmt(recipient["实缴金额（万元）"]),fmt(flows.length?contrib:null),fmt(flows.length?dist:null),pct(contrib?dist/contrib:null)]])+ledger+(flows.length?reportCharts.bars("累计收付金额",["累计实缴","累计分配"],[contrib,dist],"万元"):"")+h("收付明细")+table(["发生日期","业务","金额"],flows.map(x=>[esc(x.发生时间),esc(x.业务类型),fmt(x["发生金额（万元）"])]))+p("仅列示截至 "+cut+" 凭投资人编号、名称匹配的已核销实收实付流水。重复回单和无效日期不计入，请核对原始凭证。当前出资档案不代表历史持仓。");
  }else if(i===0){
   const last=now.getFullYear()*4+Math.floor(now.getMonth()/3)-1;
   select=selector(Array.from({length:12},(_,j)=>intakeCore.quarterCode(last-j)),qlabel);
   period="持仓截至 "+cut+" · 子基金报送 "+qlabel;
   const multi=companies.filter(c=>c.paths.length>1);
   body=h("持有概览")+info()+attribution()+(cut===end?movement(d,root,q,cut):p("所选季度尚未结束，持仓按编制日列示。"))+reportCharts.bars("分层投资成本",["直接投资","通过下级基金投资"],[true,false].map(direct=>exposure.length?sum(exposure.flatMap(c=>c.paths).filter(x=>(x.depth===1)===direct),"exposure"):null),"万元")+h("逐层穿透底稿")+table(["投资路径","本层比例","累计权益","折算成本","依据"],rows.map(r=>[esc(r.names.join(" → ")),ownership(r.part),ownership(r.total),fmt(r.exposure),esc(r.warning||(r.approx?"实缴估算":r.basis))]))+h("多路持有核对")+(multi.length||!companies.length?"":p("经核对，"+companies.length+" 家企业均为单一路径持有，未发现重复持有。"))+table(["企业","路径","合计权益","成本"],(multi.length?multi:companies).map(c=>[esc(name(c.p)),c.paths.length,ownership(c.total),fmt(c.exposure)]));
  }else if(i===1){
   body=h("组合集中度")+info()+concentration()+table(["企业","持有路径","穿透成本","占已知成本比重"],[...companies].sort((a,b)=>(b.exposure??-1)-(a.exposure??-1)).map(c=>[esc(name(c.p)),c.paths.length,fmt(c.exposure),pct(c.exposure!=null&&cost?c.exposure/cost:null)]))+breakdown("产业分布")+breakdown("区域分布");
  }else if(i===2||i===3){
   const pool=i===2?[...new Set([...projects,...d.直投项目管理.filter(x=>x.出资主体&&[root.基金名称,root.基金简称].includes(x.出资主体))])]:projects;
   const selected=decisionId||detailMode,r=pool.find(x=>x.id===selected)||pool[0];
   if(r)scope={root,d,project:r,projects:[r]};
   if(exporting&&(!r||selected&&selected!==r.id))return "";
   select='<select id="rl-project" aria-label="分析项目">'+pool.map(x=>'<option value="'+esc(x.id)+'" '+(x===r?"selected":"")+'>'+esc(x.项目名称)+'</option>').join("")+'</select>';
   if(!r)body=h("暂无可分析项目")+p("请先维护出资主体或已投项目关联。");
   else{
    body=h(r.项目名称)+p([r.项目状态,r.项目经理,r.清科行业,r.主营业务].filter(Boolean).join(" · "));
    if(i===2){
     const decisions=(d.settings.committees||[]).filter(m=>m.project===r.id&&m.status==="已通过"&&(m.conditions?.length||m.followups?.length));
     const execution=decisions.flatMap(m=>committee.conditions(m).map(t=>[esc(m.subject),t.added?"会后补录":"上会条件",esc(t.kind+" · "+t.title),esc(t.owner),esc(t.due),t.status,esc(t.log.at(-1)?.comment||"—")]));
     const diligence=(d.settings.diligence||[]).some(t=>t.project===r.id)?committee.brief(d,r.id):[];
     const objections=diligence.filter(t=>t.pending);
     const issueAppendix=objections.length?h("未决异议 · "+objections.length+" 项")+table(["核查事项","处理人及日期","动作","意见与依据","原件"],objections.flatMap(t=>t.trail.map(e=>[esc(t.area+" · "+t.title),esc(e.actor+" · "+e.date),e.action==="ddReturn"?"退回":e.reply?"经办人回复":"核查提交",esc([e.comment,e.reply,e.finding!==e.reply?e.finding:"",e.basis].filter(Boolean).join(" · ")),esc(e.fileName||"—")]))):"";
     const checks=diligence.length?issueAppendix+p("专项核查 "+diligence.length+" 项，未复核或高风险 "+diligence.filter(committee.attention).length+" 项。以下为生成报告时的核查状态。")+table(["专项","核查事项","负责人","状态","结论","核查依据","复核意见"],diligence.map(t=>[t.area,esc(t.title),esc(t.owner),esc(t.status),esc([t.level,t.finding].filter(Boolean).join(" · ")||"—"),esc([t.basis,t.file].filter(Boolean).join(" · ")||"—"),esc(t.review||"—")])):"";
     body+=h("投资条款")+callout(r.项目名称+"拟投资金额 "+money(r.拟投资金额)+"，投前估值 "+money(r.投前估值)+"，投后估值 "+money(r.投后估值)+"。")+(number(r.投前估值)!=null&&number(r.投后估值)!=null?reportCharts.bars("本轮估值",["投前估值","投后估值"],[number(r.投前估值),number(r.投后估值)],"万元"):"")+table(["轮次","投资方式","拟投金额","投前估值","投后估值"],[[esc(r.投资轮次),esc(r.投资方式),fmt(r.拟投资金额),fmt(r.投前估值),fmt(r.投后估值)]])+h("财务依据")+table(["期间","币种","营收","净利润","负债"],get(r,"财务情况").map(x=>[esc(x.报表期间),esc(x.币种),fmt(x.本年累计营业收入),fmt(x.本年累计净利润),fmt(x.总负债)]))+h("投决前核查")+table(["阶段","档案记录"],["项目立项","项目尽调","项目决策","协议签订"].map(k=>[k,get(r,k).length+" 条"]))+checks+h("投委会记录")+table(["日期","议题","评分","同意票 / 总人数","结论","上会处理方案"],(d.settings.committees||[]).filter(m=>m.project===r.id).map(m=>[esc(m.date),esc(m.subject),m.score,m.votes.filter(v=>v.choice==="同意").length+" / "+m.members.length,esc(m.status),esc(m.disposition||"—")]))+(execution.length?p("已通过决议的执行情况 · 生成时状态")+table(["议题","来源","事项","责任人","截止日","状态","最近处理意见"],execution):"")+p("材料完整性及投资意见由投委会复核，本报告不自动形成投资决定。");
    }else{
     const marks=get(r,"项目估值").filter(x=>/^\d{4}-\d\d-\d\d$/.test(x.估值基准日)&&x.估值基准日<=day()&&Number.isFinite(Date.parse(x.估值基准日))&&new Date(x.估值基准日).toISOString().slice(0,10)===x.估值基准日).sort((a,b)=>b.估值基准日.localeCompare(a.估值基准日));
     const conflict=marks.length>1&&marks[0].估值基准日===marks[1].估值基准日,v=conflict?null:marks[0];
     const base=number(v?.["未退出部分公允价值（万元）"]),paid=number(r.累计出资金额),returned=number(v?.["已回收金额（万元）"]);
     body+=h("退出安排")+table(["计划日期","拟退出方式","状态"],get(r,"退出计划").map(x=>[esc(x.预计退出日期),esc(x.拟退出方式),esc(x.状态)]))+h("估值敏感性分析")+callout(conflict?marks[0].估值基准日+" 存在多份估值，请先核对版本，暂不测算退出情景。":!v?"未取得有效估值基准日，暂不测算退出情景。":"截至 "+v.估值基准日+"，未退出部分公允价值为"+money(base)+"，已回收金额为"+money(returned)+"。情景测算假设剩余持仓全部退出，未扣除税费。")+(base!=null&&returned!=null?reportCharts.bars("不同估值情景下的累计回收",["80% 估值","基准估值","120% 估值"],[.8,1,1.2].map(m=>base*m+returned),"万元"):"")+table(["公允价值情景","剩余回收","累计回收","相对累计出资倍数"],[.8,1,1.2].map(m=>{const recovery=base==null?null:m*base,total=recovery==null||returned==null?null:recovery+returned;return [pct(m),fmt(recovery),fmt(total),total!==null&&paid>0?fmt(total/paid)+"×":"—"]}));
    }
    if(d.settings.clauses?.length)body+=clauseBook.report(d,[r],day());
    body+=h("风险记录")+callout(r.项目名称+"共登记重大风险 "+get(r,"重大风险事项").length+" 条，其中 "+get(r,"重大风险事项").filter(intakeCore.openRisk).length+" 条尚未关闭。")+table(["发生日期","等级","风险","状态"],get(r,"重大风险事项").map(x=>[esc(x.发生日期),esc(x.风险级别),esc(x.风险内容),esc(intakeCore.riskState(x))]));
   }
  }else if(i===4){
   const performanceYear=/^20\d\d$/.test(sub)?sub:day().slice(0,4);
   period=performanceYear+" 年绩效 · 返投累计至 "+day();
   select=selector([...new Set([day().slice(0,4),String(+day().slice(0,4)-1),...(d.settings.policyResults||[]).map(x=>x.period.slice(0,4))])],performanceYear);
   body=h("返投完成情况")+callout("截至 "+day()+"，累计已认定返投 "+money(recognized)+"，"+(target>0?"完成目标的 "+pct(recognized/target)+"，距目标尚差 "+money(Math.max(0,target-recognized)):"目标未登记或非正，暂不计算完成率")+"。")+table(["目标","已认定","目标完成率","尚差金额"],[[fmt(target),fmt(recognized),pct(target>0?recognized/target:null),fmt(target>0?Math.max(0,target-recognized):null)]])+h("认定凭证")+table(["项目","地区","认定金额","凭证编号","认定时间"],claims.map(c=>[esc(c.company||d.直投项目管理.find(r=>r.id===c.project)?.项目名称||"档案缺失"),esc(c.region),fmt(c.amount),esc(c.evidence),esc(c.reviewed)]))+p("仅统计复核通过的返投申报。目标由基金档案维护。")+
    (claims.some(c=>c.calc)?h("协议核定明细")+p("按落地日匹配协议版本。认定上限为到位资金按协议比例折算后与单项上限取低值，按复核日计入累计。仅列示关联协议的记录，金额单位为万元。")+
     table(["企业与地区","落地日","口径及协议","到资 × 比例","单项上限","可认定上限","实认金额"],claims.filter(c=>c.calc).map(c=>{
      const x=c.calc;
      return [esc(x.company+" · "+x.region),esc(x.landedOn),esc(x.scope+" · "+x.ref+" V"+x.revision),policyDesk.fmt(x.capital)+" × "+policyDesk.fmt(x.rate)+"%",x.cap==null?"未设":policyDesk.fmt(x.cap),policyDesk.fmt(x.limit),policyDesk.fmt(c.amount)];
     })):"")+policyDesk.report(d,root.id,performanceYear);
  }else if(i===5){
   const today=day(),rank=level=>["低","中","高"].indexOf(level);
   const risks=projects.flatMap(r=>get(r,"重大风险事项").filter(intakeCore.openRisk).map(x=>({r,x})))
    .sort((a,b)=>rank(b.x.风险级别)-rank(a.x.风险级别));
   const high=risks.filter(({x})=>x.风险级别==="高");
   const focus=high.length?"其中高风险 "+high.length+" 项，涉及 "+[...new Set(high.map(({r})=>name(r)))].slice(0,3).join("、")+(high.length>3?"等企业":"")+"。":"";
   const late=t=>["待填报","已退回"].includes(t.status)&&t.due&&t.due<today;
   const tasks=(d.settings.intake||[]).filter(t=>!["已取消","已完成"].includes(t.status)&&(t.target===root.id||rows.some(x=>x.t?.id===t.target)))
    .sort((a,b)=>Number(!!late(b))-Number(!!late(a))||String(a.due||"—").localeCompare(String(b.due||"—")));
   const overdue=tasks.filter(late).length;
   const focusPositions=[...exposure].sort((a,b)=>b.exposure-a.exposure).slice(0,5);
   body=h("基金运营摘要")+performance()+info()+concentration()+
    (focusPositions.length?table(["主要持仓企业","行业","穿透成本（万元）","占已知成本比重"],
     focusPositions.map(c=>[esc(name(c.p)),esc(c.p.清科行业||"—"),fmt(c.exposure),pct(cost?c.exposure/cost:null)])):"")+
    h("未关闭风险")+callout("关联项目尚有 "+risks.length+" 项风险未关闭。"+focus)+
    (risks.length?table(["企业","风险等级","风险内容","处置状态"],risks.map(({r,x})=>[esc(name(r)),esc(x.风险级别),esc(x.风险内容),esc(intakeCore.riskState(x))])):"")+
    h("待跟进事项")+callout("截至 "+today+"，尚有 "+tasks.length+" 项报送任务待跟进，其中 "+overdue+" 项已逾期。")+
    (tasks.length?table(["主体","季度","负责人","截止日","状态"],tasks.map(t=>[esc(t.name),esc(t.period),esc(t.manager),esc(t.due),esc(t.status)+(late(t)?" · 逾期":"")]))+
    p("逾期仅统计已过截止日且仍待填报或已退回的任务。待审核和整改中的任务单独跟进。"):"");
  }else if(annual){
   period=year+" 年";select=selector(Array.from({length:10},(_,j)=>now.getFullYear()-j),year);
   const annualRows=projects.map(r=>{const record=get(r,"财务情况").filter(x=>+x.年度===year&&x.报表类型==="年度报表");const v=record.length===1?record[0]:{};return [esc(name(r)),esc(v.币种||"—"),fmt(v.本年累计营业收入),fmt(v.本年累计净利润),fmt(v.就业人数??v.从业人数),fmt(v.缴纳税费??v.本年累计纳税额)]});
   body=h("年末投资概况")+info()+callout("年内已认定返投 "+fmt(recognized)+" 万元。按年末登记持有关系筛选，分类取当前档案。")+breakdown("产业分布")+h("企业年度贡献")+table(["企业","币种","营收","净利润","就业人数","纳税额"],annualRows)+p("缺少唯一年度报表的项目留空。不同币种不合并。")+policyDesk.report(d,root.id,String(year));
  }
  if(!lp)body+=h("数据复核")+p("按基金与项目登记档案编制。穿透成本为上级累计权益乘项目已投金额，不含未关联或资料不完整的路径。") + issues.map(p).join("");
  if(i===0)body+=childChapter(d,rows,qlabel,root);
  const doc=reportStudio.layout(type,quarterly.cover(type,root,period,sample,lp?"投资人专属对账":"内部复核稿")+body,lp?scope:{...(scope||{root,d,companies,projects,claims,year:annual?year:null}),period},decisionId?"":undefined)+'</div>';
  if(exporting)return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(type)+'</title><style>'+quarterly.css+'</style>'+doc+'</html>';
  return top+controls(select)+reportStudio.versionTools(type)+panel('<style>'+quarterly.css+'</style>'+doc,"iv-paper");
 }
 document.addEventListener("change",e=>{if(e.target.id==="rl-project")navigate(page,rid,group,sub,e.target.value)});
 return {titles,render,childChapter,lpPeriods};
})();
