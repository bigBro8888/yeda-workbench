const assert=require("node:assert/strict"),wf=require("../waterfall.js");
const notes={"认缴/实缴信息":["甲","乙","丙"].map((n,i)=>({id:String(i),投资人名称:n,"实缴金额（万元）":100}))};
const plan={cut:"2026-01-01",proceeds:"158",compound:false,catchUp:true,hurdle:8,carry:20,lots:[{lp:"0",amount:"100",date:"2025-01-01"}]};
let r=wf.compute(notes,plan);
assert.deepEqual([r.returned,r.priority,r.catchup,r.share,r.gp,r.allocations[0].total],[100,8,2,9.6,11.6,146.4]);
r=wf.compute(notes,{...plan,catchUp:false});assert.equal(r.gp,10);
r=wf.compute(notes,{...plan,proceeds:104});assert.equal(r.priority,4);assert.equal(r.gp,0);
assert.throws(()=>wf.compute(notes,{...plan,lots:[...plan.lots,...plan.lots]}),/超过/);
assert.deepEqual(wf.split(2,[1,1,1]),[1,1,0]);
for(let i=1;i<=500;i++){
 const proceeds=(i+0.000001).toFixed(6),lots=notes["认缴/实缴信息"].map((p,k)=>({lp:p.id,amount:30+k,date:"2024-0"+(k+2)+"-01"}));
 const x=wf.compute(notes,{...plan,lots,compound:i%2===0,catchUp:i%3===0,proceeds});
 assert.equal(x.allocations.reduce((a,p)=>a+Math.round(p.total*1e6),Math.round(x.gp*1e6)),wf.cents(proceeds));
}
console.log("Waterfall: 500 reconciled cases, rounding, preferred return, catch-up and principal caps passed");
