const vm=require("node:vm"),assert=require("node:assert/strict"),fs=require("node:fs");
const storage=new Map(),ctx={actor:()=>"演示",team:null,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},clearTimeout,setTimeout};
const api=vm.runInNewContext(fs.readFileSync("report-drafts.js","utf8")+";reportDrafts",ctx);
const evidence=vm.runInNewContext(fs.readFileSync("report-evidence.js","utf8")+";reportEvidence",ctx);
const a={id:1,chapter:"摘要",source:"正文",text:"金额 20 万元"},b={...a,id:2,text:"金额 10 万元"};
const old=api.capture("20 万元〔依据1〕",[a,b]);
assert.equal(api.restore(old,[{...b,id:1},{...a,id:2}]).raw,"20 万元〔依据2〕");
for(const rows of [[{...a,text:"金额 22 万元"}],[a,{...a,id:2}],[]]){
 const result=api.restore(old,rows);
 assert.equal(result.warnings.length,1);
 assert.ok(evidence.review(result.raw,rows).errors.length);
}
(async()=>{
 const scope={fund:"A",kind:"投资决策报告",quarter:"",subject:"P"};
 const p=await api.connect(scope),stale=await api.connect(scope),input={value:old.raw},status={};
 const watcher=api.watch(p,[a,b],input,status);
 watcher.queue();await watcher.flush();
 assert.equal((await api.connect(scope)).saved.draft.raw,old.raw);
 assert.equal((await api.connect({...scope,subject:"Q"})).saved.draft,null);
 await assert.rejects(stale.write(old),/另一窗口/);
 input.value="";watcher.queue();await watcher.flush();
 assert.equal((await api.connect(scope)).saved.draft.raw,"");
 console.log("Draft restore: renumber, missing, changed, ambiguous, manual flush, clear and stale save passed");
})().catch(e=>{console.error(e);process.exitCode=1});
