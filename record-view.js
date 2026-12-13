"use strict";
const recordView=(()=>{
 function defaults(){
  const parent=workspaceNav.source();
  if(parent?.[0]!=="投后管理"||parent[2]!=="收集中心")return {};
  const [,year,,term,mode]=parent;
  if(!year||!term)return {};
  if(sub==="财务情况"&&proj()&&!mode.startsWith("fund")){
   return {报表类型:term==="全年"?"年度报表":"季度报表",年度:year,期间:term};
  }
  if(sub==="定期报告"&&fund()&&mode.startsWith("fund")){
   return {报告年度:year,报告季度:term,报告分类:term==="全年"?"年度报告":"季度报告",上传日期:day()};
  }
  return {};
 }
 const rows=(r,k)=>db.notes[r.id]?.[k]||[];
 const show=x=>esc(first(x));
 const num=x=>x==null||x===""?"—":Number.isFinite(+x)?Number(x).toLocaleString("zh-CN",{maximumFractionDigits:4}):show(x);
 const link=(label,...a)=>btn(label,"cloudGo",JSON.stringify(a),"link");
 const section=(title,body,actions="",open=true)=>'<details class="rv-block" '+(open?"open":"")+'><summary><strong>'+esc(title)+'</strong><span>'+actions+'</span></summary>'+body+'</details>';
 function grid(r,keys){
  return '<dl class="rv-fields">'+keys.map(k=>'<div><dt>'+esc(k)+'</dt><dd>'+show(r[k])+'</dd></div>').join("")+'</dl>';
 }
 function header(r,tree){
  const f=fund(),isPost=!f&&projectDetailMode()==="post";
  const shortcut=f?(page==="自管基金"&&!scopedReader()?link("募资管理","募资管理",rid):"")+
   link("组合投后风险","投后管理",rid,"组合风险")+link("数据穿透","数据穿透",rid)+link("投资报告","投资报告",rid):committeeDesk.jump(r,"投委会")+(scopedReader()?"":btn("企业全景","ed-profile",r.id,"link"));
  const modes=f?"":'<div class="rv-modes" role="group" aria-label="切换项目档案">'+[["pre","投前"],["post","投后"]].map(([key,text])=>
   '<button type="button" data-a="archiveMode" data-v="'+key+'" aria-label="'+text+'档案" aria-pressed="'+(isPost===(key==="post"))+'">'+text+'<span>档案</span></button>').join("")+'</div>';
  const title=f?r.基金名称:r.项目名称;
  const strip=(items,selected,action,cls,label)=>'<div class="'+cls+'" role="group" aria-label="'+esc(label)+'">'+items.map(k=>
   '<button type="button" data-a="'+action+'" data-v="'+esc(k)+'" class="'+(k===selected?"active":"")+'" aria-pressed="'+(k===selected)+'">'+esc(k)+'</button>').join("")+'</div>';
  const tabs='<div class="rv-sections">'+modes+strip(Object.keys(tree),group,"detailGroup","rv-tabs","档案栏目")+'</div>'+
   (tree[group].length>1?strip(tree[group],sub,"detailSub","rv-subtabs",group+"子栏目"):"");
  const meta='<div class="rv-meta"><span class="rv-tag">'+show(f?r.基金状态:r.项目状态)+'</span>'+
   '<span>'+show(f?r.基金经理:r.项目经理)+' · '+show(r.管理平台)+'</span>'+
   '<div class="rv-related" role="group" aria-label="关联业务">'+shortcut+'</div></div>';
  const tools=personal.tools()+btn("业务动态","cyHistory","","link")+btn("编辑","edit",r.id);
  return '<div class="rv-header"><div class="rv-top"><div class="rv-id">'+esc((r.基金简称||r.企业简称||title||"档").slice(0,2))+'</div>'+
   '<div class="rv-title"><h1>'+show(title)+'</h1>'+meta+'</div><div class="rv-tools" role="group" aria-label="档案操作">'+tools+'</div></div>'+tabs+'</div>';
 }
 // A direct-only portfolio has no child-fund ledger. Show the actual positions
 // separately, without manufacturing a child fund or a completed payment.
 function related(r){
  const positions=rows(r,"已投项目信息");
  if(fund()&&sub==="已投子基金信息"&&positions.length){
   return '<div class="rv-context"><div class="bar"><strong>直接投资组合 · '+positions.length+' 个项目</strong>'+
    link("查看已投项目",page,r.id,"基金投资情况","已投项目信息")+'</div><p>该基金未登记下级基金。下表列出本基金直接投资的项目，金额单位为万元。</p>'+
    table(["项目名称","投资状态","首次出资日期","累计投资","最新估值"],positions.map(x=>{
     const p=investor.resolve(db,"已投项目信息",x);
     return [p?link(p.项目名称,"直投项目管理",p.id):show(x.项目名称),show(x.项目状态),show(x.首次出资日期),num(x["累计已投金额（万元）"]),num(x["最新估值（万元）"])];
    }))+'</div>';
  }
  if(pendingInvestment(r)&&["项目估值","资金流水","项目回收款"].includes(sub)){
   const info=sub==="项目估值"?["投前估值","投后估值","拟投资金额"]:sub==="项目回收款"?["拟投资金额","累计出资金额","投资方式"]:["出资主体","拟投资金额","累计出资金额"];
   const fields=["项目状态","投资轮次",...info];
   const step=link("查看"+r.项目状态,page,r.id,"投资流程",r.项目状态,"pre");
   return '<div class="rv-context"><div class="bar"><strong>投前方案 · '+show(r.企业简称)+'</strong>'+step+'</div>'+
    '<p>项目尚未出资，以下为拟投方案，金额单位为万元。'+({项目估值:"投后估值为本轮测算值。",资金流水:"实际付款后按凭证登记流水。",项目回收款:"收到分红或退出款后登记回收明细。"})[sub]+'</p>'+
    table(fields,[fields.map(k=>typeof r[k]==="number"?num(r[k]):show(r[k]))])+'</div>';
  }
  return "";
 }
 function overview(r){
  const f=fund();
  const jump=(text,g,s,mode="post")=>link(text,page,r.id,g,s,f?"":mode);
  const keys=f?fundFields:[...new Set([...fields.直投项目管理.split(" "),...enterpriseFields])];
  const main=(f?"基金类型 基金管理人 所属公司 所属部门 基金级别 成立时间":"企业全称 清科行业 投资轮次 投资方式 出资主体 首次出资日期").split(" ");
  const legal=["统一社会信用代码","法定代表人或执行事务合伙人",f?"工商登记时间":"成立日期",f?"基金注册地址":"注册地址"];
  if(pendingInvestment(r))main[5]="项目状态";
  const extra=keys.filter(k=>!main.includes(k)&&!legal.includes(k)&&
   !(pendingInvestment(r)&&k==="首次出资日期")&&!(r.是否上市==="否"&&["上市板块","股票代码"].includes(k)));
  const amounts=f?["基金认缴规模","基金实缴规模","已投资金额"]:["拟投资金额","累计出资金额","投后估值"];
  const stats='<div class="rv-amounts">'+amounts.map(k=>'<div>'+k+'<b>'+num(r[k])+'</b></div>').join("")+(f?'<div>实缴进度<b>'+(Number(r.基金认缴规模)>0&&r.基金实缴规模!=null&&r.基金实缴规模!==""?num(100*r.基金实缴规模/r.基金认缴规模)+"%":"—")+'</b></div>':"")+'</div>';
  const overview=section(f?"基金概况":"项目信息",stats+grid(r,main),'<small>金额单位 · 万元</small>');
  const portfolio=f?section("基金全景",fundLens.view(db,r,false,true)+investor.hierarchy(r,true),link("穿透分析 →","数据穿透",r.id)):section("项目进度",'<div class="rv-stages">'+flowOrder().map((s,i)=>link(s,page,r.id,"投资流程",s,"pre").replace('class="link"','class="link '+(s===r.项目状态?"now":i<flowOrder().indexOf(r.项目状态)?"past":"")+'"')).join("")+'</div>',jump("打开流程","投资流程",flowOrder().includes(r.项目状态)?r.项目状态:"","pre"));
  const preview=(title,g,k,cols,mode="post")=>{
   const list=rows(r,k);
   const body=list.length?table(cols,list.slice(0,4).map(row=>cols.map(c=>show(row[c])))):'<div class="rv-empty">暂未登记'+title+'</div>';
   return section(title+" · "+list.length,body,jump("查看全部 →",g,k,mode));
  };
  const activity=f?preview("投资人出资","投资人管理","认缴/实缴信息",["投资人名称","投资角色","认缴金额（万元）","实缴金额（万元）"])+preview("资金流水","运营管理","现金流",["发生时间","类型","发生金额（万元）","往来单位"]):preview("跟进记录","投后管理","项目跟进",["跟进日期","事项名称","跟进类型","记录人员"])+preview("经营数据","财务情况","财务情况",["报表期间","币种","本年累计营业收入","本年累计净利润"])+preview("重大风险","投后管理","重大风险事项",["发生日期","风险级别","风险内容","状态"]);
  const more=section("工商登记",grid(r,legal),btn("企业查询","companyInfo",rid,"link"))+section("更多档案字段",grid(r,extra),btn("变更记录","history","","link"),false);
  const quick=f?[["缴款通知","投资人管理"],["基金估值","运营管理"],["基金业绩","运营管理"],["基金分配","运营管理"],...(!scopedReader()?[["清算核对","退出管理"]]:[]),["定期报告","日常管理"]]:[["投后会议","投后管理"],["项目估值","权益管理"],["资金流水","权益管理"],["协议执行情况","投资协议"],["退出计划","投资退出"]];
  if(pendingInvestment(r))quick.splice(1,2,["项目跟进","投后管理"],["财务情况","财务情况"]);
  const shortcuts=(page==="自管基金"&&!scopedReader()?sourcingDesk.link(r):"")+(!f&&!scopedReader()&&typeof indicatorDesk!=="undefined"?'<div>'+indicatorDesk.link(r.id)+'<span>季度趋势 ›</span></div>':"")+quick.map(([k,g])=>'<div>'+jump(k,g,k)+'<span>'+(k==="清算核对"?"查看":rows(r,k).length)+' ›</span></div>').join("");
  const docs=rows(r,"文档资料"),log=rows(r,"变更记录").slice(0,5);
  const side='<div class="rv-side">'+section("相关业务",shortcuts)+section("文档资料 · "+docs.length,docs.slice(0,4).map(x=>'<p>'+show(first(x.文件名称,x.name))+'</p>').join("")||'<p>暂无归档文件</p>',jump("打开","文档资料","文档资料",f?"":projectDetailMode()))+section("最近变更",log.map(x=>'<p><b>'+show(x.操作)+'</b><br>'+show(x.填写人)+' · '+show(x.填写时间)+'</p>').join("")||'<p>暂无变更记录</p>',btn("更多","history","","link"))+'</div>';
  return '<div class="rv-layout"><div>'+overview+(f?section("基金生命周期",investmentReview.life(r),btn("基金对比","ir-compare",r.id,"link")):"")+customFields.detail(page,r)+(!f&&projectDetailMode()==="post"?section("企业经营画像",projectProfile.profile(db,r),btn("多期示例","pp-demo","","link")):"")+(f?'':section('集团持有路径',fundLens.reverse(db,r),link('企业反查 →','数据穿透','all')))+portfolio+activity+more+'</div>'+side+'</div>';
 }
 function collection(){
  const last=new Date(),q=Math.floor(last.getMonth()/3);
  const year=/^[0-9]{4}$/.test(rid)?rid:String(last.getFullYear()-(q?0:1));
  const quarters=["一季度","二季度","三季度","四季度","全年"],term=quarters.includes(sub)?sub:quarters[(q+3)%4];
  const isChild=detailMode.startsWith("fund"),missing=detailMode.endsWith("-missing");
  const mode=isChild?"fund":"equity";
  workspaceNav.setCollection(year,term,detailMode||mode);
  const route=(text,m,active)=>btn(text,"cloudGo",JSON.stringify(["投后管理",year,"收集中心",term,m]),active?"active":"");
  const items=isChild?allFunds().flatMap(f=>rows(f,"已投子基金信息").map(edge=>({owner:f,r:investor.resolve(db,"已投子基金信息",edge),label:edge.基金名称}))):db.直投项目管理.filter(p=>intakeCore.managed(db,p.项目状态)).map(r=>({r,label:r.项目名称}));
  const records=items.map(({owner,r,label})=>{
   const match=r&&rows(r,isChild?"定期报告":"财务情况").find(x=>isChild?String(x.报告年度)===year&&(term==="全年"?["全年","年度","年度报告","年报"].includes(x.报告季度||x.报告分类):[term,"第"+term,"Q"+(quarters.indexOf(term)+1)].includes(x.报告季度)):String(x.年度)===year&&x.期间===term);
   const status=!r?"待关联":match?"已录入":"待补";
   const dest=!r?[db.自管基金.includes(owner)?"自管基金":"参股基金",owner.id,"基金投资情况","已投子基金信息"]:isChild?[db.自管基金.includes(r)?"自管基金":"参股基金",r.id,"日常管理","定期报告"]:["直投项目管理",r.id,"财务情况","财务情况","post"];
   const primary=link(!r?"关联档案":match?"查看明细":"去补录",...dest);
   return {match,cells:[link(first(r?.基金名称,r?.项目名称,label),...dest),show(owner?.基金简称||owner?.基金名称||r?.出资主体),year+"年 "+term,'<span class="rv-tag '+(match?"":"pending")+'">'+status+'</span>',show(isChild?r?.基金经理:r?.项目经理),show(match?.上传日期||match?.填写时间),primary]};
  });
  const done=records.filter(x=>x.match).length;
  const select=(id,label,arr,value)=>'<select id="'+id+'" aria-label="'+label+'">'+arr.map(o=>'<option '+(o===value?"selected":"")+'>'+o+'</option>').join("")+'</select>';
  const years=Array.from(new Set([year,...Array.from({length:12},(_,i)=>String(last.getFullYear()-i))])).sort().reverse();
  return '<div class="rv-collect"><div class="rv-tabs">'+route("股权直投",missing?"equity-missing":"equity",!isChild)+route("子基金投资",missing?"fund-missing":"fund",isChild)+'</div><div class="rv-filter">'+select("rv-year","报告年度",years,year)+select("rv-term","报告期间",quarters,term)+(writable()?btn("批量识别财报","ed-batch"):"")+route("全部 "+records.length,mode,!missing)+route("待处理 "+(records.length-done),mode+"-missing",missing)+'</div><div class="rv-progress"><progress max="'+(records.length||1)+'" value="'+done+'"></progress>已录入 '+done+' / '+records.length+'　'+(isChild?"按母基金的投资记录核对下级基金定期报告":"按在管项目核对财务报表")+'</div>'+table([isChild?"子基金名称":"项目名称",isChild?"上级基金":"出资主体","报告期","状态","负责人","录入日期","操作"],records.filter(x=>!missing||!x.match).map(x=>x.cells))+'<p class="muted">状态依据本地档案，未向外部机构发送通知。'+(isChild?"同一子基金有多支出资基金时逐条展示。":"")+'</p></div>';
 }
 document.addEventListener("change",e=>{
  if(["rv-year","rv-term"].includes(e.target.id))navigate("投后管理",$("#rv-year").value,"收集中心",$("#rv-term").value,detailMode);
 });
 return {header,overview,collection,defaults,related};
})();
