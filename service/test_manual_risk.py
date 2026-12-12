"""End-to-end manual risk registration, approval, remediation and report scope."""
from copy import deepcopy
import json, secrets, tempfile
from pathlib import Path
from store import initialize, connect, create_account, state, commit, checked_save, workflow, Problem
import intake, reporting, feishu

def denied(fn,*args):
    try:fn(*args)
    except Problem:return
    raise AssertionError("operation should have failed")

def run(folder):
    initialize(folder)
    admin=dict(name="甲",role="管理员")
    audit=dict(name="乙",role="审批人")
    owner=dict(name="丙",role="经办人")
    with connect(folder) as con:
        for u in (admin,audit,owner):
            create_account(con,u["name"],secrets.token_urlsafe(20),u["role"])
        data=state(con)["data"]
        data["直投项目管理"]=[dict(id="p",项目名称="制造业"),dict(id="q",项目名称="其他项目")]
        data["自管基金"]=[dict(id="f",基金名称="母基金")]
        data["notes"]["f"]={"已投项目信息":[{"关联档案":"p","生效日期":"2024-01-01","权益比例（%）":20,"累计已投金额（万元）":50,"id":"inv"}]}
        for p in ("p","q"):
            data["notes"][p]={"重大风险事项":[dict(id="same",风险内容=p+"订单取消",风险级别="高",发生日期="2026-09-20",状态="草稿")]}
        commit(con,data,"test","test","test")
    def act(user,action,**kw):
        with connect(folder) as con:
            return intake.request(con,user,dict(action=action,revision=state(con)["revision"],id=key,**kw))["data"]
    def step(user,action,**kw):
        with connect(folder) as con:
            db=state(con)["data"]
            task=workflow(db,user,dict(action=action,**kw))
            commit(con,db,user["name"],action,"p")
            return task
    def report():
        with connect(folder) as con:
            key=reporting.create(con,state(con),dict(fund="f",kind="投后风险报告"),"甲")
            return con.execute("select html from reports where id=?",(key,)).fetchone()[0]
    key='manual:'+json.dumps(["p","same"],separators=(",",":"))
    request=dict(module="直投项目管理",owner="p",section="重大风险事项",entry="same")
    assign=dict(owner="丙",due="2099-01-01",reason="核实赔偿条款")
    denied(lambda:act(admin,"riskAssign",**assign))
    task=step(admin,"submit",**request)
    denied(lambda:act(admin,"riskAssign",**assign))
    step(audit,"reject",task=task["id"])
    denied(lambda:act(admin,"riskAssign",**assign))
    task=step(admin,"submit",**request)
    approved=step(audit,"approve",task=task["id"])
    assert "待分派" in report()
    data=act(admin,"riskAssign",**assign)
    assert "风险整改 1 项" in feishu.digest(data,"2026-12-01")
    denied(lambda:act(admin,"riskSubmit",reason="已补",evidence="编号"))
    act(owner,"riskSubmit",reason="已确认",evidence="条款 3")
    act(audit,"riskReturn",reason="请附补充协议")
    data=act(owner,"riskSubmit",reason="协议已核",evidence="补充 01")
    assert "整改待复核 1 项" in feishu.digest(data,"2026-12-01")
    html=report()
    assert "协议已核" in html and "q订单取消" not in html and html.count("p订单取消")==2
    data=act(audit,"riskApprove",reason="已确认赔偿")
    case=data["notes"]["p"]["重大风险事项"][0]
    assert case["状态"]=="审批通过" and case["remedy"]["status"]=="已销号"
    assert case["remedy"]["events"][1]["evidence"]=="条款 3" and approved in data["notes"]["daily"]
    assert "remedy" not in data["notes"]["q"]["重大风险事项"][0]
    assert not feishu.digest(data,"2026-12-01")
    assert "已确认赔偿" in report()
    denied(lambda:act(admin,"riskAssign",**assign))
    with connect(folder) as con:
        for p in ("p","q"):
            forged=deepcopy(data)
            forged["notes"][p]["重大风险事项"][0]["remedy"]={"status":"已销号"}
            denied(checked_save,con,admin,data,forged)
        data["notes"]["q"]["重大风险事项"][0]["状态"]="已提交"
        data["settings"]["直投项目开启审批流程"]="否"
        commit(con,data,"test","test","test")
    assert step(admin,"submit",**{**request,"owner":"q"})["stage"]=="审批通过"
    key='manual:["q","same"]'
    act(admin,"riskAssign",**assign)
    print("Manual risk approval, rejection, exemption, dual review, immutable records, scoped reports and alerts passed")

if __name__=="__main__":
    with tempfile.TemporaryDirectory() as folder:run(Path(folder))
