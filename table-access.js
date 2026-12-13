"use strict";
// Keep table actions accessible without obscuring the data in narrow containers.
(()=>{
 const resize=new ResizeObserver(entries=>{
  for(const {target:t} of entries){
   const box=t.parentElement;
   if(!box?.matches(".tablewrap"))continue;
   const headers=t.tHead?.rows[0]?.cells;
   if(!headers?.length)continue;
   const last=headers[headers.length-1];
   const overflow=box.clientWidth>0&&t.offsetWidth>box.clientWidth+2;
   box.classList.toggle("ir-actions",overflow&&last.textContent.trim()==="操作"&&last.offsetWidth<box.clientWidth*.38);
   if(overflow){
    box.tabIndex=0;
    box.setAttribute("aria-label","横向滚动查看更多列");
   }else{
    box.removeAttribute("tabindex");box.removeAttribute("aria-label");
   }
  }
 });
 const watch=t=>{
  if(t.closest(".qr,.rs-proof"))return;
  resize.observe(t);
  const mobile=t.closest(".qt,.sourcing,.cp-book,.cp-lp,.rt-ledger,.rt-rules")||t.closest(".op,#modal")&&document.querySelector("#view[data-page=经营管理]")&&!t.closest(".op-slide");
  if(mobile)t.classList.add("op-cards");
  if(mobile||t.closest(".ir-versions,#watch-trail")){
   for(const row of t.tBodies[0]?.rows||[]){
    for(const td of row.cells)td.dataset.heading=t.tHead?.rows[0]?.cells[td.cellIndex]?.textContent||"";
   }
  }
 };
 const query=".tablewrap > table";
 new MutationObserver(changes=>{
  for(const c of changes){
   for(const el of c.removedNodes)if(el.nodeType===1){
    if(el.tagName==="TABLE")resize.unobserve(el);
    el.querySelectorAll(query).forEach(t=>resize.unobserve(t));
   }
   for(const el of c.addedNodes)if(el.nodeType===1&&el.isConnected){
    if(el.matches(query))watch(el);
    el.querySelectorAll(query).forEach(watch);
   }
  }
 }).observe(document.body,{childList:true,subtree:true});
 document.querySelectorAll(query).forEach(watch);
})();