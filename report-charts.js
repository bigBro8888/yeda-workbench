"use strict";
const reportCharts=(()=>{
 const palette=["#204e79","#ac7a36","#257d79","#816653"];
 const fmt=v=>v==null?"—":v.toLocaleString("zh-CN",{maximumFractionDigits:2});
 const short=k=>k.length>12?k.slice(0,11)+"…":k;
 function trend(title,labels,series,unit){
  const nums=series.flatMap(s=>s.values).filter(Number.isFinite);
  if(!nums.length)return '<p class="qr-note">'+esc(title)+' · 暂无可绘制的有效数值。</p>';
  const min=Math.min(...nums),max=Math.max(...nums),span=max-min||Math.max(1,Math.abs(max)*.1);
  const lo=min>=0&&max>0?Math.max(0,min-span*.20):min-span*.20,hi=max+span*.30;
  const x=i=>82+i*(555/Math.max(1,labels.length-1)),y=v=>192-(v-lo)*130/(hi-lo);
  const label=(x,y,str,fill="#526b81",anchor="middle",size=12)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+fill+'" text-anchor="'+anchor+'">'+esc(str)+'</text>';
  let svg=label(18,25,(title.length>16?title.slice(0,15)+"…":title)+" · "+unit,"#1a3e5f","start",16);
  for(let i=0;i<4;i++){
   const at=lo+(hi-lo)*i/3,top=y(at);
   svg+='<path d="M78 '+top+'H660" stroke="#dae5ee" stroke-dasharray="4 3"/>'+label(67,top+4,fmt(at),"#62778b","end",11);
  }
  labels.forEach((v,i)=>svg+=label(x(i),225,labels.length>5?v.replace(" 年 "," "):short(v),"#526b81","middle",labels.length>5?10:12));
  series.forEach(({name,values},j)=>{
   const color=palette[j%4],left=series.length>2?350+j*105:425+j*125;
   svg+='<circle cx="'+left+'" cy="20" r="4" fill="'+color+'"/>'+label(left+9,25,name,color,"start");
   values.forEach((v,i)=>{
    if(!Number.isFinite(v))return;
    const prev=values[i-1];
    if(Number.isFinite(prev))svg+='<line x1="'+x(i-1)+'" y1="'+y(prev)+'" x2="'+x(i)+'" y2="'+y(v)+'" stroke="'+color+'" stroke-width="2.6"/>';
    svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="4.5" fill="white" stroke="'+color+'" stroke-width="2.5"><title>'+esc(labels[i]+" · "+name+" "+fmt(v)+unit)+'</title></circle>'+label(x(i),y(v)+(j?17:-11),fmt(v),color);
   });
  });
  return figure(title,labels,series,unit,svg,242,"line");
 }
 function bars(title,labels,values,unit){
  const valid=values.filter(Number.isFinite);
  if(!valid.length)return '<p class="qr-note">'+esc(title)+' · 暂无可核对金额。</p>';
  const width=402,low=Math.min(...valid,0),high=Math.max(...valid,0),range=high-low||1;
  const zero=165-low/range*width,height=55+labels.length*34;
  let svg='<text x="18" y="25" font-size="16" fill="#1a3e5f">'+esc((title.length>34?title.slice(0,33)+"…":title)+" · "+unit)+'</text><path d="M'+zero+' 38V'+(height-10)+'" stroke="#9db4ca"/>';
  labels.forEach((k,i)=>{
   const top=46+i*34,v=values[i],len=Math.abs(v||0)/range*width;
   svg+='<text x="18" y="'+(top+13)+'" font-size="13" fill="#435f78">'+esc(short(k))+'</text><rect rx="3" y="'+top+'" x="'+(v<0?zero-len:zero)+'" width="'+len+'" height="17" fill="'+(v<0?"#ab7245":"#2c567e")+'"/><text x="665" y="'+(top+13)+'" text-anchor="end" font-size="13" fill="#234567">'+fmt(v)+'</text>';
  });
  return figure(title,labels,[{name:title,values}],unit,svg,height,"bar");
 }
 function figure(title,labels,series,unit,svg,height,kind){
  const desc=series.map(s=>s.name+" · "+labels.map((v,i)=>v+" "+fmt(s.values[i])).join("，")).join("。");
  return '<figure class="qr-figure" data-series="'+esc(JSON.stringify({title,labels,series,unit,kind,height}))+'"><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(desc)+'" viewBox="0 0 690 '+height+'" width="690" height="'+height+'" font-family="Microsoft YaHei, sans-serif"><rect width="690" height="'+height+'" fill="#ffffff" rx="0"/>'+svg+'</svg></figure>';
 }
 const css='.qr .qr-figure{break-inside:avoid;margin:16px 0;overflow:auto}.qr .qr-figure svg{display:block;width:100%;min-width:490px;height:auto}.qr .qr-figure text{font-family:inherit}@media print{.qr .qr-figure svg{min-width:0}.qr .qr-figure{overflow:visible}}';
 return {trend,bars,css};
})();
