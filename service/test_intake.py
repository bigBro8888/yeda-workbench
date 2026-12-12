"""Validate task isolation and approval writes with a temporary workspace."""
import tempfile,secrets
from pathlib import Path
from store import initialize,connect,state,commit,Problem,checked_save,create_account
from copy import deepcopy
import intake

def run():
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)
        initialize(folder)
        with connect(folder) as con:
            d=state(con)["data"]
            d["直投项目管理"].append({"id":"P","项目名称":"甲项目"})
            d["自管基金"].append({"id":"F","基金名称":"乙基金"})
            commit(con,d,"test","init","test")
            con.commit()
        admin={"name":"甲","role":"管理员"}
        audit={"name":"乙","role":"审批人"}
        def send(user,action,**body):
            with connect(folder) as con:
                return intake.request(con,user,dict(action=action,revision=state(con)["revision"],**body))
        def denied(user,action,**body):
            try:send(user,action,**body)
            except Problem:return
            raise AssertionError("must refuse "+action)
        cfg=dict(targets=["P","F"],period="2026Q3",due="2099-12-31")
        denied(audit,"create",**cfg)
        data=send(admin,"create",**cfg)["data"]
        denied(admin,"create",**cfg)
        f,p=data["settings"]["intake"]
        key=p["id"]
        token=send(admin,"issue",id=key)["token"]
        assert send(None,"open",token=token)==dict(name="甲项目",period="2026Q3",due="2099-12-31",kind="企业")
        denied(None,"approve",token=token)
        send(admin,"revoke",id=key)
        denied(None,"open",token=token)
        token=send(admin,"issue",id=key)["token"]
        vals={"本年累计营业收入":30,"本年累计净利润":-1,"总资产":100,"总负债":120}
        import base64
        pdf=lambda label:dict(name=label+".pdf",base64=base64.b64encode(b"%PDF-1.4"+label.encode()).decode())
        denied(None,"submit",token=token,values={},upload=pdf("bad"))
        denied(None,"submit",token=token,values=vals,upload=dict(name="wrong.pdf",base64="YWJj"))
        denied(None,"submit",token=token,values=vals,upload=dict(name="wrong.xlsx",base64="YWJj"))
        with connect(folder) as con:
            assert con.execute("select count(*) from files").fetchone()[0]==0
        assert send(None,"submit",token=token,values=vals,id=f["id"],upload=pdf("initial"),files=[{"id":"fake"}])=={"ok":True}
        denied(None,"open",token=token)
        send(audit,"reject",id=key,reason="核对负债")
        reissue=send(admin,"issue",id=key)["token"]
        view=send(None,"open",token=reissue)
        assert "files" not in view and "submissions" not in view and view["reason"]=="核对负债"
        send(admin,"submit",id=key,values={**vals,"总资产":101,"总负债":121},upload=pdf("corrected"))
        denied(admin,"approve",id=key)
        data=send(audit,"approve",id=key)["data"]
        versions=data["settings"]["intake"][1]["submissions"]
        assert versions[0]["reason"]=="核对负债" and versions[1]["approved"]
        assert versions[0]["values"]["总资产"]!=versions[1]["values"]["总资产"]
        docs=data["notes"]["P"]["文档资料"]
        assert len(docs)==1 and docs[0]["id"]==data["notes"]["P"]["财务情况"][0]["files"][0]["id"]
        with connect(folder) as con:
            for v,label in zip(versions,["initial","corrected"]):
                assert con.execute("select content from files where id=?",(v["files"][0]["id"],)).fetchone()[0]==b"%PDF-1.4"+label.encode()
        assert data["notes"]["P"]["财务情况"][0]["所有者权益"]=="-20"
        assert data["notes"]["P"]["重大风险事项"][0]["风险级别"]=="高"
        denied(audit,"approve",id=key)
        denied(admin,"close",id=key,reason="直接完成")
        with connect(folder) as con:
            create_account(con,"甲",secrets.token_urlsafe(20),"管理员")
        assign=dict(id=key,owner="甲",due="2099-01-01",reason="确认回款，附核验材料")
        denied(admin,"riskAssign",**{**assign,"owner":"外部人员"})
        denied(admin,"riskAssign",**{**assign,"due":"2099-02-30"})
        denied(audit,"riskAssign",**assign)
        data=send(admin,"riskAssign",**assign)["data"]
        forged=deepcopy(data)
        forged["notes"]["P"]["重大风险事项"][0]["状态"]="已整改"
        with connect(folder) as con:
            try:checked_save(con,admin,data,forged)
            except Problem:pass
            else:raise AssertionError("forged risk edit")
        submit=dict(id=key,reason="已收回",evidence="凭证 01",upload=pdf("proof"))
        denied(audit,"riskSubmit",**submit)
        denied(admin,"riskSubmit",**{**submit,"evidence":""})
        data=send(admin,"riskSubmit",**submit)["data"]
        assert data["notes"]["P"]["重大风险事项"][0]["状态"]=="整改待复核"
        denied(admin,"riskApprove",id=key,reason="自审")
        denied(admin,"riskAssign",**assign)
        denied(audit,"riskReturn",id=key,reason="")
        send(audit,"riskReturn",id=key,reason="补充银行回单")
        denied(audit,"riskApprove",id=key,reason="直接通过")
        send(admin,"riskSubmit",id=key,reason="再次核对",evidence="银行回单 02")
        data=send(audit,"riskApprove",id=key,reason="核验通过")["data"]
        denied(audit,"riskApprove",id=key,reason="重复")
        flow=data["settings"]["intake"][1]["remedy"]
        assert flow["status"]=="已销号" and len(flow["events"])==5
        assert flow["events"][1]["files"][0]["id"]==data["notes"]["P"]["文档资料"][0]["id"]
        assert data["notes"]["P"]["重大风险事项"][0]["整改依据"]=="银行回单 02"
        assert data["notes"]["P"]["重大风险事项"][0]["状态"]=="已整改"
        send(admin,"submit",id=f["id"],values={"期末净资产（万元）":700})
        data=send(audit,"approve",id=f["id"])["data"]
        assert data["notes"]["F"]["基金估值"][0]["定期估值季度"]=="2026Q3"
        claim=dict(fund="F",project="P",amount=38,region="开发区",basis="投资协议",evidence="编号01")
        data=send(admin,"claim",**claim)["data"]
        cid=data["settings"]["policyClaims"][0]["id"]
        denied(admin,"claim",**claim)
        denied(admin,"recognize",id=cid,reason="自审")
        data=send(audit,"recognize",id=cid,reason="凭证已核")["data"]
        assert data["settings"]["policyClaims"][0]["status"]=="已认定"
        denied(audit,"recognize",id=cid,reason="重复")
        from datetime import date
        with connect(folder) as con:
            for name in ("乙","丙"):
                create_account(con,name,secrets.token_urlsafe(20),"审批人")
            con.commit()
        comment=dict(kind="直投项目管理",target="P",text="跟进材料",assignee="乙",due="2099-01-01")
        signal=send(admin,"comment",**comment,signal="alert-1")["data"]["settings"]["collaboration"][0]["id"]
        denied(audit,"finish",id=signal,result="绕过复核")
        send(audit,"riskSubmit",id=signal,reason="已核实",evidence="财报附件一")
        denied(audit,"riskApprove",id=signal,reason="自审")
        data=send(admin,"riskApprove",id=signal,reason="通过")["data"]
        assert data["settings"]["collaboration"][0]["closed"]
        denied(admin,"comment",**{**comment,"assignee":"外部账号"})
        data=send(admin,"comment",**comment)["data"]
        note=data["settings"]["collaboration"][0]
        reply=dict(id=note["id"],target="P",text="已收到材料")
        denied(admin,"projectReply",**{**reply,"target":"F"})
        denied(admin,"projectReply",**{**reply,"id":signal})
        denied(admin,"projectReply",**{**reply,"text":" "})
        denied({"name":"丙","role":"审批人"},"projectReply",**reply)
        denied({"name":"乙","role":"范围只读"},"projectReply",**reply)
        data=send(audit,"projectReply",**reply,author="伪造")["data"]
        thread=data["settings"]["collaboration"][0]
        assert thread["replies"][0]["author"]=="乙" and not thread.get("closed")
        denied(admin,"finish",id=note["id"],result="越权")
        data=send(audit,"finish",id=note["id"],result="齐备")["data"]
        assert data["settings"]["collaboration"][0]["result"]=="齐备"
        denied(audit,"finish",id=note["id"],result="不能重复完成")
        meeting=dict(project="P",subject="立项讨论",place="会议室",memo="尽调摘要",date=date.today().isoformat(),values=[90,80,70,60,50],threshold=2,members=["乙","丙"])
        denied(admin,"convene",**{**meeting,"members":["甲","乙"]})
        denied(admin,"convene",**{**meeting,"members":["乙","乙"]})
        data=send(admin,"convene",**meeting)["data"]
        m=data["settings"]["committees"][0]
        assert m["score"]==72 and m["status"]=="表决中"
        denied(admin,"convene",**meeting)
        vote=dict(id=m["id"],choice="同意",comment="已复核")
        denied(admin,"vote",**vote)
        assert send(audit,"vote",**vote)["data"]["settings"]["committees"][0]["status"]=="表决中"
        denied(audit,"vote",**vote)
        data=send({"name":"丙","role":"审批人"},"vote",**vote)["data"]
        assert data["settings"]["committees"][0]["status"]=="已通过"
        denied(admin,"withdraw",id=m["id"],comment="不可撤销")
        from datetime import timedelta
        denied(admin,"convene",deadline="2000-03-01",**meeting)
        pending=send(admin,"convene",deadline=meeting["date"],**meeting)["data"]["settings"]["committees"][0]
        extension=dict(id=pending["id"],deadline=(date.today()+timedelta(days=2)).isoformat(),comment="补充底稿")
        denied(audit,"extend",**extension)
        extended=send(admin,"extend",**extension)["data"]["settings"]["committees"][0]
        assert extended["extensions"][0]["from"]==meeting["date"]
        result=send(audit,"vote",id=pending["id"],choice="回避",comment="关联方")["data"]["settings"]["committees"][0]
        assert result["status"]=="需重议" and not result["votes"] and result["recusals"][0]["actor"]=="乙"
        denied(audit,"vote",id=pending["id"],choice="同意",comment="不得改投")
        from store import workflow,confirm_receipt
        with connect(folder) as con:
            data["notes"]["F"]["认缴/实缴信息"]=[{"id":"L1","投资人名称":"测试 LP","实缴金额（万元）":100}]
            commit(con,data,"test","init LP","test")
            con.commit()
        args=dict(fund="F",reference="分配测试",gp="管理人",proceeds="158",cut="2026-01-01",compound=False,catchUp=True,hurdle=8,carry=20,lots=[dict(lp="L1",amount="100",date="2025-01-01")])
        denied(audit,"distribution",**args)
        data=send(admin,"distribution",**args)["data"]
        denied(admin,"distribution",**args)
        rows=data["notes"]["F"]["基金分配"]
        assert len(rows)==2 and sum(r["本期分配总金额（万元）"] for r in rows)==158
        entry=next(r for r in rows if r["投资人编号"]=="L1")
        forged=deepcopy(data)
        forged["notes"]["F"]["基金分配"][0]["投资人名称"]="他人"
        with connect(folder) as con:
            try:checked_save(con,admin,data,forged)
            except Problem:pass
            else:raise AssertionError("forged recipient")
        task=workflow(data,admin,dict(action="submit",module="自管基金",owner="F",section="基金分配",entry=entry["id"]))
        workflow(data,audit,dict(action="approve",task=task["id"]))
        confirm_receipt(data,{"role":"财务","name":"丁"},dict(owner="F",section="基金分配",entry=entry["id"],reference="TEST",date="2026-01-02"))
        flow=data["notes"]["F"]["现金流"][0]
        assert flow["投资人编号"]=="L1" and flow["往来单位"]=="测试 LP" and float(flow["发生金额（万元）"])==146.4
        forged=deepcopy(data)
        forged["settings"]["intake"]=[]
        with connect(folder) as con:
            try:checked_save(con,admin,data,forged)
            except Problem:pass
            else:raise AssertionError("forged task edit")
        print("Intake batch, scoped tokens, review, duplicate protection, financials, risk closure, claims, committee quorum, collaboration and distribution receipts passed")
if __name__=="__main__":run()
