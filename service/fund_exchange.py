"""Bilateral quarterly valuation feed. Secrets stay in server configuration."""
import os,re,json,uuid,hmac,hashlib,http.client
from datetime import date,timedelta
from urllib.parse import urlsplit
import intake
from store import state,connect,commit,require,Problem,timestamp,encoded

FIELDS=("期末净资产（万元）","估值损益（万元）","已实现损益（万元）","利息及其他收入（万元）","汇兑损益（万元）","费用及税金（万元）")

def peers():
    cfg=json.loads(os.getenv("YEDA_FUND_PEERS","{}"))
    require(isinstance(cfg,dict),"机构配置无效")
    for name,p in cfg.items():
        require(isinstance(p,dict) and re.fullmatch(r"[\w .-]{1,60}",name)
                and re.fullmatch(r"[A-Za-z0-9_-]{43,128}",p.get("key",""))
                and re.fullmatch(r"https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?",p.get("origin","")),"机构配置无效")
    require(len({p["key"] for p in cfg.values()})==len(cfg),"机构密钥不得复用")
    return cfg

def fingerprint(p):
    return hashlib.sha256((p["origin"]+"|"+p["key"]).encode()).hexdigest()

def quarter(s):
    require(isinstance(s,str) and re.fullmatch(r"20[0-9]{2}Q[1-4]",s),"季度无效")
    return int(s[:4])*4+int(s[-1])-1

def fund(data,key,source=False):
    rows=[f for k in (["自管基金"] if source else ["自管基金","参股基金"]) for f in data[k] if f["id"]==key]
    require(len(rows)==1 and rows[0].get("基金名称"),"基金不存在或不唯一")
    if not source:
        require(any(x.get("关联档案")==key for k in ["自管基金","参股基金"] for f in data[k] if f["id"]!=key
                    for x in data["notes"].get(f["id"],{}).get("已投子基金信息",[])),"请先建立下级基金关联")
    return rows[0]["基金名称"]

def audit(con,user,event,key):
    con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(user,"机构互联 · "+event,key,timestamp()))

def includes_flows(con,key):
    return bool(con.execute("select 1 from fund_flow_access where link=?",(key,)).fetchone())

def validate_flows(rows,period):
    require(isinstance(rows,list) and 0<len(rows)<=300,"流水数量无效")
    for x in rows:
        require(isinstance(x,dict) and set(x)=={"name","code","date","type","amount"}
                and all(isinstance(v,str) for v in x.values()),"流水字段无效")
        require(x["name"].strip() and re.fullmatch(r"[^\x00-\x1f]{1,150}",x["name"])
                and (not x["code"] or re.fullmatch("[0-9A-Z]{18}",x["code"])),"流水企业信息无效")
        require(x["type"] in ("投资付款","退出回款","现金分红")
                and re.fullmatch(r"(0|[1-9][0-9]{0,11})(\.[0-9]{1,6})?",x["amount"])
                and float(x["amount"])>0,"流水类别或金额无效")
        try:day=date.fromisoformat(x["date"])
        except ValueError:raise Problem(400,"流水日期无效")
        require(day.isoformat()==x["date"] and day.year*4+(day.month-1)//3==quarter(period),"流水跨期")

def includes_positions(con,key):
    return bool(con.execute("select 1 from fund_position_access where link=?",(key,)).fetchone())

def validate_positions(rows):
    require(isinstance(rows,list) and 0<len(rows)<=500,"持仓数量无效")
    seen=set()
    for row in rows:
        require(isinstance(row,dict) and set(row)=={"name","code","cost","share"}
                and all(isinstance(v,str) for v in row.values()),"持仓字段无效")
        name,code=row["name"],row["code"]
        require(name.strip()==name and re.fullmatch(r"[^\x00-\x1f]{1,150}",name)
                and (not code or re.fullmatch("[0-9A-Z]{18}",code)) and (code or name) not in seen,"企业标识无效或重复")
        seen.add(code or name)
        for field,maximum in (("cost",10**12),("share",100)):
            v=row[field]
            require(len(v)<=24 and re.fullmatch(r"[0-9]+(?:\.[0-9]{1,10})?",v) and float(v)<=maximum,"持仓数值无效")

def publish(con,key,secret):
    require(isinstance(secret,str) and secret.isascii() and 43<=len(secret)<=128,"机构授权无效",403)
    row=con.execute("select * from fund_links where id=? and direction='授权' and active=1",(key,)).fetchone()
    peer=peers().get(row["peer"]) if row else None
    require(peer and hmac.compare_digest(peer["key"],secret) and fingerprint(peer)==row["pin"],"机构授权无效",403)
    data=state(con)["data"]
    target=row["fund"]
    require(fund(data,target,True)==row["name"],"授权基金已变化",409)
    result=dict(id=key,name=row["name"],first=row["first"],last=row["last"],rows=[])
    if includes_flows(con,key):result["flows"]=True
    if includes_positions(con,key):result["positions"]=True
    tasks=data["settings"].get("intake",[])
    entries=data["notes"].get(target,{}).get("基金估值",[])
    for t in tasks:
        period=t["period"]
        if t["target"]!=target or t["kind"]!="子基金" or t["status"]!="已完成" or not row["first"]<=period<=row["last"]:continue
        if t.get("exchange") or not t.get("reviewer") or t["reviewer"]==t.get("submitter"):continue
        if sum(x["target"]==target and x["period"]==period and x["status"]!="已取消" for x in tasks)!=1:continue
        matched=[e for e in entries if e.get("任务编号")==t["id"] and e.get("定期估值季度")==period]
        if len(matched)!=1:continue
        e=matched[0]
        values={k:e[k] for k in FIELDS if k in e}
        if FIELDS[0] not in values or any(values.get(k)!=t["values"].get(k) for k in FIELDS):continue
        item=dict(period=period,values=values,approved=e["填写时间"])
        last=(t.get("submissions") or [{}])[-1]
        if result.get("positions") and last.get("approved") and last.get("positions") and last.get("values")==t["values"]:
            validate_positions(last["positions"])
            item["positions"]=last["positions"]
        if result.get("flows") and last.get("approved") and last.get("flows") and last.get("values")==t["values"]:
            item["flows"]=[{field:x[field] for field in ("name","code","date","type","amount")} for x in last["flows"]]
            validate_flows(item["flows"],period)
        result["rows"].append(item)
    audit(con,row["peer"],"读取授权数据",key)
    return result

def fetch(p,key):
    url=urlsplit(p["origin"])
    conn=http.client.HTTPSConnection(url.hostname,url.port,timeout=7)
    try:
        conn.request("POST","/api/fund-feed",encoded({"id":key}).encode(),
                     {"Origin":p["origin"],"X-Workspace":"1","X-Fund-Key":p["key"],"Content-Type":"application/json"})
        response=conn.getresponse()
        require(response.status==200,"机构连接失败或授权已撤销",502)
        raw=response.read(4194305)
        require(len(raw)<=4194304,"机构数据超限")
        return json.loads(raw)
    except (OSError,http.client.HTTPException,ValueError):
        raise Problem(502,"无法连接已配置机构，请检查服务和证书")
    finally:conn.close()

def validate(packet,key):
    require(isinstance(packet,dict) and packet.get("id")==key and isinstance(packet.get("name"),str)
            and 0<len(packet["name"])<=250 and isinstance(packet.get("rows"),list) and len(packet["rows"])<=12,"对方数据无效")
    require(0<=quarter(packet["last"])-quarter(packet["first"])<12,"授权季度无效")
    require(type(packet.get("flows",False)) is bool,"流水授权类型无效")
    require(type(packet.get("positions",False)) is bool,"授权类型无效")
    seen=set()
    for item in packet["rows"]:
        if "flows" in item:
            require(packet.get("flows"),"流水未获授权")
            validate_flows(item["flows"],item["period"])
        if "positions" in item:
            require(packet.get("positions"),"未授权持仓")
            validate_positions(item["positions"])
        period=item["period"]
        quarter(period)
        require(period not in seen and packet["first"]<=period<=packet["last"],"报送超出授权范围或重复")
        seen.add(period)
        require(isinstance(item["values"],dict) and set(item["values"])<=set(FIELDS)
                and FIELDS[0] in item["values"] and all(isinstance(v,str) and re.fullmatch(r"-?\d+(?:\.\d+)?(?:e-?\d+)?",v) for v in item["values"].values()),"报送指标无效")
        require(date.fromisoformat(item["approved"])<=date.today(),"审核日期无效")

def manual_record(data,target,period):
    notes=data["notes"].get(target,{})
    def match(value):
        clean=re.sub(r"\s|年|第|季度|季|Q|[-/]","",str(value)).translate(str.maketrans("一二三四","1234"))
        return clean==period.replace("Q","")
    return (any(match(e.get("定期估值季度","")) for e in notes.get("基金估值",[])) or
            any(match(str(e.get("报告年度",""))+str(e.get("报告季度",""))) for e in notes.get("定期报告",[])))

def sync(con,key):
    link=con.execute("select * from fund_links where id=? and direction='接收' and active=1",(key,)).fetchone()
    require(link,"订阅不存在或已停用")
    p=peers().get(link["peer"])
    require(p and fingerprint(p)==link["pin"],"机构配置已变更，请重新授权")
    packet=fetch(p,link["remote"])
    validate(packet,link["remote"])
    require(includes_flows(con,key)==packet.get("flows",False),"流水授权已变更，请重新核对")
    require(includes_positions(con,key)==packet.get("positions",False),"持仓授权已变更，请重新核对")
    require((packet["name"],packet["first"],packet["last"])==(link["source"],link["first"],link["last"]),"授权范围已变更")
    con.execute("begin immediate")
    require(con.execute("select 1 from fund_links where id=? and active=1",(key,)).fetchone(),"订阅已停用")
    data=state(con)["data"]
    target=link["fund"]
    require(fund(data,target)==link["name"],"本地关联已变更")
    today=date.today()
    actor=dict(name="机构同步 · "+link["peer"],role="经办人")
    added=conflicts=0
    for item in packet["rows"]:
        period=item["period"]
        if quarter(period)>=today.year*4+(today.month-1)//3:continue
        matches=[t for t in data["settings"].get("intake",[]) if t["target"]==target and t["period"]==period]
        if matches and (len(matches)!=1 or matches[0]["status"]!="待填报" or matches[0].get("submissions")):
            if (len(matches)!=1 or matches[0]["status"] not in ("待审核","已完成")
                or matches[0].get("exchange",{}).get("link")!=key
                or (matches[0].get("submissions") or [{}])[-1].get("flows")!=item.get("flows")
                or (matches[0].get("submissions") or [{}])[-1].get("positions")!=item.get("positions")
                or matches[0].get("values")!=item["values"]):conflicts+=1
            continue
        if manual_record(data,target,period):
            conflicts+=1
            continue
        def apply(**body):
            return intake.execute(data,body,actor,today.isoformat())["data"]
        if not matches:
            data=apply(action="create",targets=[target],period=period,due=(today+timedelta(days=14)).isoformat())
        task=matches[0] if matches else data["settings"]["intake"][0]
        data=apply(action="submit",id=task["id"],values=item["values"])
        saved=next(t for t in data["settings"]["intake"] if t["id"]==task["id"])
        saved["exchange"]=dict(link=key,peer=link["peer"],fund=link["source"],approved=item["approved"])
        saved["submissions"][-1]["exchange"]=saved["exchange"]
        if "flows" in item:saved["submissions"][-1]["flows"]=item["flows"]
        if "positions" in item:saved["submissions"][-1]["positions"]=item["positions"]
        saved["history"].append(dict(date=today.isoformat(),actor=actor["name"],label=link["source"]+" · 来源审核日 "+item["approved"]))
        con.execute("delete from intake_tokens where task=?",(task["id"],))
        added+=1
    if added:commit(con,data,actor["name"],"接收子基金数据",key)
    msg=f"新增待审核 {added} 期，已有记录待核对 {conflicts} 期"
    con.execute("update fund_links set checked=?,result=? where id=?",(timestamp(),msg,key))
    con.commit()
    return {"result":msg}

def request(con,user,b):
    require(user["role"]=="管理员","仅管理员可管理机构互联",403)
    act=b["action"]
    if act=="list":
        return dict(peers=list(peers()),items=[dict(x) for x in con.execute("select id,direction,peer,name,source,first,last,active,checked,result,exists(select 1 from fund_position_access where link=fund_links.id) as positions,exists(select 1 from fund_flow_access where link=fund_links.id) as flows from fund_links order by rowid desc")])
    if act=="sync":return sync(con,b["id"])
    if act=="stop":
        require(con.execute("update fund_links set active=0 where id=? and active=1",(b["id"],)).rowcount,"授权已停用")
        audit(con,user["name"],"停用",b["id"])
        return {"ok":True}
    require(act in ("grant","inspect","subscribe"),"未知操作")
    peer=b["peer"]
    p=peers().get(peer)
    require(p,"请选择已配置的合作机构")
    remote=source=""
    flows=b.get("flows",False)
    require(type(flows) is bool,"流水授权无效")
    positions=b.get("positions",False)
    require(type(positions) is bool,"持仓授权选项无效")
    if act=="grant":
        first,last=b["first"],b["last"]
        require(0<=quarter(last)-quarter(first)<12,"请选择连续 1 至 12 个季度")
    else:
        remote=b["remote"]
        require(re.fullmatch("[a-f0-9]{32}",remote),"授权编号无效")
        packet=fetch(p,remote)
        validate(packet,remote)
        source,first,last=packet["name"],packet["first"],packet["last"]
        if act=="inspect":return dict(source=source,first=first,last=last,positions=packet.get("positions",False),flows=packet.get("flows",False))
        require(packet.get("flows",False)==flows,"请重新确认流水授权")
        require(packet.get("positions",False)==positions,"请重新确认持仓授权")
        require((source,first,last)==(b["source"],b["first"],b["last"]),"授权已变更")
    con.execute("begin immediate")
    cur=state(con)
    require(cur["revision"]==b["revision"],"工作区已更新，请刷新",409)
    name=fund(cur["data"],b["fund"],act=="grant")
    if remote:
        require(not con.execute("select 1 from fund_links where active=1 and direction='接收' and ((peer=? and remote=?) or (fund=? and first<=? and last>=?))",(peer,remote,b["fund"],last,first)).fetchone(),"授权已绑定或季度重叠")
    key=uuid.uuid4().hex
    direction="接收" if remote else "授权"
    con.execute("insert into fund_links values(?,?,?,?,?,?,?,?,?,?,1,'','')",(key,direction,peer,fingerprint(p),b["fund"],name,remote,source,first,last))
    if flows:con.execute("insert into fund_flow_access values(?)",(key,))
    if positions:con.execute("insert into fund_position_access values(?)",(key,))
    audit(con,user["name"],direction+" · 估值"+("及季度持仓" if positions else "")+("及项目流水" if flows else ""),key)
    return {"id":key}

def tick(directory):
    with connect(directory) as con:
        keys=[r[0] for r in con.execute("select id from fund_links where direction='接收' and active=1")]
    for key in keys:
        try:
            with connect(directory) as con:sync(con,key)
        except Exception:
            with connect(directory) as con:
                con.execute("update fund_links set checked=?,result=? where id=? and active=1",(timestamp(),"同步失败，请检查授权、基金关联及服务配置",key))
