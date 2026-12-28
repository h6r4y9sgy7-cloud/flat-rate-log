// Reads a ticket photo on the phone itself: straighten, even out the light, read, then read the job area again up close.
(function(){
let ready=null;
const base=new URL('ocr/',document.baseURI).href;
function worker(){return ready||(ready=(async()=>{
  if(!self.Tesseract)await new Promise((y,n)=>{const s=document.createElement('script');s.src=base+'tesseract.min.js';s.onload=y;s.onerror=n;document.head.append(s)});
  return Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false})})().catch(e=>{ready=null;throw e}))}
function canvas(w,h){const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);return c}
// ink on white: each pixel against the average around it
function clean(c,r){
  const x=c.getContext('2d',{willReadFrequently:true}),w=c.width,h=c.height,im=x.getImageData(0,0,w,h),d=im.data,g=new Float32Array(w*h),I=new Float64Array((w+1)*(h+1));
  for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=.35*d[j]+.45*d[j+1]+.2*d[j+2];
  for(let y=0;y<h;y++){let s=0;for(let q=0;q<w;q++){s+=g[y*w+q];I[(y+1)*(w+1)+q+1]=I[y*(w+1)+q+1]+s}}
  for(let y=0;y<h;y++)for(let q=0;q<w;q++){const a=Math.max(0,q-r),b=Math.min(w,q+r+1),t=Math.max(0,y-r),e=Math.min(h,y+r+1),m=(I[e*(w+1)+b]-I[t*(w+1)+b]-I[e*(w+1)+a]+I[t*(w+1)+a])/((b-a)*(e-t));
    const v=Math.max(0,Math.min(255,(g[y*w+q]/(m||1)-.5)/.42*255)),j=(y*w+q)*4;d[j]=d[j+1]=d[j+2]=v}
  x.putImageData(im,0,0);return c}
function draw(src,scale,deg,box){
  const W=src.width*scale,H=src.height*scale,b=box||{x:0,y:0,w:W,h:H},c=canvas(b.w,b.h),x=c.getContext('2d',{willReadFrequently:true});
  x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.translate(W/2-b.x,H/2-b.y);x.rotate(-deg*Math.PI/180);x.drawImage(src,-W/2,-H/2,W,H);return c}
// tilt: the angle at which rows of ink line up best
function tilt(src){
  const s=900/Math.max(src.width,src.height),c=clean(draw(src,s,0),9),w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data,p=[];
  for(let y=0;y<h;y++)for(let x=w*.1|0;x<w*.9;x++)if(d[(y*w+x)*4]<120)p.push(x-w/2,y);
  const score=a=>{const t=Math.tan(a*Math.PI/180),r=new Float32Array(h*2);for(let i=0;i<p.length;i+=2)r[Math.round(p[i+1]-p[i]*t+h/2)]++;let v=0;for(let i=1;i<r.length;i++)v+=(r[i]-r[i-1])**2;return v};
  let best=0,bv=-1;for(let a=-8;a<=8;a+=.5){const v=score(a);if(v>bv)bv=v,best=a}
  for(let a=best-.4,m=best;a<=m+.41;a+=.1){const v=score(a);if(v>bv)bv=v,best=a}
  return best}
async function read(w,c,psm,only=''){await w.setParameters({tessedit_pageseg_mode:psm,user_defined_dpi:'220',tessedit_char_whitelist:only});const{data}=await w.recognize(c);return data.words.map(q=>({t:q.text,c:q.confidence,x0:q.bbox.x0,y0:q.bbox.y0,x1:q.bbox.x1,y1:q.bbox.y1}))}
// Reynolds screen. Find the heading row, flatten the table so every row is level, erase the grid and buttons, then read it cell by cell.
const mid=q=>(q.x0+q.x1)/2,med=a=>a.slice().sort((p,q)=>p-q)[a.length>>1];
// the value in [lo,hi] that makes f(item,value) bunch up tightest
function sharp(items,f,lo,hi,step,bin){let best=0,bv=-1;for(let a=lo;a<=hi+1e-12;a+=step){const v=items.map(q=>f(q,a)).sort((p,q)=>p-q);let t=0;for(let i=0;i<v.length;i++)for(let j=i+1;j<v.length&&v[j]-v[i]<bin;j++)t+=1-(v[j]-v[i])/bin;t-=Math.abs(a)/(hi-lo)*.01;if(t>bv)bv=t,best=a}return best}
// blobs of ink; anything as tall as a row or very long is a grid line or a button, so it is wiped
function wipe(c,row){
  const x=c.getContext('2d',{willReadFrequently:true}),w=c.width,h=c.height,im=x.getImageData(0,0,w,h),d=im.data,seen=new Uint8Array(w*h),st=new Int32Array(w*h),keep=[];
  for(let s0=0;s0<w*h;s0++){if(seen[s0]||d[s0*4]>150)continue;let n=0,e=0,x0=w,x1=0,y0=h,y1=0;st[e++]=s0;seen[s0]=1;
    while(n<e){const p=st[n++],px=p%w,py=p/w|0;if(px<x0)x0=px;if(px>x1)x1=px;if(py<y0)y0=py;if(py>y1)y1=py;
      for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++){const a=px+dx,b=py+dy;if(a<0||b<0||a>=w||b>=h)continue;const q=b*w+a;if(!seen[q]&&d[q*4]<=150){seen[q]=1;st[e++]=q}}}
    const bw=x1-x0+1,bh=y1-y0+1;
    if(bh>row*.72||bw>row*4||bw>row*.9&&bh<row*.16||e<row*row*.002){for(let i=0;i<e;i++)for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++){const q=st[i]+dy*w+dx;if(q>=0&&q<w*h)d[q*4]=d[q*4+1]=d[q*4+2]=255}}
    else keep.push({x0,x1:x1+1,y0,y1:y1+1,n:e})}
  x.putImageData(im,0,0);return keep}
async function screen(w,src,S,deg,H0,first,live,dbg){
  const P=parseTicket,h=H0.h,xc=src.width*S/2,v0=q=>(q.y0+q.y1)/2-(H0.k*mid(q)+H0.m),hx0=Math.min(...H0.row.map(q=>q.x0)),hx1=Math.max(...H0.row.map(q=>q.x1));
  const stop=Math.min(...first.filter(q=>/^\W*(total|complaint|note)\W*$/i.test(q.t)&&v0(q)>h*1.5).map(v0),h*30),body=first.filter(q=>q.c>=30&&/[A-Za-z0-9]{2}|\d/.test(q.t)&&mid(q)>hx0-h*3&&v0(q)>h*.8&&v0(q)<stop-h*.5);
  // rows fan out with perspective: find the spread that levels them, then the row spacing
  const a=body.length>5?sharp(body,(q,a)=>v0(q)/(1+a*(mid(q)-xc)),-2e-4,2e-4,5e-6,h*.5):0,vs=body.map(q=>v0(q)/(1+a*(mid(q)-xc))).sort((p,q)=>p-q),cl=[];
  for(const v of vs){const l=cl[cl.length-1];if(l&&v-l[l.length-1]<h*.4)l.push(v);else cl.push([v])}
  const big0=Math.max(...cl.map(c=>c.length)),cg=cl.filter(c=>c.length>2&&c.length>=big0*.4),cs=cg.map(c=>med(c)),wt=cg.map(c=>c.length),df=[...cs.map((c,i)=>c-(i?cs[i-1]:0))].filter(d=>d>h*.9&&d<h*2.6);let row=df.length?med(df):h*1.45;
  let off=0;if(cs.length){const n=[];cs.forEach((c,i)=>n.push(i?n[i-1]+Math.max(1,Math.round((c-cs[i-1])/row)):Math.max(1,Math.round(c/row))));if(cs.length>1){const tw=wt.reduce((t,q)=>t+q,0),mn=n.reduce((t,q,i)=>t+q*wt[i],0)/tw,mc=cs.reduce((t,q,i)=>t+q*wt[i],0)/tw;row=n.reduce((t,q,i)=>t+wt[i]*(q-mn)*(cs[i]-mc),0)/n.reduce((t,q,i)=>t+wt[i]*(q-mn)**2,0);off=Math.max(-.4*row,Math.min(.4*row,mc-row*mn))}else row=cs[0]/n[0]}
  const toV=t=>t<.5?t*row:off+t*row,toT=v=>v<.5*row+off/2?v/row:(v-off)/row;
  const last=vs.length?Math.max(...vs):row,Z=46/row,rows=Math.min(40,Math.max(2,Math.round((last-off)/row)+1)),L=Math.max(0,hx0-row*2),R=Math.min(src.width*S,hx1+row*3);
  // flatten
  const lift=Math.abs(H0.k)*src.width*S+row*(rows+3),top=Math.max(0,Math.min(H0.k*L,H0.k*R)+H0.m-row*2),big=draw(src,S*Z,deg,{x:L*Z,y:top*Z,w:(R-L)*Z,h:Math.min(src.height*S*1.1-top,lift*1.25+row*2)*Z}),W=big.width,Q=46,F=canvas(W,Q*(rows+1.5)),bd=big.getContext('2d').getImageData(0,0,W,big.height).data,fx=F.getContext('2d',{willReadFrequently:true}),fi=fx.createImageData(W,F.height);
  for(let y=0;y<F.height;y++)for(let x=0;x<W;x++){const X=x/Z+L,sy=(H0.k*X+H0.m+toV(y/Q-1)*(1+a*(X-xc))-top)*Z,y0=Math.floor(sy),f=sy-y0,o=(y*W+x)*4;if(y0<0||y0+1>=big.height){fi.data[o]=fi.data[o+1]=fi.data[o+2]=fi.data[o+3]=255;continue}const p=(y0*W+x)*4,q=p+W*4;for(let c=0;c<3;c++)fi.data[o+c]=bd[p+c]*(1-f)+bd[q+c]*f;fi.data[o+3]=255}
  fx.putImageData(fi,0,0);clean(F,34);const blobs=wipe(F,Q);live();
  const two=await read(w,F,'6');live();
  const old=first.map(q=>{const v=v0(q)/(1+a*(mid(q)-xc));return{...q,x0:(q.x0-L)*Z,x1:(q.x1-L)*Z,y0:(toT(v)+1)*Q-(q.y1-q.y0)*Z/2,y1:(toT(v)+1)*Q+(q.y1-q.y0)*Z/2}});
  // headings from both readings, then how far the columns lean
  const hd=[...two,...old].filter(q=>Math.abs((q.y0+q.y1)/2-Q)<Q*.42),C=P.cols(hd,Q);if(!C)return null;
  const left=[...two,...old].filter(q=>q.c>=50&&q.t.length>1&&q.y0>Q*.6&&q.y1<F.height);
  // columns lean by an amount that changes evenly across the photo; pick the pair of numbers that makes every column line up
  let s0=0,s1=0,sv=-1;const lv=left.map(q=>[q.x0,(q.y0+q.y1)/2-Q,q.x0/W-.5]);for(let i=-20;i<=20;i++)for(let j=-20;j<=20;j++){const p=i*.0125,m=j*.02,v=lv.map(q=>q[0]-(p+m*q[2])*q[1]).sort((e,f)=>e-f);let t=0;for(let e=0;e<v.length;e++)for(let f=e+1;f<v.length&&v[f]-v[e]<Q*.25;f++)t+=1-(v[f]-v[e])/(Q*.25);t*=1-(Math.abs(p)+Math.abs(m))*.05;if(t>sv)sv=t,s0=p,s1=m}
  const lean=x=>left.length>7?s0+s1*(x/W-.5):0;
  const cut=(col,r,sl)=>{const y=Q*(r+1),d=sl*Q*r;return{x0:Math.max(0,col.x0+d),x1:Math.min(W,col.x1+d),y0:y-Q*.5,y1:y+Q*.5}};
  // one tall strip per column: only the ink that belongs to each cell, spaced out
  const groups=(ink,g)=>{const o=[];for(const q of ink.slice().sort((p,q)=>p.x0-q.x0)){const l=o[o.length-1];if(l&&q.x0-l.x1<g){l.x1=Math.max(l.x1,q.x1);l.y0=Math.min(l.y0,q.y0);l.y1=Math.max(l.y1,q.y1);l.n+=q.n;l.b.push(q)}else o.push({...q,b:[q]})}return o};
  const strip=async(col,only,edge,one)=>{const sl=lean(edge),gap=70,wd=col.x1-col.x0+Q,k=canvas(wd+60,gap*rows+20),x=k.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,k.width,k.height);const ink=[];
    for(let r=1;r<=rows;r++){const b=cut(col,r,sl);const cy=(b.y0+b.y1)/2;let mine=blobs.filter(q=>!(q.y1-q.y0<Q*.16&&Math.abs((q.y0+q.y1)/2-cy)>Q*.3)&&mid(q)>b.x0&&mid(q)<b.x1&&(q.y0+q.y1)/2>b.y0&&(q.y0+q.y1)/2<b.y1);mine=mine.filter(q=>q.x1-q.x0>2||q.y1-q.y0>Q*.3);if(one){const g=groups(mine,Q*.34).filter(q=>q.y1-q.y0>Q*.24&&q.b.some(z=>z.x1-z.x0>Q*.15&&z.y1-z.y0>Q*.3)&&(one===1||q.b.length>2));mine=g[0]?g[0].b:[];
      // hours always look like 0.00: keep the digits around the point, drop the button beside them
      if(one===2){const m=mine.slice().sort((p,q)=>p.x0-q.x0),tall=q=>q.y1-q.y0>Q*.3&&q.x1-q.x0>Q*.05,i=m.findIndex((q,i)=>i&&q.y1-q.y0<Q*.22&&q.x1-q.x0<Q*.22&&(q.y0+q.y1)/2>cy+Q*.06&&tall(m[i-1])&&m[i+1]&&tall(m[i+1]));if(i>0){const a=m.slice(i+1).filter(tall).slice(0,2),e=a[a.length-1].x1;mine=m.filter(q=>q.x1<=e+1)}}}ink[r]=mine;for(const q of mine)x.drawImage(F,q.x0-1,q.y0-1,q.x1-q.x0+2,q.y1-q.y0+2,30+q.x0-1-b.x0,(r-1)*gap+22+q.y0-1-b.y0-10+10,q.x1-q.x0+2,q.y1-q.y0+2)}
    const o=await read(w,k,'6',only);live();const by=[];for(let r=1;r<=rows;r++)by[r]=o.filter(q=>Math.floor(((q.y0+q.y1)/2-10)/gap)===r-1).sort((p,q)=>p.x0-q.x0);return{by,ink,k}};
  const none={by:[],ink:[]},D=C.desc?await strip(C.desc,'',C.desc.x0):none,O=C.op?await strip(C.op,'',C.op.x0,1):none,HR=C.flat?await strip(C.flat,'0123456789.',C.flat.x1,2):none,RN=C.ro?await strip(C.ro,'0123456789',C.ro.x0):none,PY=C.cwi?await strip(C.cwi,'CWI',C.cwi.x0,0):none,ros=new Map(H0.ros),out=[];
  const at=(col,r,sl)=>{const b=cut(col,r,sl);return[...two,...old].filter(q=>mid(q)>b.x0&&mid(q)<b.x1&&(q.y0+q.y1)/2>b.y0+Q*.08&&(q.y0+q.y1)/2<b.y1-Q*.08)},rn=[];
  for(let r=1;r<=rows;r++){const s=(RN.by[r]||[]).filter(q=>q.c>=40).map(q=>q.t).find(t=>/^\d{6}$/.test(t))||(C.ro?at(C.ro,r,0).map(q=>q.t.replace(/\D/g,'')).find(t=>/^\d{6}$/.test(t)):'');rn[r]=s||'';if(s)ros.set(s,(ros.get(s)||0)+80)}
  for(let r=1;r<=rows;r++){
    const alt=at(C.desc||C.op,r,lean((C.desc||C.op).x0)),d=P.title((D.by[r]||[]).filter(q=>q.c>=25),alt),op=((O.by[r]||[]).map(q=>q.t).join('').toUpperCase().replace(/[^A-Z0-9-]/g,'')),real=/^[0-9OQ]{2}[A-Z0-9-]{2,}/.test(op);
    if(!d&&!real)continue;if(/^(total|complaint|note)\b/i.test(d))break;
    // hours: a clean reading of the cell, backed up by the whole-table readings
    const num=t=>{const m=t.replace(',','.').replace(/[^\d.]/g,'');return/^\d{1,2}\.\d{1,2}$/.test(m)?+m:/^\d{3}$/.test(m)?m/100:null},inkN=(HR.ink[r]||[]).filter(q=>q.y1-q.y0>Q*.25).length,got=[...(HR.by[r]||[]).filter(q=>q.c>=40).map(q=>num(q.t)),...(C.flat?at(C.flat,r,lean(C.flat.x1)).filter(q=>q.c>=40).map(q=>num(q.t)):[])].filter(v=>v!=null);if(inkN>1&&new Set(got).size!==1){const b=HR.ink[r],x0=Math.min(...b.map(q=>q.x0))-2,x1=Math.max(...b.map(q=>q.x1))+2,y0=Q*(r+.55),k=canvas((x1-x0)*1.6+60,Q*.9*1.6+40),x=k.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,k.width,k.height);x.imageSmoothingQuality='high';x.drawImage(F,x0,y0,x1-x0,Q*.9,30,20,(x1-x0)*1.6,Q*.9*1.6);for(const p of['7','8']){const o=await read(w,k,p,'0123456789.');live();const v=num(o.map(q=>q.t).join(''));if(dbg)dbg.push(['again',r,o.map(q=>q.t+q.c.toFixed(0)).join(' ')]);if(v!=null)got.push(v)}}const n=new Map();for(const v of got)n.set(v,(n.get(v)||0)+1);const t=[...n].sort((p,q)=>q[1]-p[1]),hours=inkN>1&&t.length&&(t.length===1||t[0][1]>t[1][1])?t[0][0]:null;
    // pay type: W is wide, I is thin, C is in between; the reader has to agree or stay quiet
    const gs=(PY.ink[r]||[]).sort((p,q)=>p.x0-q.x0),m0=gs.find(q=>Math.abs((q.y0+q.y1)/2-Q*(r+1))<Q*.24&&q.y1-q.y0>Q*.28&&q.y1-q.y0<Q*.7&&q.x1-q.x0>Q*.1),g=m0&&groups(gs.filter(q=>q.y0>=m0.y0-Q*.06&&q.y1<=m0.y1+Q*.06),Q*.12).find(q=>q.b.includes(m0)),rt=g?(g.x1-g.x0)/(g.y1-g.y0):0,sh=!g?'':rt<.62?'I':rt>1.12?'W':'C',rd=((PY.by[r]||[]).filter(q=>q.c>=50)[0]?.t||'').trim()[0]||'',pay=sh&&(!rd||rd===sh||sh==='I'||sh==='W'&&rt>1.25)?sh:'';
    if(!real&&!rn[r]&&!(d.replace(/[^A-Za-z]/g,'').length>3&&(pay&&(got.length||/^\d\d/.test(op)))))continue;
    out.push({v:r,op,row:rn[r],desc:d||'Job '+op,hours:hours||null,pay:{C:'customer',W:'warranty',I:'internal'}[pay]||null});dbg?.push([r,op,d,got.join('/'),pay+':'+rt.toFixed(2)+':'+rd,rn[r]])}
  dbg?.push(['cl',cl.map(c=>c.length+'@'+(med(c)/row).toFixed(2)).join(' ')],['off',(off/row).toFixed(2),s0.toFixed(2),s1.toFixed(2)]);if(dbg&&HR.k)dbg.img2=HR.k.toDataURL();if(dbg)dbg.img=F.toDataURL('image/png');
  return{ros,lines:out,note:P.screen(first,H0).note}}
self.readTicket=async function(blob,o={}){
  const w=await worker(),src=await createImageBitmap(blob,{imageOrientation:'from-image'}),live=()=>{if(o.signal?.aborted)throw{code:'cancelled'}};live();
  const deg=tilt(src),S=Math.min(2.2,2500/Math.max(src.width,src.height)),page=clean(draw(src,S,deg),24);live();
  const a=await read(w,page,'11');live();
  let H=parseTicket.head(a),first=a,ss=S;
  if(!H&&!parseTicket(a).lines.length){ss=1700/Math.max(src.width,src.height);first=await read(w,clean(draw(src,ss,deg),18),'11');live();H=parseTicket.head(first)}
  if(H){H.ros=parseTicket.screen(first,H).ros;const dbg=o.debug?[]:null,x=await screen(w,src,ss,deg,H,first,live,dbg)||parseTicket.screen(first,H),v=[...x.ros].sort((p,q)=>q[1]-p[1]),ro=v[0]?.[0]||'';
    const mine=x.lines.filter(l=>!l.row||l.row===ro||(x.ros.get(l.row)||0)<x.ros.get(ro)*.25),lines=mine.map(l=>({op:l.op,desc:l.desc,hours:l.hours,pay:l.pay}));
    if(x.note&&lines.length===1&&!/multi/i.test(x.note))lines[0].desc=(lines[0].desc+': '+x.note).slice(0,70);
    return{ro,lines,screen:true,more:mine.length<x.lines.length,debug:dbg,img:dbg?.img,img2:dbg?.img2}}
  let r=parseTicket(a),z=parseTicket.zone(a),b=[];
  if(z){const up=1.35,m=z.h*3,box={x:Math.max(0,z.x0-m)*up,y:Math.max(0,z.y0-m)*up,w:(z.x1-Math.max(0,z.x0-m)+m)*up,h:(Math.min(page.height,z.y1)-Math.max(0,z.y0-m))*up};
    if(box.w>200&&box.h>100){const c=clean(draw(src,S*up,deg,box),32);b=await read(w,c,'6');live();for(const q of b){q.x0=(q.x0+box.x)/up;q.x1=(q.x1+box.x)/up;q.y0=(q.y0+box.y)/up;q.y1=(q.y1+box.y)/up}
      r=parseTicket.merge(r,parseTicket(b,z))}}
  if(o.debug)r.debug={deg,a,b,z};return r};
})();
