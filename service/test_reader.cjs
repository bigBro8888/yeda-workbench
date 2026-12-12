"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const intakeCore=require("../intake-core.js");
const reader=vm.runInNewContext(fs.readFileSync("intake-reader.js","utf8")+"\nintakeReader",{intakeCore});
const values=r=>Object.fromEntries(r.items.map(x=>[x.key,x.value]));
const scan=(text,kind="企业",unit="")=>reader.scan(reader.asText(text),kind,"2026Q3",unit);
const grid=rows=>reader.scan([{name:"三季度",rows:rows.map((cells,i)=>({cells,line:i+1}))}],"企业","2026Q3");
const data=scan("2026 年第三季度\n金额单位：人民币元\n本年累计营业收入：1,230,000.50\n本年累计净利润：(10,000)\n资产总计 12,345,678\n负债合计：4000000\n从业人数 35 人\n本年累计纳税额 2 千元");
assert.deepEqual(values(data),{本年累计营业收入:123.00005,本年累计净利润:-1,总资产:1234.5678,总负债:400,从业人数:35,本年累计纳税额:.2});
assert.ok(data.items.every(x=>x.periodKnown));
assert.deepEqual(values(scan("2026Q3\n期末净资产（万元） 62\n估值损益：-0.5亿元\n已实现损益 0元","子基金")),{"期末净资产（万元）":62,"估值损益（万元）":-5000,"已实现损益（万元）":0});
for(const line of ["总资产 100 200万元","总资产：1,2万元","总资产：100万元\n总资产：120万元","总资产100美元","总资产 12","2025Q3\n总资产：15万元","2026年06月30日\n总资产：15万元","营业收入：15万元","净利润：0万元","从业人数 1.5人","总负债：-1万元","总资产 1万元\n单位：港币"]){
 assert.deepEqual(values(scan(line)),{},line);
}
assert.equal(values(scan("总资产 30000","企业","元")).总资产,3);
const multi=grid([["单位：万元"],["项目","行次","期初余额","期末余额"],["资产总计","1","850","960"],["负债合计","2","600",""],["指标","上年同期","本年累计","本季度"],["营业收入","10","36","12"],["净利润","4","(3)","1"]]);
assert.deepEqual(values(multi),{总资产:960,本年累计营业收入:36,本年累计净利润:-3});
assert.ok(multi.items[0].source.includes("第 4 列"));
assert.ok(multi.warnings.some(w=>w.includes("总负债")));
assert.deepEqual(values(grid([["单位:元"],["项目","2025-09-30","2026-09-30"],["总负债","10000","50000"]])),{总负债:5});
assert.deepEqual(values(grid([["单位:万元"],["总资产","200","400"]])),{});
assert.deepEqual(values(scan("2026Q2\n总资产 200万元\n2026Q3\n总负债 80万元")),{});
assert.deepEqual(values(grid([["单位：","千元"],["项目","本年累计","上年同期"],["净利润","(15)","10"]])),{本年累计净利润:-1.5});
assert.deepEqual(values(scan("其中区内就业人数 33 人\n本年累计区内纳税额 23000 元")),{其中区内就业人数:33,其中区内缴纳税费:2.3});
const form={本年累计营业收入:1,本年累计净利润:0,总资产:3,总负债:1,从业人数:20,本年累计纳税额:4};
assert.throws(()=>intakeCore.parse("企业",{...form,其中区内就业人数:21}),/不超过/);
assert.throws(()=>intakeCore.parse("企业",{...form,其中区内缴纳税费:5}),/不超过/);
console.log("Intake recognition: company, fund, scaling, period, currency, blank columns, conflicts and rounding passed");
