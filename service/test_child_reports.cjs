const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const intakeCore=require("../intake-core.js");
const child={id:"child",基金名称:"子一"},root={id:"root"},other={id:"other"};
const d={自管基金:[root],参股基金:[child,other],直投项目管理:[],settings:{},notes:{}};
const path={k:"已投子基金信息",t:child,names:["母","子一"]};
const scope={intakeCore,document:{addEventListener(){}},day:()=>"2026-11-10",
 investor:{trace:()=>({rows:[path,{...path,names:["母","中间","子一"]}],companies:[],issues:[]})},
 btn:(label,a,id)=>label+a+id,table:(h,r)=>JSON.stringify(r),esc:String};
vm.runInNewContext(fs.readFileSync(require.resolve("../fund-lens.js"),"utf8")+"\nthis.lens=fundLens",scope);
const view=(cut="",period="")=>scope.lens.view(d,root,false,true,"子基金报送",cut,false,period);
const apply=(action,b,date="2026-10-02")=>intakeCore.apply(d,{action,...b},action==="approve"?{name:"乙",role:"审批人"}:{name:"甲",role:"经办人"},date,action+b.period);
function submit(period,n,target="child"){
 apply("create",{period,targets:[target],due:"2026-10-15"});
 const id=d.settings.intake[0].id;
 apply("submit",{id,values:{"期末净资产（万元）":n}});
 return {id};
}
apply("approve",submit("2026Q2",945));
const task=submit("2026Q3",823);
assert.match(view(),/待审核/);assert.doesNotMatch(view(),/823/);
apply("approve",task,"2026-10-19");
assert.match(view(),/已入账 1 \/ 1 支/);assert.match(view(),/2 条路径/);
assert.match(view(),/823/);assert.match(view(),/-122/);assert.match(view(),/inbox-view/);
assert.doesNotMatch(view("2026-10-18"),/823|inbox-view/);
assert.match(view("2026-10-19"),/823/);
assert.match(view("","2026Q2"),/945/);
d.settings.intake.push({...d.settings.intake[0],target:"other",manager:"禁止串入"});
assert.doesNotMatch(view(),/禁止串入/);
d.notes.child.基金估值[0]["期末净资产（万元）"]="999";
assert.match(view(),/底稿待核对/);assert.doesNotMatch(view(),/999|823|-122/);
console.log("Child reports: intake, review, paths, period, delta, isolation, mismatch passed");

const sample={kind:"子基金",target:"root",period:"2026Q3"};
d.直投项目管理.push({id:"p1",企业全称:"甲企业",内部备注:"不得共享"});
const link={关联档案:"p1",生效日期:"2026-09-30","累计已投金额（万元）":"100","权益比例（%）":"12"};
d.notes.root={已投项目信息:[link,{...link,生效日期:"2025-01-01",失效日期:"2026-09-30"},{...link,生效日期:"2026-10-01"}]};
assert.throws(()=>intakeCore.positions(d,sample,"2026-09-30"));
assert.deepEqual(intakeCore.positions(d,sample,"2026-10-01"),[{name:"甲企业",code:"",cost:"100",share:"12"}]);
d.notes.root.已投项目信息.push({...link});
assert.throws(()=>intakeCore.positions(d,sample,"2026-10-01"),/重复/);
d.notes.root.已投项目信息.pop();
link["权益比例（%）"]="102";
assert.throws(()=>intakeCore.positions(d,sample,"2026-10-01"),/权益比例/);
assert.throws(()=>intakeCore.positions(d,{...sample,exchange:{}},"2026-10-01"),/自管基金/);
console.log("Position snapshots: effective dates, whitelist, duplicates, share limits and onward sharing passed");

const code="913706000000000001";
const holding=(fund,title,code,cost)=>({k:"已投项目信息",r:fund,t:{企业全称:title,统一社会信用代码:code},n:{"累计已投金额（万元）":cost}});
const direct=holding(root,"远山股份有限公司",code,25);
const via=holding(child,"远山股份有限公司",code,44);
const clue=holding(other,"远山有限公司","",60);
const rows=[path,direct,via,{...via},clue];
scope.investor.trace=(data,fund,cut)=>{assert.equal(cut,"2026-09-30");return {rows}};
const overlap=cut=>scope.lens.overlap(d,root,"2026Q3",cut);
const receipt=d.settings.intake.find(x=>x.period==="2026Q3"&&x.target==="child");
d.notes.child.基金估值[0]["期末净资产（万元）"]="823";
receipt.submissions.at(-1).positions=[{name:"远山股份有限公司",code,cost:"50",share:"3"}];
assert.equal(overlap().matches[0].total,75);
assert.equal(overlap().matches[0].funds,2);
assert.equal(overlap().possible.length,1);
assert.equal(overlap().missing,1);
assert.equal(overlap("2026-10-18").matches[0].total,69);
receipt.status="待审核";
assert.equal(overlap().matches[0].total,69);
rows.push(holding(root,"远山科技",code,12));
assert.equal(overlap().matches[0].total,null);
assert.equal(overlap().matches[0].duplicate,true);
rows.pop();
direct.n["累计已投金额（万元）"]="";
assert.equal(overlap().matches[0].total,null);
via.t.统一社会信用代码="913706000000000002";
assert.equal(overlap().matches.length,0);
assert.equal(overlap().possible.length,1);
console.log("Overlap: period, distinct funds, repeated paths, approval priority, same-name clues and missing cost passed");

const flow={project:"p1",date:"2026-09-30",type:"退出回款",ref:"bank-1",amount:"19.000001"};
const audit=rows=>intakeCore.projectFlows(d,sample,rows,"2026-10-01");
d.notes.root.已投项目信息=[{关联档案:"p1",生效日期:"2026-06-01",失效日期:"2026-08-01"}];
assert.equal(audit([flow])[0].ref,"BANK-1");
assert.throws(()=>audit([flow,{...flow,ref:" BANK-1 "}]),/重复/);
assert.throws(()=>audit([{...flow,date:"2026-10-01"}]),/季度/);
assert.throws(()=>audit([{...flow,amount:"1.0000001"}]),/金额/);
assert.throws(()=>audit([{...flow,type:"投资付款"}]),/投资关系/);
assert.throws(()=>audit([{...flow,project:"unrelated"}]),/投资关系/);
d.settings.intake.push({id:"prior",target:"root",status:"待审核",submissions:[{flows:audit([flow])}]});
assert.throws(()=>audit([flow]),/重复/);
assert.deepEqual(intakeCore.flowTotals([flow,{type:"投资付款",amount:"20"},{type:"现金分红",amount:"0.000001"}]),["20","19.000001","0.000001","-0.999998"]);
console.log("Quarter receipts: delayed exit, duplicate voucher, cutoffs, association and integer fen passed");

// Changing a percentage must neither rewrite prior submissions nor add cost.
{
 const link={关联档案:"p",生效日期:"2025-01-01","权益比例（%）":10,"累计已投金额（万元）":200};
 const data={自管基金:[root],直投项目管理:[{id:"p",企业全称:"测试企业"}],notes:{root:{已投项目信息:[link]}}};
 const positions=period=>intakeCore.positions(data,{kind:"子基金",target:"root",period},"2026-12-01");
 const change=b=>intakeCore.changeEquity(link,{date:"2025-10-01",after:8,type:"融资稀释",basis:"增资协议",...b},"经办人","2026-12-01");
 for(const invalid of [{date:link.生效日期},{after:10},{after:12},{after:0},{after:101},{date:"2025-02-30"},{date:"2027-01-01"},{basis:" "}])
  assert.throws(()=>change(invalid));
 change({});
 assert.throws(()=>change({after:6}));
 change({date:"2026-04-20",after:6,type:"部分转让"});
 for(const [q,share] of [["2025Q3","10"],["2025Q4","8"],["2026Q2","6"]])
  assert.deepEqual(positions(q),[{name:"测试企业",code:"",share,cost:"200"}]);
 assert.equal(intakeCore.equityAt(link,"2026-04-20"),"6");
 assert.equal(link.权益变更.length,2);
}
