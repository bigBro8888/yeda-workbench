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
 const stamp=ts=>new Date(ts).toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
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
 async function issue(name,password,days,id,key){
  const until=Date.now()+days*24*hour,salt=rand(16),iv=rand(12);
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
 const inviteURL=user=>new URL("./",location.href).href+"#invite="+user.token;
 function account(){
  const dialog=el("#access-panel");
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const head=title=>'<div class="ac-top"><strong>'+title+'</strong><button type="button" aria-label="关闭" class="ac-x">×</button></div>';
  const close=()=>dialog.querySelector(".ac-x").onclick=()=>dialog.close();
  function list(focusId){
   const rows=claim.admin?users():[];
   dialog.classList.toggle("ac-small",!claim.admin);
   dialog.innerHTML=head(claim.admin?"访问用户管理":"我的账号")+
    '<div class="ac-inner"><div class="ac-person"><i>'+escape(Array.from(claim.name)[0])+'</i><div><b>'+escape(claim.name)+'</b><small>'+(claim.admin?"管理员":"访问用户 · 有效至 "+stamp(claim.until))+'</small></div><button type="button" id="ac-logout">退出登录</button></div>'+
    (claim.admin?'<div class="ac-actions"><b>访问用户 · '+rows.length+'</b><button type="button" class="primary" id="ac-add">＋ 新增访问用户</button></div>'+
     (rows.length?'<div class="ac-users">'+rows.map((u,i)=>'<div class="ac-row'+(u.id===focusId?" ac-current":"")+'"><div><b>'+escape(u.name)+'</b><small>'+(u.until>Date.now()?"有效至 ":"已过期 · ")+stamp(u.until)+'</small></div><button type="button" data-copy="'+i+'" '+(u.until>Date.now()?"":"disabled")+'>复制邀请链接</button><button type="button" data-renew="'+i+'">重新签发</button></div>').join("")+'</div>':'<div class="ac-empty">暂未添加访问用户</div>')+
     '<p class="ac-note">邀请记录仅保存在当前浏览器。首次登录请将专属链接和账号密码分别发给客户。已发链接到期前仍然有效。</p><div role="status" id="ac-result"></div>':'')+'</div>';
   close();
   el("#ac-logout").onclick=logout;
   if(claim.admin){
    el("#ac-add").onclick=()=>edit(null);
    for(const btn of dialog.querySelectorAll("[data-renew]"))btn.onclick=()=>edit(rows[btn.dataset.renew]);
    for(const btn of dialog.querySelectorAll("[data-copy]"))btn.onclick=async()=>{
     const link=inviteURL(rows[btn.dataset.copy]),result=el("#ac-result");
     try{await navigator.clipboard.writeText(link);message(result,"邀请链接已复制，请单独告知客户用户名和密码。")}
     catch{result.innerHTML='请手动复制邀请链接<input readonly aria-label="邀请链接">';result.lastChild.value=link;result.lastChild.select()}
    };
    if(focusId)message(el("#ac-result"),"已生成专属邀请，请复制链接。");
   }
   if(!dialog.open)dialog.showModal();
  }
  function edit(existing){
   dialog.innerHTML=head(existing?"重新签发邀请":"新增访问用户")+
    '<form class="ac-inner" id="ac-editor"><label>用户名<input name="username" autocomplete="off" placeholder="输入客户登录名" required></label>'+
    '<label>密码<span class="ac-pass"><input type="password" name="password" autocomplete="new-password" placeholder="设置登录密码" required>'+eyeHTML+'</span></label>'+
    '<label>邀请有效期<select name="duration"><option value="1">1 天</option><option value="7">7 天</option><option value="30" selected>30 天</option><option value="90">90 天</option><option value="365">1 年</option></select></label>'+
    (!signingKey?'<label>管理员密码<input type="password" autocomplete="current-password" name="confirm" placeholder="刷新页面后需要重新验证签发身份" required></label>':'')+
    '<p class="ac-note">'+(existing?"新邀请使用新密码，旧链接及其原密码到期前仍有效。":"请自行留存密码。首次登录须打开专属链接，密码不包含在链接中。")+'</p><div role="alert"></div><div class="ac-buttons"><button type="button">取消</button><button class="primary">生成邀请链接</button></div></form>';
   close();
   const f=el("#ac-editor"),user=f.elements.username,status=f.querySelector("[role=alert]");
   eye(f.querySelector(".ac-pass button"));
   f.querySelector(".ac-buttons button").onclick=()=>list();
   if(existing){user.value=existing.name;user.readOnly=true;f.elements.password.focus()}else user.focus();
   f.onsubmit=async e=>{
    e.preventDefault();e.stopPropagation();
    const name=user.value.trim(),password=f.elements.password.value,button=f.querySelector(".primary");
    if(!name||!password)return message(status,"请输入用户名和密码");
    if(name===admin||users().some(u=>u.name===name&&u.id!==existing?.id))return message(status,"该用户名已存在");
    button.disabled=true;
    try{
     if(!signingKey){
      try{signingKey=await unlock(f.elements.confirm.value)}catch{return message(status,"管理员密码有误")}
     }
     const row=await issue(name,password,Number(f.elements.duration.value),existing?.id||crypto.randomUUID(),signingKey);
     if(!f.isConnected||!dialog.open)return;
     const saved=users().filter(u=>u.id!==row.id);
     if(saved.some(u=>u.name===name))return message(status,"该用户名已存在");
     store.setItem(ledger,JSON.stringify([row,...saved]));
     list(row.id);
    }catch{message(status,"未能保存邀请，请检查浏览器可用存储空间。")}
    finally{button.disabled=false}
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
    token=pending??store.getItem(key)??users().find(u=>u.name===name)?.token;
    if(!token)return message(error,"请核对账号密码，首次登录请打开专属邀请链接。");
    ticket=await openInvite(name,password,token);
   }
   const data=await verify(ticket);
   if(data.name!==name)throw Error();
   if(data.until<=Date.now())return message(error,"邀请已到期，请联系管理员重新签发。");
   if(token)store.setItem(key,token);
   if(form.elements.remember.checked)store.setItem(prefix+"remember",name);else store.removeItem(prefix+"remember");
   active={ticket,until:Math.min(data.until,Date.now()+8*hour)};
   tab.setItem(session,JSON.stringify(active));
   tab.removeItem(prefix+"pending");
   claim=data;
  }catch{message(error,"用户名或密码有误，请核对账号和邀请链接。")}
  finally{submit.disabled=false;submit.textContent="登录"}
  if(claim)await start();
 };
 el("#access-screen").hidden=false;
})().catch(()=>{document.body.innerHTML='<p style="margin:12vh auto;text-align:center">登录组件加载失败，请使用支持本地存储的浏览器通过 HTTPS 打开，或刷新重试。</p>'});
