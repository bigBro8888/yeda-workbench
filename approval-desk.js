"use strict";
const approvalDesk=(()=>{
 const modules=["自管基金","参股基金","直投项目管理"];
 const common="协议签订 用印管理 公司三会 委派人员 退出计划 退出决策".split(" ");
 const sections=m=>[...flowOrder(m),...common,...(m===modules[2]?[...projectStages,"一般事项","重大风险事项"]:["基金立项","尽职调查","风控预审","基金投决","国资备案","项目交割","重要事项决策","缴款通知","注资缴款","基金分配","基金管理费"])].filter((x,i,a)=>a.indexOf(x)===i);
 const money={"缴款通知":"本期应缴金额（万元）","基金管理费":"本期应付管理费（万元）","基金分配":"本期分配总金额（万元）","注资缴款":"付款金额（万元）"};
 const rules=()=>db.settings.approvalRoutes||[];
 const button=(text,a,id="",cls="link")=>btn(text,"ap-"+a,id,cls);
 const canEdit=()=>!team||team.user.role==="管理员";
 const mode=n=>n.mode==="all"?"会签":"或签";
 const path=r=>r.nodes.map((n,i)=>esc((i+1)+". "+mode(n)+" · "+n.members.join("、"))).join(" → ");
 const prerequisites=(m,s)=>{
  const stages=flowOrder(m);
  return stages.includes(s)?stages.slice(0,stages.indexOf(s)):stages;
 };
 function branchFields(m,section){
  const fields=m===modules[2]?["清科行业","运营主体所在地","投资方式","投资轮次","项目经理","所属部门"]:["基金类型","基金级别","所属公司","所属部门","基金经理"];
  const numbers=m===modules[2]?["拟投资金额","累计出资金额","投前估值","投后估值"]:["基金认缴规模","基金实缴规模","已投资金额","返投目标金额（万元）"];
  return [...fields,"管理平台","出资主体"].map(key=>({key,label:key})).concat(numbers.map(key=>({key,label:key,type:"数值"})),customFields.defs(db,m).filter(f=>["单选","文本","数值"].includes(f.type)).map(f=>({...f,label:customFields.display(f)})),
   customFields.stageDefs(db,m,section).filter(f=>["单选","文本","数值"].includes(f.type)).map(f=>({...f,label:"本次填报 · "+customFields.display(f)})));
 }
 function condition(r){
  if(!r.branch)return "通用路径";
  const fields=branchFields(r.module,r.section);
  return approvalConditions.describe({...r.branch,terms:approvalConditions.terms(r.branch).map(t=>({...t,label:fields.find(f=>f.key===t.key)?.label||t.label}))});
 }
 function basis(r){
  if(!r?.observed)return "";
  const snapshot=Object.values(r.observed).map(x=>x.label+" = "+(x.value||"未填")).join("，");
  return '<p>命中依据 · '+esc(snapshot)+'<br>适用路径 · '+esc(approvalConditions.describe(r.branch))+(money[r.section]?" · "+esc(r.minimum)+" 万元起":"")+'</p>';
 }
 let rowNo=0;
 function addTerm(t={}){
  const m=$("#ap-module").value,fields=branchFields(m,$("#ap-section").value),index=++rowNo,box=$("#ap-terms");
  if(box.children.length>=8)throw Error("每条分支最多 8 项条件");
  const row=document.createElement("div");row.className="ap-term";
  const retired=t.key&&!fields.some(f=>f.key===t.key);
  row.innerHTML='<label>条件字段<select class="ap-field"><option value="">请选择</option>'+fields.map(f=>'<option value="'+esc(f.key)+'" '+(t.key===f.key?"selected":"")+'>'+esc(f.label)+(f.kind?"（自定义）":f.type==="数值"&&!f.label.includes("万元")?"（万元）":"")+'</option>').join("")+(retired?'<option selected disabled value="!">原字段已停用</option>':"")+'</select></label><div class="ap-test"></div>'+button("移除条件","dropTerm");
  box.append(row);
  const selector=row.querySelector("select"),test=row.querySelector(".ap-test");
  function refresh(term={}){
   const f=fields.find(x=>x.key===selector.value);
   if(!f){test.innerHTML="";return}
   const records=f.stage?db[m].flatMap(x=>db.notes[x.id]?.[f.stage]||[]):db[m];
   const values=f.type==="数值"?[]:[...new Set(records.map(x=>String(x[f.key]??"").trim()).filter(Boolean))];
   const val=esc(term.value||"");
   test.innerHTML=f.type==="数值"?'<label>比较方式<select class="ap-op">'+Object.entries(approvalConditions.labels).map(([k,v])=>'<option value="'+k+'" '+(term.op===k?"selected":"")+'>'+v+'</option>').join("")+'</select></label><label>数值或下限<input class="ap-val" inputmode="decimal" value="'+val+'"></label><label class="ap-upper">上限<input inputmode="decimal" value="'+esc(term.upper||"")+'"></label>':
    '<label>等于'+(f.type==="单选"?'<select class="ap-val"><option value="">请选择</option>'+options(f.choices,term.value)+'</select>':'<input class="ap-val" maxlength="120" list="ap-values-'+index+'" value="'+val+'"><datalist id="ap-values-'+index+'">'+options(values)+'</datalist>')+'</label>';
   const op=test.querySelector(".ap-op");
   if(op){op.onchange=()=>test.querySelector(".ap-upper").hidden=op.value!=="range";op.onchange()}
  }
  selector.onchange=()=>refresh();refresh(t);
 }
 function branchEditor(r={}){
  const c=r.branch;
  $("#ap-branch").innerHTML='<h3>条件分支</h3><div class="in-fields"><label>组合方式<select id="ap-mode"><option value="default">通用路径</option><option value="all">全部满足</option><option value="any">任一满足</option></select></label><label>优先级（1 至 99）<input type="number" min="1" max="99" id="ap-priority" value="'+(c?.priority||10)+'"></label></div><div id="ap-editor"><div id="ap-terms"></div>'+button("添加条件","addTerm")+'<p>同档先匹配优先级较大的规则。每个字段选择一次，数值区间包含两端。缺少判断所需的字段时暂停提交。</p></div>';
  const mode=$("#ap-mode");
  mode.value=c?c.mode||"all":"default";
  if(c)approvalConditions.terms(c).forEach(addTerm);
  mode.onchange=()=>{
   $("#ap-priority").disabled=$("#ap-editor").hidden=mode.value==="default";
   if(mode.value!=="default"&&!$("#ap-terms").children.length)addTerm();
  };
  mode.onchange();
 }
 function readBranch(){
  const mode=$("#ap-mode").value;
  if(mode==="default")return null;
  const terms=Array.from($("#ap-terms").children,row=>({key:row.querySelector(".ap-field").value,op:row.querySelector(".ap-op")?.value||"eq",value:row.querySelector(".ap-val")?.value.trim(),upper:row.querySelector(".ap-upper input")?.value.trim()}));
  return approvalConditions.validate({mode,terms,priority:+$("#ap-priority").value},branchFields($("#ap-module").value,$("#ap-section").value));
 }
 function gates(r={}){
  const m=$("#ap-module").value,s=$("#ap-section").value;
  const prior=prerequisites(m,s),project=m===modules[2];
  const scopes=project?["项目投前管理","项目投后管理","公共模块"]:[m+"管理","公共模块"];
  const docs=[...new Set([...(project?["项目概况","投资流程","投后管理"]:docDefaultCategories),
   ...db.文件分类配置.filter(x=>scopes.includes(x.所属模块)||scopes.includes(x.上级分类)).map(x=>x.分类名称),
   ...db[m].flatMap(x=>(db.notes[x.id]?.文档资料||[]).map(y=>y.类别)),...(r.documents||[])].filter(Boolean))];
  const checks=(list,k)=>list.map(x=>'<label><input type="checkbox" name="'+k+'" value="'+esc(x)+'" '+(r[k]?.includes(x)?"checked":"")+'>'+esc(x)+'</label>').join("");
  $("#ap-gates").innerHTML='<h3>提交前检查</h3><p>仅检查当前档案。每个勾选的阶段至少有一条已通过记录，每类材料提交时选择一份原件。</p>'+
   (prior.length?'<b>前置审批</b><div class="in-fields">'+checks(prior,"prior")+'</div>':"")+
   (project&&flowOrder().includes(s)&&prior.length?'<label><input type="checkbox" id="ap-auto" value="'+esc(prior.at(-1))+'" '+(r.advanceFrom===prior.at(-1)?"checked":"")+'> 最终通过后更新项目状态 · '+esc(prior.at(-1))+' → '+esc(s)+'</label><p>开启后仅允许处于起始阶段的项目提交。仅更新档案，不执行付款、签约或退出交易。</p>':"")+
   '<b>必备材料分类</b><div class="in-fields">'+checks(docs,"documents")+'</div>';
 }
 const extras=m=>db.settings.customStages?.[m]||[];
 function stageForm(){
  const project=selectedModule===modules[2],order=flowOrder(selectedModule);
  modal("新增投资阶段 · "+selectedModule,'<div class="in-fields"><label>阶段名称<input id="ap-stage-name" maxlength="24" placeholder="例如法务复核"></label><label>插入位置<select id="ap-after"><option value="">作为第一阶段</option>'+order.map(x=>'<option value="'+esc(x)+'" '+(x===order.at(-1)?"selected":"")+'>'+esc(x)+"之后"+'</option>').join("")+'</select></label>'+
   (project?'<label>阶段归属<select id="ap-phase"><option>投前</option><option>在管投后</option></select></label>':"")+'</div><p>名称需 2 至 24 字，以汉字或字母开头。新增后可配置审批路径、前置条件和材料。'+(project?"在管投后项目继续纳入风险监测。":"")+'已有事项、项目或规则引用的阶段不能移除。</p>'+button("保存阶段","createStage","","primary"));
 }
 async function changeStage(remove,name){
  const m=selectedModule,saved=extras(m),order=[...flowOrder(m)];
  const used=r=>r.section===name||r.prior?.includes(name)||r.advanceFrom===name;
  const phase=$("#ap-phase")?.value||"基金",after=$("#ap-after")?.value||"";
  const reserved=[...projectStages,...detailGroups.投资流程,...Object.keys(detailGroups),...Object.keys(projectPostGroups),...Object.keys(subFields),"项目概况","已终止","未填写","daily","prototype"];
  if(!/^[一-鿿A-Za-z][一-鿿A-Za-z0-9（）()·-]{1,23}$/.test(name)||reserved.includes(name)||name in Object.prototype)throw Error("请填写有效名称，不能与系统业务重名");
  if(db[m].some(x=>db.notes[x.id]?.[name]?.length||[x.项目状态,x.终止前状态].includes(name))||(db.notes.daily||[]).some(t=>t.module===m&&(t.sub===name||used(t.route||{}))))throw Error("该阶段已有事项、项目或审批历史引用");
  if(remove){
   if(customFields.stageDefs(db,m,name,true).length)throw Error("该阶段已配置专属表单，不能移除");
   if(!saved.some(t=>t.name===name))throw Error("仅可移除自定义阶段");
   if(rules().some(r=>r.module===m&&used(r)))throw Error("已有审批路径引用此阶段");
   order.splice(order.indexOf(name),1);
  }else{
   if(saved.length>=20||order.includes(name))throw Error("阶段重复或超过 20 个自定义阶段");
   order.splice(order.indexOf(after)+1,0,name);
  }
  for(const rule of rules().filter(r=>r.enabled&&r.module===m)){
   const error=conflicts(order,rule);
   if(error)throw Error(error+"，请先调整审批路径");
  }
  if(remove&&!confirm("移除未使用阶段「"+name+"」？"))return;
  if(team)await sharedSave("approval-route",{action:remove?"removeStage":"addStage",module:m,name,phase,after});
  else{
   const next=structuredClone(db);
   (next.settings.stageOrders??={})[m]=order;
   (next.settings.customStages??={})[m]=remove?saved.filter(t=>t.name!==name):[...saved,{name,phase}];
   localStorage.setItem(storage,JSON.stringify(next));db=next;
  }
  $("#modal").close();render();notice(remove?"已移除未使用阶段":"已新增阶段 · "+name);
 }
 let selectedModule=modules[0];
 function diagram(){
  const stages=prerequisites(selectedModule,""),list=rules().filter(r=>r.module===selectedModule&&r.enabled);
  const cards=stages.map((s,i)=>{
   const routes=list.filter(x=>x.section===s),r=routes[0],tasks=(db.notes.daily||[]).filter(t=>t.module===selectedModule&&t.sub===s&&t.stage==="审批中");
   const label=routes.length>1?routes.length+" 条路径":r?r.nodes.length+" 级审批":db.settings[(selectedModule===modules[2]?"直投项目":selectedModule)+"开启审批流程"]==="否"?"默认免审批":"默认审批";
   const custom=extras(selectedModule).find(t=>t.name===s);
   const old=rules().find(x=>x.module===selectedModule&&x.section===s);
   return '<div class="ap-stage"><small>'+String(i+1).padStart(2,"0")+'　'+label+'</small><strong>'+esc(s)+'</strong>'+(custom?'<span>自定义 · '+esc(custom.phase)+'</span>':"")+'<span>'+ (routes.length>1?"按档案条件分支":(r?.prior?.length||0)+" 项前置 · "+(r?.documents?.length||0)+" 类材料")+'</span><span>'+tasks.length+' 项审批中</span>'+(routes.some(x=>x.advanceFrom)?'<span>通过后更新阶段</span>':'')+
    (canEdit()?button(routes.length>1?"查看分支":old?(old.enabled?"编辑规则":"修改已停用规则"):"配置规则","stage",s):"")+(custom&&canEdit()?button("阶段表单","form",s)+button("移除阶段","removeStage",s):"")+'</div>';
  });
  return '<div class="bar"><h3>投资流程</h3><select aria-label="流程模块" id="ap-flow">'+options(modules,selectedModule)+'</select>'+(canEdit()?button("调整阶段顺序","order","", "link")+button("新增阶段","addStage","","primary"):"")+'</div><p>按业务顺序查看各阶段。仅勾选的前置审批会限制提交。直投项目可逐阶段开启审批通过后更新状态。</p><div class="ap-track">'+cards.join("")+'</div>';
 }
 function versions(id){
  const current=rules().find(r=>r.id===id);
  if(!current)throw Error("未找到审批路径");
  const list=[current,...(db.settings.routeHistory||[]).filter(r=>r.id===id)];
  const detail=list.map(r=>{
   const active=(db.notes.daily||[]).filter(t=>t.type==="我的待办"&&t.route?.id===id&&(t.route.version||1)===(r.version||1));
   return '<section class="cf-record"><h3>V'+(r.version||1)+' · '+esc(r.section)+' · '+(r.enabled?"启用":"停用")+(r===current?"（当前）":"")+'</h3><small>'+esc([r.module,r.updated?.slice(0,10),r.author].filter(Boolean).join(" · "))+'</small><p>'+esc(condition(r))+(money[r.section]?" · "+esc(r.minimum)+" 万元起":"")+'</p><p>'+path(r)+'</p><p>前置阶段　'+esc(r.prior?.join("、")||"无")+'　　必备材料　'+esc(r.documents?.join("、")||"无")+'</p><div>在途 '+active.length+' 项　'+active.map(t=>btn(t.name,"job",t.id,"link")).join("")+'</div></section>';
  });
  modal("审批路径版本",'<p>已提交申请依据提交时的版本办理。新版本仅用于后续提交。</p>'+detail.join(""));
 }
 function screen(){
  const rows=rules().map(r=>[esc(r.module),esc(r.section)+"　"+(canEdit()?button("V"+(r.version||1),"versions",r.id):"V"+(r.version||1)),esc(condition(r)),+r.minimum?esc(r.minimum)+" 万元起":money[r.section]?"0 万元起":"不限金额",esc([...(r.prior||[]),...(r.documents||[]).map(x=>"材料 · "+x)].join("、")||"无"),path(r),r.enabled?"启用":"停用",canEdit()?button("试算","simulate",r.id)+button("编辑","edit",r.id)+button(r.enabled?"停用":"启用","toggle",r.id):"只读"]);
  return panel('<div id="ap-diagram">'+diagram()+'</div>')+panel('<div class="bar"><h3>审批路径</h3>'+(canEdit()?button("新增审批路径","edit","","primary"):"")+'</div><p>按金额下限从高到低检查，同档按优先级从高到低匹配，最后检查通用路径。适用分支全部不符且无通用路径时暂停提交。在途申请沿用提交时的路径。</p>'+(!team?'<p>本地演示可切换模拟审批人。团队版使用实际登录账号。</p>':"")+(rows.length?table(["模块","业务","分支条件","适用金额","提交前检查","审批顺序","状态","操作"],rows):'<p>暂无分级审批规则。</p>'));
 }
 let people=[],editing="";
 const options=(values,value)=>values.map(n=>'<option '+(n===value?"selected":"")+'>'+esc(n)+'</option>').join("");
 function node(n={mode:"all",members:[]}){
  return '<fieldset class="desk-note"><legend>审批节点</legend><select aria-label="通过方式"><option value="all">会签 · 全员通过</option><option value="any" '+(n.mode==="any"?"selected":"")+'>或签 · 任一通过</option></select>'+button("移除","remove")+'<div class="in-fields">'+people.map(v=>'<label><input type="checkbox" value="'+esc(v)+'" '+(n.members.includes(v)?"checked":"")+'>'+esc(v)+'</label>').join("")+'</div></fieldset>';
 }
 function threshold(){
  const field=money[$("#ap-section").value];
  $("#ap-min").disabled=!field;
  if(!field)$("#ap-min").value="0";
  $("#ap-basis").textContent=field?"计算依据 · "+field:"按业务类型匹配，不设置金额门槛";
 }
 document.addEventListener("change",e=>{
  if(e.target.id!=="ap-flow")return;
  selectedModule=e.target.value;
  $("#ap-diagram").innerHTML=diagram();
 });
 async function edit(id,stage){
  people=team?(await teamRequest("accounts")).filter(u=>["管理员","审批人"].includes(u.role)).map(u=>u.name):["风控专员","投资总监","财务负责人","总经理"];
  editing=id;
  const r=rules().find(x=>x.id===id)||{module:selectedModule,section:stage||(selectedModule===modules[2]?"项目决策":"基金分配"),minimum:"0",nodes:[undefined]};
  modal("设置审批路径",'<div class="in-fields"><label>模块<select id="ap-module">'+options(modules,r.module)+'</select></label><label>业务类型<select id="ap-section">'+options(sections(r.module),r.section)+'</select></label><label>金额下限（万元，含）<input id="ap-min" type="number" min="0" step="0.000001" value="'+esc(r.minimum)+'"></label></div><p id="ap-basis"></p><div id="ap-branch"></div><div id="ap-gates"></div><p>依次审批，每级任一成员退回即退回申请。提交人不能自审。会签请避开提交人，或签自动排除提交人。</p><div id="ap-nodes">'+r.nodes.map(node).join("")+'</div>'+button("增加一级","add")+button("保存并启用","save","","primary"));
  $("#ap-module").onchange=()=>{$("#ap-section").innerHTML=options(sections($("#ap-module").value));threshold();gates();branchEditor()};
  $("#ap-section").onchange=()=>{threshold();gates();branchEditor()};threshold();gates(r);branchEditor(r);
 }
 let draftOrder=[],dragging=null;
 function conflicts(order,r){
  const i=order.indexOf(r.section);
  const bad=(r.prior||[]).find(p=>i>=0&&order.indexOf(p)>=i);
  if(bad)return bad+" 必须早于 "+r.section;
  if(r.advanceFrom&&order[i-1]!==r.advanceFrom)return r.section+" 的自动推进要求紧邻 "+r.advanceFrom+" 之后";
  return "";
 }
 function listOrder(){
  const alerts=rules().filter(r=>r.enabled&&r.module===selectedModule).map(r=>conflicts(draftOrder,r)).filter(Boolean);
  $("#ap-sort").innerHTML=draftOrder.map((s,i)=>'<div class="ap-sort-row" draggable="true" data-step="'+i+'"><b>⠿　'+(i+1)+'　'+esc(s)+'</b><div>'+(i?button("上移","up",String(i)):"")+(i<draftOrder.length-1?button("下移","down",String(i)):"")+'</div></div>').join("");
  $("#ap-alert").textContent=alerts.length?alerts.join("。")+"。请先调整对应审批规则。":"与已启用的审批规则兼容。";
  $("#ap-alert").className=alerts.length?"fl-warn":"";
  $("#modal [data-a=ap-publish]").disabled=!!alerts.length;
 }
 function reorder(){
  draftOrder=[...flowOrder(selectedModule)];
  modal("调整阶段顺序 · "+selectedModule,'<p>拖动阶段或点击上下移动。保存后更新流程图和档案展示顺序，现有项目状态及在途审批路径保持原值。</p><div id="ap-sort"></div><p role="status" id="ap-alert"></p>'+button("恢复预设顺序","resetOrder")+button("保存阶段顺序","publish","","primary"));
  const box=$("#ap-sort");
  box.ondragstart=e=>{const row=e.target.closest("[data-step]");if(!row)return;dragging=+row.dataset.step;e.dataTransfer.setData("text/plain",String(dragging))};
  box.ondragover=e=>{if(dragging!==null)e.preventDefault()};
  box.ondrop=e=>{e.preventDefault();const row=e.target.closest("[data-step]");if(row&&dragging!==null)move(dragging,+row.dataset.step);dragging=null};
  box.ondragend=()=>{dragging=null};
  listOrder();
 }
 function move(from,to){
  if(from===to||to<0||to>=draftOrder.length)return;
  draftOrder.splice(to,0,draftOrder.splice(from,1)[0]);listOrder();
 }
 async function save(body){
  if(body.action==="toggle"&&body.enabled){
   const rule=rules().find(r=>r.id===body.id),error=conflicts(flowOrder(rule.module),rule);
   if(error)throw Error(error+"，请编辑规则后再启用");
   if(rule.branch)approvalConditions.validate(rule.branch,branchFields(rule.module,rule.section));
  }
  if(team)await sharedSave("approval-route",body);
  else{
   const next=structuredClone(db);
   const list=next.settings.approvalRoutes??=[],old=list.find(r=>r.id===body.id);
   if(old)(next.settings.routeHistory??=[]).unshift(structuredClone(old));
   if(body.action==="order"){
    (next.settings.stageOrders??={})[body.module]=body.order;
   }else if(body.action==="toggle"){old.enabled=body.enabled;old.version=(old.version||1)+1;old.updated=day();old.author=actor()}
   else{
    if(list.some(r=>r!==old&&r.module===body.module&&r.section===body.section&&+r.minimum===+body.minimum&&approvalConditions.clashes(r.branch,body.branch)))throw Error("同档条件重复或不同字段优先级相同，请调整路径");
    const {action,...rule}=body;rule.updated=day();rule.author=actor();
    if(old)Object.assign(old,rule,{enabled:true,version:(old.version||1)+1});else list.push({...rule,id:uid(),enabled:true,version:1});
   }
   localStorage.setItem(storage,JSON.stringify(next));db=next;
  }
  if(body.module)selectedModule=body.module;
  $("#modal").close();render();notice(body.action==="order"?"阶段顺序已更新":"审批路径已更新");
 }
 document.addEventListener("click",async e=>{
  const b=e.target.closest('[data-a^="ap-"]');if(!b||b.disabled||(!canEdit()&&!["ap-confirm","ap-go"].includes(b.dataset.a)))return;
  const a=b.dataset.a.slice(3),id=b.dataset.v;
  b.disabled=true;
  try{
   if(a==="go"){$("#modal").close();return navigate(...JSON.parse(id))}
   if(a==="confirm")return await submit(id,true);
   if(a==="addTerm")return addTerm();
   if(a==="dropTerm"){
    if($("#ap-terms").children.length===1)throw Error("至少保留一项条件，或切换为通用路径");
    b.closest(".ap-term").remove();return;
   }
   if(a==="versions")return versions(id);
   if(a==="form")return customFields.formPanel(selectedModule,id);
   if(a==="addStage")return stageForm();
   if(a==="createStage")return await changeStage(false,$("#ap-stage-name").value.trim());
   if(a==="removeStage")return await changeStage(true,id);
   if(a==="order")return reorder();
   if(a==="up"||a==="down")return move(+id,+id+(a==="up"?-1:1));
   if(a==="resetOrder"){
    const defaults=[...(selectedModule===modules[2]?projectStages:detailGroups.投资流程)];
    draftOrder=draftOrder.map(s=>extras(selectedModule).some(x=>x.name===s)?s:defaults.shift());
    return listOrder();
   }
   if(a==="publish")return await save({action:"order",module:selectedModule,order:[...draftOrder]});
   if(a==="stage"){
    const choices=rules().filter(x=>x.module===selectedModule&&x.section===id);
    if(choices.length>1)return modal("审批路径 · "+id,table(["分支","节点","状态","操作"],choices.map(x=>[esc(condition(x)),path(x),x.enabled?"启用":"停用",button("编辑","edit",x.id)]))+button("新增分支","newBranch",id,"primary"));
    return await edit(choices[0]?.id||"",id);
   }
   if(a==="newBranch")return await edit("",id);
   if(a==="simulate")return simulate(id);
   if(a==="edit")return await edit(id);
   if(a==="toggle")return await save({action:"toggle",id,enabled:!rules().find(r=>r.id===id).enabled});
   const box=$("#ap-nodes");
   if(a==="add"){
    if(box.children.length>=6)throw Error("最多六级审批");
    box.insertAdjacentHTML("beforeend",node());return;
   }
   if(a==="remove"){if(box.children.length<2)throw Error("至少保留一级审批");b.closest("fieldset").remove();return}
   if(a==="save"){
    const nodes=Array.from(box.children,x=>({mode:x.querySelector("select").value,members:Array.from(x.querySelectorAll("input:checked"),c=>c.value)}));
    const minimum=$("#ap-min").value;
    if(!/^\d{1,12}(?:\.\d{1,6})?$/.test(minimum))throw Error("请填写有效的非负金额下限");
    if(nodes.some(n=>!n.members.length))throw Error("请为每一级选择审批人");
    const checked=k=>Array.from(document.querySelectorAll('#ap-gates input[name="'+k+'"]:checked'),x=>x.value);
    const prior=checked("prior"),documents=checked("documents");
    if(documents.length>20)throw Error("最多选择 20 类材料");
    await save({action:"save",branch:readBranch(),prior,documents,advanceFrom:$("#ap-auto")?.checked?$("#ap-auto").value:"",id:editing,module:$("#ap-module").value,section:$("#ap-section").value,minimum,nodes});
   }
  }catch(err){showFailure(err)}finally{b.disabled=false}
 });
 async function submit(id,confirming=false){
  const notes=db.notes[rid]||{},item=notes[sub]?.find(r=>r.id===id);
  if(!item)throw Error("未找到申请记录");
  customFields.validate(db,page,{...item},customFields.applicable(customFields.stageDefs(db,page,sub),record()));
  const route=match(page,sub,item);
  if(!route?.observed&&!route?.advanceFrom&&!route?.prior?.length&&!route?.documents?.length)return team?transition("submit",id):stageRecord(id);
  const proof=[],materials=[],checks=[];
  let missing=false;
  if(route.advanceFrom){
   const current=record().项目状态;
   missing=current!==route.advanceFrom;
   checks.push(["项目阶段",missing?"起始阶段不符":"通过后更新",esc("当前 "+(current||"未填")+" · 要求 "+route.advanceFrom+" → "+sub)]);
  }
  for(const stage of route.prior||[]){
   const row=notes[stage]?.find(n=>n.状态==="审批通过");
   if(row)proof.push({stage,entry:row.id,name:row.事项名称||row.合同名称||stage});
   else missing=true;
   checks.push([esc(stage),row?"已通过":"尚未通过",row?esc(row.事项名称||row.合同名称||stage):btn("查看阶段","ap-go",JSON.stringify([page,rid,"投资流程",stage]),"link")]);
  }
  for(const [i,category] of (route.documents||[]).entries()){
   const docs=(notes.文档资料||[]).filter(n=>n.类别===category&&n.文件名称);
   if(!docs.length)missing=true;
   const picker='<select id="ap-proof-'+i+'" aria-label="'+esc(category)+'">'+(docs.length>1?'<option value="">选择归档文件</option>':"")+docs.map(n=>'<option value="'+esc(n.id)+'">'+esc(n.文件名称+" · "+(n.上传时间||n.id))+'</option>').join("")+'</select>';
   checks.push([esc(category),docs.length?"已归档":"缺少材料",docs.length?picker:btn("查看文档","ap-go",JSON.stringify([page,rid,"文档资料","文档资料"]),"link")]);
   if(confirming){
    const doc=docs.find(n=>n.id===$("#ap-proof-"+i)?.value);
    if(!doc)throw Error("请选择材料 · "+category);
    materials.push(doc.id);
    proof.push({category,file:doc.id,name:doc.文件名称});
   }
  }
  if(!confirming)return modal("提交前检查 · "+sub,basis(route)+'<p>'+path(route)+'</p>'+table(["检查项","结果","依据"],checks)+(missing?'<p>请先补齐缺项，再重新提交。</p>':btn("确认提交","ap-confirm",id,"primary")));
  if(missing)throw Error("前置条件有变，请重新提交");
  if(team)return transition("submit",id,materials);
  for(const x of proof.filter(x=>x.file)){
   const f=await fileStore("readonly",s=>s.get(x.file));
   if(!f?.size||f.name!==x.name)throw Error("材料原件不可用 · "+x.category);
  }
  $("#modal").close();stageRecord(id,proof);
 }
 function simulate(id){
  const {module,section}=rules().find(r=>r.id===id);
  const objects=db[module],field=money[section];
  const used=new Set(rules().filter(r=>r.enabled&&r.module===module&&r.section===section&&r.branch).flatMap(r=>approvalConditions.terms(r.branch).map(t=>t.key)));
  const formFields=customFields.stageDefs(db,module,section).filter(f=>used.has(f.key));
  const form=formFields.length?'<h3>本次填报 · 模拟值</h3><label>载入已有事项<select id="ap-entry"></select></label><div id="ap-values" class="in-fields">'+customFields.inputs(module,{},false,formFields,false)+'</div><p>仅模拟规则引用的字段，修改不会写入档案。实际提交还会校验全部必填项。</p>':"";
  modal("审批路径试算 · "+section,'<p>'+esc(module)+' · 仅检查已启用规则，不创建申请。实际提交还会检查材料、前置阶段和提交人冲突。</p><div class="in-fields"><label>业务档案<select id="ap-target">'+objects.map((p,i)=>'<option value="'+i+'">'+esc((p.基金简称||p.基金名称||p.项目名称||p.id)+" · "+p.id)+'</option>').join("")+'</select></label>'+(field?'<label>'+esc(field)+'<input type="number" min="0" step="any" id="ap-amount" value="1"></label>':"")+'</div>'+form+'<div id="ap-preview"></div>');
  function run(){
   const box=$("#ap-preview"),target=objects[+$("#ap-target").value];
   if(!target){box.textContent="当前模块还没有业务档案";return}
   try{
    const row=field?{[field]:$("#ap-amount").value}:{};
    if(field&&!(+row[field]>0))throw Error("请输入正数金额");
    for(const input of document.querySelectorAll("#ap-values [name]"))row[input.name]=input.value;
    const r=match(module,section,row,target);
    const fallback=db.settings[(module===modules[2]?"直投项目":module)+"开启审批流程"]==="否"?"默认免审批":"默认审批";
    box.innerHTML=r?'<h3>匹配结果</h3>'+basis(r)+'<p>'+esc(condition(r))+(field?" · "+esc(r.minimum)+" 万元起":"")+'</p><p>'+path(r)+'</p><p>前置审批 · '+esc(r.prior?.join("、")||"无")+'　必备材料 · '+esc(r.documents?.join("、")||"无")+'</p>':'<p>无适用金额档或已启用路径 · '+fallback+'</p>';
   }catch(e){box.textContent="暂停提交 · "+e.message}
  }
  function loadEntries(){
   if(!form)return run();
   const target=objects[+$("#ap-target").value],items=db.notes[target?.id]?.[section]||[],select=$("#ap-entry");
   $("#ap-values").innerHTML=customFields.inputs(module,{},false,customFields.applicable(formFields,target),false);
   select.innerHTML='<option value="">手动输入</option>'+items.map((n,i)=>'<option value="'+i+'">'+esc((n.事项名称||"未命名")+" · "+(n.状态||"草稿")+" · "+(n.填写时间||n.id))+'</option>').join("");
   select.onchange=()=>{
    const selected=items[select.value];
    for(const input of document.querySelectorAll("#ap-values [name]"))input.value=selected?.[input.name]??"";
    run();
   };
   select.onchange();
  }
  $("#ap-target").onchange=loadEntries;
  if(form){$("#ap-values").oninput=run;loadEntries()}
  if(field)$("#ap-amount").oninput=run;
  run();
 }
 function match(module,section,row,subject=record()){
  const list=rules().filter(r=>r.enabled&&r.module===module&&r.section===section);
  const amount=money[section]?Number(row[money[section]]):0;
  if(list.some(r=>+r.minimum>0)&&(!Number.isFinite(amount)||amount<=0))throw Error("请填写有效的审批金额");
  const observed={};
  for(const r of list.filter(r=>+r.minimum===0||amount>=+r.minimum).sort((a,b)=>+b.minimum-Number(a.minimum)||(b.branch?.priority||0)-(a.branch?.priority||0))){
   const c=approvalConditions.validate(r.branch,branchFields(module,section));
   if(c&&!approvalConditions.matches(c,subject,observed,row))continue;
   return Object.keys(observed).length?{...r,observed,branch:c}:r;
  }
  if(Object.keys(observed).length)throw Error("未命中条件，请管理员配置适用分支或通用路径");

 }
 const pending=job=>job.route.nodes[job.node].members.filter(n=>!job.votes.some(v=>v.actor===n&&v.node===job.node));
 const fields=row=>Object.fromEntries(Object.entries(row).filter(([k,v])=>!["id","状态"].includes(k)&&["number","string","boolean"].includes(typeof v)));
 function detail(job){
  const route=job.route,open=job.type==="我的待办",votes=job.votes||[];
  const source=job.submitted||fields(db.notes[job.objectId]?.[job.sub]?.find(x=>x.id===job.entryId)||{});
  const keys=Object.keys(source).filter(k=>source[k]!==""&&!["投资人编号","分配方案"].includes(k));
  const summary=keys.length?'<h3>'+esc(job.subject||job.sub)+(job.submitted?" · 提交时明细":" · 当前档案，历史申请无快照")+'</h3>'+kv(source,keys):"";
  const proof=job.proof?.length?'<h3>提交时的前置依据</h3>'+table(["检查项","事项或归档原件","核验信息"],job.proof.map(x=>[esc(x.category||x.stage),x.file?btn(x.name,"download",x.file,"link"):esc(x.name),x.file?(x.digest?"SHA-256 · "+esc(x.digest.slice(0,16))+"…":"本地材料"):"已通过 · "+esc(x.entry)])):"";
  const transition=route?.advanceFrom?'<p>阶段更新 · '+esc(job.advanceResult||(job.stage==="已退回"?"已退回，未更新":"最终通过后 "+route.advanceFrom+" → "+job.sub))+'</p>':"";
  const stamp=job.formSnapshot;
  const template=stamp?'<p class="cf-stamp">'+esc([stamp.department,...stamp.fields.map(f=>f.label+" V"+f.version)].filter(Boolean).join("　·　"))+'</p>':"";
  return template+summary+basis(route)+transition+proof+(route?'<h3>审批路径 · V'+(route.version||1)+'</h3><p>'+path(route)+'</p>'+(open?'<p>第 '+(job.node+1)+' 级待处理 · '+esc(pending(job).join("、"))+'</p>':""):"")+
   (votes.length?table(["级次","处理人","结论","意见","时间"],votes.map(v=>[v.node+1,esc(v.actor),v.action==="approve"?"通过":"退回",esc(v.comment||"—"),esc(v.date)])):"")+
   (canReview(job)?(route&&!team?'<label>模拟审批人<select id="ap-as">'+options(pending(job))+'</select></label>':"")+'<label>审批意见'+(route?"（退回时必填）":"")+'<textarea maxlength="1000" id="ap-comment"></textarea></label>':"");
 }
 function local(job,accept){
  const comment=$("#ap-comment")?.value.trim()||"",who=$("#ap-as")?.value||actor(),pos=job.node||0;
  if(accept&&job.route?.observed){
   const subject=db[job.module].find(p=>p.id===job.objectId);
   const entry=db.notes[job.objectId]?.[job.sub]?.find(n=>n.id===job.entryId);
   for(const [k,v] of Object.entries(job.route.observed))if(String((k.startsWith("sf_")?entry:subject)?.[k]??"").trim()!==v.value)throw Error("审批条件已变化，请退回重新提交 · "+v.label);
  }
  if(job.route&&!accept&&!comment)throw Error("请填写退回原因");
  (job.votes??=[]).push({node:pos,actor:who,action:accept?"approve":"reject",comment,date:day()});
  if(accept&&job.route){
   if(job.route.nodes[pos].mode==="all"&&pending(job).length)return false;
   if(pos+1<job.route.nodes.length){job.node++;return false}
  }
  if(accept&&job.route?.advanceFrom){
   const p=db.直投项目管理.find(x=>x.id===job.objectId),from=job.route.advanceFrom;
   if(p?.项目状态===from&&flowOrder().indexOf(from)+1===flowOrder().indexOf(job.sub)){
    const before={直投项目管理:[{...p},...db.直投项目管理.filter(x=>x.id!==p.id)]};
    p.项目状态=job.sub;dealCore.capture(before,db,who,day());job.advanceResult=from+" → "+job.sub;
   }else job.advanceResult="阶段或流程已变，未自动推进，请核对";
  }
  job.reviewer=who;return true;
 }
 return {screen,submit,match,pending,detail,local,fields};
})();
