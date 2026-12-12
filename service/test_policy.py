"""Verify public-fund performance revisions, evidence and isolation without real business records."""
from pathlib import Path
from tempfile import TemporaryDirectory
from copy import deepcopy
from store import initialize,connect,commit,state,checked_save,Problem
import intake

def run():
    with TemporaryDirectory() as tmp:
        folder=Path(tmp)
        initialize(folder)
        with connect(folder) as con:
            d=state(con)["data"]
            d["自管基金"]=[{"id":"a","基金名称":"甲基金"},{"id":"b","基金名称":"乙基金"}]
            d["直投项目管理"]=[{"id":"p","企业全称":"测试企业","统一社会信用代码":" A001 "},{"id":"p2","企业全称":"别名","统一社会信用代码":"a001"}]
            d["notes"]["p"]={"财务情况":[dict(id="r",年度="2025",期间="三季度",报表类型="季度报表",币种="人民币",从业人数=100,本年累计纳税额="12",其中区内就业人数=70,其中区内缴纳税费=9)]}
            commit(con,d,"test","init","init")
        writer=dict(name="张",role="经办人")
        audit=dict(name="王",role="审批人")
        def send(user,action,**body):
            with connect(folder) as con:
                return intake.request(con,user,dict(action=action,revision=state(con)["revision"],**body))["data"]["settings"]["policyResults"]
        def denied(*args,**kw):
            try:send(*args,**kw)
            except Problem:return
            raise AssertionError("request should have been rejected")
        goal=dict(fund="a",period="2025",evidence="T",basis="工作目标",jobs=100,landed=2,capital=80,tax=20)
        denied(audit,"impactTarget",**goal)
        target=send(writer,"impactTarget",**goal)[0]
        denied(dict(name="张",role="管理员"),"impactApprove",id=target["id"],reason="本人")
        send(audit,"impactApprove",id=target["id"],reason="核验")
        b=dict(fund="a",period="2025Q3",project="p",region="开发区",stage="已落地",landedOn="2025-04-01",capital=60,tax=9,jobs=70,evidence="P1",basis="项目档案")
        for bad in [dict(landedOn="2025-10-01"),dict(jobs=101),dict(tax=13),dict(stage="已签约"),dict(period="2099Q1"),dict(jobs=1.1),dict(capital="")]:
            denied(writer,"impactFile",**{**b,**bad})
        row=send(writer,"impactFile",**b)[0]
        assert row["source"]["tax"]==9 and row["source"]["jobs"]==70
        denied(writer,"impactFile",**{**b,"evidence":"P2","fund":"b","project":"p2"})
        with connect(folder) as con:
            d=state(con)["data"]
            d["notes"]["p"]["财务情况"][0]["其中区内就业人数"]=75
            commit(con,d,"test","change","r")
        denied(audit,"impactApprove",id=row["id"],reason="已变化")
        send(audit,"impactReject",id=row["id"],reason="核对就业")
        row=send(writer,"impactFile",**{**b,"jobs":75})[0]
        send(audit,"impactApprove",id=row["id"],reason="核验")
        correction={**b,"jobs":74,"replaces":row["id"],"evidence":"P2"}
        pending=send(writer,"impactFile",**correction)
        assert pending[1]["status"]=="已认定"
        final=send(audit,"impactApprove",id=pending[0]["id"],reason="符合依据")
        assert final[0]["status"]=="已认定" and final[1]["status"]=="已替代"
        denied(writer,"impactFile",**{**b,"period":"2025Q4","evidence":"P3","fund":"b","project":"p2"})
        with connect(folder) as con:
            data=state(con)["data"]
            forged=deepcopy(data)
            forged["settings"]["policyResults"][0]["jobs"]=100000
            try:checked_save(con,writer,data,forged)
            except Problem:pass
            else:raise AssertionError("direct changes must fail")
        print("Policy goals, dual review, duplicate entities, stale finance, protected revisions passed")
if __name__=="__main__": run()
