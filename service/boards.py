"""Private layout preferences. Business data is always read from the workspace."""
import json
import re
from store import encoded,require

def read(con,user):
    require(user["role"] not in ("范围只读","授权查阅"),"无账号看板权限",403)
    row=con.execute("select version,body from personal_boards where account=?",(user["name"],)).fetchone()
    return dict(account=user["name"],version=row[0] if row else 0,boards=json.loads(row[1]) if row else None)

def validate(boards):
    require(isinstance(boards,list) and 1<=len(boards)<=12,"请保留 1 至 12 个看板")
    names=set()
    for board in boards:
        require(isinstance(board,dict) and set(board)=={"name","cards"},"看板配置无效")
        name,items=board["name"],board["cards"]
        require(isinstance(name,str) and name.strip()==name and 1<=len(name)<=24 and name not in names,"看板名称重复或无效")
        names.add(name)
        require(isinstance(items,list) and len(items)<=32,"每个看板最多 32 张图表")
        for card in items:
            require(isinstance(card,dict) and set(card)<={"source","metric","dim","type","title","wide"},"图表只能保存展示配置")
            require(card.get("type") in ("指标卡","汇总表","条形图") and card.get("source") in ("自管基金","参股基金","直投项目管理"),"未知的展示方式或数据来源")
            require(isinstance(card.get("title",""),str) and len(card.get("title",""))<=36 and type(card.get("wide",False)) is bool,"图表标题或宽度无效")
            project=card["source"]=="直投项目管理"
            dims=["管理平台","出资主体"]+(["清科行业","项目状态","投资轮次","项目经理","运营主体所在地","投资方式"] if project else ["基金类型","基金状态","基金经理","基金级别","所属部门","基金管理人"])
            metrics=["档案数"]+(["累计出资金额","拟投资金额","初始投资金额"] if project else ["基金认缴规模","基金实缴规模","已投资金额","实缴率"])
            for field,allowed in (("dim",dims),("metric",metrics)):
                value=card.get(field)
                require(isinstance(value,str) and (value in allowed or re.fullmatch(r"cf_[A-Za-z0-9_-]{1,80}",value)),"图表字段无效")
    require(len(encoded(boards).encode())<=85000,"看板配置过大，请精简图表")

def save(con,user,body):
    require(isinstance(body,dict) and set(body)=={"account","version","boards"} and type(body["version"]) is int,"请提交有效看板版本")
    require(body["account"]==user["name"],"登录账号已变更，请刷新页面",403)
    validate(body["boards"])
    con.execute("begin immediate")
    current=read(con,user)
    require(current["version"]==body["version"],"其他设备已更新看板，本次修改未保存。请关闭编辑窗口并点击同步最新后重试。",409)
    con.execute("insert into personal_boards(account,version,body) values(?,?,?) on conflict(account) do update set version=excluded.version,body=excluded.body",
                (user["name"],body["version"]+1,encoded(body["boards"])))
    con.commit()
    return dict(account=user["name"],version=body["version"]+1,boards=body["boards"])
