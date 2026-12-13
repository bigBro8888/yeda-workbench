"use strict";
// A round owns its own dossier. Never append these records to the team workspace.
const opportunityCore=(()=>{
 const parser=typeof module!=="undefined"&&module.exports?require("./committee.js"):committee;
 const clean=s=>String(s||"").normalize("NFKC").toUpperCase().replace(/[\s·()，,。_-]/g,"");
 const same=(a,b)=>clean(a.company)===clean(b.company)&&clean(a.round).replace(/轮$/,"")===clean(b.round).replace(/轮$/,"");
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 function text(s,n=120){
  check(typeof s==="string"&&s.trim()&&s.trim().length<=n,"请完整填写内容，每项最多 "+n+" 字");return s.trim()
 }
 function extract(pages,unit="页"){
  check(Array.isArray(pages)&&pages.length&&pages.length<=800,"请提供 1 至 800 页的材料");
  const fields={};
  pages.forEach((s,i)=>{
   check(typeof s==="string","原文格式有误");
   for(const line of s.split(/[\n\r;；]/)){
    const excerpt=line.trim();
    for(const [k,v] of Object.entries(parser.parse(excerpt))){
     if(!v)continue;
     const entries=fields[k]??=[];
     if(entries.some(t=>t.value===v))continue;
     check(entries.length<15,"同一字段出现过多不同值，请核对源文件");
     entries.push({value:v,number:i+1,unit,excerpt:excerpt.slice(0,320)})
    }
   }
  });
  check(Object.keys(fields).length,"未识别到字段。请检查“字段名：内容”的格式及金额单位。");
  return fields
 }
 function differences(r,index){
  const v=r.versions[index],prior=r.versions[index-1],keys=new Set([...Object.keys(prior?.fields||{}),...Object.keys(v.fields)]);
  return [...keys].map(key=>{
   const before=prior?.fields[key]||[],after=v.fields[key]||[];
   const status=!after.length?"本版缺失":after.length>1?"多值待核":!before.length?"新增":before.length===1&&before[0].value===after[0].value?"一致":"变更";
   return {key,before,after,status}
  })
 }
 function apply(items,b,user,date,id){
  const who=user.name,writer=["管理员","经办人"].includes(user.role);
  const event={date,by:who};
  const members=()=>{
   check(Array.isArray(b.members)&&b.members.length<=100&&b.members.every(v=>user.people.includes(v)),"请核对授权成员");
   return [...new Set([who,...b.members])]
  };
  if(b.action==="create"){
   check(writer,"无新建权限");
   const r={id,company:text(b.company),round:text(b.round,40),owner:who,members:members(),summary:text(b.summary,600),versions:[],confirmed:{},log:[],rev:1,date};
   check(clean(r.company)&&clean(r.round).replace(/轮$/,""),"请核对主体和轮次");
   check(!items.some(x=>same(x,r)),"你可见的机会中已有该企业同一轮次");
   r.log.push({...event,title:"建立机会",detail:r.members.join("、")});items.unshift(r);return r
  }
  const r=items.find(x=>x.id===b.id);
  check(r&&r.members.includes(who),"该机会不可访问");
  check(r.rev===b.rev,"记录已更新，请刷新后重试");
  if(b.action==="access"){
   check(writer&&r.owner===who,"仅项目经理可调整授权");
   r.members=members();r.log.push({...event,title:"更新授权",detail:r.members.join("、")})
  }else if(b.action==="upload"){
   check(writer&&!r.released,"当前不可提交新版本");
   check(!r.versions.length||r.versions.at(-1).review,"请先确认上一版字段");
   check(/^[a-f0-9]{64}$/.test(b.hash)&&!r.versions.some(x=>x.hash===b.hash),"该文件已登记，请选择不同版本");
   const fields=extract(b.pages,b.unit==="段"?"段":"页");
   const v={...event,id,seq:r.versions.length+1,name:text(b.name,240),hash:b.hash,fields};
   r.versions.push(v);r.log.push({...event,title:"提交 V"+v.seq,detail:v.name})
  }else if(b.action==="confirm"){
   check(writer&&r.owner===who,"仅项目经理可确认差异");
   const v=r.versions.at(-1);
   check(v&&v.id===b.version&&!v.review,"请核对版本，已确认的版本不可修改");
   const choices={},result={...r.confirmed};
   for(const {key,after} of differences(r,r.versions.length-1)){
    const choice=b.choices?.[key];
    check(choice==="keep"||Number.isInteger(choice)&&after[choice],"请逐项确认 "+key);
    if(choice!=="keep"){
     const source=after[choice];
     if(key==="企业全称")check(clean(source.value)===clean(r.company),"企业全称不同，请保留原主体并核实文件");
     if(key==="投资轮次")check(same(r,{company:r.company,round:source.value}),"融资轮次不同，请单独登记机会");
     result[key]={...source,seq:v.seq}
    }
    choices[key]=choice
   }
   v.review={...event,choices,comment:text(b.comment,800),result};r.confirmed=result;
   r.log.push({...event,title:"确认 V"+v.seq,detail:v.review.comment})
  }else if(b.action==="release"){
   check(writer&&who===r.owner&&b.consent===true,"须由项目经理确认披露范围");
   check(!r.released&&r.versions.at(-1)?.review,"仅已核对且未转储备的机会可办理");
   r.released={...event,resource:id,short:text(b.short,50),reason:text(b.reason,500)};
   r.log.push({...event,title:"转入共享储备",detail:r.released.reason})
  }else throw Error("不支持该操作");
  r.rev++;return r
 }
 function resource(r){
  const x=r.released;
  return {id:x.resource,企业全称:r.company,企业简称:x.short,投资轮次:r.round,录入人:x.by,录入时间:x.date,是否已入库:"否"}
 }
 return {apply,extract,differences,resource}
})();
if(typeof module!=="undefined"&&module.exports)module.exports=opportunityCore;
