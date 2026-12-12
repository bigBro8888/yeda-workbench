"""SQLite workspace, credentials and auditable workflow transitions."""
import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time
import uuid
from contextlib import closing, contextmanager
from datetime import datetime
from pathlib import Path

ROLES = ("管理员", "经办人", "审批人", "财务", "只读", "范围只读", "授权查阅")
LOCKED = {"审批中", "审批通过"}
WORKFLOW_MODULES = {"自管基金", "参股基金", "直投项目管理"}
APPROVAL_SECTIONS = set("基金立项 尽职调查 风控预审 基金投决 协议签订 国资备案 项目交割 储备项目 项目立项 项目尽调 项目决策 项目出资 部分退出 全部退出 退出决策 退出计划 用印管理 公司三会 委派人员 一般事项 重大风险事项 重要事项决策 缴款通知 注资缴款 基金分配 基金管理费".split())


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def require(condition, message, status=400):
    if not condition:
        raise Problem(status, message)


def timestamp():
    return datetime.now().astimezone().isoformat(timespec="seconds")


def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


@contextmanager
def connect(directory):
    with closing(sqlite3.connect(directory / "workspace.sqlite3", timeout=15)) as conn:
        conn.row_factory = sqlite3.Row
        with conn:
            yield conn


def initialize(directory):
    directory.mkdir(parents=True, exist_ok=True)
    with connect(directory) as con:
        con.execute("pragma journal_mode=wal")
        con.executescript("""
        create table if not exists users(name text primary key, salt blob, digest blob, role text not null);
        create table if not exists report_drafts(account text,scope text,version integer not null,updated text not null,body text not null,primary key(account,scope));
        create table if not exists personal_boards(account text primary key,version integer not null,body text not null);
        create table if not exists reader_grants(id text primary key,account text,target text,body text,unique(account,target));
        create table if not exists reader_versions(account text primary key,version integer);
        create table if not exists feishu_accounts(actor text primary key,app text,tenant text,subject text,created text,unique(app,tenant,subject));
        create table if not exists feishu_pending(state text primary key,browser text,verifier text,actor text,session text,app text,tenant text,expires real);
        create table if not exists sessions(token text primary key, actor text not null, expires integer not null);
        create table if not exists workspace(id integer primary key, rev integer not null, body text not null);
        create table if not exists audit(id integer primary key, actor text, event text, subject text, at text);
        create table if not exists files(id text primary key, owner text, name text, mime text, content blob not null);
        create table if not exists attempts(origin text primary key, since integer, failures integer);
        create table if not exists bot_settings(id integer primary key,destination text,enabled integer,hour integer);
        create table if not exists bot_days(day text,destination text,primary key(day,destination));
        create table if not exists portal_grants(id text primary key,account text,body text);
        create table if not exists fund_flow_access(link text primary key);
        create table if not exists fund_position_access(link text primary key);
        create table if not exists fund_links(
            id text primary key,direction text,peer text,pin text,fund text,name text,remote text,
            source text,first text,last text,active integer,checked text,result text);
        create table if not exists intake_tokens(task text primary key,digest text unique);
        create table if not exists report_batch_items(
            account text not null,batch text not null,fund text not null,config text not null,
            report text not null unique,primary key(account,batch,fund));
        create table if not exists reports(id text primary key,fund text,title text,quarter text,created text,author text,status text,html text,digest text,revision integer,scheduled integer,reviewer text,reviewed text,delivery text default '');
        create table if not exists report_threads(
            id text primary key,report text not null references reports(id),chapter integer not null,
            author text not null,closed integer not null default 0,history text not null);
        create index if not exists report_thread_index on report_threads(report,closed);
        create table if not exists report_reviews(report text primary key,comment text not null);
        create table if not exists portal_receipts(report text,account text,digest text,opened text not null,
            confirmed text not null default '',primary key(report,account,digest));
        create table if not exists report_access(report text,account text,first_at text,last_at text,opens integer,primary key(report,account));
        create table if not exists report_subjects(report text primary key,kind text not null,subject text not null,person text not null,fund_name text not null);
        create unique index if not exists scheduled_period on reports(fund,quarter) where scheduled=1;
        create table if not exists report_plans(id text primary key,fund text,kind text,subject text,fund_name text,person text,day integer,template text,enabled integer,result text,changed text,unique(fund,kind,subject));
        create table if not exists report_plan_runs(plan text,period text,report text,primary key(plan,period));
        create table if not exists report_jobs(fund text primary key,day integer,enabled integer,recipient text,template text,changed text);
        create table if not exists runs(id integer primary key, kind text, subject text, status text, detail text, at text);
        """)
        template = Path(__file__).with_name("schema.json").read_text(encoding="utf8")
        con.execute("insert or ignore into workspace values(1,0,?)", (template,))


def create_account(con, name, password, role):
    require(isinstance(name,str) and 1 <= len(name.strip()) <= 64, "请输入有效的用户名")
    require(isinstance(password,str) and 10 <= len(password) <= 256, "密码长度须为 10 至 256 个字符")
    require(role in ROLES, "请选择有效角色")
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600000)
    try:
        con.execute("insert into users values(?,?,?,?)", (name.strip(), salt, digest, role))
    except sqlite3.IntegrityError:
        raise Problem(409, "该用户名已存在") from None


def authenticate(con, name, password):
    row = con.execute("select * from users where name=?", (name,)).fetchone()
    require(isinstance(password,str) and len(password) <= 256, "用户名或密码有误", 401)
    result = hashlib.pbkdf2_hmac("sha256", password.encode(), row["salt"] if row else bytes(16), 600000)
    require(row and hmac.compare_digest(result,row["digest"]), "用户名或密码有误", 401)


def state(con):
    row = con.execute("select rev,body from workspace where id=1").fetchone()
    return {"revision":row["rev"], "data":json.loads(row["body"])}


def note_rows(data):
    for owner, groups in data["notes"].items():
        if owner == "daily":
            continue
        require(isinstance(groups,dict), "事项结构无效")
        for section, entries in groups.items():
            require(isinstance(entries,list), "事项列表无效")
            seen = set()
            for entry in entries:
                require(isinstance(entry,dict), "无效事项")
                if section == "变更记录":
                    continue
                key = entry.get("id")
                require(isinstance(key,str) and key and key not in seen, "事项编号重复或缺失")
                seen.add(key)
                yield (owner,section,key),entry


def validate_fields(old,new):
    definitions=old["settings"].get("customFields",[])
    require(definitions==new["settings"].get("customFields",[]),"档案字段只能通过专用配置变更",403)
    for kind in ("自管基金","参股基金","直投项目管理"):
        fields={f["key"]:f for f in definitions if f["kind"]==kind}
        previous={r["id"]:r for r in old.get(kind,[])}
        for row in new.get(kind,[]):
            before=previous.get(row["id"],{})
            if before==row:continue
            require(all(not k.startswith("cf_") or k in fields for k in row),"存在未定义的扩展字段")
            validate_values(row,before,fields)

def validate_values(row,before,fields):
    for key,f in fields.items():
        raw=row.get(key,"")
        if not f["active"]:
            require(raw==before.get(key,""),"不可修改已停用的扩展字段",403)
            continue
        require(isinstance(raw,str) and len(raw)<=500 and raw==raw.strip(),"请核对"+f["label"])
        require(raw or not f["required"],"请填写"+f["label"])
        if not raw:continue
        if f["type"]=="单选":require(raw in f["choices"],"无效选项 · "+f["label"])
        if f["type"]=="数值":require(re.fullmatch(r"-?[0-9]{1,14}(\.[0-9]{1,6})?",raw),"数值格式错误 · "+f["label"])
        if f["type"]=="日期":
            try:valid=raw.startswith("20") and datetime.strptime(raw,"%Y-%m-%d").date().isoformat()==raw
            except ValueError:valid=False
            require(valid,"无效日期 · "+f["label"])

def stage_fields(db,module,section):
    return {f["key"]:f for f in db["settings"].get("stageForms",[]) if f["kind"]==module and f["stage"]==section}

def validate_stage_values(row,before,fields):
    require(all(not k.startswith("sf_") or k in fields for k in row),"阶段表单包含未定义字段")
    require(not fields or set(row).issubset(set(fields)|{"id","事项名称","状态","填写人","填写时间","备注"}),"阶段事项存在未配置的字段")
    validate_values(row,before,fields)


def validate_group_capital(data, rows):
    funds={f["id"] for k in ("自管基金","参股基金") for f in data[k]}
    groups={}
    for (owner,section,_),row in rows.items():
        if section!="集团出资权益":continue
        require(owner in funds,"集团出资须关联基金")
        for k in ("组织路径","出资主体","主体编码","登记依据","生效日期"):
            require(isinstance(row.get(k),str) and row[k].strip(),"请填写"+k)
        require(all(x.strip() for x in row["组织路径"].split("/")),"组织路径层级不能为空")
        start,end=row["生效日期"],row.get("失效日期","")
        for s in (start,end):
            require(isinstance(s,str),"出资日期无效")
            if not s:continue
            try:valid=datetime.strptime(s,"%Y-%m-%d").date().isoformat()==s
            except ValueError:valid=False
            require(valid,"出资日期无效")
        require(not end or end>start,"失效日期须晚于生效日期")
        for k in ("集团持有比例（%）","基金权益比例（%）"):
            value=str(row.get(k,""))
            require(re.fullmatch(r"[0-9]{1,3}(\.[0-9]{1,6})?",value) and 0<float(value)<=100,"出资比例无效")
        groups.setdefault(owner,[]).append((start,end,row["主体编码"].strip().upper(),round(float(value)*1000000)))
    for entries in groups.values():
        for date in {e[0] for e in entries}:
            current=[e for e in entries if e[0]<=date and (not e[1] or e[1]>date)]
            require(len(current)==len({e[2] for e in current}),"同一主体出资期间重叠")
            require(sum(e[3] for e in current)<=100000000,"基金权益合计超过 100%")


def checked_save(con, user, old, new):
    require(user["role"] in ("经办人","管理员"), "当前角色无业务编辑权限", 403)
    require(isinstance(new,dict) and old.keys()==new.keys(), "业务模块结构有误")
    for k,v in old.items():
        require(type(new[k]) is type(v), "业务模块类型有误")
        if isinstance(v,list):
            ids=[r.get("id") for r in new[k] if isinstance(r,dict)]
            require(len(ids)==len(new[k]) and all(isinstance(i,str) and i for i in ids) and len(set(ids))==len(ids), "业务记录编号错误")
    validate_fields(old,new)
    require(old["settings"].get("stageForms")==new["settings"].get("stageForms"),"阶段字段须由管理员通过专用表单配置",403)
    require(old["settings"].get("customStages")==new["settings"].get("customStages"),"自定义阶段须通过流程配置修改",403)
    require(old["settings"].get("stageOrders")==new["settings"].get("stageOrders"),"阶段顺序须通过流程配置修改",403)
    require(old["settings"].get("salesRule")==new["settings"].get("salesRule"),"营收规则须通过监测配置变更",403)
    require(old["settings"].get("approvalRoutes",[])==new["settings"].get("approvalRoutes",[]),"审批路径须通过专用配置变更",403)
    require(old["settings"].get("collaboration",[])==new["settings"].get("collaboration",[]),"跟进记录须通过协作流程变更",403)
    require(old["settings"].get("distributions",[])==new["settings"].get("distributions",[]),"分配底稿须由分配测算生成",403)
    require(old["settings"].get("committees",[])==new["settings"].get("committees",[]),"投委会须通过表决流程变更",403)
    require(old["settings"].get("policyResults",[])==new["settings"].get("policyResults",[]),"招商绩效须通过认定流程变更",403)
    require(old["settings"].get("policyClaims",[])==new["settings"].get("policyClaims",[]),"返投认定须通过审核流程变更",403)
    require(old["settings"].get("intakePlans",[])==new["settings"].get("intakePlans",[]),"采集计划须通过报送流程管理",403)
    require(old["settings"].get("intake",[])==new["settings"].get("intake",[]),"报送任务须通过审核流程变更",403)
    require(old["notes"].get("daily",[])==new["notes"].get("daily",[]),"待办须通过审批操作变更",403)
    if user["role"]!="管理员":
        for module in ("基础配置管理","业务流程配置管理","文件分类配置"):
            require(old.get(module)==new.get(module),"仅管理员可修改系统配置",403)
        for key in set(old["settings"])|set(new["settings"]):
            if key not in ("localDialogs","industryMonitor","reportTemplates"):
                require(old["settings"].get(key)==new["settings"].get(key),"仅管理员可修改系统配置",403)
    schedule = new["settings"].get("disclosureSchedule")
    if schedule is not None:
        require(isinstance(schedule, dict) and isinstance(schedule.get("targets"), list), "无效调度配置")
        targets = schedule["targets"]
        require(type(schedule.get("enabled")) is bool and type(schedule.get("email")) is bool, "调度开关无效")
        require(len(targets) <= 30 and (targets or not schedule["enabled"]), "请核对采集目标数量")
        require(isinstance(schedule.get("at"), str) and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", schedule["at"]), "调度时间无效")
        for target in targets:
            require(isinstance(target, dict) and target.get("market") in ("listed", "neeq") and isinstance(target.get("code"), str) and re.fullmatch(r"[0-9]{6}", target["code"]), "采集市场或证券代码无效")
    for key in ("receipts","disclosures","watchFeed"):
        require(old["settings"].get(key)==new["settings"].get(key),"请通过对应业务操作更新记录",403)
    diligence=old["settings"].get("diligence",[])
    require(diligence==new["settings"].get("diligence",[]),"尽调任务须通过专用流程变更",403)
    projects={p["id"] for p in new.get("直投项目管理",[])}
    clauses=old["settings"].get("clauses",[])
    require(clauses==new["settings"].get("clauses",[]),"条款须通过履约流程办理",403)
    for t in clauses:
        require(t["project"] in projects,"已有投资条款的项目不可删除",403)
        if t.get("contract"):
            require(any(r.get("id")==t["contract"] and r.get("合同名称")==t["name"] for r in new["notes"].get(t["project"],{}).get("协议签订",[])),"已有条款的合同不可移除或改名",403)
    removed_projects={p["id"] for p in old.get("直投项目管理",[])}-projects
    require(not any(m["project"] in removed_projects for m in old["settings"].get("committees",[])),"已有投委会记录的项目不可删除",403)
    require(all(t["project"] in projects for t in diligence),"已有尽调任务的项目不可删除",403)
    leads=old["settings"].get("fundraising",[])
    require(leads==new["settings"].get("fundraising",[]),"募资记录只能通过专用流程变更",403)
    for lead in leads:
        require(any(f["id"]==lead["fund"] for f in new.get("自管基金",[])),"已有募资记录的基金不可删除",403)
        if lead["stage"]==4:
            require(any(x["id"]==lead["investor"] for x in new.get("投资人库",[])),"已关联募资记录的投资人不可删除",403)
    prior=dict(note_rows(old))
    following=dict(note_rows(new))
    validate_group_capital(new,following)
    modules={obj["id"]:module for module in WORKFLOW_MODULES for obj in new[module]}
    for key,row in following.items():
        if row!=prior.get(key):
            validate_stage_values(row,prior.get(key,{}),stage_fields(new,modules.get(key[0]),key[1]))
    for key,row in prior.items():
        if row.get("receiptId"):require(row==following.get(key),"核销流水不可直接修改",403)
    for key in prior.keys()|following.keys():
        a,b=prior.get(key,{}),following.get(key,{})
        if a.get("募资来源") or b.get("募资来源"):
            require(all(a.get(k)==b.get(k) for k in ("募资来源","投资人名称","认缴金额（万元）","投资角色")),"已签署认缴记录不可删除或修改签约信息",403)
        if key[1]=="重大风险事项":
            require(a.get("remedy")==b.get("remedy"),"整改记录只能通过风险处置流程变更",403)
            if b and a!=b:
                require(b.get("状态") in ("草稿","已退回") or a.get("状态")==b.get("状态")=="已提交","手工风险须提交审批后处置",403)
        if key[1] in ("文档资料","财务情况","定期报告","基金估值","重大风险事项") and (a.get("任务编号") or b.get("任务编号")):
            require(a==b,"已审核的报送原件与入账记录不能直接修改",403)
        if a.get("分配方案") or b.get("分配方案"):
            require(a==b,"方案生成的收款行不可手动修改",403)
        if b.get("receiptId"):
            require(a == b, "核销流水须由财务确认生成", 403)
        if a.get("状态") in LOCKED or b.get("状态") in LOCKED:
            require(a==b,"审批状态及锁定记录须由审批流程变更",403)
            if a:
                for module in WORKFLOW_MODULES:
                    if any(r["id"]==key[0] for r in old[module]):
                        require(any(r["id"]==key[0] for r in new[module]),"不可移除含已提交事项的业务主体",409)
    return new


AMOUNT_FIELDS={"缴款通知":"本期应缴金额（万元）","基金管理费":"本期应付管理费（万元）","基金分配":"本期分配总金额（万元）","注资缴款":"付款金额（万元）"}

def stage_order(db,module):
    stages=("储备项目 项目立项 项目尽调 项目决策 协议签订 项目出资 部分退出 全部退出" if module=="直投项目管理" else "基金立项 尽职调查 风控预审 基金投决 协议签订 国资备案 项目交割").split()
    return db["settings"].get("stageOrders",{}).get(module,stages)

def route_checks(module,section,body,stages):
    prior=body.get("prior",[])
    docs=body.get("documents",[])
    for items in (prior,docs):
        require(isinstance(items,list) and len(items)<=20 and all(isinstance(v,str) and v.strip()==v and 0<len(v)<=100 for v in items) and len(set(items))==len(items),"前置条件重复或格式无效")
    allowed=stages[:stages.index(section)] if section in stages else stages
    require(all(v in allowed for v in prior),"仅能要求本模块更早的投资阶段")
    advance=body.get("advanceFrom","")
    if advance!="":
        require(module=="直投项目管理" and section in stages and stages.index(section)>0 and stages[stages.index(section)-1]==advance,"自动推进的起点必须是当前阶段的上一环节")
    return dict(prior=prior,documents=docs,advanceFrom=advance)


def check_materials(con,db,owner,route,body):
    data=db["notes"][owner]
    proof=[]
    for stage in route.get("prior",[]):
        approved=next((x for x in data.get(stage,[]) if x.get("状态")=="审批通过"),None)
        require(approved,"尚未通过 · "+stage,409)
        proof.append(dict(stage=stage,entry=approved["id"],name=approved.get("事项名称") or approved.get("合同名称") or stage))
    required=route.get("documents",[])
    chosen=body.get("materials",[])
    require(isinstance(chosen,list) and len(chosen)==len(required) and all(isinstance(k,str) for k in chosen) and len(set(chosen))==len(chosen),"请逐类选择归档材料")
    for category,key in zip(required,chosen):
        doc=next((x for x in data.get("文档资料",[]) if x["id"]==key and x.get("类别")==category),None)
        require(doc and con is not None,"所选材料不属于当前档案或分类",409)
        require(not any(other!=owner and isinstance(group,dict) and any(x.get("id")==key for x in group.get("文档资料",[])) for other,group in db["notes"].items()),"材料同时关联其他档案，请重新上传",409)
        file=con.execute("select name,content from files where id=?",(key,)).fetchone()
        require(file and file["name"]==doc.get("文件名称") and file["content"],"材料原件不可用 · "+category,409)
        proof.append(dict(category=category,file=key,name=file["name"],digest=hashlib.sha256(file["content"]).hexdigest()))
    return proof


def branch_terms(branch):
    return branch.get("terms",[branch])

def branch_number(value):
    from decimal import Decimal
    require(isinstance(value,str) and re.fullmatch(r"-?[0-9]{1,14}(?:\.[0-9]{1,6})?",value),"条件数值须在整数 14 位、小数 6 位以内")
    return Decimal(value)

def branch_spec(db,module,raw,section=None):
    if raw is None:return None
    require(isinstance(raw,dict),"分支条件格式无效")
    priority=raw.get("priority")
    mode=raw.get("mode","all")
    items=branch_terms(raw)
    require(type(priority)==int and 1<=priority<=99 and mode in ("all","any") and isinstance(items,list) and 1<=len(items)<=8,"请核对优先级、组合方式和条件数量")
    choices=["清科行业","运营主体所在地","投资方式","投资轮次","项目经理"] if module=="直投项目管理" else ["基金类型","基金级别","所属公司","所属部门","基金经理"]
    numbers=["拟投资金额","累计出资金额","投前估值","投后估值"] if module=="直投项目管理" else ["基金认缴规模","基金实缴规模","已投资金额","返投目标金额（万元）"]
    terms=[]
    for item in items:
        require(isinstance(item,dict),"条件格式无效")
        key,value,op=item.get("key"),item.get("value"),item.get("op","eq")
        require(isinstance(key,str) and isinstance(value,str) and 0<len(value.strip())<=120,"请核对条件字段和取值")
        custom=next((f for f in db["settings"].get("customFields",[]) if f["kind"]==module and f["key"]==key and f["active"] and f["type"] in ("文本","单选","数值")),None)
        if key.startswith("sf_"):
            field=stage_fields(db,module,section).get(key)
            custom={**field,"label":"本次填报 · "+field["label"]} if field and field["active"] and field["type"] in ("文本","单选","数值") else None
        require(custom or key in choices+numbers+["管理平台","出资主体"],"条件字段不存在或已停用")
        require(not custom or custom["type"]!="单选" or value.strip() in custom["choices"],"条件选项已失效")
        numeric=key in numbers or bool(custom and custom["type"]=="数值")
        require(op in (("eq","gt","gte","lt","lte","range") if numeric else ("eq",)),"条件运算符无效")
        term=dict(key=key,value=value.strip(),op=op,numeric=numeric,label=custom["label"] if custom else key)
        if numeric:
            lo=branch_number(term["value"])
            if op=="range":
                upper=item.get("upper")
                require(branch_number(upper)>=lo,"区间上限不能小于下限")
                term["upper"]=upper
        require(not any(t["key"]==key for t in terms),"同一分支内字段不可重复，请使用区间条件")
        terms.append(term)
    return dict(terms=terms,mode=mode if len(terms)>1 else "all",priority=priority)

def branch_conflict(first,second):
    if not first or not second:return not first and not second
    def signature(b):
        def fmt(t,k):
            v=t.get(k)
            return branch_number(v) if v is not None and t.get("numeric") else v
        return b.get("mode","all"),sorted((t["key"],t.get("op","eq"),fmt(t,"value"),fmt(t,"upper")) for t in branch_terms(b))
    if signature(first)==signature(second):return True
    left,right=branch_terms(first),branch_terms(second)
    if len(left)==len(right)==1 and left[0]["key"]==right[0]["key"] and left[0].get("op","eq")==right[0].get("op","eq")=="eq":return False
    return first["priority"]==second["priority"]

def branch_value(subject,key):
    value=subject.get(key)
    return "" if value is None else str(value).strip()

def branch_matches(cond,subject,observed,row=None):
    results=[]
    missing=[]
    for t in cond["terms"]:
        key=t["key"]
        value=branch_value((row or {}) if key.startswith("sf_") else subject,key)
        observed[key]=dict(label=t["label"],value=value)
        if not value:
            missing.append(t["label"])
            continue
        if t["numeric"]:
            v,n=branch_number(value),branch_number(t["value"])
            results.append(n<=v<=branch_number(t["upper"]) if t["op"]=="range" else
                           {"eq":v==n,"gt":v>n,"gte":v>=n,"lt":v<n,"lte":v<=n}[t["op"]])
        else:results.append(value==t["value"])
    if cond["mode"]=="any" and any(results):return True
    if cond["mode"]=="all" and not all(results):return False
    require(not missing,"请先补录条件字段 · "+"、".join(missing),409)
    return cond["mode"]=="all"

RESERVED_STAGES=APPROVAL_SECTIONS|set("基本信息 投资流程 项目概况 日常管理 运营管理 投资人管理 基金投资情况 退出管理 企业概况 投后管理 公司治理 权益管理 投资协议 投资退出 投后会议 后续融资情况 项目估值 项目回收款 资金流水 财务情况 协议执行情况 定期报告 基金业绩 已投子基金信息 风险信息 基金会议 现金流 基金估值 集团出资权益 项目持仓估值 已投项目信息 文档资料 变更记录 项目跟进 已终止 未填写 daily constructor prototype toString valueOf hasOwnProperty toLocaleString isPrototypeOf propertyIsEnumerable".split())

def change_stage(db,body,rules):
    module=body.get("module")
    name=body.get("name")
    require(isinstance(module,str) and module in WORKFLOW_MODULES,"模块无效")
    require(isinstance(name,str) and re.fullmatch(r"[一-鿿A-Za-z][一-鿿A-Za-z0-9（）()·-]{1,23}",name) and name not in RESERVED_STAGES,"请填写 2 至 24 字且不与系统业务重名的阶段名称")
    settings=db["settings"]
    saved=settings.get("customStages",{}).get(module,[])
    stages=stage_order(db,module)[:]
    owners=db[module]
    require(not any(db["notes"].get(x["id"],{}).get(name) or name in (x.get("项目状态"),x.get("终止前状态")) for x in owners),"阶段已有事项或项目引用，不可变更",409)
    require(not any(t.get("module")==module and (t.get("sub")==name or name in t.get("route",{}).get("prior",[]) or t.get("route",{}).get("advanceFrom")==name) for t in db["notes"].get("daily",[])),"阶段已有审批历史，不可变更",409)
    if body["action"]=="addStage":
        after=body.get("after")
        phase=body.get("phase")
        require(phase in (("投前","在管投后") if module=="直投项目管理" else ("基金",)),"请选择阶段归属")
        require(len(saved)<20 and name not in stages,"阶段重复或超过 20 个自定义阶段")
        require(after=="" or after in stages,"插入位置已变化")
        stages.insert(stages.index(after)+1 if after else 0,name)
        updated=saved+[dict(name=name,phase=phase)]
    else:
        require(not stage_fields(db,module,name),"阶段已有表单配置，不能移除",409)
        require(any(t["name"]==name for t in saved),"仅可移除未使用的自定义阶段")
        require(not any(r["module"]==module and (r["section"]==name or name in r.get("prior",[]) or r.get("advanceFrom")==name) for r in rules),"阶段已被审批路径引用",409)
        stages.remove(name)
        updated=[t for t in saved if t["name"]!=name]
    for r in rules:
        if r["enabled"] and r["module"]==module:route_checks(module,r["section"],r,stages)
    settings.setdefault("stageOrders",{})[module]=stages
    settings.setdefault("customStages",{})[module]=updated
    return dict(section=module,id=name)

def configure_route(con,db,user,body):
    from decimal import Decimal
    require(user["role"]=="管理员","仅管理员可设置审批路径",403)
    rules=db["settings"].setdefault("approvalRoutes",[])
    if body.get("action") in ("addStage","removeStage"):return change_stage(db,body,rules)
    if body.get("action")=="order":
        module=body.get("module")
        require(isinstance(module,str) and module in WORKFLOW_MODULES,"无效模块")
        order=body.get("order")
        require(isinstance(order,list) and all(isinstance(x,str) for x in order) and sorted(order)==sorted(stage_order(db,module)),"请保留全部阶段且不得重复")
        for r in rules:
            if r["module"]==module and r["enabled"]:
                route_checks(module,r["section"],r,order)
        db["settings"].setdefault("stageOrders",{})[module]=order[:]
        return dict(section=module,id=" → ".join(order))
    ident=body.get("id")
    old=next((x for x in rules if x["id"]==ident),None)
    require(not ident or old,"审批路径不存在",409)
    if body.get("action")=="toggle":
        require(old and type(body.get("enabled")) is bool,"无效路径或开关")
        if body["enabled"]:
            route_checks(old["module"],old["section"],old,stage_order(db,old["module"]))
            old["branch"]=branch_spec(db,old["module"],old.get("branch"),old["section"])
        old["enabled"]=body["enabled"]
        return old
    require(body.get("action")=="save","无效路径操作")
    module,section=body["module"],body["section"]
    require(module in WORKFLOW_MODULES and (section in APPROVAL_SECTIONS or section in stage_order(db,module)),"业务类型无效")
    threshold=body.get("minimum","0")
    require(isinstance(threshold,str) and re.fullmatch(r"[0-9]{1,12}(?:\.[0-9]{1,6})?",threshold),"金额下限格式无效")
    require(section in AMOUNT_FIELDS or Decimal(threshold)==0,"此业务无法按金额分级")
    branch=branch_spec(db,module,body.get("branch"),section)
    require(not any(x is not old and x["module"]==module and x["section"]==section and Decimal(x["minimum"])==Decimal(threshold) and branch_conflict(x.get("branch"),branch) for x in rules),"同档条件重复或不同字段优先级相同，请调整路径")
    nodes=body["nodes"]
    require(isinstance(nodes,list) and 1<=len(nodes)<=6,"请选择 1 至 6 级审批")
    eligible={r["name"] for r in con.execute("select name from users where role in ('管理员','审批人')")}
    clean=[]
    for node in nodes:
        require(isinstance(node,dict) and node.get("mode") in ("all","any"),"请选择会签或或签")
        names=node.get("members")
        require(isinstance(names,list) and 1<=len(names)<=30 and all(isinstance(n,str) and n in eligible for n in names) and len(set(names))==len(names),"请选择有效审批成员")
        clean.append(dict(mode=node["mode"],members=names))
    row=dict(id=ident or uuid.uuid4().hex,module=module,section=section,minimum=threshold,nodes=clean,enabled=True,branch=branch,**route_checks(module,section,body,stage_order(db,module)))
    if old:old.update(row)
    else:rules.append(row)
    return row

def match_route(db,module,section,row,actor,subject=None):
    from decimal import Decimal, InvalidOperation
    rules=[r for r in db["settings"].get("approvalRoutes",[]) if r["enabled"] and r["module"]==module and r["section"]==section]
    if not rules:return None
    amount=Decimal(0)
    if section in AMOUNT_FIELDS and any(Decimal(r["minimum"])>0 for r in rules):
        try:amount=Decimal(str(row.get(AMOUNT_FIELDS[section])))
        except InvalidOperation:raise Problem(400,"请先填写审批金额") from None
        require(amount.is_finite() and 0<amount<Decimal("1e15"),"请填写有效的审批金额")
    observed={}
    selected=None
    eligible=[r for r in rules if Decimal(r["minimum"])<=amount]
    for r in sorted(eligible,key=lambda x:(Decimal(x["minimum"]),(x.get("branch") or {}).get("priority",0)),reverse=True):
        cond=branch_spec(db,module,r.get("branch"),section)
        if cond and not branch_matches(cond,subject or {},observed,row):continue
        selected=r
        break
    if not selected and observed:
        raise Problem(409,"未命中条件，请管理员配置适用分支或通用路径")
    if not selected:return None
    route=json.loads(encoded(selected))
    if observed:
        route["observed"]=observed
        route["branch"]=branch_spec(db,module,selected.get("branch"),section)
    for node in route["nodes"]:
        if actor in node["members"]:
            require(node["mode"]=="any" and len(node["members"])>1,"审批路径与提交人冲突，请管理员调整审批人",409)
            node["members"].remove(actor)
    return route

def decide(task,actor,body):
    route=task.get("route")
    comment=body.get("comment","")
    require(isinstance(comment,str) and len(comment)<=1000,"审批意见过长")
    require(not route or body["action"]!="reject" or comment.strip(),"请填写退回原因")
    pos=task.get("node",0)
    votes=task.setdefault("votes",[])
    if route:
        node=route["nodes"][pos]
        require(actor in node["members"],"非当前节点审批人",403)
        require(not any(v["node"]==pos and v["actor"]==actor for v in votes),"本节点已处理",409)
    votes.append(dict(node=pos,actor=actor,action=body["action"],comment=comment.strip(),date=timestamp()))
    if route and body["action"]=="approve":
        if node["mode"]=="all" and len([v for v in votes if v["node"]==pos])<len(node["members"]):return
        if pos+1<len(route["nodes"]):
            task["node"]=pos+1
            return
    task.update(stage="审批通过" if body["action"]=="approve" else "已退回",type="我的已办",reviewer=actor,reviewedAt=timestamp())

def workflow(db, user, body, con=None):
    daily=db["notes"].setdefault("daily",[])
    actor=user["name"]
    if body["action"]=="submit":
        module,owner,section=body["module"],body["owner"],body["section"]
        require(user["role"] in ("经办人","管理员"),"当前角色无提交权限",403)
        require(module in WORKFLOW_MODULES and (section in APPROVAL_SECTIONS or section in stage_order(db,module)) and any(r["id"]==owner for r in db[module]),"无效业务对象")
        entries=db["notes"].get(owner,{}).get(section,[])
        row=next((r for r in entries if r["id"]==body["entry"]),None)
        legacy=section=="重大风险事项" and row and row.get("状态")=="已提交"
        require(row and (legacy or row.get("状态") in ("草稿","已退回")),"该事项不可重复提交",409)
        if legacy:
            require(not any(t.get("objectId")==owner and t.get("sub")==section and t.get("entryId")==row["id"] and t.get("type")=="我的待办" for t in daily),"已有待办，不可重复提交",409)
        if section=="重大风险事项":
            require(module=="直投项目管理" and all(isinstance(row.get(k),str) and row[k].strip() for k in ("风险内容","风险级别","发生日期")),"请补齐项目风险内容、级别与发生日期")
            from datetime import date
            try:date.fromisoformat(row["发生日期"])
            except ValueError:raise Problem(400,"风险发生日期无效") from None
        task={"id":uuid.uuid4().hex,"objectId":owner,"sub":section,"module":module,"entryId":row["id"],"person":actor,
              "name":next((row[k] for k in ("事项名称","风险内容","合同名称","用印事项名称") if row.get(k)),section),"date":timestamp(),"type":"我的待办","stage":"审批中"}
        subject=next(r for r in db[module] if r["id"]==owner)
        task["subject"]=subject.get("基金名称") or subject.get("项目名称") or owner
        schema=stage_fields(db,module,section)
        validate_stage_values(row,row,schema)
        task["submitted"]={schema[k]["label"] if k in schema else k:v for k,v in row.items()
                           if k not in ("id","状态") and isinstance(v,(str,int,float)) and (k not in schema or schema[k]["active"])}
        scope="直投项目" if module=="直投项目管理" else module
        route=match_route(db,module,section,row,actor,subject)
        if route:
            if route.get("advanceFrom"):
                require(subject.get("项目状态")==route["advanceFrom"],"当前项目阶段须为"+route["advanceFrom"],409)
            proof=check_materials(con,db,owner,route,body)
            task.update(route=route,node=0,votes=[],proof=proof)
        elif db["settings"].get(scope+"开启审批流程")=="否":
            task.update(type="我的已办",stage="审批通过",reviewer="系统（免审批）")
        daily.insert(0,task)
    else:
        require(user["role"] in ("审批人","管理员"),"当前角色无审批权限",403)
        task=next((t for t in daily if t["id"]==body["task"] and t["type"]=="我的待办"),None)
        require(task,"该待办已处理或不存在",409)
        require(task["person"]!=actor,"提交人不能审批自己的申请",403)
        entries=db["notes"][task["objectId"]][task["sub"]]
        row=next((r for r in entries if r["id"]==task["entryId"]),None)
        require(row and row.get("状态")=="审批中","事项状态已变更",409)
        if body["action"]=="approve":
            if task.get("route",{}).get("observed"):
                subject=next((r for r in db[task["module"]] if r["id"]==task["objectId"]),{})
                for field,snapshot in task["route"]["observed"].items():
                    require(branch_value(row if field.startswith("sf_") else subject,field)==snapshot["value"],"审批条件已变化，请退回重新提交 · "+snapshot["label"],409)
            for proof in task.get("proof",[]):
                if "file" not in proof:continue
                content=con.execute("select content from files where id=?",(proof["file"],)).fetchone() if con else None
                require(content and hashlib.sha256(content[0]).hexdigest()==proof["digest"],"提交时的原件缺失或已变化，请退回核对",409)
        decide(task,actor,body)
        previous=task.get("route",{}).get("advanceFrom")
        if previous and task["stage"]=="审批通过":
            project=next((p for p in db["直投项目管理"] if p["id"]==task["objectId"]),None)
            order=stage_order(db,"直投项目管理")
            target=task["sub"]
            if project and project.get("项目状态")==previous and order.index(previous)+1==order.index(target):
                project["项目状态"]=target
                task["advanceResult"]=previous+" → "+target
            else:
                task["advanceResult"]="阶段或流程已变，未自动推进，请核对"
    row["状态"]=task["stage"]
    db["notes"][task["objectId"]].setdefault("变更记录",[]).insert(0,{"操作":task["name"]+" · "+task["stage"]+(" · "+task["advanceResult"] if task.get("advanceResult") else ""),"填写人":actor,"填写时间":timestamp()})
    return task


def confirm_receipt(db,user,body):
    from datetime import date
    from decimal import Decimal, InvalidOperation
    require(user["role"] in ("财务","管理员"),"请由财务人员登记回单",403)
    rules={"缴款通知":("收款","本期应缴金额（万元）"),"基金管理费":("付款","本期应付管理费（万元）"),"基金分配":("付款","本期分配总金额（万元）"),"注资缴款":("付款","付款金额（万元）")}
    owner,section=body["owner"],body["section"]
    require(section in rules and any(f["id"]==owner for m in ("自管基金","参股基金") for f in db[m]),"无效资金事项")
    row=next((n for n in db["notes"].get(owner,{}).get(section,[]) if n.get("id")==body["entry"]),None)
    require(row and row.get("状态")=="审批通过","该事项须先通过审批",409)
    require(not any(j.get("objectId")==owner and j.get("sub")==section and j.get("entryId")==row["id"] and j.get("person")==user["name"] for j in db["notes"].get("daily",[])),"经办人与财务确认人须为不同成员",403)
    direction,field=rules[section]
    try:amount=Decimal(str(row.get(field)))
    except InvalidOperation:raise Problem(400,"审批事项缺少有效金额") from None
    require(amount.is_finite() and 0<amount<Decimal("1e15") and amount==amount.quantize(Decimal("0.000001")),"审批金额须为正数且精确到分")
    bank_ref=body["reference"].strip()
    require(1<=len(bank_ref)<=100,"请填写回单编号")
    date.fromisoformat(body["date"])
    receipts=db["settings"].setdefault("receipts",[])
    require(not any((r["owner"],r["section"],r["entry"])==(owner,section,row["id"]) or r["reference"]==bank_ref for r in receipts),"事项或回单已登记",409)
    receipt={"id":uuid.uuid4().hex,"owner":owner,"section":section,"entry":row["id"],"amount":str(amount),"date":body["date"],"direction":direction,"reference":bank_ref,"actor":user["name"],"at":timestamp()}
    receipts.append(receipt)
    db["notes"][owner].setdefault("现金流",[]).insert(0,{"id":receipt["id"],"发生时间":receipt["date"],"类型":direction,"发生金额（万元）":str(amount),"往来单位":row.get("投资人名称") or row.get("投资人") or row.get("出资主体"),"业务类型":section,"分配方案":row.get("分配方案"),"投资人编号":row.get("投资人编号"),"备注":"回单 "+bank_ref,"receiptId":receipt["id"]})
    return receipt


def commit(con, data, actor, event, subject):
    con.execute("update workspace set rev=rev+1,body=? where id=1",(encoded(data),))
    con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(actor,event,subject,timestamp()))
