"use strict";
// Browser demonstration only. Separate workspace for each browser data set.
const ops=(()=>{
 const menu={
  投资管理:["投决复盘","投资限额","年度预算","退出管理","估值管理"],
  区域发展:["投资地图","招商管理","企业成长"],
  报送汇报:["季度关账","监管报送","报告设计","合并抵销","领导汇报"],
  系统管理:["组织权限","操作审计","备份恢复","银行流水","协同与对接"]
 };
 const tabs=Object.values(menu).flat();
 const enabled=()=>showingDemo&&!team;
 const key=()=>storage+".operation.v1";
 const where=()=>tabs.includes(group)?group:tabs[0];
 const M=strategyMath;
 const num=(n,u="")=>Number.isFinite(n)?n.toLocaleString("zh-CN",{maximumFractionDigits:2})+u:"待核";
 const ratio=(n,d)=>n==null||!(d>0)?"待核":num(n*100/d,"%");
 const sum=(a,f)=>Math.round(a.reduce((t,r)=>t+(Number(f(r))||0),0)*1e6)/1e6;
 const btnOp=(name,k,id="",style="")=>btn(name,"op-"+k,id,style);
 const jump=(title,...path)=>btn(title,"cloudGo",JSON.stringify(path),"link");
 const open=(title,tab,id="",period="")=>jump(title,"经营管理","",tab,id,period);
 const source=p=>jump(M.name(p),db.直投项目管理.includes(p)?"直投项目管理":db.自管基金.includes(p)?"自管基金":"参股基金",p.id);
 const panelOf=(title,body,more="")=>panel('<div class="op-row"><h3>'+title+'</h3>'+more+'</div>'+body);
 const note=t=>'<p class="op-note">'+t+'</p>';
 const badge=(v,flag=false)=>'<span class="op-badge '+(flag?"warn":"")+'">'+esc(v)+'</span>';
 const metrics=items=>'<div class="sd-kpi">'+items.map(([k,v,tip])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong><small>'+esc(tip)+'</small></div>').join("")+'</div>';
 const select=(id,label,items,value)=>'<label>'+esc(label)+'<select data-ops="'+id+'">'+items.map(x=>{const [v,t]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(v)+'" '+(String(v)===String(value)?"selected":"")+'>'+esc(t)+'</option>'}).join("")+'</select></label>';
 const fields=(def,data)=>'<div class="op-fields">'+def.map(([k,t,kind="text",min=0,max=1e10])=>{
  const v=data[k]??"",n=' name="'+k+'" required ';
  return '<label>'+esc(t)+(Array.isArray(kind)?'<select'+n+'>'+kind.map(x=>{const [val,l]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(val)+'" '+(val===v?"selected":"")+'>'+esc(l)+'</option>'}).join("")+'</select>':'<input'+n+' type="'+kind+'" value="'+esc(v)+'" '+(kind==="number"?'step="0.01" min="'+min+'" max="'+max+'"':'maxlength="240"')+'>')+'</label>';
 }).join("")+'</div>';
 const fmtTime=()=>new Date().toLocaleString("sv-SE",{hour12:false});
 const viewTitle=p=>p.企业简称||M.name(p);
 let state,stamp,ctx,submit;
 const projectGeo={烟台:["山东","黄渤海新区"],青岛:["山东","崂山区"],威海:["山东","环翠区"],济南:["山东","历下区"],潍坊:["山东","奎文区"],苏州:["江苏","工业园区"],无锡:["江苏","新吴区"],合肥:["安徽","高新区"],杭州:["浙江","滨江区"],宁波:["浙江","鄞州区"],西安:["陕西","高新区"],深圳:["广东","南山区"],上海:["上海","浦东新区"],北京:["北京","海淀区"],成都:["四川","高新区"]};
 function dataAt(p,cut){
  const n=db.notes[p.id]||{},sheets=(n.财务情况||[]).filter(x=>x.报表类型==="季度报表"&&x.币种==="人民币");
  const get=i=>{const rows=sheets.filter(x=>quarterly.index(x.年度+"年"+x.期间)===i);return rows.length===1?rows[0]:{}};
  const i=quarterly.index(cut),first=p.首次出资日期;
  const initial=first?+first.slice(0,4)*4+Math.floor((+first.slice(5,7)-1)/3):null;
  const row=get(i),base=initial==null?{}:get(initial);
  const values=(n.项目估值||[]).filter(x=>x.估值基准日<=fundReturns.end(i)).sort((a,b)=>b.估值基准日.localeCompare(a.估值基准日));
  const city=p.运营主体所在地||"未登记",geo=projectGeo[city]||["待核","待核"];
  return {p,n,row,base,initial,values,city,province:geo[0],district:geo[1],sales:M.val(row.本年累计营业收入),profit:M.val(row.本年累计净利润),value:M.val(values[0]?.["最新整体估值（万元）"])};
 }
 function seed(){
  const fs=allFunds(),ps=db.直投项目管理;
  const s={records:{},audit:[],closed:{},revision:0};
  function put(k,id,row){(s.records[k]??={})[id]=row}
  const end="2026Q3";
  for(const [j,p] of ps.entries()){
   const x=dataAt(p,end),id=p.id,c=+p.拟投资金额||0;
   if(!/^P\d+$/.test(id)||!p.统一社会信用代码?.startsWith("DEMO"))continue;
   if(p.首次出资日期){
    for(const q of ["2025Q4","2026Q1","2026Q2",end]){
     const i=quarterly.index(q),sales=Math.round((3600+j*410)*(i%4+1)*1.17);
     put("goal",id+q,{sales,profit:Math.round(sales*.086),value:Math.round(c*12.5),reason:"投决会预测附件 · "+q});
    }
    const old=x.values[1]||{},v=old["最新整体估值（万元）"];
    if(v)put("valuation",id+"2026Q2",{amount:v,method:"市场法",reason:"同业交易样本复核",status:"已批准",author:"投资部",reviewer:"风控部",date:"2026-07-18"});
    if(j===0)put("valuation",id+end,{amount:31000,method:"收益法",reason:"回款周期延长，更新折现假设",status:"待复核",author:"投资部",date:"2026-10-15"});
    const e=x.n.退出计划?.[0]||{};
    put("exit",id,{date:e.预计退出日期||"2028-06-30",method:e.拟退出方式||"股权转让",expected:Math.round(c*1.32),owner:p.项目经理,stage:p.项目状态==="全部退出"?"已交割":p.项目状态==="部分退出"?"分期收款":"方案讨论",memo:"核查协议与回购安排"});
   }
   if(j>=18)continue;
   const status=["已落地","洽谈","已签约","考察"][j%4];
   put("lead",id,{stage:status,area:j%2?"福山区":"黄渤海新区",owner:p.项目经理,source:p.出资主体||"自主招商",plan:c*2,paid:status==="已落地"?Math.round(c*1.7):0,jobs:status==="已落地"?+(x.row.其中区内就业人数||0):0,tax:status==="已落地"?+(x.row.其中区内缴纳税费||0):0,targetJobs:120,targetTax:180,deadline:"2026-12-31",memo:"走访企业并核对落地凭证"});
  }
  for(const [i,f] of fs.entries())for(const y of ["2024","2025","2026","2027"]){
   const total=+(f.基金认缴规模||0);
   put("budget",f.id+y,{investment:Math.round(total*(y==="2024"?.38:.12)),fee:Math.round(total*.012),payout:Math.round(total*.04),owner:f.基金经理||"运营部",reason:"年度预算方案 "+y});
  }
  put("rule","main",{firm:25,sector:35,city:45,deny:"房地产开发",regions:"限制区域示例"});
  put("org","root",{name:"示例投资集团",parent:"",manager:"集团办公室"});
  put("org","platform",{name:"产业投资平台",parent:"root",manager:"投资部"});
  put("org","gp",{name:"基金管理公司",parent:"platform",manager:"运营部"});
  if(fs.length&&ps.length)put("access","manager",{name:"林知远",org:"gp",fund:fs[0].id,project:"*",amount:"隐藏",files:"不可见",role:"查阅"});
  put("job","first",{title:"核对三季度估值明细",owner:"风控部",due:"2026-12-18",status:"待审批",channel:"飞书审批",link:"估值管理"});
  s.audit.push({time:"2026-10-16 09:00:00",by:"演示用户",action:"初始化经营管理样本",before:null,after:{项目:ps.length,基金:fs.length}});
  return s;
 }
 const get=(k,id,fallback={})=>state.records[k]?.[id]??fallback;
 const list=k=>Object.entries(state.records[k]||{}).map(([id,r])=>({...r,id}));
 function save(action,old,next,mutate){
  if(!enabled()||localStorage.getItem(key())!==stamp)throw Error("档案在其他窗口更新，请刷新后重试");
  const copy=structuredClone(state);mutate(copy);
  copy.revision=state.revision+1;
  copy.audit.unshift({time:fmtTime(),by:actor(),action,before:old,after:next});
  const value=JSON.stringify(copy);localStorage.setItem(key(),value);state=copy;stamp=value;
  if($("#modal").open)$("#modal").close();
  render();notice("已保存 · "+action);
 }
 function put(k,id,row,title){
  const old=get(k,id,null);
  save(title+" · "+id,old,row,s=>(s.records[k]??={})[id]=row);
 }
 function form(title,defs,row,callback,body="",label="保存"){
  modal(esc(title),'<div class="op-form">'+body+fields(defs,row)+'<p class="op-error" role="alert"></p>'+btnOp(label,"apply","","primary")+'</div>');
  $("#dialogForm").oninput=null;
  submit=()=>{
   const form=$("#dialogForm");
   if(!form.reportValidity())return;
   const data={...row};
   for(const [k,t,kind] of defs){
    const v=form.elements.namedItem(k).value.trim();
    if(!v)throw Error("请填写"+t);
    data[k]=kind==="number"?Number(v):v;
   }
   callback(data);
  };
 }
 function build(period){
  const fs=allFunds(),ps=db.直投项目管理;
  const qs=quarterTrack.periods().map(M.label);
  const q=qs.includes(period)?period:qs[0],idx=quarterly.index(q),cut=fundReturns.end(idx),year=q.slice(0,4);
  const a=M.portfolio(db,fs,idx),xs=ps.map(p=>dataAt(p,q)),active=xs.filter(x=>x.p.首次出资日期&&x.p.首次出资日期<=cut);
  return {q,qs,idx,year,cut,fs,ps,a,xs,active,tab:where(),s:state};
 }
 function screen(){
  if(!enabled())return panel("经营管理试用功能仅在浏览器演示库提供。");
  stamp=localStorage.getItem(key());state=stamp?JSON.parse(stamp):seed();
  ctx=build(detailMode);
  const {q,qs,tab}=ctx;
  const family=Object.keys(menu).find(k=>menu[k].includes(tab));
  const links=(items,current)=>items.map(([t,target])=>btnOp(t,"switch",target,t===current?"active":"")).join("");
  const controls='<div class="op-nav">'+links(Object.entries(menu).map(([t,v])=>[t,v[0]]),family)+'</div>';
  const body=opsBooks.screen(ctx)??opsCivic.screen(ctx)??opsAdmin.screen(ctx);
  return '<div class="op sd"><div class="op-top"><div><h1>经营管理</h1><span>演示数据　/　人民币万元　/　'+esc(ctx.cut)+'</span></div>'+controls+select("period","统计季度",qs,q)+'</div><div class="op-nav sub">'+links(menu[family].map(t=>[t,t]),tab)+'</div>'+body+'</div>';
 }
 function route(tab,id="",period=ctx.q){navigate("经营管理","",tab,id,period)}
 document.addEventListener("change",e=>{
  const k=e.target.dataset.ops;if(!k||page!=="经营管理"||!enabled())return;
  if(k==="period")route(where(),sub,e.target.value);
  else if(k==="sub")route(where(),e.target.value);
  else if(k==="map")opsBooks.filterMap(ctx,e.target);
  else if(k==="template")route(where(),e.target.value);
 });
 document.addEventListener("click",async e=>{
  const b=e.target.closest('[data-a^="op-"]');if(!b||b.disabled||!enabled())return;
  const a=b.dataset.a.slice(3),id=b.dataset.v;
  if(a==="home"){workspaceNav.open(["经营管理","","投决复盘",""],null,true);return}
  if(page!=="经营管理"||!ctx)return;
  b.disabled=true;
  try{
   if(a==="apply")return submit();
   if(a==="switch")return route(id);
   if(a==="focus")return route(where(),id);
   if(opsBooks.action(ctx,a,id))return;
   if(await opsCivic.action(ctx,a,id,b))return;
   await opsAdmin.action(ctx,a,id,b);
  }catch(err){const t=$("#modal[open] .op-error");if(t)t.textContent=err.message;else notice(err.message)}
  finally{b.disabled=false}
 });
 document.addEventListener("submit",e=>{
  if(e.target.querySelector(".op-form")){e.stopImmediatePropagation();e.preventDefault();e.target.querySelector("[data-a=op-apply]").click()}
 },true);
 return {menu,tabs,enabled,screen,build,route,btnOp,jump,open,source,panelOf,note,badge,metrics,select,fields,form,save,put,get,list,num,ratio,sum,viewTitle,M};
})();
