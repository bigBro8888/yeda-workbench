const assert=require("node:assert/strict");
const C=require("../approval-conditions.js");
const fields=[{key:"基金类型",label:"基金类型"},{key:"基金认缴规模",label:"基金认缴规模",type:"数值"}];
const data=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
for(const {subject,branch,outcome} of data){
 const run=()=>C.matches(C.validate(branch,fields),subject,{});
 if(outcome===null)assert.throws(run);else assert.equal(run(),outcome);
}
const legacy={key:"基金类型",label:"基金类型",value:"母基金",priority:1};
assert.ok(C.clashes(legacy,C.validate(legacy,fields)));
assert.ok(C.clashes(data[0].branch,{...data[0].branch,priority:22,terms:[...data[0].branch.terms].reverse()}));
assert.throws(()=>C.validate({terms:[legacy,legacy],priority:1},fields));
console.log("Browser rule engine passed",data.length,"shared cases");
