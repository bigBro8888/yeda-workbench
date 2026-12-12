"""Feishu OAuth for pre-existing internal accounts. No token persistence."""
import base64,hashlib,json,os,re,secrets,sqlite3,time
from urllib.parse import urlencode,urlsplit
from urllib.request import Request,build_opener,HTTPRedirectHandler
from store import require,Problem,timestamp

CALLBACK="/auth/feishu/callback"
AUTHORIZE="https://accounts.feishu.cn/open-apis/authen/v1/authorize"
TOKEN="https://open.feishu.cn/open-apis/authen/v2/oauth/token"
PROFILE="https://open.feishu.cn/open-apis/authen/v1/user_info"
def digest(s):return hashlib.sha256(s.encode()).hexdigest()

def config(origin):
    app,secret,tenant=(os.getenv("YEDA_FEISHU_"+k,"").strip() for k in ("APP_ID","APP_SECRET","TENANT_KEY"))
    target=urlsplit(origin)
    if not (app and secret and tenant and target.hostname and not target.username and not target.path and not target.query and not target.fragment):return None
    if target.scheme!="https" and not (target.scheme=="http" and target.hostname=="127.0.0.1"):return None
    return app,secret,tenant,origin+CALLBACK

def internal(user):return bool(user and user["role"] not in ("授权查阅","范围只读"))

def status(con,user,origin):
    cfg=config(origin)
    if not internal(user):return {}
    row=con.execute("select app,tenant from feishu_accounts where actor=?",(user["name"],)).fetchone()
    return dict(enabled=bool(cfg),bound=bool(row),active=bool(cfg and row and row[0]==cfg[0] and row[1]==cfg[2]))

def log(con,name,event):
    con.execute("insert into audit(actor,event,subject,at) values(?,?,?,?)",(name,event,"飞书账号",timestamp()))

def unlink(con,user,session):
    require(internal(user),"该账号不可操作",403)
    name=user["name"]
    require(con.execute("delete from feishu_accounts where actor=?",(name,)).rowcount,"该账号尚未绑定",409)
    con.execute("delete from sessions where actor=? and token<>?",(name,session))
    con.execute("delete from feishu_pending where actor=?",(name,))
    log(con,name,"解除飞书绑定")

def begin(con,origin,user,session):
    cfg=config(origin)
    require(cfg,"飞书登录尚未配置",503)
    app,_,tenant,redirect=cfg
    if user:
        require(internal(user) and not status(con,user,origin)["bound"],"当前账号不能重复绑定",409)
    state=secrets.token_urlsafe(32)
    browser=secrets.token_urlsafe(32)
    verifier=secrets.token_urlsafe(48)
    challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    con.execute("delete from feishu_pending where expires<=?",(time.time(),))
    require(con.execute("select count(*) from feishu_pending").fetchone()[0]<2000,"授权请求过多，请稍后再试",429)
    con.execute("insert into feishu_pending values(?,?,?,?,?,?,?,?)",
                (digest(state),digest(browser),verifier,user["name"] if user else "",session if user else "",app,tenant,time.time()+300))
    return AUTHORIZE+"?"+urlencode(dict(client_id=app,redirect_uri=redirect,response_type="code",state=state,code_challenge=challenge,code_challenge_method="S256")),browser

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def fetch(url,body=None,token=None):
    headers={"Content-Type":"application/json; charset=utf-8"}
    if token:headers["Authorization"]="Bearer "+token
    req=Request(url,data=json.dumps(body).encode() if body else None,headers=headers)
    try:
        with build_opener(NoRedirect()).open(req,timeout=8) as response:
            result=json.loads(response.read(65536))
        require(isinstance(result,dict),"飞书返回数据无效",502)
        return result
    except (OSError,ValueError) as exc:raise Problem(502,"飞书认证服务未响应，请重新发起授权") from exc

def finish(con,origin,user,session,browser,body):
    cfg=config(origin)
    require(cfg,"飞书登录未配置",503)
    app,secret,tenant,redirect=cfg
    state,code=body.get("state"),body.get("code")
    require(isinstance(state,str) and len(state)==43 and len(browser)==43,"请从本机重新发起飞书授权",403)
    con.execute("begin immediate")
    pending=con.execute("select * from feishu_pending where state=? and browser=? and expires>?",(digest(state),digest(browser),time.time())).fetchone()
    require(pending and pending["app"]==app and pending["tenant"]==tenant,"授权请求已过期或无效",403)
    con.execute("delete from feishu_pending where state=?",(digest(state),))
    con.commit()
    binding=bool(pending["actor"])
    if binding:
        require(internal(user) and pending["actor"]==user["name"] and session==pending["session"],"绑定账号已变化，请重新登录",403)
    else:require(not user,"当前浏览器已登录，请先退出",409)
    require(isinstance(code,str) and 0<len(code)<=2048 and not body.get("error"),"未获得飞书授权，请重试",403)
    reply=fetch(TOKEN,dict(grant_type="authorization_code",client_id=app,client_secret=secret,redirect_uri=redirect,code=code,code_verifier=pending["verifier"]))
    token=reply.get("access_token")
    require(reply.get("code",0)==0 and isinstance(token,str) and token,"飞书授权码校验失败",403)
    profile=fetch(PROFILE,token=token)
    data=profile.get("data")
    require(profile.get("code")==0 and isinstance(data,dict) and data.get("tenant_key")==tenant,"飞书身份不属于已配置企业",403)
    ident=data.get("open_id")
    require(isinstance(ident,str) and re.fullmatch(r"ou_[A-Za-z0-9_-]{1,150}",ident),"未获取有效飞书身份",403)
    subject=digest(ident)
    con.execute("begin immediate")
    if binding:
        require(con.execute("select 1 from sessions join users on name=actor where token=? and actor=? and expires>? and role not in ('范围只读','授权查阅')",(session,user["name"],time.time())).fetchone(),"绑定会话已失效",403)
        try:con.execute("insert into feishu_accounts values(?,?,?,?,?)",(user["name"],app,tenant,subject,timestamp()))
        except sqlite3.IntegrityError:raise Problem(409,"账号已存在绑定，请先解除原绑定")
        log(con,user["name"],"绑定飞书登录")
        return None
    row=con.execute("select name,role from feishu_accounts join users on name=actor where app=? and tenant=? and subject=?",(app,tenant,subject)).fetchone()
    require(row and internal(row),"该飞书身份未绑定可登录的团队账号，请先使用密码登录并绑定",403)
    log(con,row["name"],"飞书登录")
    return row["name"]
