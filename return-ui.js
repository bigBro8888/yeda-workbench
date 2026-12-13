"use strict";
const returnDesk=(()=>{
 const P=policyDesk,fmt=P.fmt;
 const action=(text,k,id="",cls="link")=>btn(text,"rt-"+k,id,cls);
 const funds=()=>[...db.自管基金,...db.参股基金];
 const short=id=>funds().find(f=>f.id===id)?.基金简称||"—";
 const label=c=>c.company||db.直投项目管理.find(p=>p.id===c.project)?.项目名称||"档案已移除";
 function period(r){
  const next=P.versions(db,r.fund).filter(x=>x.start>r.start).at(-1);
  const end=r.status==="已核准"&&next&&(!r.end||next.start<=r.end)?new Date(Date.parse(next.start)-86400000).toISOString().slice(0,10):r.end;
  return r.start+" 至 "+(end||"长期");
 }
 const cap=r=>r.cap==null?"不设上限":fmt(r.cap)+" 万元";
 const canReview=c=>!team||(["管理员","审批人"].includes(team.user.role)&&actor()!==c.author);
 const records=()=>P.rules(db).filter(x=>!rid||x.fund===rid);
 const form=()=>Object.fromEntries(new FormData($("#dialogForm")));
 function formula(c){
  return '<div class="rt-quote"><strong>'+esc(c.scope+" · "+c.ref+" · V"+c.revision)+'</strong><p>'+
   esc(c.company+" · "+c.region+" · "+c.landedOn+" 落地")+'</p><p>'+esc(c.period+" 到位资金 "+fmt(c.capital)+" 万元 × "+fmt(c.rate)+"%　单项上限 "+cap(c))+
   '</p><b>可认定上限 '+fmt(c.limit)+' 万元</b><small>'+esc("招商凭证 "+c.proof)+'</small></div>';
 }
 function retrospective(cut){
  const claims=(db.settings.policyClaims||[]).filter(c=>(!rid||c.fund===rid)&&c.status==="已认定"&&c.reviewed&&c.reviewed<=cut);
  return '<p>截至 '+esc(cut)+' 已认定 '+claims.length+' 笔，合计 <b>'+fmt(claims.reduce((a,x)=>a+x.amount,0))+' 万元</b>。仅回看有复核日期的记录，上方指标仍表示当前累计。</p>'+
   (claims.length?table(["基金","项目","落地日","协议版本","认定金额","认定日"],claims.map(c=>[esc(short(c.fund)),esc(label(c)),esc(c.calc?.landedOn||"—"),esc(c.calc?c.calc.ref+" · V"+c.calc.revision:"手工登记"),fmt(c.amount),esc(c.reviewed)])):"");
 }
 function controls(){
  const list=records(),pending=list.filter(v=>v.status==="待复核").length;
  return '<div class="rt-tools"><div><strong>返投核定</strong><span>落地日匹配协议，复核通过后计入认定额</span></div>'+
   (writable()?action("登记协议","new","","")+action("申报返投","claim","","primary"):"")+'</div>'+
   '<details class="rt-rules" '+(pending||rid&&list.length?"open":"")+'><summary>认定协议 · '+list.length+' 份'+(pending?"　待复核 "+pending+" 份":"")+'</summary>'+
   (list.length?table(["基金 / 口径","协议及版本","适用地区","适用期间","认定比例","单项上限","复核状态","操作"],list.map(r=>[esc(short(r.fund))+"<br>"+esc(r.scope),esc(r.ref)+" · V"+r.revision,esc(r.regions.join("、")),esc(period(r)),fmt(r.rate)+"%",cap(r),r.status,
    action(r.status==="待复核"&&canReview(r)?"复核协议":"协议详情","rule",r.id)])):'<p>尚未核准协议的基金可手工申报。核准后须关联已认定的招商落地记录。</p>')+
   '<p>按到位资金和比例折算，保留到元，不超过单项上限。起止日均包含。新版本从生效日接替旧版，到期后不回退。相同口径内同一落地企业只认定一次，含跨基金、跨年和换版。</p></details>'+
   '<details class="rt-rules"><summary>按认定日回看</summary><label>认定截至 <input type="date" id="rt-cut" max="'+day()+'" value="'+day()+'" required></label><div id="rt-history">'+retrospective(day())+'</div></details>';
 }
 function ledger(items,filter){
  const list=items.filter(c=>filter==="待认定"?c.status==="待审核":filter==="已认定"?c.status==="已认定":true);
  return list.length?'<section class="rt-ledger">'+table(["申报基金","项目","地区","适用协议","可认定上限","申报金额","状态","核对"],list.map(c=>[
   esc(short(c.fund)),db.直投项目管理.some(p=>p.id===c.project)?btn(label(c),"cloudGo",JSON.stringify(["直投项目管理",c.project,"企业概况","","post"]),"link"):esc(label(c)),esc(c.region),esc(c.calc?c.calc.ref+" · V"+c.calc.revision:"手工登记"),fmt(c.calc?.limit),fmt(c.amount),esc(c.status),
   action(c.status==="待审核"&&canReview(c)?"复核申报":"认定详情","review",c.id)]))+'</section>':'<p>当前范围没有'+(filter==="待认定"?"待认定":"匹配的")+'记录。</p>';
 }
 function picker(k,title,choices,selected){
  return '<label>'+title+'<select name="'+k+'">'+choices.map(([id,text])=>'<option value="'+esc(id)+'" '+(selected===id?"selected":"")+'>'+esc(text)+'</option>').join("")+'</select></label>';
 }
 const fundPicker=()=>picker("fund","申报基金",funds().map(f=>[f.id,f.基金名称]),rid);
 const field=(k,title,type="text",v="")=>'<label>'+title+'<input name="'+k+'" type="'+type+'" value="'+esc(v)+'" '+(type==="number"?'min="0" step="0.0001"':"")+'></label>';
 function refreshRule(){
  const last=P.versions(db,form().fund)[0];
  $("#rt-terms").innerHTML=field("scope","认定口径编码","text",last?.scope||"")+field("ref","协议编号")+
   field("start","生效日","date")+field("end","截止日（可不填）","date")+
   field("regions","适用地区（多个用顿号分隔）","text",last?.regions.join("、")||"")+
   field("rate","认定比例（%）","number",last?.rate??"")+field("cap","单项上限（万元，可不填）","number",last?.cap??"");
  if(last)$("#rt-terms [name=scope]").readOnly=true;
 }
 function refreshClaim(){
  const {fund}=form(),rule=P.versions(db,fund)[0];
  const rows=(db.settings.policyResults||[]).filter(r=>r.fund===fund&&r.status==="已认定"&&!r.target&&r.landedOn);
  $("#rt-source").innerHTML=rule?picker("source","已核准的招商落地记录",[["","请选择已落地或已投产项目"],...rows.map(r=>[r.id,[r.company,r.region,r.period,"到资 "+fmt(r.capital)+" 万元"].join(" · ")])])+
   (rows.length?"":"<p>请先在下方招商绩效台账登记落地项目，完成复核后再申报。</p>"):
   '<p>本基金尚未启用协议核算，按手工登记申报。复核前须核对证明材料。</p>'+picker("project","项目",db.直投项目管理.map(p=>[p.id,p.项目名称]))+field("region","地区");
  preview();
 }
 function preview(){
  const {fund,source}=form(),box=$("#rt-preview"),amount=$("#dialogForm [name=amount]");
  box.innerHTML="";amount.value="";amount.removeAttribute("max");
  if(source)try{
   const calc=P.quote(db,fund,source,day());
   box.innerHTML=formula(calc);amount.value=calc.limit;amount.max=calc.limit;
  }catch(e){box.innerHTML='<p class="rt-error">'+esc(e.message)+'</p>'}
 }
 function review(r,rule){
  const info=rule?[["申报基金",r.fundName],["口径编码",r.scope],["协议",r.ref+" · V"+r.revision],["实际适用期间",period(r)],["地区",r.regions.join("、")],["认定比例",fmt(r.rate)+"%"],["单项上限",cap(r)]]:
   [["申报基金",short(r.fund)],["企业",label(r)],["地区",r.region],["申报金额",fmt(r.amount)+" 万元"],["凭证编号",r.evidence]];
  info.push(["依据",r.basis],["申报人及日期",[r.author,r.date].filter(Boolean).join(" · ")],["状态",r.status]);
  const pending=r.status===(rule?"待复核":"待审核");
  if(!pending)info.push(["复核人及日期",[r.reviewer,r.reviewed].filter(Boolean).join(" · ")],["复核意见",r.reason]);
  modal(rule?"返投协议":"返投认定",(r.calc?formula(r.calc):"")+table(["项目","内容"],info.map(([k,v])=>[k,esc(v||"—")]))+
   (pending&&canReview(r)?'<label>复核意见<textarea name="reason" maxlength="500"></textarea></label>'+
    action("退回",rule?"ruleReject":"decline",r.id,"")+action(rule?"核准协议":"确认认定",rule?"ruleApprove":"recognize",r.id,"primary"):""));
 }
 document.addEventListener("change",e=>{
  const el=e.target;
  if(el.id==="rt-cut"&&el.reportValidity())$("#rt-history").innerHTML=retrospective(el.value);
  if(!el.closest("#rt-form"))return;
  if(el.name==="fund")$("#rt-terms")?refreshRule():refreshClaim();
  if(el.name==="source")preview();
 });
 document.addEventListener("click",async e=>{
  const b=e.target.closest('[data-a^="rt-"]');
  if(!b||b.disabled||scopedReader())return;
  const k=b.dataset.a.slice(3),id=b.dataset.v;
  b.disabled=true;
  try{
   if(k==="new"){
    modal("登记返投协议",'<div id="rt-form"><p>同一口径的基金填写相同编码。换版沿用原编码，核准后按生效日接替上一版。</p>'+fundPicker()+
     '<div id="rt-terms" class="in-fields"></div><label>条款依据<textarea name="basis" maxlength="500"></textarea></label>'+action("提交复核","ruleFile","","primary")+'</div>');
    return refreshRule();
   }
   if(k==="claim"){
    modal("返投申报",'<div id="rt-form">'+fundPicker()+'<div id="rt-source"></div><div id="rt-preview" role="status"></div><div class="in-fields">'+field("amount","申报金额（万元）","number")+field("evidence","凭证编号")+
     '</div><label>认定依据<textarea name="basis" maxlength="500"></textarea></label>'+action("提交复核","submit","","primary")+'</div>');
    return refreshClaim();
   }
   if(k==="rule"||k==="review")return review((k==="rule"?records():db.settings.policyClaims).find(x=>x.id===id),k==="rule");
   await intakeDesk.mutation({...form(),id,action:k==="submit"?"claim":k});
  }catch(err){showFailure(err)}finally{b.disabled=false}
 });
 return {controls,ledger};
})();
