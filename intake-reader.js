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
     const {raw,header,pos}=pick[0];
     if(flow&&!/本年累计|年初至|累计数/.test(alias+header)){warn(where+" · "+key+" 未明确为本年累计");continue}
     const suffix=raw.match(unitRe)?.[1],headerUnit=header.match(/\((亿元|万元|千元|元|人)\)/)?.[1];
     const explicit=new Set([suffix,tagged?.[1],headerUnit].filter(Boolean));
     const people=key.endsWith("人数");
     const unit=[...explicit][0]||(people?"人":units.size===1?[...units][0]:units.size?"":fallback);
     if(!unit||explicit.size>1||people!==(unit==="人")){warn(where+" · "+key+" 请确认原件单位");continue}
     const value=decimal(raw.replace(unitRe,""),unit);
     if(value===null||(people&&!Number.isInteger(value))||value<0&&/资产|负债|人数|费用及税金/.test(key)){warn(where+" · "+key+" 数字格式或取值需核对");continue}
     const rowInfo={key,raw,value,unit,source:where+" · 第 "+(pos+1)+" 列"+(header?" · "+header:""),periodKnown:headDates.size===1||periods(header).has(period)};
     if(!matches.has(key))matches.set(key,[]);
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
 function mount(fileInput,task){
  const form=fileInput.form,box=document.createElement("section");
  box.className="evidence-reader";
  box.innerHTML='<div><button type="button" data-read>识别原件</button> <label>原件未注明单位时 <select><option value="">请核对单位</option><option>元</option><option>千元</option><option>万元</option><option>亿元</option></select></label></div><p role="status">在本机识别，无需先上传。请核对期间、币种和金额单位。</p><div data-results></div>';
  fileInput.closest("label").after(box);
  const read=box.querySelector("[data-read]"),unit=box.querySelector("select"),status=box.querySelector("p"),area=box.querySelector("[data-results]");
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
    detail.textContent=item.source+(item.periodKnown?"":" · 期间待确认")+(input.value!==""?" · 已填 "+input.value+"，保留原值":"");
    check.disabled=input.value!=="";
    row.append(check,text,detail);area.append(row);selected.push({check,input,item});
   }
   if(items.length){
    const apply=document.createElement("button");
    apply.type="button";apply.textContent="确认期间和单位，填入勾选的空白项";
    apply.onclick=()=>{
     let count=0;
     for(const {check,input,item} of selected)if(check.checked&&input.value===""){
      input.value=String(item.value);check.checked=false;check.disabled=true;count++;
      input.dispatchEvent(new Event("input",{bubbles:true}));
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
   version++;sheets=null;unit.value="";area.replaceChildren();read.disabled=false;
   status.textContent="更换原件后请重新识别并核对表单中已填写的数字。";
  });
  unit.onchange=show;
  read.onclick=async()=>{
   const file=fileInput.files[0],current=++version;
   if(!file?.size||file.size>8388608||!/[.](xlsx|pdf|png|jpe?g)$/i.test(file.name)){status.textContent="请选择 8 MB 以内的 XLSX、PDF、PNG 或 JPG 原件";return}
   read.disabled=true;area.replaceChildren();sheets=null;status.textContent="正在本机识别…";
   try{
    const data=/[.]xlsx$/i.test(file.name)?await readWorkbookRows(file,true):asText(await extractText(file,msg=>{if(version===current)status.textContent=msg}));
    if(version!==current||!form.isConnected)return;
    sheets=data;show();
   }catch(e){if(version===current)status.textContent="识别未完成，可直接填报。"+e.message}
   finally{if(version===current)read.disabled=false}
  };
 }
 return {scan,asText,decimal,mount,periods};
})();
