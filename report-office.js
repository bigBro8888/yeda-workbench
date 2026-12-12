"use strict";
const reportOffice=(()=>{
 function blocks(root){
  return Array.from(root.children).filter(x=>x.tagName!=="STYLE").map(x=>{
   const rows=Array.from(x.querySelectorAll("tr"),r=>Array.from(r.cells,c=>c.innerText.trim()));
   if(x.dataset.series){
    const chart=JSON.parse(x.dataset.series);
    return {chart,svg:x.querySelector("svg").outerHTML,title:false,text:chart.title,rows:[]};
   }
   return {title:x.tagName==="H2",text:x.innerText.trim(),rows};
  });
 }
 const loader=src=>new Promise((resolve,reject)=>{
  const s=document.createElement("script");s.src="vendor/"+src+".js";s.onload=resolve;s.onerror=()=>reject(Error("导出组件加载失败"));document.head.append(s);
 });
 function chartRows(c){
  return [["项目",...c.series.map(s=>s.name+"（"+c.unit+"）")],...c.labels.map((label,i)=>[label,...c.series.map(s=>s.values[i]==null?"—":String(s.values[i]))])];
 }
 async function imageBytes(svg,height){
  const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml;charset=utf-8"}));
  try{
   const img=new Image();img.src=url;await img.decode();
   const canvas=document.createElement("canvas");canvas.width=1380;canvas.height=2*height;
   canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
   const file=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
   return new Uint8Array(await file.arrayBuffer());
  }finally{URL.revokeObjectURL(url)}
 }
 async function word(data){
  const D=docx,children=[];
  const para=(text,size=21,color="253C54",bold=false)=>new D.Paragraph({spacing:{before:80,after:100},children:[new D.TextRun({text,size,color,bold,font:"Microsoft YaHei"})]});
  for(const [idx,source] of data.entries()){
   let b=source;
   if(b.chart){
    if(b.svg&&typeof Image!=="undefined"){
     try{
      const data=await imageBytes(b.svg,b.chart.height);
      children.push(new D.Paragraph({children:[new D.ImageRun({data,transformation:{width:558,height:Math.round(558*b.chart.height/690)},altText:{title:b.chart.title,description:b.chart.title,name:b.chart.title}})]}));
      continue;
     }catch{/* Keep the numerical series when browser canvas export is unavailable. */}
    }
    children.push(para(b.chart.title,22,"096E72",true));
    b={...b,rows:chartRows(b.chart)};
   }
   if(b.rows.length){
    children.push(new D.Table({width:{size:100,type:D.WidthType.PERCENTAGE},rows:b.rows.map((row,i)=>new D.TableRow({tableHeader:i===0,children:row.map(cell=>new D.TableCell({shading:{fill:i?"FFFFFF":"E2EFF9"},children:[para(cell,18,"193853",!i)]}))}))}));
   }else for(const t of b.text.split(/\n+/))children.push(para(t,b.title?29:idx?21:28,b.title?"096E72":"193853",b.title||!idx));
  }
  return D.Packer.toBlob(new D.Document({sections:[{properties:{page:{margin:{top:930,bottom:930,left:900,right:900}}},children}]}));
 }
 async function ppt(data){
  const p=new PptxGenJS();p.layout="LAYOUT_WIDE";p.author="业达投资云";
  const fontFace="Microsoft YaHei",cover=p.addSlide();cover.background={color:"122E4B"};
  const text=(slide,t,x,y,w,h,size,color,bold=false)=>slide.addText(t,{x,y,w,h,fontFace,fontSize:size,color,bold,margin:0.06,fit:"shrink",breakLine:false});
  text(cover,data[0].text,0.9,1.1,11.6,4.9,30,"FFFFFF",true);
  let section="经营分析",slide,y=10,count=1;
  function next(){
   slide=p.addSlide();y=1.35;slide.background={color:"F7FAFD"};
   text(slide,section,.65,.3,12,.74,26,"153A5A",true);
   text(slide,"业达投资云   /   "+data[0].text.split("\n")[0]+"                                       "+(++count),.7,7,12,.30,10,"58708A");
  }
  for(let b of data.slice(1)){
   if(b.chart){
    const c=b.chart;
    if(c.series.every(s=>s.values.every(Number.isFinite))){
     next();
     slide.addChart(c.kind==="line"?p.ChartType.line:p.ChartType.bar,c.series.map(s=>({name:s.name,labels:c.labels,values:s.values})),{
      x:.74,y:1.28,w:11.8,h:5.4,barDir:"bar",barGrouping:"clustered",showTitle:true,title:c.title+" · "+c.unit,titleFontFace:fontFace,titleFontSize:18,
      catAxisLabelFontFace:fontFace,catAxisLabelFontSize:12,valAxisLabelFontSize:11,showLegend:c.series.length>1,legendPos:"b",chartColors:["1767B5","0A9687"],showValue:true,dataLabelPosition:c.kind==="line"?"t":"outEnd",dataLabelFormatCode:"#,##0.##",lineSize:3,lineDataSymbol:"circle"
     });y=10;continue;
    }
    b={...b,rows:chartRows(c)};
   }
   if(b.title){section=b.text;y=10;continue}
   if(b.rows.length){
    const [head,...rest]=b.rows;
    for(let i=0;i<rest.length||i===0;i+=6){
     const batch=[head,...rest.slice(i,i+6)],h=batch.length*.63;
     if(y+h>6.85)next();
     batch.forEach((row,r)=>row.forEach((cell,j)=>{
      const width=11.95/head.length;
      slide.addText(cell,{x:.68+j*width,y:y+r*.63,w:width-.015,h:.61,margin:.07,fontFace,fontSize:13,fit:"shrink",bold:r===0,color:r?"213C55":"FFFFFF",fill:{color:r?(r%2?"EAF1F8":"FFFFFF"):"156B78"}});
     }));
     y+=h+.18;
    }
   }else for(const part of b.text.split(/\n+/).filter(Boolean)){
    for(const t of part.match(/[\s\S]{1,200}/gu)||[]){
     const h=.24+Math.ceil(t.length/39)*.33;if(y+h>6.85)next();
     text(slide,t,.72,y,11.9,h,16,"243F58");y+=h+.08;
    }
   }
  }
  return p.write({outputType:"blob"});
 }
 async function exportFile(type,root){
  const data=blocks(root),isWord=type==="word";
  if(isWord&&!window.docx)await loader("docx-8.5.0");
  if(!isWord&&typeof PptxGenJS==="undefined")await loader("pptxgenjs-3.12.0");
  const output=await (isWord?word(data):ppt(data));
  download(output,root.querySelector("h1").textContent+"-"+root.querySelector(".qr-cover b").textContent+(isWord?".docx":".pptx"));
 }
 return {exportFile,word,ppt};
})();
