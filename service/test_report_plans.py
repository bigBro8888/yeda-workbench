"""Exercise scheduled reports on isolated data with no network calls."""
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from store import initialize, connect, state, commit, Problem
import reporting as r

def run(folder):
    initialize(folder)
    with connect(folder) as con:
        data=state(con)["data"]
        data["自管基金"]=[{"id":"f","基金名称":"测试一号"}]
        data["直投项目管理"]=[{"id":"p","项目名称":"测试项目"}]
        data["notes"]["f"]={"认缴/实缴信息":[{"id":"a","投资人名称":"甲机构"},{"id":"b","投资人名称":"乙机构"}],
            "已投项目信息":[{"关联档案":"p","生效日期":"2025-01-01","权益比例（%）":20,"累计已投金额（万元）":50,"id":"i"}]}
        commit(con,data,"admin","test","test")
        rev=state(con)["revision"]
    def req(action,role="管理员",**kwargs):
        with connect(folder) as con:
            return r.request(con,dict(role=role,name="测试"),dict(action=action,**kwargs))
    def tick(month,day,hour):
        r.tick(folder,lambda *args: (_ for _ in ()).throw(AssertionError()),datetime(2027,month,day,hour))
    def rows():
        with connect(folder) as con:
            return con.execute("select * from reports join report_subjects on reports.id=report_subjects.report").fetchall()
    for action,kw in [("plans",dict(role="只读")),("planSave",dict(kind=r.LP,revision=rev,day=1,fund="f",subject="a",template={"order":[1,1]}))]:
        try:req(action,**kw)
        except Problem:pass
        else:raise AssertionError(action)
    for kind in r.KINDS[1:]:
        for subject in (["a","b"] if kind==r.LP else ["p"] if kind in r.PROJECTS else [""]):
            source=r.SPECIAL_SOURCES[kind][0]
            extra=dict(source=source,style="折线图" if source in r.HISTORY+r.LP_HISTORY else "条形图",slot=0,span=4)
            plan=req("planSave",fund="f",kind=kind,subject=subject,revision=rev,day=4,
                template=dict(order=[1,0] if kind==r.LP else [],brand="<测试>",theme="teal",blocks=[extra]))
            if subject=="a":key=plan["id"]
    for invalid in [dict(source="企业穿透成本"),dict(note="其他投资人的资料"),dict(title="个人姓名"),dict(span=40),dict(slot=8)]:
        try:req("planSave",fund="f",kind=r.LP,subject="a",revision=rev,day=4,template=dict(blocks=[dict({"source":"季度实缴与分配","style":"折线图","slot":0},**invalid)]))
        except Problem:pass
        else:raise AssertionError("invalid LP template")
    tick(1,4,8)
    assert not rows()
    req("planToggle",id=key,enabled=False)
    tick(1,4,9)
    assert len(rows())==10
    req("planToggle",id=key,enabled=True)
    tick(2,1,10)
    initialize(folder)
    tick(2,2,10)
    assert len(rows())==11
    for row in rows():
        assert row["status"]=="待复核" and row["scheduled"]==2
        html=row["html"]
        assert "&lt;测试&gt;" in html and "#075e5b" in html
        assert "<h2>"+r.SPECIAL_SOURCES[row["kind"]][0]+"</h2>" in html
        if row["kind"]==r.LP:
            assert row["quarter"]=="2026Q4" and ("甲机构" in html)!=("乙机构" in html)
            assert html.index("<h2>收付明细")<html.index("<h2>投资人专属对账")
        elif row["kind"]=="母基金穿透报告":
            assert row["quarter"]=="2026Q4" and "子基金季度报送" in html and "子基金报送 2026Q4" in html
        elif row["kind"] in r.YEARS:assert row["quarter"]=="2026"
        else:assert not row["quarter"]
    with connect(folder) as con:
        data=state(con)["data"]
        data["notes"]["f"]["认缴/实缴信息"][0]["投资人名称"]="变更机构"
        commit(con,data,"admin","test","test")
    tick(4,5,10)
    assert len(rows())==19
    assert any(x["id"]==key and "失败" in x["result"] for x in req("plans")["items"])
    assert all("分析说明 · 待人工复核" not in row["html"] for row in rows())
    with connect(folder) as con:
        current=state(con)
        data=current["data"]
        data["notes"]["p"]={"项目估值":[{"估值基准日":date,"未退出部分公允价值（万元）":99999} for date in ("2025-01-01","2025-01-01","2099-01-01")]}
        commit(con,data,"admin","test","test")
        version=state(con)["revision"]
    for kind in r.KINDS[1:]:
        note="仅限"+kind+"内部核对〔依据1〕<script>bad</script>"
        kw=dict(kind=kind,fund="f",revision=version,note=note,subject="p" if kind in r.PROJECTS else "",quarter="2026" if kind in r.YEARS else "")
        if kind==r.LP:
            try:req("create",**dict(kw,subject="a",quarter="2026Q3"))
            except Problem as exc:assert "分析稿" in str(exc)
            else:raise AssertionError("LP note accepted")
            continue
        req("create",**kw)
        manual=[x for x in rows() if x["kind"]==kind and not x["scheduled"]]
        assert len(manual)==1,kind
        html=manual[0]["html"]
        assert html.count("分析说明 · 待人工复核")==1 and "仅限"+kind+"内部核对〔依据1〕&lt;script&gt;" in html
        if kind=="项目退出分析报告":assert "存在多份估值" in html and "99,999" not in html
    frozen=next(x for x in rows() if x["kind"]=="母基金穿透报告" and x["quarter"]=="2026Q4")
    original=req("read",id=frozen["id"])
    assert "没有可识别" in original["childCheck"]["html"]
    with connect(folder) as con:
        data=state(con)["data"]
        data["参股基金"]=[{"id":"child","基金名称":"子基金甲"}]
        data["notes"]["f"]["已投子基金信息"]=[{"id":"link","关联档案":"child","权益比例（%）":15,"生效日期":"2025-01-01"}]
        values={"期末净资产（万元）":"312.45"}
        data["settings"]["intake"]=[dict(id="job",target="child",kind="子基金",period="2026Q4",status="已完成",values=values)]
        data["notes"]["child"]={"基金估值":[dict(values,任务编号="job",定期估值季度="2026Q4",填写时间="2027-01-06")]}
        commit(con,data,"admin","test","test")
    updated=req("read",id=frozen["id"])
    assert updated["html"]==original["html"] and updated["digest"]==original["digest"]
    assert "312.45" in updated["childCheck"]["html"] and "312.45" not in updated["html"]
    assert "childCheck" not in req("read",id=next(x["id"] for x in rows() if x["kind"]==r.LP))
    print("Current child check reflects late data without rewriting the archived snapshot")
    print("All nine internal report supplements, escaping, valuation conflicts and LP denial passed")
    print("Scheduled reports passed: all ten kinds, two LPs, rollover, retry, identity and layout")

if __name__=="__main__":
    with TemporaryDirectory() as tmp:run(Path(tmp))
