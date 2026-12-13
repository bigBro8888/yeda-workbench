"use strict";
// An independent, editable browser data set. Never patch an existing archive or a team session.
const demoData=(()=>{
 // A shared URL must open the same portfolio for new and returning visitors.
 // Keep both user-owned archives and changes to the earlier demo separately accessible.
 const previous="yeda.showcase.v1",current="yeda.showcase.v2";
 const requested=team?null:new URLSearchParams(location.search).get("demo");
 const hasPrevious=!team&&localStorage.getItem(previous)!==null;
 const review=["review","strategy","indicators","screening","deals","governance","capital","allocation","liquidation","relations","filing","returns","meeting","weekly","archives","forms","reading","feeds","restore"].includes(requested);
 const mode=review?requested:requested==="0"?"0":requested==="previous"&&hasPrevious?"previous":"1";
 const enabled=!team&&mode!=="0",legacy=enabled&&mode==="previous";
 const storage=review?"yeda.showcase."+mode+".v1":legacy?previous:current;
 const storageKey=key=>enabled?(review?"showcase."+mode+".v1.":legacy?"showcase.":"showcase.v2.")+key:key;
 const files=review?"yeda-showcase-"+mode+"-files":legacy?"yeda-showcase-files":"yeda-showcase-v2-files";
 const people=["林知远","沈清和","周予安","陈思齐","许明川","陆晨"];
 const funds=[
  ["启明先进制造一期",50000,40000,"投资期"],["海川科创基金",30000,24000,"投资期"],
  ["新源成长基金",20000,14000,"投资期"],["广泽产业一期",25000,20000,"退出期"],
  ["嘉禾创新基金",15000,12000,"延长期"],["星海创业基金",10000,7000,"投资期"],
  ["临湾数字产业基金",12000,9000,"投资期"],["远岚低碳基金",10000,8000,"退出期"],["新源成长基金联合",18000,12000,"延长期"]
 ];
 // Index in the fund array, stage index and cost (CNY 10,000). All entities are fictional.
 const deals=[
  ["澄川智造","先进制造","工业机器人精密减速器","烟台",121.39,37.54,0,5,3600],
  ["南岭新材","新材料","航空用耐高温复合材料","济南",117.12,36.65,0,1,1800],
  ["云帆科技","人工智能","港口设备视觉检测","青岛",120.38,36.07,1,2,2400],
  ["远浦装备","高端通用设备","深海清洁能源施工装备","威海",122.12,37.51,0,3,3200],
  ["新禾能源","新能源装备","储能变流器及电池管理系统","潍坊",119.16,36.71,2,4,2600],
  ["沐山光电","光电科技","车载光学传感器","苏州",120.59,31.3,1,5,4200],
  ["辰屿微电","集成电路","功率芯片与封装测试","无锡",120.31,31.49,8,5,2800],
  ["蓝湾海工","高端通用设备","船舶动力系统","烟台",121.45,37.47,0,6,5000],
  ["清源智储","新能源装备","工商业储能系统","合肥",117.28,31.86,2,5,3100],
  ["禾境生物","生物医药","体外诊断试剂","杭州",120.15,30.27,3,7,2600],
  ["凌岳精密","航空航天","航空零部件精密加工","西安",108.93,34.34,4,5,3200],
  ["北辰云航","低空经济","飞行器姿态控制","深圳",114.06,22.54,5,5,2100],
  ["泓睿数科","人工智能","工业运动控制软件","上海",121.47,31.23,6,5,3400],
  ["新浦循环","新材料","再生纤维与绿色包装","宁波",121.55,29.87,7,6,2300],
  ["见微量测","量子技术","高精度测量仪器","北京",116.4,39.91,1,0,1200],
  ["森澜医疗","生物医药","微创介入设备","青岛",120.44,36.19,0,5,2900],
  ["明岚智控","先进制造","自动化生产线控制器","烟台",121.31,37.57,1,5,3800],
  ["星桥芯材","集成电路","电子级高纯材料","济南",117.08,36.67,3,7,2200],
  ["石竹智联","人工智能","物流园区调度平台","成都",104.07,30.57,6,2,1600],
  ["朗牧新材","新材料","可回收树脂材料","威海",122.07,37.42,7,1,1400]
 ];
 const periods=["2024Q4","2025Q1","2025Q2","2025Q3","2025Q4","2026Q1","2026Q2","2026Q3"];
 const round=x=>Math.round(x*100)/100;
 const end=q=>fundReturns.end(quarterly.index(q));
 const manager=i=>people[i%people.length];
 const idFor=(r,section,i)=>r.id+"-"+section+"-"+i;
 const comparisonDate="2026-09-30";
 const source="虚拟演示数据，仅供功能展示，不代表实际投资或业绩。";
 const tasks=["核实核心客户订单及回款进度","跟踪二期产线验收","复核研发预算执行情况","更新客户集中度与授信情况","现场走访并确认扩产安排"];
 const riskText=["前两大客户结算周期延长，需复核应收款账龄。","二期产线验收晚于原计划，需按月跟进交付进度。","核心零部件采购价格上升，毛利率承压。","海外订单存在汇率波动风险，需核对结算条款。","新增客户收入占比提升，关注信用额度变化。"];
 const address=(place,i)=>place+"市科创园"+(i+1)+"号楼";
 function governance(r,n,i){
  const company=r.企业全称||r.基金简称,person=r.项目经理||r.基金经理,seal="投资业务合同专用章";
  const put=(key,data)=>n[key]=[{id:idFor(r,key,1),填写人:person,填写时间:"2026-09-22",状态:"审批通过",...data}];
  const meeting={会议时间:"2026-09-22",会议名称:company+"三季度经营专题会",会议类型:"经营分析会",会议形式:"现场会议",参会人:person+"、"+manager(i+1),会议结果:"按月核对应收账款回收进度，四季度复查。"};
  put(r.基金名称?"基金会议":"投后会议",meeting);
  put("公司三会",{事项标题:"审议年度预算调整方案",事项类型:"董事会",事项日期:"2026-09-22"});
  put("重要事项决策",{事项名称:"调整年度经营预算",事项类别:"经营决策",流程发起人:person,申请时间:"2026-09-20",是否用印:"是",印章名称:seal,关联会议结果:meeting.会议结果});
  put("一般事项",{事项名称:tasks[i%5],事项类型:"经营跟踪",事项结果:"已与财务负责人核对，纳入下期走访清单。"});
  put("委派人员",{姓名:manager(i+2),职务:"董事",代表公司:"示例投资集团",被投企业:company,委派开始时间:"2024-06-01",委派结束时间:"2027-05-31",状态:"在任",是否专职:"否"});
  put("用印管理",{用印事项名称:"经营情况确认函",印章名称:seal,用印主体:"示例投资集团",申请人:person,申请日期:"2026-09-21",用印日期:"2026-09-22"});
  put("协议签订",{合同名称:company+(r.基金名称?"合伙协议":"股权投资协议"),合同类型:r.基金名称?"基金合同":"股权投资", "合同金额（万元）":r.基金认缴规模||r.拟投资金额,合同经办日期:"2024-05-16",发起人:person,发起日期:"2024-05-10"});
  put("协议执行情况",{协议名称:n.协议签订[0].合同名称,条款类型:"信息披露",条款内容:"季末后 20 个工作日内提交经营报告。",提醒时间:"2026-10-15",执行情况:r.企业全称&&![6,7,15,16].includes(i)?"已执行":"跟进中",说明:"核对数据及附件后归档。"});
  const exited=r.项目状态==="全部退出";
  put("退出计划",{预计退出日期:exited?"2026-09-10":"2028-06-30",拟退出方式:"股权转让",退出时点估值:round((r.基金实缴规模||r.投后估值)*1.32),本次退出计划:exited?"完成转让并收回价款":"分阶段征集意向受让方",退出风险及建议:"跟踪同业估值及受让方资金安排。",状态:exited?"已执行":"评估中"});
  put("退出决策",{事项名称:"股权转让可行性评估","退出金额（万元）":round((r.已投资金额||r.拟投资金额)*1.32),"持股比例（%）":r.基金名称?100:10,事项结果:exited?"已执行":"提请审议",状态:exited?"审批通过":"草稿"});
  n.定期报告=periods.filter(q=>!(q==="2025Q2"&&[1,8].includes(i)&&r.基金名称)&&!(q==="2026Q3"&&[5,6].includes(i)&&r.基金名称)).map(q=>({
   id:idFor(r,"报告",q),报告标题:company+" "+q+" 运营报告",报告分类:"季度报告",报告年度:q.slice(0,4),报告季度:"一二三四"[q[5]-1]+"季度",上传日期:shift(end(q),12),备注:"经营与风险跟踪",定期报告附件:company+"-"+q+".txt"
  })).reverse();
  n.文档资料=n.定期报告.map(x=>({id:"demo-doc-"+x.id,文件名称:x.定期报告附件,类别:"定期报告",附件类型:"TXT",上传人:person,上传时间:x.上传日期}));
  n.变更记录=["更新经营数据","核对投资协议","归档会议纪要"].map((操作,k)=>({id:idFor(r,"变更",k),操作,填写人:person,填写时间:["2026-10-15","2026-09-26","2026-09-22"][k]}));
  const flow=r.基金名称?detailGroups.投资流程:projectStages;
  for(const [j,k] of flow.entries()){
   if(n[k])continue;
   const pending=!r.基金名称&&j>projectStages.indexOf(r.项目状态);
   put(k,{事项名称:company+" · "+k+(pending?"预案":"申请"),状态:pending?"草稿":"审批通过",填写时间:pending?"2026-09-22":"2024-0"+Math.min(9,j+1)+"-10",备注:pending?"计划事项，待前序流程完成后审议。":"已归档相关材料。"});
  }
 }
 const shift=(date,k)=>new Date(Date.parse(date)+86400000*k).toISOString().slice(0,10);
 function financial(i,q){
  const year=q.slice(0,4),term="一二三四"[q[5]-1]+"季度",t=(+year-2024)*4+Number(q[5])-4;
  const revenue=y=>Math.round((3400+i*418)*q[5]*(1+(y-2024)*(.06+(i%4)*.035))*(i===0&&y===2026?.77:1));
  const sales=revenue(+year),assets=21500+i*1030+t*540,debt=Math.round(assets*(.31+i%5*.041)),gross=Math.round(sales*(.26+i%6*.018)),profit=Math.round(sales*(.072+i%5*.013)),jobs=112+i*21+t*7;
  return {报表类型:"季度报表",年度:year,期间:term,报表期间:year+"年 "+term,填写时间:shift(end(q),14),币种:"人民币",总资产:assets,货币资金:Math.round(assets*.17),总负债:debt,流动资产:round(assets*.52),所有者权益:assets-debt,流动负债:round(debt*.63),资产负债率:round(debt/assets*100),流动比率:round(assets*.52/(debt*.63)),
   "销售商品、提供劳务收到的现金":round(sales*.93),"购买商品、接受劳务支付的现金":round(sales*.68),经营性现金流净额:round(profit*.87),本年累计营业收入:sales,收入同比增长率:round((sales/revenue(+year-1)-1)*100),本年累计毛利:gross,毛利率:round(100*gross/sales),本年累计净利润:profit,净利率:round(100*profit/sales),就业人数:jobs,其中区内就业人数:Math.round(jobs*.68),缴纳税费:round(profit*.2),其中区内缴纳税费:round(profit*.16),当年累计营业成本:sales-gross,短期借款:round(debt*.21),当年累计研发费用:round(sales*.095),files:[]};
 }

 function projects(d,fs){
  // Keep a pending collection queue, with a filed Q3 statement in every portfolio.
  const pending=new Set([7,15,6,16]);
  d.直投项目管理=deals.map(([name,industry,business,city,x,y,owner,stage,cost],i)=>{
   const managerName=i===0?"演示用户":manager(i),closed=stage===7,paid=stage>=5?cost:0;
   const r={id:"P"+i,企业简称:name,企业全称:name+"有限公司",项目名称:name+"股权投资项目",统一社会信用代码:"DEMOYEDA"+String(i+1).padStart(10,"0"),企业类型:"有限责任公司",被投企业注册地:"境内",投资类型:"股权类",注册状态:"已注册",注册资本:cost*2,实缴资本:cost*1.8,登记机关:city+"市市场监督管理局",法定代表人或执行事务合伙人:manager(i+3),成立日期:"201"+(4+i%6)+"-04-20",清科行业:industry,七大行业:industry,主营业务:business,经营范围:business+"的研发、生产与销售",运营主体所在地:city,经度:x,纬度:y,注册地址:address(city,i),项目经理:managerName,是否属于国企:"否",是否上市:[7,13].includes(i)?"是":"否",上市进展:"持续跟踪",企业简介:city+"本地企业，专注于"+business+"。",企业标签:industry,所属板块:industry,储备类型:"保持跟踪★★",项目来源:["产业园推荐","机构推荐","自主拓展"][i%3],项目特色:"具备"+business+"自主研发能力",最新业绩:"已取得批量订单",融资需求:"拟融资 "+cost+" 万元",落地需求及进展:"生产基地已完成选址",初步判断:"关注订单交付和现金回收",
    管理平台:"产业投资平台",出资主体:fs[owner].基金简称,项目状态:projectStages[stage],拟投资金额:cost,累计出资金额:paid,初始投资金额:paid,投资方式:"股权投资",投资轮次:["A 轮","B 轮","C 轮"][i%3],首次出资日期:paid?"2024-06-18":"",投前估值:cost*9,投后估值:cost*10,初始持股比例:10,是否已入库:"是",录入人:managerName,录入时间:"2024-02-16"};
   const n=d.notes[r.id]={};governance(r,n,i);
   if(typeof enterpriseDesk!=="undefined")n.产业关系=enterpriseDesk.seedEdges(r,i);
   const earlier=["2023Q4","2024Q1","2024Q2","2024Q3"];
   n.财务情况=[...earlier,...periods].filter(q=>q!=="2026Q3"||!pending.has(i)).flatMap(q=>{
    const row={id:idFor(r,"财务",q),填写人:managerName,...financial(i,q)};
    if(!q.endsWith("4"))return [row];
    return [row,{...row,id:row.id+"A",报表类型:"年度报表",期间:"全年",报表期间:row.年度+"年 全年",填写时间:shift(end(q),73)}];
   }).reverse();
   n.项目跟进=[0,1,2].map(j=>({...Object.fromEntries(fields.项目跟进管理.split(" ").map(k=>[k,r[k]])),id:idFor(r,"跟进",j),projectId:r.id,事项名称:tasks[(i+j)%5],跟进类型:["走访","视频会议","线上沟通"][j],所在地:city,投资进展:r.项目状态,下步计划:tasks[(i+j+1)%5],存在问题:"关注本期回款节奏",项目组:industry+"组",记录人员:managerName,跟进日期:["2026-11-24","2026-09-28","2026-07-02"][j],数据来源:paid?"投后":"投前"}));
   n.重大风险事项=[{id:idFor(r,"风险",1),风险级别:["中","低","高","中","低"][i%5],风险类型:["回款风险","经营风险","成本风险","市场风险","信用风险"][i%5],风险内容:riskText[i%5],发生日期:"2026-09-"+(10+i),创建日期:"2026-09-"+(10+i),创建人:managerName,状态:"审批通过"}];
   const risk=n.重大风险事项[0];
   const old=closed||![0,5,7,8,11,13].includes(i);
   if(old){
    risk.发生日期=risk.创建日期="2025-12-"+(10+i);
    risk.remedy={owner:manager(i),status:"已销号",due:"2026-02-15",events:[{action:"riskAssign",date:"2026-01-06",owner:manager(i),actor:"风控专员",due:"2026-02-15",reason:"核查对应经营台账"},{action:"riskSubmit",date:"2026-01-29",actor:manager(i),reason:"完成核查并提交凭证"},{action:"riskApprove",date:"2026-02-02",actor:manager(i+1),reason:"已复查经营台账及相关凭证，确认事项关闭。"}]};
   }else if(i!==0&&i!==11){
    const owner=i===5?"演示用户":manager(i),due=i===7?"2026-11-26":"2026-12-25";
    risk.remedy={owner,status:"整改中",due,events:[{action:"riskAssign",actor:"风控专员",owner,date:"2026-10-13",due,reason:"请逐项核验并提交说明和凭证。"}]};
   }
   if(i===5)risk.风险内容="车载传感器客户验收延后，需复核回款计划。";
   if(i===7)risk.风险内容="船舶动力系统试验排期推迟，需核对交付节点及违约责任。";
   if(i===11)risk.风险内容="飞行器适航验证尚待完成，可能影响批量交付时间。";
   if(i===13)risk.风险内容="回收原料采购价格波动较大，需核对在手订单毛利水平。";
   if(i!==0)d.notes.daily.push({id:"risk-job-"+i,objectId:r.id,subject:r.项目名称,entryId:risk.id,sub:"重大风险事项",module:"直投项目管理",group:"投后管理",name:r.企业简称+" · "+risk.风险类型,type:"我的已办",stage:"审批通过",person:managerName,date:risk.发生日期,reviewedAt:shift(risk.发生日期,2),submitted:{风险级别:risk.风险级别,风险内容:risk.风险内容}});
   n.后续融资情况=[{id:idFor(r,"融资",0),出资主体:"青岳产业资本",融资时间:"2025-12-17",企业融资轮次:"第二轮","融资前估值（万元）":cost*12,"本轮融资总金额（万元）":cost,"本轮融资后估值（万元）":cost*13,"此轮融资后我方最新占比（%）":round(120/13)}];
   if(paid){
    n.资金流水=[{id:idFor(r,"付款",0),"费用金额（万元）":cost,资金流向:"付款",费用发生时间:r.首次出资日期,申请人:managerName,申请时间:"2024-06-14",填写人:managerName,填写时间:r.首次出资日期,往来单位:r.企业全称,业务类型:"项目出资",资金类型:"股权投资",备注:r.投资轮次+"股权投资款"}];
    const income=round(cost*(closed?1.32:stage===6?.46:.08));
    n.项目回收款=[{id:idFor(r,"回款",0),时间:"2026-09-10",回收款类型:stage>=6?"股权转让":"分红","金额(万元)":income,状态:"审批通过",往来单位:r.企业全称,填写人:managerName,填写时间:"2026-09-10",业务类型:"项目回款",备注:"三季度回款"}];
    n.项目估值=periods.map((q,j)=>{
     const portion=j===7?(closed?0:stage===6?.7:1):1;
     const fair=round(cost*(1+j*.028+i%5*.012-(j===7&&i%3===0?.07:0))*portion);
     const share=(j>=4?120/13:10)*portion,back=j===7?income:0;
     return {id:idFor(r,"估值",q),估值基准日:end(q),估值方式:"市场法","最新整体估值（万元）":share?round(fair*100/share):round(cost*13.2),"最新持股比例（%）":round(share),"未退出部分公允价值（万元）":fair,"已回收金额（万元）":back,"当前投资总价值（万元）":round(fair+back)};
    }).reverse();
   }
   return r;
  });
  d.企业库=d.直投项目管理.map((r,i)=>({...r,id:"E"+i}));
  d.资源池=d.企业库.map((r,i)=>({...r,id:"R"+i})).concat(["熙宁精工","弈海传感","维岭仪器"].map((name,i)=>({id:"RX"+i,企业全称:name+"有限公司",企业简称:name,是否已入库:"否",录入人:manager(i),录入时间:"2026-11-30",主营业务:deals[i][2],项目经理:manager(i),储备类型:"储备项目★"})));
  d.项目跟进管理=d.直投项目管理.flatMap(r=>d.notes[r.id].项目跟进).sort((a,b)=>b.跟进日期.localeCompare(a.跟进日期));
  d.行业图谱=[...new Set(deals.map(x=>x[1]))].map((行业名称,i)=>({id:"I"+i,行业名称}));
 }
 function holdings(d,fs){
  // Ownership edges also drive LP commitments, look-through reports and portfolio risk.
  for(const [a,b,share] of [[0,1,25],[0,2,20],[0,3,20],[8,6,25],[1,8,20],[2,5,20],[3,4,20],[3,7,25]]){
   if(mode==="relations"&&b===6)continue;
   const r=fs[a],c=fs[b],n=d.notes[r.id],paid=c.基金实缴规模,sub=c.基金认缴规模,cost=paid*share/100;
   n.已投子基金信息.push({id:idFor(r,"子基金",b),关联档案:c.id,基金名称:c.基金名称,生效日期:"2024-05-15",状态:c.基金状态,"权益比例（%）":share,"基金认缴规模（万元）":sub,"基金实缴规模（万元）":paid,"我方认缴规模（万元）":sub*share/100,"我方实缴规模（万元）":cost,"其他方认缴金额（万元）":sub*(100-share)/100,"其他方实缴金额（万元）":paid-cost,"剩余额度（万元）":sub-paid,"我方待实缴金额（万元）":(sub-paid)*share/100});
   r.已投资金额+=cost;
  }
  for(const [i,p] of d.直投项目管理.entries()){
   const cost=p.累计出资金额;if(!cost)continue;
   const owners=i===0?[[0,.75],[8,.25]]:[[deals[i][6],1]];
   for(const [k,fraction] of owners){
    const r=fs[k],n=d.notes[r.id],history=d.notes[p.id].项目估值,v=history[0],amount=round(cost*fraction),income=round(v["已回收金额（万元）"]*fraction),fair=round(v["未退出部分公允价值（万元）"]*fraction);
    n.已投项目信息.push({id:idFor(r,"投资",i),关联档案:p.id,项目名称:p.项目名称,生效日期:p.首次出资日期,首次出资日期:p.首次出资日期,项目状态:p.项目状态,"权益比例（%）":round(v["最新持股比例（%）"]*fraction),"累计已投金额（万元）":amount,"累计已退出金额（万元）":income,"最新估值（万元）":fair,MOIC:round((fair+income)/amount),DPI:round(income/amount)});
    if(p.项目状态==="全部退出"){
     const edge=n.已投项目信息.at(-1);
     edge.失效日期="2026-09-11";
     edge["权益比例（%）"]=history[1]["最新持股比例（%）"];
    }
    const edge=n.已投项目信息.at(-1),key="权益比例（%）",current=edge[key];
    edge[key]=round(10*fraction);
    if(i===5){
     edge[key]=8;edge["累计已投金额（万元）"]=amount-840;
     intakeCore.changeEquity(edge,{date:"2024-09-12",type:"追加投资",after:10,amount:120,currency:"USD",fxRate:"7.0000",round:"A+ 轮",basis:"沐山光电 A+ 轮增资协议"},r.基金经理,"2024-09-12");
    }
    const diluted=round(history.find(x=>x.估值基准日==="2025-12-31")["最新持股比例（%）"]*fraction);
    intakeCore.changeEquity(edge,{date:"2025-12-17",type:"融资稀释",after:diluted,basis:p.企业简称+"第二轮增资协议"},r.基金经理,"2025-12-17");
    if(current<diluted){
     const transfer=intakeCore.changeEquity(edge,{date:"2026-09-10",type:"部分转让",after:current,basis:p.企业简称+"股权转让协议"},r.基金经理,"2026-09-10");
     transfer.released=String(round(amount*.3));
    }
    if(owners.length===1)d.notes[p.id].项目回收款[0].关联基金流水="back-"+edge.id;
    for(const x of history)n.项目持仓估值.push({id:idFor(r,"持仓"+i,x.估值基准日),关联档案:p.id,项目名称:p.项目名称,估值基准日:x.估值基准日,"未退出部分公允价值（万元）":round(x["未退出部分公允价值（万元）"]*fraction),"累计回收金额（万元）":round(x["已回收金额（万元）"]*fraction),估值依据:"季度估值工作底稿 · 市场法"});
    r.已投资金额+=amount;r.已投项目数++;
   }
  }
 }
 function settle(d,r,section,row,date,party,person){
  const n=d.notes[r.id],list=n[section]??=[],id=idFor(r,section,list.length);
  const [direction,key]=cashAudit.fields[section],amount=row[key],ref="DEMO-"+r.基金编号+"-"+section+"-"+list.length;
  const item={id,状态:"审批通过",...row};list.push(item);
  const rec={id:"rc-"+id,owner:r.id,entry:id,section,date,at:date,direction,amount,actor:person,reference:ref,files:[]};
  d.settings.receipts.push(rec);
  n.现金流.push({id:rec.id,receiptId:rec.id,发生时间:date,类型:direction,业务类型:section,往来单位:party,投资人编号:row.投资人编号,"发生金额（万元）":amount,资金类型:"人民币",备注:ref});
  d.notes.daily.push({id:"job-"+id,objectId:r.id,subject:r.基金名称,entryId:id,sub:section,module:d.自管基金.includes(r)?"自管基金":"参股基金",group:section==="缴款通知"||section==="注资缴款"?"投资人管理":"运营管理",name:r.基金简称+" · "+section+" · "+party,type:"我的已办",stage:"审批通过",person,date,reviewedAt:date,submitted:{...item}});
 }

 function fundBooks(d,fs,r,i){
  const n=d.notes[r.id],capital=r.基金实缴规模,person=r.基金经理;
  governance(r,n,i);
  // Preserve completed mandates in the sample books without adding current management roots.
  n.受托管理??=[{id:"mandate-"+i,委托方:i%2?"齐润产业资本":"滨海产业引导基金",受托主体:"示例投资集团",
   受托范围:["投后走访与季度报告","季度经营数据复核","出资与分配核对"][i%3],协议编号:"DEMO-WT-2024-0"+(i+1),
   生效日期:"2024-06-01",失效日期:i===8?"":"2025-05-01"}];
  const parent=fs.find(f=>d.notes[f.id].已投子基金信息.some(e=>e.关联档案===r.id));
  const parentRate=parent&&d.notes[parent.id].已投子基金信息.find(e=>e.关联档案===r.id)["权益比例（%）"];
  const mandateOnly=mode==="relations"&&i===6;
  const holders=[[mandateOnly?"临湾发展控股":"示例投资集团",20],["滨海产业引导基金",40],["齐润产业资本",39-(parentRate||0)],[r.基金管理人,1]];
  if(parent)holders.push([parent.基金名称,parentRate]);
  n.集团出资权益=mandateOnly?[]:[{id:"group-"+i,组织路径:"示例投资集团/产业投资平台",出资主体:"示例投资集团",主体编码:"DEMO-GROUP","集团持有比例（%）":100,"基金权益比例（%）":20,生效日期:"2024-05-15",登记依据:"合伙协议及出资清单"}];
  n["认缴/实缴信息"]=holders.map(([name,pct],j)=>{
   const id="lp-"+i+"-"+j,amount=capital*pct/100;
   const row={id,投资人名称:name,是否内部投资人:j===0&&!mandateOnly?"是":"否",投资角色:j===3?"普通合伙人":"有限合伙人","认缴占比（%）":pct,"认缴金额（万元）":r.基金认缴规模*pct/100,"实缴金额（万元）":amount};
   if(!d.投资人库.some(x=>x.投资名称===name))d.投资人库.push({id:"inv-"+id,投资名称:name,投资人类型:"机构",是否内部投资人:row.是否内部投资人,填写时间:"2024-04-08",填写人:person});
   const counterparty={投资人编号:id,投资人名称:name,是否内部投资人:row.是否内部投资人};
   settle(d,r,"缴款通知",{...counterparty,期数:1,缴款截止日期:"2024-05-15","本期应缴金额（万元）":amount},"2024-05-15",name,person);
   for(const [k,date] of ["2025-09-25","2026-06-23","2026-09-25"].entries()){
    settle(d,r,"基金分配",{...counterparty,"本期分配总金额（万元）":round(amount*[.01,.02,.025][k]),基金分配日期:date,资金来源:"可分配收益",填写人:person},date,name,person);
   }
   return row;
  });
  for(const x of [...n.已投子基金信息,...n.已投项目信息]){
   const name=x.基金名称||x.项目名称,amount=x["我方实缴规模（万元）"]||x["累计已投金额（万元）"];
   const payments=[[x.生效日期,x.权益变更?.some(e=>e.amount)?intakeCore.costAt(x,x.生效日期):amount],...(x.权益变更||[]).filter(e=>e.amount).map(e=>[e.date,e.amount])];
   for(const [date,value] of payments)settle(d,r,"注资缴款",{申请日期:"2024-05-10","协议金额（万元）":x["我方认缴规模（万元）"]||+value,"付款金额（万元）":+value,实际付款日期:date,出资主体:name,"已缴金额（万元）":+value,发起人:person},date,name,person);
   if(x.项目名称)n.现金流.push({id:"back-"+x.id,往来单位:name,发生时间:"2026-09-10",类型:"收款",资金类型:"人民币",业务类型:"项目回款","发生金额（万元）":x["累计已退出金额（万元）"],备注:"第三季度项目回款"});
  }
  n.基金估值=[];n.基金业绩=[];
  let last=capital;
  for(const [j,q] of periods.entries()){
   const fee=round(capital*.003),date=shift(end(q),-3),back=j>=7?n.已投项目信息.reduce((sum,x)=>sum+x["累计已退出金额（万元）"],0):0;
   settle(d,r,"基金管理费",{单号:"GL-"+r.基金编号+"-"+q,投资人:r.基金管理人,缴付期间:q,"本期应付管理费（万元）":fee,"实付管理费（万元）":fee,实际付款日期:date,基金管理人:r.基金管理人,申请人:person},date,r.基金管理人,person);
   const distributed=capital*([3,6,7].includes(j)?j===3?.01:j===6?.02:.025:0);
   const gain=round(capital*([.012,.025,.018,-.006,.048,.019,.034,.026][j]+i*.0008));
   const value=round(last+gain-distributed),holding=n.项目持仓估值.filter(x=>x.估值基准日===end(q)).reduce((s,x)=>s+x["未退出部分公允价值（万元）"],0);
   n.基金估值.unshift({id:idFor(r,"估值",q),定期估值季度:q,"期末净资产（万元）":value,"估值损益（万元）":round(gain+fee-capital*.002),"已实现损益（万元）":capital*.0015,"利息及其他收入（万元）":capital*.0005,"汇兑损益（万元）":0,"费用及税金（万元）":fee,"整体估值（万元）":value,"在投估值（万元）":round(holding+n.已投子基金信息.reduce((s,c)=>s+c["我方实缴规模（万元）"],0)),估值方式:"市场法","最新占比（%）":20});
   const result=fundReturns.analyze(d,r,quarterly.index(q),quarterly.index);
   n.基金业绩.unshift({id:idFor(r,"业绩",q),基金季度:q,"累计投资成本（万元）":r.已投资金额,"累计回款金额（万元）":round(back),"Net-IRR（%）":round(result.irr),"DPI（%）":round(result.dpi),"TVPI（%）":round(result.tvpi),MOIC:round((value+result.paid+fee*(j+1))/capital)});
   last=value;
  }
  // Open items remain available in the settlement desk without counting as paid.
  n.基金管理费.push({id:idFor(r,"费用待付",i),单号:"GL-"+r.基金编号+"-2026Q4",投资人:r.基金管理人,基金管理人:r.基金管理人,缴付期间:"2026Q4","本期应付管理费（万元）":round(capital*.003),"实付管理费（万元）":0,申请人:person,状态:"审批通过"});
  const order=n.基金管理费.at(-1);
  d.notes.daily.push({id:"fee-"+i,objectId:r.id,entryId:order.id,sub:"基金管理费",group:"运营管理",module:d.自管基金.includes(r)?"自管基金":"参股基金",name:r.基金简称+" · 四季度管理费",subject:r.基金名称,person,date:"2026-12-02",type:"我的已办",stage:"审批通过",submitted:{...order}});
  n.现金流.sort((a,b)=>b.发生时间.localeCompare(a.发生时间));
  n.基金管理费.reverse();n.基金分配.reverse();
  const projects=n.已投项目信息.map(x=>d.直投项目管理.find(p=>p.id===x.关联档案));
  for(const year of [2025,2026]){
   const basis={fund:r.id,fundName:r.基金名称,status:"已认定",reviewed:year+"-10-15",period:String(year),evidence:"模拟项目落地台账 "+r.基金编号+"-"+year,author:person,reviewer:"运营管理部",date:year+"-10-09",basis:"招商考核台账与落地回执",reason:"已核对证明"};
   d.settings.policyResults.push({...basis,id:r.id+"-goal"+year,target:true,landed:projects.length+1,jobs:500,tax:300,capital:6000});
   for(const [j,p] of projects.entries()){
    if(d.settings.policyResults.some(x=>x.project===p.id&&x.fund!==r.id))continue;
    if(mode==="returns"&&i===0&&year===2025&&j>0)continue;
    const record={...basis,evidence:basis.evidence+"-"+p.id,project:p.id,key:investor.entityKey(p),company:p.企业全称,industry:p.清科行业,region:p.运营主体所在地,period:year+"Q3"};
    d.settings.policyResults.push({...record,id:"actual"+year+r.id+p.id,target:false,stage:"已投产",landedOn:(mode==="returns"&&i===0&&j>0?2026:2025)+"-05-16",jobs:106+33*j,tax:72+38*j,capital:1350+450*j});
    if(year===2025&&!(i===0&&(mode==="returns"||p.id==="P15")))d.settings.policyClaims.push({...record,evidence:"FT-"+r.基金编号+"-"+p.id,id:"claim"+year+r.id+p.id,amount:Math.round(n.已投项目信息[j]["累计已投金额（万元）"]*.35)});
   }
  }
 }
 function workflows(d){
  const cfg=d.settings,actor="演示用户",user={name:actor,local:true,role:"管理员"};
  for(const [i,r] of d.直投项目管理.entries()){
   const n=d.notes[r.id],id=r.id;
   cfg.collaboration.push({id:"msg-"+i,kind:"直投项目管理",target:id,date:"2026-11-30",author:r.项目经理,actor:r.项目经理,text:tasks[i%5]+"，请整理本季度变化。",assignee:i===0?actor:r.项目经理,due:"2026-12-22",replies:[]});
   const stage=projectStages.indexOf(r.项目状态),early=stage<3,closed=stage===7;
   const dd="dd-"+i,ic="ic-"+i;
   const check=(action,values,date,key)=>committee.apply(d,{action,...values},user,date,key);
   check("ddCreate",{project:id,tasks:[
    {area:committee.areas[0],title:"核查"+r.主营业务+"订单与主要客户合同",due:"2026-12-18",owner:actor},
    {area:committee.areas[1],title:"核对收入确认与回款凭证",due:"2026-12-22",owner:actor}
   ]},"2026-11-20",dd);
   for(const j of [0,1]){
    if(j===1&&early)continue;
    const task=dd+"-"+j;
    check("ddSubmit",{id:task,level:j===1&&i%3===0?"需关注":"未见异常",finding:j?"收入与开票记录相符，建议持续跟踪回款账期。":"已核对主要客户合同、交货清单及验收单。",basis:r.企业简称+(j?"财务报表与银行收款清单":"销售合同及客户访谈记录")},"2026-11-21",task+"-submit");
    if(j===0||stage>=4)check("ddApprove",{id:task,comment:"已核对抽样凭证，纳入后续跟踪清单。"},"2026-11-22",task+"-review");
   }
   if(i===0){
    const file="demo-doc-"+id+"-law",task=dd+"-law-0";
    n.文档资料.push({id:file,文件名称:r.企业简称+"-技术许可合同（演示）.txt",类别:"协议文本",附件类型:"TXT",上传人:actor,上传时间:"2026-11-21",
     original:source+"\n技术许可合同（演示）　编号 LIC-2026-031\n被许可方："+r.企业全称+"\n第三条　许可限于境内生产使用，有效期三年。未经许可方书面同意不得转授权。\n第八条　控制权变更前应取得许可方书面同意。\n第十二条　本合同经双方盖章生效。"});
    check("ddCreate",{project:id,tasks:[{area:"法律",title:"核实技术许可与控制权变更条款",owner:actor,due:"2026-12-19"}]},"2026-11-21",dd+"-law");
    const initial={id:task,file,level:"需关注",basis:"技术许可合同第八条",finding:"控制权变更须事先取得许可方同意。"};
    check("ddSubmit",initial,"2026-11-22",task+"-v1");
    check("ddReturn",{id:task,comment:"请核实本轮增资是否触发同意权，补充书面依据。"},"2026-11-23",task+"-return");
    check("ddSubmit",{...initial,reply:"已核对增资前后股权表，实际控制人不变，正在征询许可方书面确认。",finding:"建议将许可方书面确认为交割前置条件。"},"2026-11-25",task+"-v2");
   }
   // Screening and post-investment reviews do not amount to investment approval.
   const subject=early||stage===3?"前期调研安排":closed?"退出复盘":stage>=5?"经营跟踪方案":"投资方案";
   check("convene",{project:id,subject:r.企业简称+subject+"审议",memo:"结合"+r.主营业务+"的订单交付、经营现金流和客户集中度核定跟进安排。",place:"第一会议室",date:"2026-12-02",members:[actor],threshold:1,values:[86-i%7,88,90-i%9,81+i%4,82],disposition:"未决事项须在出资前复核。",conditions:[{kind:"其他事项",title:early||stage===3?"完成主要客户访谈纪要":closed?"归档回款凭证及退出总结":"补充核心客户回款跟踪表",owner:actor,due:"2026-12-28"}]},"2026-11-23",ic);
   check("vote",{id:ic,choice:"同意",comment:"按会议约定执行跟踪安排。"},"2026-12-02","vote-"+i);
   if(closed||stage===3||i%3===1){
    const key={id:ic,condition:ic+"-0"},submission=ic+"-report";
    check("resSubmit",{...key,comment:"已完成核对，材料已整理入册。",basis:r.企业简称+subject+"工作底稿"},"2026-12-04",submission);
    if(closed||stage===3)check("resAccept",{...key,submission,comment:"已核对工作底稿，验收通过。"},"2026-12-05",ic+"-review");
   }
   if(stage===3&&mode!=="deals")check("convene",{project:id,subject:r.企业简称+"投资方案审议",memo:"按阶段评估产能、订单及现金回收情况。",place:"第二会议室",date:"2026-12-10",deadline:"2026-12-11",members:[actor],threshold:1,values:[80,84,89,91,83],disposition:"交割前由财务负责人完成回款凭证复核。",conditions:[{kind:"投后承诺",title:"按季度跟踪客户验收",owner:actor,due:"2027-03-31"}]},"2026-12-08",ic+"-proposal");
   if(stage>=4)clauseBook.apply(d,{action:"clCreate",project:id,kind:"信息披露",contract:n.协议签订[0].id,title:"提交年度预算与产销计划",lead:20,owner:actor,due:"2026-12-31"},user,"2026-11-20","cl-"+i);
  }
  for(const [i,f] of [...d.自管基金,...d.参股基金].entries()){
   cfg.collaboration.push({id:"fund-msg-"+i,kind:i<d.自管基金.length?"自管基金":"参股基金",target:f.id,date:"2026-11-24",author:f.基金经理,actor:f.基金经理,text:f.基金简称+"三季度资金及估值底稿已汇总，请核对出资和分配明细。",assignee:f.基金经理,due:"2026-12-25",replies:[{id:"reply-"+i,author:"财务负责人",text:"实缴明细已与银行流水核对，分配金额见本期台账。",date:"2026-11-26"}]});
  }
  for(const [i,f] of d.自管基金.entries()){
   const lp=d.notes[f.id]["认缴/实缴信息"][1],id="signed-"+i;
   const amount=lp["认缴金额（万元）"],name=lp.投资人名称;
   lp.募资来源=id;
   (cfg.fundraising??=[]).push({id,name,amount,fund:f.id,stage:4,entry:lp.id,investor:d.投资人库.find(x=>x.投资名称===name).id,type:"机构",internal:"否",owner:f.基金经理,contract:"DEMO-LP-"+i,signed:"2024-04-10",due:"",updated:"2024-04-12",history:[{date:"2024-04-12",by:f.基金经理,amount,stage:4,note:"首期协议认缴登记"}]});
   fundraising.apply(d,{action:"raiseAmend",id,kind:"追加认缴",amount:200,contract:"DEMO-SUP-"+i,note:"拟参与下一阶段扩募。",signed:"2026-11-30",effective:"2026-12-01"},{name:f.基金经理,role:"管理员"},"2026-12-02","amend-"+i);
   for(const [j,name] of ["安屿创投","长汀产业控股","蓝洲城市发展","林原资本"].entries()){
    const id="lead-"+i+"-"+j,date="2026-11-20",base={fund:f.id,name,type:"机构",internal:"否",due:j===1?"2026-12-01":"2026-12-24",amount:400+j*200};
    fundraising.apply(d,{...base,action:"raiseNew",note:"沟通投资方向与认缴安排。"},user,date,id);
    for(let step=1;step<=j;step++)fundraising.apply(d,{...base,id,action:"raiseFollow",advance:true,note:["","确认出资意向","完成尽调资料交换","签署认缴协议"][step],contract:"DEMO-"+id,signed:date},user,date,id+"-"+step);
    if(j===0){
     fundraising.apply(d,{...base,action:"raiseNew",name:"溪桥产业发展",note:"核实认缴预算。"},user,date,id+"-end");
     fundraising.apply(d,{action:"raiseStop",id:id+"-end",note:"本年度无追加预算。"},user,date,id+"-stop");
    }
   }
  }
  const status=["整改中","已完成","待审核","已退回","待填报","已取消","待填报"];
  for(const [i,k] of [0,5,7,15,6,8,16].entries()){
   if(i===4)continue; // Created by the quarterly schedule below.
   const r=d.直投项目管理[k],n=d.notes[r.id],id="task-"+k;
   const raw=financial(k,"2026Q3"),values=intakeCore.parse("企业",{...raw,从业人数:raw.就业人数,本年累计纳税额:raw.缴纳税费});
   const t={id,target:r.id,kind:"企业",name:r.企业全称,manager:r.项目经理,period:"2026Q3",due:i===6?"2026-12-19":"2026-10-30",status:status[i],history:[{date:"2026-10-01",actor,label:"创建任务"}]};
   if(i<4){
    const reason="请补充主要客户回款说明。";
    Object.assign(t,{values,submitter:r.项目经理,files:[],submissions:[{actor:r.项目经理,date:"2026-10-12",values,files:[],approved:i<2,...(i===3?{reason,reviewer:actor,reviewDate:"2026-10-14"}:{})}]});
    if(i===3)t.reason=reason;
    if(i<2)n.财务情况[0].任务编号=t.id;
    t.history.push({date:"2026-10-12",actor:r.项目经理,label:"提交报送"});
   }
   if(i===0){
    const risk=n.重大风险事项[0];risk.任务编号=id;risk.状态="整改待复核";
    t.risk=risk.id;t.remedy={owner:manager(0),due:"2026-12-20",status:"待复核",events:[{date:"2026-11-28",actor:manager(0),reason:"已补交客户账龄明细，申请复核。"}]};
   }
   if(i!==2&&i!==4&&i!==6)t.history.push({date:"2026-10-14",actor,label:t.status});
   cfg.intake.push(t);
  }
  intakeCore.apply(d,{action:"cycleCreate",name:"在管企业经营数据采集",first:"2026Q3",last:"2027Q3",days:30,lead:7,repeat:7,targets:["P6","P0","P5"],owner:actor},user,"2026-10-01","demo-schedule");
  for(const t of cfg.intake.filter(x=>x.status==="已退回"||x.schedule)){
   intakeCore.apply(d,{action:"remind",id:t.id},user,"2026-11-27","reminder-"+t.id);
  }
  intakeCore.apply(d,{action:"cycleTick"},user,"2026-12-04","tick-q3");
  for(const r of [...d.自管基金.slice(1),...d.参股基金]){
   const n=d.notes[r.id];
   for(const period of ["2026Q2","2026Q3"]){
    const report=n.定期报告.find(x=>x.id===idFor(r,"报告",period));
    if(!report)continue;
    const id="filing-"+r.id+period,date=report.上传日期,entry=n.基金估值.find(x=>x.定期估值季度===period);
    const values=intakeCore.parse("子基金",entry);
    Object.assign(entry,values,{任务编号:id,填写人:r.基金经理,填写时间:date});
    report.任务编号=id;
    const t={id,target:r.id,period,manager:r.基金经理,submitter:r.基金经理,name:r.基金名称,kind:"子基金",status:"已完成",values,files:[],due:shift(end(period),25),history:[{label:"提交",actor:r.基金经理,date},{label:"审核入账",actor:"风控专员",date}]};
    const filing={actor:r.基金经理,date,values,approved:true,reviewer:"风控专员",reviewDate:date,files:[]};
    if(d.自管基金.includes(r)){
     const check=intakeCore.positionAudit(d,t,date);
     filing.positions=check.rows;
     filing.positionCheck={base:structuredClone(check.base),state:check.delta.state,reason:check.rows.length?"已与本季投资台账逐项复核。":"本季两家企业完成退出，季末无直投持仓。"};
     if(period==="2026Q3"){
      const flows=n.已投项目信息.map(x=>({date:"2026-09-10",type:x.项目状态.includes("退出")?"退出回款":"现金分红",project:x.关联档案,amount:String(x["累计已退出金额（万元）"]),ref:"DEMO-"+r.基金编号+"-"+x.关联档案}));
      filing.flows=intakeCore.projectFlows(d,t,flows,date);
     }
    }
    t.submissions=[filing];cfg.intake.push(t);
   }
  }
  if(mode!=="returns")cfg.policyClaims.push({id:"claim-review",fund:"自管基金0",project:"P15",region:"青岛",amount:240,status:"待审核",evidence:"模拟落地凭证 2026-12",author:manager(1),date:"2026-12-01"});
  for(const [j,r] of [d.自管基金[5],d.参股基金[0]].entries()){
   cfg.intake.push({id:"fund-task-"+j,kind:"子基金",name:r.基金名称,manager:r.基金经理,target:r.id,period:"2026Q4",due:"2027-01-20",history:[{actor,date:"2026-12-01",label:"创建任务"}],status:"待填报"});
  }
  for(const [i,type] of ["我的待办","我的待办","我的消息","我的知会"].entries()){
   const r=d.自管基金[i],entry=d.notes[r.id].重要事项决策[0];
   if(i<2)entry.状态="审批中";
   d.notes.daily.unshift({id:"daily-"+i,type,subject:r.基金名称,name:r.基金简称+" · "+entry.事项名称,person:r.基金经理,stage:entry.状态,date:"2026-12-03",module:"自管基金",group:"日常管理",sub:"重要事项决策",objectId:r.id,entryId:entry.id,submitted:{...entry}});
  }
 }

 function registers(d,fs){
  d.管理平台=["产业投资平台","科技创新平台","绿色发展平台"].map((管理平台名称,i)=>({id:"M"+i,管理平台名称,企业简称:管理平台名称.slice(0,4),注册日期:"2019-06-18",公司状态:"正常",统一社会信用代码:"DEMO-PLATFORM-"+i,法定代表人:manager(i),注册资本:60000+i*20000,登记状态:"在业",注册地址:address("烟台",i)}));
  d.管理人库=[...new Set(fs.map(f=>f.基金管理人))].map((管理人名称,i)=>({id:"mgr-"+i,管理人名称,是否内部机构:i?"否":"是",管理人登记情况:"已登记",管理人登记号:"DEMO-GP-"+i,填写时间:"2024-02-04",填写人:manager(i)}));
  d.印章管理=["投资业务合同专用章","财务专用章","公司公章"].map((印章名称,i)=>({id:"seal-"+i,印章名称,所属公司:"示例投资集团",印章类型:["合同章","财务章","公章"][i],印章用途:["签署投资协议","核对付款凭证","报送公函"][i],印章管理员:manager(i)}));
  for(const i of [7,13]){
   const r=d.直投项目管理[i],code="DEMO"+i,change=300000,held=700000;
   const price=round(d.notes[r.id].项目估值[0]["未退出部分公允价值（万元）"]*10000/held),value=round(price*held/1e8);
   const raw={企业名称:r.企业全称,股票名称:r.企业简称,股票代码:code,当前股价:price,上市日期:"2025-08-21",投资主体:r.出资主体,"出资成本（元）":r.初始投资金额*10000,出资时间:r.首次出资日期,上市方式:"首发上市",上市板块:"主板",解禁日期:"2026-08-21","总股本（股）":10833333,"我司对投资主体实缴占比（%）":20,持仓股数:held,我司持有上市公司市值:round(value*.2),"我司对上市公司股比（%）":1.29,管理平台:r.管理平台,企业运营地:r.运营主体所在地,数据维护人:r.项目经理,最后更新时间:"2026-09-30",对口部门:"投资管理部","出资金额（元）":r.初始投资金额*10000,"我司对投资主体持股占比（%）":20,归属于我司的成本:r.初始投资金额*2000,"股价（原币）":price,汇率:1,"持股比例（%）":6.46,数据说明:"模拟行情"};
   const proceeds=total(d.notes[r.id].项目回收款,"金额(万元)")*10000;
   const gain=round(price*held+proceeds-raw["出资成本（元）"]);
   d.股票列表.push({id:"stock-"+i,...raw,"分红收益（元/人民币）":0,"减持回收金额（亿元/人民币）":proceeds/1e8,"累计盈亏（亿元/人民币）":gain/1e8,"盈亏比例（%）":round(gain/raw["出资成本（元）"]*100)});
   d.股票变动.push({id:"change-"+i,...raw,基金名称:r.出资主体,直接持股主体:r.出资主体,发生日期:"2026-09-10",原币收支金额:r.初始投资金额*4600,"回收金额（元/人民币）":r.初始投资金额*4600,"变化前直接持股主体持有股数（股）":held+change,"变化前占比（%）":9.23,"直接持股主体股数变化量（股）":-change,"变化后直接持股主体持有股数（股）":held,"变化后占比（%）":6.46,截止日期:"2026-09-30",操作人:r.项目经理,操作日期:"2026-09-10",操作类型:"减持",交易方式:"协议转让",原币币种:"人民币"});
   for(const copy of [r,d.企业库[i],d.资源池[i]])Object.assign(copy,{股票代码:code,上市板块:raw.上市板块,上市进展:"已上市"});
  }
  d.业务流程配置管理=detailGroups.投资流程.map((name,i)=>({id:"flow-"+i,配置项名称:name,显示名称:name,配置项编码:"stage"+i,必填:"是",展示:"是",可编辑:"是",排序:i+1}));
  d.基础配置管理=["基金类型","基金状态","项目状态","投资类型"].map((name,i)=>({id:"config-"+i,配置项名称:name,配置项编码:["fundType","fundStage","projectStage","investmentType"][i],组件类型:"单选",值类型:"文本",数据源类型:"选项",数据源:options[name].join("、"),映射类型:"名称",展示:"是",可编辑:"是",状态:"启用"}));
  d.文件分类配置=d.文件分类配置.flatMap((x,i)=>["定期报告","会议纪要","协议文本"].map((分类名称,j)=>({id:"folder-"+i+j,分类名称,所属模块:x.分类名称,上级分类:x.分类名称})));
  for(const kind of ["自管基金","参股基金","直投项目"])for(const key of ["不开启流程时默认提交状态","开启审批流程","支持历史数据导入","投后自动定期推送","基金类型","投资流程环节","投资流程必要环节","投后管理功能","必要环节校验"])d.settings[kind+key]=key.includes("状态")?"草稿":key.includes("自动")?"否":"是";
  d.settings.customFields=["自管基金","参股基金","直投项目管理"].map((kind,i)=>{
   const key="cf_showcase_"+i;
   d[kind].forEach((r,j)=>r[key]=["东部片区","北部片区","中部片区"][j%3]);
   return {kind,key,label:"归属片区",type:"单选",choices:["东部片区","北部片区","中部片区"],active:true,required:false,updated:"2026-03-02",author:"演示用户"};
  });
  d.settings.approvalRoutes=["自管基金","参股基金","直投项目管理"].map((module,i)=>({id:"route-"+i,module,section:i===2?"项目立项":"基金立项",minimum:0,prior:[],documents:[],nodes:[{mode:"any",members:["风控专员"]},{mode:"all",members:["投资总监","财务负责人"]}],enabled:true,updated:"2026-10-08"}));
  d.settings.reportTemplates=Object.keys(ledgerLayout).map((report,i)=>({id:"tpl-"+i,name:report.replace("报表","摘要"),report,keys:ledgerColumns(ledgerSchema(report)).slice(0,8).map(c=>c.key)}));
 }
 function collectionExamples(d){
  // A separate exercise with incomplete submissions. Never change existing archives.
  const q="2026Q3";
  const tasks=d.settings.intake;
  const exercise=mode==="filing";
  const pending=exercise?[[d.自管基金[2],"已退回"],[d.自管基金[3],"待填报"]]:
   [[d.自管基金[2],"已退回"],[d.自管基金[5],"待填报"],[d.参股基金[0],"待审核"]];
  for(const [fund,stage] of pending){
   const n=d.notes[fund.id],entry=n.基金估值.find(x=>x.定期估值季度===q);
   n.基金估值=n.基金估值.filter(x=>x!==entry);
   n.定期报告=n.定期报告.filter(x=>x.任务编号!=="filing-"+fund.id+q);
   const task=tasks.find(x=>x.target===fund.id&&x.period===q);
   if(exercise&&stage==="待填报"){
    if(task)tasks.splice(tasks.indexOf(task),1);
    intakeCore.apply(d,{action:"create",period:q,due:"2026-10-25",targets:[fund.id]},{name:"运营管理部",role:"管理员"},"2026-10-01","filing-late");
   }else if(task){
    const reason="请在持仓说明中补充与上季核对的依据。",v=task.submissions.at(-1);
    task.status=stage;task.reason=reason;delete task.reviewer;
    v.approved=false;v.reason=reason;
    task.history.at(-1).label="退回 · "+reason;
    if(exercise){
     const reference=new Date().toLocaleDateString("sv-SE");
     intakeCore.apply(d,{action:"extendFiling",id:task.id,prior:task.due,due:shift(reference>"2026-10-25"?reference:"2026-10-25",7),reason:"补充上季持仓核对依据，约定一周内补交。"},
      {name:"运营管理部",role:"管理员"},reference,"filing-extra");
    }
   }else{
    const t={id:"sample-q3-"+fund.id,target:fund.id,kind:"子基金",name:fund.基金名称,manager:fund.基金经理,period:q,status:stage,due:"2026-10-25",history:[{actor:fund.基金经理,date:"2026-10-01",label:"创建任务"}]};
    if(stage==="待审核"){
     t.values=intakeCore.parse("子基金",entry);t.submitter=t.manager;
     t.submissions=[{actor:t.manager,date:"2026-10-22",values:t.values,files:[]}];
     t.history.push({actor:t.manager,date:"2026-10-22",label:"提交报送"});
    }
    tasks.push(t);
   }
  }
 }
 function indicatorSamples(d){
  // Values and definitions are fictional and only belong to newly created demos.
  for(const k of [0,5,6,7,12,15,16]){
   const target="P"+k,software=k===12,medical=k===15;
   const template=software?[["客户续费率","%","百分比","本季续约客户数占到期客户数"],["活跃客户","家","非负整数","季末有付费合同且当季有使用记录的企业"]]:
    medical?[["覆盖医院","家","非负整数","季末已签约且有订单的医院"],["试剂复购率","%","百分比","上季采购客户本季再次采购占比"]]:
    [["季度产能","万件","非负数","按现有生产线标准工时计算的当季可生产件数"],["产能利用率","%","百分比","本季度实际产量占季度产能的比例"]];
   const items=template.map(([name,unit,format,definition],i)=>({name,unit,format,definition,required:false}));
   const author={name:"运营管理部",role:"管理员",local:true};
   const configure=(base,start,when)=>intakeCore.apply(d,{action:"indicatorSave",target,start,items,base},author,when,"sample-schema-"+k+"-"+base);
   configure(0,"2024Q1","2024-01-02");
   if(k===0||software){
    items.push({name:software?"新增签约额":"在手订单",unit:"万元",format:"非负数",definition:software?"当季新增合同含税金额":"季末尚未履约的合同金额",required:false});
    configure(1,"2026Q1","2026-01-02");
   }
   for(const r of d.notes[target].财务情况.filter(r=>r.报表类型==="季度报表")){
    const period=r.年度+"Q"+("一二三四".indexOf(r.期间[0])+1);
    const s=intakeCore.schemaFor(d,target,period);
    if(!s)continue;
    const n=intakeCore.quarterNo(period)-2024*4;
    const values=software?[74+n*1.6,120+n*9,1350+n*87]:medical?[86+n*5,67+n*2]:[85+7*k+n*4,65+n*1.9+(n%3)*4,1300+n*74];
    r.经营指标=s.items.map((f,i)=>({...f,version:s.version,value:String(+values[i].toFixed(1))}));
   }
   for(const t of d.settings.intake.filter(t=>t.target===target&&t.status!=="已取消")){
    const s=intakeCore.schemaFor(d,target,t.period);
    if(!s)continue;
    t.indicators={version:s.version,start:s.start,items:structuredClone(s.items)};
    if(t.values){
     const row=d.notes[target].财务情况.find(x=>x.任务编号===t.id);
     const values=row?.经营指标||s.items.map((f,i)=>({...f,value:String(i?76:138)}));
     Object.assign(t.values,Object.fromEntries(values.map(x=>[x.key,x.value])));
     if(t.status==="已退回"){
      t.corrections=[{key:"说明",note:t.reason},{key:"kpi_0",note:"请按实际产生订单的医院去重统计。"}];
      t.submissions.at(-1).corrections=t.corrections;
     }
    }
   }
  }
 }
 function dealSamples(d){
  const cfg=d.settings,user={name:"演示用户",role:"管理员",local:true};
  cfg.projectTimeline={};
  for(const p of d.直投项目管理){
   const idx=projectStages.indexOf(p.项目状态);
   cfg.projectTimeline[p.id]=projectStages.slice(0,idx+1).map((stage,i)=>({
    stage,from:projectStages[i-1]||"",by:p.项目经理,date:idx<5?["2026-06-11","2026-07-15","2026-09-18","2026-10-27","2026-11-25"][i]:["2023-10-12","2024-01-18","2024-03-05","2024-04-16","2024-05-16",p.首次出资日期,"2026-06-23","2026-09-10"][i],reason:"演示档案 · 进入"+stage
   }))
  }
  cfg.projectTimeline.P2.push({stage:"项目立项",from:"项目尽调",date:"2026-10-08",by:"风控专员",reason:"客户集中度资料待补，退回立项"},{stage:"项目尽调",from:"项目立项",date:"2026-10-26",by:"投资总监",reason:"补齐合同清单，重新进入尽调"});
  const shared=d.直投项目管理.find(x=>x.id==="P0"),old=d.notes.P0.资金流水[0];
  const split=dealCore.candidates(d,shared,"2026-12-01");
  if(split.length===2&&split.reduce((a,r)=>a+Number(r.amount),0)===shared.累计出资金额)
   d.notes.P0.资金流水=split.map((r,i)=>({...old,id:i?old.id+"-co":old.id,"费用金额（万元）":r.amount,费用发生时间:r.date,备注:r.reference}));
  const r=d.直投项目管理.find(x=>x.id==="P5"),n=d.notes.P5;
  const receipts=dealCore.candidates(d,r,"2026-12-01");
  if(receipts.length===2){
   n.资金流水=[];r.累计出资金额=0;
   const contract=n.协议签订[0].id;
   receipts.forEach((x,i)=>dealCore.apply(d,{project:r.id,action:"dealAttach",contract,receipt:x.id,reason:"按基金回单登记第 "+(i+1)+" 笔交割",owner:user.name,due:i?"2026-12-17":"2024-07-20"},user,x.date,"batch-"+i));
   const proof={id:"demo-doc-P5-title",类别:"协议文本",文件名称:"沐山光电-第一笔出资证明（演示）.txt",附件类型:"TXT",上传人:user.name,上传时间:"2024-07-10",original:source+"\n沐山光电有限公司　出资证明书（演示）\n编号 MS-2024-001\n首笔出资 3,360 万元已于 2024 年 6 月 18 日到账，股东名册已于 2024 年 7 月 10 日完成变更登记。\n本示例仅供流程演示。"};
   n.文档资料.push(proof);
   dealCore.apply(d,{project:r.id,action:"dealProof",id:"batch-0",date:"2024-07-10",file:proof.id,reason:"首笔出资已取得股东名册及出资证明"},user,"2024-07-10","proof-0");
   dealCore.apply(d,{project:r.id,action:"dealApprove",id:"batch-0",reason:"核对首笔回单与出资证明一致"},user,"2024-07-11","confirm-0")
  }
  const base={enabled:true,module:"直投项目管理",section:"项目决策",minimum:0,prior:["项目尽调"],documents:[],updated:"2026-09-01"};
  const normal={...base,id:"demo-decision-direct",nodes:[{mode:"any",members:["投资总监"]}]};
  const escalated={...base,id:"demo-decision-group",branch:{priority:10,mode:"all",terms:[{key:"拟投资金额",label:"拟投资金额",value:"3000",numeric:true,op:"gte"}]},nodes:[{mode:"all",members:["投资总监","风控专员"]},{mode:"any",members:["集团分管领导"]}]};
  cfg.approvalRoutes.push(normal,escalated);
  const p=d.直投项目管理.find(x=>x.id==="P3"),decision=d.notes.P3.项目决策[0];
  const previous={module:"直投项目管理",objectId:p.id,entryId:decision.id,group:"投资流程",sub:"项目决策",person:p.项目经理,subject:p.项目名称,type:"我的已办"};
  for(const [i,path] of [normal,escalated].entries()){
   const amount=i?3200:2600,date=i?"2026-10-27":"2026-10-12",name=p.企业简称+"投资方案 · 第 "+(i+1)+" 稿";
   d.notes.daily.unshift({...previous,id:"demo-proposal-"+i,stage:i?"审批通过":"已退回",name,date,reviewedAt:date,node:i,submitted:{事项名称:name,拟投资金额:amount,备注:i?"补充设备采购预算与订单核验结果":"初次申报"},route:{...path,observed:{拟投资金额:{label:"拟投资金额",value:String(amount)}}},votes:path.nodes.flatMap((node,k)=>node.members.map(actor=>({node:k,actor,date,action:i?"approve":"reject",comment:i?"同意修订方案":"请补充设备采购预算"})))})
  }
  if(mode==="deals"){
   const retired=d.直投项目管理.find(x=>x.id==="P19");
   Object.assign(retired,{终止前状态:retired.项目状态,项目状态:"已终止",终止原因:"核心客户未续签，暂停本轮投资"});
   cfg.projectTimeline.P19.push({stage:"已终止",from:retired.终止前状态,date:"2026-11-09",by:retired.项目经理,reason:retired.终止原因});
   const mid="demo-meeting-revote";
   committee.apply(d,{action:"convene",project:p.id,subject:"追加投资方案复议",memo:"核实新增设备的锁价期限及产能消化计划。",place:"第一会议室",date:"2026-12-06",members:committee.simulation.slice(),rule:"三分之二",quorum:3,values:[84,90,82,86,80],disposition:"出资前完成补充核查",conditions:[{kind:"出资前提",title:"核实采购合同锁价条款并取得签章版",owner:user.name,due:"2027-01-15"}]},user,"2026-12-05",mid);
   for(const [i,choice] of ["回避","同意"].entries())committee.apply(d,{action:"vote",id:mid,as:committee.simulation[i],choice,comment:i?"同意附条件执行":"与供应商存在关联关系"},user,"2026-12-06","demo-ballot-"+i)
  }
 }
 function capitalExamples(d){
  const user={name:"演示用户",role:"管理员",local:true},f=d.自管基金[1],n=d.notes[f.id],lp=n["认缴/实缴信息"][1];
  const approved=(owner,sub,row)=>{
   (d.notes[owner][sub]??=[]).unshift(row);
   d.notes.daily.unshift({id:"task-"+row.id,objectId:owner,entryId:row.id,module:sub==="退出决策"?"直投项目管理":"自管基金",group:sub==="退出决策"?"投资退出":"投资人管理",sub,stage:"审批通过",date:row.填写时间,person:"林知远",reviewer:"周予安",name:row.事项名称||row.投资人名称+" · "+sub,subject:sub==="退出决策"?d.直投项目管理.find(x=>x.id===owner).项目名称:f.基金名称,type:"我的已办",reviewedAt:row.填写时间,submitted:{...row}});
  };
  approved(f.id,"缴款通知",{id:"cap-call",投资人编号:lp.id,投资人名称:lp.投资人名称,期数:2,缴款截止日期:"2026-12-05",状态:"审批通过",填写时间:"2026-11-10","本期应缴金额（万元）":1000});
  capitalBook.confirm(d,{owner:f.id,section:"缴款通知",entry:"cap-call",date:"2026-11-25",amount:"400",reference:"DEMO-2026-LP-201"},user,"2026-11-25","cap-call-leg1");
  const edge=n.已投项目信息.find(x=>x.关联档案==="P5");
  approved("P6","退出决策",{id:"cap-ready",事项名称:"辰屿微电协议回购方案","退出金额（万元）":860,"持股比例（%）":9.23,事项结果:"通过",状态:"审批通过",填写时间:"2026-10-11",填写人:"林知远"});
  approved("P5","退出决策",{id:"cap-sale",事项名称:"沐山光电部分股权协议转让","退出金额（万元）":1200,"持股比例（%）":9.23,事项结果:"通过",状态:"审批通过",填写时间:"2026-10-08",填写人:"林知远"});
  capitalBook.apply(d,{action:"capExit",project:"P5",fund:f.id,edge:edge.id,decision:"cap-sale",date:"2026-10-15",due:"2026-12-04",party:"科创产业投资有限公司",method:"股权转让",basis:"股权转让协议 2026-10 第 07 号",prior:"9.23",after:"7.384"},user,"2026-10-15","cap-exit");
  capitalBook.confirm(d,{owner:f.id,section:"退出应收",entry:"cap-exit",date:"2026-10-31",amount:"450",reference:"DEMO-2026-EXIT-01"},user,"2026-10-31","cap-exit-leg1");
  const future={id:"fund-pre",基金名称:"启明先进制造二期投资合伙企业（有限合伙）",基金简称:"启明先进制造二期",基金状态:"募集期",基金认缴规模:20000,基金实缴规模:0,基金经理:"林知远",基金编号:"YD-S07",基金类型:"子基金",已投资金额:0};
  d.自管基金.push(future);d.notes[future.id]={已投项目信息:[],已投子基金信息:[],现金流:[]};
  const m=d.notes.P3.项目决策[0];
  d.直投项目管理.find(p=>p.id==="P3").出资主体=future.基金简称;
  capitalBook.apply(d,{action:"capPlan",project:"P3",fund:future.id,amount:1800,basis:"投委会会议纪要 2026-10 第 12 号",decision:m.id},user,"2026-10-28","cap-allocation");
 }
 function returnExamples(d){
  const writer={name:"陈思齐",role:"经办人"},reviewer={name:"周予安",role:"审批人"};
  const fund=d.自管基金[0].id;
  const rule=(v,date,rate,cap)=>{
   const id="rule-"+v;
   intakeCore.apply(d,{action:"ruleFile",fund,scope:"YT-01",ref:"DEMO-FT-"+v,regions:"烟台",start:date,rate,cap,basis:"演示协议第 "+(v+3)+" 条，按经核定的区内到资折算。"},writer,date,id);
   intakeCore.apply(d,{action:"ruleApprove",id,reason:"核准协议版本及适用地区"},reviewer,date,"verify-"+id);
  };
  rule(1,"2025-01-01",50,1000);
  intakeCore.apply(d,{action:"claim",fund,source:"actual2025"+fund+"P0",amount:675,evidence:"FT-2025-001",basis:"已核准到资及银行证明"},writer,"2025-10-22","ft-1");
  intakeCore.apply(d,{action:"recognize",id:"ft-1",reason:"已核对落地时间和到资证明"},reviewer,"2025-10-23","review-ft-1");
  rule(2,"2026-01-01",75,1200);
  intakeCore.apply(d,{action:"claim",fund,source:"actual2026"+fund+"P7",amount:1200,evidence:"FT-2026-002",basis:"落地回执及到资报告，按单项上限申报。"},writer,"2026-10-28","ft-2");
 }
 function create(){
  const d=seed(),fs=[...d.自管基金,...d.参股基金];
  d.notes={daily:[]};d.settings={receipts:[],collaboration:[],policyClaims:[],policyResults:[],intake:[],industryMonitor:{code:"C34",name:"通用设备制造业",keywords:"装备,制造,精密",limit:10}};
  fs.forEach((r,i)=>{
   const [name,size,paid,status]=funds[i];
   Object.assign(r,{基金简称:i===8?"新源成长基金（联合）":name,基金名称:name+"投资合伙企业（有限合伙）",基金类型:[0,1,2,3,8].includes(i)?"母基金":"子基金",基金状态:status,基金编号:"YD-"+(i<6?"S":"P")+"0"+(i+1),基金级别:i===0?"一级":i<4?"二级":i===6?"四级":"三级",基金经理:manager(i),基金管理人:i<6?"启明股权投资管理有限公司":name.slice(0,2)+"基金管理有限公司",统一社会信用代码:"DEMO-FUND-"+(i+1),出资主体:"示例投资集团",基金注册地址:address("烟台",i),成立时间:"2024-03-18",工商登记时间:"2024-03-18",工商到期日期:"2034-03-17",组织机构代码:"DEMO-F"+i,法定代表人或执行事务合伙人:manager(i+1),是否简易管理:"否",基金认缴规模:size,基金实缴规模:paid,已投资金额:0,已投项目数:0,"返投目标金额（万元）":Math.round(size*.24),录入时间:"2026-10-15"});
   d.notes[r.id]={已投子基金信息:[],已投项目信息:[],项目持仓估值:[],现金流:[]};
  });
  if(mode==="relations"){
   Object.assign(fs[6],{出资主体:"临湾发展控股",基金级别:"一级"});
   d.notes[fs[6].id].受托管理=[{id:"mandate-6",委托方:"临湾发展控股",受托主体:"示例投资集团",受托范围:"投后管理、季度报告与退出跟踪",协议编号:"DEMO-WT-2025-06",生效日期:"2025-06-01",失效日期:"2028-06-01"}];
   d.notes[fs[8].id].受托管理=[{id:"mandate-8",委托方:"滨海产业引导基金",受托主体:"示例投资集团",受托范围:"经营数据收集与风险跟踪",协议编号:"DEMO-WT-2026-01",生效日期:"2026-01-01",失效日期:""}];
  }
  projects(d,fs);holdings(d,fs);
  fs.forEach((r,i)=>fundBooks(d,fs,r,i));
  registers(d,fs);workflows(d);indicatorSamples(d);
  if(mode==="returns")returnExamples(d);
  if(typeof dealCore!=="undefined")dealSamples(d);
  if(["indicators","screening","deals","governance","capital","allocation","liquidation","relations","filing"].includes(mode))collectionExamples(d);
  d.notes.P6.委派人员[0].委派结束时间="2026-12-28";
  d.notes.P6.公司三会.unshift({id:"P6-shareholders",事项标题:"审议经营范围变更及设备预算限额",事项日期:"2026-12-07",事项类型:"股东会",填写人:"演示用户",填写时间:"2026-12-07",状态:"审批通过"});
  if(mode==="governance"){
   const u={name:"演示用户",role:"管理员",local:true};
   clauseBook.apply(d,{action:"clCreate",project:"P6",kind:"信息披露",contract:d.notes.P6.协议签订[0].id,title:"提交经营范围变更备案回执",lead:10,owner:u.name,supervisor:"模拟督办员",due:"2026-12-10"},u,"2026-11-28","gov-filing");
   governanceCore.apply(d,{action:"govTask",target:"P6",meeting:d.notes.P6.公司三会[1].id,basis:"董事会决议 2026 年第 8 号",resolution:"控制年度设备支出，按月复核执行进度。",text:"提交四季度预算执行情况及差异说明",owner:u.name,due:"2026-12-25"},u,"2026-11-30","gov-budget");
  }
  d.settings.watchFeed=[{id:"demo-source-01",project:"P6",fetchedAt:"2026-12-04T08:00:00.000Z",date:"2026-12-04",source:"演示风险库",type:"工商变更",title:"经营范围新增半导体设备制造，待核实对原投资计划的影响。"}];
  if(mode==="feeds")externalDesk.seed(d);
  if(mode==="forms"){
   const kind="自管基金",stage="合规复核",a="股权投资部",b="产业投资部",s=d.settings;
   const order=[...detailGroups.投资流程];order.splice(order.indexOf("尽职调查")+1,0,stage);
   s.stageOrders={[kind]:order};s.customStages={[kind]:[{name:stage,phase:"基金"}]};
   const config={updated:"2026-10-10",author:"演示用户",kind,active:true,required:true,type:"文本",choices:[]};
   s.stageForms=[{...config,stage,key:"sf_basis",label:"复核依据",wide:true},{...config,stage,key:"sf_law",label:"法律意见编号",department:a},{...config,stage,key:"sf_plan",label:"产业目录编号",department:b}];
   s.customFields.push({...config,key:"cf_code",label:"协议索引",department:a,required:false});
   for(const [i,f] of d.自管基金.entries()){
    f.所属部门=i%2?b:a;
    if(i%2===0)f.cf_code="协议档案 "+f.基金编号;
    const code=i%2?{sf_plan:"产业目录-2026-"+(i+1)}:{sf_law:"法审-2026-"+(i+1)};
    d.notes[f.id][stage]=[{id:"compliance-"+i,事项名称:f.基金简称+"合规复核",状态:"草稿",填写人:"演示用户",填写时间:"2026-11-25",备注:"审阅投资限制与项目准入条件",sf_basis:"合伙协议第六条及尽职调查底稿",...code}];
   }
   s.approvalRoutes.unshift({module:kind,section:stage,id:"compliance-flow",version:1,enabled:true,minimum:0,prior:[],documents:[],nodes:[{mode:"any",members:["风控专员"]}],updated:"2026-11-20"});
  }
  if(mode==="weekly"){
   const closed=d.notes.P5.重大风险事项[0].remedy;
   closed.events.push({date:"2026-12-02",action:"riskSubmit",actor:closed.owner,reason:"已补齐客户验收单和分期回款证明。"},
    {date:"2026-12-04",action:"riskApprove",actor:"风控专员",reason:"验收凭证及首笔回款已核实。"});
   closed.status="已销号";
   const x={id:"weekly-risk-6",发生日期:"2026-12-02",创建日期:"2026-12-02",创建人:manager(6),风险内容:"设备供应商调整交期，需核实新产线验收进度。",风险类型:"经营风险",风险级别:"中",状态:"审批通过"};
   d.notes.P6.重大风险事项.unshift(x);
   d.notes.daily.push({id:"weekly-approval-6",objectId:"P6",entryId:x.id,module:"直投项目管理",group:"投后管理",sub:"重大风险事项",person:x.创建人,name:"辰屿微电交期核查",type:"我的已办",stage:"审批通过",date:x.发生日期,reviewedAt:"2026-12-03",submitted:{风险内容:x.风险内容,风险级别:x.风险级别}});
   for(const [i,title,next] of [[5,"核对客户验收及银行回款","按月核对剩余分期款"],[6,"访谈设备采购负责人","复核设备到货排期"],[7,"跟踪动力系统试验延期","取得更新后的交付计划"]]){
    const rows=d.notes["P"+i].项目跟进;
    rows.unshift({...rows[0],id:"weekly-follow-"+i,跟进日期:"2026-12-0"+(i-3),事项名称:title,下步计划:next});
   }
  }
  return d;
 }
 // Freeze supplementary fields at the reporting cut, using the same source sheets
 // as manual ledger entries. Live values from the business records take priority.
 function ledgerNotes(d){
  const funds=[...d.自管基金,...d.参股基金];
  const parent=f=>funds.find(x=>d.notes[x.id].已投子基金信息.some(y=>y.关联档案===f.id));
  const isPublic=p=>p.是否上市==="是",inProvince=p=>["苏州","无锡"].includes(p.运营主体所在地);
  const sector=p=>p.清科行业==="人工智能"?"信息技术服务业":"制造业";
  const honors=p=>p.企业简称+" · "+(isPublic(p)?"产业创新示范企业":"市级研发中心");
  const exit=p=>p.项目状态==="全部退出"||p.项目状态==="部分退出";
  const remaining=p=>p.项目状态==="全部退出"?0:p.项目状态==="部分退出"?.7:1;
  const exitMethod=p=>exit(p)?isPublic(p)?"上市减持":"股权转让":"尚未退出";
  const amount="累计已投金额（万元）",received="累计已退出金额（万元）",fair="最新估值（万元）";
  const byId=id=>d.直投项目管理.find(p=>p.id===id);
  function managed(f,n){
   const invested=n.已投项目信息,partners=n["认缴/实缴信息"],marks=n.基金业绩[0],ipo=invested.filter(x=>isPublic(byId(x.关联档案)));
   const bank=d.管理人库.find(x=>x.管理人名称===f.基金管理人);
   const goal=f["返投目标金额（万元）"],claims=d.settings.policyClaims.filter(x=>x.fund===f.id&&x.status==="已认定");
   const perf=fundReturns.analyze(d,f,quarterly.index("2026Q3"),quarterly.index);
   const fees=total(n.基金管理费,"实付管理费（万元）");
   const gross=fundReturns.xirr([...perf.flows.map(x=>[x.date,x.value]),[comparisonDate,perf.close+fees]]);
   const listed=total(ipo,fair),cash=total(invested,received);
   return {上级基金:parent(f)?.基金名称||"集团直接出资",基金管理人登记编号:bank.管理人登记号,基金托管人:"滨海商业银行托管部",
    普通合伙人:f.基金管理人,有限合伙人:partners.filter(x=>x.投资角色==="有限合伙人").map(x=>x.投资人名称).join("、"),
    备案时间:"2024-04-18",投资领域:[...new Set(invested.map(x=>byId(x.关联档案).清科行业))].join("、"),是否修订协议:"否",
    存续期:"10 年","存续期 / 投资期":"5 年","存续期 / 退出期":"3 年",延长期:"2 年",投资期到期日:"2029-03-17",退出期到期日:"2032-03-17",延长期到期日:f.工商到期日期,运行期间:f.基金状态,
    "管理费 / 投资期":"1.2% / 年","管理费 / 退出期":"1.2% / 年",投资期基准:"实缴规模",退出期基准:"实缴规模",计提期间:"按季度",托管费:"0.03% / 年",执行事务服务费:"已含管理费",
    门槛收益率:"6%",超额收益分配比率:"20%",返投要求:goal+" 万元",达成情况:round(100*total(claims,"amount")/goal)+"%",完全退出子基金金额:0,部分退出子基金金额:0,
    IPO项目数:ipo.length,"IPO项目持有股份权益市值（万元）":listed,IPO项目持有股份权益市值计算日期:ipo.length?comparisonDate:"无上市持仓",
    "项目分红（万元）":total(invested.filter(x=>!exit(byId(x.关联档案))),received),"未兑现公允价值（万元）":n.基金估值[0]["在投估值（万元）"],
    项目现金回报倍数:round(cash/total(invested,amount)),"基金已分配收益（万元）":perf.paid,"基金已投项目估值（万元）":total(invested,fair),
    "基金投资收益倍数（Gross MOIC）":marks.MOIC,"基金总内部收益率（Gross IRR）":round(gross),
    清算时间:"存续中","基金总体退出金额（万）":total(invested.filter(x=>exit(byId(x.关联档案))),received),收回本金时间:"本金回收中",备注:"模拟台账 · "+comparisonDate};
  }
  function participant(f,n,row){
   const item=[...n.已投子基金信息,...n.已投项目信息].find(x=>x.id===row.id);
   const p=byId(item.关联档案),sub=p?null:funds.find(x=>x.id===item.关联档案);
   const notes=d.notes[item.关联档案],fin=notes.财务情况?.[0];
   const ratio=item["权益比例（%）"],cost=p?item[amount]:item["我方实缴规模（万元）"];
   const back=p?item[received]:round(total(notes.基金分配,"本期分配总金额（万元）")*ratio/100);
   const mark=p?item[fair]:round(notes.基金估值[0]["期末净资产（万元）"]*ratio/100);
   const sale=p&&exit(p)?back:0,multiple=round((mark+back)/cost);
   const group=total(n.基金分配.filter(x=>x.是否内部投资人==="是"),"本期分配总金额（万元）"),nav=n.基金估值[0]["期末净资产（万元）"];
   return {上一级基金名称:parent(f)?.基金名称||'无上级基金',"市场化基金/常州国资基金":"市场化基金","其中：向金控集团分配金额（含清算回款）":group,
    "基金估值（等于：所投项目估值之和+账上货币资金、金融资产+分配金额）":round(nav+row.累计向出资人分配金额),对应钟金控权益估值和回款:round(nav*total(n.集团出资权益,"基金权益比例（%）")/100+group),
    "收益情况 / MOIC":n.基金业绩[0].MOIC,被投资企业性质:p?p.企业类型:"有限合伙企业",项目来源:p?p.项目来源:"管理人推荐",被投资企业注册地:p?p.运营主体所在地:"烟台",
    详细地址:p?p.注册地址:sub.基金注册地址,"在江苏省内是否有实际经营业务的分/子公司":p&&inProvince(p)?"是":"否",门类:p?sector(p):"金融业",大类:p?p.清科行业:"股权投资基金",
    首次投资时间:item.生效日期,投资次数:1,本基金累计投资金额:cost,"本基金累计投资金额所占股权比例（%）":p?round(notes.项目估值.at(-1)["最新持股比例（%）"]*cost/p.初始投资金额):ratio,
    "退出状态（未退出/部分退出/全部退出）":p&&exit(p)?p.项目状态:"未退出","退出方式（上市减持、回购、股权转让、清算等）":p?exitMethod(p):"尚未退出",退出金额:sale,
    剩余在投成本:p?round(cost*remaining(p)):cost,"剩余持股比例/稀释后持股比例（%）":ratio,[fair]:mark,在投成本对应估值:mark,
    "分红、补偿等其他回收金额":round(back-sale),回收总金额:back,"项目盈亏情况（万元）":round(mark+back-cost),"项目收益倍数F=（C+E）/A":multiple,
    "收益情况#2 / MOIC":multiple,"收益情况#2 / DPI":round(back/cost),荣誉奖项:p?honors(p):"基金不参评",
    "项目阶段（种子/成长/成熟)":p?isPublic(p)?"成熟":"成长":sub.基金状态,是否IPO:p?p.是否上市:"不适用",上市板块:p?.上市板块||"不适用",上市进展:p?p.上市进展:"不适用",
    "企业目前经营状态（正常/停业/破产）":"正常","当年营业收入（万元）":p?fin.本年累计营业收入:"按基金净值核算","当年净利润（万元）":p?fin.本年累计净利润:"按基金净值核算","数据类型（毛估/财报/审定）":p?fin.报表期间+"财报":"基金季报"};
  }
  function project(p,n){
   const local=p.运营主体所在地==="烟台",cost=p.初始投资金额,v=n.项目估值?.[0],left=round(cost*remaining(p)),paid=cost>0;
   const clause="连续两期未完成经营目标时启动协商回购程序";
   const terms=projectStages.indexOf(p.项目状态)<4?"拟议条款":"按协议执行";
   const other=p.拟投资金额;
   return {被投资企业性质:p.企业类型,企业目前经营状态:"正常",被投资企业注册地:p.运营主体所在地,"在江苏省内是否有实际经营业务的分/子公司":inProvince(p)?"是":"否",
    项目所属行业门类:sector(p),项目所属行业大类:p.清科行业,投资时间:"待出资",是否有董事会席位:paid?"是":"拟委派",投资角色:paid?"联合投资":"拟联合投资",
    该轮共同投资者:p.id==="P0"?"新源成长基金（联合）":"滨海产业资本",其他投资者投资金额:p.id==="P0"?cost*.25:other,
    是否有回购条款:"是",初始回购条款内容:clause,条款变更类型:"未变更",最新回购条款内容:clause,条款触发预警:terms,
    退出状态:paid?exit(p)?p.项目状态:"未退出":"尚未出资",退出方式:paid?exitMethod(p):"不适用","项目最新估值(万元)":"投前测算 "+p.投前估值,
    "估值增值%":paid?round((v["最新整体估值（万元）"]/p.投后估值-1)*100)+"%":"待出资","剩余/稀释后持股比例":"未持股",剩余在投成本:left,
    "在投成本对应估值(C)":0,"在投部分增值(万元)":paid?round(v["未退出部分公允价值（万元）"]-left):0,"项目盈亏情况C+E-A":"待出资","MOIC[F=(C+E)/A]":"待出资","DPI[E/A]":"待出资",
    上市板块:"未上市",股票代码:"未上市",荣誉奖项:honors(p),招商项目:local?"是":"否",落地形态:local?"本地产业园生产基地":"异地研发及生产基地",区内项目:local?"是":"否",财务投资项目:local?"否":"是",
    与我方同轮次的其他方投资额合计:p.id==="P0"?cost*.25:other,"后续融资多少(我方投资之后其他方投资额合计)":paid?total(n.后续融资情况,"本轮融资总金额（万元）"):0};
  }
  for(const report of Object.keys(ledgerLayout)){
   const cols=ledgerColumns(ledgerSchema(report));
   for(const row of ledgerRows(report)){
    const r=d[reportSource[report]].find(item=>item.id===row.sourceId),n=d.notes[r.id];
    const extra=report==="项目台账报表"?project(r,n):report==="参股基金台账报表"?participant(r,n,row):managed(r,n);
    const values={};
    for(const col of cols){
     const v=rawLedgerValue(row,col),supplement=rawLedgerValue(extra,col);
     if((v==null||v==="")&&supplement!=null)values[col.key]=String(supplement);
    }
    (n.台账补录??=[]).push({id:"supp-"+row.id,report,row:row.id,values,basis:"模拟数据 · 2026 年三季度合伙协议、估值表及经营底稿",author:r.基金经理||r.项目经理,date:"2026-10-26"});
   }
  }
 }
 // Render documents and ledger snapshots after the workspace binds db.
 function documents(d){
  ledgerNotes(d);
  if(["capital","allocation","liquidation"].includes(mode))capitalExamples(d);
  if(mode==="allocation"){
   const fund=d.自管基金[1].id,w=(action,body,date,id)=>waterfall.apply(d,{action,fund,...body},{role:"管理员",name:action==="lpReview"?"陆宁":"沈清和"},date,id);
   const decline=d.notes[fund].基金估值.find(x=>x.定期估值季度==="2025Q3");
   decline["汇兑损益（万元）"]=-12.5;
   decline["估值损益（万元）"]=round(decline["估值损益（万元）"]+9.5);
   const income=(cut,reference)=>w("distribution",{cut,reference,mode:"income",proceeds:"240"},cut,reference);
   income("2026-10-10","SY-2026-10");
   w("lpTransfer",{date:"2026-11-01",from:"lp-1-1",to:"lp-1-2",amount:1200,reference:"ZR-2026-01",basis:"合伙人会议第六号决议 · 补充协议第三条"},"2026-11-01","move-1");
   w("lpReview",{id:"move-1",opinion:"已核对双方签章、名册和生效条款"},"2026-11-02","audit-1");
   income("2026-11-15","SY-2026-11");
  }
  // Each archive folder has a downloadable source document backed by its own record.
  for(const r of [...d.自管基金,...d.参股基金,...d.直投项目管理]){
   const n=d.notes[r.id],fund=!!r.基金名称;
   if(r.id==="fund-pre"){n.文档资料=[{id:"demo-doc-fund-pre",文件名称:"二期基金拟投计划.txt",类别:"投资流程",附件类型:"TXT",上传人:r.基金经理,上传时间:"2026-10-28",original:"模拟数据 · 启明先进制造二期尚处募集阶段。远浦装备拟投资 1,800 万元，依据投委会会议纪要 2026-10 第 12 号。基金成立、投资付款及确权前不计入持仓。"}];continue}
   const folders=fund?{基本信息:"基金登记",投资流程:"基金立项",日常管理:"重要事项决策",运营管理:"基金业绩",投资人管理:"认缴/实缴信息",基金投资情况:"已投项目信息",退出管理:"退出计划"}:
    {项目概况:"企业登记",投资流程:"项目立项",投后管理:"项目跟进"};
   Object.assign(folders,{会议纪要:fund?"基金会议":"投后会议",协议文本:"协议签订"});
   for(const [category,key] of Object.entries(folders)){
    const label=r.基金简称||r.企业简称;
    n.文档资料.push({id:"demo-doc-"+r.id+"-"+category,文件名称:label+"-"+category+"-摘录.txt",类别:category,附件类型:"TXT",上传人:r.基金经理||r.项目经理,上传时间:"2026-11-26",section:key});
   }
  }
  if(mode==="1"&&typeof projectArchive!=="undefined")for(const p of d.直投项目管理){
   const n=d.notes[p.id],doc=n.文档资料?.find(f=>f.类别==="会议纪要");
   if(!doc||!n.投后会议?.[0]?.id)continue;
   const refs=n.投后会议.filter(x=>x.id).map(x=>({section:"投后会议",entry:x.id,file:doc.id}));
   projectArchive.apply(d,{action:"archiveLink",project:p.id,refs},{role:"经办人",name:p.项目经理},doc.上传时间,"example-minutes-"+p.id);
  }
  if(mode==="archives"){
   const p="P7",n=d.notes[p],file="demo-doc-P7-会议纪要",owner=n.投后会议[0].填写人||"沈清和";
   Object.assign(n.投后会议[0],{会议名称:"蓝湾海工动力系统交付复盘会",会议结果:"由沈清和核实试验新排期及延期责任，每周跟进客户验收节点。"});
   Object.assign(n.项目跟进[0],{事项名称:"核对试验排期与客户交付计划",下步计划:"补齐客户书面确认及延期责任说明"});
   const doc=n.文档资料.find(x=>x.id===file);
   Object.assign(doc,{文件名称:"蓝湾海工-交付复盘会议纪要.txt",original:[source,"蓝湾海工动力系统交付复盘会",n.投后会议[0].会议时间,"议题　动力系统试验排期变更","情况　"+n.重大风险事项[0].风险内容,"决议　"+n.投后会议[0].会议结果].join("\n")});
   const refs=["投后会议","项目跟进","重大风险事项"].map(section=>({section,file,entry:n[section][0].id}));
   projectArchive.apply(d,{action:"archiveLink",project:p,refs},{role:"经办人",name:owner},"2026-11-26","blue-minutes");
  }
  if(mode==="liquidation"){
   const f=d.自管基金[1],n=d.notes[f.id],now="2026-12-02";
   const doc=(notes,id,title,body)=>notes.文档资料.unshift({id,文件名称:title+".txt",类别:"退出管理",上传人:"沈清和",附件类型:"TXT",上传时间:now,original:source+" · 模拟演示材料\n"+title+"\n"+body});
   doc(n,"demo-doc-liq-1","合同争议受理记录","模拟案号 YS-2026-12，合同履行争议，涉及 120 万元。等待调解，尚未支付。");
   doc(n,"demo-doc-liq-2","模拟调解结案材料","模拟案号 YS-2026-12，双方已和解，互不承担付款义务。供办结演示使用。");
   liquidation.apply(d,{fund:f.id,action:"liqOpen",kind:"诉讼",ref:"YS-2026-12",title:"服务合同履行争议",amount:"120",party:"远诚咨询",due:"2026-12-10",owner:"沈清和",basis:"受理记录第 2 页",file:"demo-doc-liq-1"},{role:"经办人",name:"沈清和"},now,"liq-case-demo");
   const closed={id:"fund-runoff",基金名称:"青禾成长一期投资合伙企业（有限合伙）",基金简称:"青禾成长一期",基金编号:"YD-QH01",基金类型:"直投基金",基金状态:"清算期",成立时间:"2021-03-19",基金经理:"周予安",基金管理人:"启明股权投资管理有限公司",基金认缴规模:1000,基金实缴规模:1000,已投资金额:800};
   d.自管基金.push(closed);
   const h=d.notes[closed.id]={现金流:[],文档资料:[],已投子基金信息:[],已投项目信息:[{id:"qh-p",项目名称:"青禾装备",生效日期:"2021-09-28",失效日期:"2026-08-06",项目状态:"全部退出","累计已投金额（万元）":800,"累计已退出金额（万元）":1000}]};
   const lp={投资人名称:"产业发展中心",投资人编号:"qh-lp"};
   h["认缴/实缴信息"]=[{id:"qh-lp",投资人名称:lp.投资人名称,"认缴金额（万元）":1000,"实缴金额（万元）":1000}];
   settle(d,closed,"缴款通知",{...lp,缴款截止日期:"2021-05-15","本期应缴金额（万元）":1000},"2021-05-10",lp.投资人名称,"周予安");
   settle(d,closed,"注资缴款",{出资主体:"青禾装备","付款金额（万元）":800},"2021-09-28","青禾装备","周予安");
   h.现金流.push({id:"qh-recovery",发生时间:"2026-08-06",业务类型:"项目回款",往来单位:"青禾装备",类型:"收款","发生金额（万元）":1000,备注:"退出协议及银行流水 QH-0806"});
   settle(d,closed,"基金管理费",{投资人:closed.基金管理人,单号:"QH-GL",缴付期间:"2026Q3","本期应付管理费（万元）":20},"2026-09-20",closed.基金管理人,"周予安");
   settle(d,closed,"基金分配",{...lp,基金分配日期:"2026-11-10","本期分配总金额（万元）":1180},"2026-11-10",lp.投资人名称,"周予安");
   doc(h,"demo-doc-liq-3","青禾清算决议及银行对账表","累计实缴 1,000 万元，项目出资 800 万元，退出收回 1,000 万元。管理费 20 万元，已分配 1,180 万元，余额 0 万元。无未决争议。");
  }
  d.投资建议书=d.直投项目管理.slice(1,5).map((r,i)=>({id:"memo-"+i,project:r.id,name:r.项目名称+"投资建议书",author:r.项目经理,date:day(),version:1,text:source+"\n"+proposalText(r)}));
  d.行业报告=["2026-11-30","2026-09-30","2026-06-30"].map((date,i)=>{
   const report=buildIndustryReport(date);return {...report,id:"industry-"+i,text:source+"\n"+report.text};
  });
 }
 function file(id){
  for(const [owner,n] of Object.entries(db.notes)){
   const doc=n.文档资料?.find(x=>x.id===id);
   if(!doc)continue;
   if(doc.original)return new File([doc.original],doc.文件名称,{type:"text/plain"});
    if(doc.section){
    const r=[...db.自管基金,...db.参股基金,...db.直投项目管理].find(x=>x.id===owner);
    const rows=n[doc.section]||[r];
    const lines=rows.flatMap(row=>["",...Object.entries(row).filter(([k,v])=>
     !["id","关联档案","projectId"].includes(k)&&!k.startsWith("cf_")&&v!==""&&v!=null&&typeof v!=="object"
    ).map(([k,v])=>k+"　"+v)]);
    return new File(["\ufeff"+[doc.文件名称,source,r.基金名称||r.项目名称,doc.section+" · 金额单位为人民币万元",...lines].join("\r\n")],doc.文件名称,{type:"text/plain"});
   }
   const item=n.定期报告.find(x=>"demo-doc-"+x.id===id),q=item?.报告年度+"Q"+("一二三四".indexOf(item?.报告季度?.[0])+1);
   const record=n.基金业绩?.find(x=>x.基金季度===q)||n.财务情况?.find(x=>x.年度===item?.报告年度&&x.期间===item?.报告季度);
   const lines=Object.entries(record||{}).filter(([k])=>!["id","files"].includes(k)).map(([k,v])=>k+"　"+v);
   if(!record&&item){
    const task=(db.settings.intake||[]).find(x=>x.target===owner&&x.period===q);
    lines.push("财务报送　"+(task?.status||"待核对"),"本期尚无已入账财报。以下列示经营跟进情况，未计入本期财务指标。");
    if(task)lines.push("负责人　"+task.manager,"报送截止　"+task.due);
    for(const row of n.项目跟进||[])if(row.跟进日期<=end(q))lines.push(row.跟进日期+"　"+row.事项名称+"　"+row.记录人员,"后续安排　"+row.下步计划);
   }
   return new File(["\ufeff"+[item?.报告标题||doc.文件名称,source,"金额单位为人民币万元","",...lines].join("\r\n")],doc.文件名称,{type:"text/plain"});
  }
 }
 return {enabled,mode,hasPrevious,comparisonDate,storage,storageKey,files,create,documents,file};
})();
