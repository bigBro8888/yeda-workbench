"use strict";
const vendorURL=name=>new URL("vendor/"+name,document.baseURI).href;
const scriptLoads=new Map();
async function loadLocalScript(name) {
 if(!scriptLoads.has(name))scriptLoads.set(name,new Promise((resolve,reject)=>{
  const script=document.createElement("script");script.src=vendorURL(name);script.onload=resolve;
  script.onerror=()=>{scriptLoads.delete(name);script.remove();reject(Error("组件加载失败，请刷新页面重试"))};document.head.append(script);
 }));
 return scriptLoads.get(name);
}
async function extractText(file,progress=()=>{},pageBreak="\n",onScan=()=>{}) {
 if(!file?.size)throw Error("请选择文件");
 if(file.size>300*1024*1024)throw Error("单个文件最大 300 MB");
 const kind=file.name.split(".").pop().toUpperCase();
 if(["TXT","CSV"].includes(kind))return file.text();
 if(kind==="XLSX")return (await readWorkbookRows(file)).flatMap(sheet=>sheet.rows.map(row=>row.cells.join(" "))).join("\n");
 if(kind==="DOCX"){
  await loadLocalScript("zip.min.js");
  const archive=await JSZip.loadAsync(file),word=archive.file("word/document.xml");
  if(!word)throw Error("无法读取 Word 文档正文");
  const doc=new DOMParser().parseFromString(await word.async("string"),"application/xml");
  return Array.from(doc.getElementsByTagNameNS("*","p"),p=>Array.from(p.getElementsByTagNameNS("*","t"),n=>n.textContent).join("")).join("\n");
 }
 let worker,pdf;
 async function ocr(image){
  if(!worker){
   progress("正在加载本地识别组件");await loadLocalScript("ocr.min.js");
   worker=await Tesseract.createWorker("chi_sim+eng",1,{workerPath:vendorURL("worker.min.js"),corePath:vendorURL("tesseract-core-lstm.wasm.js"),langPath:vendorURL(""),logger:m=>{if(m.status==="recognizing text")progress("文字识别 "+Math.round(100*m.progress)+"%")}});
  }
  return (await worker.recognize(image)).data.text;
 }
 try{
  if(["PNG","JPG","JPEG"].includes(kind))return await ocr(file);
  if(kind!=="PDF")throw Error("支持 XLSX、DOCX、PDF、PNG、JPG、TXT 和 CSV");
  const pdfjs=await import(vendorURL("pdf.min.mjs"));pdfjs.GlobalWorkerOptions.workerSrc=vendorURL("pdf.worker.min.mjs");
  pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,cMapUrl:vendorURL("cmaps/"),cMapPacked:true,standardFontDataUrl:vendorURL("standard_fonts/")}).promise;
  const pages=[];
  for(let i=1;i<=pdf.numPages;i++){
   progress("正在读取第 "+i+" / "+pdf.numPages+" 页");
   const page=await pdf.getPage(i),content=await page.getTextContent();
   let text=content.items.map(item=>(item.str||"")+(item.hasEOL?"\n":" ")).join("");
   if(!text.trim()){
    const unit=page.getViewport({scale:1}),vp=page.getViewport({scale:Math.min(2.25,2400/Math.max(unit.width,unit.height))});
    const canvas=document.createElement("canvas");canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
    await page.render({canvasContext:canvas.getContext("2d"),viewport:vp}).promise;
    onScan(i);text=await ocr(canvas);canvas.width=canvas.height=0;
   }
   pages.push(text);page.cleanup();
  }
  return pages.join(pageBreak);
 }finally{if(worker)await worker.terminate();if(pdf)await pdf.destroy()}
}

async function readWorkbookRows(file,limited=false){
 await loadLocalScript("zip.min.js");
 const zip=await JSZip.loadAsync(file),sheets=[];
 const nodes=(el,k)=>Array.from(el.getElementsByTagNameNS("*",k));
 let remaining=limited?48*1024*1024:300*1024*1024;
 async function xml(entry){
  if(!entry)throw Error("工作簿结构不完整");
  const bytes=await new Promise((ok,no)=>{
   const chunks=[],stream=entry.internalStream("uint8array");
   stream.on("data",chunk=>{
    remaining-=chunk.length;
    if(remaining<0){stream.pause();no(Error("解压内容过大，请拆分工作簿"));return}
    chunks.push(chunk);
   }).on("end",()=>ok(new Blob(chunks))).on("error",no).resume();
  });
  const text=await bytes.text();
  if(/<!DOCTYPE/i.test(text))throw Error("不支持该 XML 格式");
  const doc=new DOMParser().parseFromString(text,"application/xml");
  if(nodes(doc,"parsererror").length)throw Error("无法读取工作表");
  return doc;
 }
 const shared=zip.file("xl/sharedStrings.xml");
 const strings=shared?nodes(await xml(shared),"si").map(si=>nodes(si,"t").map(t=>t.textContent).join("")):[];
 const book=await xml(zip.file("xl/workbook.xml"));
 const rels=nodes(await xml(zip.file("xl/_rels/workbook.xml.rels")),"Relationship");
 for(const sheet of nodes(book,"sheet")){
  if(limited&&["hidden","veryHidden"].includes(sheet.getAttribute("state")))continue;
  const rel=rels.find(r=>r.getAttribute("Id")===sheet.getAttribute("r:id"));
  const target=rel?.getAttribute("Target")?.replace(/^\/?xl\//,"");
  if(!target?.startsWith("worksheets/")||target.includes(".."))continue;
  const doc=await xml(zip.file("xl/"+target)),rows=[];
  for(const row of nodes(doc,"row")){
   if(limited&&row.getAttribute("hidden")==="1")continue;
   const cells=[];
   for(const c of nodes(row,"c")){
    const letters=c.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
    const index=letters?Array.from(letters).reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1:cells.length;
    if(index>(limited?511:16383))continue;
    const type=c.getAttribute("t"),v=nodes(c,"v")[0]?.textContent??"";
    cells[index]=type==="s"&&v!==""?strings[Number(v)]||"":type==="inlineStr"?nodes(c,"t").map(t=>t.textContent).join(""):type==="e"?"":v;
   }
   if(cells.some(Boolean))rows.push({line:row.getAttribute("r")||rows.length+1,cells:Array.from(cells,v=>v||"")});
  }
  sheets.push({name:sheet.getAttribute("name"),rows});
 }
 return sheets;
}
