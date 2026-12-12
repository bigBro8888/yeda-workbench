"use strict";
const portalAdmin=(()=>{
 const action=(text,key,value="",style="link")=>btn(text,"pa-"+key,value,style);
 const records=()=>["自管基金","参股基金","直投项目管理"].flatMap(kind=>db[kind].map(r=>({kind,r})));
 let config,who;
 const check=(name,value,label)=>'<label class="in-target"><input type="checkbox" name="'+name+'" value="'+esc(value)+'">'+esc(label)+'</label>';
 async function open(name){
  const res=await teamRequest("access",{action:"list",user:name});
  who=name;config=res;
  modal("授权查阅 · "+name,'<p>该账号仅能看到已授权内容。每条授权独立生效，展示当前档案值。撤销不影响已经下载的副本。</p>'+table(["档案","字段","附件数","投资人","签发报告数","操作"],config.grants.map(g=>[esc(g.title),esc(g.fields.join("、")||"—"),g.files.length,esc(g.person?(g.person+(g.ledger===false?" · 无实时流水":" · 含实时对账")):"—"),g.reports?.length||0,action("撤销","revoke",g.key)]))+'<label>选择档案<select id="pa-item"><option value="">请选择</option>'+records().map(({kind,r})=>'<option value="'+esc(JSON.stringify([kind,r.id]))+'">'+esc(kind+" · "+(r.基金名称||r.项目名称))+'</option>').join("")+'</select></label><div id="pa-body"></div>');
 }
 document.addEventListener("change",e=>{
  if(e.target.name==="lp"&&e.target.closest("#pa-body")){
   const [,target]=JSON.parse($("#pa-item").value);
   const investor=db.notes[target]?.["认缴/实缴信息"]?.find(p=>p.id===e.target.value);
   const list=config.reports.filter(r=>r.fund===target&&r.subject===investor?.id&&r.person===investor?.投资人名称);
   $("#pa-reports").innerHTML=investor?check("ledger","1","实时出资明细及本人已核销流水")+'<h3>已签发个人报告 · 仅授权勾选的版本</h3>'+ (list.map(r=>check("reports",r.id,r.title+" · "+r.reviewed+" · "+r.digest.slice(0,10))).join("")||"暂无已签发版本"):"";
   return;
  }
  if(e.target.id!=="pa-item")return;
  const area=$("#pa-body");area.innerHTML="";if(!e.target.value)return;
  const [kind,id]=JSON.parse(e.target.value),n=db.notes[id]||{},project=kind==="直投项目管理";
  area.innerHTML='<h3>基础字段</h3><div class="in-list">'+config.fields[project?kind:"基金"].map(k=>check("fields",k,k)).join("")+'</div><h3>授权附件</h3><div class="in-list">'+((n.文档资料||[]).map(x=>check("files",x.id,x.文件名称)).join("")||"暂无附件")+'</div>'+(!project?'<label>选择投资人 · 对账与报告分别授权<select name="lp"><option value="">不授权</option>'+(n["认缴/实缴信息"]||[]).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.投资人名称)+" · "+esc(x.id)+'</option>').join("")+'</select></label><div class="in-list" id="pa-reports"></div>':"")+action("新增授权","grant","","primary");
 });
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="pa-"]');if(!el||el.disabled)return;
  el.disabled=true;
  try{
   const {a,v}=el.dataset;
   if(a==="pa-open")return await open(v);
   if(a==="pa-revoke"){
    if(!confirm("撤销该项授权？"))return;
    await teamRequest("access",{user:who,action:"revoke",key:v});
   }else if(a==="pa-grant"){
    const [kind,target]=JSON.parse($("#pa-item").value),form=new FormData(el.form);
    await teamRequest("access",{user:who,action:"grant",kind,target,revision:team.revision,fields:form.getAll("fields"),files:form.getAll("files"),ledger:form.has("ledger"),reports:form.getAll("reports"),lp:form.get("lp")||""});
   }
   await open(who);
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {action};
})();
