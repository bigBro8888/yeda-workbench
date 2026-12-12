import os,tempfile
from unittest.mock import patch
from pathlib import Path
from store import initialize,connect,state,commit,Problem
import watch

def run():
    with tempfile.TemporaryDirectory() as tmp,patch.dict(os.environ,dict(YEDA_WATCH_URL="https://example.invalid/feed",YEDA_WATCH_TOKEN="test-only")):
        folder=Path(tmp)
        initialize(folder)
        code="123456789012345678"
        with connect(folder) as con:
            data=state(con)["data"]
            data["直投项目管理"]=[{"id":"test","统一社会信用代码":code,"项目名称":"内部项目"}]
            commit(con,data,"test","test","test")
        x=dict(code=code,id="item1",date="2025-01-01",type="监管公告",title="测试公告",source="测试来源",url="https://example.invalid/event")
        def feed(url,bearer):
            assert url=="https://example.invalid/feed" and bearer=="test-only"
            return {"items":[x,x,{**x,"code":"987654321098765432"}]}
        assert watch.sync(folder,"test",feed)["count"]==1
        with connect(folder) as con:before=state(con)
        assert before["data"]["settings"]["watchFeed"][0]["project"]=="test"
        watch.sync(folder,"test",feed)
        x["url"]="javascript:bad()"
        try:watch.sync(folder,"test",feed)
        except Problem:pass
        else:raise AssertionError("unsafe link accepted")
        with connect(folder) as con:assert state(con)==before
        print("Watch feed scoped matching, deduplication, safe URLs and rollback passed (mock only)")
if __name__=="__main__":run()
