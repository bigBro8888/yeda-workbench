from unittest.mock import patch
from tempfile import TemporaryDirectory
from datetime import datetime
from pathlib import Path
import os,base64,hmac,hashlib
from store import initialize,connect,state,commit,Problem
from feishu import settings,tick

def run():
    with TemporaryDirectory() as tmp,patch.dict(os.environ,dict(YEDA_FEISHU_GROUP="测试群",YEDA_FEISHU_WEBHOOK="https://open.feishu.cn/open-apis/bot/v2/hook/TEST-ONLY-0001",YEDA_FEISHU_SECRET="fake-key")):
        directory=Path(tmp)
        initialize(directory)
        admin={"name":"测试","role":"管理员"}
        with connect(directory) as con:
            data=state(con)["data"]
            data["settings"]["collaboration"]=[dict(text="private",due="2026-01-02",assignee="secret-person")]
            data["settings"]["intake"]=[dict(status="整改中",remedy=dict(status="待复核",due="2026-01-01",owner="secret-person"))]
            commit(con,data,"test","test","test")
        calls=[]
        def run_tick(hour):
            tick(directory,lambda url,payload:calls.append(payload) or {"code":0},datetime(2026,10,9,hour))
        run_tick(12)
        assert not calls
        with connect(directory) as con:cfg=settings(con,admin,dict(action="preview"))
        assert "fake-key" not in str(cfg) and "TEST-ONLY" not in str(cfg)
        args=dict(action="save",enabled=True,key=cfg["key"],hour=9)
        with connect(directory) as con:
            try:settings(con,dict(role="只读"),args)
            except Problem:pass
            else:raise AssertionError("read-only user configured bot")
            settings(con,admin,args)
        run_tick(8)
        assert not calls
        run_tick(9);run_tick(12)
        assert len(calls)==1 and "private" not in str(calls) and "secret-person" not in str(calls)
        assert "整改待复核 1 项" in str(calls) and "整改逾期 1 项" in str(calls)
        stamp=calls[0]["timestamp"]
        assert calls[0]["sign"]==base64.b64encode(hmac.digest((stamp+"\nfake-key").encode(),b"","sha256")).decode()
        os.environ["YEDA_FEISHU_GROUP"]="另一群"
        run_tick(15)
        assert len(calls)==1
        print("Feishu opt-in, signed aggregate only, no repeat, destination change disabled (mock only)")
if __name__=="__main__":run()
