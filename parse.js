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
  const shape=w=>{if(isOp(w.t)&&w.c>=20)return true;if(w.n.length<5||!/\d/.test(w.n))return false;const digits=/^\d+$/.test(w.n);
    const row=ws.filter(q=>q!==w&&Math.abs(q.y-w.y)<h*.7),nx=row.filter(q=>q.x0>w.x1).sort((p,q)=>p.x0-q.x0)[0],gap=nx&&/[A-Z]{3}/.test(nx.n)&&nx.x0-w.x1>h*1.8;
    return gap&&(!digits&&/[A-Z]/.test(w.n)&&/^[A-Z0-9]?\d/.test(w.n)||w.c>=20&&row.some(q=>MARK.test(q.t.replace(/[^A-Za-z]/g,''))&&q.x1<=w.x0+3&&w.x0-q.x1<h*4))};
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
parse.merge=(a,b)=>{const out=b.lines.map(l=>({...l})),h=a.h;for(const l of a.lines){const m=out.find(o=>Math.abs(o.y-l.y)<h);if(!m)out.push(l);else{const p=l.desc.toLowerCase(),q=m.desc.toLowerCase();if(p!==q&&(p.includes(q)&&l.q>45||!q.includes(p)&&l.q>m.q+3))m.desc=l.desc;m.pay=m.pay&&l.pay&&m.pay!==l.pay?null:m.pay||l.pay}}
  return{ro:a.ro,lines:out.sort((p,q)=>p.y-q.y),h}};
// ---- Reynolds screen: the Jobs table, read by its column headings ----
const HEAD={DESCRIPTION:3,CWI:3,FLAT:3,HOURS:2,PARTIAL:2,ACTUAL:1,EST:1,TECH:1,STATUS:1,FINISHED:0,REMA:1,REMAI:1,OPER:1,OPERATION:1,INSTRU:1,RO:1,JOB:1,NAME:1,TIME:1,START:1};
// finds the heading row: {k,m} is the line y=kx+m through it, plus where each heading sits
parse.head=raw=>{const ws=prep(raw).map(w=>/^(FIAT|FAT|FLT|FLAI|FL4T)$/.test(w.n)?{...w,n:'FLAT'}:w),hs=ws.filter(w=>HEAD[w.n]&&w.c>=35),d=hs.filter(w=>w.n==='DESCRIPTION'),f=hs.filter(w=>w.n==='FLAT');let best=null;
  for(const a of [...d,...hs.filter(w=>/^(STATUS|OPER|OPERATION|FLAT|CWI)$/.test(w.n))])for(const b of [...f,...hs.filter(w=>/^(PARTIAL|HOURS|CWI|ACTUAL)$/.test(w.n))]){if(b.x0-a.x1<60)continue;const k=(b.y-a.y)/(b.x0-a.x0);if(Math.abs(k)>.2)continue;const h=a.y1-a.y0,on=hs.filter(w=>Math.abs(w.y-(a.y+k*(w.x0-a.x0)))<h*.8),sc=on.reduce((t,w)=>t+HEAD[w.n],0);if(!best||sc>best.sc)best={sc,on}}
  if(!best||best.sc<8||!best.on.some(w=>w.n==='FLAT'||w.n==='CWI')&&!(best.on.some(w=>/^(DESCRIPTION|OPERATION)$/.test(w.n))&&best.on.filter(w=>/^(TECH|NAME|ACTUAL|REMAI?|STATUS|EST)$/.test(w.n)).length>2))return null;
  const on=best.on,n=on.length,mx=on.reduce((t,w)=>t+w.x0,0)/n,my=on.reduce((t,w)=>t+w.y,0)/n,k=on.reduce((t,w)=>t+(w.x0-mx)*(w.y-my),0)/on.reduce((t,w)=>t+(w.x0-mx)**2,0),m=my-k*mx,h=pad(on),row=ws.filter(w=>Math.abs(w.y-(k*w.x0+m))<h*.9).sort((a,b)=>a.x0-b.x0);
  const get=re=>row.find(w=>re.test(w.n)),flat=get(/^FLAT/),hrs=flat&&row.find(w=>/^HOURS?$/.test(w.n)&&w.x0>flat.x0&&w.x0-flat.x1<h*2),desc=get(/^DESCRIP/),est=get(/^EST$/),cwi=get(/^C(W|VV|V|M)[IL1T]?$/)||(est&&{x0:est.x0-h*3.4,x1:est.x0-h*.7}),next=desc&&row.find(w=>w.x0>desc.x1+h*.5);
  return{k,m,h,row,flat:flat&&{x0:flat.x0-h*.3,x1:(hrs?hrs.x1:flat.x1+(flat.x1-flat.x0)*1.9)+h*.5},desc:desc&&{x0:desc.x0-h*.6,x1:Math.max(next?next.x0:0,desc.x1+h*3)},cwi:cwi&&{x0:cwi.x0-h*.35,x1:cwi.x1+h*.2}}};
const WORDS='DRIVEABILITY INSPECTION MAINTENANCE REPLACEMENT TRANSMISSION ALIGNMENT DIAGNOSIS DIAGNOSTIC SERVICE SUSPENSION ELECTRICAL CONDITIONING STEERING BATTERY BEARING FILTER BALANCE COOLANT ROTATION'.split(' ');
const far=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=c}return p[b.length]};
const finish=t=>{const a=t.split(' '),l=a[a.length-1].toUpperCase(),f=l.length>3&&(WORDS.find(w=>w!==l&&w.startsWith(l))||l.length>7&&WORDS.find(w=>[0,1,2].some(n=>far(l,w.slice(0,l.length+n))<=2)));if(f)a[a.length-1]=f;return a.join(' ')};
const sent=t=>t.toLowerCase().replace(/^./,c=>c.toUpperCase());
const dec=w=>{const m=w.t.replace(/[^0-9.,]/g,'').replace(',','.');return/^\d{1,2}\.\d{1,2}$/.test(m)?+m:null};
// where each column sits, from the heading words of a flattened table (Q = row height)
parse.cols=(raw,Q)=>{const ws=raw.map(w=>({...w,n:N(w.t)})).filter(w=>w.n&&w.c>=25).sort((a,b)=>a.x0-b.x0),like=(re,...full)=>ws.filter(w=>re.test(w.n)||full.some(f=>w.n.length>3&&Math.abs(w.n.length-f.length)<3&&far(w.n,f)<=(f.length>6?2:1))).sort((a,b)=>b.c-a.c)[0];
  const desc=like(/^DESCR/,'DESCRIPTION'),flat=like(/^FLAT/,'FLAT'),est=like(/^EST/),name=like(/^NAME$/),op=like(/^OPER/,'OPERATION'),cw=like(/^([CGO0]?(W|VV)[IL1TJ]{1,2}|C(W|VV|V|M))$/)||(est&&{x0:est.x0-Q*2.1,x1:est.x0-Q*.4}),hrs=flat&&(ws.find(w=>/^HOURS?$/.test(w.n)&&w.x0>flat.x1-2&&w.x0-flat.x1<Q)||{x1:flat.x1+(flat.x1-flat.x0)*1.5}),rs=ws.filter(w=>/^R[O0Q][#H8]?$/.test(w.n)).sort((a,b)=>b.c-a.c)[0];
  if(!desc&&!op||!flat&&!cw)return null;const after=c=>ws.find(w=>w.c>=45&&w.x0>c.x1+Q*.25&&w.n.length>1);
  const dn=desc&&after(desc);return{
    desc:desc&&{x0:desc.x0-Q*.3,x1:dn&&dn.x0-desc.x0<Q*7?dn.x0-Q*.2:desc.x1+Q*1.6},op:op&&{x0:op.x0-Q*.3,x1:desc&&desc.x0>op.x0?desc.x0-Q*.35:op.x1+Q*4},
    flat:flat&&{x0:flat.x0-Q*.2,x1:hrs.x1+Q*.12},cwi:cw&&{x0:cw.x0-Q*.3,x1:cw.x1+Q*.15},ro:rs&&{x0:rs.x0-Q*.4,x1:rs.x0+Q*2.6}}};
const VOC='SYNTHETIC MULTIPOINT MULTI-POINT EXPRESS SERVICE BRAKE BRAKES FLUID ROTATE ADDED CHECK NOISE VIDEO ENGINE FILTER CABIN BATTERY LIGHTS COOLANT DRIVEABILIT MOUNT BALANCE RECALL'.split(' ');
// job name from the cell reading, helped by the whole-table reading; finishes words the column cut off
parse.title=(a,b)=>{const words=ws=>ws.slice().sort((p,q)=>p.x0-q.x0).map(w=>({s:W(w.t).replace(/^[-'/]+|[-'/]+$/g,''),c:w.c})).filter(w=>w.s&&(/[A-Za-z]{2}|\d/.test(w.s)||/^[A-Z]$/.test(w.s))),fix=w=>{const u=w.s.toUpperCase(),v=u.length>4&&!VOC.includes(u)&&VOC.find(k=>Math.abs(k.length-u.length)<2&&far(u,k)<=(u.length>7?2:1));return v||u},sc=l=>l.length?l.reduce((t,w)=>t+w.c,0)/l.length:0,A=words(a),B=words(b.filter(w=>w.c>=40)),up=l=>l.map(fix).filter((u,i,a)=>!i||u!==a[i-1]),X=up(A),Y=up(B),t=!X.length||sc(A)<45&&sc(B)>sc(A)+15||Y.length>X.length&&Y.length<5&&X.every((u,i)=>u===Y[i])?Y:X;
  while(t.length&&/^[A-Z]$/.test(t[0]))t.shift();if(!t.length||!/[A-Z]{3}/.test(t.join('')))return'';
  let d=t.join(' ').replace(/\bADDED( S\w*)?$/,'ADDED SECURITY').replace(/\bSYNTHETIC [O0]\w*$/,'SYNTHETIC OIL').replace(/\bSER\w{0,3}$/,'SERVICE').replace(/\bFLU\w?$/,'FLUID').replace(/^[1I]([0-9])?K\b/,'1$1K').replace(/( (?!(AC|O2|RF|LF|RR|LR|OD)$)[A-Z]{1,2})+$/,'');
  return sent(finish(d)).slice(0,60).replace(/\b(\d+)k\b/g,'$1K')};
parse.screen=(raw,H)=>{const h=H.h,ws=prep(raw).map(w=>({...w,v:w.y-(H.k*(w.x0+w.x1)/2+H.m)})),mid=w=>(w.x0+w.x1)/2,dx=H.desc?H.desc.x0:0,rows=[];
  const total=Math.min(...ws.filter(w=>/^(TOTAL|COMPLAINT)$/.test(w.n)&&w.v>h*1.5&&mid(w)<dx+h*8).map(w=>w.v),1e9);
  // a row starts with an operation code, or an RO number and job number, left of the description
  for(const w of ws.filter(w=>w.v>h&&w.v<total-h*.5&&w.x1<dx+h&&w.x1>dx-h*14&&(/^\d{2}[A-Z0-9]{3,}$/.test(w.n)&&/[A-Z]/.test(w.n)||/^\d{6}$/.test(w.n))).sort((a,b)=>a.v-b.v)){const l=rows[rows.length-1];if(l&&w.v-l.v<h*.8){l.n++;continue}rows.push({v:w.v,n:1})}
  const ros=new Map(),vote=(k,c)=>ros.set(k,(ros.get(k)||0)+c),out=[];
  for(const w of ws){const m=w.t.replace(/[^0-9]/g,'');if(/^[^A-Za-z0-9]{0,2}\d{6}[^A-Za-z0-9]{0,2}$/.test(w.t.trim()))vote(m,w.c)}
  for(const R of rows){const cell=ws.filter(w=>Math.abs(w.v-R.v)<h*.75).sort((a,b)=>a.x0-b.x0),op=cell.find(w=>w.x1<dx+h&&w.x1>dx-h*8&&/^\d{2}/.test(w.n)&&/[A-Z]/.test(w.n)),rn=cell.find(w=>/^\d{6}$/.test(w.n)&&w.x1<dx);
    const d=H.desc?cell.filter(w=>w.x0>=H.desc.x0&&w.x0>(op?op.x1-2:0)&&mid(w)<H.desc.x1&&w.c>=40&&/[A-Z]{2}/.test(w.n)).map(w=>W(w.t)).join(' '):'';if(!d&&!op)continue;
    const f=H.flat&&cell.filter(w=>mid(w)>H.flat.x0&&mid(w)<H.flat.x1&&w.c>=40).map(dec).find(x=>x!=null),p=H.cwi&&cell.find(w=>mid(w)>H.cwi.x0&&mid(w)<H.cwi.x1&&/^[CWI]$/.test(w.n)&&w.c>=60);
    out.push({v:R.v,op:op?op.n:'',row:rn?rn.n:'',desc:sent(finish(d||'Job '+op.t)).slice(0,60),hours:f??null,pay:p?{C:'customer',W:'warranty',I:'internal'}[p.n]:null})}
  let note='';const c=ws.find(w=>w.n==='COMPLAINT');if(c&&out.length===1)note=ws.filter(w=>Math.abs(w.v-c.v)<h*1.1&&w.x0>c.x1&&w.c>=70).sort((a,b)=>a.x0-b.x0).map(w=>W(w.t)).join(' ').replace(/^(C\/S|CS|CUSTOMER STATES?)\s+/i,'').toLowerCase();
  return{ros,lines:out,note,h}};
g.parseTicket=parse;if(typeof module!=='undefined')module.exports=parse;
})(typeof self!=='undefined'?self:globalThis);
