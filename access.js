// Static showcase only. Team sessions are handled by service/server.py.
(async function(){
 "use strict";
 const issuer=window.demoIssuer,store=window.localStorage,tab=window.sessionStorage;
 const prefix="yeda.access."+issuer.pub.x+".",session=prefix+"session",ledger=prefix+"users";
 const enc=new TextEncoder(),dec=new TextDecoder(),curve={name:"ECDSA",namedCurve:"P-256"};
 const algorithm={name:"ECDSA",hash:"SHA-256"},rand=n=>crypto.getRandomValues(new Uint8Array(n));
 const encode=data=>btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
 const decode=s=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
 const pub=await crypto.subtle.importKey("jwk",issuer.pub,curve,false,["verify"]);
 const hour=3600000,admin="admin";
 const read=(storage,key,fallback)=>{try{return JSON.parse(storage.getItem(key))??fallback}catch{return fallback}};
 const users=()=>read(store,ledger,[]);
 const lookup=async name=>prefix+"user."+encode(await crypto.subtle.digest("SHA-256",enc.encode(name)));
 const el=s=>document.querySelector(s),form=el("#access-login"),error=el("#access-error");
 const message=(target,value)=>{target.textContent=value};

 let signingKey=null,claim=null,active=null;
 async function derive(password,salt){
  const raw=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},raw,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 }
 async function unlock(password){
  const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(issuer.iv)},await derive(password,decode(issuer.salt)),decode(issuer.box));
  return crypto.subtle.importKey("pkcs8",raw,curve,false,["sign"]);
 }
 async function sign(data,key){
  const bytes=enc.encode(JSON.stringify(data));
  return encode(bytes)+"."+encode(await crypto.subtle.sign(algorithm,key,bytes));
 }
 async function verify(ticket){
  const [raw,signature]=ticket.split(".");
  const bytes=decode(raw);
  if(!await crypto.subtle.verify(algorithm,pub,decode(signature),bytes))throw Error();
  const data=JSON.parse(dec.decode(bytes));
  if(!data.name||!data.id||!Number.isSafeInteger(data.until)||data.admin!==(data.name===admin))throw Error();
  return data;
 }
 async function issue(name,password,id,key){
  const until=253402300799000,salt=rand(16),iv=rand(12);
  const ticket=await sign({name,id,until,admin:false},key);
  const box=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(name)},await derive(password,salt),enc.encode(ticket));
  return {name,id,until,token:[salt,iv,box].map(encode).join(".")};
 }
 async function openInvite(name,password,token){
  const [salt,iv,box]=token.split(".").map(decode);
  const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:enc.encode(name)},await derive(password,salt),box);
  return dec.decode(bytes);
 }
 function logout(){
  tab.removeItem(session);
  tab.removeItem(prefix+"pending");
  document.body.hidden=true;
  history.replaceState(null,"",location.pathname+location.search);
  location.reload();
 }
 function eye(button){
  button.onclick=()=>{
   const input=button.previousElementSibling;
   const show=input.type==="password";
   input.type=show?"text":"password";
   button.setAttribute("aria-label",show?"隐藏密码":"显示密码");
   button.setAttribute("aria-pressed",String(show));
  };
 }
 const eyeHTML=el("#access-eye").outerHTML.replace('id="access-eye"',"");
 const site=new URL("./",location.href).href;
 async function directory(){
  const res=await fetch("demo-users.json?v="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(9000)});
  if(!res.ok)throw Error("目录暂时不可用");
  return res.json();
 }
 // A push precedes the Pages build. Fetch the public directory only,
 // never send names, credentials or cookies to the repository endpoint.
 async function loginDirectory(){
  if(location.hostname!=="bigbro8888.github.io")return {data:await directory(),latest:true};
  const pages=directory().catch(()=>null);
  try{
   const url="https://api.github.com/repos/bigBro8888/yeda-workbench/contents/demo-users.json?ref=main&v="+Date.now();
   const res=await fetch(url,{headers:{Accept:"application/vnd.github.raw+json"},cache:"no-store",
    credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(3200)});
   if(res.ok){
    const data=await res.json();
    if(data&&Object.keys(data).some(key=>/^[\w-]{43}$/.test(key)))return {data,latest:true};
   }
  }catch{}
  return {data:await pages,latest:false};
 }
 async function publish(row){
  const user=(await lookup(row.name)).slice(-43);
  const payload={purpose:"demo-user",user,token:row.token,time:Date.now()};
  const approval=await sign(payload,signingKey);
  const res=await fetch("http://127.0.0.1:18776/account",{
   method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({approval}),
   signal:AbortSignal.timeout(60000)
  });
  if(!res.ok)throw Error();
 }
 function account(){
  const dialog=el("#access-panel");
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const head=title=>'<div class="ac-top"><strong>'+title+'</strong><button type="button" aria-label="关闭" class="ac-x">×</button></div>';
  const close=()=>dialog.querySelector(".ac-x").onclick=()=>dialog.close();
  async function monitor(rows,focusId){
   const result=el("#ac-result");
   const checks=await Promise.all(rows.map(async (row,i)=>({
    row,key:(await lookup(row.name)).slice(-43),label:dialog.querySelector('[data-status="'+i+'"]')
   })));
   const active=()=>dialog.open&&result.isConnected;
   async function poll(){
    if(!active())return;
    const data=await directory().catch(()=>null);
    if(!active())return;
    let waiting=false;
    for(const {row,key,label} of checks){
     if(!row.published&&!data?.[key])continue;
     const current=data?.[key]&&(!row.token||row.token===data[key]);
     const pending=!current&&Date.now()-row.submittedAt<180000;
     waiting||=pending;
     label.textContent=current?"已生效":pending?"正在同步…":!data?"暂时无法核对":"请核对最新设置";
     label.style.color=current?"#188465":"#986011";
     if(focusId&&row.id===focusId)message(result,current?"公网已生效，可以在其他浏览器登录。":
      pending?"保存成功，正在等待公网同步，无需重复保存。":"暂时无法确认公网状态，请稍后重新打开用户管理查看。");
    }
    if(waiting)setTimeout(poll,5000);
   }
   await poll();
  }
  function list(focusId){
   const rows=claim.admin?users():[];
   if(claim.admin&&!rows.some(u=>u.name==="demo"))rows.push({name:"demo",published:true});
   dialog.classList.toggle("ac-small",!claim.admin);
   dialog.innerHTML=head(claim.admin?"用户管理":"我的账号")+
    '<div class="ac-inner"><div class="ac-person"><i>'+escape(Array.from(claim.name)[0])+'</i><div><b>'+escape(claim.name)+'</b><small>'+(claim.admin?"管理员":"访问用户")+'</small></div><button type="button" id="ac-logout">退出登录</button></div>'+
    (claim.admin?'<div class="ac-actions"><b>访问用户 · '+rows.length+'</b><button type="button" class="primary" id="ac-add">＋ 新增用户</button></div>'+
     '<div class="ac-users">'+rows.map((u,i)=>'<div class="ac-row'+(u.id&&u.id===focusId?" ac-current":"")+'"><div><b>'+escape(u.name)+'</b><small data-status="'+i+'">'+(u.published?"正在核对…":"旧账号 · 请重新设置密码")+'</small></div><button type="button" data-edit="'+i+'">'+(u.published?"修改密码":"设置密码")+'</button></div>').join("")+'</div>'+
     '<div class="ac-actions"><b>统一登录地址</b><button id="ac-copy" type="button">复制网址</button></div><div style="overflow-wrap:anywhere;color:#275ed9">'+escape(site)+'</div><div role="status" id="ac-result"></div>':'')+'</div>';
   close();
   el("#ac-logout").onclick=logout;
   if(claim.admin){
    el("#ac-add").onclick=()=>edit(null);
    for(const btn of dialog.querySelectorAll("[data-edit]"))btn.onclick=()=>edit(rows[btn.dataset.edit]);
    el("#ac-copy").onclick=async()=>{
     const result=el("#ac-result");
     try{await navigator.clipboard.writeText(site);message(result,"网址已复制。")}
     catch{result.innerHTML='请手动复制网址<input readonly aria-label="登录网址">';result.lastChild.value=site;result.lastChild.select()}
    };
    if(focusId)message(el("#ac-result"),"正在核对公网状态，无需重复保存。");
   }
   if(!dialog.open)dialog.showModal();
   if(claim.admin)monitor(rows,focusId);
  }
  function edit(existing){
   dialog.innerHTML=head(existing?"设置密码":"新增用户")+
    '<form class="ac-inner" id="ac-editor"><label>用户名<input name="username" autocomplete="off" placeholder="请输入用户名" required></label>'+
    '<label>密码<span class="ac-pass"><input type="password" name="password" autocomplete="new-password" placeholder="请输入密码" required>'+eyeHTML+'</span></label>'+
    (!signingKey?'<label>管理员密码<input type="password" autocomplete="current-password" name="confirm" placeholder="请确认管理员身份" required></label>':'')+
    '<div role="alert"></div><div class="ac-buttons"><button type="button">取消</button><button class="primary">保存</button></div></form>';
   close();
   const f=el("#ac-editor"),user=f.elements.username,status=f.querySelector("[role=alert]");
   eye(f.querySelector(".ac-pass button"));
   f.querySelector(".ac-buttons button").onclick=()=>list();
   if(existing){user.value=existing.name;user.readOnly=true;f.elements.password.focus()}else user.focus();
   f.onsubmit=async e=>{
    e.preventDefault();e.stopPropagation();
    const name=user.value.trim(),password=f.elements.password.value,button=f.querySelector(".primary");
    if(button.disabled)return;
    if(!name||!password)return message(status,"请输入用户名和密码");
    if(name===admin||!existing&&(name==="demo"||users().some(u=>u.name===name)))return message(status,"该用户名已存在");
    button.disabled=true;button.textContent="保存中…";message(status,"");
    try{
     if(!signingKey){
      try{signingKey=await unlock(f.elements.confirm.value)}catch{return message(status,"管理员密码有误")}
     }
     const row=await issue(name,password,existing?.id||crypto.randomUUID(),signingKey);
     if(!f.isConnected||!dialog.open)return;
     await publish(row);
     store.setItem(ledger,JSON.stringify([{...row,published:true,submittedAt:Date.now()},...users().filter(u=>u.name!==name)]));
     if(f.isConnected&&dialog.open)list(row.id);
    }catch{message(status,"保存失败。请在管理员电脑上打开「启动账号管理」，允许浏览器访问本机后重试。")}
    finally{button.disabled=false;button.textContent="保存"}
   };
  }
  list();
 }
 async function start(){
  el("#access-screen").remove();
  const tpl=el("#access-app"),fragment=tpl.content.cloneNode(true);
  const sources=Array.from(fragment.querySelectorAll("script"),node=>{node.remove();return node.getAttribute("src")});
  tpl.replaceWith(fragment);
  const identity=el("#identity");
  const label=document.createElement("span");
  label.textContent=claim.name;
  identity.replaceChildren(label);
  identity.title=claim.admin?"访问用户管理 · 退出登录":"我的账号 · 退出登录";
  identity.removeAttribute("data-a");
  identity.onclick=account;
  document.body.insertAdjacentHTML("beforeend",'<dialog id="access-panel"></dialog><div id="ac-loading" role="status">正在进入工作台…</div>');
  const check=()=>{
   if(Date.now()>=active.until||read(tab,session,{})?.ticket!==active.ticket)logout();
  };
  window.addEventListener("pageshow",check);
  document.addEventListener("visibilitychange",check);
  setTimeout(check,Math.max(0,active.until-Date.now())+50);
  window.demoAccess=Object.freeze({id:claim.id,name:claim.name,admin:claim.admin});
  if(!claim.admin)sources.unshift("access-scope.js?v=1");
  try{
   await Promise.all(sources.map(src=>new Promise((resolve,reject)=>{
    const js=document.createElement("script");
    js.async=false;js.src=src;js.onload=resolve;js.onerror=reject;document.body.append(js);
   })));
   el("#ac-loading").remove();
  }catch{el("#ac-loading").innerHTML='工作台资源加载失败 <button onclick="location.reload()">重新加载</button>'}
 }
 function receive(){
  if(!location.hash.startsWith("#invite="))return false;
  tab.setItem(prefix+"pending",location.hash.slice(8));
  history.replaceState(null,"",location.pathname+location.search);
  tab.removeItem(session);
  return true;
 }
 receive();
 window.addEventListener("hashchange",()=>{if(receive())location.reload()});
 const pending=tab.getItem(prefix+"pending");
 if(pending!==null){
  el("#access-hint").textContent="请使用邀请人提供的用户名和密码登录";
  if(!/^[\w-]{22}\.[\w-]{16}\.[\w-]+$/.test(pending))message(error,"邀请链接不完整，请重新打开完整链接。");
 }else{
  const old=read(tab,session,null);
  if(old?.until>Date.now()){
   try{
    const data=await verify(old.ticket);
    if(data.until>=old.until){claim=data;active=old}
   }catch{}
   if(claim)return start();
  }
  tab.removeItem(session);
  form.elements.username.value=store.getItem(prefix+"remember")||"";
  form.elements.remember.checked=!!form.elements.username.value;
 }
 eye(el("#access-eye"));
 form.onsubmit=async e=>{
  e.preventDefault();
  const name=form.elements.username.value.trim(),password=form.elements.password.value,submit=el("#access-submit");
  if(!name||!password)return message(error,"请输入用户名和密码");
  if(submit.disabled)return;
  submit.disabled=true;submit.textContent="正在验证…";message(error,"");
  try{
   let ticket,token;
   const key=await lookup(name);
   if(name===admin){
    signingKey=await unlock(password);
    ticket=await sign({name,id:"admin",admin:true,until:Date.now()+8*hour},signingKey);
   }else{
    const {data:accounts,latest}=await loginDirectory();
    if(!accounts&&!pending)return message(error,"暂时无法读取账号信息，请稍后重试。");
    const current=accounts?.[key.slice(-43)];
    // Previously issued links still work until the account moves to the shared directory.
    token=current??pending??store.getItem(key)??users().find(u=>u.name===name)?.token;
    const failed=latest?"用户名或密码有误。":"暂未验证通过。若刚新增账号或改过密码，请等管理员确认已生效后重试。";
    if(!token)return message(error,failed);
    try{ticket=await openInvite(name,password,token)}catch{return message(error,failed)}
   }
   const data=await verify(ticket);
   if(data.name!==name)throw Error();
   if(data.until<=Date.now())return message(error,"账号已到期，请联系管理员。");
   if(token)store.setItem(key,token);
   if(form.elements.remember.checked)store.setItem(prefix+"remember",name);else store.removeItem(prefix+"remember");
   active={ticket,until:Math.min(data.until,Date.now()+8*hour)};
   tab.setItem(session,JSON.stringify(active));
   tab.removeItem(prefix+"pending");
   claim=data;
  }catch{message(error,"用户名或密码有误。")}
  finally{submit.disabled=false;submit.textContent="登录"}
  if(claim)await start();
 };
 el("#access-screen").hidden=false;
})().catch(()=>{document.body.innerHTML='<p style="margin:12vh auto;text-align:center">登录组件加载失败，请使用支持本地存储的浏览器通过 HTTPS 打开，或刷新重试。</p>'});
