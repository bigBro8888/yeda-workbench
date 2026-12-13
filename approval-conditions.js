"use strict";
const approvalConditions=(()=>{
 const terms=c=>c.terms||[c];
 const labels={eq:"等于",gt:"大于",gte:"不低于",lt:"小于",lte:"不高于",range:"区间（含两端）"};
 function number(s){
  const m=/^(-?)(\d{1,14})(?:\.(\d{1,6}))?$/.exec(s);
  if(!m)throw Error("条件数值须在整数 14 位、小数 6 位以内");
  return BigInt(m[1]+m[2]+(m[3]||"").padEnd(6,"0"));
 }
 function test(t,value){
  if(!t.numeric)return value===t.value;
  const n=number(value),lo=number(t.value);
  if(t.op==="range")return lo<=n&&n<=number(t.upper);
  return {eq:n===lo,gt:n>lo,gte:n>=lo,lt:n<lo,lte:n<=lo}[t.op];
 }
 function matches(c,subject,observed,row={}){
  const missing=[],results=[];
  for(const t of terms(c)){
   if(t.department){
    const department=String(subject?.所属部门||"").trim();
    observed.所属部门={label:"所属部门",value:department};
    if(department!==t.department){results.push(false);continue}
   }
   const value=String((t.key.startsWith("sf_")?row:subject)?.[t.key]??"").trim();
   observed[t.key]={label:t.label,value};
   if(!value)missing.push(t.label);
   else results.push(test(t,value));
  }
  if(c.mode==="any"&&results.includes(true))return true;
  if(c.mode!=="any"&&results.includes(false))return false;
  if(missing.length)throw Error("请先补录条件字段 · "+missing.join("、"));
  return c.mode!=="any";
 }
 function validate(c,fields){
  if(!c)return null;
  const keys=new Set();
  const list=terms(c).map(t=>{
   const f=fields.find(x=>x.key===t.key);
   if(!f||!t.value||t.value.length>120||f.type==="单选"&&!f.choices.includes(t.value))throw Error("请核对条件字段和取值");
   if(keys.has(t.key))throw Error("同一分支内字段不可重复，请使用区间条件");
   keys.add(t.key);
   const numeric=f.type==="数值",op=t.op||"eq";
   if(!Object.hasOwn(labels,op)||(!numeric&&op!=="eq"))throw Error("条件运算符无效");
   const term={key:t.key,value:t.value,op,numeric,label:f.label};
   if(f.department)term.department=f.department;
   if(numeric){
    const lo=number(t.value);
    if(op==="range"){
     if(number(t.upper)<lo)throw Error("区间上限不能小于下限");
     term.upper=t.upper;
    }
   }
   return term;
  });
  if(!list.length||list.length>8||!Number.isInteger(c.priority)||c.priority<1||c.priority>99)throw Error("请核对条件数量和优先级");
  return {terms:list,priority:c.priority,mode:list.length>1&&c.mode==="any"?"any":"all"};
 }
 function clashes(x,y){
  if(!x||!y)return !x&&!y;
  const signature=c=>JSON.stringify([c.mode||"all",terms(c).map(t=>JSON.stringify([t.key,t.op||"eq",...[t.value,t.upper].map(v=>t.numeric&&v!=null?String(number(v)):v)])).sort()]);
  if(signature(x)===signature(y))return true;
  const a=terms(x),b=terms(y);
  if(a.length===1&&b.length===1&&a[0].key===b[0].key&&(a[0].op||"eq")==="eq"&&(b[0].op||"eq")==="eq")return false;
  return x.priority===y.priority;
 }
 function describe(c){
  if(!c)return "通用路径";
  return terms(c).map(t=>t.label+" "+(t.op==="range"?t.value+" 至 "+t.upper+"（含）":labels[t.op||"eq"]+" "+t.value)).join(c.mode==="any"?" 或 ":" 且 ")+" · 优先级 "+c.priority;
 }
 return {terms,labels,matches,validate,clashes,describe};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=approvalConditions;
