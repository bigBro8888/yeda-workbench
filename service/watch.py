"""Fetch a preconfigured operator-owned risk feed, never upload portfolio information."""
import os,re,hashlib
from datetime import date
from urllib.parse import urlsplit
from store import require,connect,state,commit

def configured():
    return bool(os.getenv("YEDA_WATCH_URL","").startswith("https://") and os.getenv("YEDA_WATCH_TOKEN"))

def sync(directory,actor,fetch):
    require(configured(),"未配置授权风险源",503)
    payload=fetch(os.environ["YEDA_WATCH_URL"],bearer=os.environ["YEDA_WATCH_TOKEN"])
    require(isinstance(payload,dict) and isinstance(payload.get("items"),list) and len(payload["items"])<=5000,"风险源应返回完整 items 列表，最多五千条")
    with connect(directory) as con:
        con.execute("begin immediate")
        data=state(con)["data"]
        mapping={}
        for p in data["直投项目管理"]:
            code=str(p.get("统一社会信用代码","")).strip().upper()
            if re.fullmatch("[0-9A-Z]{18}",code):mapping.setdefault(code,[]).append(p["id"])
        found={}
        for x in payload["items"]:
            require(isinstance(x,dict) and all(isinstance(x.get(k),str) and 0<len(x[k].strip())<=500 for k in ("id","code","date","type","title","source","url")),"风险数据缺少必要字段")
            require(x["type"] in ("工商变更","司法风险","舆情","监管公告") and date.fromisoformat(x["date"])<=date.today(),"风险类型或时间不正确")
            url=urlsplit(x["url"])
            require(url.scheme=="https" and url.hostname and not url.username and not url.password,"风险来源地址无效")
            for key in mapping.get(x["code"].strip().upper(),[]):
                uid=hashlib.sha256((key+"\n"+x["source"]+"\n"+x["id"]).encode()).hexdigest()
                found[uid]=dict(id=uid,project=key,**{k:x[k] for k in ("date","type","title","source","url")})
        rows=sorted(found.values(),key=lambda x:(x["date"],x["id"]),reverse=True)
        if data["settings"].get("watchFeed")!=rows:
            data["settings"]["watchFeed"]=rows
            commit(con,data,actor,"风险源全量同步",str(len(rows)))
            con.commit()
        return {"count":len(rows)}
