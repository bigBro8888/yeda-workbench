const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),assert=require("node:assert/strict");
const base=path.join(__dirname,"..");
const read=file=>fs.readFileSync(path.join(base,file),"utf8");
const ctx={Blob,TextEncoder,TextDecoder,Promise,Uint8Array,ArrayBuffer,setTimeout,clearTimeout,setImmediate,console,Buffer};
ctx.window=ctx.self=ctx;
vm.createContext(ctx);
for(const file of ["catalog.js","vendor/docx-8.5.0.js","vendor/pptxgenjs-3.12.0.js","report-office.js"])vm.runInContext(read(file),ctx,{filename:file});
const api=vm.runInContext("reportOffice",ctx);
const data=[{title:false,text:"投资管理系统 · 模拟数据\n基金经营季报",rows:[]},{title:true,text:"现金流复算",rows:[]},{title:false,text:"净值变化及复核",rows:[["项目","金额"],["实缴","700"]]}];
data.push({title:false,text:"近四季变化",rows:[],chart:{kind:"line",title:"收益变化",unit:"%",labels:["Q1","Q2","Q3"],series:[{name:"TVPI",values:[103,108,111]}]}});
data.push({title:false,text:"损益",rows:[],chart:{kind:"bar",title:"损益",unit:"万元",labels:["估值","收入"],series:[{name:"损益",values:[-18,6]}]}});
if(process.argv[3])data.splice(0,data.length,...JSON.parse(fs.readFileSync(process.argv[3],"utf8")));
(async()=>{
 for(const [action,type] of [["word","docx"],["ppt","pptx"]]){
  const out=await api[action](data);
  const bytes=Buffer.from(await out.arrayBuffer());
  assert.equal(bytes.slice(0,2).toString(),"PK");
  if(process.argv[2])fs.writeFileSync(path.join(process.argv[2],"check."+type),bytes);
  console.log(type,bytes.length);
 }
})().catch(e=>{console.error(e.message,e.stack?.slice(-420));process.exitCode=1});
