"use strict";
const raiseDesk=(()=>{
 const stages=fundraising.stages;
 const button=(text,op,id="",css="link")=>btn(text,"raise-"+op,id,css);
 const go=(text,...args)=>btn(text,"cloudGo",JSON.stringify(args),"link");
 const money=x=>x==null?"—":x.toLocaleString("zh-CN",{maximumFractionDigits:6});
 let sandbox=null;
 const demo=()=>rid==="sample";
 function example(){
  const d=seed(),fund=d.自管基金[0].id;
  for(let i=0;i<4;i++){
   const base={fund,due:day(),amount:100*(i+1),note:"确认投资方向及决策安排",type:"机构",internal:"否",name:["示例产业资本","示例科创集团","示例发展基金","示例投资公司"][i]};
   const run=body=>fundraising.apply(d,{...base,...body},{name:actor(),role:"管理员"},day(),"lead-"+i);
   run({action:"raiseNew"});
   for(let j=1;j<=i;j++)run({action:"raiseFollow",id:"lead-"+i,advance:true,note:["","确认出资意向","已启动尽调","协议已签署"][j],contract:"DEMO-"+i,signed:day()});
  }
  return d;
 }
 const data=()=>demo()?(sandbox??=example()):db;
 const fund=()=>rid&&!demo()?data().自管基金.find(x=>x.id===rid):data().自管基金[0];
 const can=()=>demo()||writable();
 const find=id=>(data().settings.fundraising||[]).find(x=>x.id===id&&x.fund===fund().id);
 const route=(id="",filter="")=>navigate("募资管理",id,filter);
 function screen(){
  const f=fund();
  if(scopedReader())return panel("募资档案未开放给范围只读成员。");
  if(!f)return panel(rid?"未找到原基金，请返回募资管理重新选择。":"请先建立自管基金档案。");
  const options=db.自管基金.map(x=>'<option value="'+esc(x.id)+'" '+(!demo()&&f.id===x.id?"selected":"")+'>'+esc(x.基金简称||x.基金名称)+'</option>').join("");
  const rows=(data().settings.fundraising||[]).filter(x=>x.fund===f.id);
  const open=rows.filter(x=>x.stage<4),due=open.filter(x=>x.due<=day());
  const sum=xs=>money(xs.reduce((v,x)=>v+Math.round((x.amount||0)*1e6),0)/1e6);
  const card=(k,v)=>'<div>'+k+'<strong>'+v+'</strong></div>';
  const filters=[["全部机会",""],["到期跟进","到期"],["我负责的","本人"],["变更待复核","复核"],...stages.map((s,i)=>[s,String(i)])];
  const matches=x=>!group||(group==="复核"?waiting(x):group==="到期"?due.includes(x):group==="本人"?x.owner===actor():String(x.stage)===group);
  const view=rows.filter(matches).sort((a,b)=>(a.due||"9999").localeCompare(b.due||"9999"));
  return '<div class="cy-intro"><div><h1>募资管理</h1><span>按基金跟踪潜在投资人 · 单位万元</span></div><select aria-label="募资基金" id="raise-fund">'+options+'<option value="sample" '+(demo()?"selected":"")+'>独立演练 · 多阶段募资</option></select></div>'+
   panel('<div class="bar"><h3>'+esc(f.基金名称)+'</h3><div>'+(demo()?button("重置演练","reset"):go("打开认缴台账","自管基金",f.id,"投资人管理","认缴/实缴信息"))+"　"+(can()?button("新增募资机会","new","","primary"):"")+'</div></div>'+
    (demo()?'<p class="pp-alert">独立演练 · 所有操作仅在当前页面内存中生效，刷新后重置。</p>':"")+
    '<div class="fl-kpi">'+card("跟进中",open.length+" 家")+card("意向及尽调金额",sum(open.filter(x=>[1,2].includes(x.stage))))+card("签署待认缴",sum(open.filter(x=>x.stage===3)))+card("本流程已认缴",sum(rows.filter(x=>x.stage===4)))+'</div>'+
    '<div class="pills">'+filters.map(([s,k])=>button(s+(k==="到期"?" "+due.length:""),"filter",k,k===group?"active":"")).join("")+'</div>'+
    table(["投资人","阶段","金额（万元）","负责人","下次跟进","最近记录","操作"],view.map(x=>[button(x.name,"detail",x.id),esc(stages[x.stage]),money(x.amount),esc(x.owner),x.due?esc((x.due<day()?"逾期 · ":"")+x.due):"—",esc(x.history.at(-1).note.slice(0,34)),actions(x)]))+
    '<p class="pp-muted">已认缴仅统计从这里转入的记录，不含原有台账。每支基金同一投资人仅保留一条有效机会。</p>');
 }
 function actions(x){
  if(x.stage===4)return changeTools(x)+"　"+(demo()?button("核对认缴","detail",x.id):go("LP 运营报告","投资报告",x.fund,"LP 运营报告","","lp-"+x.entry));
  if(x.stage===5||!can())return button("查看","detail",x.id);
  return button("跟进","follow",x.id)+"　"+(x.stage===3?button("转认缴","convert",x.id):button("进入"+stages[x.stage+1],"advance",x.id));
 }
 function form(op,x){
  const fresh=op==="new",stop=op==="stop",sign=op==="advance"&&x.stage===2;
  const input=(label,k,v="",type="text",attrs="")=>'<label>'+label+'<input name="'+k+'" type="'+type+'" value="'+esc(v)+'" '+attrs+'></label>';
  const options=(k,label,arr)=>'<label>'+label+'<select name="'+k+'">'+arr.map(v=>'<option>'+esc(v)+'</option>').join("")+'</select></label>';
  const names=data().投资人库.map(r=>'<option value="'+esc(r.投资名称||"")+'"></option>').join("");
  modal((demo()?"演练 · ":"")+(fresh?"新增募资机会":stop?"终止募资机会":op==="advance"?"进入"+stages[x.stage+1]:"记录跟进"),
   '<p>'+esc(fund().基金名称)+(fresh?"":" · "+esc(x.name))+'</p><div class="fields">'+
   (fresh?input("投资人全称","name","","text",'list="raise-names" required maxlength="100"')+'<datalist id="raise-names">'+names+'</datalist>'+options("type","投资人类型",["机构","个人"])+options("internal","内部投资人",["否","是"]):"")+
   (!stop&&x?.stage!==3?input(sign?"协议认缴金额（万元）":"意向金额（万元）","amount",x?.amount??"","number",'step="0.000001" min="0.000001" '+(op==="advance"||x?.stage>0?"required":"")):"")+
   (sign?input("协议编号","contract","","text","required")+input("签署日期","signed",day(),"date",'required max="'+day()+'"'):"")+
   (stop?"":input("下次跟进","due",x?.due>=day()?x.due:day(),"date",'required min="'+day()+'"'))+
   '<label>'+(stop?"终止原因":"跟进内容")+'<textarea name="note" required maxlength="800"></textarea></label></div>'+button("确认保存","save",x?.id||"","primary"));
  $("#dialogForm").dataset.operation=op;
 }
 const waiting=x=>x.changes?.find(c=>c.status==="待复核");
 const mayReview=x=>waiting(x)&&(demo()||!team||(["审批人","管理员"].includes(team.user.role)&&actor()!==waiting(x).by));
 function changeTools(x){
  if(waiting(x))return mayReview(x)?button(!team||demo()?"模拟复核":"复核变更","review",x.id):'<span class="rv-tag pending">待复核</span>';
  return can()?button("追加认缴","add",x.id)+"　"+button("修订协议","revise",x.id):"";
 }
 function amendments(x){
  const all=[fundraising.versions(x)[0],...(x.changes||[])];
  return '<h3>协议版本 · 万元</h3>'+table(["协议编号","类型","签署日","生效日","变更前","变更后","状态","申请与复核"],all.map(c=>[
   esc(c.contract),c.kind,esc(c.signed),esc(c.effective),money(c.before),money(c.after),c.status||"首次登记",
   esc([c.by,c.submitted,c.note,c.reviewer,c.reviewed,c.comment].filter(Boolean).join(" · ")||"—")]))+changeTools(x);
 }
 function changeForm(x,op){
  const add=op==="add",last=fundraising.versions(x).at(-1);
  modal((demo()?"演练 · ":"")+(add?"追加认缴":"修订协议"),'<p>'+esc(x.name)+' · 当前认缴 '+money(x.amount)+' 万元</p><p>上版协议 '+esc(last.contract)+' · 生效于 '+esc(last.effective)+'</p>'+
   '<div class="fields"><label>补充协议编号<input name="contract" required maxlength="100"></label>'+
   '<label>'+(add?"追加金额":"修订后认缴总额")+'（万元）<input name="amount" type="number" step="0.000001" min="0.000001" required '+(add?"":'value="'+x.amount+'"')+'></label>'+
   '<label>签署日期<input type="date" name="signed" min="'+esc(last.signed)+'" max="'+day()+'" value="'+day()+'" required></label>'+
   '<label>生效日期<input type="date" name="effective" min="'+esc(last.effective)+'" max="'+day()+'" value="'+day()+'" required></label>'+
   '<label>变更原因<textarea name="note" maxlength="800" required></textarea></label></div><p id="raise-result" role="status"></p>'+
   '<p>通过复核后更新同一条认缴记录。实缴、基金规模和原签发版本保持不变。</p>'+button("提交复核","submitChange",x.id,"primary"));
  const form=$("#dialogForm"),amount=form.elements.amount;
  form.dataset.kind=add?"追加认缴":"协议修订";
  const calc=()=>{$("#raise-result").textContent=amount.value&&amount.validity.valid?"变更后认缴 "+money((Math.round(+amount.value*1e6)+(add?Math.round(x.amount*1e6):0))/1e6)+" 万元":""};
  amount.addEventListener("input",calc);calc();
 }
 function reviewForm(x){
  const c=waiting(x);
  modal((!team||demo()?"模拟复核 · ":"复核 · ")+c.kind,
   '<h3>'+esc(x.name)+'</h3><p>'+esc(fund().基金名称)+' · 申请人 '+esc(c.by)+'</p><p>补充协议 '+esc(c.contract)+' · 签署 '+esc(c.signed)+' · 生效 '+esc(c.effective)+'</p>'+
   '<p>认缴金额 '+money(c.before)+' → '+money(c.after)+' 万元</p><p>'+esc(c.note)+'</p>'+
   '<label>复核意见<textarea name="comment" required maxlength="500"></textarea></label><p>'+
   button("退回","rejectChange",x.id)+"　"+button("通过并更新台账","approveChange",x.id,"primary")+'</p>');
  $("#dialogForm").dataset.change=c.id;
 }
 function detail(x){
  const row=data().notes[x.fund]?.["认缴/实缴信息"]?.find(r=>r.id===x.entry&&r.募资来源===x.id);
  modal(escTitle(x),'<p>'+esc(fund().基金名称+" · "+x.owner+" · "+x.type)+'</p>'+
   (x.contract?'<p>协议 '+esc(x.contract)+' · 签署于 '+esc(x.signed)+'</p>':"")+
   (row?'<p>认缴 '+money(+row["认缴金额（万元）"])+' 万元 · 实缴 '+money(+row["实缴金额（万元）"])+' 万元</p>':"")+
   (x.stage===4?amendments(x):"")+table(["日期","经办人","阶段","金额","跟进内容","下次跟进"],x.history.map(h=>[esc(h.date),esc(h.by),stages[h.stage],money(h.amount),esc(h.note),esc(h.due||"—")]))+
   (can()&&x.stage<4?actions(x)+"　"+button("终止机会","stop",x.id):""));
 }
 const escTitle=x=>(demo()?"演练 · ":"")+x.name+" · "+stages[x.stage];
 async function save(body){
  if(!demo()&&team)await sharedSave("intake",body);
  else{
   const copy=structuredClone(data());
   fundraising.apply(copy,body,{role:"管理员",name:body.action==="raiseReview"?"模拟复核员":actor()},day(),uid());
   if(demo())sandbox=copy;else{localStorage.setItem(storage,JSON.stringify(copy));db=copy}
  }
  $("#modal").close();route(rid);notice(demo()?"演练已更新":"募资记录已更新");
 }
 document.addEventListener("change",e=>{if(e.target.id==="raise-fund")route(e.target.value)});
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="raise-"]');if(!el||page!=="募资管理"||scopedReader()||!fund())return;
  const op=el.dataset.a.slice(6),id=el.dataset.v,x=find(id);
  try{
   if(op==="filter")return route(rid,id);
   if(op==="reset"){sandbox=null;return route("sample")}
   if(op==="detail")return detail(x);
   if(op==="review"&&mayReview(x))return reviewForm(x);
   if(["approveChange","rejectChange"].includes(op)&&mayReview(x)){
    const form=$("#dialogForm");if(!form.reportValidity())return;
    el.disabled=true;
    return await save({action:"raiseReview",id,change:form.dataset.change,decision:op==="approveChange"?"通过":"退回",comment:form.elements.comment.value});
   }
   if(!can())return;
   if(op==="add"||op==="revise")return changeForm(x,op);
   if(op==="submitChange"){
    const form=$("#dialogForm");if(!form.reportValidity())return;
    el.disabled=true;
    return await save({...Object.fromEntries(new FormData(form)),action:"raiseAmend",kind:form.dataset.kind,id});
   }
   if(["new","follow","advance","stop"].includes(op))return form(op,x);
   if(op==="convert")return modal((demo()?"演练 · ":"")+"确认转入认缴台账",'<p>'+esc(fund().基金名称+" · "+x.name)+'</p><p>协议 '+esc(x.contract)+' · 认缴 '+money(x.amount)+' 万元</p><p>复用同名投资人或新建档案，实缴初始为零。不修改基金规模，不开通外部查阅权限。</p>'+button("确认登记认缴","confirm",id,"primary"));
   if(op==="confirm"){el.disabled=true;return await save({action:"raiseConvert",id})}
   if(op==="save"){
    const f=$("#dialogForm");if(!f.reportValidity())return;
    const mode=f.dataset.operation;
    el.disabled=true;await save({...Object.fromEntries(new FormData(f)),action:mode==="new"?"raiseNew":mode==="stop"?"raiseStop":"raiseFollow",advance:mode==="advance",fund:fund().id,id});
   }
  }catch(error){showFailure(error)}finally{el.disabled=false}
 });
 return {screen};
})();
