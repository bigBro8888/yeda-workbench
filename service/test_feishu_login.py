"""Exercise Feishu login through real local HTTP; upstream calls use a stub."""
import base64,hashlib,json,os,secrets,tempfile,threading
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs,urlsplit
from server import Handler,ThreadingHTTPServer
from store import initialize,connect,create_account
import feishu_login as auth

def test(root):
    initialize(root)
    password=secrets.token_urlsafe(18)
    with connect(root) as con:
        for name,role in [("甲","管理员"),("乙","经办人"),("丙","范围只读")]:create_account(con,name,password,role)
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        server.directory=root
        server.origin="http://127.0.0.1:"+str(server.server_port)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        def call(path,cookie="",body=None,status=200):
            c=HTTPConnection("127.0.0.1",server.server_port,timeout=8)
            c.request("GET" if body is None else "POST",path,None if body is None else json.dumps(body),{"Origin":server.origin,"X-Workspace":"1","Cookie":cookie})
            r=c.getresponse();raw=r.read();c.close()
            assert r.status==status,(path,r.status,raw[:120])
            assert b"mock-secret" not in raw and b"mock-token" not in raw
            return (json.loads(raw) if path.startswith("/api/") else raw.decode()),r.getheader("Set-Cookie","").split(";")[0]
        prefix="/api/auth/feishu/"
        def login(name):return call("/api/login",body=dict(name=name,password=password))[1]
        def start(cookie="",name=""):
            result,nonce=call(prefix+("bind" if cookie else "login"),cookie,dict(account=name,password=password) if cookie else {})
            target=urlsplit(result["url"])
            args=parse_qs(target.query)
            assert target.hostname=="accounts.feishu.cn" and args["code_challenge_method"]==["S256"]
            assert args["redirect_uri"]==[server.origin+auth.CALLBACK] and "client_secret" not in args
            return dict(code="mock-code",state=args["state"][0]),nonce,args["code_challenge"][0]
        def finish(data,cookie="",status=200,tenant="tenant"):
            body,nonce,challenge=data
            def upstream(url,body=None,token=None):
                if url==auth.TOKEN:
                    assert body["client_secret"]=="mock-secret" and body["code"]=="mock-code"
                    assert base64.urlsafe_b64encode(hashlib.sha256(body["code_verifier"].encode()).digest()).decode().rstrip("=")==challenge
                    return {"access_token":"mock-token","code":0}
                assert url==auth.PROFILE and token=="mock-token"
                return {"code":0,"data":{"open_id":"ou_abcdef","tenant_key":tenant,"name":"乙"}}
            with patch.object(auth,"fetch",upstream):
                return call(prefix+"finish","; ".join(filter(None,[cookie,nonce])),body,status)
        try:
            with patch.dict(os.environ,{"YEDA_FEISHU_APP_SECRET":""}):
                assert 'id="sso"' not in call("/")[0]
                call(prefix+"login",body={},status=503)
            assert 'id="sso"' in call("/")[0]
            assert "history.replaceState" in call(auth.CALLBACK+"?code=demo")[0]
            alice,bob,scoped=login("甲"),login("乙"),login("丙")
            call(prefix+"bind",alice,dict(account="甲",password="wrong"),401)
            call(prefix+"bind",scoped,dict(account="丙",password=password),403)
            finish(start(),status=403)
            finish(start(alice,"甲"),alice,403,"other")
            finish(start(alice,"甲"),bob,403)
            attempt=start(alice,"甲")
            call(prefix+"finish",alice,attempt[0],403)
            assert finish(attempt,alice)[0]["bound"]
            finish(attempt,alice,403)
            finish(start(bob,"乙"),bob,409)
            denied=start()
            denied[0]["error"]="access_denied"
            finish(denied,status=403)
            expired=start()
            with connect(root) as con:con.execute("update feishu_pending set expires=0")
            finish(expired,status=403)
            identity=start()
            _,new=finish(identity)
            assert new.startswith("yeda_session=")
            info=json.loads(call("/session.js",new)[0].split("=",1)[1][:-1])
            assert info["user"]==dict(name="甲",role="管理员") and info["feishuLogin"]["active"]
            finish(identity,status=403)
            call(prefix+"unlink",alice,dict(account="甲",password=password))
            call("/api/state",new,status=401)
            call("/api/state",alice)
            finish(start(),status=403)
            with connect(root) as con:
                assert con.execute("select count(*) from feishu_accounts").fetchone()[0]==0
                assert con.execute("select count(*) from audit where subject='飞书账号'").fetchone()[0]==3
            print("Feishu login: disabled mode, PKCE, tenant, browser/session binding, replay, expiration, role, duplicate, unlink and session invalidation passed (mock provider)")
        finally:server.shutdown()

with tempfile.TemporaryDirectory() as tmp,patch.dict(os.environ,{"YEDA_FEISHU_APP_ID":"cli_test","YEDA_FEISHU_APP_SECRET":"mock-secret","YEDA_FEISHU_TENANT_KEY":"tenant"}):
    test(Path(tmp))
