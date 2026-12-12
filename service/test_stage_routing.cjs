const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const kind="直投项目管理",section="法务复核";
const schema=[
 {kind,stage:section,key:"sf_result",label:"结论",type:"单选",choices:["通过","补正"],active:true},
 {kind,stage:section,key:"sf_amount",label:"金额",type:"数值",active:true}
];
const base={enabled:true,module:kind,section,minimum:"0",nodes:[{members:["乙"],mode:"any"}]};
const rules=[{...base,id:"fallback"},{...base,id:"review",branch:{mode:"all",priority:10,terms:[
 {key:"清科行业",value:"制造"},{key:"sf_result",value:"补正"},{key:"sf_amount",op:"lte",value:"100"}
]}}];
const obj={id:"P",清科行业:"制造",sf_amount:"700",sf_result:"通过"};
const row={id:"n",事项名称:"合同",sf_result:"补正",sf_amount:0,清科行业:"错误"};
const db={settings:{approvalRoutes:rules,stageForms:schema},[kind]:[obj,{id:"other",清科行业:"制造"}],notes:{P:{[section]:[row]}}};
const refs={"#ap-target":{value:"0"},"#ap-entry":{value:""},"#ap-preview":{},"#ap-values":{}};
const fields=schema.map(f=>({name:f.key,value:""}));
const handlers={},ctx={db,actor:()=>"乙",team:null,document:{addEventListener:(k,f)=>handlers[k]=f,querySelectorAll:()=>fields},esc:String,
 $:k=>refs[k],modal:(title,html)=>{assert.match(html,/载入已有事项/);assert.match(html,/sf_result/)},showFailure:e=>{throw e}};
const desk=vm.runInNewContext(["approval-conditions","custom-fields","approval-desk"].map(n=>fs.readFileSync(n+".js","utf8")).join("\n;")+";approvalDesk",ctx);
const match=r=>desk.match(kind,section,r,obj);
assert.equal(match(row).id,"review");
assert.equal(match({...row,sf_amount:"101"}).id,"fallback");
assert.throws(()=>match({sf_result:"补正"}),/本次填报/);
schema[0].stage="另一阶段";
assert.throws(()=>match(row),/条件字段/);
schema[0].stage=section;
const job={module:kind,objectId:"P",sub:section,entryId:"n",route:match(row)};
row.sf_amount=10;
assert.throws(()=>desk.local(job,true),/条件已变化/);
row.sf_amount=0;
(async()=>{
 await handlers.click({target:{closest:()=>({dataset:{a:"ap-simulate",v:"review"}})}});
 const entry=refs["#ap-entry"],preview=refs["#ap-preview"];
 assert.match(entry.innerHTML,/合同/);
 assert.match(preview.textContent,/暂停提交/);
 entry.value="0";entry.onchange();
 assert.match(preview.innerHTML,/本次填报 · 金额 = 0/);
 fields[1].value="200";refs["#ap-values"].oninput();
 assert.match(preview.innerHTML,/通用路径/);
 assert.equal(row.sf_amount,0);
 refs["#ap-target"].value="1";entry.value="";refs["#ap-target"].onchange();
 assert.equal(fields[1].value,"");
 assert.doesNotMatch(entry.innerHTML,/合同/);
 console.log("Stage condition selection, stale guard, simulator loading, fallback and scope passed");
})().catch(e=>{console.error(e);process.exitCode=1});
