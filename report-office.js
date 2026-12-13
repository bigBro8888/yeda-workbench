"use strict";
const reportOffice=(()=>{
 function blocks(root){
  return Array.from(root.children).filter(x=>x.tagName!=="STYLE"&&!x.classList.contains("qr-target")).map(x=>{
   const rows=Array.from(x.querySelectorAll("tr"),r=>Array.from(r.cells,c=>c.innerText.trim()));
    if(x.classList.contains("qr-contents"))return {toc:Array.from(x.querySelectorAll("a"),a=>a.textContent.slice(2)),text:"报告目录",rows:[]};
    if(x.classList.contains("qr-cover"))return {color:({"rgb(7, 94, 91)":"075E5B","rgb(70, 53, 105)":"463569"})[x.style?.backgroundColor]||"112E4E",cover:true,title:false,rows:[],text:["small","h1","p",".qr-imprint"].map(s=>s===".qr-imprint"?Array.from(x.querySelector(s).children,v=>v.textContent).join("　·　"):x.querySelector(s)?.textContent.trim()||"").join("\n")};
    if(x.matches(".qr-performance,.qr-grid")){
     const text=Array.from(x.children,k=>Array.from(k.childNodes,n=>n.textContent.trim()).filter(Boolean).join("　")).join("\n");
     return {title:false,text,rows:[]};
    }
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
   if(!idx){
    const [brand,name,subject,...details]=b.text.split(/\n+/);
    const border={style:D.BorderStyle.SINGLE,color:"B3955F",size:12,space:10};
    children.push(new D.Paragraph({border:{bottom:border},spacing:{after:360},children:[new D.TextRun({text:brand,size:20,color:"66502F",font:"Microsoft YaHei"})]}));
    children.push(new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{before:240,after:160},children:[new D.TextRun({text:name||brand,font:"SimSun",size:42,color:"143758",bold:true})]}));
    if(subject)children.push(new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:240},children:[new D.TextRun({text:subject,color:"234361",font:"Microsoft YaHei",size:24})]}));
    if(details.length)children.push(para(details.join("　"),19,"526881"));
    continue;
   }
   if(b.toc){
    children.push(para("报告目录",25,"866531",true));
    b.toc.forEach((t,i)=>children.push(para(String(i+1).padStart(2,"0")+"　"+t,21,data[0].color||"173751")));
    children.push(new D.Paragraph({children:[new D.PageBreak()]}));
    continue;
   }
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
    children.push(new D.Table({width:{size:100,type:D.WidthType.PERCENTAGE},rows:b.rows.map((row,i)=>new D.TableRow({cantSplit:true,tableHeader:i===0,children:row.map(cell=>new D.TableCell({margins:{top:40,bottom:40,left:80,right:80},shading:{fill:i?(i%2?"FFFFFF":"F4F7FA"):"1C4264"},children:[para(cell,row.length>=8?16:18,i?"193853":"FFFFFF",!i)]}))}))}));
   }else for(const t of b.text.split(/\n+/)){
    if(b.title)children.push(new D.Paragraph({keepNext:true,spacing:{before:300,after:180},border:{bottom:{color:"B5C5D4",style:D.BorderStyle.SINGLE,size:6,space:5}},children:[new D.TextRun({text:t,font:"Microsoft YaHei",bold:true,color:"163C5D",size:29})]}));
    else children.push(new D.Paragraph({spacing:{line:354,before:70,after:90},children:[new D.TextRun({text:t,font:"Microsoft YaHei",size:21,color:"243952"})]}));
   }
  }
  const label=data[0].text.split("\n")[0];
  const footer=new D.Footer({children:[new D.Paragraph({alignment:D.AlignmentType.RIGHT,children:[new D.TextRun({children:[label,"　　　",D.PageNumber.CURRENT," / ",D.PageNumber.TOTAL_PAGES],color:"667789",font:"Microsoft YaHei",size:17})]})]});
  return D.Packer.toBlob(new D.Document({creator:systemName,sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1040,bottom:1160,left:1050,right:1050}}},footers:{default:footer},children}]}));
 }
 async function ppt(data){
  const p=new PptxGenJS();p.layout="LAYOUT_WIDE";p.author=systemName;
  const fontFace="Microsoft YaHei",cover=p.addSlide();cover.background={color:data[0].color||"122E4B"};
  const text=(slide,t,x,y,w,h,size,color,bold=false)=>slide.addText(t,{x,y,w,h,fontFace,fontSize:size,color,bold,margin:0.06,fit:"shrink",breakLine:false});
  const [brand,title,fund,...details]=data[0].text.split(/\n+/);
  const rule=(slide,x,y,w,h,color)=>slide.addShape("rect",{x,y,w,h,fill:{color},line:{transparency:100}});
  rule(cover,.85,1.4,11.5,.018,"54708A");
  rule(cover,.85,1.37,1.45,.06,"D5B575");
  text(cover,brand,.8,.64,11.7,.5,15,"E9D2A4");
  text(cover,title||brand,.78,2.05,11.8,1.1,40,"FFFFFF",true);
  text(cover,fund||"",.8,3.4,11.7,.7,22,"E0ECF6");
  text(cover,details.join("　"),.8,5.92,11.7,.55,14,"D5E0EC");
  rule(cover,0,7.4,13.34,.1,"C4A166");
  let section="经营分析",slide,y=10,count=1;
  function next(){
   slide=p.addSlide();y=1.35;slide.background={color:"FFFFFF"};
   rule(slide,.68,1.13,11.96,.015,"B9C9D9");
   rule(slide,.68,1.11,.9,.06,"B49560");
   text(slide,section,.65,.3,12,.74,26,"153A5A",true);
   text(slide,brand,.65,7,10.8,.3,10,"58708A");
   text(slide,String(++count),12.1,7,.6,.3,10,"58708A");
  }
  for(let b of data.slice(1)){
   if(b.toc){
    section="报告目录";
    b.toc.forEach((t,i)=>{
     if(i%8===0)next();
     const x=i%8<4?.82:6.88,top=1.72+i%4*1.17;
     text(slide,String(i+1).padStart(2,"0"),x,top,.7,.5,18,"926F31",true);
     text(slide,t,x+.76,top,5.05,.58,18,"163651",true);
     rule(slide,x,top+.76,5.55,.012,"CED8E3");
    });
    y=10;continue;
   }
   if(b.chart){
    const c=b.chart;
    if(c.series.every(s=>s.values.every(Number.isFinite))){
     next();
     slide.addChart(c.kind==="line"?p.ChartType.line:p.ChartType.bar,c.series.map(s=>({name:s.name,labels:c.labels,values:s.values})),{
      x:.74,y:1.28,w:11.8,h:5.4,barDir:"bar",barGrouping:"clustered",showTitle:true,title:c.title+" · "+c.unit,titleFontFace:fontFace,titleFontSize:18,
      catAxisLabelFontFace:fontFace,catAxisLabelFontSize:12,valAxisLabelFontSize:11,showLegend:c.series.length>1,legendPos:"b",chartColors:["204E79","AC7A36"],showValue:true,dataLabelPosition:c.kind==="line"?"t":"outEnd",dataLabelFormatCode:"#,##0.##",lineSize:3,lineDataSymbol:"circle"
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
      slide.addText(cell,{x:.68+j*width,y:y+r*.63,w:width-.015,h:.61,margin:.07,fontFace,fontSize:13,fit:"shrink",bold:r===0,color:r?"213C55":"FFFFFF",fill:{color:r?(r%2?"EAF1F8":"FFFFFF"):"1C4264"}});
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
  const label=[root.querySelector("h1").textContent,root.querySelector(".qr-cover p").textContent,root.querySelector(".qr-cover b").textContent].join("-");
  download(output,label.replace(/[\\/:*?"<>|]/g,"_").slice(0,128)+(isWord?".docx":".pptx"));
 }
 return {exportFile,word,ppt};
})();
