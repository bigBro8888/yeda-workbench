"""Independent team drafts and safe retries after an interrupted response."""
from pathlib import Path
from tempfile import TemporaryDirectory
import reporting as reports
from store import initialize,connect,state,commit,Problem

def run(folder):
    initialize(folder)
    with connect(folder) as con:
        data=state(con)["data"]
        data["自管基金"]=[dict(id="a",基金名称="甲母基金")]
        data["参股基金"]=[dict(id="b",基金名称="乙参股基金")]
        commit(con,data,"test","seed","")
        rev=state(con)["revision"]
    base=dict(action="batchItem",batch="1"*32,kind="母基金穿透报告",quarter="2026Q3",
              template={"brand":"批量测试","order":[]},revision=rev)
    def save(fund="a",role="经办人",**override):
        with connect(folder) as con:
            return reports.request(con,dict(name="甲",role=role),dict(base,fund=fund,**override))
    def denied(**options):
        try:save(**options)
        except Problem:return
        raise AssertionError(options)
    for role in ("审批人","只读","范围只读","授权查阅"):denied(role=role)
    for kind in (reports.LP,*reports.PROJECTS):denied(kind=kind)
    denied(note="混入个人分析")
    denied(subject="其他项目")
    denied(batch="bad")
    first=save()["id"]
    denied(fund="missing")
    denied(fund="b",quarter="2026Q2")
    denied(fund="b",template={"brand":"变更"})
    second=save("b")["id"]
    assert first!=second
    with connect(folder) as con:
        commit(con,state(con)["data"],"test","new revision","")
    assert save()==dict(id=first,reused=True)
    denied(batch="2"*32)
    with connect(folder) as con:
        rows=con.execute("select * from reports order by fund").fetchall()
        assert len(rows)==2 and con.execute("select count(*) from report_batch_items").fetchone()[0]==2
        for row,expected,other in zip(rows,["甲母基金","乙参股基金"],["乙参股基金","甲母基金"]):
            assert expected in row["html"] and other not in row["html"]
            assert row["status"]=="草稿" and not row["scheduled"] and row["quarter"]=="2026Q3"
        assert con.execute("select count(*) from audit where event='投资报告 · batchItem'").fetchone()[0]==2
    print("Batch: roles, scope, independent failures, revision, idempotency and audit passed")

if __name__=="__main__":
    with TemporaryDirectory() as tmp:run(Path(tmp))
