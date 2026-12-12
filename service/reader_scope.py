"""Server-side projections for internal read-only seats. No implicit traversal."""
import hashlib,json,uuid
from store import require,state,timestamp,encoded

ROLE="范围只读"
PROJECT="直投项目管理"
FUNDS=("自管基金","参股基金")
BASE={"基金":"基金简称 基金状态 基金类型 基金管理人 基金经理 成立时间 工商登记时间 基金认缴规模 基金实缴规模 已投资金额 返投目标金额（万元）".split(),
      PROJECT:"项目状态 企业全称 企业简称 清科行业 运营主体所在地 主营业务 投资轮次 项目经理 投前估值 投后估值 累计出资金额 初始投资金额 首次出资日期".split()}
SECTIONS={
 "基金业绩":"基金季度 累计投资成本（万元） 累计回款金额（万元） Net-IRR（%） DPI（%） TVPI（%） MOIC",
 "基金估值":"定期估值季度 整体估值（万元） 估值方式",
 "已投子基金信息":"生效日期 失效日期 权益比例（%） 我方实缴规模（万元）",
 "已投项目信息":"生效日期 失效日期 权益比例（%） 累计已投金额（万元）",
 "项目持仓估值":"估值基准日 未退出部分公允价值（万元） 累计回收金额（万元）",
 "财务情况":"报表类型 年度 期间 报表期间 币种 本年累计营业收入 本年累计净利润 总资产 总负债 所有者权益 本年累计纳税额 从业人数",
 "重大风险事项":"风险级别 风险内容 风险类型 发生日期 状态",
 "项目估值":"估值基准日 未退出部分公允价值（万元） 已回收金额（万元）",
 "退出计划":"预计退出日期 拟退出方式 状态",
}
LINKS={"已投子基金信息":"基金名称","已投项目信息":"项目名称","项目持仓估值":"项目名称"}
def catalog(kind,db):
    custom=[f["key"] for f in db["settings"].get("customFields",[]) if f["kind"]==kind and f["active"]]
    project=kind==PROJECT
    names=("财务情况","重大风险事项","项目估值","退出计划") if project else ("基金业绩","基金估值",*LINKS)
    return {"基本信息":BASE[PROJECT if project else "基金"]+custom,**{k:SECTIONS[k].split() for k in names}}

def records(db):
    groups={}
    for kind in (*FUNDS,PROJECT):
        for row in db[kind]:
            groups.setdefault(row["id"],[]).append((kind,row))
    return {k:v[0] for k,v in groups.items() if len(v)==1}

def title(kind,row):
    return row.get("项目名称" if kind==PROJECT else "基金名称")

def grants(con,name):
    return [dict(json.loads(r["body"]),key=r["id"]) for r in con.execute("select id,body from reader_grants where account=?",(name,))]

def signed(con):
    return [dict(r) for r in con.execute("""select r.id,r.title,r.fund,r.digest,s.fund_name,s.kind from reports r
        join report_subjects s on r.id=s.report where r.status='已签发' and s.kind!='LP 运营报告'""")]

def documents(con,db,target):
    keys={}
    for owner,notes in db["notes"].items():
        if not isinstance(notes,dict):continue
        for item in notes.get("文档资料",[]):
            keys.setdefault(item.get("id"),[]).append((owner,item))
    return {k:v[0][1] for k,v in keys.items() if k and len(v)==1 and v[0][0]==target and
            con.execute("select 1 from files where id=? and name=?",(k,v[0][1].get("文件名称"))).fetchone()}

def admin(con,user,b):
    require(user["role"]=="管理员","仅管理员可配置访问范围",403)
    con.execute("begin immediate")
    name=b["user"]
    account=con.execute("select role from users where name=?",(name,)).fetchone()
    require(account and account["role"] in ("只读",ROLE),"仅限只读成员")
    action=b["action"]
    if action=="restrict":
        require(account["role"]=="只读","成员已设为范围只读",409)
        con.execute("update users set role=? where name=?",(ROLE,name))
        con.execute("delete from sessions where actor=?",(name,))
    else:
        require(account["role"]==ROLE,"请先转为范围只读")
        cur=state(con)
        db=cur["data"]
        version=con.execute("select version from reader_versions where account=?",(name,)).fetchone()
        version=version[0] if version else 0
        existing=grants(con,name)
        if action=="list":
            return dict(version=version,revision=cur["revision"],items=existing,fields={k:catalog(k,db) for k in (*FUNDS,PROJECT)},reports=signed(con))
        require(b["version"]==version,"其他管理员已更新授权，请重新打开",409)
        if action in ("revoke","clear"):
            if action=="clear":con.execute("delete from reader_grants where account=?",(name,))
            else:require(con.execute("delete from reader_grants where account=? and id=?",(name,b["key"])).rowcount,"授权已移除",409)
        else:
            require(action=="save" and b["revision"]==cur["revision"],"底稿已更新，请重新同步",409)
            target=b["target"]
            obj=records(db).get(target)
            require(obj and obj[0]==b["kind"] and title(*obj),"档案缺失、重号或名称无效")
            kind,row=obj
            allowed=catalog(kind,db)
            fields=b["fields"]
            require(isinstance(fields,dict) and set(fields)<=set(allowed),"未开放的业务明细")
            def valid(items,options):
                return isinstance(items,list) and all(isinstance(k,str) and k in options for k in items) and len(set(items))==len(items)
            for section,keys in fields.items():
                require(valid(keys,allowed[section]),"字段不可授权")
            docs=documents(con,db,target)
            reports={r["id"]:r["digest"] for r in signed(con) if kind in FUNDS and r["fund"]==target and r["fund_name"]==title(*obj)}
            require(valid(b["files"],docs) and valid(b["reports"],reports),"附件或报告与档案不匹配")
            grant=dict(target=target,kind=kind,title=title(*obj),fields=fields,
                       files={k:docs[k]["文件名称"] for k in b["files"]},reports={k:reports[k] for k in b["reports"]})
            con.execute("""insert into reader_grants values(?,?,?,?) on conflict(account,target)
                do update set body=excluded.body""",(uuid.uuid4().hex,name,target,encoded(grant)))
    con.execute("insert or replace into reader_versions values(?,?)",(name,1 if action=="restrict" else version+1))
    con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(user["name"],"范围只读 · "+action,encoded([name,b.get("target") or b.get("key"),grant if action=="save" else None]),timestamp()))
    con.commit()
    return {"ok":True}

def project(con,user):
    cur=state(con)
    db=cur["data"]
    out={k:[] for k,v in db.items() if isinstance(v,list)}
    out.update(settings={"noteSchema":2},notes={})
    if db["settings"].get("customStages"):out["settings"]["customStages"]=db["settings"]["customStages"]
    if db["settings"].get("stageOrders"):out["settings"]["stageOrders"]=db["settings"]["stageOrders"]
    objects=records(db)
    active={g["target"]:g for g in grants(con,user["name"]) if g["target"] in objects and objects[g["target"]][0]==g["kind"] and title(*objects[g["target"]])==g["title"]}
    files=set()
    reports={}
    def pick(r,keys):
        return {k:r[k] for k in keys if k in r and type(r[k]) in (str,int,float,bool)}
    for target,g in active.items():
        kind,row=objects[target]
        keys=set(g["fields"].get("基本信息",[])) & set(catalog(kind,db)["基本信息"])
        visible=pick(row,keys)
        for f in db["settings"].get("customFields",[]):
            if f["kind"]==kind and f["key"] in keys:
                defs=out["settings"].setdefault("customFields",[])
                if not any(x["key"]==f["key"] for x in defs):
                    # An option list can itself contain restricted business data.
                    defs.append(dict(key=f["key"],kind=kind,label=f["label"],type=f["type"],active=True,choices=[]))
        visible["id"]=target
        visible["项目名称" if kind==PROJECT else "基金名称"]=g["title"]
        out[kind].append(visible)
        notes=out["notes"][target]={}
        for section,keys in g["fields"].items():
            if not keys or section=="基本信息":continue
            rows=notes[section]=[]
            for r in db["notes"].get(target,{}).get(section,[]):
                result=pick(r,keys)
                if section in LINKS:
                    if r.get("权益变更") and "权益比例（%）" in result:result["历史权益受限"]=True
                    if "累计已投金额（万元）" in result and any(e.get("type")=="追加投资" for e in r.get("权益变更",[])):result["历史成本受限"]=True
                    linked=active.get(r.get("关联档案"))
                    if not linked or (linked["kind"]==PROJECT)!=(LINKS[section]=="项目名称"):continue
                    result.update(关联档案=linked["target"])
                    result[LINKS[section]]=linked["title"]
                if result:rows.append(dict(result,id=r["id"]))
        if g["files"]:
            docs=documents(con,db,target)
            notes["文档资料"]=[pick(docs[k],["id","文件名称","上传时间"]) for k,v in g["files"].items() if k in docs and docs[k]["文件名称"]==v]
            files.update(x["id"] for x in notes["文档资料"])
        reports.update(g["reports"])
    for f in out["settings"].get("customFields",[]):
        if f["type"]=="单选":
            f["choices"]=sorted({r[f["key"]] for r in out[f["kind"]] if r.get(f["key"])})
    version=con.execute("select version from reader_versions where account=?",(user["name"],)).fetchone()
    return dict(data=out,revision=cur["revision"],scopeVersion=version[0] if version else 0),files,reports

def report(con,user,b,allowed):
    require(b["action"] in ("list","read"),"只可查看授权的签发快照",403)
    cols="id,title,created,author,status,reviewer,digest,revision,reviewed"
    items=[dict(r) for r in con.execute("select "+cols+" from reports where status='已签发' order by rowid desc") if allowed.get(r["id"])==r["digest"]]
    if b["action"]=="list":return {"items":items}
    row=next((x for x in items if x["id"]==b["id"]),None)
    require(row,"未获授权或已撤销",403)
    html=con.execute("select html from reports where id=?",(b["id"],)).fetchone()[0]
    require(hashlib.sha256(html.encode()).hexdigest()==row["digest"],"版本校验失败",409)
    now=timestamp()
    con.execute("""insert into report_access values(?,?,?,?,1) on conflict(report,account)
        do update set last_at=excluded.last_at,opens=report_access.opens+1""",(b["id"],user["name"],now,now))
    con.commit()
    return dict(row,html=html)
