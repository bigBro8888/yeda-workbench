"""Two independent sessions, private layouts and stale concurrent changes."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
import json,secrets,threading
from server import Handler,ThreadingHTTPServer
from store import initialize,connect,create_account

def run(folder):
    initialize(folder)
    password=secrets.token_urlsafe(20)
    with connect(folder) as con:
        for name,role in [("甲","经办人"),("乙","管理员"),("丙","范围只读"),("丁","授权查阅")]:
            create_account(con,name,password,role)
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        server.directory=folder
        server.origin="http://127.0.0.1:"+str(server.server_port)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        def call(cookie="",body=None,path="/api/my-boards",status=200):
            c=HTTPConnection("127.0.0.1",server.server_port,timeout=8)
            c.request("GET" if body is None else "POST",path,None if body is None else json.dumps(body,ensure_ascii=False).encode(),{"Origin":server.origin,"X-Workspace":"1","Cookie":cookie})
            r=c.getresponse();raw=r.read();c.close()
            if status is None:return r.status
            assert r.status==status,(path,r.status,raw[:200])
            if path=="/api/login":return r.getheader("Set-Cookie").split(";")[0]
            if path=="/session.js":return json.loads(raw.decode().split("=",1)[1][:-1])
            return json.loads(raw)
        try:
            alice,other,bob,scoped,external=[call(body=dict(name=n,password=password),path="/api/login") for n in "甲甲乙丙丁"]
            call(status=401)
            for cookie in [scoped,external]:
                call(cookie,status=403)
            revision=call(alice,path="/api/revision")
            for cookie in (scoped,external):
                call(cookie,dict(action="read"),path="/api/report-draft",status=403)
            assert call(alice)==dict(version=0,account="甲",boards=None)
            card=dict(source="自管基金",metric="实缴率",dim="基金经理",type="条形图",wide=True,title="个人经营指标")
            entry=dict(name="投后经营",cards=[card])
            save=dict(version=0,account="甲",boards=[entry,dict(name="项目",cards=[])])
            call(bob,save,status=403)
            call(scoped,dict(save,account="丙"),status=403)
            call(external,dict(save,account="丁"),status=403)
            for invalid in [[],[entry,entry],[dict(entry,cards=[dict(card,rows=["private"])])],[dict(entry,cards=[dict(card,dim="非法字段")])],[dict(entry,cards=[card]*33)]]:
                call(alice,dict(save,boards=invalid),status=400)
            saved=call(alice,save)
            assert saved["version"]==1 and saved==call(other)==call(other,path="/session.js")["personalBoards"]
            assert call(bob)["boards"] is None and "个人经营指标" not in str(call(bob,path="/session.js"))
            call(other,save,status=409)
            def update(pair):
                cookie,name=pair
                return call(cookie,dict(save,version=1,boards=[dict(entry,name=name)]),status=None)
            with ThreadPoolExecutor(2) as pool:
                assert sorted(pool.map(update,[(alice,"设备一"),(other,"设备二")]))==[200,409]
            assert call(other)["version"]==2 and call(other)==call(alice)
            assert call(alice,path="/api/revision")==revision
            assert "个人经营指标" not in str(call(alice,path="/api/state"))
            initialize(folder)
            assert call(other)["version"]==2
            print("Boards: account isolation, two sessions, restart, simultaneous writes, shape and independent versions passed")
        finally:server.shutdown()

with TemporaryDirectory() as folder:run(Path(folder))
