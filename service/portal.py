"""Explicit, revocable disclosures. Never return an internal workspace to a portal user."""
import hashlib,json,uuid
from store import state,require,encoded,timestamp

ROLE="授权查阅"
FIELDS={"直投项目管理":["项目状态","企业全称","清科行业","主营业务","投资轮次","投前估值","投后估值","累计出资金额"],
        "基金":["基金状态","基金类型","基金管理人","成立时间","基金认缴规模","基金实缴规模","已投资金额"]}
LP_FIELDS=["投资人名称","投资角色","认缴金额（万元）","实缴金额（万元）"]
def index(data):
    return {(kind,r["id"]):r for kind in ("自管基金","参股基金","直投项目管理") for r in data[kind]}

def pick(row,fields):
    return {k:row[k] for k in fields if k in row and type(row[k]) in (str,int,float)}

def signed(con):
    return [dict(r) for r in con.execute("""
        select r.id,r.title,r.fund,r.reviewed,r.digest,s.subject,s.person,s.fund_name
        from reports r join report_subjects s on s.report=r.id
        where s.kind='LP 运营报告' and r.status='已签发' order by r.rowid desc""")]

def allowed(reports,target,title,lp,person):
    return {r["id"]:r for r in reports if lp and r["fund"]==target and r["fund_name"]==title
            and r["subject"]==lp and r["person"]==person}

def checked_report(con,user,key):
    require(any(r["id"]==key for item in view(con,user)["items"] for r in item.get("reports",[])),"报告未获授权或已撤销",403)
    row=con.execute("select html,digest from reports where id=? and status='已签发'",(key,)).fetchone()
    require(row and hashlib.sha256(row["html"].encode()).hexdigest()==row["digest"],"报告内容校验失败",409)
    return row

def acknowledge(con,user,key,body):
    con.execute("begin immediate")
    row=checked_report(con,user,key)
    require(body.get("digest")==row["digest"] and body.get("received") is True,"请打开对应版本并明确确认收悉",409)
    identity=(key,user["name"],row["digest"])
    prior=con.execute("select confirmed from portal_receipts where report=? and account=? and digest=?",identity).fetchone()
    require(prior,"请先打开该版本",409)
    at=prior["confirmed"]
    if not at:
        at=timestamp()
        con.execute("update portal_receipts set confirmed=? where report=? and account=? and digest=?",(at,*identity))
        con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(user["name"],"确认收悉投资人报告",key+" · "+row["digest"],at))
    con.commit()
    return {"confirmed":at}

def delivery(con,user):
    require(user["role"]=="管理员","仅管理员可查阅交付记录",403)
    con.execute("begin")
    data=state(con)["data"]
    entries=index(data)
    reports=signed(con)
    active={r["id"]:{} for r in reports}
    by_id={r["id"]:r for r in reports}
    for row in con.execute("select account,body from portal_grants join users on users.name=portal_grants.account where users.role=?",(ROLE,)):
        g=json.loads(row["body"])
        if not g.get("lp") or not g.get("reports"):continue
        obj=entries.get((g["kind"],g["target"]))
        if not obj or obj.get("基金名称")!=g["title"]:continue
        if not any(p.get("id")==g["lp"] and p.get("投资人名称")==g["person"] for p in data["notes"].get(g["target"],{}).get("认缴/实缴信息",[])):continue
        for key in g["reports"]:
            r=by_id.get(key)
            if r and key in allowed([r],g["target"],g["title"],g["lp"],g["person"]):
                people=active[key]
                people[row["account"]]=min(g["at"],people.get(row["account"],g["at"]))
    records={}
    for row in con.execute("select * from portal_receipts"):
        if by_id.get(row["report"],{}).get("digest")==row["digest"]:
            records.setdefault(row["report"],{})[row["account"]]=row
    result=[]
    for report in reports:
        key=report["id"]
        current=active[key]
        history=records.get(key,{})
        for account in (sorted(current) or [""])+sorted(history.keys()-current.keys()):
            receipt=history.get(account)
            confirmed=receipt["confirmed"] if receipt else ""
            status="未授权" if not account else "授权已失效" if account not in current else "已收悉" if confirmed else "已调阅待确认" if receipt else "已授权待调阅"
            result.append(dict(id=key,title=report["title"],reviewed=report["reviewed"],account=account,
                granted=current.get(account,""),opened=receipt["opened"] if receipt else "",confirmed=confirmed,status=status))
    return {"items":result}

def read_report(con,user,key):
    con.execute("begin immediate")
    row=checked_report(con,user,key)
    now=timestamp()
    con.execute("insert or ignore into portal_receipts(report,account,digest,opened) values(?,?,?,?)",(key,user["name"],row["digest"],now))
    con.execute("""insert into report_access values(?,?,?,?,1)
        on conflict(report,account) do update set last_at=excluded.last_at,opens=report_access.opens+1""",
        (key,user["name"],now,now))
    con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(user["name"],"查阅签发报告",key,now))
    con.commit()
    return {"html":row["html"]}

def request(con,user,b):
    require(user["role"]=="管理员","仅管理员可配置查阅范围",403)
    con.execute("begin immediate")
    who=b["user"]
    require(con.execute("select 1 from users where name=? and role=?",(who,ROLE)).fetchone(),"请选择授权查阅账号")
    action=b["action"]
    if action=="list":
        return {"fields":FIELDS,"reports":signed(con),"grants":[{**json.loads(r["body"]),"key":r["id"]} for r in con.execute("select * from portal_grants where account=?",(who,))]}
    if action=="revoke":
        key=b["key"]
        require(con.execute("delete from portal_grants where id=? and account=?",(key,who)).rowcount,"授权不存在")
    else:
        require(action=="grant","授权操作无效")
        current=state(con)
        require(b["revision"]==current["revision"],"底稿已更新，请刷新",409)
        data=current["data"]
        kind,target=b["kind"],b["target"]
        entry=index(data).get((kind,target))
        require(entry,"未找到档案")
        project=kind=="直投项目管理"
        fields=b["fields"]
        require(isinstance(fields,list) and set(fields)<=set(FIELDS[kind if project else "基金"]),"不可授权的字段")
        n=data["notes"].get(target,{})
        docs={x["id"]:x for x in n.get("文档资料",[])}
        files=b["files"]
        require(isinstance(files,list) and set(files)<=docs.keys(),"附件归属错误")
        lp=b.get("lp","")
        ledger=b.get("ledger",bool(lp))
        require(type(ledger) is bool and (not ledger or lp),"请选择个人对账的投资人")
        require(fields or files or ledger or b.get("reports"),"请选择至少一项授权内容")
        person=next((x for x in n.get("认缴/实缴信息",[]) if x.get("id")==lp),None) if lp else None
        require(not lp or (not project and person and person.get("投资人名称")),"请核对投资人")
        report_ids=b.get("reports",[])
        available=allowed(signed(con),target,entry.get("基金名称"),lp,person["投资人名称"] if person else "")
        require(isinstance(report_ids,list) and len(report_ids)<=100 and all(isinstance(i,str) and i in available for i in report_ids),"只可授权该投资人的已签发专属报告",403)
        key=uuid.uuid4().hex
        body={"ledger":ledger,"kind":kind,"target":target,"title":entry["项目名称" if project else "基金名称"],"fields":fields,"files":files,
              "reports":list(dict.fromkeys(report_ids)),"lp":lp,"person":person["投资人名称"] if lp else "","at":timestamp()}
        con.execute("insert into portal_grants values(?,?,?)",(key,who,encoded(body)))
    con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(user["name"],"授权查阅 · "+action,who+" · "+key,timestamp()))
    con.commit()
    return {"ok":True}

def view(con,user):
    require(user["role"]==ROLE,"请使用授权查阅账号",403)
    data=state(con)["data"]
    entries=index(data)
    reports=signed(con)
    confirmed={(r["report"],r["digest"]):r["confirmed"] for r in con.execute("select * from portal_receipts where account=?",(user["name"],))}
    items=[]
    for row in con.execute("select body from portal_grants where account=?",(user["name"],)):
        g=json.loads(row["body"])
        target=g["target"]
        r=entries.get((g["kind"],target))
        if not r or (r.get("项目名称") or r.get("基金名称"))!=g["title"]:continue
        n=data["notes"].get(target,{})
        docs=[pick(x,["id","文件名称","上传时间"]) for x in n.get("文档资料",[]) if x.get("id") in g["files"]]
        item={"title":g["title"],"kind":g["kind"],"fields":pick(r,g["fields"]),"docs":docs,"at":g["at"]}
        if g["lp"]:
            person=next((x for x in n.get("认缴/实缴信息",[]) if x.get("id")==g["lp"] and x.get("投资人名称")==g["person"]),None)
            if not person:continue
            available=allowed(reports,target,g["title"],g["lp"],g["person"])
            item["reports"]=[pick(available[i],["id","title","reviewed","digest"]) for i in g.get("reports",[]) if i in available]
            for report in item["reports"]:
                report["confirmed"]=confirmed.get((report["id"],report["digest"]),"")
            if not g.get("ledger",True):
                items.append(item)
                continue
            item["investor"]=pick(person,LP_FIELDS)
            item["payments"]=[pick(x,["发生时间","发生金额（万元）","业务类型"]) for x in n.get("现金流",[])
                if x.get("receiptId") and x.get("投资人编号")==g["lp"] and x.get("往来单位")==g["person"] and x.get("业务类型") in ("基金分配","缴款通知")]
        items.append(item)
    return {"name":user["name"],"items":items}
