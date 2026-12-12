"""Opt-in aggregate group reminders. No business names, notes, links or payment values."""
import base64,hashlib,hmac,json,os,re,time
from datetime import datetime
from store import connect,require,state,encoded,timestamp

def config():
    url=os.getenv("YEDA_FEISHU_WEBHOOK","")
    secret=os.getenv("YEDA_FEISHU_SECRET","")
    label=os.getenv("YEDA_FEISHU_GROUP","").strip()
    if not (re.fullmatch(r"https://open\.feishu\.cn/open-apis/bot/v2/hook/[A-Za-z0-9_-]{12,128}",url) and secret and label):
        return None
    return dict(url=url,secret=secret,label=label,key=hashlib.sha256((url+"\n"+label).encode()).hexdigest())

def digest(data,day):
    s=data["settings"]
    risks=[t.get("remedy",{}) for t in s.get("intake",[]) if t.get("status")=="整改中"]
    risks.extend(t.get("remedy",t) for t in s.get("collaboration",[]) if t.get("signal") and not t.get("closed"))
    risks.extend(r.get("remedy",{}) for p in data["直投项目管理"]
                 for r in data["notes"].get(p["id"],{}).get("重大风险事项",[])
                 if r.get("状态")=="审批通过" and not r.get("任务编号") and r.get("remedy",{}).get("status")!="已销号")
    counts=[("到期未报",sum(t["status"] in ("待填报","已退回") and t["due"]<=day for t in s.get("intake",[]))),
            ("即将截止",sum(1 for t in s.get("intake",[]) if t.get("schedule") and t.get("alertDate") and t["status"] in ("待填报","已退回") and day<t["due"])),
            ("待审核",sum(t["status"]=="待审核" for t in s.get("intake",[]))),
            ("风险整改",len(risks)),
            ("整改待复核",sum(t.get("status")=="待复核" for t in risks)),
            ("整改逾期",sum(t.get("due","9999")<day for t in risks)),
            ("到期跟进",sum(not t.get("signal") and bool(t.get("assignee")) and not t.get("closed") and t["due"]<=day for t in s.get("collaboration",[]))),
            ("到期投委会",sum(m["status"]=="表决中" and m["date"]<=day for m in s.get("committees",[])))]
    lines=[k+" "+str(n)+" 项" for k,n in counts if n]
    return ("投资管理系统 · "+day+"\n"+"\n".join(lines)+"\n请登录工作台核对。") if lines else ""

def payload(text,secret,stamp):
    sign=hmac.new((str(stamp)+"\n"+secret).encode(),b"",hashlib.sha256).digest()
    return {"timestamp":str(stamp),"sign":base64.b64encode(sign).decode(),"msg_type":"text","content":{"text":text}}

def settings(con,user,b):
    require(user["role"]=="管理员","仅管理员可设置提醒",403)
    conf=config()
    con.execute("begin immediate")
    row=con.execute("select * from bot_settings where id=1").fetchone()
    if b["action"]=="save":
        require(isinstance(b["enabled"],bool) and type(b["hour"]) is int and 0<=b["hour"]<=23,"提醒设置无效")
        require(not b["enabled"] or (conf and b.get("key")==conf["key"]),"请核对服务端群组配置")
        con.execute("insert or replace into bot_settings values(1,?,?,?)",(conf["key"] if conf else "",int(b["enabled"]),b["hour"]))
        con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(user["name"],"飞书每日汇总"+("开启" if b["enabled"] else "关闭"),conf["label"] if conf else "",timestamp()))
        con.commit()
        return {"ok":True}
    require(b["action"]=="preview","无效的操作")
    return {"ready":bool(conf),"label":conf["label"] if conf else "尚未配置","key":conf["key"] if conf else "",
            "enabled":bool(conf and row and row["destination"]==conf["key"] and row["enabled"]),
            "hour":row["hour"] if row else 9,"text":digest(state(con)["data"],datetime.now().date().isoformat()),
            "last":[dict(x) for x in con.execute("select at,status from runs where kind='飞书每日汇总' order by id desc limit 5")]}

def tick(directory,send,now=None):
    conf=config()
    if not conf:return
    now=now or datetime.now()
    day=now.date().isoformat()
    with connect(directory) as con:
        con.execute("begin immediate")
        row=con.execute("select * from bot_settings where id=1 and enabled=1 and destination=?",(conf["key"],)).fetchone()
        if not row or now.hour<row["hour"]:return
        msg=digest(state(con)["data"],day)
        if not msg:return
        if not con.execute("insert or ignore into bot_days values(?,?)",(day,conf["key"])).rowcount:return
        run=con.execute("insert into runs(kind,subject,status,detail,at) values('飞书每日汇总',?,'发送中',?,?)",(conf["label"],msg,timestamp())).lastrowid
        con.commit()
        try:
            result=send(conf["url"],payload(msg,conf["secret"],int(time.time())))
            status="成功" if result.get("code",result.get("StatusCode"))==0 else "失败"
        except Exception:status="失败"
        con.execute("update runs set status=? where id=?",(status,run))
        con.commit()
