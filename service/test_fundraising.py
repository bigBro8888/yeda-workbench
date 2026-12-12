"""Run the actual server mutation path against an isolated workspace."""
from pathlib import Path
from copy import deepcopy
from tempfile import TemporaryDirectory
from store import initialize,connect,state,commit,checked_save,Problem
import intake,reporting

def denied(fn):
    try:fn()
    except Problem:return
    raise AssertionError("unexpected success")

def run(folder):
    initialize(folder)
    owner=dict(name="经办甲",role="经办人")
    with connect(folder) as con:
        data=state(con)["data"]
        data["自管基金"]=[dict(id=x,基金名称=x,基金认缴规模=1000) for x in ("f","g")]
        assert "投资人库" in data
        commit(con,data,"test","seed","f")
    def act(action,who=owner,**kw):
        with connect(folder) as con:
            return intake.request(con,who,dict(action=action,revision=state(con)["revision"],**kw))["data"]
    base=dict(fund="f",name="示例创投",type="机构",internal="否",due="2099-01-01",amount="200",note="初步接洽")
    denied(lambda:act("raiseNew",dict(role="只读",name="乙"),**base))
    d=act("raiseNew",**base)
    id=d["settings"]["fundraising"][0]["id"]
    denied(lambda:act("raiseNew",**dict(base,name="示例 创投")))
    denied(lambda:act("raiseConvert",id=id))
    def advance(**kw):
        return act("raiseFollow",**dict(dict(id=id,note="跟进",due="2099-01-02",amount="200",advance=True),**kw))
    denied(lambda:advance(amount="-1"))
    advance()
    advance()
    denied(lambda:advance(signed="2025-02-30",contract="A"))
    advance(signed="2025-02-28",contract="A")
    d=act("raiseConvert",id=id)
    denied(lambda:act("raiseConvert",id=id))
    row=d["notes"]["f"]["认缴/实缴信息"][0]
    assert row["实缴金额（万元）"]==0 and row["认缴占比（%）"]==20 and row["募资来源"]==id
    assert len(d["投资人库"])==1 and len(d["settings"]["fundraising"][0]["history"])==5
    with connect(folder) as con:
        for key in ("投资人名称","认缴金额（万元）","募资来源"):
            bad=deepcopy(d)
            bad["notes"]["f"]["认缴/实缴信息"][0][key]="篡改"
            denied(lambda:checked_save(con,owner,d,bad))
        bad=deepcopy(d)
        bad["settings"]["fundraising"].clear()
        denied(lambda:checked_save(con,dict(role="管理员"),d,bad))
        target=reporting.create(con,state(con),dict(fund="f",kind="LP 运营报告",quarter="2026Q3",subject=row["id"]),"经办甲")
        html=con.execute("select html from reports where id=?",(target,)).fetchone()[0]
        assert "示例创投" in html and "初步接洽" not in html
    approver=dict(name="复核乙",role="审批人")
    amend=dict(id=id,kind="追加认缴",amount="50.123456",contract="A-1",note="内部谈判纪要",signed="2026-02-01",effective="2026-04-01")
    denied(lambda:act("raiseAmend",**dict(amend,contract="Ａ")))
    denied(lambda:act("raiseAmend",**dict(amend,effective="2025-01-01")))
    d=act("raiseAmend",**amend)
    assert d["notes"]["f"]["认缴/实缴信息"][0]==row
    denied(lambda:act("raiseAmend",**amend))
    def review(who=approver,decision="通过"):
        return act("raiseReview",who,id=id,change=d["settings"]["fundraising"][0]["changes"][-1]["id"],decision=decision,comment="内部审核说明")
    denied(lambda:review(dict(name=owner["name"],role="管理员")))
    denied(lambda:review(owner))
    d=review()
    denied(lambda:review())
    def balance():
        entries=d["notes"]["f"]["认缴/实缴信息"]
        assert len(entries)==1 and entries[0]["id"]==row["id"]
        return entries[0]["认缴金额（万元）"]
    assert balance()==250.123456
    denied(lambda:act("raiseAmend",**amend))
    def report(q):
        with connect(folder) as con:
            reportid=reporting.create(con,state(con),dict(fund="f",kind="LP 运营报告",quarter=q,subject=row["id"]),"经办甲")
            return con.execute("select html from reports where id=?",(reportid,)).fetchone()[0]
    earlier=report("2026Q1")
    later=report("2026Q2")
    assert "季末认缴" in earlier and "追加认缴" not in earlier and "250.123" not in earlier
    assert "250.123456" in later and "追加认缴" in later and "内部谈判" not in later and "内部审核" not in later and "A-1" not in later
    assert "季末尚无生效协议" in report("2024Q4")
    revise=dict(amend,kind="协议修订",contract="A-2",amount="220",effective="2026-07-01")
    d=act("raiseAmend",**revise)
    d=review(decision="退回")
    assert balance()==250.123456
    d=act("raiseAmend",**revise)
    with connect(folder) as con:
        d["notes"]["f"]["现金流"]=[{"id":"cash","投资人编号":row["id"],"类型":"收款","业务类型":"缴款通知","发生金额（万元）":230}]
        commit(con,d,"test","cash","f")
    denied(lambda:review())
    d=review(decision="退回")
    denied(lambda:act("raiseAmend",**revise))
    d=act("raiseAmend",**dict(revise,amount="240"))
    d=review()
    assert balance()==240 and "协议修订" in report("2026Q3")
    assert "协议修订" not in report("2026Q2")
    with connect(folder) as con:
        assert con.execute("select html from reports where id=?",(target,)).fetchone()[0]==html
    d=act("raiseNew",**dict(base,fund="g"))
    id=next(x["id"] for x in d["settings"]["fundraising"] if x["fund"]=="g")
    advance();advance();advance(signed="2025-02-28",contract="A")
    d=act("raiseConvert",id=id)
    assert len(d["投资人库"])==1
    d=act("raiseNew",**dict(base,name="其他企业"))
    id=d["settings"]["fundraising"][-1]["id"]
    act("raiseStop",id=id,note="暂不投资")
    denied(lambda:advance())
    print("Fundraising: stages, duplicate guards, roles, frozen commitments, amendments, dual review, paid floor, same LP across funds and historical report isolation passed")

if __name__=="__main__":
    with TemporaryDirectory() as path:run(Path(path))
