"use strict";
const recordGrid=(()=>{
 const keys=()=>[...new Set(fund()?fundFields:[...fields.直投项目管理.split(" "),...enterpriseFields]),...customFields.defs(db,page).map(f=>f.key)];
 const name=k=>customFields.label(k);
 const defaults=()=>fund()?["基金名称","基金状态","基金经理","基金类型","基金认缴规模","基金实缴规模","已投资金额"]:["项目名称","企业全称","项目状态","出资主体","项目经理","拟投资金额"];
 const storageKey=()=>(typeof demoData==="undefined"?"yeda.grid.":demoData.storageKey("yeda.grid."))+JSON.stringify([!!team,actor(),page]);
 const action=(t,k,v="",cls="link")=>btn(t,"grid-"+k,v,cls);
 function normalize(raw={}){
  const allowed=keys(),fixed=defaults()[0];
  const cols=Array.isArray(raw.columns)?raw.columns.filter(k=>allowed.includes(k)&&k!==fixed):defaults().slice(1);
  return {columns:[fixed,...new Set(cols)],group:allowed.includes(raw.group)?raw.group:"",sort:allowed.includes(raw.sort)?raw.sort:"",desc:raw.desc===true};
 }
 function get(){
  try{return normalize(JSON.parse(localStorage.getItem(storageKey())||"{}"))}catch{return normalize()}
 }
 const save=cfg=>localStorage.setItem(storageKey(),JSON.stringify(normalize(cfg)));
 const compare=(a,b)=>String(a).localeCompare(String(b),"zh-CN",{numeric:true});
 function sorted(rows,cfg){
  const cmp=(a,b,k,desc=false)=>{
   const x=a[k],y=b[k],empty=v=>v==null||String(v).trim()==="";
   if(empty(x)||empty(y))return Number(empty(x))-Number(empty(y));
   return (desc?-1:1)*(Number.isFinite(+x)&&Number.isFinite(+y)?+x-Number(y):compare(x,y));
  };
  return [...customFields.mask(db,page,rows)].sort((a,b)=>(cfg.group&&cmp(a,b,cfg.group))||(cfg.sort&&cmp(a,b,cfg.sort,cfg.desc))||0);
 }
 function view(rows){
  const cfg=get(),ordered=sorted(rows,cfg),start=(number-1)*size;
  const sliced=ordered.slice(start,start+size);
  const renderTable=list=>'<div class="tablewrap rg-table"><table><thead><tr>'+cfg.columns.map(k=>'<th>'+action(name(k)+(k===cfg.sort?cfg.desc?" ↓":" ↑":""),"sort",k)+'</th>').join("")+'<th>操作</th></tr></thead><tbody>'+list.map(r=>'<tr>'+cfg.columns.map((k,i)=>'<td>'+(i?esc(first(r[k])):action(first(r[k]),"preview",r.id))+'</td>').join("")+'<td>'+btn("详情","detail",r.id,"link")+(proj()?btn("投后","postdetail",r.id,"link"):btn("穿透","cloudGo",JSON.stringify(["数据穿透",r.id]),"link"))+'</td></tr>').join("")+'</tbody></table></div>';
  const controls='<div class="bar rg-tools"><small>点击名称预览 · 点击列名排序</small><div>'+action("设置列与分组","settings","","primary")+action("恢复默认","reset")+action("导出筛选结果","export")+'</div></div>';
  if(!sliced.length)return controls+'<div class="empty">暂无符合条件的记录</div>';
  if(!cfg.group)return controls+renderTable(sliced);
  const groupKey=r=>String(first(r[cfg.group],"未填写"));
  const groups=new Map();
  for(const row of sliced){
   const k=groupKey(row);if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(row);
  }
  return controls+[...groups].map(([k,items])=>'<details open class="rg-group"><summary>'+esc(name(cfg.group)+" · "+k)+'　本页 '+items.length+' / 共 '+ordered.filter(r=>groupKey(r)===k).length+' 条</summary>'+renderTable(items)+'</details>').join("");
 }
 function settings(){
  const cfg=get(),order=[...cfg.columns,...keys().filter(k=>!cfg.columns.includes(k))];
  modal("设置列表",'<p>首列固定。拖动条目或使用上下箭头调整顺序，可随个人视图保存。</p><label>分组依据<select id="rg-group"><option value="">不分组</option>'+keys().map(k=>'<option value="'+esc(k)+'" '+(k===cfg.group?"selected":"")+'>'+esc(name(k))+'</option>').join("")+'</select></label><div id="rg-list">'+order.slice(1).map(k=>'<div class="rg-item" draggable="true"><label><input type="checkbox" value="'+esc(k)+'" '+(cfg.columns.includes(k)?"checked":"")+'> ⠿　'+esc(name(k))+'</label>'+action("↑","up")+action("↓","down")+'</div>').join("")+'</div>'+action("应用设置","apply","","primary"));
 }
 function preview(r){
  let drawer=document.getElementById("rg-preview");
  if(!drawer){
   drawer=document.createElement("dialog");drawer.id="rg-preview";document.body.append(drawer);
   drawer.addEventListener("click",e=>{if(e.target.closest("button"))drawer.close()});
  }
  const n=db.notes[r.id]||{},list=fund()?["基金状态","基金经理","基金类型","基金认缴规模","基金实缴规模","已投资金额","返投目标金额（万元）"]:["企业全称","项目经理","项目状态","出资主体","投资轮次","累计出资金额","清科行业","运营主体所在地"];
  const assets=fund()?investor.trace(db,r):null;
  drawer.innerHTML='<div class="bar"><small>'+esc(page)+' / 快速预览</small><button type="button" aria-label="关闭预览">×</button></div><h2>'+esc(first(r.基金名称,r.项目名称))+'</h2>'+kv(r,list)+customFields.detail(page,r)+(assets?'<h3>投资组合</h3><p>下级基金 '+new Set(assets.rows.filter(x=>!x.warning&&x.k==="已投子基金信息").map(x=>x.t.id)).size+' 支　·　底层企业 '+assets.companies.length+' 家</p>':'<h3>投后记录</h3><p>财报 '+(n.财务情况||[]).length+' 份　·　风险记录 '+(n.重大风险事项||[]).length+' 条</p>')+'<h3>近期动态</h3>'+((n.变更记录||[]).slice(0,4).map(x=>'<p>'+esc([x.填写时间,x.操作,x.填写人].join(" · "))+'</p>').join("")||"<p>暂无变更</p>")+btn("进入完整档案","detail",r.id,"primary")+(fund()?btn("投资报告","cloudGo",JSON.stringify(["投资报告",r.id])):btn("投后管理","postdetail",r.id));
  drawer.showModal();
 }
 let moving;
 document.addEventListener("dragstart",e=>{moving=e.target.closest(".rg-item");if(moving)e.dataTransfer.setData("text/plain",moving.innerText)});
 document.addEventListener("dragover",e=>{if(moving&&e.target.closest(".rg-item"))e.preventDefault()});
 document.addEventListener("drop",e=>{
  const target=e.target.closest(".rg-item");if(!moving||!target||moving===target)return;
  e.preventDefault();const rect=target.getBoundingClientRect();
  if(e.clientY>rect.top+rect.height/2)target.after(moving);else target.before(moving);
 });
 document.addEventListener("dragend",()=>{moving=null});
 document.addEventListener("click",e=>{
  const b=e.target.closest('[data-a^="grid-"]');if(!b)return;
  const a=b.dataset.a.slice(5),v=b.dataset.v,cfg=get();
  if(a==="settings")return settings();
  if(a==="preview")return preview(db[page].find(r=>r.id===v));
  if(a==="up"||a==="down"){
   const row=b.closest(".rg-item");if(a==="up")row.previousElementSibling?.before(row);else row.nextElementSibling?.after(row);return;
  }
  if(a==="export")return csvFile(page+"-"+day(),cfg.columns.map(name),sorted(visibleRows(),cfg).map(r=>cfg.columns.map(k=>r[k])));
  if(a==="reset")save({});
  if(a==="sort")save({...cfg,sort:v,desc:cfg.sort===v&&!cfg.desc});
  if(a==="apply"){
   save({...cfg,columns:Array.from(document.querySelectorAll("#rg-list input:checked"),c=>c.value),group:$("#rg-group").value});
   $("#modal").close();
  }
  number=1;render();
 });
 return {get,save,view,sorted,action};
})();
