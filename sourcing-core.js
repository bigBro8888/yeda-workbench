"use strict";
// The same transitions run in the single-browser example and the team service.
const sourcingCore=(()=>{
 const project="项目互推",fund="子基金遴选";
 const norm=v=>String(v||"").normalize("NFKC").replace(/[\s·，,。()【】_-]/g,"").toUpperCase();
 function check(ok,msg){if(!ok)throw Error(msg)}
 function field(v,label,max=120){
  check(typeof v==="string"&&v.trim()&&v.trim().length<=max,"请填写"+label+"（最多 "+max+" 字）");return v.trim()
 }
 function amount(v,max=1e9){
  check((typeof v==="string"||typeof v==="number")&&String(v).trim()!==""&&Number.isFinite(+v)&&+v>0&&+v<=max,"金额须大于零且不超过 "+max+" 万元");return +v
 }
 function matches(d,r){
  const hits=[],isFund=r.kind===fund;
  function add(name,code,round,label,sameScope=true){
   const byCode=r.code&&norm(code)===norm(r.code);
   if(!byCode&&norm(name)!==norm(r.name))return;
   const clean=v=>norm(v).replace(/轮$/,"");
   const same=sameScope&&(isFund||!!clean(round)&&clean(round)===clean(r.round));
   hits.push({name,round,label,same,by:byCode?"登记代码":"名称"})
  }
  for(const x of d.settings.sourcing||[]){
   if(x.id===r.id||x.kind!==r.kind||x.out||["待申报","未入选","已关闭"].includes(x.status))continue;
   // The first submission retains priority while both are awaiting triage.
   if(["待查重","待补充"].includes(x.status)&&x.order>r.order)continue;
   add(x.name,x.code,x.round,"申报 · "+x.status,!isFund||x.parent===r.parent)
  }
  for(const k of isFund?["自管基金","参股基金"]:["直投项目管理","资源池","企业库"])
   for(const x of d[k]||[])add(isFund?x.基金名称:x.企业全称,x.统一社会信用代码,x.投资轮次,k,k!=="企业库");
  return hits
 }
 const mean=r=>r.votes.length?+(r.votes.reduce((sum,v)=>sum+v.total,0)/r.votes.length).toFixed(1):null;
 function apply(d,b,user,date,id){
  const a=b.action,items=d.settings.sourcing??=[],by=user.name,external=user.role==="外部推荐",
   writer=["管理员","经办人"].includes(user.role),judge=["管理员","审批人"].includes(user.role);
  let r=items.find(x=>x.id===b.id);
  const note=(what,text="")=>r.log.push({date,by,what,text});
  const reason=()=>field(b.reason,"内部依据",800);
  const reply=()=>field(b.reply,"对外反馈",400);
  if(["sourceStart","sourceInvite","sourceOut"].includes(a)){
   check(writer,"无征集权限");
   check([fund,project].includes(b.kind),"请选择业务类型");
   const parent=b.kind===fund&&d.自管基金.find(f=>f.id===b.parent);
   check(b.kind===project||parent,"请选择自管基金");
   r={id,order:items.length+1,kind:b.kind,parent:parent?.id||"",parentName:parent?.基金简称||parent?.基金名称||"",
    org:field(b.org,"合作机构"),owner:by,date,status:"待申报",votes:[],log:[],versions:[],reply:""};
   items.unshift(r);
   if(a==="sourceOut"){
    const x=d.资源池.find(x=>x.id===b.resource);
    check(b.kind===project&&x&&b.consent===true,"请确认企业已授权向合作机构披露摘要");
    Object.assign(r,{out:true,resource:x.id,name:x.企业全称,brief:field(b.brief,"授权披露摘要",800),status:"待回执"});
    note("确认对外推荐授权",reason());return
   }
   if(a==="sourceInvite"){r.invited=true;note("登记申报邀请");return}
  }
  check(r,"未找到申报记录");
  if(a==="sourceResponse"){
   check((external||user.local||writer)&&r.status==="待回执"&&["有意跟进","暂不跟进"].includes(b.result),"不可重复登记回执");
   r.status=b.result;r.reply=reply();note(external?"合作机构回执":"代录合作机构回执",r.reply);return
  }
  if(a==="sourceStart"||a==="sourceSubmit"){
   check((writer||external)&&["待申报","待补充"].includes(r.status),"当前不可提交申报");
   const isFund=r.kind===fund,code=String(b.code||"").trim().toUpperCase();
   check(!code||/^[A-Z0-9]{6,24}$/.test(code),"登记代码须为 6 至 24 位字母或数字");
   const v={name:field(b.name,"全称"),code,round:field(b.round,isFund?"管理机构":"融资轮次"),amount:amount(b.amount),
    brief:field(b.brief,"申报说明",800),date};
   check(norm(v.name)&&norm(v.round),"请检查名称及轮次或管理机构");
   r.versions.push(v);Object.assign(r,v,{status:"待查重",reply:"",submitter:by});note("提交第 "+r.versions.length+" 版");return
  }
  check(!external,"无内部处理权限");
  if(a==="sourceVote"){
   check(judge&&r.status==="评审中"&&(user.local||![r.owner,r.submitter].includes(by)),"须由独立评委进行评审");
   const voter=user.local?field(b.voter,"评委姓名",32):by;
   check(!r.votes.some(v=>norm(v.voter)===norm(voter)),"该评委已评分");
   const points=[b.fit,b.team,b.risk].map(x=>{
    check(/^\d{1,3}$/.test(String(x))&&+x<=100,"各维度须为 0 至 100 的整数");return +x
   });
   const total=(points[0]*4+points[1]*3+points[2]*3)/10;
   r.votes.push({voter,points,total,reason:reason(),date});note("评委评分",voter+" · "+total+" 分");return
  }
  check(writer,"无经办权限");
  if(a==="sourceCheck"){
   check(r.status==="待查重","当前不可查重");
   const hits=matches(d,r);
   if(b.result==="待补充"||b.result==="未入选"){
    r.reply=reply();r.status=b.result
   }else{
    check(b.result==="评审中"&&!hits.some(h=>h.same),"同轮次或同一母基金下存在重复申报，请核实后退回或终止");
    r.status="评审中"
   }
   r.hits=hits;note("查重 · "+r.status,reason());return
  }
  if(a==="sourceDecide"){
   check(r.status==="评审中"&&r.votes.length>=2,"至少需要两位评委完成评分");
   check(["入选","未入选"].includes(b.result),"请选择评审结论");
   const projectWon=b.result==="入选"&&r.kind===project;
   if(b.result==="入选")check(!matches(d,r).some(h=>h.same),"评审期间出现重复记录，请核实");
   r.reply=reply();r.status=projectWon?"已转储备":b.result==="入选"?"已入选":"未入选";
   note("结论 · "+r.status,reason());
   if(projectWon){
    r.resource=id;
    d.资源池.unshift({id,企业全称:r.name,企业简称:field(b.short,"企业简称",40),统一社会信用代码:r.code,投资轮次:r.round,是否已入库:"否",录入人:by,录入时间:date,来源申报:r.id})
   }
   return
  }
  check(a==="sourceClose"&&["待回执","待申报","待补充"].includes(r.status),"当前不可关闭");
  r.status="已关闭";note("关闭征集",reason())
 }
 function seed(d){
  const f=d.自管基金.find(v=>v.id==="自管基金0"),x=d.资源池.find(v=>v.id==="RX0"),staff={name:"周明远",role:"管理员",local:true};
  if(!f)return;
  const run=(action,n,b={})=>apply(d,{action,id:"sample-src-"+n,...b},staff,"2026-12-"+String(n+1).padStart(2,"0"),"sample-src-"+n);
  const sample=[
   ["星桥智能装备有限公司","A 轮","星港产业园",2400,"扩建精密减速器产线，新增产能面向两家机器人整机厂。"],
   ["澜海绿色产业投资基金（有限合伙）","海岳私募基金管理有限公司","海岳资本",8000,"目标规模 6 亿元，聚焦储能材料和绿色制造，已储备 9 家企业。"],
   ["青禾技术转化基金（有限合伙）","青禾创业投资有限公司","青禾创投",3200,"拟联合高校成果转化中心，主要投向医疗器械早期项目。"],
   ["云川先进制造创业投资基金（有限合伙）","云川投资管理有限公司","云川投资",5500,"拟投精密加工与工业软件，管理团队已完成两期基金清算。"],
   ["启林传感科技有限公司","B 轮","东岸科创中心",6000,"车规级传感器完成客户试装，融资用于产线验证和扩产。"]
  ];
  sample.forEach(([name,round,org,amount,brief],i)=>{
   run("sourceStart",i,{kind:i===0||i===4?project:fund,parent:f.id,name,round,org,amount,brief});
   if(i===0||i===2)return;
   run("sourceCheck",i,{result:"评审中",reason:"已核对主体登记和历史机会，未发现重复申报。"});
   run("sourceVote",i,{voter:"魏妍",fit:90,team:84,risk:78,reason:"方向符合产业规划，建议补充现金流压力测试。"});
   if(i!==1)return;
   run("sourceVote",i,{voter:"梁恒",fit:84,team:87,risk:82,reason:"团队过往退出记录完整，建议明确返投跟踪节点。"});
   run("sourceDecide",i,{result:"入选",reason:"两位评委认可团队履历，列入拟投名单并启动尽调。",reply:"已入选，后续将联系贵方安排尽调。"})
  });
  if(x)run("sourceOut",5,{kind:project,resource:x.id,org:"海岳资本",brief:"企业有意引入产业投资方，可安排初步交流。",consent:true,reason:"已取得企业授权，仅披露名称与合作意向。"});
  run("sourceInvite",6,{kind:project,org:"科创园联络处"});
  ["澄芯半导体","远山低碳","长青数字经济","东升生物医药","禾川新材料"].forEach((title,i)=>{
   const parent=d.自管基金.find(v=>v.id==="自管基金"+(i+1));
   if(!parent)return;
   run("sourceStart",i+7,{kind:fund,parent:parent.id,name:title+"创业投资基金（有限合伙）",round:title+"投资管理有限公司",org:title+"资本",amount:3500+i*700,brief:"拟联合产业龙头设立专项基金，首期实缴比例 30%，已提交团队履历与首批拟投项目清单。"})
  })
 }
 return {apply,matches,mean,seed}
})();
if(typeof module!=="undefined"&&module.exports)module.exports=sourcingCore;
