const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict");
const store=new Map();
let name="A";
const ctx={document:{addEventListener(){}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},team:false,actor:()=>name,render(){},customFields:{label:x=>x,defs:()=>[]},esc:String,btn:t=>t,panel:t=>t,table:()=>"",db:{自管基金:[],参股基金:[]}};
const b=vm.runInNewContext(fs.readFileSync("my-board.js","utf8")+";myBoard",ctx);
const rows=[[100,0,"甲"],[900,"300","乙"],[0,3,"乙"],[500,"","丙"],[null,0,""]].map(([基金认缴规模,基金实缴规模,基金经理])=>({基金认缴规模,基金实缴规模,基金经理}));
const a=metric=>b.aggregate(rows,{metric,dim:"基金经理"});
assert.equal(a("实缴率").value,30);
assert.equal(a("实缴率").missing,3);
assert.equal(a("实缴率").groups.find(x=>x.name==="甲").value,0);
assert.equal(a("实缴率").groups.find(x=>x.name==="丙").value,null);
assert.equal(a("基金认缴规模").value,1500);
assert.equal(a("档案数").value,5);
assert.equal(b.aggregate([],{metric:"档案数"}).value,0);
assert.equal(b.aggregate([],{metric:"实缴率"}).value,null);
ctx.db.自管基金=rows;
const screen=()=>b.screen({fs:rows.slice(0,2),ps:[]},rows[0],"","");
assert.match(screen(),/1,000万元/);
assert.doesNotMatch(screen(),/1,500万元/);
b.move(0,1);
assert.ok(screen().indexOf("累计出资金额")<screen().indexOf("基金认缴规模"));
name="B";
assert.ok(screen().indexOf("累计出资金额")>screen().indexOf("基金认缴规模"));
console.log("Personal board: weighted ratio, nulls, zero, filtered scope, saved order and account isolation passed");

(async()=>{
 const handlers={},nameField={},stored=new Map();
 let remote={version:0,account:"甲",boards:null},failure=null;
 const legacy="yeda.board.v1."+JSON.stringify([true,"甲"]);
 const card={title:"历史卡片",source:"自管基金",type:"指标卡",metric:"档案数",dim:"基金经理"};
 stored.set(legacy,JSON.stringify([card]));
 const user={...ctx,actor:()=>"甲",team:{personalBoards:remote},document:{addEventListener:(a,h)=>handlers[a]=h},
  localStorage:{getItem:k=>stored.get(k)??null,setItem:()=>assert.fail("team layout leaked into local storage")},
  $:k=>k==="#mb-name"?nameField:{close(){}},showFailure:e=>failure=e,notice(){},
  teamRequest:async(k,p)=>{
   assert.equal(k,"my-boards");
   if(!p)return remote;
   assert.equal(p.account,"甲");
   if(p.version!==remote.version)throw Error("冲突");
   return remote={...p,version:p.version+1};
  }};
 const lib=vm.runInNewContext(fs.readFileSync("my-board.js","utf8")+";myBoard",user);
 const paint=()=>lib.screen({fs:[],ps:[]},null,"","");
 const click=(a,v="")=>handlers.click({target:{closest:()=>({dataset:{a:"mb-"+a,v}})},stopImmediatePropagation(){}});
 assert.match(paint(),/历史卡片/);
 await click("migrate");
 assert.equal(remote.version,1);
 nameField.value="投资跟踪";await click("named","copy");
 assert.equal(remote.boards.length,2);
 assert.equal(remote.boards[1].cards[0].title,"历史卡片");
 nameField.value="空白模板";await click("named","new");
 assert.doesNotMatch(paint(),/历史卡片/);
 assert.equal(remote.boards[2].cards.length,0);
 remote={...remote,version:4,boards:[{name:"外部修改",cards:[]}]};
 nameField.value="旧版本";await click("named","rename");
 assert.match(failure.message,/冲突/);
 assert.equal(user.team.personalBoards.version,3);
 await click("reload");assert.match(paint(),/外部修改/);
 assert.equal(stored.get(legacy),JSON.stringify([card]));
 console.log("Team board migration, copy, blank layout, conflict and resync passed");
})().catch(e=>{console.error(e);process.exitCode=1});
