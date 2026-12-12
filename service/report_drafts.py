"""Versioned, account-private working notes, separate from signed reports."""
import json,re
from store import require,encoded,state,timestamp
from reporting import KINDS,LP,QUARTERLY,PROJECTS,YEARS,FINANCE,fund_name

def request(con,user,body):
    require(user["role"] in ("管理员","经办人","财务"),"无报告草稿权限",403)
    require(isinstance(body,dict) and body.get("account")==user["name"],"账号已变化，请刷新页面",403)
    action=body.get("action")
    require(action in ("read","save"),"无效的草稿操作")
    scope=body.get("scope")
    require(isinstance(scope,list) and len(scope)==4 and all(isinstance(x,str) and len(x)<=150 for x in scope),"请核对报告范围")
    fund,kind,period,subject=scope
    require(kind in KINDS and kind!=LP,"该报告不支持个人分析稿")
    con.execute("begin immediate" if action=="save" else "begin")
    data=state(con)["data"]
    fund_name(data,fund)
    if kind in PROJECTS:
        require(subject and any(p["id"]==subject for p in data["直投项目管理"]),"未找到项目")
    else:require(not subject,"该报告不按项目保存")
    if kind==QUARTERLY:require(re.fullmatch(r"[0-9]{4} 年 Q[1-4]",period),"季度格式错误")
    elif kind in YEARS:require(re.fullmatch(r"20\d\d",period),"年度格式错误")
    elif kind=="母基金穿透报告":require(not period or re.fullmatch(r"20\d\dQ[1-4]",period),"子基金报送季度错误")
    elif kind not in FINANCE:require(not period,"该报告无需期间")
    key=(user["name"],encoded(scope))
    row=con.execute("select version,updated,body from report_drafts where account=? and scope=?",key).fetchone()
    version=row["version"] if row else 0
    if action=="read":
        return dict(version=version,updated=row["updated"] if row else "",draft=json.loads(row["body"]) if row else None)
    require(type(body.get("version")) is int and body["version"]==version,"另一窗口已保存新版本，请复制当前文字后重新打开撰稿窗口",409)
    draft=body.get("draft")
    require(isinstance(draft,dict) and set(draft)=={"raw","refs"} and isinstance(draft["raw"],str) and len(draft["raw"])<=15000,"分析稿格式或长度无效")
    refs=draft["refs"]
    require(isinstance(refs,dict) and len(refs)<=500,"引用数量超过上限")
    for n,r in refs.items():
        require(re.fullmatch(r"[1-9][0-9]{0,8}",n) and ("〔依据"+n+"〕") in draft["raw"] and isinstance(r,list) and len(r)==3 and all(isinstance(v,str) for v in r),"草稿引用格式无效")
    content=encoded(draft)
    require(len(content.encode())<=240000,"草稿引用原文过长，请精简引用")
    updated=timestamp()
    con.execute("insert into report_drafts(account,scope,version,updated,body) values(?,?,?,?,?) on conflict(account,scope) do update set version=excluded.version,updated=excluded.updated,body=excluded.body",(*key,version+1,updated,content))
    con.commit()
    return dict(version=version+1,updated=updated)
