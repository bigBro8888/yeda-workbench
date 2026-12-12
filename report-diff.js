"use strict";
const reportDiff=(()=>{
 const clean=s=>String(s??"").replace(/\s+/g," ").trim();
 const title=s=>clean(s).replace(/^\d{1,3}(?:[.、．]\s*|\s+)/,"");
 const identity=cfg=>JSON.stringify([cfg.fund,cfg.kind,cfg.subject||"",cfg.quarter||""]);
 function periods(list,id){
  const decode=r=>{try{const x=JSON.parse(r?.series);return Array.isArray(x)&&x.length===4&&x[3]?x:null}catch{return null}};
  const now=decode(list.find(x=>x.id===id));
  return !now?[]:list.filter(r=>{
   const x=decode(r);
   return x&&x[3]!==now[3]&&x.slice(0,3).every((v,i)=>v===now[i]);
  });
 }
 function earlier(list,id){
  const i=list.findIndex(x=>x.id===id),series=list[i]?.series;
  return series?list.slice(i+1).filter(x=>x.series===series):[];
 }
 function parse(html){
  const t=document.createElement("template");t.innerHTML=html;
  const chapters=[],counts=new Map();
  let section,index=0;
  function begin(name){
   const n=(counts.get(name)||0)+1;counts.set(name,n);
   section={name,key:JSON.stringify([name,n]),index:index++,rows:[],seen:new Map()};
   chapters.push(section);
  }
  function add(label,value){
   const n=(section.seen.get(label)||0)+1;section.seen.set(label,n);
   section.rows.push({key:JSON.stringify([label,n]),label:label+(n>1?" · "+n:""),value:clean(value)});
  }
  function walk(node){
   if(node.nodeType===3){if(clean(node.data))add("正文",node.data);return}
   if(node.nodeType!==1||node.matches("script,style,meta,link,title,noscript,[hidden]"))return;
   if(node.matches("h2"))return begin(title(node.textContent)||"未命名章节");
   if(node.matches("tr")){
    const cells=[...node.cells].map(c=>clean(c.textContent));
    if(!cells.length)return;
    if(node.querySelector("th"))return add("表头",cells.join(" ｜ "));
    const names=[...(node.closest("table")?.querySelector("tr")?.cells||[])].map(c=>clean(c.textContent));
    const record=cells[0]||"未命名行";
    if(cells.length===1)return add("表格内容",record);
    const hasHeader=node.closest("table").querySelector("th");
    for(let i=1;i<cells.length;i++){
     const col=hasHeader&&names[i]?(names.indexOf(names[i])!==names.lastIndexOf(names[i])&&names[i-1]?names[i-1]+" · ":"")+names[i]:"第 "+(i+1)+" 列";
     add(record+" / "+col,cells[i]);
    }
    return;
   }
   if(node.matches("figure[data-series]")){
    try{
     const c=JSON.parse(node.dataset.series);
     add("图表 / "+c.title,[c.kind,c.unit].filter(Boolean).join(" · "));
     for(const s of c.series)c.labels.forEach((v,i)=>add([c.title,s.name,v,c.unit].filter(Boolean).join(" / "),s.values[i]??"—"));
     return;
    }catch{}
   }
   if(node.matches(".qr-kpi"))return add(clean(node.firstChild?.textContent)||"指标",[...node.children].map(x=>x.textContent).join(" · "));
   if(node.matches("p,h1,h3,h4,li,svg,figcaption,pre"))return add(node.matches("h3,h4")?"小标题":"正文",node.textContent);
   node.childNodes.forEach(walk);
  }
  begin("封面与摘要");
  t.content.childNodes.forEach(walk);
  return chapters;
 }
 function compare(a,b){
  const left=new Map(a.map(x=>[x.key,x])),right=new Map(b.map(x=>[x.key,x]));
  const common=a.filter(x=>right.has(x.key)).map(x=>x.key);
  const rank=new Map(b.filter(x=>left.has(x.key)).map((x,i)=>[x.key,i]));
  const result=[];
  for(const key of new Set([...right.keys(),...left.keys()])){
   const old=left.get(key),now=right.get(key);
   const before=new Map(old?.rows.map(r=>[r.key,r])),after=new Map(now?.rows.map(r=>[r.key,r]));
   const changes=[];
   if(old&&now&&common[rank.get(key)]!==key)changes.push({label:"章节顺序",old:old.index,now:now.index});
   for(const k of new Set([...after.keys(),...before.keys()])){
    const x=before.get(k),y=after.get(k);
    if(x?.value!==y?.value)changes.push({label:(y||x).label,old:x?.value,now:y?.value});
   }
   result.push({name:(now||old).name,changes,kind:!old?"新增":!now?"删除":changes.length?"修改":"未变"});
  }
  return result;
 }
 function cell(value,other){
  if(value===undefined)return '<span class="rd-none">无此项</span>';
  const s=String(value),t=String(other??"");
  if(!s)return "（空白）";
  if(s.length<24||!t)return "<mark>"+esc(s)+"</mark>";
  let l=0,r=0;
  while(l<Math.min(s.length,t.length)&&s[l]===t[l])l++;
  while(r<Math.min(s.length,t.length)-l&&s[s.length-r-1]===t[t.length-r-1])r++;
  return esc(s.slice(0,l))+"<mark>"+esc(s.slice(l,s.length-r))+"</mark>"+esc(s.slice(s.length-r));
 }
 function render(a,b){
  const all=compare(parse(a.html),parse(b.html)),changes=all.filter(x=>x.kind!=="未变");
  const meta=r=>esc([r.created,r.author,r.status,r.id.slice(0,8)].join(" · "));
  const stats=["新增","删除","修改","未变"].map(k=>k+" "+all.filter(x=>x.kind===k).length+" 章").join("　");
  return '<div class="rd-summary"><b>'+stats+'</b><p>基准稿　'+meta(a)+'</p><p>当前稿　'+meta(b)+'</p></div>'+
   '<p>按章节名匹配，重复名称按出现顺序对应。表格按首列与列名匹配，正文按段落顺序比较。仅检查内容，排版与批注请查看原稿。</p>'+
   (changes.length?changes.map((c,i)=>'<details class="rd-section" '+(i===0?"open":"")+'><summary>'+c.kind+' · '+esc(c.name)+'　'+c.changes.length+' 项</summary>'+
    (c.changes.length?table(["位置","基准稿","当前稿"],c.changes.map(x=>[esc(x.label),cell(x.old,x.now),cell(x.now,x.old)])):"")+'</details>').join(""):'<p>未发现可比较的内容变化。</p>');
 }
 return {identity,periods,earlier,parse,compare,render};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=reportDiff;
