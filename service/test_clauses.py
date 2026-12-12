"""Exercise contract checks against real team actions and server report rendering."""
from pathlib import Path
from tempfile import TemporaryDirectory
from copy import deepcopy
from store import initialize,connect,state,commit,checked_save,Problem,create_account
import secrets,intake,reporting

def deny(fn):
    try:fn()
    except Problem:return
    raise AssertionError("expected denial")

def run(folder):
    initialize(folder)
    admin=dict(name="甲",role="管理员")
    reviewer=dict(name="乙",role="审批人")
    with connect(folder) as con:
        for u in (admin,reviewer):create_account(con,u["name"],secrets.token_urlsafe(20),u["role"])
        d=state(con)["data"]
        d["直投项目管理"]=[dict(id=x,项目名称=x,项目状态="项目出资") for x in ("P","Q")]
        d["自管基金"]=[dict(id="F",基金名称="甲基金")]
        d["notes"]["F"]={"已投项目信息":[dict(id="pos"+x,关联档案=x,项目名称=x,生效日期="2024-01-01") for x in ("P","Q")]}
        d["notes"]["P"]={"协议签订":[dict(id="a",合同名称="补充协议")],"财务情况":[dict(id="s",年度="2025",报表类型="年度报表",币种="人民币",本年累计净利润=70)]}
        d["notes"]["Q"]={"协议签订":[dict(id="b",合同名称="其他协议")]}
        commit(con,d,"system","seed","")
    def act(user,action,**kw):
        with connect(folder) as con:
            return intake.request(con,user,dict(action=action,revision=state(con)["revision"],**kw))["data"]
    args=dict(project="P",contract="a",title="年度利润承诺",kind="业绩承诺",owner="甲",metric="本年累计净利润",op="≥",target=80,period="2025年度",due="2026-04-30",lead=15)
    deny(lambda:act(reviewer,"clCreate",**args))
    deny(lambda:act(admin,"clCreate",**dict(args,contract="b")))
    deny(lambda:act(admin,"clCreate",**dict(args,due="2025-12-30")))
    d=act(admin,"clCreate",**args)
    deny(lambda:act(admin,"clCreate",**args))
    key=d["settings"]["clauses"][0]["id"]
    def submit(outcome):
        return act(admin,"clSubmit",id=key,outcome=outcome,basis="核对审计报告",comment="核查完成")["settings"]["clauses"][0]["events"][-1]["id"]
    def review(v):return act(reviewer,"clReview",id=key,submission=v,comment="已复核")
    deny(lambda:submit("履约确认"))
    deny(lambda:submit("处置完成"))
    first=submit("异常上报")
    deny(lambda:act(admin,"clReview",id=key,submission=first,comment="自审"))
    d=review(first)
    assert d["settings"]["clauses"][0]["events"][-1]["action"]=="clFlag"
    second=submit("处置完成")
    deny(lambda:review(first))
    def update(value):
        with connect(folder) as con:
            d=state(con)["data"]
            d["notes"]["P"]["财务情况"][0]["本年累计净利润"]=value
            commit(con,d,"system","change","")
    update(72)
    deny(lambda:review(second))
    act(reviewer,"clReturn",id=key,submission=second,comment="重新核对")
    d=review(submit("处置完成"))
    deny(lambda:submit("异常上报"))
    assert d["settings"]["clauses"][0]["events"][-1]["action"]=="clAccept"
    update(81)
    with connect(folder) as con:
        d=state(con)["data"]
        for bad in ("clauses","协议签订"):
            copy=deepcopy(d)
            (copy["settings"] if bad=="clauses" else copy["notes"]["P"])[bad].clear()
            deny(lambda:checked_save(con,admin,d,copy))
        def report(kind,subject=""):
            rid=reporting.create(con,state(con),dict(kind=kind,subject=subject,fund="F"),"甲")
            return con.execute("select html from reports where id=?",(rid,)).fetchone()[0]
        assert "底稿变化待核" in report("投资决策报告","P")
        assert "年度利润承诺" not in report("投资决策报告","Q")
        assert "年度利润承诺" in report("投后风险报告")
    review(submit("履约确认"))
    print("Clauses: contract scope, floor, escalation, dual review, stale evidence, reopening and reports passed")

if __name__=="__main__":
    with TemporaryDirectory() as folder:run(Path(folder))
