"use strict";
const commandCenter=(()=>{
 const standardBoards=["集团领导","基金运营","投后管理","财务分析","国资绩效","我的看板"];
 const cash=n=>n==null||n===""||!Number.isFinite(+n)?"—":Number(n).toLocaleString("zh-CN",{maximumFractionDigits:4});
 const sum=(rows,k)=>rows.reduce((a,r)=>a+(Number(r[k])||0),0);
 const go=(label,...args)=>btn(label,"cloudGo",JSON.stringify(args),"link");
 const kind=f=>db.自管基金.includes(f)?"自管基金":"参股基金";
 const fundLink=f=>go(f.基金简称||f.基金名称,kind(f),f.id);
 const projectLink=p=>p?go(p.项目名称,"直投项目管理",p.id,"企业概况","","post"):"项目已移除";
 const activeRisk=r=>intakeCore.openRisk(r);
 function aggregates(data,root){
  const fs=root?[root]:[...data.自管基金,...data.参股基金];
  const graph=root?investor.trace(data,root):null;
  const ps=root?[...new Set(graph.companies.flatMap(c=>[...c.projects]))]:data.直投项目管理;
  const ids=new Set([...fs,...ps,...(graph?.rows.filter(x=>x.t&&!x.warning).map(x=>x.t)||[])].map(r=>r.id));
  const claims=(data.settings.policyClaims||[]).filter(c=>!root||root.id===c.fund);
  const tasks=(data.settings.intake||[]).filter(t=>ids.has(t.target)&&t.status!=="已取消");
  const risks=ps.flatMap(p=>(data.notes[p.id]?.重大风险事项||[]).filter(activeRisk).map(r=>({p,r})));
  const flows=fs.flatMap(f=>(data.notes[f.id]?.现金流||[]).map(r=>({f,...r})));
  const fees=fs.flatMap(f=>(data.notes[f.id]?.基金管理费||[]).map(r=>({f,...r})));
  const approved=claims.filter(c=>c.status==="已认定");
  const target="返投目标金额（万元）";
  const targets=fs.filter(f=>Number(f[target])>0);
  const goal=sum(targets,target),recognized=sum(approved,"amount");
  const numerator=sum(approved.filter(c=>targets.some(f=>f.id===c.fund)),"amount");
  return {fs,ps,claims,tasks,risks,flows,fees,goal,recognized,targets,rate:goal?100*numerator/goal:null};
 }
 function model({principal,proceeds,hurdle,carry,days,base,fee}){
  if([principal,proceeds,hurdle,carry,days,base,fee].some(n=>!Number.isFinite(n)||n<0)||Math.max(hurdle,carry,fee)>100||!Number.isInteger(days))throw Error("请输入非负数，天数为整数，比例不超过 100%");
  const capital=Math.min(principal,proceeds),preferred=Math.min(proceeds-capital,principal*hurdle/100*days/365);
  const residual=proceeds-capital-preferred,gp=residual*carry/100;
  return {capital,preferred,lp:residual-gp,gp,management:base*fee/100*days/365};
 }
 function calculator(){
  const fields=[["principal","未返还本金"],["proceeds","可分配资金"],["hurdle","年化门槛（%）"],["carry","超额收益分成（%）"],["days","计提天数"],["base","管理费计提基数"],["fee","年管理费率（%）"]];
  return '<div class="cc-calc"><h3>收益分配与管理费试算</h3><p>金额单位为万元。单期单笔、按实际天数 / 365 单利，不设追补。管理费单列，不从分配款再次扣除。试算不写入财务账。</p><div class="in-fields">'+fields.map(([k,t])=>'<label>'+t+'<input type="number" min="0" step="any" name="'+k+'"></label>').join("")+'</div>'+btn("测算分配","cc-calc","","primary")+'<div role="status" id="cc-result"></div></div>';
 }
 function screen(){
  const boards=scopedReader()?standardBoards:[...standardBoards,...strategyDesk.tabs];
  const current=boards.includes(group)?group:boards[0],root=allFunds().find(f=>f.id===rid),index=boards.indexOf(current);
  const {fs,ps,tasks,claims,risks,fees,goal,recognized,targets,rate}=aggregates(db,root);
  const target="返投目标金额（万元）";
  const late=tasks.filter(t=>["待填报","已退回"].includes(t.status)&&t.due<day());
  const paid="实付管理费（万元）",due="本期应付管理费（万元）";
  const fundTable=()=>table(["基金","认缴","实缴","已投资","返投目标","已认定","底稿"],fs.map(f=>[fundLink(f),cash(f.基金认缴规模),cash(f.基金实缴规模),cash(f.已投资金额),cash(f[target]),cash(sum(claims.filter(c=>c.fund===f.id&&c.status==="已认定"),"amount")),go("穿透","数据穿透",f.id)+"　"+go("季报","投资报告",f.id,"基金经营季报")+"　"+go("现金流",kind(f),f.id,"运营管理","现金流")]));
  const riskTable=()=>table(["项目","风险","级别","发生日期","处理"],risks.map(({p,r})=>[projectLink(p),esc(r.风险内容),esc(r.风险级别),esc(r.发生日期),go(intakeCore.riskState(r)||"查看","直投项目管理",p.id,"投后管理","重大风险事项","post")]));
  const taskTable=list=>table(["主体","报告期","负责人","截止日","状态"],list.map(t=>[esc(t.name),esc(t.period),esc(t.manager),esc(t.due),go(t.status,"投后管理","","报送任务",t.status)]));
  const feeTable=()=>table(["基金","缴付期间","应付","实付","状态"],fees.map(x=>[go(x.f.基金简称||x.f.基金名称,kind(x.f),x.f.id,"运营管理","基金管理费"),esc(x.缴付期间),cash(x[due]),cash(x[paid]),esc(x.状态)]));
  const claimTable=()=>table(["申报基金","项目","地区","金额","凭证","状态","核对"],claims.map(c=>[esc(allFunds().find(f=>f.id===c.fund)?.基金名称||"—"),projectLink(db.直投项目管理.find(p=>p.id===c.project)),esc(c.region),cash(c.amount),esc(c.evidence),esc(c.status),btn("查看","cc-review",c.id,"link")]));
  const projects=()=>table(["项目","行业","阶段","负责人","底稿"],ps.map(p=>[projectLink(p),esc(p.清科行业||"—"),esc(p.项目状态),esc(p.项目经理),go("财务报表","直投项目管理",p.id,"财务情况","财务情况","post")+"　"+go("协议","直投项目管理",p.id,"投资流程","协议签订","pre")+"　"+go("文档","直投项目管理",p.id,"文档资料","文档资料","post")]));
  const metrics=[
   [["基金认缴",sum(fs,"基金认缴规模"),fundTable],["基金实缴",sum(fs,"基金实缴规模"),fundTable],["项目档案",ps.length,projects],["未关闭风险",risks.length,riskTable]],
   [["基金数量",fs.length,fundTable],["已投资金额",sum(fs,"已投资金额"),fundTable],["应付管理费",sum(fees,due),feeTable],["实付管理费",sum(fees,paid),feeTable]],
   [["有效报送任务",tasks.length,()=>taskTable(tasks)],["逾期未交",late.length,()=>taskTable(late)],["待审核",tasks.filter(t=>t.status==="待审核").length,()=>taskTable(tasks.filter(t=>t.status==="待审核"))],["未关闭风险",risks.length,riskTable]],
   [],
   [["返投目标",goal||null,fundTable],["已认定",recognized,claimTable],["目标完成率",rate==null?"—":cash(rate)+"%",fundTable],["待认定",claims.filter(c=>c.status==="待审核").length,claimTable]]
  ][index]||[];
  const selected=metrics.find(m=>m[0]===sub)||metrics[0],demo=rid===cashAudit.demoId;
  const boardLink=t=>btn(t,"cloudGo",JSON.stringify(["驾驶舱",demo?"":rid,t]),t===current?"active":"");
  const tabs=scopedReader()?boards.map(boardLink).join(""):[["业务看板",boards.slice(0,6)],["组合工具",boards.slice(6)]].map(([title,items])=>'<div class="op-board-row"><small>'+title+'</small>'+items.map(boardLink).join("")+'</div>').join("");
  const select='<select id="cc-fund" aria-label="驾驶舱基金"><option value="">全部基金</option>'+allFunds().map(f=>'<option value="'+esc(f.id)+'" '+(f===root?"selected":"")+'>'+esc(kind(f)+' · '+(f.基金简称||f.基金名称))+'</option>').join("")+'</select>';
  if(index>=standardBoards.length){
   const filter=current==="现金流预测";
   const chosen=root||(filter?fs[0]:null);
   const selector=filter?'<select id="cc-fund" aria-label="驾驶舱基金">'+allFunds().map(f=>'<option value="'+esc(f.id)+'" '+(f===chosen?"selected":"")+'>'+esc(kind(f)+' · '+(f.基金简称||f.基金名称))+'</option>').join("")+'</select>':select;
   return '<div class="cy-intro"><div><h1>经营驾驶舱</h1><span>人民币万元 · '+current+'</span></div>'+selector+'</div>'+panel('<div class="pills sd-tabs">'+tabs+'</div>')+strategyDesk.pageContent(current,chosen,fs,ps);
  }
  if(current==="我的看板")return myBoard.screen({fs,ps},root,tabs,select);
  if(index===3){
   const description=demo?"独立模拟数据 · 含一笔回单差异，不写入业务库":root?"仅统计本基金的现金流":"全部基金逐档加总，未抵销内部交易";
   return '<div class="cy-intro"><div><h1>经营驾驶舱</h1><span>金额单位 · 万元　/　'+description+'</span></div>'+(demo?"":select)+'</div>'+
    panel('<div class="bar iv"><div class="pills">'+tabs+'</div></div>'+cashAudit.ledger())+
    (demo?"":panel('<h3>管理费应付减实付 · '+cash(sum(fees,due)-sum(fees,paid))+' 万元</h3><p>按管理费台账全部期间统计，不随流水日期改变。</p>'+feeTable())+
     panel((root?go("按投资人测算分配 →",kind(root),root.id,"运营管理","基金分配"):"选择单支基金后可进入按投资人分配。")+calculator()));
  }
  const chart=metrics.map(m=>'<button type="button" class="'+(selected===m?"selected":"")+'" data-a="cloudGo" data-v="'+esc(JSON.stringify(["驾驶舱",rid,current,m[0],detailMode]))+'">'+m[0]+'　↘<strong>'+(typeof m[1]==="string"?m[1]:cash(m[1]))+'</strong></button>').join("");
  return '<div class="cy-intro"><div><h1>经营驾驶舱</h1><span>金额单位 · 万元　/　'+(root?"单支基金与关联项目":index===0&&!scopedReader()?"组合按季度合并，当前档案逐支汇总":"全库逐档加总，含母子基金，未抵销内部投资")+'</span></div>'+select+'</div>'+panel('<div class="bar iv"><div class="pills">'+tabs+'</div></div>'+(index===0&&!scopedReader()?strategyDesk.leadership(root,fs,sub):'')+'<div class="cc-grid">'+chart+'</div><div class="bar"><h3>'+selected[0]+' · 明细</h3>'+(index===2?go("管理报送","投后管理","","报送任务"):index===4?btn("申报返投","cc-claim","","primary"):"")+'</div>'+selected[2]()+(index===4?'<p>仅已设置目标的 '+targets.length+' 支基金参与完成率计算。返投目标在基金编辑页维护。</p>'+(selected[2]===claimTable?"":claimTable()):""))+(index===4?(scopedReader()?"":strategyDesk.policy(root,fs))+policyDesk.dashboard(root):"")+(index===1&&root?panel(fundLens.view(db,root)):"")+(index===0&&!root?'<details><summary>更多统计与分析</summary>'+cloud.mix()+cockpit()+overview()+'</details>':"");
 }
 document.addEventListener("change",e=>{if(e.target.id==="cc-fund")navigate("驾驶舱",e.target.value,group,sub,detailMode)});
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="cc-"]');if(!el||el.disabled)return;
  const a=el.dataset.a.slice(3),id=el.dataset.v;
  el.disabled=true;
  try{
   if(a==="calc"){
    const fields=[...document.querySelectorAll(".cc-calc input")];
    $("#cc-result").textContent="";
    const result=model(Object.fromEntries(fields.map(f=>[f.name,f.value===""?NaN:+f.value])));
    $("#cc-result").innerHTML=table(["返还本金","优先收益","投资人超额收益","管理人分成","管理费"],[Object.values(result).map(cash)]);return;
   }
   if(a==="claim"){
    const select=(list,k,selected)=>'<select name="'+k+'">'+list.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===selected?"selected":"")+'>'+esc(r.基金名称||r.项目名称)+'</option>').join("")+'</select>';
    return modal("返投申报",'<div class="in-fields"><label>基金'+select(allFunds(),"fund",rid)+'</label><label>项目'+select(db.直投项目管理,"project")+'</label><label>地区<input name="region"></label><label>申报金额（万元）<input type="number" name="amount" step="any"></label><label>凭证编号<input name="evidence"></label><label>认定依据<textarea name="basis"></textarea></label></div>'+btn("提交复核","cc-submit","","primary"));
   }
   if(a==="review"){
    const c=db.settings.policyClaims.find(x=>x.id===id);
    return modal("返投认定",table(["项目","内容"],[["地区",esc(c.region)],["金额（万元）",cash(c.amount)],["凭证编号",esc(c.evidence)],["认定依据",esc(c.basis)],["申报",esc(c.author+" · "+c.date)],["状态",esc(c.status)]])+(c.status==="待审核"?'<label>认定意见<textarea id="cc-reason"></textarea></label>'+btn("退回","cc-decline",id)+btn("确认认定","cc-recognize",id,"primary"):'<p>'+esc(c.reviewer+" · "+c.reviewed+" · "+c.reason)+'</p>'));
   }
   if(a==="submit"){
    const values=Object.fromEntries(new FormData($("#dialogForm")));
    await intakeDesk.mutation({...values,action:"claim",amount:Number(values.amount)});
   }else await intakeDesk.mutation({action:a,id,reason:$("#cc-reason").value});
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {screen,aggregates,model};
})();
