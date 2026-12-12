"""Verify project scope, reassignment, evidence, reviewer separation and meeting snapshots."""
from tempfile import TemporaryDirectory
from pathlib import Path
from datetime import date
from copy import deepcopy
import secrets
from store import initialize,connect,create_account,state,commit,checked_save,Problem
import intake,reporting

def deny(fn):
    try:fn()
    except Problem:return
    raise AssertionError("expected denial")

def run(folder):
    initialize(folder)
    admin=dict(name="甲",role="管理员")
    owner=dict(name="乙",role="经办人")
    audit=dict(name="丙",role="审批人")
    with connect(folder) as con:
        for user in (admin,owner,audit):create_account(con,user["name"],secrets.token_urlsafe(20),user["role"])
        d=state(con)["data"]
        d["直投项目管理"]=[dict(id="P",项目名称="甲项目"),dict(id="Q",项目名称="乙项目")]
        d["自管基金"]=[dict(id="F",基金名称="测试基金")]
        d["notes"]["P"]={"文档资料":[dict(id="proof",文件名称="财务核验.pdf")]}
        d["notes"]["Q"]={"文档资料":[dict(id="other",文件名称="外部.pdf")]}
        d["notes"]["F"]={"已投项目信息":[dict(id="pos"+p,关联档案=p,项目名称=name) for p,name in [("P","甲项目"),("Q","乙项目")]]}
        commit(con,d,"init","init","init")
    def act(user,action,**kw):
        with connect(folder) as con:
            return intake.request(con,user,dict(action=action,revision=state(con)["revision"],**kw))["data"]
    task=dict(area="财务",title="核对账款",due="2099-03-01",owner="乙")
    deny(lambda:act(audit,"ddCreate",project="P",tasks=[task]))
    deny(lambda:act(admin,"ddCreate",project="P",tasks=[task,task]))
    deny(lambda:act(admin,"ddCreate",project="P",tasks=[dict(task,owner="不存在")]))
    d=act(admin,"ddCreate",project="P",tasks=[task,dict(task,area="法律",title="股权变动")])
    key=d["settings"]["diligence"][0]["id"]
    move=dict(id=key,due="2099-03-02",comment="人员调整",owner="甲")
    act(admin,"ddAssign",**move)
    submit=dict(id=key,level="高风险",finding="收入确认待核验",basis="走查三笔凭证",file="proof")
    deny(lambda:act(owner,"ddSubmit",**submit))
    deny(lambda:act(admin,"ddSubmit",**dict(submit,file="other")))
    act(admin,"ddSubmit",**submit)
    deny(lambda:act(admin,"ddApprove",id=key,comment="自审"))
    with connect(folder) as con:
        data=state(con)["data"]
        data["notes"]["P"]["文档资料"][0]["文件名称"]="变更.pdf"
        commit(con,data,"test","edit","P")
    deny(lambda:act(audit,"ddApprove",id=key,comment="文件已变化"))
    with connect(folder) as con:
        data=state(con)["data"]
        data["notes"]["P"]["文档资料"][0]["文件名称"]="财务核验.pdf"
        commit(con,data,"test","restore","P")
    act(audit,"ddReturn",id=key,comment="补充依据")
    act(admin,"ddSubmit",**dict(submit,basis="追加核对银行明细"))
    d=act(audit,"ddApprove",id=key,comment="保留风险提示")
    assert len(d["settings"]["diligence"][0]["history"])==6
    meeting=dict(project="P",subject="投资决策",place="会议室",memo="审议",date=date.today().isoformat(),values=[80]*5,threshold=1,members=["丙"])
    deny(lambda:act(admin,"convene",**meeting))
    d=act(admin,"convene",**meeting,disposition="补证后再议")
    other=d["settings"]["diligence"][1]["id"]
    d=act(owner,"ddSubmit",id=other,level="未见异常",basis="登记档案",finding="股权结构清晰")
    assert d["settings"]["committees"][0]["diligence"][1]["status"]=="待核查"
    with connect(folder) as con:
        bad=deepcopy(d)
        bad["settings"]["diligence"].clear()
        deny(lambda:checked_save(con,admin,d,bad))
        def report(p):
            key=reporting.create(con,state(con),dict(fund="F",kind="投资决策报告",subject=p),"甲")
            return con.execute("select html from reports where id=?",(key,)).fetchone()[0]
        a,b=report("P"),report("Q")
        for text in ["补证后再议","追加核对银行明细","股权结构清晰","财务核验.pdf","保留风险提示"]:
            assert text in a and text not in b,text
    print("Diligence: permissions, duplicate tasks, evidence isolation, review, meeting freeze and report scope passed")

if __name__=="__main__":
    with TemporaryDirectory() as tmp:run(Path(tmp))
