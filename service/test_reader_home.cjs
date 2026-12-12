const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const ctx={window:{addEventListener(){}},
 document:{createElement:()=>({}),body:{append(){}},addEventListener(){}},
 db:{自管基金:[{id:"f",基金名称:"制造母基金",基金状态:"存续"}],参股基金:[],直投项目管理:[],
 notes:{f:{文档资料:[{id:"file",文件名称:"附件.pdf"}],已投子基金信息:[{id:"row",关联档案:"hidden-id",基金名称:"产业子基金"}]}}},
 esc:x=>String(x),btn:t=>t,
 fund:()=>true,scopedReader:()=>true,fmt:String,total:(rows,k)=>rows.reduce((n,r)=>n+(r[k]||0),0)
};
const run=s=>vm.runInNewContext(s,ctx);
for(const f of ["custom-fields","reader-admin","cloud"])run(fs.readFileSync(__dirname+"/../"+f+".js","utf8"));
run(fs.readFileSync(__dirname+"/../workspace.js","utf8").split("\n").find(l=>l.startsWith("function table(")));
const home=run("readerAdmin.home()");
for(const name of ["制造母基金","存续","产业子基金","附件.pdf"])assert.ok(home.includes(name));
assert.doesNotMatch(home,/undefined|hidden-id/);
assert.equal(run("cloud.summary(db.自管基金)").split("<strong>—</strong>").length-1,3);
ctx.db.自管基金[0].基金实缴规模=0;
assert.match(run("cloud.summary(db.自管基金)"),/<strong>0<\/strong>/);
ctx.db.自管基金.push({id:"g",基金名称:"二期"});
assert.doesNotMatch(run("cloud.summary(db.自管基金)"),/<strong>0<\/strong>/);
console.log("Scoped reader home, linked records, files, missing and zero metrics passed");
