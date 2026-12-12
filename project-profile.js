"use strict";
const projectProfile=(()=>{
 const types=["年度报表","半年度报表","季度报表","月度报表"];
 const count=[1,2,4,12];
 const amount=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)?null:+v;
 const fmt=v=>v==null?"—":v.toLocaleString("zh-CN",{maximumFractionDigits:2});
 const pct=v=>v==null?"—":fmt(v)+"%";
 const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const ratio=(a,b)=>a!=null&&b>0?a/b*100:null;
 const label=(t,n)=>Math.floor(n/count[t])+["年","H","Q","-"][t]+(t===0?"":String(n%count[t]+1).padStart(t===3?2:1,"0"));
 function period(r){
  const t=types.indexOf(r.报表类型),y=String(r.年度);
  if(t<0||!/^20\d\d$/.test(y))return null;
  let i=0;
  if(t===1)i=["上半年","下半年"].indexOf(r.期间);
  if(t===2)i=(quarterly.index(y+"年"+r.期间)??-1)%4;
  if(t===3)i=/^(0?[1-9]|1[012])月$/.test(r.期间)?parseInt(r.期间)-1:-1;
  if(i<0)return null;
  const n=+y*count[t]+i;
  return {t,n,id:t+"/"+n,text:label(t,n),end:new Date(Date.UTC(+y,(i+1)*12/count[t],0)).toISOString().slice(0,10)};
 }
 const fields=["本年累计营业收入","本年累计净利润","经营性现金流净额","总资产","总负债","货币资金"];
 function model(d,p,id="",single=false){
  const notes=d.notes[p.id]||{},sheets=notes.财务情况||[];
  const valid=sheets.map(period).filter(Boolean);
  const options=[...new Map(valid.map(x=>[x.id,x])).values()].sort((a,b)=>b.end.localeCompare(a.end)||a.t-b.t);
  const selected=options.find(x=>x.id===id)||options[0];
  const base={options,selected,invalid:sheets.length-valid.length};
  if(!selected)return base;
  const {t,n}=selected,f=count[t];
  const at=(rows,k)=>rows.filter(r=>period(r)?.id===t+"/"+k);
  const cur=at(sheets,n),currency=cur.length===1?cur[0].币种:"";
  const normalize=(rows,k)=>{
   const list=at(rows,k),r=list[0];
   if(list.length!==1)return {gap:list.length?"多份报表待核":"缺报"};
   if(!currency||!r.币种)return {gap:"币种缺失"};
   if(r.币种!==currency)return {gap:"币种不一致"};
   return {r};
  };
  function read(rows,k){
   const {r,gap}=normalize(rows,k);
   const prior=single&&t===2&&k%4!==0?normalize(rows,k-1):null;
   const values=fields.map((key,i)=>{
    const a=amount(r?.[key]);
    if(!prior||i>=2)return a;
    const b=amount(prior.r?.[key]);
    return a==null||b==null?null:a-b;
   });
   const [sales,profit,cash,assets,debt,balance]=values;
   return {text:label(t,k),sales,profit,cash,assets,debt,balance,margin:ratio(profit,sales),leverage:ratio(debt,assets),
    gap:gap||(prior?.gap?"上季"+prior.gap:sales==null||profit==null?"营收或净利字段不全":""),r,previous:prior?.r};
  }
  const current=read(sheets,n),last=read(sheets,n-f);
  const history=Array.from({length:t===0?5:8},(_,i)=>read(sheets,n-(t===0?4:7)+i));
  const industry=p.清科行业||p.所属行业;
  const peers=new Map();
  if(industry)for(const other of d.直投项目管理){
   const key=investor.entityKey(other);
   if(key===investor.entityKey(p)||(other.清科行业||other.所属行业)!==industry)continue;
   if(!peers.has(key))peers.set(key,[]);
   peers.get(key).push(...(d.notes[other.id]?.财务情况||[]));
  }
  const margins=[...peers.values()].map(rows=>read(rows,n).margin).filter(Number.isFinite).sort((a,b)=>a-b);
  const m=margins.length;
  const median=m>=3?(margins[Math.floor((m-1)/2)]+margins[Math.floor(m/2)])/2:null;
  return {...base,current,last,history,currency,industry,median,peers:m};
 }
 function profile(d,p,id="",single=false,demo=false){
  const state=model(d,p,id,single),{selected,options,invalid}=state;
  const link=(g,s,text=s)=>demo?(text===s?esc(s):""):btn(text,"cloudGo",JSON.stringify(["直投项目管理",p.id,g,s,"post"]),"link");
  const hint=invalid?'<p class="pp-alert">'+invalid+' 条财务记录缺少有效期间，未参加比较。</p>':"";
  let body=hint+(demo?'<p class="pp-alert">独立模拟数据 · 仅供演示，未写入项目档案</p>':"");
  if(selected){
   const {current:c,last,history,currency,industry,median,peers}=state;
   const quarter=selected.t===2;
   single=single&&quarter;
   const mode=single?"单季":"年内累计";
   const select='<select aria-label="画像报表期间" data-pp="period">'+options.map(o=>'<option value="'+o.id+'" '+(o===selected?"selected":"")+'>'+o.text+'</option>').join("")+'</select>';
   const toggle=quarter?'<select aria-label="营收和净利润口径" data-pp="mode"><option>年内累计</option><option '+(single?"selected":"")+'>单季</option></select>':"";
   const growth=(v,b)=>v==null||!(b>0)?"同比不可比":"同比 "+pct((v-b)/b*100);
   const card=(label,value,note)=>'<div><span>'+label+'</span><b>'+value+'</b><small>'+note+'</small></div>';
   body+='<div class="pp-controls">'+select+toggle+'<span>'+esc(currency||"币种待核")+' · 金额单位为万元</span>'+link("财务情况","财务情况","查财报 →")+'</div>'+
    (c.gap?'<p class="pp-alert">'+esc(c.gap)+'，未确认字段显示为 —。</p>':"")+
    '<div class="pp-kpis">'+card(mode+"营收",fmt(c.sales),growth(c.sales,last.sales))+card(mode+"净利润",fmt(c.profit),growth(c.profit,last.profit))+
    card("净利率",pct(c.margin),c.margin==null||last.margin==null?"同比不可比":"同比变化 "+fmt(c.margin-last.margin)+" 个百分点")+
    card("资产负债率",pct(c.leverage),"期末货币资金 "+fmt(c.balance))+'</div>';
   const flags=[];
   if(c.profit<0)flags.push("本期亏损");
   if(c.sales!=null&&last.sales!=null&&c.sales>last.sales&&c.profit!=null&&last.profit!=null&&c.profit<last.profit)flags.push("营收同比上升，净利润下降");
   if(c.assets!=null&&c.debt!=null&&c.debt>c.assets)flags.push("期末负债超过资产");
   if(c.cash<0)flags.push("报表经营性现金流净额为负");
   if(flags.length)body+='<p class="pp-alert">经营提示 · '+flags.join("　/　")+'</p>';
   if(history.filter(h=>h.sales!=null||h.profit!=null).length>1)
    body+=reportCharts.trend(mode+"经营趋势",history.map(h=>h.text),[{name:"营业收入",values:history.map(h=>h.sales)},{name:"净利润",values:history.map(h=>h.profit)}],"万元");
   body+='<p class="pp-muted">'+(industry?esc(industry)+" · 同期同币种可比企业 "+peers+" 家。"+(median==null?"至少 3 家才展示净利率中位数。":"净利率中位数 "+pct(median)+(c.margin==null?"":"，本企业与中位数相差 "+fmt(c.margin-median)+" 个百分点")+"。"):"未登记行业，无法进行同行比较。")+'仅使用本库可见档案，按统一社会信用代码去重，缺少代码时按项目区分。</p>'+
    '<details class="pp-history"><summary>历史报表与计算依据</summary><p class="pp-muted">'+(single?"一季度取当季累计，后续季度用本季累计减上季累计。仅营收、净利润和净利率切换至单季。":"营收与净利润取本年累计值。")+"经营性现金流净额按原表列示。跨币种不换算，收入或资产非正时对应比率留空。"+'</p>'+
    table(["期间",mode+"营收",mode+"净利润","净利率","经营现金流净额","总资产","总负债","核对"],[...history].reverse().map(h=>[h.text,fmt(h.sales),fmt(h.profit),pct(h.margin),fmt(h.cash),fmt(h.assets),fmt(h.debt),h.gap||"营收净利可用"]))+
    (single&&c.r?table(["累计原值","营业收入","净利润"],[["本季",c.r],...(selected.n%4?[["上季",c.previous]]:[])].map(([k,r])=>[k,fmt(amount(r?.本年累计营业收入)),fmt(amount(r?.本年累计净利润))])):"")+'</details>';
  }else body+='<p>暂无可识别的财务期间。 '+link("财务情况","财务情况","查看财报")+'</p>';
  const notes=d.notes[p.id]||{};
  const timeline=[];
  const push=(g,k,date,detail)=>{for(const row of notes[k]||[])timeline.push({g,k,date:row[date],summary:detail(row)})};
  const money=v=>amount(v)==null?"—":fmt(amount(v))+" 万元";
  push("权益管理","项目估值","估值基准日",r=>"剩余公允价值 "+money(r["未退出部分公允价值（万元）"])+" · 已回收 "+money(r["已回收金额（万元）"]));
  push("权益管理","后续融资情况","融资时间",r=>(r.企业融资轮次||"轮次待核")+" · 本轮融资 "+money(r["本轮融资总金额（万元）"])+" · 投后估值 "+money(r["本轮融资后估值（万元）"]));
  push("投后管理","项目跟进","跟进日期",r=>[r.跟进类型,r.事项名称].filter(Boolean).join(" · ")||"跟进记录");
  push("投后管理","重大风险事项","发生日期",r=>[r.风险级别,intakeCore.riskState(r),r.风险内容].filter(Boolean).join(" · ")||"风险记录");
  const stamp=x=>validDate(x.date)?x.date:"";
  timeline.sort((a,b)=>stamp(b).localeCompare(stamp(a)));
  const riskCount=timeline.filter(x=>x.k==="重大风险事项").length;
  const events=items=>items.map(x=>'<div><time>'+esc(stamp(x)||"日期待核")+'</time>'+link(x.g,x.k)+'<span>'+esc(x.summary)+'</span></div>').join("");
  body+='<div class="pp-events"><h4>投后动态 · 全部期间</h4><p class="pp-muted">风险记录 '+riskCount+' 条，状态取当前档案。动态不随财报期间切换。</p>'+events(timeline.slice(0,4))+
    (timeline.length>4?'<details><summary>其余 '+(timeline.length-4)+' 条动态</summary>'+events(timeline.slice(4))+'</details>':timeline.length?"":"<p>暂无可见动态</p>")+'</div>';
  return '<div class="pp-profile" data-demo="'+Number(demo)+'" data-project="'+esc(p.id)+'">'+body+'</div>';
 }
 function example(){
  const d=investor.example(),p=d.直投项目管理[0];
  quarterly.sampleData(d);
  const sheet=(y,q,a,b)=>({报表类型:"季度报表",年度:y,期间:"一二三四"[q-1]+"季度",币种:"人民币",本年累计营业收入:a,本年累计净利润:b});
  d.notes[p.id].财务情况.push(...[[2025,1,240,24],[2025,2,530,48],[2025,4,1250,126],[2026,1,310,26]].map(x=>sheet(...x)));
  for(const r of d.notes[p.id].财务情况){
   if(r.报表类型!=="季度报表")continue;
   r.总资产=7200+Number(r.本年累计营业收入);r.总负债=3100;r.货币资金=500+r.本年累计净利润;
  }
  for(let i=0;i<3;i++){
   const id="peer-"+i;
   d.直投项目管理.push({id,清科行业:p.清科行业});
   d.notes[id]={财务情况:[sheet(2026,2,600,48+i*6),sheet(2026,3,1000,80+i*10)]};
  }
  return {d,p};
 }
 if(typeof document!=="undefined")document.addEventListener("click",e=>{
  if(!e.target.closest('[data-a="pp-demo"]'))return;
  const {d,p}=example();
  modal("澄川智造 · 多期经营示例",profile(d,p,"",false,true));
 });
 if(typeof document!=="undefined")document.addEventListener("change",e=>{
  if(!e.target.matches("[data-pp]"))return;
  const box=e.target.closest(".pp-profile"),demo=box.dataset.demo==="1";
  const {d,p}=demo?example():{d:db,p:db.直投项目管理.find(x=>x.id===box.dataset.project)};
  if(!p)return;
  const selected=box.querySelector('[data-pp="period"]').value;
  const single=box.querySelector('[data-pp="mode"]')?.value==="单季";
  const parent=box.parentElement,key=e.target.dataset.pp;
  box.outerHTML=profile(d,p,selected,single,demo);
  parent.querySelector('[data-pp="'+key+'"]')?.focus({preventScroll:true});
 });
 return {model,profile,period,example};
})();
