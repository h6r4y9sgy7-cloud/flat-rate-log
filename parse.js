// Turns words read from a repair order photo into {ro, lines}. It goes by the layout of the dealer form; no AI.
(function(g){
const N=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),W=s=>s.replace(/[^A-Za-z0-9&/'-]/g,'');
const isOp=t=>{const n=t.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g,'');return/^[0-9OQ]{2}[A-Z0-9-]{3,20}$/i.test(n)&&/^\S?[0-9]|^[0-9]/.test(n)&&/[A-Z]{2}|[A-Z][0-9][A-Z]/i.test(n.slice(2))&&!/^\d+(ST|ND|RD|TH|K|MI|MILES?|QT|MM)$/i.test(n)};
const MARK=/^(c[ce]?|w+|vv|I|INT|CP|WAR)$/i;
const pad=ws=>{const hs=ws.filter(w=>w.t.length>2).map(w=>w.y1-w.y0).sort((a,b)=>a-b);return hs[hs.length>>1]||20};
const prep=ws=>ws.filter(w=>/[A-Za-z0-9]/.test(w.t)&&(w.c>=20||/\d/.test(w.t)&&/[a-z]/i.test(w.t)&&N(w.t).length>4)).map(w=>({...w,n:N(w.t),y:(w.y0+w.y1)/2}));
const TOP=/^(SALESPERSON|DISCLAIMER|WARRANTIES|TECHNICIAN|STATE|DELIVERY|EXPIRATION|SIGNATURE|MERCHANTABILITY|SELLER|HEREBY|MECHANICS|VEHICLE|STOCK)$/;
const RIGHT=/^(MILEAGE|QUALITY|INSP|RENTAL|DAYS|FLEET|AMOUNT|VENDOR|APPROVAL|CONTRACT)$/;
function area(ws){
  const h=pad(ws),tops=ws.filter(w=>TOP.test(w.n)).map(w=>w.y),top=tops.length?Math.max(...tops):-1e9;
  // a garbled code still sits after a pay letter, or before a wide gap and a title
  const shape=w=>{if(isOp(w.t)&&w.c>=20)return true;if(w.n.length<5||!/\d/.test(w.n)||!/[A-Z]/.test(w.n)||/^\d+$/.test(w.n))return false;
    const row=ws.filter(q=>q!==w&&Math.abs(q.y-w.y)<h*.7),nx=row.filter(q=>q.x0>w.x1).sort((p,q)=>p.x0-q.x0)[0],gap=nx&&/[A-Z]{3}/.test(nx.n)&&nx.x0-w.x1>h*1.8;
    return gap&&(/^[A-Z0-9]?\d/.test(w.n)||row.some(q=>MARK.test(q.t.replace(/[^A-Za-z]/g,''))&&q.x1<=w.x0+3&&w.x0-q.x1<h*4))};
  const ops=ws.filter(w=>shape(w)&&w.n.length<17&&w.y>top+h*.7).sort((a,b)=>a.y-b.y);
  if(!ops.length)return null;
  const xs=ops.map(o=>o.x0).sort((a,b)=>a-b),mx=xs[xs.length>>1],col=ops.filter(o=>Math.abs(o.x0-mx)<h*8);
  if(!col.length)return null;
  const rs=ws.filter(w=>w.y>top&&w.x0>mx+h*38&&RIGHT.test(w.n)).map(w=>w.x0).sort((a,b)=>a-b);
  return{h,top,mx,col,right:rs.length?rs[0]-h*.2:1e9}}
function parse(raw,zone){
  const ws=prep(raw),h=zone?.h||pad(ws),lines=[];let ar=area(ws);
  if(zone&&ar){ar.right=Math.min(ar.right,zone.x1);ar.h=h}
  if(ar)ar.col.forEach((o,i)=>{const{col,right}=ar;
    if(i&&o.y-col[i-1].y<h*.8)return;
    const nx=col.slice(i+1).find(q=>q.y-o.y>=h*.8),end=nx?nx.y-h*.8:o.y+h*7,row=ws.filter(w=>Math.abs(w.y-o.y)<h*.7&&w.x1<=right);
    let t=join(row.filter(w=>w.x0>o.x1-2&&w.c>=35),h);
    const mk=row.filter(w=>w.x1<=o.x0+3&&o.x0-w.x1<h*4).sort((a,b)=>b.x0-a.x0).map(w=>w.t.replace(/[^A-Za-z]/g,'')).find(s=>MARK.test(s));
    const pay=!mk?null:/^c/i.test(mk)?'customer':/^[wv]/i.test(mk)?'warranty':/^I/.test(mk)?'internal':null;
    const bw=ws.filter(w=>w.y>o.y+h*.7&&w.y<end&&w.x1<=right&&w.x0>o.x0-h*9&&w.c>=50).sort((a,b)=>a.y-b.y),fy=bw[0]?.y,first=join(bw.filter(w=>w.y-fy<h*.6),h),body=bw.flatMap(w=>w.t.split(/[,.]/)).map(W).filter(s=>/[a-z]{3}/i.test(s));
    if(t.length){const l=t[t.length-1].replace(/[^A-Za-z]/g,'').toUpperCase(),f=l.length>3&&body.find(b=>b.length>l.length&&b.length<=l.length+8&&b.toUpperCase().startsWith(l));if(f)t[t.length-1]=f}
    if(t.length<2&&first.length&&first.length<6&&first.join('').length>(t[0]||'').length)t=first;
    let d=t.join(' ').trim();
    if(/M[UO]L.{0,4}P[O0]INT|\bMPI\b/i.test(d)||/MP[I1L]$/.test(o.n))d=/VIDEO/i.test(d+' '+body.join(' '))||/VID/.test(o.n)?'Video multi-point inspection':'Multi-point inspection';
    const vague=d.replace(/[^A-Za-z]/g,'').length<3;
    lines.push({op:o.n,y:o.y,desc:vague?'Job '+o.t.replace(/[^A-Za-z0-9-]/g,''):d.toLowerCase().replace(/^./,c=>c.toUpperCase()).slice(0,60),hours:null,pay,q:vague?0:(o.c+row.reduce((s,w)=>s+w.c,0)/row.length)/2})});
  return{ro:zone?'':ro(ws,h,ar),lines,h}}
// words of one row, gluing pieces that were split mid-word
function join(ws,h){const out=[];let p=null;for(const w of ws.sort((a,b)=>a.x0-b.x0)){const s=W(w.t);if(!s)continue;if(p&&w.x0-p.x1<h*.12)out[out.length-1]+=s;else out.push(s);p=w}
  while(out.length&&out[0].length<2)out.shift();while(out.length&&out[out.length-1].length<2)out.pop();return out}
// RO number: by itself at the foot of the page, inside the barcode number, or in the box; needs two of them, or a foot match
function ro(ws,h,ar){
  const last=ar?ar.col[ar.col.length-1].y:0,foot=ws.find(w=>/^(COPY|FILE|PAGE)$/.test(w.n)&&w.y>last),longs=ws.map(w=>w.t.replace(/[^0-9]/g,'')).filter(s=>s.length>=9&&s.length<=14),c=new Map();
  for(const w of ws){const m=N(w.t);if(!/^\d{5,7}$/.test(m)||ar&&w.y<ar.col[0].y)continue;const s=c.get(m)||0;c.set(m,Math.max(s,foot&&Math.abs(w.y-foot.y)<h*3?3:1))}
  for(const l of longs)for(const n of[6,5,7]){const m=l.slice(-n);if(c.has(m))c.set(m,c.get(m)+3)}
  const up=ws.filter(w=>ar&&w.y<ar.col[0].y).map(w=>N(w.t));
  for(const l of longs){const m=l.slice(-6);if(!c.has(m)&&up.some(u=>u===m||u.length>=4&&m.endsWith(u)&&/^\d+$/.test(u)))c.set(m,3)}
  for(const[m,s]of c)if(up.includes(m))c.set(m,s+2);
  const b=[...c].sort((a,b)=>b[1]-a[1])[0];return b&&b[1]>=3?b[0]:''}
parse.zone=raw=>{const ws=prep(raw),a=area(ws);
  if(!a){const h=pad(ws),t=ws.filter(w=>TOP.test(w.n)).map(w=>w.y);if(!t.length)return null;const top=Math.max(...t),x=ws.map(w=>w.x0).sort((p,q)=>p-q),lo=x[x.length*.03|0],hi=x[x.length*.97|0],rs=ws.filter(w=>w.y>top&&RIGHT.test(w.n)&&w.x0>lo+(hi-lo)*.5).map(w=>w.x0);
    return{h,x0:lo,x1:rs.length?Math.min(...rs)-h*.2:lo+(hi-lo)*.68,y0:top+h,y1:Math.max(...ws.map(w=>w.y))}}
  const y=a.col.map(o=>o.y),x1=a.right<1e9?a.right:a.mx+a.h*52;return{h:a.h,x0:a.mx-a.h*6,x1,y0:Math.max(a.top+a.h,Math.min(...y)-a.h*9),y1:Math.max(...y)+a.h*12}};
// both readings, matched by height on the page; the surer one wins
parse.merge=(a,b)=>{const out=b.lines.map(l=>({...l})),h=a.h;for(const l of a.lines){const m=out.find(o=>Math.abs(o.y-l.y)<h);if(!m)out.push(l);else{if(l.q>m.q+3)m.desc=l.desc;m.pay=m.pay&&l.pay&&m.pay!==l.pay?null:m.pay||l.pay}}
  return{ro:a.ro,lines:out.sort((p,q)=>p.y-q.y),h}};
g.parseTicket=parse;if(typeof module!=='undefined')module.exports=parse;
})(typeof self!=='undefined'?self:globalThis);
