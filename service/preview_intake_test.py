"""Short-lived manual browser test of an isolated quarterly upload. No real accounts or files."""
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic
import secrets,base64
from openpyxl import Workbook
from store import initialize,connect,state,commit,create_account
from server import ThreadingHTTPServer,Handler
import intake

class Fixture(Handler):
    def send(self,code,body=b"",mime="application/json; charset=utf-8",extra=None):
        if self.path=="/fill" and code==200:
            fixture=base64.b64encode((self.server.directory/"test-Q3.xlsx").read_bytes())
            body=body.replace(b"</form>",b"""<button type="button" onclick="const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob('"""+fixture+b"""'),c=>c.charCodeAt(0))],'test-Q3.xlsx'));const f=document.getElementById('evidence');f.files=dt.files;f.dispatchEvent(new Event('change'))">Load test-Q3.xlsx</button></form>""")
        return super().send(code,body,mime,extra)

def demo():
    with TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1",0),Fixture) as server:
        folder=Path(tmp)
        initialize(folder)
        server.origin="http://127.0.0.1:"+str(server.server_port)
        server.directory=folder
        server.timeout=1
        book=Workbook()
        sheet=book.active
        sheet.title="季度测试"
        for row in [["2026年第三季度"],["单位：元"],["项目","行次","期初余额","期末余额"],["资产总计",1,3400000,4200000],["负债合计",2,2100000,1500000],["指标","上年同期","本年累计","本季度"],["营业收入",150000,180000,80000],["净利润",10000,-25000,10000]]:
            sheet.append(row)
        path=folder/"test-Q3.xlsx"
        book.save(path)
        with connect(folder) as con:
            create_account(con,"测试管理员",secrets.token_urlsafe(28),"管理员")
            data=state(con)["data"]
            data["直投项目管理"]=[{"id":"p","项目名称":"本机识别测试（临时数据）"}]
            commit(con,data,"test","init","fixture")
            con.commit()
            def call(action,**kwargs):
                return intake.request(con,dict(name="测试管理员",role="管理员"),dict(action=action,revision=state(con)["revision"],**kwargs))
            task=call("create",targets=["p"],period="2026Q3",due="2099-12-31")["data"]["settings"]["intake"][0]
            token=call("issue",id=task["id"])["token"]
            print(server.origin+"/fill#"+token,path,flush=True)
            until=monotonic()+240
            while monotonic()<until:
                server.handle_request()
                result=state(con)["data"]["settings"]["intake"][0]
                if result["status"]=="待审核":
                    assert [float(result["values"][k]) for k in ["总资产","总负债","本年累计营业收入","本年累计净利润"]]==[420,150,18,-2.5]
                    assert con.execute("select content from files where id=?",(result["files"][0]["id"],)).fetchone()[0]==path.read_bytes()
                    print("Verified four submitted values and original XLSX bytes")
                    break
            else: print("Preview expired without submission")
if __name__=="__main__":demo()
