"""Private quarterly requests. External URLs carry a revocable single-task token in the fragment."""
import intake_files
import hashlib,json,os,secrets,subprocess,uuid
from datetime import date
from pathlib import Path
from store import connect,state,commit,require,Problem,encoded,timestamp

def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()

def colleagues(con):
    return [r["name"] for r in con.execute("select name from users where role not in ('授权查阅','只读','范围只读') order by name")]

def eligible(con,user):
    return [r["name"] for r in con.execute("select name from users where role in ('审批人','管理员') and name<>? order by name",(user["name"],))]

def request(con,user,b):
    con.execute("begin immediate")
    current=state(con)
    data=current["data"]
    tasks=data["settings"].get("intake",[])
    external=user is None
    if external:
        token=b.get("token")
        require(isinstance(token,str) and len(token)==43,"链接无效",403)
        row=con.execute("select task from intake_tokens where digest=?",(digest(token),)).fetchone()
        require(row,"填报链接无效或已撤销",403)
        task=next((t for t in tasks if t["id"]==row["task"]),None)
        require(task and task["status"] in ("待填报","已退回"),"该任务未开放填报",403)
        if b["action"]=="open":
            return {k:task[k] for k in ("name","period","due","kind","reason","values") if k in task}
        require(b["action"]=="submit","无此操作",403)
        b={"action":"submit","id":row["task"],"values":b["values"],"upload":b.get("upload")}
        user={"name":"外部填报 · "+task["name"],"role":"外部填报"}
    else:
        require(b["revision"]==current["revision"],"数据已更新，请刷新后再试",409)
        if b["action"] in ("salesRule","salesTick","comment","cycleCreate","riskAssign","ddCreate","ddAssign","clCreate","convene","resAdd","resAssign"):
            user={**user,"people":colleagues(con)}
        if b["action"]=="convene":
            user={**user,"eligible":eligible(con,user)}
        if b["action"] in ("issue","revoke"):
            require(user["role"] in ("管理员","经办人"),"无授权权限",403)
            task=next((t for t in tasks if t["id"]==b["id"]),None)
            require(task and task["status"] in ("待填报","已退回"),"该任务未开放填报")
            token=secrets.token_urlsafe(32)
            con.execute("delete from intake_tokens where task=?",(task["id"],))
            if b["action"]=="issue":
                con.execute("insert into intake_tokens values(?,?)",(task["id"],digest(token)))
            con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(user["name"],"填报链接 "+b["action"],task["id"],timestamp()))
            con.commit()
            return {"token":token} if b["action"]=="issue" else {"ok":True}
    if b["action"] in ("submit","riskSubmit"):
        b["files"]=intake_files.stage(con,user["name"],b.pop("upload",None))
    result=execute(data,b,user,date.today().isoformat())
    if b["action"] in ("cycleTick","salesTick") and result["data"]==data:
        con.commit()
        return current
    if b["action"] in ("submit","cancel"):
        con.execute("delete from intake_tokens where task=?",(b["id"],))
    category={"riskAssign":"整改分派","riskSubmit":"提交整改","riskReturn":"整改退回","riskApprove":"复核销号","impactFile":"招商绩效","impactTarget":"绩效目标","impactApprove":"绩效复核","impactReject":"绩效复核","cycleCreate":"季度计划","cyclePause":"季度计划","cycleResume":"季度计划","cycleTick":"季度计划","distribution":"分配测算","convene":"投委会","extend":"投委会延期","withdraw":"投委会","vote":"投委会","projectReply":"项目讨论回复","comment":"业务协作","finish":"业务协作","claim":"返投","recognize":"返投","decline":"返投"}.get(b["action"],"报送")
    if b["action"].startswith("cl") and b["action"]!="claim":category="投资条款"
    if b["action"].startswith("res"):category="决议执行"
    if b["action"].startswith("dd"):category="项目尽调"
    if b["action"] in ("fieldSave","fieldToggle"):category="档案字段"
    if b["action"] in ("stageFieldSave","stageFieldToggle"):category="阶段表单"
    if b["action"] in ("salesRule","salesTick"):category="营收监测"
    if b["action"].startswith("raise"):category="募资管理"
    commit(con,result["data"],user["name"],category+" "+b["action"],b.get("id") or b.get("fund") or b.get("project") or b.get("target") or b.get("period") or b.get("name",""))
    con.commit()
    return {"ok":True} if external else state(con)

def execute(data,b,user,day):
    payload=encoded(dict(data=data,body=b,user=user,day=day,id=uuid.uuid4().hex))
    try:
        out=subprocess.run([os.getenv("YEDA_NODE","node"),str(Path(__file__).with_name("intake.cjs"))],
            input=payload.encode(),capture_output=True,check=True,timeout=10,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        result=json.loads(out.stdout)
    except (OSError,subprocess.SubprocessError,ValueError) as e:
        raise Problem(503,"请检查报送服务和 Node.js 环境") from e
    require("data" in result,result.get("error","报送未完成"))
    return result

def sales_tick(directory, today=None):
    day=(today or date.today()).isoformat()
    with connect(directory) as con:
        con.execute("begin immediate")
        data=state(con)["data"]
        if not data["settings"].get("salesRule",{}).get("enabled"):return False
        actor={"name":"营收监测","role":"系统","system":True,"people":colleagues(con)}
        updated=execute(data,{"action":"salesTick"},actor,day)["data"]
        if updated==data:return False
        commit(con,updated,actor["name"],"连续两季营收下降自动交办",day)
        con.commit()
        return True

def tick(directory, today=None):
    day=(today or date.today()).isoformat()
    with connect(directory) as con:
        con.execute("begin immediate")
        data=state(con)["data"]
        settings=data["settings"]
        if not settings.get("intakePlans"):
            return False
        if not any(p["next"] and not p["paused"] for p in settings["intakePlans"]) and not any(
            t.get("schedule") and t["status"] in ("待填报","已退回") for t in settings.get("intake",[])):
            return False
        actor={"name":"报送调度","role":"系统","system":True}
        updated=execute(data,{"action":"cycleTick"},actor,day)["data"]
        if updated==data:
            return False
        commit(con,updated,actor["name"],"定期采集与站内提醒",day)
        con.commit()
        return True
