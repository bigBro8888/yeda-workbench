"use strict";
const portfolioInsights=(()=>{
 const amount=v=>v==null||String(v).trim()===""||!Number.isFinite(+v)?null:+v;
 const fmt=v=>v==null?"—":v.toLocaleString("zh-CN",{maximumFractionDigits:2});
 const growth=(a,b)=>a==null||b==null||b<=0?null:(a-b)/b*100;
 const rate=v=>v==null?"不可比":fmt(v)+"%";
 function compare(data,q,scope,records){
  const pattern=/增收不增利|营收增长.*利润下降|收入增长.*利润下滑/,ranking=/对比|比较|排名|排行|横向|同比/;
  if(!pattern.test(q)&&!(ranking.test(q)&&/营收|净利润|营业收入|净利率/.test(q)))return null;
  const named=data.直投项目管理.filter(p=>[p.企业简称,p.项目名称,p.企业全称].some(n=>n&&q.includes(n)));
  const projects=scope?data.直投项目管理.filter(p=>p.id===scope):named.length?named:data.直投项目管理;
  const parsed=q.match(/(20\d\d)\s*(?:年)?\s*(?:第|Q)?\s*([1234一二三四])\s*(?:季度|季|Q)?/i);
  const year=q.match(/20\d\d/)?.[0];
  const period=r=>r.报表类型==="年度报表"&&/^20\d\d$/.test(r.年度)?r.年度+"年度":r.报表类型==="季度报表"?quarterly.index(String(r.年度)+"年"+r.期间):null;
  const sheets=projects.map(p=>({p,rows:(data.notes[p.id]?.财务情况||[]).filter(r=>period(r)!=null)}));
  const candidates=sheets.flatMap(s=>s.rows.map(period)).filter(v=>typeof v==="number"&&(!year||Math.floor(v/4)===+year));
  const years=sheets.flatMap(s=>s.rows.map(period)).filter(v=>typeof v==="string").sort();
  const selected=parsed?quarterly.index(parsed[1]+"Q"+parsed[2]):/年度|年报/.test(q)||(!candidates.length&&!/季/.test(q))?year?year+"年度":years.at(-1):candidates.length?Math.max(...candidates):null;
  const label=v=>typeof v==="number"?Math.floor(v/4)+"Q"+(v%4+1):v;
  const result={items:[],context:{intent:"财务",owner:scope||"",year:selected==null?"":label(selected).slice(0,4)},computed:true};
  if(selected==null)return {...result,text:"没有匹配期间的季度或年度报表。请补充报表，或指定年度及季度。"};
  const prior=typeof selected==="number"?selected-4:(Number(selected.slice(0,4))-1)+"年度";
  const gaps=[],matches=[],filter=pattern.test(q);
  const profit=/净利润/.test(q)&&!filter,margin=/净利率/.test(q)&&!filter;
  const metric=margin?"净利率":profit?"累计净利润":"累计营收";
  const seen=new Set();
  for(const {p,rows} of sheets){
   const cur=rows.filter(x=>period(x)===selected),past=rows.filter(x=>period(x)===prior);
   const name=p.企业全称||p.项目名称;
   const note=msg=>gaps.push(name+" · "+msg);
   if(cur.length!==1){note(cur.length?"本期多版本":"本期缺报");continue}
   const a=cur[0],b=past.length===1?past[0]:null;
   const sales=amount(a.本年累计营业收入),earn=amount(a.本年累计净利润);
   const comparable=b&&a.币种&&b.币种===a.币种;
   const oldSales=comparable?amount(b.本年累计营业收入):null,oldEarn=comparable?amount(b.本年累计净利润):null;
   const reason=!b?past.length?"同期多版本":"缺同期报表":!comparable?"币种不同或缺失":"指标不完整";
   const value=margin?sales>0&&earn!=null?earn/sales*100:null:profit?earn:sales;
   if(value==null||!a.币种){note("本期指标或币种缺失，或净利率分母非正");continue}
   if(filter&&[sales,earn,oldSales,oldEarn].some(x=>x==null)){note(reason);continue}
   if(filter&&!(sales>oldSales&&earn<=oldEarn))continue;
   const change=growth(value,profit?oldEarn:oldSales);
   if(!filter&&/同比/.test(q)&&!margin&&change===null){note(comparable&&(profit?oldEarn:oldSales)!=null?"同期基数非正":reason);continue}
   const currentMargin=margin&&oldSales>0&&oldEarn!=null?value-oldEarn/oldSales*100:null;
   if(margin&&/同比/.test(q)&&currentMargin==null){note(comparable?"同期净利率不可比":reason);continue}
   const detail=filter?"累计营收 "+fmt(oldSales)+" → "+fmt(sales)+"，净利润 "+fmt(oldEarn)+" → "+fmt(earn)+" 万元":metric+" "+fmt(value)+(margin?"%":" 万元")+(margin?(currentMargin==null?"":"，同比变化 "+fmt(currentMargin)+" 个百分点"):"，同比 "+rate(change));
   matches.push({name,detail,currency:a.币种,rank:/同比/.test(q)?margin?currentMargin:change:value});
   for(const r of [a,comparable?b:null].filter(Boolean)){
    const key="财务报告/"+p.id+"/"+r.id;
    const item=records.find(x=>x.key===key);
    if(item&&!seen.has(key)){seen.add(key);result.items.push(item)}
   }
  }
  matches.sort((a,b)=>String(a.currency).localeCompare(String(b.currency))||b.rank-a.rank);
  result.text=label(selected)+" 对照 "+label(prior)+" · "+(filter?"累计营收增长且净利润持平或下降":metric+"比较")+"。按项目档案、同币种分组，不跨币种加总。\n"+
   (matches.length?matches.map(x=>"["+x.currency+"] "+x.name+" · "+x.detail).join("\n"):"没有符合条件且数据可核对的项目。")+
   (gaps.length?"\n\n待核对 "+gaps.length+" 项\n"+gaps.join("\n"):"");
  return result;
 }
 return {compare};
})();
