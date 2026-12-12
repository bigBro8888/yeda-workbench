"""HTTP-level disclosure allowlist tests, temporary accounts and loopback only."""
import json,secrets,tempfile,threading
from pathlib import Path
from http.client import HTTPConnection
from server import Handler,ThreadingHTTPServer
from store import initialize,connect,state,commit,create_account

def run():
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)
        initialize(folder)
        secret=secrets.token_urlsafe(24)
        with connect(folder) as con:
            for name,role in (("管理员甲","管理员"),("审批乙","审批人"),("投资人甲","授权查阅"),("投资人乙","授权查阅")):
                create_account(con,name,secret,role)
            d=state(con)["data"]
            d["自管基金"]=[{"id":"f","基金名称":"测试基金","基金状态":"投资期","基金管理人":"internal-manager"}]
            d["直投项目管理"]=[{"id":"p","项目名称":"other-project"}]
            d["notes"]["f"]={"文档资料":[{"id":"file-00000001","文件名称":"说明"},{"id":"file-00000002","文件名称":"other-doc"}],
                "认缴/实缴信息":[{"id":"a","投资人名称":"甲","实缴金额（万元）":55},{"id":"b","投资人名称":"other-lp"}],
                "现金流":[{"投资人编号":"a","往来单位":"甲","发生金额（万元）":8,"业务类型":"基金分配","receiptId":"ok"},{"投资人编号":"b","往来单位":"other-lp","发生金额（万元）":986,"业务类型":"基金分配","receiptId":"other"}]}
            n=d["notes"]["f"]
            for row in n["现金流"]:row.update(发生时间="2026-09-12",类型="付款")
            n["现金流"].extend([dict(投资人编号="a",往来单位="甲",发生时间="2026-08-12",类型="付款",业务类型="基金分配",**{"发生金额（万元）":99991}),
                                 dict(投资人编号="b",往来单位="甲",发生时间="2026-08-12",类型="付款",业务类型="基金分配",receiptId="x",**{"发生金额（万元）":99992})])
            n["已投项目信息"]=[{"关联档案":"p","生效日期":"2025-01-01","权益比例（%）":20,"累计已投金额（万元）":50,"id":"investment"}]
            for key in ("file-00000001","file-00000002"):
                con.execute("insert into files values(?,?,?,?,?)",(key,"admin",key,"text/plain",key.encode()))
            commit(con,d,"admin","test","test")
            revision=state(con)["revision"]
        with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
            server.directory=folder
            server.origin="http://127.0.0.1:"+str(server.server_port)
            threading.Thread(target=server.serve_forever,daemon=True).start()
            def call(path,session="",data=None,status=200,token=""):
                c=HTTPConnection("127.0.0.1",server.server_port,timeout=5)
                c.request("GET" if data is None else "POST",path,None if data is None else json.dumps(data),{"Origin":server.origin,"X-Workspace":"1","Cookie":session,"X-Intake-Key":token})
                r=c.getresponse();body=r.read();c.close()
                assert r.status==status,(path,r.status,body[:120])
                if path=="/api/login":return r.getheader("Set-Cookie").split(";")[0]
                return body if not r.getheader("Content-Type").startswith("application/json") else json.loads(body)
            try:
                admin,a,b=[call("/api/login",data={"name":name,"password":secret}) for name in ("管理员甲","投资人甲","投资人乙")]
                assert not call("/api/portal",a)["items"]
                assert "授权查阅" in call("/",a).decode()
                grant=dict(user="投资人甲",action="grant",kind="自管基金",target="f",revision=revision,fields=["基金状态"],lp="a",files=["file-00000001"])
                call("/api/access",admin,{**grant,"files":["file-00000003"]},400)
                call("/api/access",admin,grant)
                view=call("/api/portal",a)
                assert len(view["items"])==1 and len(view["items"][0]["payments"])==1
                assert "other-" not in str(view) and "internal-manager" not in str(view) and "986" not in str(view["items"][0]["payments"])
                assert not call("/api/portal",b)["items"]
                assert call("/api/files/file-00000001",a)==b"file-00000001"
                for path in ("/api/state","/session.js","/api/accounts","/api/files/file-00000002","/api/history","/api/colleagues","/api/committee-members"):
                    call(path,a,status=403)
                for path in ("/api/state","/api/report","/api/model","/api/access","/api/intake","/api/accounts","/api/workflow"):
                    call(path,a,{},403)
                call("/api/files/file-00000001",b,status=403)
                key=call("/api/access",admin,dict(action="list",user="投资人甲"))["grants"][0]["key"]
                call("/api/access",admin,dict(action="revoke",user="投资人甲",key=key))
                call("/api/files/file-00000001",a,status=403)
                assert not call("/api/portal",a)["items"]
                reviewer=call("/api/login",data=dict(name="审批乙",password=secret))
                def create(kind,quarter="",subject="",status=200):
                    return call("/api/report",admin,dict(action="create",fund="f",revision=revision,kind=kind,subject=subject,quarter=quarter,html="forged-content"),status)
                def sign(item):
                    call("/api/report",admin,dict(action="submit",**item))
                    call("/api/report",reviewer,dict(action="approve",**item))
                for kind in ("基金投资报告","投后风险报告","领导汇报材料","母基金穿透报告","投资组合分析报告","年度投资白皮书","国资返投报告","投资决策报告","项目退出分析报告"):
                    item=create(kind,"2026" if kind in ("年度投资白皮书","国资返投报告") else "","p" if kind in ("投资决策报告","项目退出分析报告") else "")
                    html=call("/api/report",admin,dict(action="read",**item))["html"]
                    assert "<title>"+kind+"</title>" in html and "forged-content" not in html
                    sign(item)
                create("不存在的报告",status=400)
                create("LP 运营报告","2026Q3","unknown",400)
                create("投资决策报告","","missing",400)
                create("基金投资报告","虚构期间","",400)
                lp=call("/api/report",admin,dict(action="create",fund="f",revision=revision,kind="LP 运营报告",subject="a",quarter="2026Q3",
                    template=dict(order=[0,1],blocks=[dict(source="累计实缴与分配",style="折线图",slot=1,span=4)])))
                batch=dict(action="batchItem",fund="f",revision=revision,kind="LP 运营报告",quarter="2026Q3",batch="e"*32,template=dict(order=[0,1]))
                def batch_lp(recipient,expected=200,**kw):
                    return call("/api/report",admin,dict(batch,subject=recipient,**kw),expected)
                first=batch_lp("a")
                second=batch_lp("b")
                assert first["id"]!=second["id"] and batch_lp("a")==dict(id=first["id"],reused=True)
                batch_lp("wrong",400)
                batch_lp("a",409,fund="other")
                batch_lp("a",400,note="private note")
                batch_lp("a",409,quarter="2026Q2")
                first_html=call("/api/report",admin,dict(action="read",**first))["html"]
                second_html=call("/api/report",admin,dict(action="read",**second))["html"]
                assert "报告对象 · 甲" in first_html and "other-lp" not in first_html and ">986<" not in first_html
                assert "报告对象 · other-lp" in second_html and ">986<" in second_html and "报告对象 · 甲" not in second_html
                assert all("99992" not in html and "99991" not in html for html in [first_html,second_html])
                sign(second)
                call("/api/portal/report/"+second["id"],b,status=403)
                call("/api/access",admin,{**grant,"reports":[second["id"]]},403)
                call("/api/portal/report/"+second["id"],a,status=403)
                rendered=call("/api/report",admin,dict(action="read",**lp))["html"]
                assert "累计实缴与分配" in rendered and "2026Q3 8" in rendered and "other-lp" not in rendered and "99991" not in rendered and "99992" not in rendered
                single={**grant,"fields":[],"files":[],"ledger":False,"reports":[lp["id"]]}
                call("/api/access",admin,single,403)
                sign(lp)
                report_path="/api/portal/report/"+lp["id"]
                call(report_path,a,status=403)
                call("/api/access",admin,{**single,"reports":[item["id"]]},403)
                call("/api/access",admin,{**single,"lp":"b"},403)
                call("/api/access",admin,single)
                view=call("/api/portal",a)["items"][0]
                assert "investor" not in view and "payments" not in view and len(view["reports"])==1
                ack_path="/api/portal/ack/"+lp["id"]
                ack=dict(received=True,digest=view["reports"][0]["digest"])
                def track():
                    return [x for x in call("/api/report-delivery",admin,{})["items"] if x["id"]==lp["id"]]
                call("/api/report-delivery",reviewer,{},403)
                call("/api/report-delivery",a,{},403)
                assert track()[0]["status"]=="已授权待调阅"
                call(ack_path,a,ack,409)
                call(ack_path,b,ack,403)
                html=call(report_path,a)["html"]
                assert track()[0]["status"]=="已调阅待确认"
                call(ack_path,a,dict(ack,received=False),409)
                call(ack_path,a,dict(ack,digest="wrong"),409)
                confirmed=call(ack_path,a,ack)["confirmed"]
                assert confirmed and call(ack_path,a,ack)["confirmed"]==confirmed
                assert track()[0]["status"]=="已收悉" and track()[0]["confirmed"]==confirmed
                assert call("/api/portal",a)["items"][0]["reports"][0]["confirmed"]==confirmed
                with connect(folder) as c:
                    assert c.execute("select count(*) from audit where event='确认收悉投资人报告'").fetchone()[0]==1
                assert "报告对象 · 甲" in html and "2026-09-12" in html and "other-lp" not in html and "99991" not in html and "99992" not in html
                call(report_path,b,status=403)
                detail=call("/api/report",admin,dict(action="read",**lp))
                assert detail["access"][0]["account"]=="投资人甲" and detail["access"][0]["opens"]==1
                assert "access" not in call("/api/report",reviewer,dict(action="read",**lp))
                rejected=create("领导汇报材料")
                call("/api/report",admin,dict(action="submit",**rejected))
                call("/api/report",reviewer,dict(action="reject",**rejected),400)
                call("/api/report",reviewer,dict(action="reject",comment="请核对实缴依据",**rejected))
                assert call("/api/report",admin,dict(action="read",**rejected))["comment"]=="请核对实缴依据"
                call(report_path,status=401)
                newer=create("LP 运营报告","2026Q3","a")
                sign(newer)
                call("/api/portal/report/"+newer["id"],a,status=403)
                key=call("/api/access",admin,dict(action="list",user="投资人甲"))["grants"][0]["key"]
                call("/api/access",admin,dict(action="revoke",user="投资人甲",key=key))
                call(report_path,a,status=403)
                call(ack_path,a,ack,403)
                call("/api/portal/ack/"+newer["id"],a,ack,403)
                assert {x["status"] for x in track()}=={"未授权","授权已失效"}
                assert next(x for x in track() if x["account"]=="投资人甲")["confirmed"]==confirmed
                print("Portal receipt: prior open, account, version, digest, explicit confirmation, replay and revocation passed")
                print("Multi-report snapshots, server rendering, signed LP-only grants, no implicit future access and revocation passed")
                import base64
                def intake(action,**kw):
                    rev=call("/api/revision",admin)["revision"]
                    return call("/api/intake",admin,dict(action=action,revision=rev,**kw))
                task=intake("create",targets=["f"],period="2026Q3",due="2099-12-31")["data"]["settings"]["intake"][0]
                token=intake("issue",id=task["id"])["token"]
                original=b"%PDF-1.4"+b"x"*40000
                payload=dict(action="submit",token=token,values={"期末净资产（万元）":0},
                         upload=dict(name="一季.pdf",base64=base64.b64encode(original).decode()))
                call("/api/fill",data=payload,status=403)
                assert call("/api/fill",data=payload,token=token)=={"ok":True}
                call("/api/fill",data=payload,token=token,status=403)
                reviewed=intake("approve",id=task["id"])["data"]["notes"]["f"]
                file=reviewed["基金估值"][0]["files"][0]
                assert file==reviewed["定期报告"][0]["files"][0]
                path="/api/files/"+file["id"]
                assert call(path,admin)==original
                call(path,a,status=403)
                call(path,status=401)
                print("External upload, single use, fund archive and download permissions passed")
                with connect(folder) as con:
                    current=state(con)["data"]
                    current["notes"]["f"]["缴款通知"]=[{"id":"charge","状态":"审批通过","投资人编号":"a","投资人名称":"甲","本期应缴金额（万元）":"65.01"}]
                    commit(con,current,"test","seed","receipt")
                rev=call("/api/revision",admin)["revision"]
                receipt=dict(owner="f",entry="charge",section="缴款通知",reference="bank-0001",date="2026-10-10",revision=rev)
                call("/api/receipt",reviewer,receipt,403)
                call("/api/receipt",admin,{**receipt,"upload":dict(name="bad.pdf",base64="YWJj")},400)
                assert call("/api/revision",admin)["revision"]==rev
                proof=b"%PDF-1.4"+b"x"*120000
                saved=call("/api/receipt",admin,{**receipt,"upload":dict(name="回单.pdf",base64=base64.b64encode(proof).decode())})
                document=saved["data"]["settings"]["receipts"][-1]["files"][0]
                import hashlib
                assert document["sha256"]==hashlib.sha256(proof).hexdigest()
                assert call("/api/files/"+document["id"],admin)==proof
                call("/api/files/"+document["id"],a,status=403)
                call("/api/receipt",admin,{**receipt,"revision":saved["revision"]},409)
                print("Receipt upload, rollback, digest, download and external isolation passed")
                print("Portal HTTP isolation, field filtering, payments, attachments, write denial and immediate revocation passed")
            finally:server.shutdown()
if __name__=="__main__":run()
