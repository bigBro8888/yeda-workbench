"""Two isolated workspaces and a temporary loopback TLS server."""
import os,json,tempfile,threading,ssl,secrets,ipaddress
from datetime import datetime,timedelta,timezone
from pathlib import Path
from unittest.mock import patch
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from server import Handler,ThreadingHTTPServer
from store import initialize,connect,state,commit,Problem
import fund_exchange as ex,intake

admin=dict(name="甲管理员",role="管理员")
def tls(root):
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
    name=x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME,"localhost")])
    now=datetime.now(timezone.utc)
    cert=(x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
          .serial_number(x509.random_serial_number()).not_valid_before(now-timedelta(minutes=1))
          .not_valid_after(now+timedelta(hours=1)).add_extension(x509.SubjectAlternativeName(
              [x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]),False).sign(key,hashes.SHA256()))
    path=root/"test.pem"
    path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    private=root/"test.key"
    private.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(path,private)
    return ctx,ssl.create_default_context(cafile=str(path))

def denied(fn):
    try:fn()
    except Problem:return
    raise AssertionError("expected denial")

def run(root):
    source=root/"source"
    dest=root/"dest"
    for folder in (source,dest):
        initialize(folder)
        with connect(folder) as c:
            d=state(c)["data"]
            d["自管基金"]=[dict(id="s",基金名称="源基金"),dict(id="f",基金名称="母基金")]
            d["参股基金"]=[dict(id="local",基金名称="本地下级基金")]
            d["notes"]["f"]={"已投子基金信息":[{"关联档案":"local"}]}
            if folder==source:
                d["直投项目管理"]=[dict(id="p",企业全称="甲科技",统一社会信用代码="913701001234567890",联系人="私密人员")]
                d["notes"]["s"]={"已投项目信息":[{"关联档案":"p","生效日期":"2025-01-01","累计已投金额（万元）":"355","权益比例（%）":"8.5","备注":"私密条款"}]}
            commit(c,d,"test","init","")
    def act(folder,action,**kw):
        with connect(folder) as c:
            return ex.request(c,admin,dict(action=action,revision=state(c)["revision"],**kw))
    def send(folder,action,**kw):
        with connect(folder) as c:
            user=dict(name="复核人员",role="审批人") if action=="approve" else admin
            return intake.request(c,user,dict(action=action,revision=state(c)["revision"],**kw))["data"]["settings"]["intake"][0]
    for period in ["2024Q4","2025Q1","2025Q2","2025Q3"]:
        t=send(source,"create",targets=["s"],period=period,due="2099-01-01")
        extra=dict(flows=[dict(project="p",date="2025-02-10",type="退出回款",amount="31.000001",ref="SECRET-BANK-123")]) if period=="2025Q1" else {}
        send(source,"submit",id=t["id"],attachPositions=period=="2025Q1",**extra,values={ex.FIELDS[0]:"20.5",ex.FIELDS[1]:"-10"})
        if period!="2025Q3":send(source,"approve",id=t["id"])
    t=send(dest,"create",targets=["local"],period="2025Q2",due="2099-01-01")
    send(dest,"submit",id=t["id"],values={ex.FIELDS[0]:"77"})
    ctx,trust=tls(root)
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        server.directory=source
        server.origin="https://127.0.0.1:"+str(server.server_port)
        server.socket=ctx.wrap_socket(server.socket,server_side=True)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        secret=secrets.token_urlsafe(32)
        peer="合作方"
        config={peer:dict(origin=server.origin,key=secret)}
        with patch.dict(os.environ,YEDA_FUND_PEERS=json.dumps(config)),patch.object(ssl,"_create_default_https_context",return_value=trust):
            with connect(source) as c:
                denied(lambda:ex.request(c,dict(name="乙",role="经办人"),dict(action="list")))
            grant=act(source,"grant",peer=peer,fund="s",first="2025Q1",last="2025Q3")["id"]
            denied(lambda:ex.fetch(dict(origin=server.origin,key="x"*43),grant))
            packet=ex.fetch(config[peer],grant)
            assert [x["period"] for x in packet["rows"]]==["2025Q2","2025Q1"]
            assert all(set(x)=={"period","values","approved"} for x in packet["rows"])
            with connect(source) as c:
                data=state(c)["data"]
                data["notes"]["s"]["已投项目信息"][0]["累计已投金额（万元）"]="888"
                commit(c,data,"test","later change","")
            grant=act(source,"grant",peer=peer,fund="s",first="2025Q1",last="2025Q3",positions=True)["id"]
            assert "flows" not in ex.fetch(config[peer],grant)["rows"][1]
            grant=act(source,"grant",peer=peer,fund="s",first="2025Q1",last="2025Q3",positions=True,flows=True)["id"]
            shared=ex.fetch(config[peer],grant)
            line=shared["rows"][1]["flows"][0]
            assert line["amount"]=="31.000001" and set(line)=={"name","code","type","date","amount"} and "SECRET-BANK" not in str(shared)
            denied(lambda:ex.validate_flows([dict(line,date="2025-04-01")],"2025Q1"))
            denied(lambda:ex.validate_flows([dict(line,ref="private")],"2025Q1"))
            denied(lambda:ex.validate_flows([dict(line,amount="-5")],"2025Q1"))
            assert shared["positions"] and "positions" not in shared["rows"][0]
            assert shared["rows"][1]["positions"]==[dict(name="甲科技",code="913701001234567890",cost="355",share="8.5")]
            assert "私密" not in str(shared)
            denied(lambda:ex.validate_positions([dict(name="x",code="",cost="12",share="101")]))
            denied(lambda:ex.validate_positions([dict(name="x",code="",cost="12",share="1",notes="private")]))
            info=act(dest,"inspect",remote=grant,peer=peer)
            assert info["positions"] and info["flows"]
            denied(lambda:act(dest,"subscribe",remote=grant,peer=peer,fund="local",**dict(info,flows=False)))
            denied(lambda:act(dest,"subscribe",remote=grant,peer=peer,fund="local",**dict(info,positions=False)))
            link=act(dest,"subscribe",remote=grant,peer=peer,fund="local",**info)["id"]
            denied(lambda:act(dest,"subscribe",remote=grant,peer=peer,fund="local",**info))
            with connect(dest) as c:
                current=state(c)["data"]
                current["notes"]["local"]={"基金估值":[{"定期估值季度":"2025年 第一季度"}]}
                commit(c,current,"test","existing valuation","")
            assert "待核对 2 期" in act(dest,"sync",id=link)["result"]
            with connect(dest) as c:
                current=state(c)["data"]
                assert len(current["settings"]["intake"])==1
                current["notes"]["local"]={}
                commit(c,current,"test","clear fixture","")
            ex.tick(dest)
            with connect(dest) as c:
                snap=state(c)
                tasks=snap["data"]["settings"]["intake"]
                assert len(tasks)==2 and tasks[0]["status"]=="待审核" and tasks[0]["exchange"]["peer"]==peer
                assert tasks[0]["submissions"][-1]["positions"]==shared["rows"][1]["positions"]
                assert tasks[1]["values"][ex.FIELDS[0]]=="77"
                assert secret not in json.dumps(snap)
            act(dest,"sync",id=link)
            with connect(dest) as c:assert state(c)==snap
            send(dest,"approve",id=tasks[0]["id"])
            with connect(dest) as c:
                filing=state(c)["data"]["settings"]["intake"][0]["submissions"][-1]
                assert filing["flows"]==[line]
                assert filing["approved"] and filing["positions"][0]["cost"]=="355"
                assert state(c)["data"]["notes"]["local"]["基金估值"][0][ex.FIELDS[0]]=="20.5"
            act(source,"stop",id=grant)
            denied(lambda:act(dest,"sync",id=link))
            act(dest,"stop",id=link)
            denied(lambda:act(dest,"sync",id=link))
        server.shutdown()
    print("TLS, two stores, peer pin, scope, approval, conflict, replay, revocation passed")
if __name__=="__main__":
    with tempfile.TemporaryDirectory() as tmp:run(Path(tmp))
