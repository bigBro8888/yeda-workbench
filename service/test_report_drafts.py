from pathlib import Path
from tempfile import TemporaryDirectory
from store import connect, initialize, state, commit, Problem
from report_drafts import request

with TemporaryDirectory() as tmp:
    root=Path(tmp)
    initialize(root)
    with connect(root) as con:
        data=state(con)["data"]
        data["自管基金"]=[dict(id=i,基金名称=i) for i in ("A","B")]
        data["直投项目管理"]=[dict(id=i,项目名称=i) for i in ("P","Q")]
        commit(con,data,"甲","test","seed")
        revision=state(con)["revision"]
    scope=["A","基金经营季报","2026 年 Q3",""]
    draft=dict(raw="经营数据〔依据1〕",refs={"1":["经营摘要","正文","成本 10"]})
    def run(action="read",name="甲",role="经办人",status=200,**attrs):
        try:
            with connect(root) as con:
                result=request(con,dict(name=name,role=role),{**dict(account=name,scope=scope,action=action),**attrs})
                assert status==200
                return result
        except Problem as e:assert e.status==status,(str(e),e.status,status)
    assert run()["draft"] is None
    assert run("save",draft=draft,version=0)["version"]==1
    assert run()["draft"]==draft and run(name="乙")["draft"] is None
    run(name="乙",account="甲",status=403)
    run("save",draft=draft,version=0,status=409)
    run("save",draft=dict(raw="稿件",refs=draft["refs"]),version=1,status=400)
    for role in ("只读","范围只读","授权查阅","审批人"):run(role=role,status=403)
    for s in [["B",*scope[1:]],["A","基金经营季报","2026 年 Q2",""],["A","投资决策报告","","P"]]:
        assert run(scope=s)["draft"] is None
    run("save",draft=draft,version=0,scope=["A","投资决策报告","","P"])
    assert run(scope=["A","投资决策报告","","Q"])["draft"] is None
    for s in [["A","LP 运营报告","2026Q3","LP"],["sample",*scope[1:]],["A","投资决策报告","","x"]]:
        run("save",draft=draft,version=0,scope=s,status=400)
    initialize(root)
    assert run()["draft"]==draft
    with connect(root) as con:
        assert state(con)["revision"]==revision and "经营数据" not in str(state(con))
    print("Private drafts: scope, revision, permissions, conflict, persistence and LP exclusions passed")
