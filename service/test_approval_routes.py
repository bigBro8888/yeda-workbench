"""Independent signers, threshold routing and immutable in-flight snapshots."""
from pathlib import Path
from tempfile import TemporaryDirectory
from copy import deepcopy
from store import initialize,connect,create_account,state,checked_save,configure_route,workflow,confirm_receipt,Problem
import secrets

def deny(fn,*args):
    try:fn(*args)
    except Problem:return
    raise AssertionError("should reject")

def run(folder):
    initialize(folder)
    with connect(folder) as con:
        people=[dict(name=n,role="管理员" if n=="甲" else "审批人" if n!="戊" else "经办人") for n in "甲乙丙丁戊"]
        for u in people:create_account(con,u["name"],secrets.token_urlsafe(18),u["role"])
        admin,a,b,c,writer=people
        db=state(con)["data"]
        db["自管基金"]=[dict(id="F",基金名称="模拟")]
        db["settings"]["自管基金开启审批流程"]="否"
        section="基金分配"
        money="本期分配总金额（万元）"
        entries=[{"id":str(i),money:s,"状态":"草稿"} for i,s in enumerate(["99.99","100","105.3","",300,200])]
        db["notes"]["F"]={section:entries}
        route=dict(action="save",module="自管基金",section=section,minimum="100",nodes=[dict(mode="all",members=["乙","丙"]),dict(mode="any",members=["丁","甲"])])
        deny(configure_route,con,db,writer,route)
        for invalid in (dict(minimum="-1"),dict(nodes=[]),dict(nodes=[dict(mode="any",members=["戊"])]),dict(section="重大风险事项")):
            deny(configure_route,con,db,admin,{**route,**invalid})
        rule=configure_route(con,db,admin,route)
        deny(configure_route,con,db,admin,{**route,"minimum":"100.00"})
        low=configure_route(con,db,admin,{**route,"minimum":"0","nodes":[dict(mode="any",members=["乙"])]})
        def submit(i,user=writer):
            return workflow(db,user,dict(module="自管基金",owner="F",action="submit",section=section,entry=str(i)))
        def vote(who,task,act="approve",comment=""):
            return workflow(db,who,dict(action=act,task=task["id"],comment=comment))
        assert submit(0)["route"]["id"]==low["id"]
        deny(submit,3)
        job=submit(1)
        assert job["route"]["id"]==rule["id"]
        changed=deepcopy(db)
        changed["settings"]["approvalRoutes"]=[]
        deny(checked_save,con,admin,db,changed)
        configure_route(con,db,admin,dict(action="toggle",id=rule["id"],enabled=False))
        assert submit(2)["route"]["id"]==low["id"]
        deny(vote,c,job)
        vote(a,job)
        assert job["stage"]=="审批中" and job["node"]==0
        deny(vote,a,job)
        deny(vote,admin,job)
        vote(b,job)
        assert job["node"]==1 and entries[1]["状态"]=="审批中"
        deny(confirm_receipt,db,admin,dict(owner="F",section=section,entry="1",reference="r",date="2026-11-01"))
        deny(vote,c,job,"reject")
        vote(c,job,"reject","补分配依据")
        assert entries[1]["状态"]=="已退回" and len(job["votes"])==3
        entries[1][money]="101"
        retry=submit(1)
        assert job["submitted"][money]=="100" and retry["submitted"][money]=="101"
        assert retry["id"]!=job["id"] and not retry["votes"]
        vote(a,retry)
        assert entries[1]["状态"]=="审批通过"
        configure_route(con,db,admin,dict(action="toggle",id=rule["id"],enabled=True))
        last=submit(4,admin)
        assert last["route"]["nodes"][1]["members"]==["丁"]
        vote(b,last);vote(a,last);vote(c,last)
        assert entries[4]["状态"]=="审批通过"
        deny(vote,admin,last)
        configure_route(con,db,admin,{**route,"id":rule["id"],"nodes":[dict(mode="all",members=["甲","乙"])]})
        deny(submit,5,admin)
        cfg=dict(action="save",module="自管基金",section="基金投决",minimum="0",nodes=[dict(mode="any",members=["乙"])],prior=["基金立项","尽职调查"],documents=["尽调报告"])
        for invalid in (dict(prior=["基金投决"]),dict(prior=["项目交割"]),dict(prior=["项目立项"]),dict(documents=["重复","重复"])):
            deny(configure_route,con,db,admin,{**cfg,**invalid})
        gate=configure_route(con,db,admin,cfg)
        data=db["notes"]["F"]
        data["基金投决"]=[dict(id="proposal",状态="草稿")]
        data["基金立项"]=[dict(id="start",状态="审批通过")]
        data["尽职调查"]=[dict(id="dd",状态="审批中")]
        fileid="original-1234567890"
        application=dict(action="submit",module="自管基金",owner="F",section="基金投决",entry="proposal",materials=[fileid])
        def present(**args):return workflow(db,writer,{**application,**args},con)
        deny(present)
        data["尽职调查"][0]["状态"]="审批通过"
        deny(present)
        doc=dict(id=fileid,类别="尽调报告",文件名称="报告.pdf")
        data["文档资料"]=[doc]
        deny(present)
        con.execute("insert into files values(?,?,?,?,?)",(fileid,"戊","报告.pdf","application/pdf",b"proof"))
        db["notes"]["other"]={"文档资料":[doc]}
        deny(present)
        db["notes"].pop("other")
        deny(lambda:present(materials=[]))
        deny(lambda:present(materials=["other"]))
        job=present()
        assert len(job["proof"])==3 and job["proof"][1]["entry"]=="dd"
        saved=job["proof"][2]["digest"]
        configure_route(con,db,admin,{**cfg,"id":gate["id"],"documents":["新分类"]})
        assert job["route"]["documents"]==["尽调报告"]
        con.execute("update files set content=? where id=?",(b"changed",fileid))
        decision=dict(task=job["id"],action="approve")
        deny(workflow,db,a,decision,con)
        workflow(db,a,{**decision,"action":"reject","comment":"请补交材料"},con)
        deny(present)
        doc["类别"]="新分类"
        retry=present()
        assert retry["proof"][2]["digest"]!=saved
        workflow(db,a,dict(task=retry["id"],action="approve"),con)
        assert data["基金投决"][0]["状态"]=="审批通过"
        from store import stage_order
        module="直投项目管理"
        order=stage_order(db,module)
        changed=order[:]
        changed[1],changed[2]=changed[2],changed[1]
        ordering=dict(action="order",module=module,order=changed)
        deny(configure_route,con,db,writer,ordering)
        deny(configure_route,con,db,admin,dict(ordering,order=changed[:-1]))
        deny(configure_route,con,db,admin,dict(ordering,order=[changed[0]]*len(changed)))
        configure_route(con,db,admin,ordering)
        assert stage_order(db,module)==changed and stage_order(db,"参股基金")[0]=="基金立项"
        backup=deepcopy(db)
        backup["settings"]["stageOrders"]={}
        deny(checked_save,con,admin,db,backup)
        cfg=dict(action="save",module=module,section="项目立项",nodes=[dict(mode="all",members=["乙","丙"])],advanceFrom="项目尽调",prior=["项目尽调"])
        deny(configure_route,con,db,admin,dict(cfg,advanceFrom="储备项目"))
        rule=configure_route(con,db,admin,cfg)
        deny(configure_route,con,db,admin,dict(ordering,order=order))
        project=dict(id="P",项目状态="储备项目",项目名称="阶段测试")
        db[module]=[project]
        db["notes"]["P"]={"项目尽调":[dict(id="ok",状态="审批通过")],"项目立项":[dict(id=str(i),状态="草稿") for i in range(3)]}
        def apply(i):
            return workflow(db,writer,dict(action="submit",owner="P",module=module,section="项目立项",entry=str(i)),con)
        deny(apply,0)
        project["项目状态"]="项目尽调"
        req=apply(0)
        vote(a,req)
        assert project["项目状态"]=="项目尽调"
        vote(b,req,"reject","补正")
        assert project["项目状态"]=="项目尽调"
        req=apply(0)
        vote(a,req);vote(b,req)
        assert project["项目状态"]=="项目立项" and req["advanceResult"]=="项目尽调 → 项目立项"
        assert req["advanceResult"] in db["notes"]["P"]["变更记录"][0]["操作"]
        project["项目状态"]="项目尽调"
        req=apply(1)
        project["项目状态"]="已终止"
        vote(a,req);vote(b,req)
        assert project["项目状态"]=="已终止" and "未自动推进" in req["advanceResult"]
        project["项目状态"]="项目尽调"
        req=apply(2)
        configure_route(con,db,admin,dict(action="toggle",id=rule["id"],enabled=False))
        configure_route(con,db,admin,dict(ordering,order=order))
        deny(configure_route,con,db,admin,dict(action="toggle",id=rule["id"],enabled=True))
        vote(a,req);vote(b,req)
        assert project["项目状态"]=="项目尽调" and "未自动推进" in req["advanceResult"]
        addition=dict(module=module,action="addStage",name="法务复核",phase="投前",after="项目尽调")
        deny(configure_route,con,db,writer,addition)
        for invalid in ("项目尽调","已终止","变更记录","财务情况","文档资料","constructor","__proto__","审核/测试","<img>"):
            deny(configure_route,con,db,admin,dict(addition,name=invalid))
        configure_route(con,db,admin,addition)
        assert stage_order(db,module)[3]=="法务复核"
        assert "法务复核" not in stage_order(db,"自管基金")
        deny(configure_route,con,db,admin,addition)
        unsafe=deepcopy(db)
        unsafe["settings"]["customStages"]={}
        deny(checked_save,con,admin,db,unsafe)
        configure_route(con,db,admin,dict(addition,module="自管基金",phase="基金",after="基金立项"))
        assert stage_order(db,"自管基金")[1]=="法务复核"
        configure_route(con,db,admin,dict(module="自管基金",action="removeStage",name="法务复核"))
        assert "法务复核" not in stage_order(db,"自管基金")
        configs=dict(action="save",module=module,section="法务复核",nodes=[dict(mode="all",members=["乙"])],prior=["项目尽调"],advanceFrom="项目尽调")
        deny(configure_route,con,db,admin,dict(configs,module="参股基金",prior=[],advanceFrom=""))
        configure_route(con,db,admin,configs)
        deny(configure_route,con,db,admin,dict(addition,name="专项复核"))
        deny(configure_route,con,db,admin,dict(addition,action="removeStage"))
        db["notes"]["P"]["法务复核"]=[dict(id="legal",事项名称="法务检查",状态="草稿")]
        custom=workflow(db,writer,dict(action="submit",module=module,owner="P",section="法务复核",entry="legal"))
        vote(a,custom)
        assert project["项目状态"]=="法务复核"
        configure_route(con,db,admin,dict(configs,section="项目决策",prior=["法务复核"],advanceFrom="法务复核"))
        db["notes"]["P"]["项目决策"]=[dict(id="next",状态="草稿")]
        second=workflow(db,writer,dict(action="submit",module=module,owner="P",section="项目决策",entry="next"))
        assert second["proof"][0]["stage"]=="法务复核"
        vote(a,second)
        assert project["项目状态"]=="项目决策"
        deny(configure_route,con,db,admin,dict(addition,action="removeStage"))
        print("Custom stage scoping, reserved names, guardrails, approvals and advancement passed")
        print("Stage order, frozen transitions, unanimous approval, stale status and incompatible reactivation passed")
        print("Prior stages, archive, cross-record, file hash, in-flight snapshot and resubmission passed")
        print("Approval thresholds, frozen routes, all/any, conflicts, votes, rejection, resubmission and receipt guard passed")

if __name__=="__main__":
    with TemporaryDirectory() as tmp:run(Path(tmp))
