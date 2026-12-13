"use strict";
const myBoard=(()=>{
 const sources=["自管基金","参股基金","直投项目管理"], count="档案数", ratio="实缴率", types=["条形图","汇总表","指标卡"];
 const sample=[
  ["自管基金","基金类型","基金认缴规模","条形图"],
  ["直投项目管理","清科行业","累计出资金额","条形图"],
  ["自管基金","基金经理",ratio,"汇总表"],
  ["参股基金","基金状态",count,"条形图"]
 ].map(([source,dim,metric,type])=>({source,dim,metric,type}));
 const key=()=>(typeof demoData==="undefined"?"yeda.board.v1.":demoData.storageKey("yeda.board.v1."))+JSON.stringify([!!team,actor()]);
 const synced=()=>!!team?.personalBoards;
 const selected=new Map();
 let saving=false;
 function library(){
  if(synced()&&team.personalBoards.boards)return team.personalBoards.boards;
  const stored=localStorage.getItem(key()+".library");
  if(stored)return JSON.parse(stored);
  const value=localStorage.getItem(key()),cards=value===null?sample:JSON.parse(value);
  if(!Array.isArray(cards)||cards.some(x=>!x||typeof x!=="object"))throw Error("本机看板配置无法读取");
  return [{name:"默认看板",cards}];
 }
 const current=boards=>Math.max(0,boards.findIndex(x=>x.name===selected.get(key())));
 function read(){const boards=library();return boards[current(boards)].cards.slice()}
 async function persistBoards(boards,index){
  if(saving)throw Error("看板正在同步，请稍候");
  if(boards.length>12||boards.some(b=>b.cards.length>32))throw Error("最多 12 个看板，每个看板最多 32 张图表");
  saving=true;
  try{
   if(synced())team.personalBoards=await teamRequest("my-boards",{account:actor(),version:team.personalBoards.version,boards});
   else localStorage.setItem(key()+".library",JSON.stringify(boards));
   selected.set(key(),boards[index].name);
   render();
  }finally{saving=false}
 }
 function save(cards){
  const boards=library().slice(),index=current(boards);
  boards[index]={...boards[index],cards};
  return persistBoards(boards,index);
 }
 async function reload(){
  if(saving)throw Error("看板正在同步，请稍候");
  saving=true;
  try{
   const next=await teamRequest("my-boards");
   if(next.account!==actor())throw Error("登录账号已变更，请刷新页面");
   team.personalBoards=next;render();notice("已读取账号最新布局");
  }finally{saving=false}
 }
 function toolbar(){
  const boards=library(),index=current(boards);
  return '<div class="mb-library"><select aria-label="切换个人看板" id="mb-board">'+boards.map((b,i)=>'<option value="'+i+'" '+(i===index?"selected":"")+'>'+esc(b.name)+'</option>').join("")+'</select>'+
   button("新建看板","new")+button("复制","copy")+button("改名","rename")+(boards.length>1?button("删除看板","delete","","link"):"")+
   (synced()?'<span>'+(team.personalBoards.version?"账号布局 · 第 "+team.personalBoards.version+" 版":"尚未同步到账号")+'</span>'+(!team.personalBoards.version?button("保存到账号","migrate"):"")+button("同步最新","reload"):"")+'</div>';
 }
 function nameBoard(action){
  const boards=library(),currentName=boards[current(boards)].name;
  const value=action==="rename"?currentName:action==="copy"?currentName.slice(0,20)+" 副本":"";
  modal(({new:"新建看板",rename:"看板改名",copy:"复制看板"})[action],'<label>看板名称<input id="mb-name" maxlength="24" value="'+esc(value)+'" placeholder="例如，投后经营跟踪"></label><p>仅保存图表配置，每次查看均按当前有权访问的档案重新计算。</p>'+button("保存看板","named",action,"primary"));
 }
 function options(source){
  const project=source===sources[2],custom=customFields.defs(db,source);
  return {dims:[...(project?["清科行业","项目状态","投资轮次","项目经理","运营主体所在地","投资方式"]:["基金类型","基金状态","基金经理","基金级别","所属部门","基金管理人"]),"管理平台","出资主体",...custom.filter(f=>f.type!=="数值").map(f=>f.key)],
    metrics:[count,...(project?["累计出资金额","拟投资金额","初始投资金额"]:["基金认缴规模","基金实缴规模","已投资金额",ratio]),...custom.filter(f=>f.type==="数值").map(f=>f.key)]};
 }
 const num=v=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"&&/^-?\d+(\.\d+)?$/.test(v.trim())&&Number.isFinite(+v)?+v:null;
 function stats(rows,m){
  let sum=0,base=0,valid=0;
  for(const r of rows){
   const a=m===count?1:num(r[m===ratio?"基金实缴规模":m]),b=m===ratio?num(r.基金认缴规模):1;
   if(a===null||b===null||b<=0)continue;
   sum+=a;base+=b;valid++;
  }
  return {rows,value:m===ratio?(base?sum/base*100:null):valid||m===count?sum:null,missing:rows.length-valid};
 }
 function aggregate(rows,c){
  const groups=new Map();
  for(const r of rows){
   const name=String(r[c.dim]??"").trim();
   if(!groups.has(name))groups.set(name,[]);
   groups.get(name).push(r);
  }
  return {...stats(rows,c.metric),groups:Array.from(groups,([name,list])=>({name,...stats(list,c.metric)})).sort((a,b)=>a.value===null?Number(b.value!==null):b.value===null?-1:b.value-a.value)};
 }
 const fmt=v=>v==null?"—":v.toLocaleString("zh-CN",{maximumFractionDigits:4});
 const unit=m=>m===ratio?"%":m===count?"条":m.startsWith("cf_")?"":"万元";
 const button=(t,a,i="",cls="")=>btn(t,"mb-"+a,String(i),cls);
 const heading=c=>c.title||customFields.label(c.metric)+(c.type==="指标卡"?"":" · 按"+customFields.label(c.dim));
 function data(c,scope){
  if(!sources.includes(c.source))return;
  const o=options(c.source);
  if(!o.dims.includes(c.dim)||!o.metrics.includes(c.metric)||!types.includes(c.type))return;
  const rows=c.source===sources[2]?scope.ps:scope.fs.filter(f=>db[c.source].includes(f));
  return aggregate(customFields.mask(db,c.source,rows),c);
 }
 function tile(c,i,scope,n){
  const d=data(c,scope),tools='<div class="mb-tools">'+(i?button("前移","up",i,"link"):"")+(i<n-1?button("后移","down",i,"link"):"")+button("配置","edit",i,"link")+'</div>';
  const start='<section class="mb-card '+(c.wide?"mb-wide":"")+'" data-card="'+i+'"><div class="bar"><strong draggable="true" title="拖动标题调整顺序">⠿　'+esc(d?heading(c):"字段已停用")+'</strong>'+tools+'</div>';
  if(!d)return start+'<p>请选择可用字段，或重新启用原字段。</p></section>';
  if(!d.rows.length&&scope.fs.length===1&&c.source!==sources[2]&&!db[c.source].includes(scope.fs[0])){
   const f=scope.fs[0],label=db.自管基金.includes(f)?"自管基金":"参股基金";
   return start+'<small>'+esc(c.source)+'</small><p>已选择'+label+'「'+esc(f.基金简称||f.基金名称)+'」。该图表统计'+esc(c.source)+'，全库共 '+db[c.source].length+' 支。</p>'+
    btn("查看全部基金","cloudGo",JSON.stringify(["驾驶舱","","我的看板"]),"link")+'</section>';
  }
  const m=c.metric,u=unit(m),max=Math.max(1e-12,...d.groups.map(g=>Math.abs(g.value||0)));
  const header='<small>'+esc(c.source+" · "+customFields.label(m))+'</small><div>'+button(fmt(d.value)+u,"rows",i,"mb-total")+'<small>'+d.rows.length+' 条档案 · '+d.missing+' 条未计入</small></div>';
  const lines=d.groups.map((g,j)=>{
   const label=g.name||"（未填写）",id=i+"/"+j;
   if(c.type==="汇总表")return [button(label,"rows",id,"link"),g.rows.length,g.missing,fmt(g.value)];
   return '<button type="button" class="mb-line" data-a="mb-rows" data-v="'+id+'"><span>'+esc(label)+'</span><i><b style="width:'+Math.abs((g.value||0)/max)*100+'%;background:'+(g.value<0?"#da7256":"#3975eb")+'"></b></i><span>'+fmt(g.value)+u+'</span></button>';
  });
  return start+header+'<div class="mb-body">'+(!lines.length?"当前范围暂无对应档案":c.type==="汇总表"?table([customFields.label(c.dim),"档案数","未计入",customFields.label(m)+(u?"（"+u+"）":"")],lines):c.type==="指标卡"?"":lines.join(""))+'</div>'+(m===ratio?'<small>实缴合计 ÷ 认缴合计，仅计入认缴为正且实缴已填的档案。</small>':"")+'</section>';
 }
 function screen(scope,root,tabs,select){
  const list=read();
  return '<div class="cy-intro"><div><h1>经营驾驶舱</h1><span>'+(root?"仅统计所选基金本身和穿透关联的项目档案，项目金额为全档金额":"按档案加总，未抵销内部投资")+(synced()?' · 账号私有，保存后可跨设备读取':' · 布局仅保存在当前浏览器')+'</span></div>'+select+'</div>'+panel('<div class="bar iv"><div class="pills">'+tabs+'</div><div>'+button("恢复示例","reset")+button("添加图表","edit",list.length,"primary")+'</div></div>'+toolbar())+'<div class="mb-grid">'+list.map((c,i)=>tile(c,i,scope,list.length)).join("")+'</div>'+(list.length?"":panel("点击添加图表，选择要分析的基金或项目。"));
 }
 function edit(c,i){
  const field=(label,k,items)=>'<label>'+label+'<select id="mb-'+k+'">'+items.map(x=>'<option value="'+esc(x)+'" '+(x===c[k]?"selected":"")+'>'+esc(customFields.label(x))+'</option>').join("")+'</select></label>';
  const {dims,metrics}=options(c.source);
  modal("图表设置",'<div data-mb-index="'+i+'"><label>图表标题<input id="mb-title" maxlength="36" placeholder="默认使用指标和分组名称" value="'+esc(c.title||"")+'"></label>'+field("数据源","source",sources)+field("统计指标","metric",metrics)+field("呈现方式","type",types)+field("分组维度（指标卡不分组）","dim",dims)+'<label><input type="checkbox" id="mb-wide" '+(c.wide?"checked":"")+'> 占满一行</label><p>数值字段按合计展示，空值不计入。点击图表总数或分组可以查看原始档案。</p><div class="bar">'+(i<read().length?button("移除图表","remove",i):"")+button("保存图表","save",i,"primary")+'</div></div>');
 }
 function draft(){
  const c={wide:$("#mb-wide").checked};
  for(const k of ["title","source","metric","dim","type"])c[k]=$("#mb-"+k).value.trim();
  return c;
 }
 function drill(c,j){
  const d=data(c,commandCenter.aggregates(db,allFunds().find(f=>f.id===rid))),g=j===undefined?d:d.groups[j],m=c.metric;
  const cols=m===ratio?["基金实缴规模","基金认缴规模"]:m===count?[]:[m];
  modal(heading(c)+" · "+(g===d?"全部":g.name||"（未填写）"),'<p>'+g.rows.length+' 条档案，未计入 '+g.missing+' 条　合计 '+fmt(g.value)+unit(m)+'</p>'+table(["档案",customFields.label(c.dim),...cols.map(customFields.label),"计入情况"],g.rows.map(r=>[button(r.基金名称||r.项目名称||"未命名","open",JSON.stringify([c.source,r.id]),"link"),esc(String(r[c.dim]??"").trim()||"—"),...cols.map(k=>fmt(num(r[k]))),stats([r],m).missing?"未计入":"已计入"])));
 }
 function move(from,to){
  const list=read();
  if(list[from]&&list[to]&&from!==to){list.splice(to,0,list.splice(from,1)[0]);return save(list)}
 }
 let dragging=null;
 document.addEventListener("dragstart",e=>{const card=e.target.closest(".mb-card strong[draggable]");if(card){dragging=+card.closest(".mb-card").dataset.card;e.dataTransfer.setData("text/plain",String(dragging))}});
 document.addEventListener("dragover",e=>{if(dragging!==null&&e.target.closest(".mb-card"))e.preventDefault()});
 document.addEventListener("dragend",()=>dragging=null);
 document.addEventListener("drop",async e=>{
  const target=e.target.closest(".mb-card");if(!target||dragging===null)return;
  e.preventDefault();const from=dragging;dragging=null;try{await move(from,+target.dataset.card)}catch(err){showFailure(err)}
 });
 document.addEventListener("change",e=>{
  if(e.target.id==="mb-board"){
   if(!saving)selected.set(key(),library()[+e.target.value].name);render();return;
  }
  if(e.target.id==="mb-source")edit(draft(),+e.target.closest("[data-mb-index]").dataset.mbIndex)});
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="mb-"]');if(!el)return;
  e.stopImmediatePropagation();
  try{
   const a=el.dataset.a.slice(3),v=el.dataset.v,[i,j]=v.split("/").map(Number),list=read();
   if(saving)throw Error("看板正在同步，请稍候");
   if(a==="reload")return await reload();
   if(a==="migrate")return await save(list);
   if(["new","copy","rename"].includes(a))return nameBoard(a);
   if(a==="delete"||a==="named"){
    const boards=library().slice(),index=current(boards);
    if(a==="delete"){
     if(boards.length<2||!confirm("删除个人看板「"+boards[index].name+"」及其图表配置？业务档案会保留。"))return;
     boards.splice(index,1);return await persistBoards(boards,Math.max(0,index-1));
    }
    const name=$("#mb-name").value.trim(),rename=v==="rename";
    if(!name||boards.some((b,i)=>b.name===name&&(!rename||i!==index)))throw Error("请输入不重复的看板名称");
    const pos=rename?index:boards.length;
    boards[pos]={name,cards:v==="new"?[]:list};
    await persistBoards(boards,pos);$("#modal").close();return;
   }
   if(a==="open"){$("#modal").close();return navigate(...JSON.parse(v))}
   if(a==="rows")return drill(list[i],j);
   if(a==="edit")return edit(list[i]||sample[0],i);
   if(a==="up"||a==="down")return await move(i,i+(a==="up"?-1:1));
   if(a==="reset"){if(confirm("用四张示例图表替换当前看板的所有图表？"))await save(sample);return}
   if(a==="save")list[i]=draft();
   else if(a==="remove"&&confirm("从看板移除此图表？档案数据会保留。"))list.splice(i,1);
   else return;
   await save(list);$("#modal").close();
  }catch(error){showFailure(error)}
 });
 return {screen,aggregate,move};
})();
