const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const api=vm.runInNewContext(fs.readFileSync("report-evidence.js","utf8")+";reportEvidence");
const evidence=[
 {id:1,chapter:"01 经营摘要",source:"指标卡",text:"TVPI 111%，变动 -2 个百分点。",priority:true},
 {id:2,chapter:"02 业绩变化与核对",source:"表1 第1行",text:"累计回款 1,250 万元。",priority:true}
];
const good=api.review(api.compose(evidence),evidence);
assert.equal(good.count,2);
assert.equal(good.warnings.length,0);
assert.equal(good.errors.length,0);
assert.ok(good.text.includes("引用依据")&&good.text.includes("表1 第1行"));
assert.equal(api.review("回款 1250 万元〔依据2〕",evidence).warnings.length,0);
assert.equal(api.review("净值 15%〔依据1〕",evidence).warnings.length,1);
assert.equal(api.review("变化 +2 个百分点〔依据1〕",evidence).warnings.length,1);
assert.equal(api.review("变动 -2 个百分点",evidence).warnings.length,1);
for(const ref of ["〔依据0〕","〔依据3〕","〔依据X〕","〔依据01〕","〔依据1"])assert.ok(api.review(ref,evidence).errors.length);
assert.equal(api.review("一〔依据1〕二〔依据1〕",evidence).count,1);
assert.ok(api.review("字".repeat(14998)+"〔依据1〕",evidence).errors.length);
console.log("Evidence checks: valid references, sign, thousands, mismatch, duplicates and size passed");
