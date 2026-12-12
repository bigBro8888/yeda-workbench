"""Run revenue monitoring and remediation with real storage and no outside requests."""
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from copy import deepcopy
import intake
from store import initialize,create_account,connect,commit,state,Problem,checked_save

def run(folder):
    initialize(folder)
    admin=dict(role="管理员",name="甲")
    ops=dict(role="经办人",name="乙")
    review=dict(role="审批人",name="丙")
    now=date(2027,4,2)
    with connect(folder) as con:
        create_account(con,"乙","test-account-only","经办人")
        d=state(con)["data"]
        for i in range(9):
            k=str(i)
            d["直投项目管理"].append(dict(id=k,项目名称="企业"+k,项目状态="全部退出" if i==1 else "部分退出"))
            rows=[dict(id=str(n),报表类型="季度报表",年度=y,期间=q,币种="人民币",本年累计营业收入=v)
                  for n,(y,q,v) in enumerate([(2026,"二季度",150),(2026,"三季度",250),(2026,"四季度",330),(2027,"Q1",60)])]
            if i==2:rows.pop(0)
            if i==3:rows.append(dict(rows[0],id="extra"))
            if i==4:rows[0]["币种"]="美元"
            if i==5:rows[2]["本年累计营业收入"]=250
            if i==6:rows[3]["本年累计营业收入"]=79
            if i==7:rows[2]["本年累计营业收入"]=""
            if i==8:rows[3]["本年累计营业收入"]=80
            d["notes"][k]={"财务情况":rows}
        commit(con,d,"test","test","seed")
    def send(user,action,**args):
        with connect(folder) as con,patch("intake.date") as clock:
            clock.today.return_value=now
            intake.request(con,user,dict(action=action,revision=state(con)["revision"],**args))
    def reject(*a,**kw):
        try:send(*a,**kw)
        except Problem:return
        raise AssertionError("expected denial")
    def get():
        with connect(folder) as con:return state(con)["data"]
    def jobs():return get()["settings"]["collaboration"]
    cfg=dict(enabled=True,owner="乙",days=7,minimum=20)
    assert not intake.sales_tick(folder,now)
    reject(ops,"salesRule",**cfg)
    reject(admin,"salesRule",**dict(cfg,owner="不存在"))
    send(admin,"salesRule",**cfg)
    reject(ops,"salesTick")
    assert intake.sales_tick(folder,now) and not intake.sales_tick(folder,now)
    task,=jobs()
    assert task["target"]=="0" and task["due"]=="2027-04-09" and task["assignee"]=="乙"
    assert [x["amount"] for x in task["sales"]["points"]]==[100,80,60]
    key=task["id"]
    send(ops,"riskSubmit",id=key,reason="已跟进",evidence="附件编号 1")
    with connect(folder) as con:
        old=state(con)["data"]
        forged=deepcopy(old)
        forged["settings"]["salesRule"]["days"]=1
        try:checked_save(con,admin,old,forged)
        except Problem:pass
        else:raise AssertionError("rule bypass")
        old["notes"]["0"]["财务情况"][-1]["本年累计营业收入"]=120
        commit(con,old,"test","test","revision")
    reject(review,"riskApprove",id=key,reason="旧底稿")
    send(review,"riskReturn",id=key,reason="请核对修订版")
    send(ops,"riskSubmit",id=key,reason="已核对",evidence="新底稿")
    send(review,"riskApprove",id=key,reason="修订已核实")
    assert jobs()[0]["closed"] and jobs()[0]["sales"]["points"][-1]["amount"]==60
    send(admin,"salesRule",**dict(cfg,enabled=False))
    assert not intake.sales_tick(folder,now)
    print("Revenue monitoring: cross-year, exclusions, thresholds, deduplication, revision and independent review passed")

with TemporaryDirectory() as folder:run(Path(folder))
