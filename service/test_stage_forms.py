"""Custom stage form authorization, data integrity and frozen submissions."""
from tempfile import TemporaryDirectory
from pathlib import Path
from copy import deepcopy
import secrets
from store import create_account,match_route,initialize,connect,commit,state,checked_save,configure_route,workflow,Problem
import intake

def deny(fn,*args):
    try:fn(*args)
    except Problem:return
    raise AssertionError("expected rejection")

def run(folder):
    initialize(folder)
    admin=dict(name="管理员甲",role="管理员")
    writer=dict(name="经办乙",role="经办人")
    module="直投项目管理"
    stage="法务复核"
    add=dict(action="addStage",module=module,name=stage,after="项目尽调",phase="投前")
    with connect(folder) as con:
        d=state(con)["data"]
        d[module]=[dict(id="P",项目名称="示例项目")]
        d["notes"]["P"]={}
        configure_route(con,d,admin,add)
        d["notes"]["P"][stage]=[dict(id="a",事项名称="历史申请",状态="草稿")]
        commit(con,d,"test","seed","")
    def field(user=admin,**args):
        with connect(folder) as con:
            body=dict(action="stageFieldSave",kind=module,stage=stage,required=True,revision=state(con)["revision"])
            return intake.request(con,user,{**body,**args})["data"]
    def change(old,**updates):
        with connect(folder) as con:
            new=deepcopy(old)
            new["notes"]["P"][stage][0].update(updates)
            return checked_save(con,writer,old,new)
    spec=dict(label="审查结论",type="单选",choices="通过\n补正")
    deny(lambda:field(writer,**spec))
    deny(lambda:field(**spec,stage="项目尽调"))
    deny(lambda:field(**dict(spec,label="状态")))
    data=field(**spec)
    key=data["settings"]["stageForms"][0]["key"]
    assert key.startswith("sf_")
    deny(lambda:field(**spec))
    data=field(label="复核日期",type="日期")
    date=data["settings"]["stageForms"][-1]["key"]
    data=field(label="合同金额",type="数值")
    amount=data["settings"]["stageForms"][-1]["key"]
    submit=dict(action="submit",module=module,section=stage,owner="P",entry="a")
    deny(workflow,deepcopy(data),writer,submit)
    values={key:"补正",date:"2026-02-28",amount:"0"}
    for k,val in [(key,"无效"),(key,""),(date,"2026-02-29"),(amount,"1e4"),("sf_unknown","x")]:
        deny(lambda:change(data,**{**values,k:val}))
    with connect(folder) as con:
        forged=deepcopy(data)
        forged["settings"]["stageForms"]=[]
        deny(checked_save,con,admin,data,forged)
        updated=change(data,**values)
        reviewer=dict(name="审批丙",role="审批人")
        create_account(con,reviewer["name"],secrets.token_urlsafe(18),reviewer["role"])
        routed=deepcopy(updated)
        subject=routed[module][0]
        subject.update({"清科行业":"制造",key:"通过",amount:"900"})
        base=dict(action="save",module=module,section=stage,minimum="0",nodes=[dict(mode="any",members=["审批丙"])])
        condition=dict(priority=10,mode="all",terms=[dict(key="清科行业",value="制造"),dict(key=key,value="补正"),dict(key=amount,op="range",value="0",upper="100")])
        deny(configure_route,con,routed,admin,dict(base,section="项目尽调",branch=condition))
        deny(configure_route,con,routed,admin,dict(base,branch=dict(priority=5,key=date,value="2026-02-28")))
        fallback=configure_route(con,routed,admin,base)
        route=configure_route(con,routed,admin,dict(base,branch=condition))
        def pick(row):return match_route(routed,module,stage,row,writer["name"],subject)
        deny(pick,{key:"补正"})
        assert pick({**values,"清科行业":"其他",amount:"100"})["id"]==route["id"]
        assert pick({**values,amount:"100.01"})["id"]==fallback["id"]
        assert pick({**values,key:"通过"})["id"]==fallback["id"]
        deny(intake.execute,routed,dict(action="stageFieldToggle",key=key,kind=module,stage=stage),admin,"2026-12-01")
        req=workflow(routed,writer,submit)
        observed=req["route"]["observed"]
        assert observed[amount]["value"]=="0" and observed[key]["label"]=="本次填报 · 审查结论"
        approve=dict(action="approve",task=req["id"])
        changed=deepcopy(routed)
        changed["notes"]["P"][stage][0][amount]="1"
        deny(workflow,changed,reviewer,approve)
        workflow(routed,reviewer,approve)
        assert req["stage"]=="审批通过"
        task=workflow(updated,writer,submit)
        assert task["submitted"]["审查结论"]=="补正" and task["submitted"]["合同金额"]=="0"
        commit(con,updated,"test","submit","")
    deny(lambda:field(key=key,label="结论",choices="通过"))
    renamed=field(key=key,label="法律意见",choices="通过\n补正")
    assert renamed["notes"]["daily"][0]["submitted"]["审查结论"]=="补正"
    disabled=field(action="stageFieldToggle",key=key)
    assert disabled["notes"]["P"][stage][0][key]=="补正"
    restored=field(action="stageFieldToggle",key=key)
    assert restored["settings"]["stageForms"][0]["active"]
    print("Stage forms: roles, required, date, zero, forgery, single-select, snapshot and archive passed")

with TemporaryDirectory() as folder:run(Path(folder))
