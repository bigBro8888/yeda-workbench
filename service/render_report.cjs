"use strict";
// Execute only bundled application code. All inputs are passed as data, never as script.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const input=JSON.parse(fs.readFileSync(0,"utf8"));
const scripts=["catalog.js","clauses.js","fundraising.js","committee.js","intake-core.js","compatibility.js","returns.js","report-studio.js","report-charts.js","quarterly.js","report-sections.js","report-library.js","policy.js","investor.js","fund-lens.js","workspace.js"];
const src=scripts.map(file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8")).join("\n").split('window.addEventListener("hashchange",route)')[0];
const stub={addEventListener(){}};
const ctx={window:{...stub,teamSession:{data:input.data}},document:stub,structuredClone,team:{data:input.data},request:input,location:{hash:""},actor:()=>"系统",localStorage:{getItem(){return null}}};
const result=vm.runInNewContext(src+`
page="投资报告";rid=request.fund;group=request.kind||quarterly.title;sub=request.quarter;detailMode=group==="LP 运营报告"?"lp-"+request.subject:request.subject||"";
if(![...db.自管基金,...db.参股基金].some(f=>f.id===rid))throw Error("Unknown fund");
const layout=reportStudio.layout;
reportStudio.layout=(kind,raw,context)=>layout(kind,raw,context,request.note||"");
const format=reportStudio.format;
reportStudio.format=(body,extras)=>format(body,extras,request.template||{title:quarterly.title,sections:reportStudio.names},request.note||"");
request.childCheck?(()=>{
 const root=[...db.自管基金,...db.参股基金].find(f=>f.id===rid);
 return reportLibrary.childChapter(db,investor.trace(db,root).rows,sub,root);
})():reportStudio.withTemplate(request.template,()=>investor.screen(true))`,ctx,{timeout:6000,codeGeneration:{strings:false,wasm:false}});
process.stdout.write(result);
