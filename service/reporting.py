"""Versioned quarterly drafts and explicitly enabled distribution."""
import hashlib, json, os, re, subprocess, uuid
from datetime import datetime
from pathlib import Path
from store import Problem, require, timestamp, encoded, state, connect

def fund_name(data, key):
    items = [f for k in ("自管基金","参股基金") for f in data[k] if f["id"] == key]
    require(len(items)==1 and key!="sample", "请选择有效的业务基金")
    return items[0]["基金名称"]

def template(body):
    cfg=body.get("template")
    require(isinstance(cfg,dict) and isinstance(cfg.get("title"),str) and 0<len(cfg["title"])<=48,"模板标题无效")
    parts=cfg.get("sections")
    allowed={"经营摘要","业绩变化与核对","现金流复算与损益归因","企业经营与风险","当前持有关系与投资底稿","复核清单"}
    require(isinstance(parts,list) and 2<=len(parts)<=6 and all(isinstance(x,str) for x in parts) and len(set(parts))==len(parts) and set(parts)<=allowed and "复核清单" in parts,"模板章节无效")
    brand=cfg.get("brand","投资管理系统")
    theme=cfg.get("theme","navy")
    require(isinstance(brand,str) and 0<len(brand)<=48 and theme in ("navy","teal","plum"),"封面配置无效")
    metrics=["累计投资成本","累计回款","净 IRR","DPI","TVPI","MOIC"]
    visuals=["价值倍数","投资与回款","本季损益构成","穿透成本前五企业","净 IRR 趋势","DPI 趋势","MOIC 趋势"]
    selected=cfg.get("metrics",metrics)
    charts=cfg.get("charts",visuals[:4])
    for values,allowed_values in ((selected,metrics),(charts,visuals)):
        require(isinstance(values,list) and all(isinstance(x,str) and x in allowed_values for x in values) and len(values)==len(set(values)),"模板指标或图表无效")
    span=cfg.get("span",4)
    compare=cfg.get("compare","previous")
    require(bool(selected) and type(span) is int and span in (2,4,8) and compare in ("previous","year","both"),"模板对比设置无效")
    blocks=cfg.get("blocks",[])
    require(isinstance(blocks,list) and len(blocks)<=8,"自定义章节最多八个")
    clean=[]
    units=dict(zip(metrics,["万元","万元","%","%","%","倍"]))
    for b in blocks:
        require(isinstance(b,dict),"章节格式无效")
        title,source,style,note,slot,items=(b.get(k) for k in ("title","source","style","note","slot","metrics"))
        require(isinstance(title,str) and title.strip() and len(title)<=40 and isinstance(note,str) and len(note)<=800,"章节标题或说明无效")
        require(type(slot) is int and (clean[-1]["slot"] if clean else 0)<=slot<=len(parts),"章节顺序无效")
        require(source in ("基金业绩","行业穿透成本","企业穿透成本","企业累计营收","企业累计净利润","企业净利率","文字说明"),"章节数据来源无效")
        require(style in ("折线图","条形图","数据表") and isinstance(items,list),"图表配置无效")
        if source=="基金业绩":
            require(1<=len(items)<=6 and all(isinstance(m,str) and m in units for m in items) and len(set(items))==len(items),"指标无效")
            require(style!="折线图" or len({units[m] for m in items})==1,"折线图指标单位不一致")
            require(style!="条形图" or len(items)==1,"条形图限一个指标")
        else:
            require(not items and style!="折线图" and (source!="文字说明" or (style=="数据表" and note.strip())),"章节图表类型无效")
        clean.append(dict(title=title.strip(),source=source,style=style,note=note.strip(),slot=slot,metrics=items))
    return {"blocks":clean,"title":cfg["title"],"sections":parts,"brand":brand,"theme":theme,"metrics":selected,"charts":charts,"compare":compare,"span":span}

QUARTERLY="基金经营季报"
LP="LP 运营报告"
PROJECTS=("投资决策报告","项目退出分析报告")
YEARS=("年度投资白皮书","国资返投报告")
FINANCE=("基金投资报告","投后风险报告")
KINDS=(QUARTERLY,LP,*PROJECTS,*YEARS,*FINANCE,"领导汇报材料","母基金穿透报告","投资组合分析报告")

PORTFOLIO=("行业穿透成本","企业穿透成本","区域穿透成本")
OPEN_RISK=("未关闭风险分级","整改进度分布")
CLAIMS=("按地区认定返投","按项目认定返投")
HISTORY=("季度营收与利润","季度净利率","持仓估值变化")
LP_HISTORY=("季度实缴与分配","累计实缴与分配")
SPECIAL_SOURCES={
    LP:LP_HISTORY,
    **{k:HISTORY+OPEN_RISK for k in PROJECTS},
    "国资返投报告":CLAIMS,
    "年度投资白皮书":("年度营业收入","年度净利润","年度净利率")+PORTFOLIO+CLAIMS,
    "领导汇报材料":PORTFOLIO+OPEN_RISK+CLAIMS,
    "母基金穿透报告":PORTFOLIO+OPEN_RISK,
    "投资组合分析报告":PORTFOLIO+OPEN_RISK,
    "基金投资报告":PORTFOLIO+OPEN_RISK+("报表营收与利润",),
    "投后风险报告":OPEN_RISK+("报表营收与利润",)
}

def layout(body):
    cfg=body.get("template",{})
    require(isinstance(cfg,dict),"模板无效")
    brand,theme,order=cfg.get("brand","投资管理系统"),cfg.get("theme","navy"),cfg.get("order",[])
    require(isinstance(brand,str) and 0<len(brand.strip())<=48 and theme in ("navy","teal","plum"),"封面配置无效")
    require(isinstance(order,list) and len(order)<=32 and all(type(i) is int for i in order)
            and sorted(order)==list(range(len(order))),"章节顺序无效")
    kind=body["kind"]
    blocks=cfg.get("blocks",[])
    require(isinstance(blocks,list) and len(blocks)<=8,"自定义章节最多八个")
    clean=[]
    for block in blocks:
        require(isinstance(block,dict),"无效章节")
        source,style,slot=block.get("source"),block.get("style"),block.get("slot")
        note,title,span=block.get("note",""),block.get("title",""),block.get("span",4)
        require(source in SPECIAL_SOURCES[kind] or (kind!=LP and source=="文字说明"),"此报告不可使用该数据来源")
        require(isinstance(note,str) and len(note)<=800 and isinstance(title,str) and len(title)<=40,"章节说明或标题无效")
        require(kind!=LP or (not note and not title),"投资人报告仅允许固定标题和专属对账数据")
        require(type(slot) is int and (clean[-1]["slot"] if clean else 0)<=slot<=len(order),"章节位置无效")
        require(type(span) is int and span in (2,4,8),"趋势期数无效")
        if source=="文字说明":require(style=="文字" and note.strip(),"请输入章节说明")
        elif source in HISTORY+LP_HISTORY:require(style in ("折线图","数据表"),"请选择折线图或数据表")
        else:require(style in ("条形图","数据表"),"请选择条形图或数据表")
        clean.append(dict(source=source,style=style,slot=slot,note=note.strip(),title=title.strip(),span=span))
    return dict(brand=brand.strip(),theme=theme,order=order,blocks=clean)

def cycle(kind,now):
    if kind in YEARS:
        return str(now.year-1),str(now.year-1),now.month==1
    code=now.year*4+(now.month-1)//3-1
    prev=f"{code//4}Q{code%4+1}"
    current=f"{now.year}Q{(now.month-1)//3+1}"
    return (prev if kind==LP else current), (prev if kind in (LP,"母基金穿透报告") else ""), (now.month-1)%3==0

def save_plan(con,body):
    cur=state(con)
    require(cur["revision"]==body["revision"],"数据已更新，请重新核对",409)
    kind,day=body["kind"],body["day"]
    require(kind in KINDS and kind!=QUARTERLY and type(day) is int and 1<=day<=28,"类型或日期无效")
    cfg=layout(body)
    fund,subject=body["fund"],body.get("subject","")
    _,quarter,_=cycle(kind,datetime.now())
    name,person=create(con,cur,dict(kind=kind,fund=fund,subject=subject,quarter=quarter,template=cfg),"",validate_only=True)
    old=con.execute("select id from report_plans where fund=? and kind=? and subject=?",(fund,kind,subject)).fetchone()
    key=old["id"] if old else uuid.uuid4().hex
    con.execute("""insert into report_plans values(?,?,?,?,?,?,?,?,1,'',?)
        on conflict(id) do update set day=excluded.day,template=excluded.template,enabled=1,
        fund_name=excluded.fund_name,person=excluded.person,changed=excluded.changed""",
        (key,fund,kind,subject,name,person,day,encoded(cfg),timestamp()))
    return key

def tick_plans(con,now):
    for item in con.execute("select id from report_plans where enabled=1").fetchall():
        key=item["id"]
        period=""
        try:
            con.execute("begin immediate")
            job=con.execute("select * from report_plans where id=? and enabled=1",(key,)).fetchone()
            if not job:
                con.rollback()
                continue
            period,quarter,first=cycle(job["kind"],now)
            if (first and (now.day,now.hour)<(job["day"],9)) or con.execute(
                    "select 1 from report_plan_runs where plan=? and period=?",(key,period)).fetchone():
                con.rollback()
                continue
            body=dict(fund=job["fund"],kind=job["kind"],subject=job["subject"],quarter=quarter,template=json.loads(job["template"]))
            ident=create(con,state(con),body,"系统定时生成",scheduled=True,expected=(job["fund_name"],job["person"]))
            con.execute("insert into report_plan_runs values(?,?,?)",(key,period,ident))
            con.execute("update report_plans set result=? where id=?",(period+" 已生成",key))
            con.execute("insert into runs(kind,subject,status,detail,at) values('专项报告',?,'成功',?,?)",(key,period,timestamp()))
            con.commit()
        except Exception:
            con.rollback()
            reason=period+" 失败，请检查对象、档案与生成环境"
            con.execute("update report_plans set result=? where id=?",(reason,key))
            if not con.execute("select 1 from runs where kind='专项报告' and subject=? and status='失败' and substr(at,1,10)=?",(key,timestamp()[:10])).fetchone():
                con.execute("insert into runs(kind,subject,status,detail,at) values('专项报告',?,'失败',?,?)",(key,reason,timestamp()))
            con.commit()

def render_payload(payload):
    try:
        result=subprocess.run([os.environ.get("YEDA_NODE","node"),str(Path(__file__).with_name("render_report.cjs"))],
            input=payload.encode(),capture_output=True,timeout=12,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0),check=True)
    except (OSError,subprocess.SubprocessError) as e:
        raise Problem(503,"报告生成失败，请检查 Node.js 运行环境和基金数据") from e
    return result

def child_check(con,key):
    scope=con.execute("""select r.fund,r.quarter from reports r join report_subjects s on r.id=s.report
        where r.id=? and s.kind='母基金穿透报告'""",(key,)).fetchone()
    if not scope or not re.fullmatch(r"20[0-9]{2}Q[1-4]",scope["quarter"]):return None
    cur=state(con)
    try:
        fund_name(cur["data"],scope["fund"])
        payload=encoded(dict(scope,kind="母基金穿透报告",childCheck=True,data=cur["data"]))
        html=render_payload(payload).stdout.decode()
        require(html.startswith("<h2>子基金季度报送</h2>"),"无法核对报送数据")
        return dict(scope,html=html,revision=cur["revision"])
    except Problem:
        return dict(scope,error="当前基金或报送数据暂时无法核对，历史版本仍可查阅。")

def create(con,current,body,author,scheduled=False,validate_only=False,expected=None):
    data=current["data"]
    name=fund_name(data,body["fund"])
    kind=body.get("kind",QUARTERLY)
    require(kind in KINDS,"无效报告类型")
    quarter=body.get("quarter","")
    subject=body.get("subject","")
    require(isinstance(quarter,str) and len(quarter)<=80 and isinstance(subject,str) and len(subject)<=150,"报告范围无效")
    note=body.get("note","")
    require(isinstance(note,str) and len(note)<=15000 and (not note or (kind!=LP and not scheduled)),"分析稿格式无效")
    person=""
    if kind==QUARTERLY:
        require(re.fullmatch(r"[0-9]{4} 年 Q[1-4]",quarter),"季度格式错误")
    elif kind==LP:
        require(re.fullmatch(r"20\d\dQ[1-4]",quarter),"投资人报告季度错误")
        people=data["notes"].get(body["fund"],{}).get("认缴/实缴信息",[])
        found=[p for p in people if p.get("id")==subject]
        require(subject and len(found)==1 and isinstance(found[0].get("投资人名称"),str)
                and found[0]["投资人名称"].strip(),"请选择该基金唯一有效的投资人档案")
        person=found[0]["投资人名称"]
    elif kind in PROJECTS:
        projects=[p for p in data["直投项目管理"] if p["id"]==subject]
        require(subject and len(projects)==1 and not quarter,"请选择有效项目")
        person=projects[0]["项目名称"]
    elif kind in YEARS:
        require(re.fullmatch(r"20\d\d",quarter),"请选择报告年度")
    elif kind=="母基金穿透报告":
        require(not quarter or re.fullmatch(r"20\d\dQ[1-4]",quarter),"子基金报送季度错误")
    elif kind not in FINANCE:
        require(not quarter,"此报告无需期间")
    require(not subject or kind in (*PROJECTS,LP),"报告对象无效")
    if expected is not None:
        require(expected==(name,person),"报告对象已变更，请重新确认计划",409)
    cfg=template(body) if kind==QUARTERLY else layout(body)
    payload=encoded(dict(data=data,quarter=quarter,fund=body["fund"],kind=kind,subject=subject,template=cfg,note=note))
    result=render_payload(payload)
    html=result.stdout.decode()
    require(html.startswith("<!doctype html>") and len(html)<5000000,"报告无效或过大")
    if validate_only:return name,person
    title=" · ".join(x for x in (name,kind,person,quarter or ("全部期间" if kind in FINANCE else "")) if x)
    ident=uuid.uuid4().hex
    con.execute("insert into reports(id,fund,title,quarter,created,author,status,html,digest,revision,scheduled) values(?,?,?,?,?,?,?,?,?,?,?)",
        (ident,body["fund"],title,quarter,timestamp(),author,"待复核" if scheduled else "草稿",html,hashlib.sha256(result.stdout).hexdigest(),current["revision"],(1 if kind==QUARTERLY else 2) if scheduled else 0))
    con.execute("insert into report_subjects values(?,?,?,?,?)",(ident,kind,subject,person,name))
    return ident

def headings(html):
    from html import unescape
    return ["全文"]+[unescape(re.sub(r"<[^>]*>","",part)).strip()[:120] or "未命名章节"
                    for part in re.findall(r"<h[23]\b[^>]*>(.*?)</h[23]\s*>",html,re.I|re.S)]


def annotate(con,row,body,user):
    who=user["name"]
    act=body["action"]
    reviewer=user["role"] in ("审批人","管理员") and who!=row["author"]
    require(reviewer or (who==row["author"] and user["role"] in ("经办人","管理员","财务")),"仅编制人或复核人员可参与审稿",403)
    require(row["status"] in ("草稿","待复核"),"已结束的版本不能批注",409)
    require(hashlib.sha256(row["html"].encode()).hexdigest()==row["digest"],"版本校验失败",409)
    message=body.get("text")
    require(isinstance(message,str) and 0<len(message.strip())<=1000,"请填写 1 至 1000 字意见")
    event=dict(author=who,at=timestamp(),action=act,text=message.strip())
    if act=="annotate":
        chapter=body.get("chapter")
        require(type(chapter)==int and 0<=chapter<len(headings(row["html"])),"章节不存在")
        con.execute("insert into report_threads values(?,?,?,?,0,?)",(uuid.uuid4().hex,row["id"],chapter,who,encoded([event])))
        return
    key=body.get("thread")
    require(isinstance(key,str),"批注编号有误")
    topic=con.execute("select * from report_threads where report=? and id=?",(row["id"],key)).fetchone()
    require(topic,"未找到本版本批注",404)
    history=json.loads(topic["history"])
    require(type(body.get("version"))==int and len(history)==body["version"],"批注有更新，请重新打开报告",409)
    require(bool(topic["closed"])==(act=="reopen"),"批注状态已变化",409)
    if act!="reply":
        require(who==topic["author"] or reviewer,"仅提出人或独立复核人可更改处理状态",403)
    con.execute("update report_threads set closed=?,history=? where id=?",(int(act=="resolve"),encoded(history+[event]),key))


def request(con,user,body):
    act=body["action"]
    who=user["name"]
    role=user["role"]
    cols="id,title,created,author,status,reviewer,digest,revision,reviewed,delivery"
    if act=="list":
        items=[]
        query="select "+cols+",fund,quarter,s.kind,s.subject,(select count(*) from report_threads t where t.report=reports.id and t.closed=0) as pending from reports left join report_subjects s on reports.id=s.report order by reports.rowid desc"
        for row in con.execute(query):
            item=dict(row)
            scope=[item.pop(k) for k in ("fund","kind","subject","quarter")]
            if scope[1]:
                item["series"]=hashlib.sha256(encoded(scope).encode()).hexdigest()
            items.append(item)
        return {"items":items}
    if act=="read":
        row=con.execute("select "+cols+",html from reports where id=?",(body["id"],)).fetchone()
        require(row,"版本不存在",404)
        result=dict(row)
        require(hashlib.sha256(result["html"].encode()).hexdigest()==result["digest"],"版本校验失败",409)
        if "子基金季度报送" in result["html"]:
            result["childCheck"]=child_check(con,row["id"])
        opinion=con.execute("select comment from report_reviews where report=?",(row["id"],)).fetchone()
        result["comment"]=opinion["comment"] if opinion else ""
        if role in ("审批人","管理员") or (role in ("经办人","财务") and who==row["author"]):
            result["chapters"]=headings(result["html"])
            result["threads"]=[dict(dict(t),history=json.loads(t["history"])) for t in con.execute("select * from report_threads where report=? order by closed,rowid desc",(row["id"],))]
        if role=="管理员":
            result["access"]=[dict(x) for x in con.execute("select account,first_at,last_at,opens from report_access where report=? order by last_at desc",(row["id"],))]
        return result
    con.execute("begin immediate")
    key=body.get("id")
    if act in ("plans","planSave","planToggle"):
        require(role=="管理员","仅管理员可配置调度",403)
        if act=="plans":
            return {"items":[dict(r) for r in con.execute("select id,fund,kind,subject,fund_name,person,day,enabled,result from report_plans order by changed desc")]}
        if act=="planSave":
            key=save_plan(con,body)
        else:
            require(type(body["enabled"]) is bool,"开关无效")
            require(con.execute("update report_plans set enabled=?,changed=? where id=?",(body["enabled"],timestamp(),key)).rowcount,"计划不存在",404)
    elif act in ("configure","config"):
        require(role=="管理员","仅管理员可配置调度",403)
        key=body["fund"]
        fund_name(state(con)["data"],key)
        recipient=os.getenv("YEDA_REPORT_TO","")
        if act=="config":
            row=con.execute("select * from report_jobs where fund=?",(key,)).fetchone()
            return {"recipient":recipient,"enabled":bool(row and row["enabled"]),"mail":bool(row and recipient and row["recipient"]==recipient),"day":row["day"] if row else 1}
        require(type(body["day"]) is int and 1<=body["day"]<=28,"日期应为 1 至 28")
        require(type(body["enabled"]) is bool and type(body["mail"]) is bool,"开关无效")
        require(not body["mail"] or (recipient and os.getenv("YEDA_SMTP_HOST") and os.getenv("YEDA_MAIL_FROM")),"请配置专用收件人与 SMTP")
        con.execute("insert or replace into report_jobs values(?,?,?,?,?,?)",(key,body["day"],body["enabled"],recipient if body["mail"] else "",encoded(template(body)),timestamp()))
    elif act in ("create","batchItem"):
        require(role in ("管理员","经办人","财务"),"没有编制权限",403)
        if act=="batchItem":
            batch=body["batch"]
            require(isinstance(batch,str) and re.fullmatch("[a-f0-9]{32}",batch),"批次编号无效")
            lp=body["kind"]==LP
            require(body["kind"] in KINDS and body["kind"] not in PROJECTS
                    and not body.get("note") and bool(body.get("subject"))==lp,"批量编制对象无效或携带了个人分析稿")
            cfg={k:body[k] for k in ("revision","kind","quarter","template")}
            item_key=body["fund"]
            if lp:
                require(isinstance(body["subject"],str) and body["subject"].strip(),"投资人编号无效")
                cfg["fund"]=body["fund"]
                item_key=encoded([body["fund"],body["subject"]])
            digest=hashlib.sha256(json.dumps(cfg,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
            prior=con.execute("select fund,config,report from report_batch_items where account=? and batch=?",(who,batch)).fetchall()
            require(all(x["config"]==digest for x in prior),"本批次的模板、期间或底稿已变更，请重新编制",409)
            for item in prior:
                if item["fund"]==item_key:
                    con.commit()
                    return {"id":item["report"],"reused":True}
        cur=state(con)
        require(cur["revision"]==body["revision"],"数据已更新，请重新核对",409)
        key=create(con,cur,body,who)
        if act=="batchItem":
            con.execute("insert into report_batch_items values(?,?,?,?,?)",(who,batch,item_key,digest,key))
    else:
        row=con.execute("select * from reports where id=?",(key,)).fetchone()
        require(row,"报告不存在",404)
        if act in ("annotate","reply","resolve","reopen"):
            annotate(con,row,body,user)
        elif act=="submit":
            require(row["author"]==who and row["status"]=="草稿","只能提交本人草稿",403)
            con.execute("update reports set status='待复核' where id=?",(key,))
        else:
            require(act in ("approve","reject") and role in ("审批人","管理员") and row["author"]!=who,"无复核权限或不能自审",403)
            require(row["status"]=="待复核","当前版本已处理",409)
            if act=="approve":
                require(not con.execute("select 1 from report_threads where report=? and closed=0",(key,)).fetchone(),"仍有未处理批注，请逐项回复或退回修改",409)
            comment=body.get("comment","")
            require(isinstance(comment,str) and len(comment)<=1000 and (act=="approve" or comment.strip()),"退回时请填写意见，最多 1000 字")
            require(hashlib.sha256(row["html"].encode()).hexdigest()==row["digest"],"版本校验失败",409)
            con.execute("insert into report_reviews values(?,?)",(key,comment.strip()))
            con.execute("update reports set status=?,reviewer=?,reviewed=? where id=?",("已签发" if act=="approve" else "已退回",who,timestamp(),key))
    con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(who,"投资报告 · "+act,key,timestamp()))
    con.commit()
    return {"id":key}

def tick(directory,send,now=None):
    now=now or datetime.now().astimezone()
    code=now.year*4+(now.month-1)//3-1
    period=f"{code//4} 年 Q{code%4+1}"
    with connect(directory) as con:
        tick_plans(con,now)
        for job in con.execute("select * from report_jobs where enabled=1").fetchall():
            if (now.month-1)%3==0 and (now.day,now.hour)<(job["day"],9):continue
            if con.execute("select 1 from reports where scheduled=1 and fund=? and quarter=?",(job["fund"],period)).fetchone():continue
            try:
                con.execute("begin immediate")
                create(con,state(con),dict(fund=job["fund"],quarter=period,template=json.loads(job["template"])),"系统定时生成",True)
                con.execute("insert into runs(kind,subject,status,detail,at) values('季度报告',?,'成功',?,?)",(job["fund"],period,timestamp()))
                con.commit()
            except Exception:
                con.rollback()
                if not con.execute("select 1 from runs where kind='季度报告' and subject=? and status='失败' and substr(at,1,10)=?",(job["fund"],timestamp()[:10])).fetchone():
                    con.execute("insert into runs(kind,subject,status,detail,at) values('季度报告',?,'失败','请检查基金和 Node 配置',?)",(job["fund"],timestamp()))
                    con.commit()
        dest=os.getenv("YEDA_REPORT_TO","")
        if not dest:return
        queued=con.execute("""select r.* from reports r join report_jobs j on j.fund=r.fund
            where r.scheduled=1 and r.status='已签发' and r.delivery='' and j.enabled=1
            and j.recipient=? and r.created>=j.changed""",(dest,)).fetchall()
        for row in queued:
            if not con.execute("update reports set delivery='发送中' where id=? and delivery=''",(row["id"],)).rowcount:continue
            con.commit()
            try:
                send(row["title"],row["html"],dest)
                status="成功"
            except Exception:
                status="失败"
            con.execute("update reports set delivery=? where id=?",(status,row["id"]))
            con.execute("insert into runs(kind,subject,status,detail,at) values('季报推送',?,?,?,?)",(row["id"],status,row["title"],timestamp()))
            con.commit()
