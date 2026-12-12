"""Exercise the same approval and execution actions as the team service."""
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from copy import deepcopy
import secrets
from store import initialize,connect,state,commit,checked_save,Problem,create_account
import intake,reporting

def deny(fn):
    try:fn()
    except Problem:return
    raise AssertionError("operation should be denied")

def run(folder):
    initialize(folder)
    manager=dict(name="甲",role="管理员")
    owner=dict(name="乙",role="经办人")
    voter=dict(name="丙",role="审批人")
    with connect(folder) as con:
        for u in (manager,owner,voter):
            create_account(con,u["name"],secrets.token_urlsafe(22),u["role"])
        d=state(con)["data"]
        d["自管基金"]=[dict(id="F",基金名称="母基金")]
        d["直投项目管理"]=[dict(id=p,项目名称=p,项目状态="项目决策") for p in ("P","Q")]
        d["notes"]["P"]={"文档资料":[dict(id="proof",文件名称="回执.pdf")]}
        d["notes"]["Q"]={"文档资料":[dict(id="outside",文件名称="其他.pdf")]}
        d["notes"]["F"]={"已投项目信息":[dict(id="pos"+p,关联档案=p,项目名称=p) for p in ("P","Q")]}
        commit(con,d,"test","test","test")
    def act(user,action,**args):
        with connect(folder) as con:
            return intake.request(con,user,dict(action=action,revision=state(con)["revision"],**args))["data"]
    cond=dict(kind="交割事项",owner="乙",due="2099-02-28",title="核实股权登记回执")
    config=dict(project="P",subject="A轮审议",date=date.today().isoformat(),place="会议室",memo="投资审议",members=["丙"],threshold=1,values=[80]*5)
    def start(*conditions):return act(manager,"convene",**config,conditions=conditions)["settings"]["committees"][0]
    deny(lambda:start(cond,cond))
    deny(lambda:start(dict(cond,due="2099-02-29")))
    deny(lambda:start(dict(cond,owner="陌生人")))
    m=start(cond)
    key=dict(id=m["id"],condition=m["conditions"][0]["id"])
    info=dict(comment="已办理登记",basis="登记中心回执",file="proof")
    deny(lambda:act(owner,"resSubmit",**key,**info))
    act(voter,"vote",id=m["id"],choice="不同意",comment="需调整")
    deny(lambda:act(owner,"resSubmit",**key,**info))
    m=start(cond)
    key=dict(id=m["id"],condition=m["conditions"][0]["id"])
    act(voter,"vote",id=m["id"],choice="同意",comment="同意附条件通过")
    deny(lambda:act(owner,"resSubmit",**key,**dict(info,file="outside")))
    act(manager,"resAssign",**key,owner="甲",comment="责任调整")
    deny(lambda:act(owner,"resSubmit",**key,**info))
    def submit():return act(manager,"resSubmit",**key,**info)["settings"]["committees"][0]["execution"][-1]["id"]
    first=submit()
    deny(submit)
    deny(lambda:act(manager,"resAccept",**key,submission=first,comment="自审"))
    act(voter,"resReturn",**key,submission=first,comment="请补充")
    second=submit()
    deny(lambda:act(voter,"resAccept",**key,submission=first,comment="旧版"))
    act(voter,"resAccept",**key,submission=second,comment="已查验回执")
    deny(submit)
    deny(lambda:act(owner,"resAdd",id=m["id"],task=cond,comment="重复"))
    d=act(owner,"resAdd",id=m["id"],task=dict(cond,title="跟进董事备案"),comment="会议纪要补录")
    current=d["settings"]["committees"][0]
    assert current["conditions"]==m["conditions"] and len(current["followups"])==1
    assert len(current["execution"])==5 and d["直投项目管理"][0]["项目状态"]=="项目决策"
    with connect(folder) as con:
        bad=deepcopy(d)
        bad["settings"]["committees"][0]["execution"]=[]
        deny(lambda:checked_save(con,manager,d,bad))
        def report(p):
            rid=reporting.create(con,state(con),dict(kind="投资决策报告",fund="F",subject=p),"甲")
            return con.execute("select html from reports where id=?",(rid,)).fetchone()[0]
        a,b=report("P"),report("Q")
        for text in ("核实股权登记回执","跟进董事备案","已查验回执","已验收","会后补录"):
            assert text in a and text not in b,text
        assert a.count("核实股权登记回执")==1
    print("Resolution: vote outcome, frozen terms, reassign, evidence scope, independent review, stale version and report isolation passed")

if __name__=="__main__":
    with TemporaryDirectory() as tmp:run(Path(tmp))
