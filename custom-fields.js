"use strict";
const customFields=(()=>{
 const kinds=["自管基金","参股基金","直投项目管理"],types=["文本","单选","数值","日期"];
 const defs=(d,kind,disabled=false)=>(d.settings.customFields||[]).filter(f=>f.kind===kind&&(disabled||f.active));
 const label=k=>k.startsWith("cf_")?(db.settings.customFields||[]).find(f=>f.key===k)?.label||"扩展字段":k;
 function configure(d,b,user,today,id){
  if(user.role!=="管理员")throw Error("仅管理员可配置字段");
  const fields=d.settings.customFields??=[];
  const row=fields.find(f=>f.key===b.key);
  if(b.key&&!row)throw Error("字段已变化");
  const kind=row?.kind||b.kind,type=row?.type||b.type;
  if(!kinds.includes(kind)||!types.includes(type))throw Error("请选择业务档案和字段类型");
  const branches=row?(d.settings.approvalRoutes||[]).filter(r=>r.enabled&&r.module===kind&&r.branch).flatMap(r=>r.branch.terms||[r.branch]).filter(t=>t.key===row.key):[];
  if(b.action==="fieldToggle"){
   if(row?.active&&branches.length)throw Error("启用中的审批路径正在引用此字段，请先调整路径");
   if(!row)throw Error("未找到字段");
   row.active=!row.active;row.updated=today;row.author=user.name;
   return;
  }
  const name=typeof b.label==="string"?b.label.trim():"";
  if(!name||name.length>32||/^[=+\-@]|[\r\n\t]/.test(name))throw Error("字段名称须为 1 至 32 个字符，不能以公式符号开头");
  if(!row&&defs(d,kind,true).length>=80)throw Error("每类档案最多可配置 80 个字段");
  if(defs(d,kind,true).some(f=>f!==row&&f.label.normalize("NFKC")===name.normalize("NFKC")))throw Error("该档案已有同名自定义字段");
  const choices=type==="单选"&&typeof b.choices==="string"?b.choices.split(/\r?\n/).map(s=>s.trim()).filter(Boolean):[];
  if(type==="单选"&&(!choices.length||choices.length>60||choices.some(s=>s.length>64)||new Set(choices).size!==choices.length))throw Error("请填写 1 至 60 个不重复选项，每项最多 64 字");
  if(row&&type==="单选"&&d[kind].some(r=>r[row.key]&&!choices.includes(r[row.key])))throw Error("已使用的选项不可移除，请先更新对应档案");
  if(type==="单选"&&branches.some(t=>!choices.includes(t.value)))throw Error("审批分支正在引用此选项，请先调整路径");
  const cfg={kind,type,label:name,choices,required:b.required===true,updated:today,author:user.name};
  if(row)Object.assign(row,cfg);else fields.push({...cfg,key:"cf_"+id,active:true});
 }
 function stageDefs(d,kind,stage,all=false){
  return (d.settings.stageForms||[]).filter(f=>f.kind===kind&&f.stage===stage&&(all||f.active));
 }
 function stageConfigure(d,b,user,today,id){
  if(user.role!=="管理员")throw Error("仅管理员可配置阶段表单");
  const {kind,stage}=b;
  if(!kinds.includes(kind)||!d.settings.customStages?.[kind]?.some(s=>s.name===stage))throw Error("请选择已创建的自定义阶段");
  const fields=stageDefs(d,kind,stage,true);
  const list=d[kind].flatMap(r=>d.notes[r.id]?.[stage]||[]);
  const schema={settings:{customFields:fields,approvalRoutes:d.settings.approvalRoutes},[kind]:list};
  const fieldName=String(b.label).trim().normalize("NFKC");
  if(b.action==="stageFieldSave"&&(/^sf_/i.test(fieldName)||["投资人编号","分配方案","事项名称","状态","填写人","填写时间","备注","id","files","__proto__","constructor","prototype"].includes(fieldName)))throw Error("名称与基础字段冲突");
  configure(schema,{...b,action:b.action==="stageFieldSave"?"fieldSave":"fieldToggle"},user,today,id);
  if(!b.key){
   const f=fields.at(-1);
   f.stage=stage;f.key="sf_"+id;
   (d.settings.stageForms??=[]).push(f);
  }
 }
 function validate(d,kind,v,list=defs(d,kind)){
  for(const f of list){
   const s=String(v[f.key]??"").trim();
   if(!s&&f.required)throw Error("请填写"+f.label);
   if(s&&(s.length>500||f.type==="单选"&&!f.choices.includes(s)||f.type==="数值"&&!/^-?\d{1,14}(\.\d{1,6})?$/.test(s)||f.type==="日期"&&(!/^20\d\d-\d\d-\d\d$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)))throw Error("请核对"+f.label+"的格式");
   v[f.key]=s;
  }
 }
 const can=()=>!team||team.user.role==="管理员";
 const act=(s,a,k="",style="link")=>btn(s,"cf-"+a,k,style);
 function screen(){
  const list=db.settings.customFields||[];
  return panel('<div class="bar"><h2>档案字段配置</h2>'+(can()?act("新增字段","add","","primary"):"")+'</div><p class="pp-muted">字段用于基金和项目的录入、详情、条件筛选与列表。必填规则在新建或编辑档案时生效。停用保留历史值，重新启用后恢复显示。</p>'+
   (list.length?table(["适用档案","字段名称","类型","规则","已填 / 总数","状态","操作"],list.map(f=>{
    const rows=db[f.kind],n=rows.filter(r=>String(r[f.key]??"").trim()).length;
    return [f.kind,esc(f.label),f.type,f.required?"必填":"选填",n+" / "+rows.length,f.active?"启用":"停用",can()?act("编辑","edit",f.key)+"　"+act(f.active?"停用":"启用","toggle",f.key):"—"];
   })):""));
 }
 const options=(list,value)=>list.map(s=>'<option '+(s===value?"selected":"")+'>'+esc(s)+'</option>').join("");
 function formPanel(kind,stage){
  const list=stageDefs(db,kind,stage,true);
  const action=(title,op,key="",style="link")=>act(title,op,JSON.stringify([kind,stage,key]),style);
  modal(stage+" · 阶段表单",'<p>'+esc(kind)+' · 基础字段包括事项名称、状态、填写人、填写时间和备注。新字段仅在本阶段生效。</p>'+
   action("添加字段","stageAdd","","primary")+(list.length?table(["字段","类型","要求","状态","操作"],list.map(f=>[esc(f.label),f.type,f.required?"必填":"选填",f.active?"启用":"停用",action("编辑","stageEdit",f.key)+action(f.active?"停用":"启用","stageToggle",f.key)])):"")+
   '<h3>录入预览</h3><div class="fields">'+inputs(kind,{},false,stageDefs(db,kind,stage))+'</div>');
 }
 function editor(f,context){
  const fixed=f?" disabled":"";
  modal(f?"编辑档案字段":"新增档案字段",'<div class="dd-fields">'+(context?'<p>'+esc(context[0]+" · "+context[1])+'</p>':'<label>适用档案<select name="kind"'+fixed+'>'+options(kinds,f?.kind)+'</select></label>')+'<label>字段名称<input name="label" required maxlength="32" value="'+esc(f?.label||"")+'"></label><label>字段类型<select name="type"'+fixed+'>'+options(types,f?.type)+'</select></label><label id="cf-options">单选选项 · 每行一项<textarea name="choices">'+esc(f?.choices.join("\n")||"")+'</textarea></label><label>录入要求<select name="rule">'+options(["选填","必填"],f?.required?"必填":"选填")+'</select></label><p class="pp-muted">保存后适用档案和类型固定。改名保留已录入值，单选字段不能删除已使用选项。</p>'+act("保存字段",context?"stageSave":"save",context?JSON.stringify(context):f?.key||"","primary")+'</div>');
  const type=$("#dialogForm").elements.namedItem("type");
  type.onchange=()=>{$("#cf-options").style.display=type.value==="单选"?"grid":"none"};
  type.onchange();
 }
 function inputs(kind,r,filter=false,list=defs(db,kind),heading=true){
  if(!list.length)return "";
  return (filter||!heading?"":'<h3 style="grid-column:1/-1">自定义字段</h3>')+list.map(f=>{
   const value=filter?facets[f.key]:r[f.key];
   const attrs=' name="'+(filter?"facet-":"")+esc(f.key)+'"'+(!filter&&f.required?" required":"");
   const control=f.type==="单选"?'<select'+attrs+'><option value="">'+(filter?"不限":"请选择")+'</option>'+options(f.choices,value)+'</select>':
    '<input'+attrs+' type="'+({文本:"text",数值:"number",日期:"date"})[f.type]+'" '+(f.type==="数值"?'step="0.000001"':f.type==="日期"?'min="2000-01-01" max="2099-12-31"':'maxlength="500"')+' value="'+esc(value??"")+'">';
   return '<label>'+esc(f.label)+(!filter&&f.required?" *":"")+control+'</label>';
  }).join("");
 }
 function detail(kind,r){
  const list=defs(db,kind);
  if(!list.length)return "";
  return '<details open class="rv-block"><summary><strong>自定义字段</strong></summary><dl class="rv-fields">'+list.map(f=>'<div><dt>'+esc(f.label)+'</dt><dd>'+esc(r[f.key]||"—")+'</dd></div>').join("")+'</dl></details>';
 }
 function match(r,k,v){
  const f=defs(db,page).find(x=>x.key===k);
  if(!f||!v)return true;
  const s=r[k]??"";
  return f.type==="文本"?s.includes(v):f.type==="数值"?s!==""&&+s===+v:s===v;
 }
 if(typeof document!=="undefined")document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="cf-"]');if(!el||!can())return;
  const op=el.dataset.a.slice(3),key=el.dataset.v;
  try{
   if(op.startsWith("stage")){
    const context=JSON.parse(key),[kind,stage,field]=context;
    const f=stageDefs(db,kind,stage,true).find(x=>x.key===field);
    if(op==="stageAdd"||op==="stageEdit")return editor(f,context);
    if(op==="stageToggle"&&!confirm("切换阶段字段启用状态？原有记录保留。"))return;
    if(op==="stageSave"&&!el.form.reportValidity())return;
    const raw=op==="stageSave"?Object.fromEntries(new FormData(el.form)):{};
    const body={...raw,kind,stage,key:field,required:raw.rule==="必填",action:op==="stageSave"?"stageFieldSave":"stageFieldToggle"};
    el.disabled=true;
    if(team)await sharedSave("intake",body);
    else{
     const copy=structuredClone(db);
     stageConfigure(copy,body,{name:actor(),role:"管理员"},day(),uid());
     localStorage.setItem(storage,JSON.stringify(copy));db=copy;
    }
    render();formPanel(kind,stage);return;
   }
   if(op==="add"||op==="edit")return editor((db.settings.customFields||[]).find(f=>f.key===key));
   if(op==="toggle"&&!confirm("切换字段启用状态？原有数据保留。"))return;
   if(op==="save"&&!el.form.reportValidity())return;
   el.disabled=true;
   const raw=op==="save"?Object.fromEntries(new FormData(el.form)):{};
   const body={...raw,key,required:raw.rule==="必填",action:op==="save"?"fieldSave":"fieldToggle"};
   if(team)await sharedSave("intake",body);
   else{
    const copy=structuredClone(db);
    configure(copy,body,{name:actor(),role:"管理员"},day(),uid());
    localStorage.setItem(storage,JSON.stringify(copy));db=copy;
   }
   $("#modal").close();render();notice("字段配置已更新");
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 function stageValues(kind,stage,row,history=false){
  const values={...row};
  for(const f of stageDefs(db,kind,stage,true)){
   if((f.active||history)&&Object.hasOwn(row,f.key))values[f.label]=row[f.key];
   delete values[f.key];
  }
  return values;
 }
 return {stageDefs,stageValues,formPanel,stageConfigure,configure,validate,defs,label,screen,inputs,detail,match};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=customFields;
