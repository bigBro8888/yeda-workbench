"use strict";
const {apply}=require("../intake-core.js");
const request=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
try{
 const {data,body,user,day,id}=request;
 apply(data,body,user,day,id);
 process.stdout.write(JSON.stringify({data}));
}catch(e){process.stdout.write(JSON.stringify({error:e.message}))}
