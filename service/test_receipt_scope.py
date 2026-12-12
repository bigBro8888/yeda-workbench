"""Cross-fund same-ID business orders must never share receipts."""
from store import confirm_receipt,Problem
import json,subprocess,os
from pathlib import Path

def check():
    funds=[dict(id=k,基金名称=k) for k in ("A","B")]
    data={"自管基金":funds,"参股基金":[],"settings":{},"notes":{"daily":[]}}
    def add(k,section,field,value):
        data["notes"].setdefault(k,{})[section]=[{"id":"same","状态":"审批通过","投资人名称":k,field:value}]
        data["notes"]["daily"].append(dict(objectId=k,entryId="same",sub=section,person="甲" if k=="A" else "乙",stage="审批通过"))
    add("A","基金分配","本期分配总金额（万元）","0.000001")
    add("B","基金分配","本期分配总金额（万元）","81.35789")
    add("B","缴款通知","本期应缴金额（万元）","82")
    def confirm(k,section,ref,actor):
        return confirm_receipt(data,dict(role="管理员",name=actor),dict(owner=k,entry="same",section=section,reference=ref,date="2026-11-01"))
    def deny(*args):
        try:confirm(*args)
        except Problem:return
        raise AssertionError(args)
    deny("A","基金分配","001","甲")
    confirm("A","基金分配","001","乙")
    deny("A","基金分配","002","乙")
    deny("B","基金分配","001","甲")
    confirm("B","基金分配","002","甲")
    confirm("B","缴款通知","003","甲")
    assert len(data["settings"]["receipts"])==3
    js="""const x=require('./cash-audit.js').reconcile(JSON.parse(require('node:fs').readFileSync(0,'utf8')));
    if(x.net!==642109n||x.rows.length!==3||x.rows.some(r=>r.issues.length||r.history.length!==1))throw Error('reconciliation failed')"""
    subprocess.run([os.getenv("YEDA_NODE","node"),"-e",js],cwd=Path(__file__).resolve().parents[1],input=json.dumps(data).encode(),check=True)
    print("End-to-end receipt isolation and matching with same order ID across two funds and two sections passed")

if __name__=="__main__":check()
