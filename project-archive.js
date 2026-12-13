"use strict";
const projectArchive=(()=>{
 const sections=["投后会议","公司三会","项目跟进","重大风险事项","一般事项","退出计划","讨论与交办"];
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const docs=(d,p)=>d.notes[p]?.文档资料||[];
 const active=(d,p)=>(d.settings.archiveLinks||[]).filter(x=>x.project===p&&!x.removed);
 const same=(a,b)=>a.section===b.section&&a.entry===b.entry;
 const key=x=>JSON.stringify([x.section,x.entry]);
 function entries(d,p){
  return sections.flatMap(section=>{
   const rows=section==="讨论与交办"?(d.settings.collaboration||[]).filter(x=>x.kind==="直投项目管理"&&x.target===p&&!x.signal):d.notes[p]?.[section]||[];
   return rows.filter(x=>x.id).map(row=>({
    section,entry:row.id,row,date:row.会议时间||row.事项日期||row.跟进日期||row.发生日期||row.预计退出日期||row.date||row.填写时间||"",
    title:row.会议名称||row.事项标题||row.事项名称||row.风险内容||row.拟退出方式||row.text||section
   }));
  });
 }
 function apply(d,b,user,today,id){
  const p=b.project;
  check(["经办人","管理员"].includes(user.role),"仅经办人或管理员可调整引用");
  check(p&&d.直投项目管理.some(x=>x.id===p),"项目不可用");
  const n=d.notes[p],links=d.settings.archiveLinks??=[];
  check(n,"项目尚无可引用记录");
  const log=text=>(n.变更记录??=[]).unshift({填写时间:today,填写人:user.name,操作:text});
  if(b.action==="archiveUnlink"){
   const x=active(d,p).find(x=>x.id===b.id);
   check(x,"引用已解除或不在当前项目");
   Object.assign(x,{removed:today,removedBy:user.name});
   log("解除引用 · "+x.section+" · "+x.title+" · "+x.name);
   return;
  }
  check(b.action==="archiveLink"&&Array.isArray(b.refs)&&b.refs.length>0&&b.refs.length<=200,"请选择 1 至 200 条引用");
  if(b.upload){
   const {id:file,name,category}=b.upload;
   check(typeof file==="string"&&/^[a-f0-9-]{36}$/.test(file)&&typeof name==="string"&&name.trim()&&name.length<=255,"请检查上传文件");
   check(["会议纪要","跟进材料","风险底稿","业务附件"].includes(category),"请选择文件类别");
   check(!Object.values(d.notes).some(x=>x.文档资料?.some(r=>r.id===file))&&b.refs.every(x=>x.file===file),"原件已归档，请直接引用");
   (n.文档资料??=[]).unshift({id:file,文件名称:name,类别:category,附件类型:name.includes(".")?name.split(".").at(-1).toUpperCase():"其他",上传人:user.name,上传时间:today});
  }
  const source=entries(d,p),existing=active(d,p);
  for(const [i,ref] of b.refs.entries()){
   const matches=source.filter(x=>same(ref,x));
   check(matches.length===1,"业务已变更或不属于当前项目");
   const row=matches[0],file=ref.file;
   check(typeof file==="string","文件编号无效");
   const found=docs(d,p).filter(x=>x.id===file);
   check(file&&found.length===1&&!Object.entries(d.notes).some(([k,n])=>k!==p&&n.文档资料?.some(x=>x.id===file)),"请选择本项目独立归档的原件");
   check(!existing.some(x=>x.file===file&&same(x,row)),"该记录已引用此原件");
   const link={id:id+"-"+i,project:p,section:row.section,entry:row.entry,title:row.title,file,name:found[0].文件名称,author:user.name,created:today};
   existing.push(link);links.unshift(link);
   log("引用原件 · "+row.section+" · "+row.title+" · "+link.name);
  }
 }
 return {apply,active,entries,sections,same,docs,key};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=projectArchive;
