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
// Reynolds screen: straighten to the heading row, read the table up close twice, then each pay type and Flat Hours cell alone
async function screen(w,src,S,deg,H0,first,live,dbg){
  const P=parseTicket,d2=deg+Math.atan(H0.k)*180/Math.PI,votes=new Map(),add=m=>{for(const[k,c]of m)votes.set(k,(votes.get(k)||0)+c)};add(P.screen(first,H0).ros);
  const page=clean(draw(src,S,d2),24),a=await read(w,page,'11');live();let H=P.head(a);if(!H)return P.screen(first,H0);
  let r=P.screen(a,H);add(r.ros);
  const xs=H.row.map(q=>q.x0),box={x:Math.max(0,Math.min(...xs)-H.h*4),y:Math.max(0,H.m+H.k*page.width/2-H.h*3)},up=1.4;box.w=Math.min(page.width,Math.max(...H.row.map(q=>q.x1))+H.h*2)-box.x;box.h=Math.min(page.height-box.y,Math.max(H.h*14,(r.lines.length?Math.max(...r.lines.map(l=>l.v)):0)+H.h*8));
  const b=await read(w,clean(draw(src,S*up,d2,{x:box.x*up,y:box.y*up,w:box.w*up,h:box.h*up}),32),'6');live();
  for(const q of b){q.x0=q.x0/up+box.x;q.x1=q.x1/up+box.x;q.y0=q.y0/up+box.y;q.y1=q.y1/up+box.y}
  const H2=P.head(b),r2=P.screen(b,{...H,...(H2&&{k:H2.k,m:H2.m})});add(r2.ros);
  for(const l of r2.lines){const m=r.lines.find(o=>Math.abs(o.v-l.v)<H.h*.9);if(!m){r.lines.push(l);continue}m.op=m.op||l.op;m.row=m.row||l.row;if(/^Job /.test(m.desc))m.desc=l.desc;m.h2=l.hours;m.pay=m.pay&&l.pay&&m.pay!==l.pay?null:m.pay||l.pay}
  r.lines.sort((p,q)=>p.v-q.v);
  const cell=async(col,l,psm,only)=>{const cx=(col.x0+col.x1)/2,cy=H.k*cx+H.m+l.v,z=2.2,c=clean(draw(src,S*z,d2,{x:col.x0*z,y:(cy-H.h*.85)*z,w:(col.x1-col.x0)*z,h:H.h*1.7*z}),50),k=canvas(c.width+60,c.height+40),x=k.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,k.width,k.height);x.drawImage(c,30,20);const o=await read(w,k,psm,only);live();return o};
  for(const l of r.lines){
    if(H.flat){const c=(await cell(H.flat,l,'7','0123456789.')).filter(q=>q.c>=40).map(q=>q.t).find(t=>/^\d{1,2}\.\d{1,2}$/.test(t)),got=[l.hours,l.h2,c==null?null:+c].filter(v=>v!=null),n=new Map();for(const v of got)n.set(v,(n.get(v)||0)+1);const t=[...n].sort((p,q)=>q[1]-p[1]);
      l.hours=t.length&&(t.length===1||t[0][1]>t[1][1])?t[0][0]:null;dbg?.push([l.op,...got])}
    if(H.cwi&&!l.pay){const c=(await cell(H.cwi,l,'10','CWI')).filter(q=>q.c>=30).map(q=>q.t.trim()).find(t=>/^[CWI]$/.test(t));l.pay={C:'customer',W:'warranty',I:'internal'}[c]||null}
    if(!l.hours)l.hours=null}
  r.ros=votes;return r}
self.readTicket=async function(blob,o={}){
  const w=await worker(),src=await createImageBitmap(blob,{imageOrientation:'from-image'}),live=()=>{if(o.signal?.aborted)throw{code:'cancelled'}};live();
  const deg=tilt(src),S=Math.min(2.2,2500/Math.max(src.width,src.height)),page=clean(draw(src,S,deg),24);live();
  const a=await read(w,page,'11');live();
  let H=parseTicket.head(a),first=a,ss=S;
  if(!H&&!parseTicket(a).lines.length){ss=1700/Math.max(src.width,src.height);first=await read(w,clean(draw(src,ss,deg),18),'11');live();H=parseTicket.head(first)}
  if(H){const dbg=o.debug?[]:null,x=await screen(w,src,ss,deg,H,first,live,dbg),v=[...x.ros].sort((p,q)=>q[1]-p[1]),ro=v[0]?.[0]||'';
    const mine=x.lines.filter(l=>!l.row||l.row===ro||(x.ros.get(l.row)||0)<x.ros.get(ro)*.25),lines=mine.map(l=>({op:l.op,desc:l.desc,hours:l.hours,pay:l.pay}));
    if(x.note&&lines.length===1)lines[0].desc=(lines[0].desc+': '+x.note).slice(0,70);
    return{ro,lines,screen:true,more:mine.length<x.lines.length,debug:dbg}}
  let r=parseTicket(a),z=parseTicket.zone(a),b=[];
  if(z){const up=1.35,m=z.h*3,box={x:Math.max(0,z.x0-m)*up,y:Math.max(0,z.y0-m)*up,w:(z.x1-Math.max(0,z.x0-m)+m)*up,h:(Math.min(page.height,z.y1)-Math.max(0,z.y0-m))*up};
    if(box.w>200&&box.h>100){const c=clean(draw(src,S*up,deg,box),32);b=await read(w,c,'6');live();for(const q of b){q.x0=(q.x0+box.x)/up;q.x1=(q.x1+box.x)/up;q.y0=(q.y0+box.y)/up;q.y1=(q.y1+box.y)/up}
      r=parseTicket.merge(r,parseTicket(b,z))}}
  if(o.debug)r.debug={deg,a,b,z};return r};
})();
