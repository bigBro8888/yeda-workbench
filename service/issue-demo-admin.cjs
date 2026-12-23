// Offline bootstrap for the static showcase only. Never publish the generated password file.
const {webcrypto:{subtle},randomBytes}=require('node:crypto');
const fs=require('node:fs'), path=require('node:path');
const b64=bytes=>Buffer.from(bytes).toString('base64url');
async function issue(){
 const target=path.resolve(process.argv[2]), root=path.resolve(__dirname,'..');
 const config=path.join(root,'access-key.js');
 if(target.startsWith(root+path.sep)||fs.existsSync(config))throw Error('请在站点外保存凭据，不可覆盖现有签发密钥');
 const password=randomBytes(15).toString('base64url');
 const keys=await subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const pub=await subtle.exportKey('jwk',keys.publicKey);
 const salt=randomBytes(16),iv=randomBytes(12);
 const material=await subtle.importKey('raw',Buffer.from(password),'PBKDF2',false,['deriveKey']);
 const key=await subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt']);
 const encrypted=await subtle.encrypt({name:'AES-GCM',iv},key,await subtle.exportKey('pkcs8',keys.privateKey));
 const data={pub,salt:b64(salt),iv:b64(iv),box:b64(encrypted)};
 fs.writeFileSync(target,'\ufeff业达投资管理系统 · 公网演示管理员\r\nhttps://bigbro8888.github.io/yeda-workbench/\r\n用户名：admin\r\n密码：'+password+'\r\n\r\n请单独保管，不要转发给客户。点击右上角 admin → 新增访问用户，设置用户名、密码和有效期，复制专属邀请链接发给客户。已发出的链接在到期前仍可使用。请保留管理员浏览器中的邀请记录。\r\n',{flag:'wx'});
 fs.writeFileSync(config,'window.demoIssuer='+JSON.stringify(data)+';\n',{flag:'wx'});
 console.log('已生成管理员凭据并核对文件：',fs.readFileSync(target,'utf8').includes(password));
}
issue().catch(e=>{console.error(e.message);process.exitCode=1});
