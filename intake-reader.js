"use strict";
const intakeReader=(()=>{
 const aliases=[
  ["本年累计营业收入","营业收入累计","营业收入","营业总收入"],
  ["本年累计净利润","净利润累计","净利润"],
  ["总资产","资产总计","资产总额"],["总负债","负债合计","负债总额"],
  ["从业人数","员工人数","从业人员期末人数","就业人数"],["本年累计纳税额","累计纳税额","纳税额","缴纳税费"],
  ["其中区内就业人数","区内就业人数"],["本年累计区内纳税额","其中区内缴纳税费","区内纳税额"],
  ["期末净资产","基金净资产","净资产"],["估值损益"],["已实现损益"],["利息及其他收入"],["汇兑损益"],["费用及税金"]
 ];
 const scale={"元":-4,"千元":-1,"万元":0,"亿元":4,"人":0};
 const clean=v=>String(v??"").normalize("NFKC").replace(/(\d)[ \u00a0]+(?=[+\-\d])/g,"$1|").replace(/[ \u00a0\u3000]/g,"").replace(/[−﹣]/g,"-").trim();
 const spacedDigits=/^[+-]?\d(?: \d){1,12}(?:\.\d+)?(?:亿元|万元|千元|元|人)?$/;
 const unitRe=/(亿元|万元|千元|元|人)$/;
 function decimal(value,unit){
  const raw=clean(value).replace(/^\(([\d,.]+)\)$/,"-$1");
  if(!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(raw)||!Object.hasOwn(scale,unit))return null;
  const n=Number(raw.replaceAll(",","")+"e"+scale[unit]);
  return Number.isFinite(n)&&Math.abs(n)<1e13&&!(n===0&&/[1-9]/.test(raw))?n:null;
 }
 function periods(text){
  const out=new Set();
  for(const m of text.matchAll(/(20\d\d)(?:年)?第?(?:[Qq]([1-4])|([一二三四1-4])季(?:度)?)/g))out.add(m[1]+"Q"+("一二三四1234".indexOf(m[2]||m[3])%4+1));
  for(const m of text.matchAll(/(20\d\d)[年./-](0?3|0?6|0?9|12)[月./-](30|31)日?/g))if(Number(m[3])===([3,12].includes(+m[2])?31:30))out.add(m[1]+"Q"+(+m[2]/3));
  return out;
 }
 const asText=text=>[{name:"原件",rows:text.split(/\r?\n/).map((s,i)=>({line:i+1,cells:[s]}))}];
 function scan(sheets,kind,period,fallback=""){
  const keys=intakeCore.fields(kind),matches=new Map(),warnings=new Set();
  const fields=kind==="企业"?aliases.slice(0,8):aliases.slice(8);
  const warn=s=>warnings.add(s);
  for(const sheet of sheets){
   const title=clean(sheet.name),lines=sheet.rows.map(r=>r.cells.map(clean));
   const context=title+"\n"+lines.map(row=>row.join(" ")).join("\n");
   if(/美元|港元|港币|美金|日元|欧元|英镑|USD|HKD|EUR|JPY|外币/i.test(context)){warn(title+" 含非人民币口径，请手工核对");continue}
   const headDates=periods([title,...lines.filter(row=>row.filter(Boolean).length===1).flat()].join("\n"));
   if(headDates.size>1){warn(title+" 含多个报送期间，请按季度拆分后识别");continue}
   if(headDates.size&&!headDates.has(period)){warn(title+" 的期间与 "+period+" 不一致，跳过该表");continue}
   const units=new Set(Array.from(context.matchAll(/(?:金额)?单位[:：]?\s*(?:人民币)?\s*(亿元|万元|千元|元)/g),m=>m[1]));
   let headers=[];
   for(const [i,row] of lines.entries()){
    const nonempty=row.filter(Boolean);
    if(!nonempty.length)continue;
    if(nonempty.length>1&&!row.some(x=>fields.some(names=>names.includes(x)))&&row.some(s=>/期末|年初|累计数|本年累计|本期金额|上年同期|期初|上期金额|本季度/.test(s)||periods(s).size)&&!row.some(s=>/^[+-]?[\d,.]+$/.test(s))){
     headers=row;continue;
    }
    for(let col=0;col<row.length;col++){
     let label=row[col].replace(/^(?:[一二三四五六七八九十]+、|\d+[、.])+/,"");
     const idx=fields.findIndex(names=>names.some(n=>label.startsWith(n)&&/^(?:$|[\d+\-:,(]|人民币)/.test(label.slice(n.length))));
     if(idx<0)continue;
     const key=keys[idx],where=sheet.name+" · 第 "+sheet.rows[i].line+" 行";
     const alias=fields[idx].find(n=>label.startsWith(n));
     let tail=label.slice(alias.length).replace(/^[:：,]/,"");
     const tagged=tail.match(/^\((?:人民币)?(亿元|万元|千元|元|人)\)/);
     if(tagged)tail=tail.slice(tagged[0].length).replace(/^[:：,]/,"");
     const flow=kind==="企业"&&[0,1,5,7].includes(idx);
     let candidates=tail?[{raw:tail,header:"",pos:col}]:[];
     if(!tail){
      for(let j=col+1;j<row.length;j++){
       if(fields.some(names=>names.some(n=>row[j].startsWith(n))))break;
       if(row[j]&&!/^(?:行次|附注|序号)/.test(headers[j]||""))candidates.push({raw:row[j],header:headers[j]||"",pos:j});
      }
     }
     const valid=candidates.filter(({header})=>{
      if(/期初|年初|上年|上期|去年|同期|预算|增减|同比|环比|比例|占比/.test(header))return false;
      const dates=periods(header);
      if(dates.size&&(dates.size!==1||!dates.has(period)))return false;
      if(flow&&/本季|单季|当季|本月|本期/.test(header)&&!/累计/.test(header))return false;
      return true;
     });
     const preferred=valid.filter(x=>flow?/本年累计|年初至|累计数/.test(x.header):/期末|本期末|本年末/.test(x.header)||periods(x.header).has(period));
     const pick=preferred.length?preferred:valid;
     if(pick.length!==1){warn(where+" · "+key+" 无法唯一定位数据列");continue}
     const {header,pos}=pick[0],cell=sheet.rows[i];
     const spaced=pick[0].raw.replaceAll("|"," ");
     const deSpaced=!!cell.ocr&&!cell.cells[pos].includes("|")&&spacedDigits.test(spaced);
     const raw=deSpaced?spaced:pick[0].raw;
     if(flow&&!/本年累计|年初至|累计数/.test(alias+header)){warn(where+" · "+key+" 未明确为本年累计");continue}
     const suffix=raw.match(unitRe)?.[1],headerUnit=header.match(/\((亿元|万元|千元|元|人)\)/)?.[1];
     const explicit=new Set([suffix,tagged?.[1],headerUnit].filter(Boolean));
     const people=key.endsWith("人数");
     const unit=[...explicit][0]||(people?"人":units.size===1?[...units][0]:units.size?"":fallback);
     if(!unit||explicit.size>1||people!==(unit==="人")){warn(where+" · "+key+" 请确认原件单位");continue}
     const value=decimal((deSpaced?raw.replaceAll(" ",""):raw).replace(unitRe,""),unit);
     if(value===null||(people&&!Number.isInteger(value))||value<0&&/资产|负债|人数|费用及税金/.test(key)){warn(where+" · "+key+" 数字格式或取值需核对");continue}
     const rowInfo={key,raw,value,unit,deSpaced,manualUnit:!people&&!explicit.size&&!units.size,source:locationOf(sheet,sheet.rows[i],pos,header),periodKnown:headDates.size===1||periods(header).has(period)};
     if(!matches.has(key))matches.set(key,[]);
     rowInfo.excerpt=sheet.rows[i].cells.filter(Boolean).join("　").slice(0,240);
     matches.get(key).push(rowInfo);
    }
   }
  }
  const items=[];
  for(const [key,list] of matches){
   if(new Set(list.map(x=>x.value)).size!==1)warn(key+" 出现不同数值，请按原件手工填写");
   else items.push(list[0]);
  }
  return {items,warnings:[...warnings]};
 }
 const forms=new WeakMap();
 const column=n=>n>26?column(Math.floor((n-1)/26))+String.fromCharCode(65+(n-1)%26):String.fromCharCode(64+n);
 function locationOf(sheet,row,pos,header){
  const address=row.page?"第 "+row.page+" 页 · 识别行 "+row.line:
   sheet.text?"图片 · 识别行 "+row.line:
   sheet.name+" · "+column(pos+1)+row.line+" · 第 "+row.line+" 行 · 第 "+(pos+1)+" 列";
  return address+(header?" · "+header.slice(0,80):"");
 }
 async function readFile(file,progress){
  if(/\.xlsx$/i.test(file.name))return readWorkbookRows(file,true);
  const pdf=/\.pdf$/i.test(file.name),scans=new Set(),text=await extractText(file,progress,"\f",n=>scans.add(n));
  const rows=text.split("\f").flatMap((page,i)=>page.split(/\r?\n/).map((s,line)=>({line:line+1,cells:[s],page:pdf?i+1:null,ocr:!pdf||scans.has(i+1)})));
  return [{name:"原件",rows,text:true}];
 }
 // Keep only fields explicitly applied to this revision of the original.
 function binding(fileInput,box){
  const form=fileInput.form,used=new Map(),panel=document.createElement("div");
  panel.className="read-applied";box.append(panel);
  let source;
  function update(x){
   const v=x.input.value,changed=v===""||Number(v)!==x.item.value;
   x.reason.hidden=!changed;
   x.reason.disabled=!changed;
   x.reason.required=changed;
   x.output.textContent=changed?"修订为 "+(v||"留空"):"已采用";
   x.row.classList.toggle("changed",changed);
  }
  function track(item){
   const input=form.elements.namedItem(item.key);
   if(!input||input.value!==""||!fileInput.files[0])return false;
   source=fileInput.files[0];
   if(!used.size){
    const title=document.createElement("strong");title.textContent="回填核对 · "+source.name;panel.append(title);
   }
   used.get(item.key)?.row.remove();
   const row=document.createElement("div"),jump=document.createElement("button"),output=document.createElement("span");
   const text=document.createElement("small"),reason=document.createElement("input");
   jump.type="button";jump.textContent=item.key+"　"+item.value;
   jump.onclick=()=>{input.focus();input.select()};
   text.textContent=item.source+(item.deSpaced?" · 请核对数字间隔":"")+(item.manualUnit?" · 手选单位":"")+" · "+item.raw+(unitRe.test(item.raw)?"":item.unit);
   reason.type="text";reason.maxLength=300;reason.placeholder="请说明修订依据（必填）";
   reason.setAttribute("aria-label",item.key+"修订依据");
   row.append(jump,output,text,reason);panel.append(row);
   const x={input,item,row,output,reason};
   used.set(item.key,x);input.value=String(item.value);update(x);
   input.dispatchEvent(new Event("input",{bubbles:true}));return true;
  }
  form.addEventListener("input",e=>{
   const x=used.get(e.target.name);if(x&&x.input===e.target)update(x);
  });
  function replace(){
   if(!used.size)return true;
   if(!confirm("更换原件会清空已回填的字段及其修订，其他手填项保留。是否继续？")){
    const transfer=new DataTransfer();transfer.items.add(source);fileInput.files=transfer.files;
    return false;
   }
   for(const x of used.values())x.input.value="";
   used.clear();panel.replaceChildren();source=null;return true;
  }
  function capture(){
   if(!used.size)return;
   if(source!==fileInput.files[0])throw Error("原件已更换，请重新识别");
   const fields=[];
   for(const x of used.values()){
    update(x);
    if(x.reason.required&&!x.reason.value.trim()){
     x.reason.focus();throw Error("请填写"+x.item.key+"的修订依据");
    }
    const {excerpt,...item}=x.item;
    fields.push({...item,reason:x.reason.required?x.reason.value.trim():""});
   }
   return {fields};
  }
  const state={track,replace,capture};forms.set(fileInput,state);return state;
 }
 function applyBatch(input,items){
  const state=forms.get(input);
  for(const item of items)state.track(item);
 }
 async function capture(input){
  const trace=forms.get(input)?.capture();
  if(!trace)return;
  const original=input.files[0];
  const bytes=await crypto.subtle.digest("SHA-256",await original.arrayBuffer());
  if(original!==input.files[0])throw Error("原件已变化，请重新提交");
  trace.sha256=[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,"0")).join("");
  return trace;
 }
 function record(trace,files,values,keys){
  const f=files[0],seen=new Set();
  if(files.length!==1||!f?.id||!/^([a-f0-9]{64})$/.test(f.sha256)||trace?.sha256!==f.sha256)throw Error("识别原件缺失或摘要不符");
  if(!Array.isArray(trace.fields)||!trace.fields.length||trace.fields.length>keys.length)throw Error("回填记录不完整");
  const fields=trace.fields.map(r=>{
   if(!keys.includes(r?.key)||seen.has(r.key))throw Error("回填字段重复或不适用");
   const {key,raw,source,unit,periodKnown}=r,reason=r.reason??"";
   seen.add(key);
   if(typeof raw!=="string"||raw.length>100||typeof source!=="string"||!source.trim()||source.length>240||typeof periodKnown!=="boolean"||
     typeof unit!=="string"||key.endsWith("人数")!==(unit==="人")||unitRe.test(raw)&&raw.match(unitRe)[1]!==unit)throw Error("请核对识别位置及单位");
   const deSpaced=r.deSpaced===true;
   if(deSpaced&&(!spacedDigits.test(raw)||!/\.(pdf|png|jpe?g)$/i.test(f.name)))throw Error("请核对原件数字间隔");
   const initial=decimal((deSpaced?raw.replaceAll(" ",""):raw).replace(unitRe,""),unit),final=values[key]??null;
   if(initial===null||initial!==r.value||unit==="人"&&!Number.isInteger(initial)||initial<0&&/资产|负债|人数|费用及税金/.test(key))throw Error("原始数字与换算值不一致");
   const changed=final===null||Number(final)!==initial;
   if(typeof reason!=="string"||reason.length>300||changed&&!reason.trim())throw Error("请填写"+key+"的修订依据");
   return {key,raw,unit,source,periodKnown,deSpaced,manualUnit:r.manualUnit===true,initial,final,reason:changed?reason.trim():""};
  });
  return {file:f.id,sha256:f.sha256,fields};
 }
 function mount(fileInput,task){
  const form=fileInput.form,box=document.createElement("section");
  box.className="evidence-reader";
  box.innerHTML='<div><button type="button" data-read>识别原件</button> <label>原件未注明单位时 <select><option value="">请核对单位</option><option>元</option><option>千元</option><option>万元</option><option>亿元</option></select></label></div><p role="status">在本机识别，无需先上传。请核对期间、币种和金额单位。</p><div data-results></div>';
  fileInput.closest("label").after(box);
  const read=box.querySelector("[data-read]"),unit=box.querySelector("select"),status=box.querySelector("p"),area=box.querySelector("[data-results]");
  const trace=binding(fileInput,box);
  let sheets=null,version=0;
  function show(){
   area.replaceChildren();
   if(!sheets)return;
   const {items,warnings}=scan(sheets,task.kind,task.period,unit.value);
   status.textContent="任务 "+task.period+" · 识别到 "+items.length+" 项。金额换算为人民币万元，人数为人。请核对原件后勾选。";
   const selected=[];
   for(const item of items){
    const input=form.elements.namedItem(item.key);
    if(!input)continue;
    const row=document.createElement("label"),check=document.createElement("input"),text=document.createElement("span");
    check.type="checkbox";
    text.textContent=item.key+"　"+item.raw+(unitRe.test(item.raw)?"":item.unit)+" → "+item.value+(item.unit==="人"?" 人":" 万元");
    const detail=document.createElement("small");
    detail.textContent=item.source+(item.deSpaced?" · 请核对数字间隔":"")+(item.manualUnit?" · 手选单位":"")+(item.periodKnown?"":" · 期间待确认")+(input.value!==""?" · 已填 "+input.value+"，保留原值":"");
    check.disabled=input.value!=="";
    row.append(check,text,detail);area.append(row);selected.push({check,input,item});
   }
   if(items.length){
    const apply=document.createElement("button");
    apply.type="button";apply.textContent="确认期间和单位，填入勾选的空白项";
    apply.onclick=()=>{
     let count=0;
     for(const {check,input,item} of selected)if(check.checked&&input.value===""){
      if(trace.track(item)){check.checked=false;check.disabled=true;count++}
     }
     status.textContent=count?"已填入 "+count+" 项，提交前仍可修改。":"请勾选空白项。已填写的数字不会覆盖。";
    };
    area.append(apply);
   }
   if(warnings.length){
    const details=document.createElement("details"),title=document.createElement("summary");
    title.textContent=warnings.length+" 项需人工核对";details.append(title);
    for(const warning of warnings.slice(0,40)){
     const p=document.createElement("p");p.textContent=warning;details.append(p);
    }
    area.append(details);
   }
  }
  fileInput.addEventListener("change",()=>{
   if(!trace.replace())return;
   version++;sheets=null;unit.value="";area.replaceChildren();read.disabled=false;
   status.textContent="请识别当前原件，重新核对期间与单位。";
  });
  unit.onchange=show;
  read.onclick=async()=>{
   const file=fileInput.files[0],current=++version;
   if(!file?.size||file.size>8388608||!/[.](xlsx|pdf|png|jpe?g)$/i.test(file.name)){status.textContent="请选择 8 MB 以内的 XLSX、PDF、PNG 或 JPG 原件";return}
   read.disabled=true;area.replaceChildren();sheets=null;status.textContent="正在本机识别…";
   try{
    const data=await readFile(file,msg=>{if(version===current)status.textContent=msg});
    if(version!==current||!form.isConnected)return;
    sheets=data;show();
   }catch(e){if(version===current)status.textContent="识别未完成，可直接填报。"+e.message}
   finally{if(version===current)read.disabled=false}
  };
 }
 return {scan,asText,decimal,mount,periods,applyBatch,capture,readFile,record};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=intakeReader;
