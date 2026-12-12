"use strict";
const fundraising=(()=>{
 const stages=["初步接洽","投资意向","尽职调查","协议签署","已认缴","已终止"];
 const norm=s=>String(s||"").normalize("NFKC").replace(/\s/g,"").toLowerCase();
 function versions(item){
  const first=item.history.find(h=>h.stage===4);
  return [{kind:"首次认缴",contract:item.contract,signed:item.signed,effective:item.signed,after:first?.amount??item.amount},...(item.changes||[]).filter(c=>c.status==="已通过")];
 }
 function apply(data,b,user,today,id){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const review=b.action==="raiseReview",amend=review||b.action==="raiseAmend";
  check((review?["管理员","审批人"]:["管理员","经办人"]).includes(user.role),"当前角色不能办理此操作");
  const clean=(v,label,max=100)=>{
   check(typeof v==="string"&&v.trim()&&v.trim().length<=max,"请核对"+label);
   return v.trim();
  };
  const valid=s=>typeof s==="string"&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const money=v=>{
   check(/^\d{1,9}(\.\d{1,6})?$/.test(String(v))&&+v>0,"金额须为正数，单位万元，最多六位小数");
   return +v;
  };
  const list=data.settings.fundraising??=[],create=b.action==="raiseNew";
  let item=create?{id,fund:b.fund,name:clean(b.name,"投资人名称"),stage:0,owner:user.name,history:[]}:list.find(x=>x.id===b.id);
  check(item&&(amend?item.stage===4:item.stage<4),"募资机会不存在或已结束");
  const f=data.自管基金.find(x=>x.id===item.fund);
  check(f,"找不到对应自管基金");
  const existing=data.notes[f.id]?.["认缴/实缴信息"]||[];
  const log={date:today,by:user.name,from:create?null:item.stage};
  const used=(contract,except)=>list.some(x=>x!==except&&x.fund===f.id&&(norm(x.contract)===norm(contract)||(x.changes||[]).some(c=>c.status!=="已退回"&&norm(c.contract)===norm(contract))));
  if(amend){
   const row=existing.find(r=>r.id===item.entry&&r.募资来源===item.id);
   check(row&&+row["认缴金额（万元）"]===item.amount,"认缴台账与原协议不一致");
   const changes=item.changes??=[],pending=changes.find(c=>c.status==="待复核");
   const cents=v=>Math.round(v*1e6);
   function validate(total){
    const paid=row["实缴金额（万元）"];
    check(paid!=null&&String(paid).trim()!==""&&Number.isFinite(+paid)&&+paid>=0,"请先核对实缴记录");
    let receipts=0;
    for(const r of data.notes[f.id].现金流||[]){
     if(r.业务类型!=="缴款通知"||!(r.投资人编号===row.id||!r.投资人编号&&norm(r.往来单位)===norm(row.投资人名称)))continue;
     check(r.类型==="收款","请核对缴款流水方向");
     receipts+=cents(money(r["发生金额（万元）"]));
    }
    check(cents(total)>=Math.max(cents(+paid),receipts),"认缴总额不得低于已实缴金额或缴款流水合计");
   }
   if(review){
    check(pending&&pending.id===b.change,"申请已处理或版本不一致");
    check(user.name!==pending.by,"提交人不能复核自己的协议");
    const comment=clean(b.comment,"复核意见",500);
    check(["通过","退回"].includes(b.decision),"无效复核结论");
    if(b.decision==="通过"){
     check(item.amount===pending.before,"原认缴金额已变化");
     validate(pending.after);
     item.amount=pending.after;
     row["认缴金额（万元）"]=pending.after;
     if(+f.基金认缴规模>0)row["认缴占比（%）"]=+(pending.after/+f.基金认缴规模*100).toFixed(6);
     else delete row["认缴占比（%）"];
    }
    Object.assign(pending,{status:b.decision==="通过"?"已通过":"已退回",reviewer:user.name,reviewed:today,comment});
    log.note=pending.kind+" · "+pending.status+" · "+comment;
   }else{
    check(!pending,"已有待复核的协议变更");
    const kind=b.kind,contract=clean(b.contract,"补充协议编号"),note=clean(b.note,"变更原因",800);
    check(["追加认缴","协议修订"].includes(kind),"无效的变更类型");
    check(!used(contract),"本基金协议编号重复");
    const last=versions(item).at(-1);
    check(valid(b.signed)&&valid(b.effective)&&b.signed>=last.signed&&b.effective>=last.effective&&b.signed<=b.effective&&b.effective<=today,"核对签署及生效日，不能早于上版或晚于今天");
    const amount=money(b.amount);
    const after=kind==="追加认缴"?(cents(item.amount)+cents(amount))/1e6:amount;
    check(after<1e9,"修订后认缴金额超出范围");
    validate(after);
    changes.push({id,kind,contract,note,signed:b.signed,effective:b.effective,before:item.amount,after,by:user.name,submitted:today,status:"待复核"});
    log.note=kind+" · 待复核 · "+note;
   }
   item.history.push({...log,stage:4,amount:item.amount,due:""});
   item.updated=today;
   return;
  }
  const unique=()=>{
   check(!existing.some(x=>norm(x.投资人名称)===norm(item.name)),"此基金已有同名认缴记录，请核对投资人");
   check(!list.some(x=>x!==item&&x.fund===f.id&&x.stage!==5&&norm(x.name)===norm(item.name)),"同基金已有该投资人的募资机会");
  };
  if(b.action==="raiseConvert"){
   check(item.stage===3&&item.contract&&item.signed,"请先完成协议签署");
   unique();
   const matches=data.投资人库.filter(x=>norm(x.投资名称)===norm(item.name));
   check(matches.length<=1,"投资人库有多条同名档案，请先核对");
   const lp=matches[0]||{id:"lp-"+id,投资名称:item.name,投资人类型:item.type,是否内部投资人:item.internal,填写人:user.name,填写时间:today};
   if(!matches.length)data.投资人库.push(lp);
   const row={id:"commit-"+id,募资来源:item.id,投资人名称:lp.投资名称,是否内部投资人:lp.是否内部投资人||item.internal,投资角色:"有限合伙人","认缴金额（万元）":item.amount,"实缴金额（万元）":0};
   if(+f.基金认缴规模>0)row["认缴占比（%）"]=+(item.amount/+f.基金认缴规模*100).toFixed(6);
   ((data.notes[f.id]??={})["认缴/实缴信息"]??=[]).push(row);
   item.stage=4;item.entry=row.id;item.investor=lp.id;item.due="";
   log.note="已登记认缴，未登记实缴";
  }else{
   log.note=clean(b.note,"跟进内容或终止原因",800);
   if(b.action==="raiseStop"){item.stage=5;item.due=""}
   else{
    check(create||b.action==="raiseFollow","无效募资操作");
    unique();
    if(create){
     check(["机构","个人"].includes(b.type)&&["是","否"].includes(b.internal),"请核对投资人类型");
     item.type=b.type;item.internal=b.internal;
     list.push(item);
    }else if(b.advance===true){
     check(item.stage<3,"签署后请办理认缴");
     item.stage++;
    }
    if(log.from!==3){
     item.amount=b.amount===""&&item.stage===0?null:money(b.amount);
     if(item.stage===3){
      item.contract=clean(b.contract,"协议编号");
      check(valid(b.signed)&&b.signed<=today,"签署日无效或晚于今天");
      check(!used(item.contract,item),"本基金协议编号重复");
      item.signed=b.signed;
     }
    }
    check(valid(b.due)&&b.due>=today,"下次跟进日期不能早于今天");
    item.due=b.due;
   }
  }
  item.history.push({...log,stage:item.stage,amount:item.amount,due:item.due});
  item.updated=today;
 }
 return {apply,stages,versions};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=fundraising;
