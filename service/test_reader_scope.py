"""HTTP-level least-privilege tests against an isolated workspace."""
import hashlib,json,secrets,tempfile,threading
from pathlib import Path
from http.client import HTTPConnection
from server import Handler,ThreadingHTTPServer
from store import initialize,connect,state,commit,create_account

def seed(folder):
    initialize(folder)
    password=secrets.token_urlsafe(24)
    with connect(folder) as con:
        for name,role in [("测试管理员","管理员"),("投后同事","范围只读"),("存量账号","只读")]:
            create_account(con,name,password,role)
        data=state(con)["data"]
        data["自管基金"]=[dict(id="f",基金名称="制造母基金",基金状态="投资期",基金经理="hidden-manager",基金认缴规模=12345)]
        data["参股基金"]=[dict(id="c",基金名称="hidden-child")]
        data["直投项目管理"]=[dict(id="p",项目名称="新能源项目",项目状态="项目出资",项目经理="hidden-project-manager")]
        data["notes"]["f"]={"已投子基金信息":[dict(id="child",关联档案="c",基金名称="hidden-child")],
            "已投项目信息":[dict(id="link",关联档案="p",项目名称="hidden-old-name",权益变更=[dict(date="2025-12-17",before=10,after=7,basis="hidden-agreement")],**{"累计已投金额（万元）":320,"权益比例（%）":7})],
            "文档资料":[dict(id="doc-0000000001",文件名称="授权文件.pdf"),dict(id="doc-0000000002",文件名称="hidden-doc.pdf")],
            "现金流":[dict(id="secret",备注="hidden-bank")]}
        data["notes"]["p"]={"财务情况":[dict(id="a",年度="2026",本年累计营业收入=310,本年累计净利润="hidden-profit",files=[dict(id="hidden-doc")])]}
        data["settings"]["collaboration"]=[dict(text="hidden-comments")]
        for doc in data["notes"]["f"]["文档资料"]:
            con.execute("insert into files values(?,?,?,?,?)",(doc["id"],"测试管理员",doc["文件名称"],"application/pdf",doc["id"].encode()))
        for rid,kind,status in [("ok","母基金穿透报告","已签发"),("lp","LP 运营报告","已签发"),("draft","基金投资报告","草稿"),("other","投后风险报告","已签发")]:
            html="<p>"+rid+"</p>"
            con.execute("insert into reports(id,fund,title,html,digest,status) values(?,?,?,?,?,?)",(rid,"f",kind,html,hashlib.sha256(html.encode()).hexdigest(),status))
            con.execute("insert into report_subjects values(?,?,?,?,?)",(rid,kind,"","","制造母基金"))
        commit(con,data,"test","init","test")
    return password

def run(folder):
    password=seed(folder)
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        server.directory=folder
        server.origin="http://127.0.0.1:"+str(server.server_port)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        def call(path,session="",body=None,status=200):
            c=HTTPConnection("127.0.0.1",server.server_port,timeout=5)
            c.request("GET" if body is None else "POST",path,None if body is None else json.dumps(body),{"Origin":server.origin,"X-Workspace":"1","Cookie":session})
            r=c.getresponse();raw=r.read();c.close()
            assert r.status==status,(path,r.status,raw[:120])
            if path=="/api/login":return r.getheader("Set-Cookie").split(";")[0]
            return raw if not r.getheader("Content-Type").startswith("application/json") else json.loads(raw)
        def login(name):return call("/api/login",body=dict(name=name,password=password))
        try:
            admin,reader,old=map(login,["测试管理员","投后同事","存量账号"])
            def scope(action,status=200,**kw):
                return call("/api/reader-scope",admin,dict(action=action,user="投后同事",**kw),status)
            assert call("/api/state",old)["data"]["自管基金"]
            call("/api/reader-scope",admin,dict(action="restrict",user="存量账号"))
            call("/api/state",old,status=401)
            assert not call("/api/state",login("存量账号"))["data"]["自管基金"]
            cfg=scope("list")
            assert not call("/api/state",reader)["data"]["自管基金"]
            auth=dict(target="f",kind="自管基金",fields={"基本信息":["基金状态"],"已投项目信息":["权益比例（%）"],"已投子基金信息":["权益比例（%）"]},files=["doc-0000000001"],reports=["ok"],version=0,revision=cfg["revision"])
            for bad in [dict(reports=["lp"]),dict(reports=["draft"]),dict(fields={"现金流":["备注"]}),dict(files=["bad"]),dict(fields={"基本信息":["id"]})]:
                scope("save",400,**{**auth,**bad})
            scope("save",**auth)
            scope("save",409,**auth)
            state1=call("/api/state",reader)
            assert not state1["data"]["notes"]["f"]["已投项目信息"]
            assert "新能源项目" not in str(state1)
            scope("save",target="p",kind="直投项目管理",fields={"财务情况":["年度","本年累计营业收入"]},files=[],reports=[],version=1,revision=cfg["revision"])
            view=call("/api/state",reader)
            session=call("/session.js",reader).decode()
            assert "hidden-" not in str(view)+session and "12345" not in session
            assert view["data"]["notes"]["p"]["财务情况"]==[dict(id="a",年度="2026",本年累计营业收入=310)]
            assert view["data"]["notes"]["f"]["已投项目信息"]==[dict(id="link",关联档案="p",项目名称="新能源项目",历史权益受限=True,**{"权益比例（%）":7})]
            assert call("/api/files/doc-0000000001",reader)==b"doc-0000000001"
            for path in ("history","accounts","audit","colleagues","files/doc-0000000002","portal","committee-members"):
                call("/api/"+path,reader,status=403)
            for path in ("state","reader-scope","approval-route","intake","workflow","model","access","receipt","report","accounts","files/doc-0000000001"):
                call("/api/"+path,reader,dict(action="create"),403)
            reports=call("/api/report",reader,dict(action="list"))["items"]
            assert [x["id"] for x in reports]==["ok"]
            assert call("/api/report",reader,dict(action="read",id="ok"))["html"]=="<p>ok</p>"
            call("/api/report",reader,dict(action="read",id="other"),403)
            scope("revoke",key=next(x["key"] for x in scope("list")["items"] if x["target"]=="p"),version=2)
            assert not call("/api/state",reader)["data"]["notes"]["f"]["已投项目信息"]
            with connect(folder) as con:
                data=state(con)["data"]
                data["自管基金"][0]["基金名称"]="更名基金"
                commit(con,data,"test","rename","test")
            assert not call("/api/state",reader)["data"]["自管基金"]
            call("/api/files/doc-0000000001",reader,status=403)
            call("/api/report",reader,dict(action="read",id="ok"),403)
            scope("clear",version=3)
            assert call("/api/revision",reader)["scopeVersion"]==4 and not scope("list")["items"]
            call("/api/logout",reader,{})
            call("/api/state",reader,status=401)
            print("Scoped reader: role conversion, field projection, relationship endpoints, files, signed snapshots, revocation and HTTP denial passed")
        finally:server.shutdown()

if __name__=="__main__":
    with tempfile.TemporaryDirectory() as folder:run(Path(folder))
