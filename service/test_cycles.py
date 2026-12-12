"""Run the actual scheduler against a temporary team workspace with a controlled date."""
from copy import deepcopy
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import intake
from feishu import digest
from store import initialize,connect,create_account,commit,state,checked_save,Problem

def run():
    with TemporaryDirectory() as tmp:
        folder=Path(tmp)
        initialize(folder)
        admin=dict(role="管理员",name="甲")
        ops=dict(role="经办人",name="乙")
        with connect(folder) as con:
            create_account(con,"乙","temporary-local-test","经办人")
            data=state(con)["data"]
            data["直投项目管理"]=[dict(id="p",项目名称="保密企业"),dict(id="r",项目状态="全部退出"),dict(id="s",项目名称="已报项目")]
            data["notes"]["s"]={"财务情况":[{"报表类型":"季度报表","年度":"2026","期间":"四季度","id":"posted"}]}
            data["参股基金"]=[dict(id="f",基金名称="保密子基金")]
            commit(con,data,"test","init","init")
        def load():
            with connect(folder) as con:return state(con)
        def send(actor,action,when="2026-11-30",**body):
            with connect(folder) as con,patch("intake.date") as clock:
                clock.today.return_value=date.fromisoformat(when)
                return intake.request(con,actor,dict(action=action,revision=state(con)["revision"],**body))
        def reject(*args,**kw):
            try:send(*args,**kw)
            except Problem:return
            raise AssertionError("unexpected permission")
        def tick(s):return intake.tick(folder,date.fromisoformat(s))
        cfg=dict(first="2026Q4",last="2027Q2",targets=["p","f","s","r"],owner="乙",name="季度采集",days=15,lead=3,repeat=3)
        reject(dict(name="丙",role="只读"),"cycleCreate",**cfg)
        reject(ops,"cycleTick",system=True)
        for invalid in [dict(owner="不存在"),dict(first="2025Q1"),dict(last="2030Q4"),dict(days=3),dict(repeat=0),dict(targets=["p","p"])]:
            reject(ops,"cycleCreate",**{**cfg,**invalid})
        first=send(ops,"cycleCreate",**cfg)["data"]
        plan=first["settings"]["intakePlans"][0]
        reject(admin,"cycleCreate",**cfg)
        forged=deepcopy(first)
        forged["settings"]["intakePlans"][0]["days"]=30
        with connect(folder) as con:
            try:checked_save(con,admin,first,forged)
            except Problem:pass
            else:raise AssertionError("unprotected plan")
        assert not tick("2026-12-31")
        assert tick("2027-01-01")
        initial=load()
        tasks=initial["data"]["settings"]["intake"]
        assert len(tasks)==2 and {t["kind"] for t in tasks}=={"企业","子基金"}
        assert all(t["manager"]=="乙" and t["due"]=="2027-01-15" for t in tasks)
        assert len(initial["data"]["settings"]["intakePlans"][0]["runs"][0]["skipped"])==2
        assert not tick("2027-01-01") and initial==load()
        assert not tick("2027-01-11")
        assert tick("2027-01-12") and not tick("2027-01-13")
        msg=digest(load()["data"],"2027-01-12")
        assert "即将截止 2 项" in msg and "保密" not in msg
        assert tick("2027-01-15") and tick("2027-01-16")
        assert not tick("2027-01-18") and tick("2027-01-19")
        for t in tasks:send(ops,"cancel","2027-01-19",id=t["id"])
        reject(dict(role="经办人",name="丙"),"cyclePause","2027-01-20",id=plan["id"])
        send(ops,"cyclePause","2027-01-20",id=plan["id"])
        assert not tick("2027-04-02")
        send(ops,"create","2027-04-02",period="2027Q1",due="2027-04-10",targets=["p"])
        resumed=send(admin,"cycleResume","2027-04-20",id=plan["id"])["data"]["settings"]
        assert resumed["intakePlans"][0]["runs"][0]["created"]==2
        assert len([t for t in resumed["intake"] if t["period"]=="2027Q1" and t["target"]=="p"])==1
        assert all(t["alertDate"]=="2027-04-20" for t in resumed["intake"] if t["period"]=="2027Q1" and t.get("schedule"))
        assert tick("2027-07-02") and not tick("2027-07-02")
        last=load()["data"]["settings"]["intakePlans"][0]
        assert last["next"]=="" and len(last["runs"])==3
        print("Quarter rollover, reminders, no duplicate writes, permissions, skipped tasks and pause/resume passed")
if __name__=="__main__":run()
