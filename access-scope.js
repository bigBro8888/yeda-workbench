// Classic scripts in the visitor workspace share a per-invitation demo archive.
// This namespace prevents accidental cross-account edits on a shared demo device.
const localStorage=(()=>{
 const prefix="yeda.visitor."+window.demoAccess.id+".";
 return {
  getItem:key=>window.localStorage.getItem(prefix+key),
  setItem:(key,value)=>window.localStorage.setItem(prefix+key,value),
  removeItem:key=>window.localStorage.removeItem(prefix+key)
 };
})();
const indexedDB={
 open:(name,...args)=>window.indexedDB.open("yeda.visitor."+window.demoAccess.id+"."+name,...args)
};
