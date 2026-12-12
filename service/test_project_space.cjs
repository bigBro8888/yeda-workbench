const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const space=vm.runInNewContext(fs.readFileSync("project-space.js","utf8")+";projectSpace",{
 document:{addEventListener(){}},projectStages:["立项","法律核查"],projectPostGroups:{投后管理:["投后会议"],文档资料:["文档资料"]}
});
const settings={collaboration:[],committees:[],intake:[],diligence:[],customStages:{直投项目管理:[{name:"法律核查",phase:"在管投后"}]}};
const notes={daily:[]};
for(const id of ["A","B"]){
 settings.collaboration.push({id,target:id,kind:"直投项目管理",text:id+"讨论",author:"甲",assignee:"乙",date:"2026-06-01",replies:[{date:"2026-07-01",text:id+"回复",author:"乙"}]});
 settings.intake.push({id,target:id,kind:"企业",period:id+"季报",history:[{date:"2026-05-01"},{date:"2026-06-01"}],status:"待填报"});
 settings.committees.push({project:id,subject:id+"投委会"});
 settings.diligence.push({project:id,title:id+"尽调",status:"已复核"});
 notes.daily.push({objectId:id,name:id+"审批"});
 notes[id]={投后会议:[{会议名称:id+"会议",会议时间:"2026-10-02"}],法律核查:[{事项名称:id+"法律核查"}],立项:[{事项名称:id+"立项"}]};
}
const rows=space.events({settings,notes},"A");
assert.equal(rows.length,10);
assert.ok(rows.every(x=>x.title.startsWith("A")));
assert.equal(rows[0].title,"A会议");
assert.equal(rows.filter(r=>r.task).length,2);
assert.equal(rows.filter(r=>space.matches(r,"乙")).length,2);
assert.equal(JSON.parse(rows.find(x=>x.title==="A法律核查").value).at(-1),"post");
assert.equal(JSON.parse(rows.find(x=>x.title==="A立项").value).at(-1),"pre");
console.log("Project space: owner isolation, reply search, task count, ordering and navigation passed");
