"""Offline isolation tests. No outbound delivery."""
import tempfile,os
from pathlib import Path
from unittest.mock import patch
from datetime import datetime
from store import connect,initialize,state,commit,Problem
import reporting

def run():
    with tempfile.TemporaryDirectory() as tmp,patch.dict(os.environ,{"YEDA_REPORT_TO":"qa@example.invalid","YEDA_MAIL_FROM":"qa@example.invalid","YEDA_SMTP_HOST":"example.invalid"}):
        folder=Path(tmp)
        initialize(folder)
        writer={"role":"管理员","name":"甲"}
        reviewer={"role":"审批人","name":"乙"}
        template={"title":"经营分析","brand":"演示投资机构","theme":"teal","sections":["经营摘要","现金流复算与损益归因","复核清单"]}
        template.update(metrics=["DPI"],charts=[],span=8,compare="year")
        block=dict(title="自选分析",source="基金业绩",style="折线图",metrics=["DPI","TVPI"],slot=1,note="{基金} · {季度} · {DPI} <script>示例</script>")
        template.update(blocks=[block])
        for change in [dict(metrics=["DPI","MOIC"]),dict(slot=-1),dict(slot=5),dict(source="任意字段"),dict(style="条形图"),dict(note="a"*801)]:
            try:reporting.template(dict(template={**template,"blocks":[{**block,**change}]}))
            except Problem:pass
            else:raise AssertionError("invalid custom chapter")
        for bad in [dict(metrics=[]),dict(charts=["unknown"]),dict(span=3),dict(compare="bad"),dict(metrics=["DPI","DPI"])]:
            try:reporting.template(dict(template={**template,**bad}))
            except Problem:pass
            else:raise AssertionError("invalid design")
        calls=[]
        def request(user,action,**kw):
            with connect(folder) as con:
                return reporting.request(con,user,dict(action=action,**kw))
        with connect(folder) as con:
            db=state(con)["data"]
            db["自管基金"].append({"id":"F1","基金名称":"测试一号"})
            commit(con,db,"test","test","F1")
            cur=state(con)
        args=dict(fund="F1",quarter="2026 年 Q3",template=template,note="<script>bad</script>",revision=cur["revision"])
        item=request(writer,"create",**args)
        report=request(writer,"read",**item)
        assert "现金流复算与损益归因" in report["html"] and "<script>" not in report["html"]
        assert "演示投资机构" in report["html"] and "#075e5b" in report["html"] and "经营分析" in report["html"]
        def verify_design(html):
            assert "测试一号 · 2026 年 Q3 · 暂无数据" in html and "<script>" not in html
            assert html.index("01　经营摘要")<html.index("02　自选分析")<html.index("03　现金流复算")
            assert html.count('class="qr-kpi"')==1 and "较上年同期" in html and "本季损益构成" not in html
        verify_design(report["html"])
        request(writer,"submit",**item)
        try:request(writer,"approve",**item)
        except Problem as e:assert e.status==403
        else:raise AssertionError("Self approval")
        def refused(user,action,status,**kw):
            try:request(user,action,**kw)
            except Problem as e:assert e.status==status,(e.status,str(e))
            else:raise AssertionError(action)
        chapter=next(i for i,h in enumerate(report["chapters"]) if "自选分析" in h)
        refused(reviewer,"annotate",400,**item,chapter=999,text="错误章节")
        refused(dict(name="只读",role="只读"),"annotate",403,**item,chapter=chapter,text="违规")
        request(reviewer,"annotate",**item,chapter=chapter,text="核对成本 <img>")
        read=lambda:request(writer,"read",**item)
        topic=read()["threads"][0]
        assert topic["chapter"]==chapter and request(writer,"list")["items"][0]["pending"]==1
        assert "threads" not in request(dict(name="丙",role="经办人"),"read",**item)
        msg=dict(thread=topic["id"],text="已核对成本底稿")
        refused(reviewer,"approve",409,**item)
        refused(writer,"resolve",403,**item,**msg,version=1)
        request(writer,"reply",**item,**msg,version=1)
        refused(reviewer,"resolve",409,**item,**msg,version=1)
        request(reviewer,"resolve",**item,**msg,version=2)
        request(reviewer,"reopen",**item,**msg,version=3)
        refused(reviewer,"approve",409,**item)
        request(dict(role="审批人",name="丁"),"resolve",**item,**msg,version=4)
        assert len(read()["threads"][0]["history"])==5
        request(reviewer,"approve",**item)
        refused(reviewer,"reopen",409,**item,**msg,version=5)
        assert request(writer,"read",**item)["html"]==report["html"]
        request(writer,"configure",fund="F1",template=template,day=2,enabled=True,mail=True)
        def tick(now=datetime(2026,10,2,10)):
            reporting.tick(folder,lambda *args:calls.append(args),now)
        tick(datetime(2026,10,2,8))
        assert len(request(writer,"list")["items"])==1
        tick();tick()
        items=request(writer,"list")["items"]
        assert not request(writer,"read",id=items[0]["id"])["threads"]
        refused(reviewer,"reply",404,id=items[0]["id"],**msg,version=5)
        assert len(items)==2 and not calls
        verify_design(request(writer,"read",id=items[0]["id"])["html"])
        request(reviewer,"approve",id=items[0]["id"])
        tick();tick()
        assert len(calls)==1 and calls[0][2]=="qa@example.invalid"
        other=request(writer,"create",**dict(args,quarter="2026 年 Q2"))
        again=request(writer,"create",**dict(args,note="修订说明"))
        with connect(folder) as con:
            data=state(con)["data"]
            data["自管基金"].append({"id":"F2","基金名称":"测试一号"})
            commit(con,data,"test","test","F2")
            rev=state(con)["revision"]
        duplicate=request(writer,"create",**dict(args,fund="F2",revision=rev))
        listed={r["id"]:r for r in request(writer,"list")["items"]}
        first=listed[item["id"]]
        assert first["series"]==listed[again["id"]]["series"]
        assert first["series"]!=listed[other["id"]]["series"]
        assert first["title"]==listed[duplicate["id"]]["title"] and first["series"]!=listed[duplicate["id"]]["series"]
        print("Snapshots, separation of duties, scheduled drafts and mock delivery OK")
if __name__=="__main__":run()
