const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const committee=require("../committee.js");
assert.deepEqual(committee.parse("公司名称：演示甲\n投前估值：1.2亿元\n投后估值：50\n拟投资金额：30,000元"),{企业全称:"演示甲",投前估值:"12000",拟投资金额:"3"});
assert.equal(committee.duplicates({直投项目管理:[{id:"A",企业全称:"甲（深圳）有限公司"}]},{企业全称:"甲(深圳)有限公司"}).length,1);
const scope={window:{addEventListener(){}},document:{addEventListener(){}},assert};
vm.runInNewContext(["catalog.js","custom-fields.js","clauses.js","intake-core.js","returns.js","report-studio.js","report-charts.js","quarterly.js","report-sections.js","report-library.js","policy.js","investor.js","portfolio-map.js","fund-lens.js","command-center.js","risk-monitor.js","portfolio-insights.js","record-grid.js"].map(file=>fs.readFileSync(file,"utf8")).join("\n")+String.raw`
const db=investor.example(),root=db.自管基金[0],rid=root.id,sub="已投子基金信息",record=()=>root;
const run=()=>investor.trace(db,root);
{
 const order=[...projectStages].reverse();
 db.settings.stageOrders={"直投项目管理":order};
 assert.equal(flowOrder()[0],"全部退出");
 assert.equal(inPostInvestment("项目出资"),true);
 assert.equal(inPostInvestment("全部退出"),true);
 assert.equal(inPostInvestment("项目立项"),false);
 db.settings.customStages={直投项目管理:[{name:"法务复核",phase:"投前"},{name:"经营督导",phase:"在管投后"}]};
 assert.equal(inPostInvestment("法务复核"),false);
 assert.equal(inPostInvestment("经营督导"),true);
 const check={settings:db.settings,notes:{},直投项目管理:[{id:"A",项目状态:"经营督导"},{id:"B",项目状态:"法务复核"}]};
 assert.equal(intakeCore.salesScan(check,"2026-12-01").length,1);
 assert.equal(riskMonitor.signals(check,"2026-12-01").find(x=>x.type==="材料缺口").owner,"A");
 delete db.settings.customStages;
 assert.equal(flowOrder("自管基金")[0],"基金立项");
 delete db.settings.stageOrders;
}
{
 const d=investor.example(),f=d.自管基金[0],g=d.参股基金[2],k="集团出资权益",rate="基金权益比例（%）";
 const n={组织路径:"集团/投资",出资主体:"甲",主体编码:"A",登记依据:"协议",生效日期:"2026-01-01","集团持有比例（%）":100,[rate]:20};
 d.notes[f.id][k]=[{...n,失效日期:"2026-04-01"},{...n,生效日期:"2026-04-01",[rate]:30}];
 d.notes[g.id][k]=[{...n,组织路径:"集团/产业",出资主体:"乙",主体编码:"B","集团持有比例（%）":60,[rate]:10}];
 const at=(date,branch)=>investor.ownTrace(d,date,branch).companies[0];
 assert.equal(at("2025-12-31"),undefined);
 assert.equal(at("2026-03-31").paths.length,3);
 assert.ok(Math.abs(at("2026-03-31").exposure-19.6)<1e-10);
 assert.ok(Math.abs(at("2026-03-31").total-.0072)<1e-10);
 assert.ok(Math.abs(at("2026-04-01","集团").exposure-24.9)<1e-10);
 assert.equal(at("2026-04-01","集团/产业").exposure,9);
 assert.throws(()=>investor.verifyOwn([n,n]),/重叠/);
 assert.throws(()=>investor.verifyOwn([n,{...n,主体编码:"C",[rate]:81}]),/超过 100/);
 d.notes[g.id][k][0].主体编码="a";
 assert.equal(at("2026-03-31"),undefined);
 assert.ok(investor.ownTrace(d,"2026-03-31").issues.some(x=>x.includes("冲突")));
}
{
 const d=investor.example(),[a,b,z]=d.自管基金,p=d.直投项目管理[0];
 const exposure=()=>investor.groupTrace(d).companies[0];
 assert.equal(exposure().exposure,53);
 assert.equal(exposure().paths.length,2);
 assert.ok(!investor.groupTrace(d).roots.includes(b));
 p.统一社会信用代码=" AbC001 ";
 const alias={id:"alias",项目名称:"同一企业第二档案",统一社会信用代码:"ABC001"};
 d.直投项目管理.push(alias);
 const link={关联档案:alias.id,生效日期:"2025-10-01",失效日期:"2026-04-01","累计已投金额（万元）":20,"权益比例（%）":1};
 d.notes[z.id]??={};d.notes[z.id].已投项目信息=[link];
 const groupAt=date=>investor.groupTrace(d,date);
 assert.equal(groupAt("2025-10-01").companies.length,1);
 const merged=groupAt("2025-10-01").companies[0];
 assert.equal(merged.paths.length,3);assert.equal(merged.projects.size,2);
 assert.ok(Math.abs(merged.total-.031)<1e-9);
 assert.equal(merged.exposure,73);
 assert.equal(groupAt("2026-04-01").companies[0].exposure,53);
 const compare=()=>investor.compare(d,null,"2025-12-31","2026-04-01").changes[0];
 assert.equal(compare().delta,-20);assert.equal(compare().status,"成本减少");
 assert.equal(investor.compare(d,a,"2025-12-31","2026-04-01").changes[0].status,"未变");
 assert.equal(investor.compare(d,z,"2025-12-31","2026-04-01").changes[0].status,"不再持有");
 delete link["累计已投金额（万元）"];assert.equal(compare().delta,null);
 delete link.生效日期;assert.ok(groupAt("2025-12-31").issues.some(x=>x.includes("生效日期")));
 d.notes[b.id].已投子基金信息.push({关联档案:a.id});
 assert.ok(investor.groupTrace(d).issues.some(x=>x.includes("循环关联")));
 assert.ok(!investor.groupTrace(d).roots.includes(a));
}
assert.ok(Math.abs(fundReturns.xirr([["2025-01-01",-100],["2026-01-01",110]])-10)<1e-8);
assert.equal(fundReturns.xirr([["2025-01-01",-100],["2025-02-01",10],["2025-05-01",-10],["2026-01-01",110]]),null);
{
 const d=investor.example(),f=d.自管基金[0],c=d.参股基金[2];
 const attribution=()=>fundReturns.contributions(d,f,"2026-06-30","2026-09-30");
 const r=attribution();
 assert.equal(r.covered,2);assert.equal(r.sum,-4.5);
 assert.ok(Math.abs(r.rows.find(x=>x.x.r===c).delta-.5)<1e-8);
 assert.equal(r.rows.find(x=>x.x.r===f).delta,-5);
 const records=d.notes[c.id].项目持仓估值;
 records.push({...records[1]});assert.equal(attribution().sum,-5);
 assert.ok(attribution().rows.some(x=>x.reason.includes("重复")));records.pop();
 records[1]["累计回收金额（万元）"]="";assert.equal(attribution().covered,1);
 records[1]["累计回收金额（万元）"]=5;records[0]["累计回收金额（万元）"]=6;
 assert.ok(attribution().rows.some(x=>x.reason==="累计回收减少"));
 records[0]["累计回收金额（万元）"]=0;
 const edge=d.notes[f.id].已投子基金信息[0];
 edge.失效日期="2026-08-01";
 d.notes[f.id].已投子基金信息.push({...edge,生效日期:edge.失效日期,失效日期:"","权益比例（%）":25});
 assert.equal(attribution().covered,1);assert.equal(attribution().sum,-5);
 d.notes[f.id].项目持仓估值=[];
 d.notes.P0.项目估值=[{估值基准日:"2026-09-30","未退出部分公允价值（万元）":5000}];
 assert.equal(attribution().sum,null);
}
{
 const d=investor.example();
 const row={fund:"a",key:"code:one",status:"已认定",period:"2026Q1",region:"开发区",industry:"先进制造",landedOn:"2026-02-01",jobs:50,tax:5,capital:100};
 d.settings.policyResults=[{...row,target:true,period:"2026",jobs:100,tax:20,capital:500,landed:2},row,
  {...row,period:"2026Q2",jobs:60,tax:8,capital:250},
  {...row,period:"2026Q3",status:"待审核",tax:1000},
  {...row,period:"2026Q4",status:"已替代",tax:2000},
  {...row,period:"2026Q2",fund:"b",key:"code:two",landedOn:"2025-01-01",jobs:100,tax:30,capital:450}];
 const m=policyDesk.model(d,"","2026");
 assert.equal(m.rows.length,2);
 assert.deepEqual(m.metrics.map(x=>x.value),[1,700,160,38]);
 assert.deepEqual(m.metrics.map(x=>x.rate),[50,50,60,40]);
 assert.equal(m.industry[0][3],700);
 assert.equal(policyDesk.model(d,"b","2026").metrics[1].rate,null);
 assert.equal(policyDesk.model(d,"a","2025").metrics[0].value,null);
}
const financial=investor.example();quarterly.sampleData(financial);
const analyze=()=>fundReturns.analyze(financial,financial.自管基金[0],quarterly.index("2026Q3"),quarterly.index);
const res=analyze();
assert.equal(res.gap,0);assert.equal(res.delta,-14);assert.equal(res.capital,700);assert.ok(Math.abs(res.tvpi-111)<1e-8);
const ledger=financial.notes[financial.自管基金[0].id].现金流;
ledger.push(ledger[0]);assert.equal(analyze().tvpi,null);ledger.pop();
ledger.push({发生时间:"2026-02-02"});assert.equal(analyze().dpi,null);
const entry=db.notes[rid][sub][0];
assert.equal(run().rows.length,4);
assert.equal(run().companies[0].exposure,53);
assert.equal(investor.trace(db,root,"2025-06-29").rows.length,0);
assert.equal(investor.trace(db,root,"2025-06-30").rows.length,4);
entry.失效日期="2026-09-30";
assert.equal(investor.trace(db,root,"2026-09-30").companies[0].exposure,50);
delete entry.失效日期;delete entry.生效日期;
assert.ok(investor.trace(db,root,"2026-09-30").issues.some(i=>i.includes("生效日期")));
entry.生效日期="2025-06-30";
assert.equal(run().companies.length,1);
assert.ok(Math.abs(run().companies[0].total-0.021)<1e-9);
assert.throws(()=>investor.validate({关联档案:rid},""),/循环/);
assert.throws(()=>investor.validate(entry,""),/已有/);
entry["权益比例（%）"]="";
assert.ok(run().companies[0].paths.some(p=>p.approx));
assert.ok(Math.abs(run().companies[0].total-0.021)<1e-9);
entry["基金实缴规模（万元）"]=0;
assert.equal(run().companies[0].total,null);
entry["权益比例（%）"]=0;
assert.equal(run().companies[0].total,0.02);
db.notes[entry.关联档案][sub].push({关联档案:rid});
assert.ok(run().issues.some(t=>t.includes("循环")));
entry.关联档案="missing";
assert.ok(run().issues.some(t=>t.includes("档案缺失")));
`,scope);
console.log("Investment paths and link checks passed");

const workspace=fs.readFileSync("workspace.js","utf8");
const runtime={cashAudit:require("../cash-audit.js"),location:{hash:""},window:{addEventListener(){}},assert,document:{addEventListener(){}},crypto:require("node:crypto").webcrypto,team:null,scopedReader:()=>false,writable:()=>true,localStorage:{getItem:()=>null},upgradeNotes(){},actor:()=>"测试"};
const source=["catalog.js","custom-fields.js","clauses.js","intake-core.js","intake-ui.js","returns.js","report-studio.js","report-charts.js","quarterly.js","report-sections.js","report-library.js","policy.js","investor.js","portfolio-map.js","fund-lens.js","command-center.js","risk-monitor.js","portfolio-insights.js","record-grid.js"].map(f=>fs.readFileSync(f,"utf8")).join("\n")+"\n"+workspace.split('window.addEventListener("hashchange"')[0];
vm.runInNewContext(source+String.raw`
page="自管基金";rid=db.自管基金[0].id;sub="已投子基金信息";formState={mode:"note",id:""};
assert.ok(card(record()).includes("海川科创基金")&&card(record()).includes("澄川智造股权投资项目"));
assert.ok(investor.hierarchy(db.自管基金[1]).includes("上级基金"));
saveForm({关联档案:db.自管基金[3].id,"权益比例（%）":"20"});
assert.equal(db.notes[rid][sub][0].基金名称,db.自管基金[3].基金名称);
assert.ok(investor.extra(sub,{}).includes("关联档案"));
{
 const prior=sub;sub="项目持仓估值";
 const project=db.notes[rid].已投项目信息[0],p=investor.resolve(db,"已投项目信息",project);
 assert.ok(investor.extra(sub,{}).includes(p.项目名称));
 const value={关联档案:p.id,估值基准日:"2026-09-29",估值依据:"底稿001","累计回收金额（万元）":0,"未退出部分公允价值（万元）":80};
 assert.throws(()=>saveForm({...value,估值基准日:"2026-02-30"}),/基准日/);
 assert.throws(()=>saveForm({...value,估值依据:""}),/依据/);
 assert.throws(()=>saveForm({...value,"累计回收金额（万元）":-1}),/非负/);
 saveForm({...value});assert.equal(db.notes[rid][sub][0].项目名称,p.项目名称);
 assert.throws(()=>saveForm({...value}),/同日已有/);
 sub=prior;
}
page="投资报告";rid=db.自管基金[0].id;sub="";group="投后风险报告";
{
 const prior=db.settings.collaboration;
 db.settings.collaboration=["P0","outside"].map(target=>({target,signal:"monitor",text:"风险测试"+target,assignee:"风控甲",due:"2020-01-01",remedy:{status:"待复核",events:[{date:"2020-01-01",actor:"风控甲",reason:"已提交整改依据"}]}}));
 const paper=investor.screen(true);
 assert.ok(paper.includes("风险测试P0")&&paper.includes("待复核 · 逾期")&&paper.includes("已提交整改依据")&&!paper.includes("风险测试outside"));
 db.settings.collaboration=prior;
}
{
 const saved=db;db=investor.example(true);
 const root=db.自管基金[0],p=db.直投项目管理[0],outside=db.直投项目管理[1];
 const warning=db.settings.collaboration[0];
 db.settings.collaboration.push({...warning,target:outside.id,text:"未投资企业事项"},{...warning,kind:"自管基金",text:"其他类别同号事项"});
 db.notes[p.id].重大风险事项.push({id:"approved",风险内容:"需要分派的事项",状态:"审批通过"});
 db.notes[root.id].已投项目信息.push({关联档案:outside.id,生效日期:"2019-01-01",失效日期:"2020-01-01"});
 db.settings.intake[0].remedy.due="2020-11-30";
 page="投后管理";rid=root.id;group="组合风险";sub="";
 const view=()=>intakeDesk.portfolio();
 let html=view();
 assert.match(html,/全部事项 4/);assert.match(html,/持有路径 · 2/);
 assert.equal(html.split("原材料成本上升").length-1,1);
 assert.match(html,/需要分派的事项/);assert.match(html,/季度收入低于预算/);
 assert.doesNotMatch(html,/未投资企业事项|其他类别同号事项/);
 sub="已逾期";html=view();assert.match(html,/原材料成本上升/);assert.doesNotMatch(html,/补齐投后协议|需要分派的事项/);
 sub="已销号";html=view();assert.match(html,/补齐投后协议/);assert.doesNotMatch(html,/原材料成本上升/);
 sub="仅登记";html=view();assert.match(html,/季度收入低于预算/);assert.doesNotMatch(html,/需要分派的事项/);
 rid=db.自管基金[3].id;assert.doesNotMatch(view(),/原材料成本上升|补齐投后协议/);
 rid="unknown";assert.match(view(),/找不到该档案/);
 rid="sample";sub="";html=view();assert.match(html,/已核对协议原件/);assert.doesNotMatch(html,/data-a="inbox-resolve"/);
 rid=root.id;globalThis.scopedReader=()=>true;html=view();
 assert.match(html,/授权风险记录/);assert.doesNotMatch(html,/inbox-resolve|投资经理甲|模拟处置|未销号整改|补齐投后协议/);
 globalThis.scopedReader=()=>false;db=saved;
}
page="投资报告";rid="sample";sub="";
group="基金经营季报";sub="2026Q3";
const sampleDb=investor.example();
{
 const describe=reportSections.summary;
 assert.match(describe("季度营收与利润",{labels:["营收"],unit:"万元",rows:[["2025Q4",1200],["2026Q1",240]]}),/跨年累计值不作环比/);
 assert.match(describe("区域穿透成本",{labels:["成本"],unit:"万元",rows:[["甲",0],["乙",0]]}),/合计0万元，.*并列最高/);
 assert.match(describe("季度净利率",{labels:["净利率"],unit:"%",rows:[["Q1",0],["Q2",-2]]}),/减少2个百分点/);
 assert.match(describe("季度净利率",{labels:["净利率"],unit:"%",rows:[["Q1",3],["Q2",null]]}),/缺少相邻期可比值/);
 const cfg={...reportStudio.presets[0][1],span:2,blocks:[{slot:1,title:"管理人观察",source:"文字说明",style:"数据表",metrics:[],note:"{上季TVPI}；{环比变动TVPI}；{同比变动TVPI}；{同比点评TVPI}；{经营概述}"}]};
 const output=reportStudio.withTemplate(cfg,()=>investor.screen(true));
 assert.ok(output.includes("113%；-2 个百分点；无可比数据；缺少与上年同期可比的数据；")&&output.includes("季末关联项目"));
}
{
 const demo=investor.example(),f=demo.自管基金[0];
 const rows=investor.trace(demo,f,"2026-09-30").rows;
 const indirect=rows.find(x=>x.depth===3),direct=rows.find(x=>x.depth===1&&x.k==="已投项目信息");
 assert.equal(fundLens.position(demo,indirect,"2026-06-30").fair,160);
 assert.equal(fundLens.position(demo,indirect,"2026-06-30").paid,0);
 assert.equal(fundLens.position(demo,indirect,"2026-09-30").fair,180);
 assert.equal(fundLens.position(demo,direct,"2026-09-30").fair,55);
 assert.match(fundLens.position(demo,direct,"2026-05-31").gap,/暂无估值/);
 const marks=demo.notes[f.id].项目持仓估值;
 marks.push({...marks[1]});
 assert.match(fundLens.position(demo,direct,"2026-09-30").gap,/同日多份/);
 assert.equal(fundLens.position(demo,{...indirect,warning:"重复"},"2026-09-30"),null);
 indirect.n.生效日期="2026-07-01";
 assert.match(fundLens.position(demo,indirect,"2026-07-31").gap,/暂无估值/);
}
{
 const p={id:"sale",企业全称:"营收企业"},q=quarterly.index("2026Q3");
 const rows=[100,180,240].map((v,i)=>({报表类型:"季度报表",年度:2026,期间:"一二三"[i]+"季度",币种:"人民币",本年累计营业收入:v}));
 const d={notes:{sale:{财务情况:rows}},settings:{}};
 const html=()=>quarterly.revenueWatch(d,[p],q);
 assert.match(html(),/未交办/);
 const sales=intakeCore.salesTrend(d,p,"2026-12-01");
 d.settings.collaboration=[{target:"sale",sales,assignee:"负责人甲",due:"2026-12-15"},{target:"unrelated",sales,assignee:"范围外"}];
 assert.match(html(),/负责人甲/);
 assert.doesNotMatch(html(),/范围外|底稿有变/);
 assert.equal(quarterly.revenueWatch(d,[p],q-1),"");
 rows[2].本年累计营业收入=300;
 assert.match(html(),/底稿有变/);
}
{
 const d=investor.example(),root=d.自管基金[0],q=quarterly.index("2026Q3");
 quarterly.sampleData(d);
 const proof=(i,period=q)=>quarterly.audit(d,root,period,i,true);
 const demo=cashAudit.example(),f=demo.自管基金[0];
 const ledgerProof=()=>quarterly.audit(demo,f,q,3,false);
 assert.equal((ledgerProof().match(/已核对 · 查凭证/g)||[]).length,2);
 assert.match(ledgerProof(),/业务类型无法识别/);
 assert.doesNotMatch(ledgerProof(),/示例管理公司/);
 demo.settings.receipts[0].owner="other";
 assert.equal((ledgerProof().match(/已核对 · 查凭证/g)||[]).length,1);
 assert.match(ledgerProof(),/待核对 · 查凭证/);
 const n=d.notes[root.id];
 assert.match(proof(4),/111%/);
 assert.match(proof(4),/737 万元/);
 assert.match(proof(3),/5.714286%/);
 assert.doesNotMatch(proof(3),/季末估值/);
 assert.match(proof(2),/365 天/);
 assert.doesNotMatch(proof(2,q-1),/2026-09-17|模拟回单 4/);
 for(const i of [0,1,5])assert.match(proof(i),/尚无独立复算值/);
 n.基金业绩.push({...n.基金业绩.at(-1),MOIC:"<tag>"});
 assert.match(proof(5),/多份记录/);assert.doesNotMatch(proof(5),/<tag>/);
 n.现金流.push(n.现金流[0]);
 assert.match(proof(3),/重复流水或回单/);
 const html=investor.screen(false);
 assert.ok(html.includes('data-a="qr-trace"')&&html.includes('data-v="'+(q-1)+'/4"'));
 assert.doesNotMatch(investor.screen(true),/qr-trace|qr-proof|qr-receipt/);
}
{
 const d=investor.example(),p=d.直投项目管理[0],row={id:"manual",状态:"审批通过",风险内容:"核对账期"};
 d.notes[p.id].重大风险事项=[row];
 const list=()=>commandCenter.aggregates(d,d.自管基金[0]).risks.filter(x=>x.r===row);
 assert.equal(list().length,1);
 assert.equal(intakeCore.riskCases(d).filter(x=>x.manual===row).length,1);
 row.remedy={status:"已销号"};
 assert.equal(list().length,0);
 assert.equal(intakeCore.riskCases(d).filter(x=>x.manual===row).length,1);
}
const compareDb=investor.example();quarterly.sampleData(compareDb);
const sources=[{key:"财务报告/P0/q3"},{key:"财务报告/P0/prev"}];
const quarters=compareDb.notes.P0.财务情况.filter(x=>x.期间==="三季度");
quarters[0].id="prev";quarters[1].id="q3";
const insights=()=>portfolioInsights.compare(compareDb,"2026年三季度哪些企业增收不增利？","",sources);
assert.equal(insights().items.length,2);assert.ok(insights().text.includes("920 → 1,080")&&insights().text.includes("86 → 74"));
assert.ok(!portfolioInsights.compare(compareDb,"2026Q3增收不增利","P1",sources).text.includes("澄川"));
quarters[0].币种="美元";assert.ok(insights().text.includes("币种不同")&&!insights().items.length);
quarters[0].币种="人民币";compareDb.notes.P0.财务情况.push(quarters[0]);assert.ok(insights().text.includes("同期多版本"));
const sorted=recordGrid.sorted([{n:"20"},{n:"3"},{n:""}],{sort:"n",desc:true});
assert.equal(sorted[0].n,"20");assert.equal(sorted.at(-1).n,"");
const monitorDb=investor.example(),mon=monitorDb.notes.P0;
mon.财务情况=[2025,2026].map((year,i)=>({id:String(i),年度:year,期间:"三季度",报表类型:"季度报表",币种:"人民币",本年累计营业收入:i?80:100,本年累计净利润:-2,总资产:100,总负债:85}));
mon.协议执行情况=[{id:"notice",协议名称:"A",提醒时间:"2026-12-03"}];
{
 const d=investor.example(),t={project:"P0",id:"A",name:"协议",title:"年报核验",due:"2027-01-01",lead:10,metric:"本年累计净利润",target:126,op:"≥",period:"2025年度",events:[{action:"clCreate"}]};
 d.settings.clauses=[t];
 const signal=when=>riskMonitor.signals(d,when).find(x=>x.clause==="A");
 assert.ok(!signal("2026-12-21"));
 assert.equal(signal("2026-12-22").level,"关注");
 assert.equal(signal("2027-01-02").level,"高");
 const rows=d.notes.P0.财务情况;
 rows[0].本年累计净利润=125;
 assert.equal(signal("2026-10-01").level,"高");
 assert.match(signal("2026-10-01").body,/低于下限1 万元/);
 t.op="≤";t.target=100;
 assert.match(signal("2026-10-01").body,/超过上限25 万元/);
 rows.push({...rows[0]});
 assert.match(signal("2026-12-22").body,/多份财报/);
 rows.pop();rows[0].币种="美元";
 assert.match(signal("2026-12-22").body,/币种不符/);
 t.period="2025Q4";
 assert.match(signal("2026-12-22").body,/缺少对应/);
}
const alerts=()=>riskMonitor.signals(monitorDb,"2026-12-09").filter(x=>x.owner==="P0");
assert.equal(alerts().length,4);
assert.ok(riskMonitor.signals(monitorDb,"2027-01-05").some(x=>x.body.includes("缺少 2026Q4")));
assert.ok(alerts().some(x=>x.body.includes("下降 20.0%")));
mon.财务情况[0].币种="美元";assert.equal(alerts().length,3);
mon.财务情况.push(mon.财务情况[1]);assert.ok(alerts().some(x=>x.type==="重复财报"));
const payout=commandCenter.model({principal:100,proceeds:158,hurdle:8,carry:20,days:365,base:150,fee:2});
assert.deepEqual(Object.values(payout),[100,8,40,10,3]);
sampleDb.自管基金[0]["返投目标金额（万元）"]=200;
sampleDb.settings.policyClaims=[{fund:sampleDb.自管基金[0].id,status:"已认定",amount:80},{fund:sampleDb.自管基金[0].id,status:"待审核",amount:80}];
assert.equal(commandCenter.aggregates(sampleDb,sampleDb.自管基金[0]).rate,40);

{
 const back=[page,rid,group,sub,detailMode];
 page="数据穿透";rid="all-sample";group="企业反查";sub="2026-09-30";
 assert.ok(investor.screen().includes("2 条路径 · 权益 2.1% · 成本 53 万元"));
 group="持仓对比";detailMode="2026-03-31";
 assert.ok(investor.screen().includes("差额 -20")&&investor.screen().includes("滨海产业直投基金 →"));
 detailMode="2025-03-31";
 assert.ok(investor.screen().includes("新增持有"));
 rid="sample";assert.ok(investor.screen().includes("新增持有"));
 assert.ok(fundLens.reverse(sampleDb,sampleDb.直投项目管理[0]).includes("查底稿"));
 [page,rid,group,sub,detailMode]=back;
}
{
 const d=investor.example(),[a,b]=d.自管基金,p=d.直投项目管理[0],n=d.notes[p.id];
 const sheet=(年度,profit)=>({年度,期间:"三季度",报表类型:"季度报表",币种:"人民币",本年累计营业收入:120,本年累计净利润:profit});
 n.财务情况=[sheet("2025",10),sheet("2026",-5),sheet("2027",999)];
 n.重大风险事项=[{风险内容:"核查订单",发生日期:"2026-09-01"},{风险内容:"未来事项",发生日期:"2026-10-01"}];
 const entities=investor.trace(d,a,"2026-09-30").companies;
 const read=(branch="",filter="")=>fundLens.operating(d,entities,"2026-09-30",branch,"",filter);
 assert.equal(read().period,"2026Q3");
 assert.equal(read().list.length,1);
 assert.equal(read().list[0].cost,53);
 assert.equal(read("direct").list[0].cost,50);
 assert.ok(Math.abs(read("via:"+b.id).list[0].cost-3)<1e-8);
 assert.equal(read("","亏损").visible.length,1);
 assert.equal(read().list[0].prior.profit,10);
 const html=fundLens.view(d,a,false,true,"企业经营","2026-09-30");
 assert.ok(html.includes("核查订单")&&!html.includes("未来事项")&&html.includes("-150%")&&html.includes("查底稿"));
 n.财务情况.push(sheet("2026",20));
 assert.equal(read("","缺报或待核").visible[0].current.gap,"多份待核");
 n.财务情况.pop();
 n.财务情况[1].币种="美元";
 assert.equal(read().list[0].current.gap,"币种待核");
 n.财务情况[1].币种="人民币";n.财务情况[1].本年累计净利润=0;
 assert.equal(read().list[0].current.profit,0);
 assert.equal(read("","亏损").visible.length,0);
 n.财务情况=[];
 assert.equal(read().list[0].current.gap,"未见报表");
}
for(const mode of ["投资路径","企业明细","企业经营","产业分布","区域分布","多路持有","关系图","投资地图"]){
 const html=fundLens.view(sampleDb,sampleDb.自管基金[0],true,false,mode,"2026-09-30");
 assert.ok(html.includes("53")&&html.includes("2026-09-30"));
}
const entities=investor.trace(sampleDb,sampleDb.自管基金[0]).companies;
assert.equal(portfolioMap.points(entities).pins.length,1);
assert.throws(()=>portfolioMap.coord({经度:130,纬度:91}),/经度/);
assert.equal(portfolioMap.coord({}),null);
assert.equal(portfolioMap.points([{projects:[{经度:110,纬度:31},{经度:112,纬度:31}]}]).unknown[0].reason,"多档坐标冲突");
const report=investor.screen(true);
{
 const design={...reportStudio.presets[0][1],title:"自定义复盘",metrics:["净 IRR","DPI"],charts:["净 IRR 趋势"],span:8,compare:"both"};
 const customized=reportStudio.withTemplate(design,()=>investor.screen(true));
 assert.equal((customized.match(/class="qr-kpi"/g)||[]).length,2);
 assert.ok(customized.includes("2024 年 Q4")&&customized.includes("较上年同期")&&customized.includes("净 IRR 趋势"));
 assert.ok(!customized.includes("近四季价值倍数")&&!customized.includes("本季损益构成"));
 assert.equal((customized.match(/<figure /g)||[]).length,1);
 for(const [,cfg] of reportStudio.presets){
  const html=reportStudio.withTemplate(cfg,()=>investor.screen(true));
  assert.equal(html.split("<h2>").length-1,cfg.sections.length+(cfg.blocks||[]).length);
  assert.ok(html.includes(cfg.title)&&html.includes("复核清单"));
 }
 assert.equal(investor.screen(true),report);
}
assert.equal(report.split("<figure ").length,5);
assert.ok(report.includes("项目收益贡献")&&report.includes("已核对路径贡献合计 -4.5 万元")&&report.includes("模拟估值底稿 2026-09-30"));
assert.ok(report.includes("TVPI")&&report.includes("本季损益构成")&&report.includes("前五企业"));
assert.ok(report.includes("现金流复算与损益归因")&&report.includes("未解释差额"));
assert.ok(report.includes("17.39%")&&report.includes("-13.95%")&&report.includes("-2 个百分点"));
assert.ok(report.includes("原材料成本")&&!report.includes("季度收入低于预算"));
assert.ok(!report.includes("<button")&&!report.includes("<script"));
assert.ok(investor.screen().includes("2026 年 Q3"));
sub="2026 年 Q2";
assert.ok(!investor.screen(true).includes("原材料成本"));
rid=db.自管基金[0].id;
assert.ok(investor.screen(true).includes("缺少唯一的当季")&&!investor.screen(true).includes("17.39%"));
rid="sample";sub="";
for(const [kind,choices] of Object.entries(reportSections.library)){
 group=kind;sub=kind==="LP 运营报告"?"2026Q3":kind==="年度投资白皮书"?"2026":"";
 for(const source of choices){
  const style=source==="文字说明"?"文字":(["季度营收与利润","季度净利率","持仓估值变化","季度实缴与分配","累计实缴与分配"].includes(source)?"折线图":"条形图");
  const html=reportStudio.withTemplate({order:[],blocks:[{source,style,slot:1,span:4,title:"测试分析",note:"{基金} <script> {期间}"}]},()=>investor.screen(true));
  assert.ok(!html.includes("<script>"));
  if(kind==="LP 运营报告"){
   assert.ok(html.includes("<h2>"+source+"</h2>")&&!html.includes("测试分析")&&!html.includes("季度收入"));
   if(source==="累计实缴与分配")assert.ok(html.includes("2026Q3 140")&&html.includes("2026Q3 8"));
  }else assert.ok(html.includes("<h2>测试分析</h2>")&&html.includes("&lt;script&gt;"),kind+" "+source);
 }
}
sub="";
for(group of ["基金投资报告","LP 运营报告","投后风险报告"]){
 const html=investor.screen(true);
 assert.ok(html.includes("<title>"+group+"</title>"));
 if(group!=="LP 运营报告")assert.ok(html.includes("1,250")&&html.includes("季度收入"));
 else assert.ok(!html.includes("季度收入")&&!html.includes("重大风险"));
 assert.ok(!html.includes("<button")&&!html.includes("<script"));
 if(group==="投后风险报告")assert.ok(html.includes("已核对协议原件")&&html.includes("主要订单报价及毛利率变动表"));
 if(group==="基金投资报告")assert.ok(html.includes("2.1%"));
 if(group==="LP 运营报告")assert.ok(html.includes("示例投资集团"));
}
for(group of reportLibrary.titles){
 const doc=investor.screen(true);
 assert.ok(doc.includes("<title>"+group+"</title>")&&doc.includes("数据复核")&&!doc.includes("<button")&&!doc.includes("<script"));
}
group="国资返投报告";sub="2026";rid="sample";
assert.ok(investor.screen(true).includes("模拟落地 01")&&investor.screen(true).includes("烟台开发区")&&investor.screen(true).includes("64%"));
sub="2025";assert.ok(!investor.screen(true).includes("模拟落地 01"));
sub="";group="LP 运营报告";rid=db.自管基金[0].id;
db.notes[rid]["认缴/实缴信息"].push({id:"lp-test",投资人名称:"另一投资人"});
assert.equal(investor.screen(true),"");
detailMode="lp-lp-test";
assert.ok(investor.screen(true).includes("另一投资人")&&!investor.screen(true).includes("示例投资集团"));
`,runtime);
if(process.argv[2]){
 const evidence=vm.runInNewContext(fs.readFileSync("report-evidence.js","utf8")+";reportEvidence",runtime);
 const rows=[{id:1,chapter:"01 经营摘要",source:"正文",text:"累计回款较上季变化 +15 万元。",priority:true}];
 const note=evidence.review(evidence.compose(rows),rows).text;
 const html=vm.runInNewContext('page="投资报告";rid="sample";group="基金经营季报";sub="2026Q3";detailMode="";(()=>{const format=reportStudio.format;try{reportStudio.format=(body,extras)=>format(body,extras,reportStudio.prefs(),'+JSON.stringify(note)+');return investor.screen(true)}finally{reportStudio.format=format}})()',runtime);
 fs.writeFileSync(process.argv[2],html,"utf8");
 for(const [arg,kind,source,style] of [[7,"LP 运营报告","累计实缴与分配","折线图"],[8,"母基金穿透报告","区域穿透成本","条形图"],[9,"投资决策报告","季度营收与利润","折线图"]]){
  if(!process.argv[arg])continue;
  const cfg={order:[],blocks:[{source,style,span:4,slot:1,note:arg===7?"":"{图表摘要}",title:""}]};
  const output=vm.runInNewContext('group='+JSON.stringify(kind)+';sub="2026Q3";detailMode="";reportStudio.withTemplate('+JSON.stringify(cfg)+',()=>investor.screen(true))',runtime);
  fs.writeFileSync(process.argv[arg],output,"utf8");
 }
 if(process.argv[5])fs.writeFileSync(process.argv[5],vm.runInNewContext('group="国资返投报告";sub="2026";investor.screen(true)',runtime),"utf8");
 vm.runInNewContext('group="基金经营季报";sub="2026Q3"',runtime);
 for(const [arg,idx] of [[3,1],[4,3],[6,4]])if(process.argv[arg]){
  const preset=vm.runInNewContext("reportStudio.withTemplate(reportStudio.presets["+idx+"][1],()=>investor.screen(true))",runtime);
  fs.writeFileSync(process.argv[arg],preset,"utf8");
 }
}
console.log("Fund entry and standalone report checks passed");
