// Jobs live in this browser only, one entry per RO.
const store={get(k){try{return localStorage.getItem('frl:'+k)}catch{return null}},set(k,v){localStorage.setItem('frl:'+k,v)}};
function openStore(){
  const P='frl:ro:';let cb=null;
  try{localStorage.setItem('frl:test','1');localStorage.removeItem('frl:test')}catch{return null}
  const all=()=>{const o=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(P))try{const v=JSON.parse(localStorage.getItem(k));o.push({id:k.slice(P.length),data:()=>v})}catch{}}return o};
  const tell=()=>{if(cb){const docs=all();cb({docs,empty:!docs.length,metadata:{fromCache:false}})}};
  const ref=id=>({async set(v){try{localStorage.setItem(P+id,JSON.stringify(v))}catch{throw{code:'quota_exceeded'}}tell()},async delete(){localStorage.removeItem(P+id);tell()}});
  addEventListener('storage',e=>{if(!e.key||e.key.startsWith(P))tell()});
  return{doc:p=>ref(p.split('/')[1]),collection:()=>({doc:()=>ref(Date.now().toString(36)+Math.random().toString(36).slice(2,8)),onSnapshot(f){cb=f;tell()}})}}
