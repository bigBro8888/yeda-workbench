"use strict";
const personal=(()=>{
 const kinds=["自管基金","参股基金","直投项目管理"];
 const key=name=>(typeof demoData==="undefined"?"yeda.personal.":demoData.storageKey("yeda.personal."))+JSON.stringify([!!team,actor(),name]);
 const read=name=>{try{const value=localStorage.getItem(key(name));
  if(value===null&&typeof showingDemo!=="undefined"&&showingDemo&&["stars","recent"].includes(name))return [["自管基金","自管基金0"],["直投项目管理","P0"],["参股基金","参股基金0"]];
  const data=JSON.parse(value);return Array.isArray(data)?data:[]}catch{return []}};
 const write=(name,items)=>localStorage.setItem(key(name),JSON.stringify(items));
 const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
 const current=()=>[page,rid];
 const find=([k,id])=>kinds.includes(k)&&db[k].find(r=>r.id===id);
 const title=r=>r.基金简称||r.基金名称||r.项目名称;
 const action=(text,a,id="",cls="link")=>btn(text,"desk-"+a,id,cls);
 const jump=(text,...parts)=>btn(text,"cloudGo",JSON.stringify(parts),"link");
 const notes=()=>db.settings.collaboration||[];
 function shell(){
  const c=current();
  if(find(c))write("recent",[c,...read("recent").filter(p=>!equal(p,c))].slice(0,12));
  const home=document.querySelector('#menu [data-v="首页"]');
  if(home)home.insertAdjacentHTML("afterend",'<button type="button" data-a="desk-library"><i>☆</i>收藏与最近访问</button>');
 }
 function tools(){
  return action(read("stars").some(p=>equal(p,current()))?"★ 已收藏":"☆ 收藏","star")+action("讨论与跟进","talk");
 }
 function library(){
  const group=(name,label)=>'<h3>'+label+'</h3><div class="desk-links">'+(read(name).filter(find).map(p=>action(p[0]+" · "+title(find(p)),"open",JSON.stringify(p))).join("")||"暂无记录")+'</div>';
  modal("个人空间",group("stars","我的收藏")+group("recent","最近访问")+action("清空最近访问","clear"));
 }
 function myRisks(){
  const role=team?.user.role||"管理员";
  return intakeDesk.cases().filter(x=>x.status!=="已销号"&&(x.status==="待复核"?["管理员","审批人"].includes(role)&&(!team||x.events.at(-1)?.actor!==actor()):x.owner?x.owner===actor()||!team:["管理员","经办人"].includes(role)));
 }
 function home(){
  const favorites=read("stars").filter(find);
  const mine=notes().filter(x=>!x.signal&&x.assignee===actor()&&!x.closed);
  const tasks=(db.settings.intake||[]).filter(t=>!["已完成","已取消","整改中"].includes(t.status)&&(t.manager===actor()||(t.status==="待审核"&&["管理员","审批人"].includes(team?.user.role))));
  const reviews=(db.settings.fundraising||[]).flatMap(x=>(x.changes||[]).filter(c=>c.status==="待复核"&&(!team||(["审批人","管理员"].includes(team.user.role)&&c.by!==actor()))).map(c=>["待复核","认缴变更",esc(x.name+" · "+c.kind),jump("复核","募资管理",x.fund,"复核")]));
  const rows=[...liquidationDesk.inbox(),...capitalDesk.inbox(),...governanceDesk.inbox(),...dealDesk.inbox(),...clauseDesk.inbox(),...resolutionDesk.inbox(),...diligenceDesk.inbox(),...reviews,...(db.settings.fundraising||[]).filter(x=>x.owner===actor()&&x.stage<4).map(x=>[x.due,"募资跟进",esc(x.name+" · "+fundraising.stages[x.stage]),jump("跟进","募资管理",x.fund,"本人")]),...myRisks().map(x=>[x.due||"待分派","风险整改",esc(x.name+" · "+x.status+" · "+x.text),btn("处置","inbox-resolve",x.id,"link")]),...mine.map(x=>[x.due,"跟进",jump(x.text,x.kind,x.target),action("处理","resolve",x.id)]),...tasks.map(t=>[t.due,"季度报送",esc([t.name,t.period,t.status,intakeCore.alertFor(t,day())].filter(Boolean).join(" · ")),jump("查看","投后管理","","报送任务",t.status)])].sort((a,b)=>a[0].localeCompare(b[0]));
  const alerts=riskMonitor.signals(db,day());
  const workRow=([d,...rest])=>[(d<day()?"逾期 · ":"")+esc(d),...rest];
  return (alerts.length?panel('<div class="bar"><h3>在管项目监测 · '+alerts.length+' 条线索</h3>'+jump("核对并交办 →","投后管理","","风险监测")+'</div><p>'+esc([...new Set(alerts.map(x=>x.type))].map(k=>k+" "+alerts.filter(x=>x.type===k).length).join("　·　"))+'</p>',"monitor-line"):"")+(favorites.length?panel('<div class="bar"><h3>我的收藏</h3>'+action("管理","library")+'</div><div class="desk-links">'+favorites.slice(0,8).map(p=>jump(title(find(p)),...p)).join("")+'</div>'):"")+(rows.length?panel('<div class="bar"><h3>我负责的事项 · '+rows.length+'</h3>'+action("下载日历","calendar")+'</div>'+table(["截止日","类型","事项","操作"],rows.slice(0,5).map(workRow))+(rows.length>5?'<details class="more-work"><summary>查看其余 '+(rows.length-5)+' 项</summary>'+table(["截止日","类型","事项","操作"],rows.slice(5).map(workRow))+'</details>':"")):"");
 }
 function calendar(){
  const safe=s=>String(s).replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/[,;]/g,"\\$&");
  const items=notes().filter(x=>!x.signal&&x.assignee===actor()&&!x.closed).map(x=>[x.id,x.due,x.text]);
  for(const x of db.settings.fundraising||[])if(x.owner===actor()&&x.stage<4)items.push([x.id,x.due,x.name+" · 募资跟进"]);
  for(const t of governanceDesk.reminders())items.push([t.id,t.end,t.label]);
  for(const t of clauseDesk.mine())items.push(["cl-"+t.id,t.due,t.name+" · "+t.title]);
  for(const t of resolutionDesk.mine())items.push(["res-"+t.id,t.due,t.subject+" · "+t.title]);
  for(const x of myRisks())if(x.due)items.push([x.id,x.due,x.name+" · 风险整改 · "+x.status]);
  for(const m of db.settings.committees||[])if(m.status==="表决中"&&(m.author===actor()||m.members.includes(actor())))items.push([m.id,m.date,m.subject]);
  for(const t of db.settings.intake||[])if(!["已完成","已取消","整改中"].includes(t.status)&&(t.manager===actor()||(t.status==="待审核"&&["管理员","审批人"].includes(team?.user.role))))items.push([t.id,t.due,t.name+" · "+t.period+" 报送"]);
  if(!items.length)throw Error("暂无可导出的事项");
  const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Investment Management System//Calendar//ZH",...items.flatMap(([id,d,t])=>["BEGIN:VEVENT","UID:"+safe(id)+"@yeda.local","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+d.replaceAll("-",""),"SUMMARY:"+safe(t),"END:VEVENT"]),"END:VCALENDAR"];
  const folded=lines.map(line=>{let out="",count=0;for(const ch of line){const n=new TextEncoder().encode(ch).length;if(count+n>74){out+="\r\n ";count=1}out+=ch;count+=n}return out}).join("\r\n");
  download(new Blob([folded+"\r\n"],{type:"text/calendar;charset=utf-8"}),systemName+"-工作日历.ics");
 }
 function search(term){
  if(!term)return "";
  const hits=[];
  for(const k of kinds)for(const r of db[k]){
   for(const [section,items] of Object.entries(db.notes[r.id]||{})){
    if(!Array.isArray(items))continue;
    for(const x of items){
     const values=[x.合同名称,x.文件名称,x.报告名称,x.投资人名称,x.事项名称,x.协议名称,x.参会人,x.填写人,x.上传人,x.备注].filter(Boolean);
     const text=values.find(v=>String(v).toLowerCase().includes(term));if(!text)continue;
     const post=k===kinds[2]&&section!=="文档资料"&&Object.values(projectPostGroups).some(list=>list.includes(section));
     const tree=k!==kinds[2]?{...detailGroups,投资流程:flowOrder(k)}:post?projectPostGroups:{"投资流程":flowOrder(),"文档资料":["文档资料"]};
     const g=Object.keys(tree).find(group=>tree[group].includes(section));
     if(g)hits.push(jump(title(r)+" · "+section+" · "+String(text).slice(0,70),k,r.id,g,section,post?"post":""));
     if(hits.length>=30)break;
    }
    if(hits.length>=30)break;
   }
   if(hits.length>=30)break;
  }
  const reports=[quarterly.title,"基金投资报告","LP 运营报告","投后风险报告",...reportLibrary.titles].filter(x=>x.toLowerCase().includes(term));
  return (reports.length?"<h2>投资报告</h2>"+reports.map(t=>jump(t,"投资报告","",t)).join(""):"")+(hits.length?"<h2>档案与业务记录</h2>"+hits.join(""):"");
 }
 async function talk(){
  const k=page,target=rid,people=team?await teamRequest("colleagues"):[actor()];
  if(k!==page||target!==rid)return;
  const items=notes().filter(n=>n.kind===k&&n.target===target);
  modal("讨论与跟进 · "+title(record()),(writable()?'<label>讨论内容<textarea name="text" maxlength="1500"></textarea></label><div class="in-fields"><label>交办给<select name="assignee"><option value="">仅评论</option>'+people.map(p=>'<option>'+esc(p)+'</option>').join("")+'</select></label>'+input("截止日期","")+'</div>'+action("发布到内部档案","comment","","primary"):"")+items.map(x=>'<section class="desk-note"><b>'+esc(x.author+" · "+x.date)+'</b><p>'+esc(x.text)+'</p>'+(x.kind==="直投项目管理"&&!x.signal?btn("讨论详情 · "+(x.replies||[]).length+" 条回复","ps-thread",x.id,"link"):"")+(x.assignee?'<small>'+esc(x.assignee+" · "+x.due+" · "+(x.closed?"已完成 · "+x.result:x.remedy?.status||"待处理"))+'</small>'+(!x.closed&&x.assignee===actor()?action("处理","resolve",x.id):""):"")+'</section>').join(""));
 }
 document.addEventListener("click",async e=>{
  const el=e.target.closest('[data-a^="desk-"]');if(!el||el.disabled)return;
  el.disabled=true;
  try{
   const a=el.dataset.a.slice(5),id=el.dataset.v;
   if(a==="library")return library();
   if(a==="calendar")return calendar();
   if(a==="open"){$("#modal").close();return navigate(...JSON.parse(id))}
   if(a==="clear"){write("recent",[]);return library()}
   if(a==="star"){
    const items=read("stars"),c=current();
    write("stars",items.some(p=>equal(p,c))?items.filter(p=>!equal(p,c)):[c,...items]);render();return;
   }
   if(a==="talk")return await talk();
   if(a==="resolve"&&notes().find(x=>x.id===id)?.signal)return intakeDesk.resolve(id);
   if(a==="resolve")return modal("反馈处理结果",'<p>'+esc(notes().find(x=>x.id===id)?.text)+'</p><textarea name="result" maxlength="1000"></textarea>'+action("完成跟进","finish",id,"primary"));
   const b=Object.fromEntries(new FormData(el.form));
   if(a==="comment")await intakeDesk.mutation({action:a,kind:page,target:rid,text:b.text,assignee:b.assignee,due:b.截止日期});
   if(a==="finish")await intakeDesk.mutation({action:a,id,result:b.result});
  }catch(err){showFailure(err)}finally{el.disabled=false}
 });
 return {shell,tools,home,search,action};
})();
