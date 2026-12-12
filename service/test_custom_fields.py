"""Exercise field schema mutations, data validation and restricted-seat projections."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import secrets
from store import initialize,connect,state,commit,checked_save,Problem,create_account,encoded
import intake,reader_scope

def deny(call):
    try:call()
    except Problem:return
    raise AssertionError("expected rejection")

def run(folder):
    initialize(folder)
    admin=dict(name="配置管理员",role="管理员")
    owner=dict(name="经办",role="经办人")
    reader=dict(name="部分授权",role="范围只读")
    with connect(folder) as con:
        create_account(con,reader["name"],secrets.token_urlsafe(18),reader["role"])
        d=state(con)["data"]
        d["自管基金"]=[dict(id="f",基金名称="甲基金"),dict(id="g",基金名称="乙基金")]
        commit(con,d,"test","seed","")
        capital=deepcopy(d)
        entry=dict(id="e1",组织路径="集团/甲",主体编码="A",出资主体="甲",登记依据="协议",生效日期="2026-01-01",失效日期="2026-03-01")
        entry.update({"集团持有比例（%）":"60","基金权益比例（%）":"80"})
        rows=capital["notes"]["f"]={"集团出资权益":[entry,dict(entry,id="e2",生效日期="2026-03-01",失效日期="")]}
        checked_save(con,owner,d,capital)
        entry["失效日期"]="2026-03-02"
        deny(lambda:checked_save(con,owner,d,capital))
        entry["主体编码"]="B"
        deny(lambda:checked_save(con,owner,d,capital))
        entry["失效日期"]="2026-02-30"
        deny(lambda:checked_save(con,owner,d,capital))
    def field(user=admin,action="fieldSave",**kw):
        with connect(folder) as con:
            return intake.request(con,user,dict(action=action,revision=state(con)["revision"],**kw))["data"]
    def write(updates):
        with connect(folder) as con:
            d=state(con)["data"]
            new=deepcopy(d)
            new["自管基金"][0].update(updates)
            checked_save(con,owner,d,new)
            commit(con,new,"test","write","")
    def read():
        with connect(folder) as con:return reader_scope.project(con,reader)[0]["data"]
    cfg=dict(label="资金属性",kind="自管基金",type="单选",choices="市级\n未公开资金",required=True)
    deny(lambda:field(owner,**cfg))
    d=field(**cfg)
    key=d["settings"]["customFields"][0]["key"]
    deny(lambda:field(**cfg))
    deny(lambda:write({"基金简称":"甲"}))
    deny(lambda:write({key:"无效"}))
    deny(lambda:write({key:"市级","cf_forged":"伪造"}))
    write({key:"市级"})
    deny(lambda:field(**dict(cfg,key=key,choices="县级")))
    d=field(**dict(cfg,key=key,label="资金级别"))
    assert d["自管基金"][0][key]=="市级"
    keys=[]
    for t in ["数值","日期","文本"]:
        d=field(kind="自管基金",type=t,label="补充"+t,required=False)
        keys.append(d["settings"]["customFields"][-1]["key"])
    deny(lambda:write({keys[0]:"12.1234567"}))
    deny(lambda:write({keys[1]:"2026-02-29"}))
    write({keys[0]:"0",keys[1]:"2024-02-29",keys[2]:"保密条目"})
    with connect(folder) as con:
        d=state(con)["data"]
        bad=deepcopy(d)
        bad["settings"]["customFields"].clear()
        deny(lambda:checked_save(con,admin,d,bad))
        reader_scope.admin(con,admin,dict(user=reader["name"],action="save",target="f",kind="自管基金",revision=state(con)["revision"],version=0,fields={"基本信息":[key]},files=[],reports=[]))
    shown=encoded(read())
    assert "市级" in shown and "资金级别" in shown and "未公开资金" not in shown and "保密条目" not in shown and "补充日期" not in shown
    field(action="fieldToggle",key=key)
    deny(lambda:write({key:""}))
    assert "市级" not in encoded(read())
    d=field(action="fieldToggle",key=key)
    assert d["自管基金"][0][key]=="市级"
    print("Custom fields: roles, validation, rename, archive, hidden options and scoped grants passed")

if __name__=="__main__":
    with TemporaryDirectory() as tmp:run(Path(tmp))
