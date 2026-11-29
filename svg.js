// Porte module: render/svg.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function el(n,a,p){const x=document.createElementNS(NS,n);for(const k in a)x.setAttribute(k,a[k]);(p||svg).appendChild(x);return x}
function pmVis(S){
 const w=$('pw'),k=psvOff().k;
 if(!k||!w.clientHeight)return[0,Math.min(S-1,6)];
 const yt=(w.scrollTop-psvOff().t)/k,yb=(w.scrollTop+w.clientHeight-psvOff().t)/k;
 let a=Math.max(0,Math.ceil((yt+30/k-TOP)/SYSH)),b=Math.ceil((yb-TOP+45)/SYSH)-1;
 a=Math.min(a,S-1);b=Math.max(a,Math.min(S-1,b));return[a,b]}
function edGeo(S){ // editör: sayfada görünen sistem ve sütun aralığı (viewBox birimiyle)
 if(pmOn)return null;
 const r=msv.getBoundingClientRect(),cr=msv.parentElement.getBoundingClientRect();
 if(!r.width||!r.height)return null;
 const k=r.width/W,yt=-r.top/k,yb=(innerHeight-r.top)/k,xl=(Math.max(cr.left,0)-r.left)/k,xr=(Math.min(cr.right,innerWidth)-r.left)/k;
 let a=Math.floor((yt-TOP-110)/SYSH)+1,b=Math.ceil((yb-TOP+45)/SYSH)-1;
 a=Math.max(0,Math.min(a,S-1));b=Math.max(a,Math.min(S-1,b));
 let c0=Math.max(0,Math.floor((xl-LM)/MW)),c1=Math.min(PER-1,Math.floor((xr-LM)/MW));
 if(c1<c0){c0=0;c1=PER-1}
 return{a,b,c0,c1}}
function edCheck(){if(pmOn)return;const g=edGeo(pmS);if(!g)return;if(!cullE||g.a<vs0||g.b>=vs1||g.c0<ec0||g.c1>ec1)render()}
function edScroll(){if(pmOn||edRaf)return;edRaf=requestAnimationFrame(()=>{edRaf=0;edCheck()})}
function pmCheck(){if(!pmOn)return;const a=pmVis(pmS)[0];if(a<vs0||(a>vs0&&vs1<pmS))render()}
function pmScroll(){if(!pmOn||pwRaf)return;pwRaf=requestAnimationFrame(()=>{pwRaf=0;pmCheck()})}
function paintHot(){ // yalnızca önceki ve yeni notayı günceller
 const a=hot>=0?noteG[hot]||null:null;
 if(a!==lastHot){if(lastHot)lastHot.classList.remove('hot');if(a)a.classList.add('hot');lastHot=a}
 const b=hotG>=0?ghostG[hotG]||null:null;
 if(b!==lastGh){if(lastGh)lastGh.classList.remove('ghot');if(b)b.classList.add('ghot');lastGh=b}
}
function render(){
 const{o,n}=layout();let S=Math.ceil(n/PER);
 if(ghostOn){const old=ev;ev=layers[(L+1)%layers.length].ev;const n2=layout().n;ev=old;S=Math.max(S,Math.ceil(n2/PER))}
 pos=[];noteG=[];ghostG=[];
 svg.setAttribute('viewBox',`0 0 ${W} ${TOP+(S-1)*SYSH+SP*4+50}`);svg.innerHTML='';poC=null;
 pmS=S;if(pmOn){const a=pmVis(S)[0];vs0=Math.max(0,Math.min(a,S-PWIN));vs1=Math.min(S,vs0+PWIN)}else{cullE=false;const g=cullOff?null:edGeo(S);if(g){cullE=true;vs0=Math.max(0,g.a-1);vs1=Math.min(S,g.b+2);ec0=Math.max(0,g.c0-1);ec1=Math.min(PER-1,g.c1+1)}else{vs0=0;vs1=1e9}}
 for(let s=0;s<S;s++){
  if(!inW(s))continue;
  const y0=TOP+s*SYSH;
  for(let i=0;i<5;i++)el('line',{x1:10,x2:W-12,y1:y0+i*SP,y2:y0+i*SP,class:'stf','stroke-width':1});
  for(let k=0;k<=PER;k++){const last=k===PER;el('line',{x1:LM+k*MW-(last?1:0),x2:LM+k*MW-(last?1:0),y1:y0,y2:y0+4*SP,class:'stf','stroke-width':last?2.5:1})}
  {const nm=ghostOn?S*PER:n;for(let k=0;k<PER;k++){const j=s*PER+k;if(j<nm){const t=el('text',{x:LM+k*MW+3,y:y0-6,'font-size':10,style:'fill:var(--muted)'});t.textContent=j+1}}}
  if(layers[L].clef==='F')bassClef(y0);else{const c=el('text',{x:12,y:y0+SP*3.1,'font-size':46,class:'ink'});c.textContent='\u{1D11E}'}
  if(KS)keySig(y0);
  if(s===0){[String(TS[0]),String(TS[1])].forEach((t,i)=>{const x=el('text',{x:44+ksW(),y:y0+SP*(i?3.9:1.9),'font-size':17,'font-weight':700,class:'ink','text-anchor':'middle'});x.textContent=t})}
 }
 const vsp=[];o.forEach((p,i)=>{if(+p.e.vs>0){let j=i;while(j<o.length&&!o[j].e.ve)j++;vsp.push({n:+p.e.vs,ms:p.m,me:j<o.length?o[j].m:p.m,cl:j<o.length})}});
 vsp.forEach(v=>{const s0=Math.floor(v.ms/PER),s1=Math.floor(v.me/PER);for(let sy=s0;sy<=s1;sy++){if(!inW(sy))continue;
  const a=sy===s0?v.ms:sy*PER,b=sy===s1?v.me:sy*PER+PER-1,y0=TOP+sy*SYSH,x1=LM+(a%PER)*MW+2,x2=LM+(b%PER+1)*MW-2,yt=y0-30;
  let d='M'+x1+' '+(sy===s0?y0-18:yt)+'L'+x1+' '+yt+'L'+x2+' '+yt;if(sy===s1&&v.cl)d+='L'+x2+' '+(y0-18);
  el('path',{d,class:'stroke','stroke-width':1.2});
  if(sy===s0){const t=el('text',{x:x1+4,y:y0-20,'font-size':11,'font-weight':700,class:'ink'});t.textContent=v.n+'.'}}});
 o.forEach(p=>{if(p.e.tp&&inM(p.m)){const y0=TOP+Math.floor(p.m/PER)*SYSH,t=el('text',{x:LM+(p.m%PER)*MW+8+p.dx,y:y0-(vsp.some(v=>p.m>=v.ms&&p.m<=v.me)?34:20),'font-size':11,'font-weight':700,class:'ink'});t.textContent='\u2669='+p.e.tp}});
 if(ghostOn)drawGhost();
 const BP=beamPlan(o);
 o.forEach((p,i)=>{
  const e=p.e,s=Math.floor(p.m/PER),y0=TOP+s*SYSH,x=LM+(p.m%PER)*MW+14+p.dx;
  pos[i]={x,m:p.m};if(!inM(p.m))return;
  const sl=!pmOn&&sel.has(i);
  if(sl)el('rect',{x:x-13,y:y0-30,width:26,height:SP*4+60,rx:6,style:'fill:var(--accent);fill-opacity:.14'});
  const g=el('g',{class:(i===hot?'hot ':'')+(sl?'sel':'')});
  noteG[i]=g;
  if(e.r){restShape(g,x,y0,e.u);return}
  const st=e.d-base(),cy=y0+4*SP-st*SP/2,fill=e.u<2,ps=pitches(e).slice().sort((a,b)=>a.d-b.d);
  ps.forEach((n,j)=>{
   const ns=n.d-base(),ny=y0+4*SP-ns*SP/2,prev=ps[j-1],offset=prev&&Math.abs(n.d-prev.d)===1?(j%2? -8:8):0,nx=x+offset;
   for(let q=-2;q>=ns;q-=2)el('line',{x1:nx-9,x2:nx+9,y1:y0+4*SP-q*SP/2,y2:y0+4*SP-q*SP/2,class:'stroke','stroke-width':1.2},g);
   for(let q=10;q<=ns;q+=2)el('line',{x1:nx-9,x2:nx+9,y1:y0+4*SP-q*SP/2,y2:y0+4*SP-q*SP/2,class:'stroke','stroke-width':1.2},g);
   if(namesOn){const nt=el('text',{x:nx,y:Math.max(y0+4*SP+30,ny+18),'font-size':11,'text-anchor':'middle',style:'fill:var(--muted)'},g);nt.textContent=NAMES[((n.d%7)+7)%7]+(n.a>0?'\u266F':n.a<0?'\u266D':'')}
   el('ellipse',{cx:nx,cy:ny,rx:5.6,ry:4.1,transform:`rotate(-20 ${nx} ${ny})`,class:fill?'ink':'stroke','stroke-width':1.6,...(fill?{}:{fill:'none'})},g);
   {const sg=accSign(n);if(sg){const at=el('text',{x:nx-17,y:ny+5,'font-size':15,class:'ink'},g);at.textContent=sg}}
  });
  const bp=BP[i];
  if(e.u<4&&bp){const sx=bp.up?x+5.1:x-5.1;
   el('line',{x1:sx,x2:sx,y1:cy,y2:bp.tip,class:'stroke','stroke-width':1.4},g);
   bp.polys.forEach(pl=>el('polygon',{points:pl,class:'ink'},g))}
  else if(e.u<4){const up=st<4,sx=up?x+5.1:x-5.1,ey=up?cy-30:cy+30;
   el('line',{x1:sx,x2:sx,y1:cy,y2:ey,class:'stroke','stroke-width':1.4},g);
   {const nb=bcN(e.u);for(let q=0;q<nb;q++){const f=q*6;el('path',{d:up?`M${sx} ${ey+f}q9 6 6 16`:`M${sx} ${ey-f}q9 -6 6 -16`,class:'stroke','stroke-width':2},g)}}}
  if(isDot(e.u))el('circle',{cx:x+10,cy:((st%2)+2)%2===0?cy-SP/2:cy,r:1.8,class:'ink'},g);
  if(e.lyric){const ly=el('text',{x,y:y0+4*SP+23,'font-size':11,'text-anchor':'middle',class:'ink','font-weight':500},g);ly.textContent=e.lyric}
 });
 {const ea=o.map(p=>p.e); // bağlar (aynı perdeli sonraki notaya)
  o.forEach((p,i)=>{
   const tp=tiedP(ea,i);if(!tp.length)return;
   const q=o[i+1],s1=Math.floor(p.m/PER),s2=Math.floor(q.m/PER),y1=TOP+s1*SYSH,y2=TOP+s2*SYSH,
    x1=LM+(p.m%PER)*MW+14+p.dx+7,x2=LM+(q.m%PER)*MW+14+q.dx-7,up=BP[i]?BP[i].up:p.e.d-base()<4,d=up?1:-1,g=noteG[i];
   if(!inM(p.m)&&!inM(q.m))return;tp.forEach(n=>{
    const t=n.d-base(),a=y1+4*SP-t*SP/2+d*5,b=y2+4*SP-t*SP/2+d*5,
     arc=(xa,xb,y)=>el('path',{d:`M${xa} ${y}Q${(xa+xb)/2} ${y+d*10} ${xb} ${y}`,class:'stroke','stroke-width':1.5,'stroke-linecap':'round'},g);
    if(s1===s2)arc(x1,x2,a);else{if(inM(p.m))arc(x1,LM+PER*MW-6,a);if(inM(q.m))arc(LM+6,x2,b)}})})}
 o.forEach((p,i)=>{
  const e=p.e,y0=TOP+Math.floor(p.m/PER)*SYSH,bl=LM+(p.m%PER)*MW,x=bl+14+p.dx;
  if(!inM(p.m))return;
  if(e.rs)repMark(p.b===0?bl:x-p.g,y0,1);
  if(e.re){const nx=o[i+1],last=p.b+e.u>=4-1e-9,bx=last?bl+MW:Math.min(x+p.g,nx&&nx.m===p.m?(x+LM+(nx.m%PER)*MW+14+nx.dx)/2:1e9);repMark(bx,y0,-1);
   const t=el('text',{x:bx-4,y:y0-8,'font-size':12,'font-weight':700,class:'ink','text-anchor':'end'});t.textContent='×'+e.re}
 });
 if(cur!=null&&!pmOn){if(cur>ev.length)cur=ev.length;let cx=LM+8,cy=TOP;if(cur>0&&pos[cur-1]){cx=pos[cur-1].x+16;cy=TOP+Math.floor(pos[cur-1].m/PER)*SYSH}
  el('line',{x1:cx,x2:cx,y1:cy-28,y2:cy+SP*4+28,style:'stroke:var(--accent);stroke-width:2;stroke-dasharray:4 3'})}
 $('endb').hidden=cur==null;
 lastHot=hot>=0?noteG[hot]||null:null;lastGh=hotG>=0?ghostG[hotG]||null:null;
 updateEditUI();
}
function qRestD(x,y,k=1){const P=(a,b)=>`${(x+a*k).toFixed(2)} ${(y+b*k).toFixed(2)}`;
 return `M${P(-3,0)}L${P(3.5,7)}L${P(-3,14)}L${P(2,20.5)}Q${P(-4.5,20.5)} ${P(-3.5,26)}`}
function restShape(g,x,y0,u){
 if(u===4)el('rect',{x:x-5.5,y:y0+SP,width:11,height:4.5,class:'ink'},g);
 else if(u===2)el('rect',{x:x-5.5,y:y0+2*SP-4.5,width:11,height:4.5,class:'ink'},g);
 else if(u===1)el('path',{d:qRestD(x,y0+8),class:'stroke','stroke-width':2.4,'stroke-linecap':'round','stroke-linejoin':'round'},g);
 else{if(u<.5)el('circle',{cx:x-3,cy:y0+24,r:2.6,class:'ink'},g);el('circle',{cx:x-1,cy:y0+16,r:2.6,class:'ink'},g);el('path',{d:`M${x+3} ${y0+13}L${x-2} ${y0+30}`,class:'stroke','stroke-width':1.8},g)}
}
function beamPlan(o){
 const plan=[],bs=base(),T=4.2,GP=2.6,E=1e-9;let run=[];
 const geo=p=>{const y0=TOP+Math.floor(p.m/PER)*SYSH,st=p.e.d-bs;return{x:LM+(p.m%PER)*MW+14+p.dx,y0,st,cy:y0+4*SP-st*SP/2,lv:bcN(p.e.u)}};
 const emit=ids=>{
  if(ids.length<2)return;
  const g=ids.map(i=>({i,...geo(o[i])})),mx=Math.max(...g.map(n=>Math.abs(n.st-4)));
  const side=g.filter(n=>Math.abs(n.st-4)>=mx-E).reduce((a,n)=>a+Math.sign(n.st-4),0),avg=g.reduce((a,n)=>a+n.st,0)/g.length;
  const up=side!==0?side<0:avg<4;
  g.forEach(n=>n.sx=n.x+(up?5.1:-5.1));
  const f=g[0],l=g[g.length-1],lvMax=Math.max(...g.map(n=>n.lv)),minL=33+(lvMax-1)*5;
  let d=Math.max(-SP,Math.min(SP,(l.cy-f.cy)*.5));
  if(g.slice(1,-1).some(n=>up?n.cy<Math.min(f.cy,l.cy)-E:n.cy>Math.max(f.cy,l.cy)+E))d=0;
  const sl=d/(l.sx-f.sx);let y1=up?Infinity:-Infinity;
  g.forEach(n=>{const nd=up?Math.min(n.cy-minL,n.y0+2*SP):Math.max(n.cy+minL,n.y0+2*SP),y=nd-sl*(n.sx-f.sx);y1=up?Math.min(y1,y):Math.max(y1,y)});
  const Y=x=>y1+sl*(x-f.sx),sg=up?1:-1;
  const pts=(xa,xb,k)=>{const a=Y(xa)+sg*k*(T+GP),b=Y(xb)+sg*k*(T+GP);return`${xa},${a} ${xb},${b} ${xb},${b+sg*T} ${xa},${a+sg*T}`};
  g.forEach((n,k)=>{
   const polys=[],nx=g[k+1],pv=g[k-1];
   if(nx){polys.push(pts(n.sx,nx.sx,0));if(n.lv>=2&&nx.lv>=2)polys.push(pts(n.sx,nx.sx,1))}
   if(n.lv>=2&&!(nx&&nx.lv>=2)&&!(pv&&pv.lv>=2)){
    const dir=k===0?1:k===g.length-1?-1:((o[n.i].b+E)%1<.5-E?1:-1);
    polys.push(pts(n.sx,n.sx+dir*8,1))}
   plan[n.i]={up,tip:Y(n.sx),polys}});
 };
 const flush=()=>{
  if(TS[1]===8&&TS[0]%3===0){const g3={};run.forEach(i=>{const k=Math.floor((o[i].b+E)/1.5);(g3[k]=g3[k]||[]).push(i)});Object.values(g3).forEach(emit);run=[];return}
  const half={};run.forEach(i=>(half[Math.floor((o[i].b+E)/2)]=half[Math.floor((o[i].b+E)/2)]||[]).push(i));
  Object.values(half).forEach(h=>{
   if(h.every(i=>Math.abs(o[i].e.u-.5)<E))emit(h);
   else{const bt={};h.forEach(i=>(bt[Math.floor(o[i].b+E)]=bt[Math.floor(o[i].b+E)]||[]).push(i));Object.values(bt).forEach(emit)}});
  run=[]};
 o.forEach((p,i)=>{const ok=!p.e.r&&bcN(p.e.u)>0;if(!ok||(run.length&&o[run[0]].m!==p.m))flush();if(ok)run.push(i)});
 flush();
 return plan}
function keySig(y0){const ds=KS_POS[layers[L].clef==='F'?1:0][KS>0?0:1],bs=base();
 for(let i=0;i<Math.abs(KS);i++){const t=el('text',{x:40+9*i,y:y0+4*SP-(ds[i]-bs)*SP/2+5,'font-size':15,class:'ink'});t.textContent=KS>0?'\u266F':'\u266D'}}
function bassClef(y0){
 el('circle',{cx:19,cy:y0+SP,r:3.6,class:'ink'});
 el('path',{d:`M16 ${y0+SP-1}C28 ${y0+SP-2} 31 ${y0+SP*2.4} 14 ${y0+SP*4.2}`,style:'stroke:var(--ink);fill:none;stroke-width:2.6;stroke-linecap:round'});
 [.5,1.5].forEach(k=>el('circle',{cx:35,cy:y0+k*SP,r:1.7,class:'ink'}));
}
function drawGhost(){
 const gl=layers[(L+1)%layers.length],old=ev;ev=gl.ev;const{o}=layout();ev=old;
 const bs=gl.clef==='F'?-10:2,G=el('g',{class:'gh',style:'opacity:.38;pointer-events:none'});
 o.forEach((p,i)=>{
  if(!inM(p.m))return;const g=ghostG[i]=el('g',{class:i===hotG?'ghot':''},G),e=p.e,y0=TOP+Math.floor(p.m/PER)*SYSH,x=LM+(p.m%PER)*MW+14+p.dx;
  if(e.r){el('rect',{x:x-4,y:y0+2*SP-3,width:8,height:5,class:'ink'},g);return}
  const fill=e.u<=1,ps=pitches(e).slice().sort((a,b)=>a.d-b.d);
  ps.forEach((n,j)=>{
   const st=n.d-bs,cy=y0+4*SP-st*SP/2,prev=ps[j-1],off=prev&&Math.abs(n.d-prev.d)===1?(j%2?-8:8):0,nx=x+off;
   for(let q=-2;q>=st;q-=2)el('line',{x1:nx-9,x2:nx+9,y1:y0+4*SP-q*SP/2,y2:y0+4*SP-q*SP/2,class:'stroke','stroke-width':1.2},g);
   for(let q=10;q<=st;q+=2)el('line',{x1:nx-9,x2:nx+9,y1:y0+4*SP-q*SP/2,y2:y0+4*SP-q*SP/2,class:'stroke','stroke-width':1.2},g);
   el('ellipse',{cx:nx,cy,rx:5.6,ry:4.1,transform:`rotate(-20 ${nx} ${cy})`,class:fill?'ink':'stroke','stroke-width':1.6,...(fill?{}:{fill:'none'})},g);
   {const sg=accSign(n);if(sg){const t=el('text',{x:nx-17,y:cy+5,'font-size':15,class:'ink'},g);t.textContent=sg}}
  });
  if(e.u<4){const st=e.d-bs,cy=y0+4*SP-st*SP/2,up=st<4,sx=up?x+5.1:x-5.1;el('line',{x1:sx,x2:sx,y1:cy,y2:up?cy-30:cy+30,class:'stroke','stroke-width':1.4},g)}
 });
}
function repMark(bx,y0,d){
 const st='stroke:var(--ink)';
 el('line',{x1:bx,x2:bx,y1:y0,y2:y0+4*SP,style:st,'stroke-width':3});
 el('line',{x1:bx+d*5,x2:bx+d*5,y1:y0,y2:y0+4*SP,style:st,'stroke-width':1.2});
 [1.5,2.5].forEach(k=>el('circle',{cx:bx+d*10,cy:y0+k*SP,r:1.8,class:'ink'}));
}
