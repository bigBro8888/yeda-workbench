"""Approval routing across criteria, thresholds and changing business data."""
from pathlib import Path
from tempfile import TemporaryDirectory
import secrets
import intake
from store import initialize,connect,state,create_account,configure_route,match_route,workflow,Problem

def deny(fn,*args):
    try:fn(*args)
    except Problem:return
    raise AssertionError("expected denial")

def run(folder):
    initialize(folder)
    with connect(folder) as con:
        admin=dict(name="甲",role="管理员")
        manager=dict(name="乙",role="经办人")
        reviewer=dict(name="丙",role="审批人")
        for u in (admin,manager,reviewer):create_account(con,u["name"],secrets.token_urlsafe(18),u["role"])
        db=state(con)["data"]
        subject=dict(id="f",基金名称="测试基金")
        db["自管基金"]=[subject]
        section="基金分配"
        money="本期分配总金额（万元）"
        db["notes"]["f"]={section:[{"id":"n",money:"2","状态":"草稿"}]}
        base=dict(action="save",module="自管基金",section=section,minimum="0",nodes=[dict(mode="any",members=["丙"])])
        def save(**args):return configure_route(con,db,admin,{**base,**args})
        low=save()
        large=save(minimum="100")
        cond=dict(key="基金类型",value="母基金",priority=10)
        branch=save(branch=cond)
        for invalid in [dict(cond,priority=11),dict(cond,key="项目经理"),dict(cond,key="所属部门"),dict(cond,priority=True)]:
            deny(configure_route,con,db,admin,dict(base,branch=invalid))
        def pick(amount):return match_route(db,"自管基金",section,{money:amount},"乙",subject)
        deny(pick,1)
        subject["基金类型"]="母基金"
        assert pick(1)["id"]==branch["id"] and pick(100)["id"]==large["id"]
        subject["基金类型"]="子基金"
        assert pick(1)["id"]==low["id"]
        custom=dict(key="cf_123",kind="自管基金",active=True,type="单选",choices=["市级","省级"],label="出资来源")
        db["settings"]["customFields"]=[custom]
        deny(configure_route,con,db,admin,dict(base,branch=dict(key="cf_123",value="无效",priority=20)))
        high=save(branch=dict(key="cf_123",value="市级",priority=20))
        deny(intake.execute,db,dict(action="fieldToggle",key="cf_123"),admin,"2026-12-01")
        deny(intake.execute,db,dict(action="fieldSave",key="cf_123",choices="省级",label="出资来源"),admin,"2026-12-01")
        subject.update(cf_123="市级",基金类型="母基金")
        assert pick(1)["id"]==high["id"]
        subject["cf_123"]="省级"
        def submit():return workflow(db,manager,dict(action="submit",module="自管基金",owner="f",section=section,entry="n"))
        req=submit()
        assert req["route"]["id"]==branch["id"] and req["route"]["observed"]["cf_123"]["value"]=="省级"
        subject["cf_123"]="市级"
        deny(workflow,db,reviewer,dict(action="approve",task=req["id"]))
        workflow(db,reviewer,dict(action="reject",task=req["id"],comment="档案已变化"))
        retry=submit()
        assert retry["route"]["id"]==high["id"]
        workflow(db,reviewer,dict(action="approve",task=retry["id"]))
        save(section="尽职调查",branch=cond)
        subject["基金类型"]="子基金"
        deny(match_route,db,"自管基金","尽职调查",{},"乙",subject)
        import subprocess,json,os
        from store import branch_spec,branch_matches
        tests=[]
        def run(mode,values,result,op="range",low="100",upper="200"):
            raw=dict(mode=mode,priority=33,terms=[dict(key="基金类型",value="母基金"),dict(key="基金认缴规模",op=op,value=low,upper=upper)])
            tests.append(dict(subject=values,branch=raw,outcome=result))
            def check():return branch_matches(branch_spec(db,"自管基金",raw),values,{})
            if result is None:deny(check)
            else:assert check() is result
        for value,ok in [(100,True),("200.000000",True),("200.000001",False),(0,False),(99,False)]:
            run("all",dict(基金类型="母基金",基金认缴规模=value),ok)
        run("any",dict(基金类型="母基金"),True)
        run("any",dict(基金类型="子基金"),None)
        run("all",dict(基金类型="子基金"),False)
        run("all",dict(基金类型="母基金"),None)
        run("any",dict(基金认缴规模=130),True)
        run("any",dict(基金类型="子基金",基金认缴规模=0),False)
        run("all",dict(基金类型="母基金",基金认缴规模=0),True,"eq","0")
        run("all",dict(基金类型="母基金",基金认缴规模=130),None,"range","200","100")
        run("all",dict(基金类型="母基金",基金认缴规模="99999999999999.000001"),True,"gt","99999999999999.000000")
        run("all",dict(基金类型="母基金",基金认缴规模=130),None,"unexpected")
        run("all",dict(基金类型="母基金",基金认缴规模=130),None,"gte","10e2")
        for op,ok in [("gt",False),("lt",False),("gte",True),("lte",True)]:run("all",dict(基金类型="母基金",基金认缴规模=100),ok,op)
        subprocess.run([os.getenv("YEDA_NODE","node"),str(Path(__file__).with_name("test_conditions.cjs"))],input=json.dumps(tests).encode(),check=True)
        combo=tests[0]["branch"]
        save(section="基金立项",branch=combo)
        deny(configure_route,con,db,admin,dict(base,section="基金立项",branch=dict(combo,priority=17,terms=combo["terms"][::-1])))
        db["notes"]["f"]["基金立项"]=[dict(id="combo",状态="草稿")]
        subject.update(基金类型="母基金",基金认缴规模=120)
        task=workflow(db,manager,dict(action="submit",module="自管基金",owner="f",section="基金立项",entry="combo"))
        assert len(task["route"]["observed"])==2
        subject["基金认缴规模"]=140
        deny(workflow,db,reviewer,dict(action="approve",task=task["id"]))
        print("Branch thresholds, priorities, custom choices, missing fields, fallback and stale data passed")

with TemporaryDirectory() as tmp:run(Path(tmp))
