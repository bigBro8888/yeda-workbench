"use strict";
const portfolioMap=(()=>{
 const fmt=v=>v==null?"待核对":Number(v).toLocaleString("zh-CN",{maximumFractionDigits:5});
 const name=r=>r.基金简称||r.基金名称||r.企业全称||r.项目名称||r.id;
 function coord(p){
  const lon=String(p.经度??"").trim(),lat=String(p.纬度??"").trim();
  if(!lon&&!lat)return null;
  if(![lon,lat].every(x=>/^-?\d+(?:\.\d+)?$/.test(x))||Math.abs(+lon)>180||Math.abs(+lat)>90)throw Error("请成对填写 WGS84 经纬度，经度范围 −180 至 180，纬度范围 −90 至 90");
  return [+lon,+lat];
 }
 function points(companies){
  const groups=new Map(),unknown=[];
  for(const c of companies){
   const coords=new Set();let bad=false;
   for(const r of c.projects){
    try{const xy=coord(r);if(xy)coords.add(xy.join(","))}catch{bad=true}
   }
   if(bad||coords.size!==1){unknown.push({c,reason:bad?"坐标无效":coords.size?"多档坐标冲突":"未填坐标"});continue}
   const key=[...coords][0];
   if(!groups.has(key))groups.set(key,{xy:key.split(",").map(Number),items:[]});
   groups.get(key).items.push(c);
  }
  return {pins:[...groups.values()],unknown};
 }
 function extent(pins,world){
  if(world||!pins.length)return [-180,-90,360,180];
  const xs=pins.map(g=>g.xy[0]),ys=pins.map(g=>-g.xy[1]);
  const a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
  const w=Math.min(360,Math.max(32,(b-a)*1.32,(d-c)*2.64));
  return [Math.max(-180,Math.min(180-w,(a+b-w)/2)),Math.max(-90,Math.min(90-w/2,(c+d-w/2)/2)),w,w/2];
 }
 const pinAmount=g=>g.items.some(c=>c.exposure==null)?null:g.items.reduce((s,c)=>s+c.exposure,0);
 function map(companies,jump,paths,world=false){
  const {pins,unknown}=points(companies),bounds=extent(pins,world),[x,y,w,h]=bounds;
  const max=Math.max(1,...pins.map(p=>pinAmount(p)||0));
  const dots=pins.map((p,i)=>{
   const [lon,lat]=p.xy,s=12+16*Math.sqrt((pinAmount(p)||0)/max);
   return '<button type="button" class="pm-pin" data-point="'+i+'" title="'+esc(p.items.map(c=>name(c.p)).join("、"))+'" style="left:'+100*(lon-x)/w+'%;top:'+100*(-lat-y)/h+'%;--diam:'+s+'px" aria-label="定位第 '+(i+1)+' 组企业">'+(i+1)+'</button>';
  }).join("");
  const list=pins.map((g,i)=>'<details class="pm-item"><summary><b>'+(i+1)+'</b> '+esc(g.items.map(c=>name(c.p)).join("、"))+' · '+fmt(pinAmount(g))+' 万元</summary><p>'+esc(g.items[0].p.运营主体所在地||"未填地区")+'　'+g.xy.join("°, ")+'°</p>'+g.items.map(paths).join("")+'</details>').join("");
  return '<div class="pm-map"><div class="pm-top"><strong>已定位 '+(companies.length-unknown.length)+' / '+companies.length+' 家企业</strong><button type="button" data-map-scale="'+(world?"fit":"world")+'">'+(world?"聚焦投资区域":"查看全球")+'</button></div>'+(pins.length?'<div class="pm-canvas"><svg aria-hidden="true" viewBox="'+bounds.join(" ")+'"><path class="pm-land" fill-rule="evenodd"></path></svg>'+dots+'</div><small class="pm-label">圆点大小表示该位置的穿透成本，点击展开路径。底图 · Natural Earth 1:110m</small>':"")+list+(unknown.length?'<div class="pm-unknown"><strong>待定位 · '+unknown.length+' 家</strong>'+unknown.map(({c,reason})=>'<p>'+jump(c.p)+' · '+reason+' · '+fmt(c.exposure)+' 万元</p>').join("")+'<small>在项目档案中填写 WGS84 经度、纬度。未定位企业仍计入组合汇总。</small></div>':"")+'</div>';
 }
 let land;
 // Keep the registered coordinate fixed. Move only the clickable label.
 function arrange(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const occupied=[],svg=canvas.querySelector("svg"),lines=[];
  const dots=Array.from(canvas.querySelectorAll(".pm-pin"),el=>({
   el,x:w*parseFloat(el.style.left)/100,y:h*parseFloat(el.style.top)/100,r:el.offsetWidth/2
  }));
  for(const {el,x,y,r} of dots){
   let u=x,v=y;
   for(let i=0;i<900;i++){
    const angle=i*2.39996,d=6*Math.sqrt(i);
    u=Math.min(w-r,Math.max(r,x+d*Math.cos(angle)));
    v=Math.min(h-r,Math.max(r,y+d*Math.sin(angle)));
    if(occupied.every(p=>Math.hypot(p.x-u,p.y-v)>=p.r+r+6))break;
   }
   occupied.push({x:u,y:v,r});
   el.style.marginLeft=(u-x)+"px";el.style.marginTop=(v-y)+"px";
   if(Math.hypot(x-u,y-v)>2){
    const [a,b,c,d]=svg.getAttribute("viewBox").split(" ").map(Number);
    lines.push("M"+(a+x*c/w)+","+(b+y*d/h)+" L"+(a+u*c/w)+","+(b+v*d/h));
   }
  }
  let line=svg.querySelector(".pm-guide");
  if(!line){line=document.createElementNS("http://www.w3.org/2000/svg","path");line.setAttribute("class","pm-guide");line.setAttribute("stroke","#285e9c");line.setAttribute("vector-effect","non-scaling-stroke");svg.append(line)}
  line.setAttribute("d",lines.join(" "));
 }
 const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(entries=>entries.forEach(e=>arrange(e.target)));
 function paint(){
  observer?.disconnect();
  document.querySelectorAll(".pm-canvas").forEach(m=>{arrange(m);observer?.observe(m)});
  const targets=document.querySelectorAll(".pm-land:not([d])");if(!targets.length)return;
  if(!land)land=fetch("vendor/ne_110m_land.geojson").then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>d.features.flatMap(f=>f.geometry.coordinates.map(r=>"M"+r.map(([x,y])=>x+","+-y).join("L")+"Z")).join(""));
  land.then(path=>targets.forEach(t=>t.setAttribute("d",path))).catch(()=>{land=null;targets.forEach(t=>{const label=t.closest(".pm-map")?.querySelector(".pm-label");if(label)label.textContent="底图加载失败，以下为登记坐标和投资路径。"})});
 }
 function graph(root,rows,jump){
  const tree=[{t:root,depth:0,children:[]}],stack=[tree[0]];
  for(const r of rows){
   const node={...r,children:[]},parent=stack[r.depth-1];
   parent.children.push(node);stack[r.depth]=node;tree.push(node);
  }
  let leaf=0;
  function place(n){
   n.left=n.depth*216+10;
   n.children.forEach(place);
   n.top=12+(n.children.length?(n.children[0].top+n.children.at(-1).top)/2-12:leaf++*104);
  }
  place(tree[0]);
  const width=Math.max(...tree.map(n=>n.left))+192,height=leaf*104+12;
  const lines=tree.flatMap(n=>n.children.map(c=>{
   const x=n.left+173,y=n.top+40;
   return '<path d="M'+x+' '+y+' C'+(x+24)+' '+y+' '+(c.left-24)+' '+(c.top+40)+' '+c.left+' '+(c.top+40)+'" fill="none" stroke="'+(c.warning?"#db8543":"#8db3df")+'" stroke-width="2"/>';
  })).join("");
  const cards=tree.map((n,i)=>{
   const title=n.t?name(n.t):n.names.at(-1);
   return '<button type="button" class="pm-node '+(i?n.warning?"bad":n.k==="已投项目信息"?"project":"fund":"root")+'" data-node="'+i+'" style="left:'+n.left+'px;top:'+n.top+'px"><small>'+(i?(n.k==="已投项目信息"?"项目":"基金")+" · 第 "+n.depth+" 层":"当前基金")+'</small><b title="'+esc(title)+'">'+esc(title)+'</b><span>'+(i?(n.warning||((n.approx?"估 ":"")+(n.total==null?"待核对":fmt(n.total*100)+"%")+" · "+fmt(n.exposure)+" 万元")):"实缴 "+fmt(root.基金实缴规模)+" 万元")+'</span></button>';
  }).join("");
  const panels=tree.map((n,i)=>'<div class="pm-info" '+(i?"hidden":"")+'><strong>'+(n.t?jump(n.t):esc(n.names.at(-1)))+'</strong><p>'+esc(i?n.names.join(" → "):"选择任一节点，查看该投资路径的权益、成本及登记依据。")+'</p>'+(i?'<p>本层权益 '+(n.part==null?"待核对":fmt(n.part*100)+"%")+' · 上级累计权益 '+(n.share==null?"待核对":fmt(n.share*100)+"%")+' · '+esc(n.warning||n.basis)+'</p>':"")+'</div>').join("");
  return '<div class="pm-graph"><div class="pm-top"><strong>逐层权益与折算成本</strong><div><button type="button" data-zoom="-">缩小</button><button type="button" data-zoom="1">还原</button><button type="button" data-zoom="+">放大</button></div></div><div class="pm-track"><div class="pm-network" style="width:'+width+'px;height:'+height+'px"><svg width="'+width+'" height="'+height+'" aria-hidden="true">'+lines+'</svg>'+cards+'</div></div>'+panels+'</div>';
 }
 document.addEventListener("click",e=>{
  const node=e.target.closest("[data-node], [data-point], [data-zoom]");
  if(!node)return;
  const g=node.closest(".pm-graph"),m=node.closest(".pm-map");
  if(g&&node.dataset.zoom){
   const n=g.querySelector(".pm-network"),factor=Number(n.style.zoom||1);
   n.style.zoom=String(node.dataset.zoom==="1"?1:Math.max(.4,Math.min(1.8,factor+(node.dataset.zoom==="+"?.2:-.2))));
  }else if(g){
   g.querySelectorAll(".pm-info").forEach((p,i)=>p.hidden=i!==Number(node.dataset.node));
   g.querySelectorAll(".pm-node").forEach(p=>p.classList.toggle("active",p===node));
  }else if(m){
   const item=m.querySelectorAll(".pm-item")[Number(node.dataset.point)];
   item.open=true;item.scrollIntoView({block:"nearest"});
  }
 });
 return {points,coord,map,graph,paint};
})();
