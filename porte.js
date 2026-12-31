// Porte: ana program. Bölümler eski dosya adlarıyla işaretlidir; sıralarını değiştirme.

;
/* ================= playback.js ================= */
// Porte module: core/playback.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

// Gitar akorunda notalar arasındaki küçük gecikme (sn): ani üst üste vuruşu yayar. 0 yaparsan strum kapanır.
const GUITAR_STRUM=.007;
// Bas flüt seviyesi çarpanı: bas katman melodiye göre fazla kısık/yüksek gelirse yalnızca bunu değiştir (1 = varsayılan).
const BF_LEVEL=1;
function mkCtx(){const C=window.AudioContext||window.webkitAudioContext;try{return new C({latencyHint:'playback'})}catch(e){return new C()}}
function getBus(){
 ctx=ctx||mkCtx();
 if(bus&&bus.c===ctx)return bus.in;
 const inp=ctx.createGain(),dry=ctx.createGain(),cp=ctx.createDynamicsCompressor(),mst=ctx.createGain(),air=ctx.createBiquadFilter(),sh=ctx.createWaveShaper();
 cp.threshold.value=-20;cp.knee.value=18;cp.ratio.value=6;cp.attack.value=.004;cp.release.value=.25;mst.gain.value=1.5;
 air.type='highshelf';air.frequency.value=3500;air.gain.value=.5;
 const cv=new Float32Array(2049),t2=Math.tanh(1.2);for(let i=0;i<2049;i++){const x=i/1024-1;cv[i]=Math.tanh(1.2*x)/t2}
 sh.curve=cv;sh.oversample='none';
 inp.connect(cp);dry.connect(cp);cp.connect(mst);mst.connect(air);air.connect(sh);sh.connect(ctx.destination);
 bus={c:ctx,in:inp,dry};return inp;
}
function getDry(){getBus();return bus.dry}
function getWave(p){
 p=HARMONICS[p]?p:'flute';
 if(waves[p]&&waves[p].c===ctx)return waves[p].w;
 const H=HARMONICS[p],sum=H.reduce((a,b)=>a+b,0),re=new Float32Array(H.length+1),im=new Float32Array(H.length+1);
 H.forEach((a,i)=>{im[i+1]=a/sum});
 waves[p]={c:ctx,w:ctx.createPeriodicWave(re,im)};return waves[p].w;
}
function getNoise(){
 if(noiseBuf&&noiseBuf.c===ctx)return noiseBuf.b;
 const n=Math.floor(ctx.sampleRate*.04),b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);
 for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,4);
 noiseBuf={c:ctx,b};return b;
}
function ksBuf(f,bass){
 const sr=ctx.sampleRate,key=(bass?'b':'g')+Math.round(f*20),c=ksCache[key];
 if(c&&c.c===ctx)return c.b;
 const T=bass?Math.max(1.5,Math.min(4,4.2-f/200)):Math.max(1.6,Math.min(5,5.4-f/380));
 const dur=bass?4:Math.min(3.6,T*1.05+.3),n=Math.floor(sr*dur),b=ctx.createBuffer(1,n,sr),d=b.getChannelData(0); // -60 dB'den sonrası üretilmez
 const P=sr/f,N=Math.max(2,Math.floor(P-.6)),dl=P-N-.5,C=(1-dl)/(1+dl),rho=Math.min(.9996,Math.pow(.001,1/(f*T)));
 const buf=new Float32Array(N);let x=0,mean=0;
 for(let i=0;i<N;i++){const r=Math.random()*2-1;x=bass?x*.7+r*.3:x*.25+r*.75;buf[i]=x;mean+=x}
 mean/=N;for(let i=0;i<N;i++)buf[i]-=mean;
 const pp=Math.max(1,Math.floor(N*(bass?.28:.14)));
 for(let i=N-1;i>=pp;i--)buf[i]-=buf[i-pp]*.9;
 let mx=0;for(let i=0;i<N;i++)mx=Math.max(mx,Math.abs(buf[i]));
 for(let i=0;i<N;i++)buf[i]/=mx||1;
 let idx=0,apX=0,apY=0,prev=0;
 for(let i=0;i<n;i++){
  const s=buf[idx],nx=buf[idx+1<N?idx+1:0],a=(s+nx)*.5*rho,y=C*(a-apY)+apX;
  apX=a;apY=y;buf[idx]=y;d[i]=s-(bass?.55:.2)*prev;prev=s;idx=idx+1<N?idx+1:0}
 let m2=0;for(let i=0;i<n;i++)m2=Math.max(m2,Math.abs(d[i]));
 for(let i=0;i<n;i++)d[i]/=m2||1;
 ksCache[key]={c:ctx,b};return b;
}
function ksMissing(ms){if(!ctx)return 0;const s=new Set();ms.forEach(m=>{const f=ksFold(m);if(!ksHave(f))s.add(Math.round(f*20))});return s.size}
async function ksWarm(ms,o={}){
 if(!ctx)return;
 const todo=[],seen=new Set();
 ms.forEach(m=>{const f=ksFold(m),k=Math.round(f*20);if(!seen.has(k)){seen.add(k);todo.push(f)}});
 let t0=performance.now(),done=0;
 for(const f of todo){
  if(o.cancel&&o.cancel())return false;
  if(!ksHave(f))ksBuf(f,false);
  done++;if(o.onProg)o.onProg(done,todo.length);
  if(performance.now()-t0>(o.budget||8)){await new Promise(r=>setTimeout(r,0));t0=performance.now()}
 }
 return true}
function bassVoice(m,len,t,vel,dest){
 let f=freq(m);while(f<41)f*=2;
 const o=ctx.createOscillator(),lp=ctx.createBiquadFilter(),out=ctx.createGain();
 const lowComp=Math.min(1.5,Math.max(1,Math.pow(110/Math.max(40,f),.35)));
 const pk=Math.min(.72,.36*vel*lowComp),att=.006,rel=.14,end=t+len+rel*7; // bas vurgusu hafifçe kısıldı (~-1,3 dB)
 o.setPeriodicWave(getWave('bass'));o.frequency.value=f;
 lp.type='lowpass';lp.Q.value=.7;
 lp.frequency.setValueAtTime(Math.min(3600,f*9),t);
 lp.frequency.setTargetAtTime(Math.max(f*2.5,260),t+.01,.22);
 out.gain.setValueAtTime(0,t);out.gain.linearRampToValueAtTime(pk,t+att);
 out.gain.setTargetAtTime(pk*.5,t+att,.7);out.gain.setTargetAtTime(0,t+len,rel);
 o.connect(lp);lp.connect(out);out.connect(dest);o.start(t);o.stop(end);
}
function pluck(m,len,t,vel,dest,bass){
 if(bass)return bassVoice(m,len,t,vel,dest);
 let f=freq(m);if(bass){while(f<41)f*=2}else{while(f<75)f*=2}
 const src=ctx.createBufferSource(),out=ctx.createGain(),bd=ctx.createBiquadFilter();
 // Telefon hoparlörü için pes notalarda genlik telafisi (piyanodaki gibi)
 const lowComp=bass?Math.min(1.7,Math.max(1,Math.pow(110/Math.max(40,f),.4))):1;
 const pk=Math.min(.9,(bass?.5:.42)*vel*lowComp),rel=bass?.2:.28;
 src.buffer=ksBuf(f,bass);
 bd.type='peaking';bd.frequency.value=bass?160:105;bd.gain.value=bass?3:4;bd.Q.value=1.2;
 out.gain.setValueAtTime(0,t);out.gain.linearRampToValueAtTime(pk,t+.003);out.gain.setTargetAtTime(0,t+len,rel);
 src.connect(bd);bd.connect(out);out.connect(dest);src.start(t);src.stop(t+len+rel*6);
}
function bassFlute(m,len,t,vel,dest){
 // Bas flüt (Do3 ≈ 131 Hz'e kadar iner): koyu, nefesli, temel sesi güçlü; flütten yavaş atak ve ince/geç titreşim.
 // Seviye melodi flütüne yakın tutulur; yalnızca telefon hoparlörünün pes duyarsızlığı için hafif telafi uygulanır.
 let f=freq(m);while(f<128)f*=2;
 const lowComp=Math.min(2,Math.max(1,Math.pow(261/f,.75)));
 const pk=.5*vel*.25*lowComp*BF_LEVEL,att=.055,sus=.9,tau=Math.max(.6,1.7-f/900),rel=.18,end=t+len+rel*6;
 const out=ctx.createGain(),o=ctx.createOscillator(),lp=ctx.createBiquadFilter();
 out.gain.setValueAtTime(0,t);
 out.gain.linearRampToValueAtTime(pk,t+att);
 out.gain.setTargetAtTime(pk*sus,t+att,tau);
 out.gain.setTargetAtTime(0,t+len,rel);
 out.connect(dest);
 o.setPeriodicWave(getWave('bassflute'));o.frequency.value=f;
 lp.type='lowpass';lp.frequency.value=Math.min(4200,f*5+700);lp.Q.value=.5;
 o.connect(lp);lp.connect(out);o.start(t);o.stop(end);
 if(len>.4){ // vibrato: yavaş giriş, flütten daha ince
  const lfo=ctx.createOscillator(),lg=ctx.createGain();
  lfo.frequency.value=4.4+Math.random()*.3;
  lg.gain.setValueAtTime(0,t);
  lg.gain.setValueAtTime(0,t+att+.35);
  lg.gain.linearRampToValueAtTime(f*.0016,t+att+.8);
  lfo.connect(lg);lg.connect(o.frequency);lfo.start(t);lfo.stop(end);
 }
 { // nefes: atakta alçak bantlı kısa gürültü
  const src=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain();
  src.buffer=getNoise();
  bp.type='bandpass';bp.frequency.value=Math.min(1800,f*2);bp.Q.value=1.2;
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(.05*vel,t+.02);
  g.gain.setTargetAtTime(0,t+.03,.07);
  src.connect(bp);bp.connect(g);g.connect(dest);
  src.start(t);src.stop(t+.3);
 }
}
function stylophone(m,len,t,vel,dest){
 // Stylophone: tek osilatörlü, testere dişi (sawtooth) elektronik ses.
 // Zarf yok denecek kadar: anında atak, sabit seviye, kısa ve kesik bırakış (cihazın kalem-tuş hissi).
 // Rezonanslı low-pass ile genizsi/vızıltılı karakter; belirgin ve hızlı vibrato (cihazın vibrato anahtarı gibi).
 const f=freq(m);
 const lowComp=Math.min(1.6,Math.max(1,Math.pow(220/Math.max(55,f),.4)));
 const pk=Math.min(.5,.5*vel*.2*lowComp),att=.004,rel=.03,end=t+len+rel*8;
 const o=ctx.createOscillator(),lp=ctx.createBiquadFilter(),out=ctx.createGain();
 o.type='sawtooth';o.frequency.value=f;
 lp.type='lowpass';lp.frequency.value=Math.min(7000,f*8+900);lp.Q.value=2.2;
 out.gain.setValueAtTime(0,t);
 out.gain.linearRampToValueAtTime(pk,t+att);
 out.gain.setTargetAtTime(0,t+len,rel);
 o.connect(lp);lp.connect(out);out.connect(dest);o.start(t);o.stop(end);
 if(len>.12){ // vibrato: hızlı giriş, derin (~12 sent). Derinliği değiştirmek için 0.007 çarpanını ayarla.
  const lfo=ctx.createOscillator(),lg=ctx.createGain();
  lfo.frequency.value=6.2+Math.random()*.3;
  lg.gain.setValueAtTime(0,t);
  lg.gain.setValueAtTime(0,t+.08);
  lg.gain.linearRampToValueAtTime(f*.007,t+.25);
  lfo.connect(lg);lg.connect(o.frequency);lfo.start(t);lfo.stop(end);
 }
}
// Keman dalga şekli: gövde/formant etkisi harmonik genliklerine önceden işlenir (düğüm başına filtre gerekmez).
// Alçak ve yüksek bölge için iki ayrı tablo; RMS'e göre normalize edilir.
function getViolinWave(hi){
 const key=hi?'violinHi':'violinLo';
 if(waves[key]&&waves[key].c===ctx)return waves[key].w;
 const N=hi?12:24,re=new Float32Array(N+1),im=new Float32Array(N+1);
 let ss=0;
 for(let n=1;n<=N;n++){
  let a=1/Math.pow(n,hi?1.2:.9);
  if(!hi){a*=1+.9*Math.exp(-Math.pow((n-10)/3,2))+.45*Math.exp(-Math.pow((n-2)/1.2,2))} // köprü tepesi + gövde
  im[n]=a;ss+=a*a;
 }
 const k=.55/Math.sqrt(ss/2);
 for(let n=1;n<=N;n++)im[n]*=k;
 waves[key]={c:ctx,w:ctx.createPeriodicWave(re,im)};return waves[key].w;
}
function violin(m,len,t,vel,dest){
 // KEMAN (hafif sürüm) — telefonda kasmaması için nota başına yalnızca ~4 düğüm:
 // tek osilatör (hazır keman dalga tablosu) + zarf + gecikmeli vibrato.
 // Yumuşak yay atağı ve atakta hafif aşağıdan giriş (perde kayması) korunur.
 const f=freq(m);
 const lowComp=Math.min(1.5,Math.max(1,Math.pow(220/Math.max(110,f),.35)));
 const pk=Math.min(.5,.5*vel*.24*lowComp);
 const att=Math.min(.09,Math.max(.03,len*.3)),rel=.09,end=t+len+rel*8;
 const out=ctx.createGain(),o=ctx.createOscillator();
 o.setPeriodicWave(getViolinWave(f>=523));
 o.frequency.setValueAtTime(f*.988,t);
 o.frequency.exponentialRampToValueAtTime(f,t+.045);
 out.gain.setValueAtTime(0,t);
 out.gain.linearRampToValueAtTime(pk,t+att);
 out.gain.setTargetAtTime(pk*.9,t+att,.25);
 out.gain.setTargetAtTime(0,t+len,rel);
 o.connect(out);out.connect(dest);o.start(t);o.stop(end);
 if(len>.3){ // gecikmeli vibrato (~±15 sent, 5-6 Hz)
  const lfo=ctx.createOscillator(),lg=ctx.createGain();
  lfo.frequency.value=5.2+Math.random()*.7;
  lg.gain.setValueAtTime(0,t);lg.gain.setValueAtTime(0,t+.18);
  lg.gain.linearRampToValueAtTime(f*.0085,t+.55);
  lfo.connect(lg);lg.connect(o.frequency);lfo.start(t);lfo.stop(end);
 }
}
// ---- Piyano motoru: her perde bir kez hesaplanır, sonra önbellekten çalınır ----
// Modellenenler: tel sertliği (hafif uyumsuz harmonikler), çekicin vurduğu nokta,
// tizlerin daha çabuk sönmesi, hafif akortsuz çift tel (vuruntu + iki aşamalı sönüm), çekiç sesi.
const PIANO_SR=22050,pianoCache=new Map();
function pianoData(f){
 const sr=PIANO_SR,m=69+12*Math.log2(f/440);
 const tau=Math.max(.3,Math.min(3.2,1.6*Math.pow(220/f,.5))); // temel sesin sönüm süresi
 const n=Math.floor(sr*Math.min(6,Math.max(1.5,tau*3.5))),d=new Float32Array(n);
 const B=.00012*Math.pow(2,(m-36)/18),fc=Math.max(900,Math.min(3200,700+f*4));
 for(let h=1;h<=48;h++){
  const fh=h*f*Math.sqrt(1+B*h*h);if(fh>sr*.45)break;
  // 1/8 noktasından vuruş, yumuşak keçe çekiç, pes uçta zayıf kalan ses tahtası
  const amp=(.08+Math.abs(Math.sin(Math.PI*h/8)))/Math.pow(h,.85)/(1+(fh/fc)**2)*(fh*fh/(fh*fh+110*110));
  if(amp<.0008)continue;
  const th=tau/(1+Math.pow(fh/1500,1.3)+.07*(h-1));
  for(const [cents,a,k] of [[-.7,.62,.45],[.8,.38,1.7]]){
   const w=2*Math.PI*fh*Math.pow(2,cents/1200)/sr,c=2*Math.cos(w),r=Math.exp(-1/(th*k*sr));
   const len=Math.min(n,Math.ceil(th*k*sr*7)),ph=h*h*.7; // faz dağıtımı: sert tepe oluşmasın
   let y1=Math.sin(ph-w),y2=Math.sin(ph-2*w),e=amp*a;
   for(let i=0;i<len;i++){const y=c*y1-y2;y2=y1;y1=y;d[i]+=y*e;e*=r}
  }
 }
 // Ses yüksekliğini perdeler arasında dengele (tepe değil, ilk 0,3 sn'nin ortalaması)
 let sq=0;const q=Math.min(n,Math.floor(sr*.3));for(let i=0;i<q;i++)sq+=d[i]*d[i];
 const g=.2/(Math.sqrt(sq/q)||1);for(let i=0;i<n;i++)d[i]*=g;
 let lp=0;const nk=Math.min(.6,.08+f/3000);
 for(let i=0;i<sr*.03;i++){lp+=nk*(Math.random()*2-1-lp);d[i]+=lp*.18*Math.exp(-i/(sr*.006))}
 const at=Math.floor(sr*.003),fo=Math.floor(sr*.08);
 for(let i=0;i<at;i++)d[i]*=i/at;
 for(let i=0;i<fo;i++)d[n-1-i]*=i/fo;
 let mx=0;for(let i=0;i<n;i++)mx=Math.max(mx,Math.abs(d[i]));
 if(mx>1)for(let i=0;i<n;i++)d[i]/=mx;
 return d;
}
function pianoBuf(f){
 const key=Math.round(f*20);let b=pianoCache.get(key);
 if(!b){const d=pianoData(f);b=ctx.createBuffer(1,d.length,PIANO_SR);b.getChannelData(0).set(d);pianoCache.set(key,b)}
 return b;
}
// Çalmadan önce eksik perdeleri hazırla; arada arayüze nefes aldır.
async function pianoWarm(ms){
 let t0=performance.now();
 for(const m of new Set(ms)){pianoBuf(freq(m));if(performance.now()-t0>40){await new Promise(r=>setTimeout(r));t0=performance.now()}}
}
function piano(m,len,t,vel,dest){
 const f=freq(m),src=ctx.createBufferSource(),g=ctx.createGain(),rel=Math.max(.05,Math.min(.12,.09*Math.sqrt(220/f)));
 src.buffer=pianoBuf(f);
 g.gain.setValueAtTime(.62*vel,t);
 g.gain.setTargetAtTime(0,t+len,rel); // susturucu keçe
 src.connect(g);g.connect(dest);src.start(t);src.stop(t+len+rel*7);
}
// ---- Elektro gitar: tel (Karplus-Strong) → manyetik mikrofon → lambalı amfi → hoparlör dolabı ----
// Her (tip, perde) çifti bir kez hesaplanıp önbelleğe alınır (piyanodaki gibi). Amfi doygunluğu tampona işlendiği için
// nota söndükçe ses kendiliğinden temizlenir; gerçek amfideki "vuruş şiddetine duyarlı" his budur.
// Tipleri tek yerden ayarlamak için aşağıdaki tabloyu değiştir:
//  T: sustain çarpanı · dur: en uzun tampon (sn) · b: tel parlaklığı (küçük = daha parlak) · pp: vuruş/mikrofon konumu
//  pk: mikrofon rezonansı [Hz, Q, dB] · plp: mikrofon üst kesimi · pre: amfi öncesi pes kesim (sıkı distorsiyon için)
//  drive/bias: amfi doygunluğu (1 ≈ temiz, 3 ≈ hafif kırık, 20+ ≈ sert) · g2: ikinci doygunluk katı (isteğe bağlı)
//  cab: dolap orta/pes ayarları [Hz, Q, dB] · hp/lp: dolap kesimleri · rel: tuş bırakınca sönme · lvl: seviye
const EG_SR=44100,egCache=new Map();
const EGP={
 clean:     {T:1,   dur:3.6,b:.40,pp:.10,pk:[3000,1.2,2],plp:8000,pre:0,  drive:.8, bias:.03,cab:[[160,1,1],[2200,1,1.5]],            hp:80, lp:7000,rel:.14,lvl:.55,prog:27},
 crunch:    {T:1,   dur:3.6,b:.42,pp:.11,pk:[2800,1.3,4],plp:6500,pre:0,  drive:3.2,bias:.12,cab:[[140,1,2],[1800,1,3]],              hp:85, lp:4800,rel:.14,lvl:.50,prog:29},
 overdrive: {T:1.2, dur:3.8,b:.43,pp:.11,pk:[2500,1.3,5],plp:6000,pre:90, drive:7,  bias:.15,cab:[[150,1,2],[1500,1,4]],              hp:85, lp:4600,rel:.14,lvl:.49,prog:29},
 distortion:{T:1.6, dur:3.8,b:.44,pp:.10,pk:[2800,1.3,3],plp:6000,pre:140,drive:20, bias:.20,g2:2.5,cab:[[120,1,3],[900,1,-2],[2500,1,3]],hp:100,lp:4200,rel:.10,lvl:.45,prog:30},
 fuzz:      {T:1.9, dur:3.8,b:.45,pp:.12,pk:[2200,1,2],  plp:5000,pre:180,drive:45, bias:.35,g2:6,  cab:[[1200,1,3]],                       hp:100,lp:3600,rel:.09,lvl:.42,prog:30},
 jazz:      {T:1,   dur:3.6,b:.50,pp:.17,pk:[1800,1,2],  plp:3800,pre:0,  drive:.8, bias:.02,cab:[[220,1,3],[1200,1,1]],               hp:70, lp:3600,rel:.17,lvl:.50,prog:26},
 muted:     {T:.22, dur:1.4,b:.50,pp:.12,pk:[2000,1,2],  plp:4500,pre:0,  drive:2.6,bias:.10,cab:[[160,1,3],[1000,1,2]],               hp:90, lp:3000,rel:.05,lvl:.55,prog:28}
};
const egTypeOf=()=>{const t=layers[0]&&layers[0].egt;return EGP[t]?t:'crunch'};
const isGtr=p=>p==='guitar'||p==='eguitar';
const egFold=m=>{let f=freq(m);while(f<75)f*=2;return f};
function egBq(type,f,q,sr,g){ // RBJ biquad: [b0,b1,b2,a1,a2]
 const w=2*Math.PI*f/sr,c=Math.cos(w),a=Math.sin(w)/(2*q);let b0,b1,b2,a0,a1,a2;
 if(type==='peak'){const A=Math.pow(10,g/40);b0=1+a*A;b1=-2*c;b2=1-a*A;a0=1+a/A;a1=-2*c;a2=1-a/A}
 else{a0=1+a;a1=-2*c;a2=1-a;if(type==='lp'){b0=(1-c)/2;b1=1-c;b2=b0}else{b0=(1+c)/2;b1=-(1+c);b2=b0}}
 return[b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];
}
function egRun(d,k){let x1=0,x2=0,y1=0,y2=0;const[b0,b1,b2,a1,a2]=k;for(let i=0;i<d.length;i++){const x=d[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;d[i]=y}}
function egData(f,type){
 const q0=EGP[type]||EGP.crunch,sr=EG_SR,T=Math.max(2.6,Math.min(5,5.6-f/350))*q0.T,n=Math.floor(sr*Math.min(q0.dur,T*.9+.3)),d=new Float32Array(n);
 // 1) Tel: gürültü darbesiyle uyarılan gecikme hattı. b<0,5: üst sesler daha uzun yaşar (çelik tel)
 const b=q0.b,P=sr/f,N=Math.max(2,Math.floor(P-b-.1)),dl=P-N-b,C=(1-dl)/(1+dl),rho=Math.min(.99985,Math.pow(.001,1/(f*T)));
 const buf=new Float32Array(N);let x=0,mean=0;
 for(let i=0;i<N;i++){const r=Math.random()*2-1;x=x*.45+r*.55;buf[i]=x;mean+=x}
 mean/=N;for(let i=0;i<N;i++)buf[i]-=mean;
 const pp=Math.max(1,Math.floor(N*q0.pp)); // tel üzerindeki vuruş noktası: bazı harmonikleri söndürür
 for(let i=N-1;i>=pp;i--)buf[i]-=buf[i-pp]*.9;
 let mx=0;for(let i=0;i<N;i++)mx=Math.max(mx,Math.abs(buf[i]));for(let i=0;i<N;i++)buf[i]/=mx||1;
 let idx=0,apX=0,apY=0,prev=0;
 for(let i=0;i<n;i++){
  const s0=buf[idx],nx=buf[idx+1<N?idx+1:0],a=(s0*(1-b)+nx*b)*rho,y=C*(a-apY)+apX;
  apX=a;apY=y;buf[idx]=y;d[i]=s0-.35*prev;prev=s0;idx=idx+1<N?idx+1:0;
 }
 // 2) Mikrofon: rezonans tepesi + üst kesim; yüksek kazançlı amfilerde girişte pes kesim (sıkı, çamursuz vuruş)
 egRun(d,egBq('peak',q0.pk[0],q0.pk[1],sr,q0.pk[2]));egRun(d,egBq('lp',q0.plp,.7,sr));
 if(q0.pre)egRun(d,egBq('hp',q0.pre,.7,sr));
 // 3) Amfi: ilk 60 ms'nin tepesini 1'e getir, sonra sür. Asimetrik tanh çift harmonik ekler (lamba sıcaklığı).
 mx=0;for(let i=0;i<Math.min(n,sr*.06);i++)mx=Math.max(mx,Math.abs(d[i]));
 const pre=q0.drive/(mx||1),bias=q0.bias,off=Math.tanh(bias),g2=q0.g2||0;
 const sh=v=>{let y=Math.tanh(pre*v+bias)-off;if(g2)y=Math.tanh(g2*y+.05)-.04996;return y};
 // 2x aşırı örnekleme: doygunluğun ürettiği yüksek harmonikler alçak seslere katlanmasın
 const u=new Float32Array(n*2);
 for(let i=0;i<n;i++){const a0=d[i],a1=i+1<n?d[i+1]:0;u[2*i]=sh(a0);u[2*i+1]=sh((a0+a1)/2)}
 const sr2=sr*2;egRun(u,egBq('lp',14000,.7,sr2));egRun(u,egBq('lp',14000,.7,sr2));
 for(let i=0;i<n;i++)d[i]=u[2*i];
 // 4) Hoparlör dolabı
 egRun(d,egBq('hp',q0.hp,.7,sr));for(const[fc,q,g]of q0.cab)egRun(d,egBq('peak',fc,q,sr,g));
 egRun(d,egBq('lp',q0.lp,.8,sr));egRun(d,egBq('lp',q0.lp,.8,sr));
 // 5) Seviyeyi perdeler ve tipler arasında eşitle (ilk 0,3 sn ortalaması), uçları yumuşat
 let sq=0;const q=Math.min(n,Math.floor(sr*.3));for(let i=0;i<q;i++)sq+=d[i]*d[i];
 const g=.22/(Math.sqrt(sq/q)||1);for(let i=0;i<n;i++)d[i]*=g;
 const at=Math.floor(sr*.002),fo=Math.floor(sr*.08);
 for(let i=0;i<at;i++)d[i]*=i/at;for(let i=0;i<fo;i++)d[n-1-i]*=i/fo;
 mx=0;for(let i=0;i<n;i++)mx=Math.max(mx,Math.abs(d[i]));
 if(mx>1)for(let i=0;i<n;i++)d[i]/=mx;
 return d;
}
function egBuf(f,type){
 type=type||egTypeOf();const key=type+':'+Math.round(f*20);let b=egCache.get(key);
 if(!b){const d=egData(f,type);b=(ctx||(ctx=mkCtx())).createBuffer(1,d.length,EG_SR);b.getChannelData(0).set(d);egCache.set(key,b)}
 return b;
}
function egPrune(type){for(const k of[...egCache.keys()])if(!k.startsWith(type+':'))egCache.delete(k)} // tip değişince eskileri bellekten at
async function egWarm(ms){
 const ty=egTypeOf();let t0=performance.now();
 for(const m of new Set(ms)){egBuf(egFold(m),ty);if(performance.now()-t0>40){await new Promise(r=>setTimeout(r));t0=performance.now()}}
}
function eguitar(m,len,t,vel,dest){
 const ty=egTypeOf(),q0=EGP[ty],src=ctx.createBufferSource(),g=ctx.createGain(),rel=q0.rel;
 src.buffer=egBuf(egFold(m),ty);
 g.gain.setValueAtTime(q0.lvl*vel,t);g.gain.setTargetAtTime(0,t+len,rel);
 src.connect(g);g.connect(dest);src.start(t);src.stop(t+len+rel*7);
}
// ---- Elektro gitarın yanındaki bas: seçili tipe göre bas gitar (parmak, kırık, distorsiyon, caz, boğuk) ----
// Kırık tiplerde bas, temiz ve kırık sesin karışımıdır: pes uç ezilmez, vuruş ve tını kırılır.
// drive/mix: doygunluk miktarı ve kırık yolun payı · a/amax: filtrenin başlangıç açıklığı · e/emin: filtrenin sönerken vardığı yer
// tl: filtre kapanma hızı · att: atak · sus/tg: ses seviyesinin yerleştiği düzey ve hızı · rel: bırakınca sönme · lvl: seviye
const EBP={
 clean:     {drive:0, mix:0,  a:9, amax:3600,e:2.5,emin:260,tl:.22,att:.006,sus:.5, tg:.7, rel:.14,lvl:.36},
 crunch:    {drive:2, mix:.5, a:10,amax:3800,e:3,  emin:300,tl:.25,att:.006,sus:.5, tg:.8, rel:.14,lvl:.34},
 overdrive: {drive:4, mix:.6, a:10,amax:3800,e:3.2,emin:320,tl:.3, att:.006,sus:.55,tg:.9, rel:.14,lvl:.32},
 distortion:{drive:9, mix:.65,a:11,amax:4200,e:3.5,emin:360,tl:.4, att:.005,sus:.65,tg:1.2,rel:.12,lvl:.28},
 fuzz:      {drive:20,mix:.8, a:8, amax:3000,e:3,  emin:300,tl:.5, att:.005,sus:.8, tg:2,  rel:.10,lvl:.25},
 jazz:      {drive:0, mix:0,  a:5, amax:1800,e:1.8,emin:180,tl:.3, att:.012,sus:.45,tg:.6, rel:.18,lvl:.40},
 muted:     {drive:1.5,mix:.3,a:4, amax:1500,e:2,  emin:200,tl:.1, att:.005,sus:.15,tg:.12,rel:.05,lvl:.42}
};
const ebCv={};
function ebCurve(d){
 if(ebCv[d])return ebCv[d];
 const n=2049,c=new Float32Array(n),bi=d>8?.12:.05,nm=Math.tanh(d+bi)-Math.tanh(bi)||1;
 for(let i=0;i<n;i++){const x=i/1024-1;c[i]=(Math.tanh(d*x+bi)-Math.tanh(bi))/nm}
 return ebCv[d]=c;
}
function ebass(m,len,t,vel,dest){
 const q=EBP[egTypeOf()]||EBP.clean;
 let f=freq(m);while(f<41)f*=2;
 const o=ctx.createOscillator(),lp=ctx.createBiquadFilter(),out=ctx.createGain();
 const lowComp=Math.min(1.5,Math.max(1,Math.pow(110/Math.max(40,f),.35)));
 const pk=Math.min(.72,q.lvl*vel*lowComp),end=t+len+q.rel*7;
 o.setPeriodicWave(getWave('bass'));o.frequency.value=f;
 lp.type='lowpass';lp.Q.value=.7;
 lp.frequency.setValueAtTime(Math.min(q.amax,f*q.a),t);
 lp.frequency.setTargetAtTime(Math.max(f*q.e,q.emin),t+.01,q.tl);
 out.gain.setValueAtTime(0,t);out.gain.linearRampToValueAtTime(pk,t+q.att);
 out.gain.setTargetAtTime(pk*q.sus,t+q.att,q.tg);out.gain.setTargetAtTime(0,t+len,q.rel);
 o.connect(lp);
 if(q.mix>0){
  const dry=ctx.createGain(),wet=ctx.createGain(),sh=ctx.createWaveShaper(),cab=ctx.createBiquadFilter();
  dry.gain.value=1-q.mix;wet.gain.value=q.mix;sh.curve=ebCurve(q.drive);sh.oversample='2x';
  cab.type='lowpass';cab.frequency.value=3200;cab.Q.value=.7; // bas dolabı: kırık yolun cızırtısını alır
  lp.connect(dry);dry.connect(out);lp.connect(sh);sh.connect(cab);cab.connect(wet);wet.connect(out);
 }else lp.connect(out);
 out.connect(dest);o.start(t);o.stop(end);
}
function voice(m,len,t,vel,dest,prof,cs){
 // cs: aynı anda çalan nota sayısı. Gitar akorunda her sesin payı 1/√cs: toplam seviye sabit kalır, bus sıkıştırıcısı pompalamaz.
 if(prof==='guitar'||prof==='bass')return pluck(m,len,t,prof==='guitar'&&cs>1?vel/Math.sqrt(cs):vel,dest,prof==='bass');
 if(prof==='ebass')return ebass(m,len,t,vel,dest);
 if(prof==='eguitar')return eguitar(m,len,t,cs>1?vel/Math.sqrt(cs):vel,dest);
 if(prof==='recorder')return recorder(m,len,t,vel,dest);
 if(prof==='bassflute')return bassFlute(m,len,t,vel,dest);
 if(prof==='stylophone')return stylophone(m,len,t,cs>1?vel/Math.sqrt(cs):vel,dest);
 if(prof==='violin')return violin(m,len,t,cs>1?vel/Math.sqrt(cs):vel,dest);
 if(prof==='piano')return piano(m,len,t,cs>1?vel/Math.pow(cs,.35):vel,dest);
 const f=freq(m);
 // FLÜT — sıcak, nefesli, tepeye yakın sustain
 // Gerçek flüt C4'ün (~262 Hz) altına inemez: daha pest notalar oktav yukarı katlanır
 const fl=(()=>{let x=f;while(x<261)x*=2;return x})();
 const pk=.5*vel*.25,att=.030,sus=.88,tau=Math.max(.5,1.5-fl/1200),rel=.14,end=t+len+rel*6;
 const out=ctx.createGain(),o=ctx.createOscillator();
 out.gain.setValueAtTime(0,t);
 out.gain.linearRampToValueAtTime(pk,t+att);
 out.gain.setTargetAtTime(pk*sus,t+att,tau);
 out.gain.setTargetAtTime(0,t+len,rel);
 out.connect(dest);
 o.setPeriodicWave(getWave('flute'));o.frequency.value=fl;
 // Sıcak low-pass: flüt spektrumu yüksek frekansta yuvarlanır
 const lp=ctx.createBiquadFilter();
 lp.type='lowpass';lp.frequency.value=Math.min(9000,fl*7+1500);lp.Q.value=.4;
 o.connect(lp);lp.connect(out);o.start(t);o.stop(end);
 // Vibrato: yumuşak giriş (250 ms sonra başlar)
 if(len>.3){
  const lfo=ctx.createOscillator(),lg=ctx.createGain();
  lfo.frequency.value=4.8+Math.random()*.3;
  lg.gain.setValueAtTime(0,t);
  lg.gain.setValueAtTime(0,t+att+.25);
  lg.gain.linearRampToValueAtTime(fl*.0020,t+att+.55);
  lfo.connect(lg);lg.connect(o.frequency);lfo.start(t);lfo.stop(end);
 }
 // Chiff: yumuşak atak nefesi (kendi zarfıyla doğrudan çıkışa)
 if(fl>150){
  const src=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain();
  src.buffer=getNoise();
  bp.type='bandpass';bp.frequency.value=fl*1.5;bp.Q.value=2;
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(.045*vel,t+.015);
  g.gain.setTargetAtTime(0,t+.02,.05);
  src.connect(bp);bp.connect(g);g.connect(dest);
  src.start(t);src.stop(t+.2);
 }
}
function recorder(m,len,t,vel,dest){
 // Blok flüt: yan flütten daha saf ve düz tını; hızlı "tü" atağı, vibratosuz.
 let f=freq(m);while(f<261)f*=2;
 const pk=.5*vel*.25,att=.018,rel=.06,end=t+len+rel*7;
 const out=ctx.createGain(),o=ctx.createOscillator();
 out.gain.setValueAtTime(0,t);
 out.gain.linearRampToValueAtTime(pk,t+att);
 out.gain.setTargetAtTime(pk*.93,t+att,.4);
 out.gain.setTargetAtTime(0,t+len,rel);
 out.connect(dest);
 o.setPeriodicWave(getWave('recorder'));
 o.frequency.setValueAtTime(f*.988,t);o.frequency.setTargetAtTime(f,t,.012); // üflemenin ilk anında hafif pes giriş
 o.connect(out);o.start(t);o.stop(end);
 const src=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain(); // dil vuruşu
 src.buffer=getNoise();
 bp.type='bandpass';bp.frequency.value=Math.min(6000,f*3);bp.Q.value=3;
 g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(.07*vel,t+.006);
 g.gain.setTargetAtTime(0,t+.01,.018);
 src.connect(bp);bp.connect(g);g.connect(dest);
 src.start(t);src.stop(t+.1);
}
function voiceProfileForLayer(k){
 const layer=layers[k];
 // Fa anahtarlı ikinci katman: ayrı bir bas enstrümanı değil,
 // aynı piyano tınısı; peslik yalnızca notanın MIDI frekansından gelir.
 if(k===1&&layer?.clef==='F'){const v=layers[0]?.voice;return v==='eguitar'?'ebass':v==='guitar'?'bass':v==='piano'?'piano':v==='stylophone'?'stylophone':v==='violin'?'violin':'bassflute'} // flüt melodisinde bas katman: bas flüt (piyano değil)
 const p=layer?.voice||(k===1?layers[0]?.voice:null)||'flute';
 return p==='flute'&&k<2&&layers[0]?.flt==='recorder'?'recorder':p;
}
function beep(m,len,w=0,k,cs){
 const dest=(k!=null&&lgs[k])||outNode||getBus();
 if(ctx.state==='suspended')ctx.resume();
 const index=k==null?L:k;
 voice(m,len,ctx.currentTime+w,k==null?(layers[L].vol??100)/100:1,dest,voiceProfileForLayer(index),cs);
}
// Bir olayın seslerini çalma kuyruğuna ekler. Gitar akorunda: alttan üste hafif strum + akor kazancı (cs).
function queueNotes(q,e,k,w,d){
 const ms=midis(e),gt=ms.length>1&&isGtr(voiceProfileForLayer(k)),srt=gt?ms.slice().sort((a,b)=>a-b):ms;
 srt.forEach((m,j)=>{const off=gt?j*GUITAR_STRUM:0;q.push({w:w+off,m,l:Math.max(.05,d*.95-off),k,cs:ms.length})});
}
// Editörde/önizlemede bir olayın tüm seslerini çalar (aynı kural).
function previewNotes(e,len){
 const ms=midis(e),gt=ms.length>1&&isGtr(voiceProfileForLayer(L)),srt=gt?ms.slice().sort((a,b)=>a-b):ms;
 srt.forEach((m,j)=>beep(m,len,gt?j*GUITAR_STRUM:0,null,ms.length));
}
function metroClick(w=0,accent=false){
 const t=ctx.currentTime+w,dest=mNode||getDry();
 const osc=ctx.createOscillator(),gain=ctx.createGain();
 osc.type='sine';osc.frequency.setValueAtTime(accent?1650:1250,t);
 osc.frequency.exponentialRampToValueAtTime(accent?1050:820,t+.028);
 gain.gain.setValueAtTime(.0001,t);
 gain.gain.exponentialRampToValueAtTime(accent?.72:.48,t+.002);
 gain.gain.exponentialRampToValueAtTime(.0001,t+.055);
 osc.connect(gain);gain.connect(dest);osc.start(t);osc.stop(t+.06);
}
function seqOf(arr,st){const old=ev;ev=arr;try{return seq(st)}finally{ev=old}}
function timeline(arr){const out=[];let t=0;seqOf(arr,0).forEach(i=>{out.push({i,t,e:arr[i]});t+=arr[i].u});return out}
function tempoPts(){const m=new Map();layers.forEach(l=>timeline(l.ev).forEach(x=>{if(+x.e.tp>0)m.set(Math.round(x.t*1e6)/1e6,+x.e.tp)}));return[...m].sort((a,b)=>a[0]-b[0]).map(([b,bpm])=>({b,bpm}))}
function mkTM(b0,k){
 const sg=[];let b=0,bp=b0,s=0;
 tempoPts().forEach(p=>{if(p.b>b+1e-9){sg.push({b,s,bp});s+=(p.b-b)*60/bp;b=p.b}bp=p.bpm*k});
 sg.push({b,s,bp});
 const sI=x=>{let i=sg.length-1;while(i>0&&x<sg[i].b-1e-9)i--;return i},tI=t=>{let i=sg.length-1;while(i>0&&t<sg[i].s-1e-9)i--;return i};
 return{sec:x=>{const g=sg[sI(x)];return g.s+(x-g.b)*60/g.bp},beat:t=>{const g=sg[tI(t)];return g.b+(t-g.s)*g.bp/60},bpmAt:x=>sg[sI(x)].bp}}
// Ses motoru (özellikle Bluetooth kulaklıkta) ilk açılışta geç uyanır. Saati gerçekten akmaya
// başlamadan çalarsak ses geriden gelir ama görüntü gelmez; kulaklık gecikmesi boşa gider.
let ctxWarm=false,playStarting=false;
async function audioReady(){
 ctx=ctx||mkCtx();getBus();
 if(ctx.state!=='running'){ctxWarm=false;try{await ctx.resume()}catch(e){}}
 if(ctxWarm)return;
 const c0=ctx.currentTime,p0=performance.now();
 while(ctx.currentTime-c0<.3&&performance.now()-p0<1500)await new Promise(r=>setTimeout(r,20));
 ctxWarm=ctx.currentTime-c0>=.3;
}
// Kulaklık modu açıksa ses motorunu ilk dokunuşta uyandır ki Çal'a basınca beklemesin.
for(const t of['pointerdown','keydown'])document.addEventListener(t,()=>{if(prompterState.audioLatency>0&&!ctxWarm)audioReady().catch(()=>{})},true);
// ---- Bildirim paneli / kilit ekranı oynatma kontrolü (Media Session) ----
// Tarayıcılar yalnızca <audio>/<video> öğesi çalarken bildirim gösterir; Web Audio tek başına yetmez.
// Bu yüzden oynatma sürerken duyulmayan, döngüdeki bir ses öğesi çalıyoruz.
let mPos=0,mEl=null,mTick=0,mHand=false,mSeekA=null,mSeekD=0,mSeekT=0;
const MS='mediaSession' in navigator&&typeof MediaMetadata!=='undefined';
function mediaEl(){
 if(mEl)return mEl;
 const sr=8000,n=sr*10,b=new DataView(new ArrayBuffer(44+n*2)),w=(o,t)=>{for(let i=0;i<t.length;i++)b.setUint8(o+i,t.charCodeAt(i))};
 w(0,'RIFF');b.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,sr,true);b.setUint32(28,sr*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,n*2,true);
 for(let i=0;i<n;i+=2)b.setInt16(44+i*2,1,true); // 1 LSB: duyulmaz ama tamamen "boş" da değil
 mEl=new Audio(URL.createObjectURL(new Blob([b],{type:'audio/wav'})));mEl.loop=true;return mEl;
}
const mediaTitle=()=>(($('nm')&&$('nm').value)||($('pieceTitle')&&$('pieceTitle').value)||'').trim()||'Adsız partisyon';
function mediaSync(){ // bildirimdeki ilerleme çubuğu
 if(!MS||!mEl)return;
 try{
  const tm=mkTM(+$('bpm').value||120,1),dur=Math.max(1,tm.sec(totB())),pos=Math.max(0,Math.min(dur,tm.sec(playing?curPos():mPos)));
  navigator.mediaSession.setPositionState({duration:dur,playbackRate:1,position:pos});
 }catch(e){}
}
function mediaHandlers(){
 if(mHand)return;mHand=true;
 const ms=navigator.mediaSession,set=(a,f)=>{try{ms.setActionHandler(a,f)}catch(e){}};
 set('play',()=>{if(!playing){if(mPos>=totB()-1e-6)mPos=0;play(null,mPos)}});
 set('pause',()=>{if(playing){pPos=curPos();stopPlay();hotAt(pPos)}});
 set('stop',()=>{if(playing)stopPlay();pPos=mPos=0;hotAt(0);mediaOff();try{ms.playbackState='none'}catch(e){}});
 set('seekbackward',d=>mediaSeek(-((d&&d.seekOffset)||5)));
 set('seekforward',d=>mediaSeek((d&&d.seekOffset)||5));
 set('seekto',d=>{if(d&&d.seekTime!=null)mediaSeek(d.seekTime,true)});
}
function mediaOn(){
 if(!MS)return;
 try{
  const ms=navigator.mediaSession,ic=document.querySelector('link[rel="apple-touch-icon"]');
  ms.metadata=new MediaMetadata({title:mediaTitle(),artist:'Porte',album:'',artwork:ic&&ic.href?[{src:ic.href,sizes:'180x180',type:'image/png'}]:[]});
  mediaHandlers();
  const p=mediaEl().play();if(p&&p.catch)p.catch(()=>{});
  ms.playbackState='playing';
 }catch(e){}
 mediaSync();clearInterval(mTick);mTick=setInterval(mediaSync,5000);
}
function mediaOff(){
 if(!MS||!mEl)return;
 clearInterval(mTick);
 try{mEl.pause();navigator.mediaSession.playbackState='paused'}catch(e){}
 mediaSync();
}
// 5 sn ileri/geri ve çubuğu sürükleme: hızlı art arda basışlar tek atlamada birleşir.
function mediaSeek(v,abs){
 if(abs){mSeekA=v;mSeekD=0}else mSeekD+=v;
 clearTimeout(mSeekT);
 mSeekT=setTimeout(()=>{
  const tm=mkTM(+$('bpm').value||120,1),tot=tm.sec(totB()),base=mSeekA!=null?mSeekA:tm.sec(playing?curPos():mPos);
  const sec=Math.max(0,Math.min(Math.max(0,tot-.1),base+mSeekD)),b=tm.beat(sec);mSeekA=null;mSeekD=0;
  if(playing){stopPlay();play(null,b)}else{mPos=pPos=b;hotAt(b);mediaSync()}
 },120);
}
// iOS ses öğesini yalnızca dokunuşla başlatır: ilk dokunuşta açıp hemen durdur.
if(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)){
 const un=()=>{document.removeEventListener('pointerdown',un,true);try{const e=mediaEl(),p=e.play();if(p&&p.then)p.then(()=>{if(!playing)e.pause()}).catch(()=>{})}catch(x){}};
 document.addEventListener('pointerdown',un,true);
}
async function play(st,T){
 if(playStarting)return;
 if(ksBusy){ksCancel=true;return}
 if(playing){stopPlay();return}
 commit();
 if(!layers.some(l=>l.ev.length))return;
 playStarting=true;try{await audioReady()}finally{playStarting=false}
 const spb=60/+$('bpm').value,tm=mkTM(+$('bpm').value,1),tls=layers.map(l=>timeline(l.ev));
 {const pm=[];tls.forEach((tl,k)=>{if(voiceProfileForLayer(k)==='piano')tl.forEach(x=>{if(!x.e.r)pm.push(...midis(x.e))})});
  playStarting=true;try{await pianoWarm(pm)}finally{playStarting=false}}
 {const em=[];tls.forEach((tl,k)=>{if(voiceProfileForLayer(k)==='eguitar')tl.forEach(x=>{if(!x.e.r)em.push(...midis(x.e))})});
  playStarting=true;try{await egWarm(em)}finally{playStarting=false}}
 {const gm=[];tls.forEach((tl,k)=>{if(voiceProfileForLayer(k)==='guitar')tl.forEach(x=>{if(!x.e.r)gm.push(...midis(x.e))})});
  if(ksMissing(gm)>2){
   ksBusy=true;ksCancel=false;const b0=$('play').textContent;$('play').textContent='Hazırlanıyor…';
   let ok=false;try{ok=await ksWarm(gm,{budget:12,cancel:()=>ksCancel,onProg:(i,n)=>{$('st').textContent='Gitar sesi hazırlanıyor… '+i+'/'+n}})}finally{ksBusy=false;$('play').textContent=b0==='Hazırlanıyor…'?'Çal':b0}
   if(/^Gitar sesi/.test($('st').textContent))$('st').textContent='';
   if(!ok){ksCancel=false;return}
  }}
 const f=st?tls[L].find(x=>x.i===st):null,T0=T!=null?T:f?f.t:0;pSpb=spb;pTM=tm;pB=T0;pS=ctx.currentTime;
 playing=true;$('play').textContent='Durdur';pmIco();mediaOn();
 outNode=ctx.createGain();outNode.connect(getBus());mNode=ctx.createGain();mNode.connect(getDry());
 const both=!!ctx.createStereoPanner&&layers.every(l=>l.ev.length);
 lgs=layers.map((l,k)=>{const g=ctx.createGain();g.gain.value=(l.vol??100)/100;if(both){const pn=ctx.createStereoPanner();pn.pan.value=k?.18:-.18;g.connect(pn);pn.connect(outNode)}else g.connect(outNode);return g});
 let end=0;
 const q=[];
 tls.forEach((tl,k)=>tl.forEach(x=>{
  if(x.t<T0-1e-9)return;
  const s0=tm.sec(x.t),d=tm.sec(x.t+x.e.u)-s0,w=s0-tm.sec(T0);end=Math.max(end,w+d);
  if(!x.e.r)queueNotes(q,x.e,k,w,d);
  timers.push(setTimeout(()=>{if(playing){if(k===L)hot=x.i;else hotG[k]=x.i;paintHot();follow()}},w*1000+(Number(prompterState.audioLatency)||0)));
 }));
 if($('metroOn').checked){
  const bpm=Math.max(20,Math.min(300,Number($('metroBpm').value)||120)),step=60/bpm;
  for(let w=0;w<=end+1e-6;w+=step)q.push({w,click:true});
 }
 q.sort((a,b)=>a.w-b.w);let qi=0;
 const pump=()=>{if(!playing)return;const el=ctx.currentTime-pS;while(qi<q.length&&q[qi].w<=el+(document.hidden?4:.8)){const n=q[qi++];if(n.w<el-.08)continue;if(n.click)metroClick(Math.max(0,n.w-el));else beep(n.m,n.l,Math.max(0,n.w-el),n.k,n.cs)}};
 pump();timers.push(setInterval(pump,150));
 timers.push(setTimeout(endPlay,end*1000+450));
}
function stopPlay(){if(playing){try{mPos=curPos()}catch(e){}}timers.forEach(clearTimeout);timers=[];const o=outNode,m=mNode;try{if(o&&ctx){o.gain.cancelScheduledValues(ctx.currentTime);o.gain.setTargetAtTime(0,ctx.currentTime,.015)}}catch(e){}setTimeout(()=>{try{o&&o.disconnect()}catch(e){}try{m&&m.disconnect()}catch(e){}},220);outNode=null;mNode=null;playing=false;hot=-1;hotG=[];$('play').textContent='Çal';pmIco();mediaOff();render()}
function totB(){return Math.max(0,...layers.map(l=>{const t=timeline(l.ev),x=t[t.length-1];return x?x.t+x.e.u:0}))}
function endPlay(){stopPlay();pPos=0;mPos=0;mediaSync();if(pmOn){hotAt(0);ctl(true)}}
function hotAt(p){hot=-1;hotG=[];layers.forEach((l,k)=>{const x=timeline(l.ev).find(x=>p>=x.t-1e-9&&p<x.t+x.e.u-1e-9);if(x){if(k===L)hot=x.i;else hotG[k]=x.i}});render();follow()}
function follow(){
 if(!pmOn||hot<0||!pos[hot])return;
 const w=$('pw'),k=psvOff().k,p=pos[hot],nx=psvOff().l+p.x*k,ty=psvOff().t+(TOP+Math.floor(p.m/PER)*SYSH-40)*k,by=ty+(SP*4+90)*k,o={behavior:'smooth'};
 if(nx<w.scrollLeft+.15*w.clientWidth||nx>w.scrollLeft+.7*w.clientWidth)o.left=Math.max(0,nx-.3*w.clientWidth);
 const sH=Math.floor(p.m/PER);if(ty<w.scrollTop+60||by>w.scrollTop+w.clientHeight-110||sH<vs0||(sH>=vs0+PFIT-2&&vs1<pmS))o.top=Math.max(0,ty-70);
 if(o.top!=null&&Math.abs(o.top-w.scrollTop)>w.clientHeight)o.behavior='auto';
 if(o.left!=null||o.top!=null){w.scrollTo(o);if(o.behavior==='auto')pmCheck()}
}
function pmIco(){const b=$('pmp');if(b){b.textContent=playing?'❚❚':'▶';b.setAttribute('aria-label',playing?'Durdur':'Oynat')}}
function ctl(on){$('pm').classList.toggle('hc',!on);clearTimeout(ctlT);if(on&&playing)ctlT=setTimeout(()=>ctl(false),4000)}
function enterPM(){
 if(playing)stopPlay();commit();
 if(!layers.some(l=>l.ev.length)){$('st').textContent='Önce nota ekle.';return}
 const ids=selIdx(),f=ids.length?timeline(ev).find(x=>x.i===ids[0]):null;pPos=f?f.t:0;
 pmOn=true;svg=psv;$('pm').hidden=false;document.body.style.overflow='hidden';pmIco();pmPad();pmFit();
 $('pw').scrollTo(0,0);hotAt(pPos);ctl(true);
}
function exitPM(){if(playing)stopPlay();clearTimeout(ctlT);pmOn=false;svg=msv;$('pm').hidden=true;$('pw').style.paddingBottom='';SYSH=130;document.body.style.overflow='';hot=-1;hotG=[];render()}
async function pmToggle(){
 if(playing){pPos=curPos();stopPlay();hotAt(pPos);ctl(true);return}
 if(pPos>=totB()-1e-6)pPos=0;
 await play(null,pPos);ctl(true);
}
async function pmSeek(s){
 const was=playing,t=totB(),np=Math.max(0,Math.min(t,(m=>m.beat(m.sec(curPos())+s))(mkTM(+$('bpm').value,1))));
 if(was)stopPlay();
 pPos=np;
 if(was&&np<t-1e-6)await play(null,np);else hotAt(np);
 ctl(true);
}

;
/* ================= midi.js ================= */
// Porte module: core/midi.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function midiBytes(){
 commit();
 const T=480,u32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255],u16=n=>[n>>8&255,n&255];
 const vl=n=>{const b=[n&127];n>>=7;while(n>0){b.unshift((n&127)|128);n>>=7}return b};
 const tp=Math.round(60000000/+$('bpm').value);
 const tb=n=>{const v=Math.round(60000000/n);return[255,81,3,v>>16&255,v>>8&255,v&255]},c0=[...vl(0),255,88,4,TS[0],Math.round(Math.log2(TS[1])),24,8,...vl(0),255,89,2,KS&255,0,...vl(0),...tb(+$('bpm').value)];let cl=0;
 tempoPts().forEach(q=>{const t=Math.round(q.b*T);c0.push(...vl(t-cl),...tb(q.bpm));cl=t});c0.push(...vl(0),255,47,0);const tracks=[c0];
 layers.forEach((ly,k)=>{
  const evs=[];
  timeline(ly.ev).forEach(x=>{if(x.e.r)return;const a=Math.round(x.t*T),b=Math.max(a+1,Math.round((x.t+x.e.u)*T)-4);midis(x.e).forEach(p=>{const m=Math.max(0,Math.min(127,p));evs.push([a,1,m],[b,0,m])})});
  if(!evs.length)return;
  evs.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
  // GM program numarası (0 tabanlı): Flüt=73, Akustik Piyano=0, Çelik telli gitar=25, Elektrik bas (parmak)=33
  const d=[...vl(0),0xC0+k,({flute:73,recorder:74,bassflute:73,piano:0,guitar:25,eguitar:EGP[egTypeOf()].prog,bass:33,ebass:({muted:34})[egTypeOf()]??33})[voiceProfileForLayer(k)]??0];let last=0;
  evs.forEach(([t,on,m])=>{d.push(...vl(t-last),(on?0x90:0x80)+k,m,on?90:0);last=t});
  d.push(...vl(0),255,47,0);tracks.push(d);
 });
 if(tracks.length<2)return null;
 const head=[77,84,104,100,0,0,0,6,0,1,...u16(tracks.length),...u16(T)];
 return new Uint8Array([...head,...tracks.flatMap(d=>[77,84,114,107,...u32(d.length),...d])]);
}
function crc32(b){let t=crc32.t;if(!t){t=crc32.t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}}let r=0xFFFFFFFF;for(let i=0;i<b.length;i++)r=t[(r^b[i])&255]^(r>>>8);return(r^0xFFFFFFFF)>>>0}
function zipOne(name,data){
 const nb=new TextEncoder().encode(name),crc=crc32(data),sz=data.length,le=(n,l)=>{const a=[];for(let i=0;i<l;i++)a.push(n>>>(8*i)&255);return a};
 const lh=[0x50,0x4b,3,4,...le(20,2),...le(0,2),...le(0,2),...le(0,2),...le(0x21,2),...le(crc,4),...le(sz,4),...le(sz,4),...le(nb.length,2),...le(0,2),...nb];
 const cd=[0x50,0x4b,1,2,...le(20,2),...le(20,2),...le(0,2),...le(0,2),...le(0,2),...le(0x21,2),...le(crc,4),...le(sz,4),...le(sz,4),...le(nb.length,2),...le(0,2),...le(0,2),...le(0,2),...le(0,2),...le(0,4),...le(0,4),...nb];
 const end=[0x50,0x4b,5,6,...le(0,2),...le(0,2),...le(1,2),...le(1,2),...le(cd.length,4),...le(lh.length+sz,4),...le(0,2)];
 return new Uint8Array([...lh,...data,...cd,...end]);
}
function saveBlob(name,bytes,type){
 const blob=new Blob([bytes],{type}),a=document.createElement('a');
 if('download' in a){
  const u=URL.createObjectURL(blob);a.href=u;a.download=name;a.style.display='none';
  document.body.appendChild(a);a.click();
  setTimeout(()=>{a.remove();URL.revokeObjectURL(u)},4000);return 'download';
 }
 const f=typeof File==='function'?new File([blob],name,{type}):null;
 if(f&&navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f],title:name}).catch(()=>{});return 'share'}
 window.open(URL.createObjectURL(blob),'_blank');return 'open';
}
async function exportMidi(){
 const m=midiBytes();
 if(!m){$('st').textContent='Dışa aktarmak için önce nota ekle.';return}
 const nm=(($('nm').value||'').trim()||'porte').replace(/[\\/:*?"<>|\s]+/g,'_');
 try{
  const d=window.claude&&await window.claude.use('downloads');
  if(d){await d.save({filename:nm+'.zip',data:zipOne(nm+'.mid',m)});$('st').textContent='MIDI dosyası kaydedildi (zip içinde).';return}
 }catch(e){if(e&&e.code==='declined'){$('st').textContent='İndirme iptal edildi.';return}}
 try{
  const r=saveBlob(nm+'.mid',m,'audio/midi');
  $('st').textContent=r==='share'?'Paylaşma menüsünden MIDI dosyasını kaydet.':r==='open'?'MIDI dosyası yeni sekmede açıldı; oradan kaydedebilirsin.':'MIDI dosyası indirildi: '+nm+'.mid';
 }catch(e){$('st').textContent='MIDI dışa aktarılamadı.'}
}
function parseSMF(buf){
 const d=new DataView(buf),u8=new Uint8Array(buf);let p=0;
 const str=n=>{let r='';for(let i=0;i<n;i++)r+=String.fromCharCode(u8[p+i]);p+=n;return r};
 if(buf.byteLength<14||str(4)!=='MThd')throw new Error('MThd');
 p=8;const ntrk=d.getUint16(10),div=d.getUint16(12);p=14;
 if(div&0x8000)throw new Error('SMPTE');
 const notes=[],tmps=[],progs={},chN={};let tsm=null,ksm=null,tempo=0,tempoAt=Infinity;
 for(let t=0;t<ntrk&&p+8<=buf.byteLength;t++){
  const id=str(4),len=d.getUint32(p);p+=4;const end=Math.min(buf.byteLength,p+len);
  if(id!=='MTrk'){p=end;continue}
  let tick=0,run=0;const open={};
  const vlq=()=>{let v=0,b;do{b=u8[p++];v=(v<<7)|(b&127)}while(b&128&&p<end);return v};
  while(p<end){
   tick+=vlq();let st=u8[p];
   if(st>=0x80){p++;if(st<0xF0)run=st}else st=run;
   if(st===0xFF){const ty=u8[p++],l=vlq();if(ty===0x51&&l===3){const tv=(u8[p]<<16)|(u8[p+1]<<8)|u8[p+2];tmps.push({tick,tv});if(tick<tempoAt){tempoAt=tick;tempo=tv}}if(ty===0x58&&l>=2&&!tsm)tsm=[u8[p],1<<u8[p+1]];if(ty===0x59&&l>=2&&ksm===null){const sf=u8[p];ksm=sf>127?sf-256:sf}p+=l}
   else if(st===0xF0||st===0xF7){p+=vlq()}
   else{
    const k=st>>4,ch=st&15,a=u8[p++],b=(k===0xC||k===0xD)?0:u8[p++];
    if(ch===9)continue; // perküsyon kanalı atlanır
    if(k===0xC&&progs[ch]==null)progs[ch]=a;
    if(k===0x9&&b>0)chN[ch]=(chN[ch]||0)+1;
    const key=ch*128+a;
    if(k===0x9&&b>0)(open[key]=open[key]||[]).push(tick);
    else if(k===0x8||(k===0x9&&b===0)){const q=open[key];if(q&&q.length)notes.push({pitch:a,ch,t:q.shift(),tick})}
   }
  }
  for(const key in open)open[key].forEach(t0=>notes.push({pitch:key%128,ch:Math.floor(key/128),t:t0,tick}));
 }
 // En çok nota çalan kanalın GM programından ses profili çıkar (tanınmazsa null: mevcut seçim korunur)
 let vch=-1;for(const c in chN)if(vch<0||chN[c]>chN[vch])vch=+c;
 const pr=vch>=0?progs[vch]:null,voice=pr==null?null:pr<=7?'piano':(pr>=24&&pr<=25)?'guitar':(pr>=26&&pr<=31)?'eguitar':(pr>=72&&pr<=79)?'flute':null;
 const egt=pr===26?'jazz':pr===27||pr===31?'clean':pr===28?'muted':pr===29?'overdrive':pr===30?'distortion':null;
 return{voice,egt,flt:pr===74?'recorder':null,ppq:div||480,ts:tsm,ks:ksm,bpm:tempo?60000000/tempo:100,tempos:tmps.filter(x=>x.tv>0).map(x=>({tick:x.tick,bpm:60000000/x.tv})),notes:notes.map(n=>({pitch:n.pitch,ch:n.ch,t:n.t,d:Math.max(0,n.tick-n.t)}))}}
function pitchToDA(pitch){
 const fl=(SPELL!=null?SPELL:KS)<0,pc=((pitch%12)+12)%12,oc=Math.floor(pitch/12)-1;let d=(oc-4)*7+(fl?PC2DIAF:PC2DIA)[pc];
 while(d>18)d-=7;while(d<-16)d+=7; // porte aralığı dışına taşanları oktavla içeri al
 return{d,a:(fl?PC2ACCF:PC2ACC)[pc]}}
function fillUnits(s,e,sizes,mk,out,bl=16){
 while(s<e){const bar=(Math.floor(s/bl+1e-9)+1)*bl,seg=Math.min(e,bar)-s;
  const z=sizes.find(v=>v<=seg);out.push(mk(z/4));s+=z}}
function voiceToEvents(v,bl=16){
 const out=[];let cur=0;
 for(const n of v){
  if(n.s>cur)fillUnits(cur,n.s,REST_SZ,u=>dfR(u),out,bl);
  const da=pitchToDA(n.pitch),cd=(n.chord||[]).map(pitchToDA).sort((a,b)=>a.d-b.d);
  fillUnits(n.s,n.e,NOTE_SZ,u=>{const x=dfN(da.d,u,da.a);if(cd.length)x.chord=cd.map(c=>({d:c.d,a:c.a}));return x},out,bl);
  cur=n.e}
 return out}
async function importMidiFile(file){
 if(!file)return;
 if(playing)stopPlay();
 let m;
 try{m=parseSMF(await file.arrayBuffer())}
 catch(e){alert(e.message==='SMPTE'?'Bu MIDI dosyası SMPTE zamanlamalı, desteklenmiyor.':'Dosya MIDI olarak okunamadı.');return}
 const mk=Number.isInteger(m.ks)&&m.ks>=-7&&m.ks<=7?m.ks:0;SPELL=mk;Promise.resolve().then(()=>{SPELL=null}); // yazım bu dosyanın armürüne göre
  const g=m.ppq/4,raw=[];
 for(const n of m.notes){const s=Math.round(n.t/g),e=Math.max(s+1,Math.round((n.t+n.d)/g));raw.push({pitch:n.pitch,ch:n.ch,s,e})}
 if(!raw.length){alert('MIDI içinde nota bulunamadı.');return}
 raw.sort((a,b)=>a.s-b.s||b.pitch-a.pitch); // aynı anda en tepedeki nota ana nota olur
 // Aynı kanalda aynı anda başlayıp biten notalar tek akor olur
 const all=[],grp=new Map();
 for(const n of raw){const k=n.ch+':'+n.s+':'+n.e,f=grp.get(k);
  if(f){if(f.pitch!==n.pitch&&!f.chord.includes(n.pitch))f.chord.push(n.pitch)}
  else{const o={pitch:n.pitch,ch:n.ch,s:n.s,e:n.e,chord:[]};grp.set(k,o);all.push(o)}}
 // Tam 2 melodik kanal varsa kanal -> katman (düşük kanal 1. katman); aksi halde perdeye göre iki sese böl
 const chs=[...new Set(all.map(n=>n.ch))].sort((a,b)=>a-b),byCh=chs.length>=2,channelOrder=byCh?(chs.length<=5?chs:chs.slice().sort((a,b)=>all.filter(n=>n.ch===b).length-all.filter(n=>n.ch===a).length).slice(0,5).sort((a,b)=>a-b)) : [];
 const voices=Array.from({length:5},()=>[]);let skipped=0;
 const place=(n,vs)=>{
  for(let i=0;i<vs.length;i++){
   const l=vs[i][vs[i].length-1];
   if(!l||l.e<=n.s){vs[i].push(n);return true}
   if(byCh&&l.s===n.s){if(n.pitch!==l.pitch&&!l.chord.includes(n.pitch))l.chord.push(n.pitch);return true} // aynı başlangıç: akor notası
   if(l.e-n.s<=1&&l.e-l.s>1){l.e=n.s;vs[i].push(n);return true} // legato taşmasını kırp
  }
  return false};
 for(const n of all){if(byCh){const ix=channelOrder.indexOf(n.ch);if(ix<0||!place(n,[voices[ix]]))skipped++}else if(!place(n,voices))skipped++}
 const MAXEV=2000;let cut=0;
 const mts=tsOk(m.ts)?m.ts.map(Number):[4,4],bar16=mts[0]*16/mts[1];
 const evs=voices.map(vc=>{const a=voiceToEvents(vc,bar16);if(a.length>MAXEV){cut+=a.length-MAXEV;a.length=MAXEV}return a});
 let ntp=0,ntpCut=0;
 {const g2=m.ppq/4,byT=new Map();(m.tempos||[]).forEach(x=>byT.set(x.tick,x.bpm));
  const lst=[...byT].sort((a,b)=>a[0]-b[0]).map(([tick,bpm])=>({s:Math.round(tick/g2),bpm:Math.round(bpm)}));
  const starts=evs.map(a=>{let c=0;return a.map(e=>{const s0=c;c+=Math.round(e.u*4);return s0})});
  let prev=lst.length?lst[0].bpm:0;
  lst.slice(1).forEach(t=>{if(t.bpm===prev)return;prev=t.bpm;if(t.bpm<20||t.bpm>300)return;if(ntp>=60){ntpCut++;return}
   for(let k=0;k<5;k++){const i=starts[k].findIndex(x=>x>=t.s);if(i>=0){evs[k][i].tp=t.bpm;ntp++;return}}})}
 snap();
 TS=mts;tsUI();setKS(mk);ksUI();
 const clefOf=a=>{const ds=a.filter(e=>!e.r).map(e=>e.d).sort((x,y)=>x-y);return ds.length&&ds[ds.length>>1]<=-4?'F':'G'}; // ortanca nota Fa3 ve altındaysa Fa (bas) anahtarı
 layers=evs.map((a,i)=>({ev:a,clef:i===0?'G':a.length?clefOf(a):i===1?'F':'G'}));
 if(m.voice)layers[0].voice=m.voice;if(m.egt&&m.voice==='eguitar')layers[0].egt=m.egt;if(m.flt)layers[0].flt=m.flt;
 L=0;ev=layers[0].ev;sel.clear();cur=null;
 const bpm=Math.max(20,Math.min(300,Math.round(m.bpm)));
 $('bpm').value=bpm;$('bv').textContent=bpm;
 $('nm').value=file.name.replace(/\.[^.]+$/,'').slice(0,40);
 layerUI();try{hmSync()}catch(e){}render();
 $('st').textContent=`MIDI yüklendi — ${evs.map((a,i)=>'Katman '+(i+1)+': '+a.length).join(', ')} olay, atlanan nota: ${skipped}`+(byCh?', kanal → katman eşlemesi':'')+(cut?`, kırpılan olay: ${cut}`:'')+(ntp?`, tempo değişimi: ${ntp}`:'')+(ntpCut?` (${ntpCut} değişim atlandı)`:'')+(Math.round(m.bpm)!==bpm?` (tempo ${Math.round(m.bpm)} → ${bpm})`:'')+(m.voice?', ses: '+({flute:'Flüt',piano:'Piyano',guitar:'Gitar'})[m.voice]:'')+'.'}

;
/* ================= xml.js ================= */
// Porte module: core/xml.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function xmlPart(l,id,bpm){
 const ev0=seqOf(l.ev,0).map(i=>l.ev[i]),evs=ev0.map((e,k)=>({...e,_ts:tiedP(ev0,k),_te:k?tiedP(ev0,k-1):[]})),meas=[];let cur=[],fill=0;
 const pad=()=>{let g=MB()-fill;for(const u of[4,2,1,.5,.25])while(g>=u-1e-9){cur.push({r:1,u});g-=u}fill=MB()};
 for(const e of evs){
  if(fill+e.u>MB()+1e-9)pad();
  if(fill>=MB()-1e-9){meas.push(cur);cur=[];fill=0}
  cur.push(e);fill+=e.u}
 if(cur.length){if(fill<MB()-1e-9)pad();meas.push(cur)}
 const clef=l.clef==='F'?'<sign>F</sign><line>4</line>':'<sign>G</sign><line>2</line>';
 let x='<part id="P'+id+'">';
 meas.forEach((m,i)=>{
  x+='<measure number="'+(i+1)+'">';
  if(!i)x+='<attributes><divisions>4</divisions><key><fifths>'+KS+'</fifths></key><time><beats>'+TS[0]+'</beats><beat-type>'+TS[1]+'</beat-type></time><clef>'+clef+'</clef></attributes>'+(id===1?'<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+bpm+'</per-minute></metronome></direction-type><sound tempo="'+bpm+'"/></direction>':'');
  m.forEach(e=>{
   if(+e.tp>0)x+='<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+e.tp+'</per-minute></metronome></direction-type><sound tempo="'+e.tp+'"/></direction>';
   const[ty,dots]=XT[e.u]||['quarter',0],ps=e.r?[null]:pitches(e);
   ps.forEach((n,j)=>{
    const has=(ar,n)=>!!n&&(ar||[]).some(q=>q.d===n.d&&(q.a||0)===(n.a||0)),ts=has(e._ts,n),te=has(e._te,n);
    x+='<note>'+(j?'<chord/>':'')+(n?'<pitch><step>'+'CDEFGAB'[((n.d%7)+7)%7]+'</step>'+(n.a?'<alter>'+n.a+'</alter>':'')+'<octave>'+(4+Math.floor(n.d/7))+'</octave></pitch>':'<rest/>')
     +'<duration>'+Math.round(e.u*4)+'</duration>'+(te?'<tie type="stop"/>':'')+(ts?'<tie type="start"/>':'')+'<type>'+ty+'</type>'+'<dot/>'.repeat(dots)+(n&&n.a?'<accidental>'+(n.a>0?'sharp':'flat')+'</accidental>':'')
     +(ts||te?'<notations>'+(te?'<tied type="stop"/>':'')+(ts?'<tied type="start"/>':'')+'</notations>':'')+(j===0&&e.lyric?'<lyric><text>'+xEsc(e.lyric)+'</text></lyric>':'')+'</note>'})});
  x+='</measure>'});
 return x+'</part>'}
async function exportMusicXml(){
 if(!hasNotes()){$('st').textContent='Dışa aktarmak için önce nota ekle.';return}
 const ls=layers.filter(l=>l.ev.length),bpm=+$('bpm').value,t=($('nm').value||'').trim()||'Porte';
 const x='<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="3.1"><work><work-title>'+xEsc(t)+'</work-title></work><part-list>'
  +ls.map((_,i)=>'<score-part id="P'+(i+1)+'"><part-name>Katman '+(i+1)+'</part-name></score-part>').join('')+'</part-list>'
  +ls.map((l,i)=>xmlPart(l,i+1,bpm)).join('')+'</score-partwise>';
 await outFile(nmSafe()+'.musicxml',new TextEncoder().encode(x),'application/vnd.recordare.musicxml+xml','MusicXML')}
function loadLayers(ls,bpm,name,ts,ks){
 if(playing)stopPlay();
 snap();
 if(tsOk(ts)){TS=ts.map(Number);tsUI()}
 setKS(ks);ksUI();
 layers=ensureLayers(ls);
 L=0;ev=layers[0].ev;sel.clear();cur=null;
 if(bpm){const b=Math.max(20,Math.min(300,Math.round(bpm)));$('bpm').value=b;$('bv').textContent=b;$('bpm').dispatchEvent(new Event('input'))}
 if(name!=null)$('nm').value=String(name).slice(0,40);
 layerUI();try{hmSync()}catch(e){}render()}
async function xmlText(file){
 const buf=new Uint8Array(await file.arrayBuffer()),td=new TextDecoder();
 if(buf[0]!==0x50||buf[1]!==0x4B)return td.decode(buf);
 const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);let e=buf.length-22;
 while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;
 if(e<0)throw new Error('Sıkıştırılmış dosya okunamadı.');
 const n=dv.getUint16(e+10,true),ent={};let p=dv.getUint32(e+16,true);
 for(let i=0;i<n;i++){const nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true);
  ent[td.decode(buf.subarray(p+46,p+46+nl))]={m:dv.getUint16(p+10,true),cs:dv.getUint32(p+20,true),lo:dv.getUint32(p+42,true)};p+=46+nl+xl+cl}
 const rd=async nm=>{const z=ent[nm];if(!z)throw new Error('Dosya içinde '+nm+' yok.');
  const o=z.lo+30+dv.getUint16(z.lo+26,true)+dv.getUint16(z.lo+28,true),d=buf.subarray(o,o+z.cs);
  if(z.m===0)return td.decode(d);
  if(typeof DecompressionStream!=='function')throw new Error('Bu tarayıcı .mxl açamıyor; MuseScore\'da "MusicXML (.musicxml)" olarak kaydet.');
  return td.decode(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())};
 let root=Object.keys(ent).find(k=>/\.(xml|musicxml)$/i.test(k)&&!/^META-INF/i.test(k));
 try{const c=new DOMParser().parseFromString(await rd('META-INF/container.xml'),'application/xml').querySelector('rootfile'),fp=c&&c.getAttribute('full-path');if(fp&&ent[fp])root=fp}catch(_){}
 return rd(root)}
function parseXml(text){
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.querySelector('parsererror'))throw new Error('XML okunamadı.');
 const parts=[...doc.querySelectorAll('score-partwise > part')];
 if(!parts.length)throw new Error('Yalnızca "partwise" MusicXML destekleniyor.');
 const q=(n,sel)=>n.querySelector(sel),num=(n,sel,d)=>{const t=q(n,sel)&&q(n,sel).textContent;return t&&!isNaN(+t)?+t:d};
 const srcs=[],temps=[],bars=[];let warn='',tsF=null,ksF=null;
 for(const part of parts){
  let DIV=4,mS=0,m16=16;const notes=[],clefs={};
  for(const m of part.querySelectorAll(':scope > measure')){
   let cu=0,last=0;
   for(const c of m.children){
    const t=c.tagName,r16=x=>Math.round(x*4/DIV);
    if(t==='attributes'){
     DIV=num(c,'divisions',DIV);
      {const kf=q(c,'key > fifths'),kv=kf?parseInt(kf.textContent):NaN;if(ksF===null&&!isNaN(kv))ksF=Math.max(-7,Math.min(7,kv))}
     const b=num(c,'time > beats',0),bt=num(c,'time > beat-type',0);
     if(b&&bt){m16=b*16/bt;if(tsOk([b,bt]))tsF=[b,bt];else warn='Dosya '+b+'/'+bt+' ölçüsünde; desteklenmiyor, ölçüler kayabilir.'}
     c.querySelectorAll('clef').forEach(k=>{const no=k.getAttribute('number')||'1';if(!(no in clefs))clefs[no]=(q(k,'sign')||{}).textContent==='F'?'F':'G'})}
    else if(part===parts[0]&&(t==='direction'||t==='sound')){const sd=t==='sound'?c:q(c,'sound[tempo]'),v=sd&&+sd.getAttribute('tempo');if(v)temps.push({s:mS+cu,bpm:v})}
    else if(part===parts[0]&&t==='barline'){const rp=q(c,'repeat'),en=q(c,'ending');
     if(rp){const dr=rp.getAttribute('direction');if(dr==='forward')bars.push({k:'rs',p:mS});else if(dr==='backward')bars.push({k:'re',p:mS+m16,n:Math.max(2,Math.min(16,Math.round(+rp.getAttribute('times'))||2))})}
     if(en){const ty=en.getAttribute('type'),nn=parseInt(en.getAttribute('number'))||1;if(ty==='start')bars.push({k:'vs',p:mS,e:mS+m16,n:Math.max(1,Math.min(3,nn))});else bars.push({k:'ve',p:mS+m16})}}
    else if(t==='backup')cu-=r16(num(c,'duration',0));
    else if(t==='forward')cu+=r16(num(c,'duration',0));
    else if(t==='note'&&!q(c,'grace')){
     const dur=r16(num(c,'duration',0)),ch=!!q(c,'chord'),s0=mS+(ch?last:cu);
     if(!ch){last=cu;cu+=dur}
     const pp=q(c,'pitch');if(!pp||q(c,'rest'))continue;
     const st='CDEFGAB'.indexOf((q(pp,'step').textContent||'').trim());if(st<0||dur<=0)continue;
     notes.push({s:s0,e:s0+dur,d:Math.max(-16,Math.min(18,(num(pp,'octave',4)-4)*7+st)),a:Math.max(-1,Math.min(1,Math.round(num(pp,'alter',0)))),lyric:(q(c,'lyric > text')?.textContent||'').trim(),tie:!!(q(c,'tie[type="stop"]')||q(c,'notations > tied[type="stop"]')),sf:String(num(c,'staff',1)),vf:(q(c,'voice')?.textContent||'1').trim()})}}
   mS+=m16}
  const sf=[...new Set(notes.map(n=>n.sf+'|'+n.vf))];
  (sf.length?sf:['1|1']).forEach(f=>{const staff=f.split('|')[0];srcs.push({notes:notes.filter(n=>n.sf+'|'+n.vf===f),clef:clefs[staff]||clefs['1']||'G'})})}
 let skipped=srcs.length>5?srcs.slice(5).reduce((a,b)=>a+b.notes.length,0):0;
 const lane=(notes,nl)=>{
  const gm=new Map();
  notes.slice().sort((a,b)=>a.s-b.s||b.d-a.d).forEach(n=>{const k=n.s+':'+n.e;let g=gm.get(k);if(!g){g={s:n.s,e:n.e,ns:[],tie:n.tie,lyric:n.lyric||''};gm.set(k,g)}if(!g.lyric&&n.lyric)g.lyric=n.lyric;if(!g.ns.some(x=>x.d===n.d&&x.a===n.a))g.ns.push({d:n.d,a:n.a});g.tie=g.tie&&n.tie});
  const out=Array.from({length:nl},()=>[]);
  [...gm.values()].sort((a,b)=>a.s-b.s).forEach(g=>{
   g.ns.sort((a,b)=>b.d-a.d);
   for(const l of out){const t=l[l.length-1];
    if(t&&g.tie&&t.e===g.s&&t.ns.some(x=>x.d===g.ns[0].d&&x.a===g.ns[0].a)){t.e=g.e;return}
    if(!t||t.e<=g.s){l.push(g);return}}
   skipped+=g.ns.length});
  return out};
 const BAR=tsF?tsF[0]*16/tsF[1]:16,toEv=ln=>{const out=[];let c=0;
  for(const g of ln){
   if(g.s>c)fillUnits(c,g.s,REST_SZ,u=>dfR(u),out,BAR);
   const h=g.ns[0],rest=g.ns.slice(1).reverse();
   const k0=out.length;fillUnits(g.s,g.e,NOTE_SZ,u=>{const e=dfN(h.d,u,h.a);if(g.lyric)e.lyric=g.lyric;if(rest.length)e.chord=rest.map(n=>({d:n.d,a:n.a}));return e},out,BAR);
   for(let k=k0;k<out.length-1;k++)out[k].tie=1;c=g.e}
  return out};
 let lanes,clefs2;
 if(srcs.length>=2){lanes=srcs.slice(0,5).map(x=>lane(x.notes,1)[0]);clefs2=srcs.slice(0,5).map(x=>x.clef)}
 else{lanes=lane(srcs[0].notes,5);clefs2=Array(5).fill(srcs[0].clef)}
 let cut=0;const MAXEV=2000;
 const ls=lanes.map((ln,i)=>{const a=toEv(ln);if(a.length>MAXEV){cut+=a.length-MAXEV;a.length=MAXEV}return{ev:a,clef:clefs2[i]}});
 if(!ls.some(l=>l.ev.length))throw new Error('Dosyada nota bulunamadı.');
 {const bm=[];let op=null;
  bars.forEach(b=>{if(b.k==='vs'){if(op)bm.push({k:'ve',p:op.e});op=b}else if(b.k==='ve')op=null;bm.push(b)});
  if(op)bm.push({k:'ve',p:op.e});
  ls.forEach(l=>{const A=l.ev,ps=[],en=[];let c16=0;A.forEach(e=>{ps.push(c16);c16+=Math.round(e.u*4);en.push(c16)});
   bm.forEach(b=>{
    if(b.k==='rs'||b.k==='vs'){const i=ps.indexOf(b.p);if(i>=0){if(b.k==='rs')A[i].rs=1;else A[i].vs=b.n}}
    else{const i=en.indexOf(b.p);if(i>=0){if(b.k==='re')A[i].re=b.n;else A[i].ve=1}}})})}
 {const A=ls[0].ev,ps=[];let c16=0;A.forEach(e=>{ps.push(c16);c16+=Math.round(e.u*4)});
  temps.filter(t=>t.s>0&&t.bpm>=20&&t.bpm<=300).forEach(t=>{const i=ps.findIndex(x=>x>=t.s);if(i>=0)A[i].tp=Math.round(t.bpm)})}
 const tp=doc.querySelector('sound[tempo]'),title=doc.querySelector('work-title,movement-title');
 return{ts:tsF,ks:ksF,layers:ls,skipped,warn:warn+(cut?(warn?' ':'')+'Çok uzun: '+cut+' olay kırpıldı.':''),bpm:tp?+tp.getAttribute('tempo'):0,title:title&&title.textContent.trim()}}
async function importMusicXml(file){
 if(!file)return;
 try{
  const r=parseXml(await xmlText(file));
  loadLayers(r.layers,r.bpm,r.title||file.name.replace(/\.[^.]+$/,''),r.ts,r.ks||0);
  $('st').textContent='MusicXML yüklendi — '+r.layers.map((l,i)=>'Katman '+(i+1)+': '+l.ev.length).join(', ')+' olay'+(r.skipped?', atlanan nota: '+r.skipped:'')+(r.warn?'. '+r.warn:'.')
 }catch(e){$('st').textContent='MusicXML içe aktarılamadı: '+(e&&e.message||e)}}

;
/* ================= recorder.js ================= */
// Porte module: core/recorder.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function yinHz(b,sr){ // tembel YIN: perde bulununca durur (sonuç eskisiyle birebir aynı)
 const lo=Math.floor(sr/2400),hi=Math.floor(sr/55),W=b.length-hi;if(W<256)return -1;
 let mean=0;for(let i=0;i<b.length;i++)mean+=b[i];mean/=b.length;
 if(!YX||YX.length!==b.length)YX=new Float32Array(b.length);
 const x=YX;for(let i=0;i<b.length;i++)x[i]=b[i]-mean;
 if(!YD||YD.length<hi+1)YD=new Float32Array(hi+1);
 const d=YD;d[0]=1;let run=0,k=0;
 const upto=n=>{while(k<n){k++;let q=0;for(let i=0;i<W;i++){const v=x[i]-x[i+k];q+=v*v}run+=q;d[k]=run>0?q*k/run:1}};
 let t0=-1;
 for(let t=Math.max(2,lo);t<hi;t++){upto(t);if(d[t]<.15){while(t+1<hi){upto(t+1);if(!(d[t+1]<d[t]))break;t++}t0=t;break}}
 if(t0<0)return -1;
 upto(t0+1);
 const a=d[t0-1],c=d[t0+1],den=2*(2*d[t0]-a-c);
 return sr/(t0+(den?(a-c)/den:0))}
async function micStart(){
 if(MIC.on)return true;
 try{
  ctx=ctx||mkCtx();if(ctx.state==='suspended')await ctx.resume();
  MIC.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  const src=ctx.createMediaStreamSource(MIC.stream),hp=ctx.createBiquadFilter(),lp=ctx.createBiquadFilter();
  hp.type='highpass';hp.frequency.value=45;lp.type='lowpass';lp.frequency.value=3200;
  MIC.an=ctx.createAnalyser();MIC.an.fftSize=2048;MIC.an.smoothingTimeConstant=0;MIC.buf=new Float32Array(2048);
  src.connect(hp);hp.connect(lp);lp.connect(MIC.an);
  MIC.on=true;MIC.hist=[];MIC.midi=null;MIC.timer=setInterval(micTick,30);return true;
 }catch(e){micStop();const n=e&&e.name||'';
  const t=!navigator.mediaDevices?'Bu pencerede mikrofon API\'si yok (güvenli bağlantı gerekir).':n==='NotAllowedError'?'Mikrofon izni yok. Sayfa HTTPS adresinden açılmalı; tarayıcıda ve Android ayarlarında mikrofon izni açık olmalı.':n==='NotFoundError'?'Mikrofon bulunamadı.':n==='NotReadableError'?'Mikrofon başka bir uygulama tarafından kullanılıyor.':'Mikrofon açılamadı: '+(e&&e.message||n||e);
  $('prCents').textContent=t;$('prStatus').textContent=t;return false}}
function micStop(){clearInterval(MIC.timer);MIC.timer=0;if(MIC.stream)MIC.stream.getTracks().forEach(t=>t.stop());MIC.stream=null;MIC.an=null;MIC.on=false;MIC.hist=[];MIC.midi=null}
function micRead(){
 MIC.an.getFloatTimeDomainData(MIC.buf);let q=0;for(let i=0;i<MIC.buf.length;i++)q+=MIC.buf[i]*MIC.buf[i];
 const r=MIC.rms=Math.sqrt(q/MIC.buf.length);
 if(r<(MIC.thr||.01)){MIC.hist=[];MIC.midi=null;return}
 const hz=yinHz(MIC.buf,ctx.sampleRate);
 if(hz<=0){MIC.midi=null;return}
 MIC.hist.push(69+12*Math.log2(hz/440));if(MIC.hist.length>5)MIC.hist.shift();
 const o=[...MIC.hist].sort((a,b)=>a-b);MIC.midi=o[o.length>>1]}
function setFb(c,t){const p=$('prompter');['fb-ok','fb-near','fb-bad'].forEach(k=>p.classList.toggle(k,k===c));const e=$('prCents'),v=t||'';if(e.textContent!==v)e.textContent=v}
function fbApply(cur){
 if(performance.now()-FB.t0<120)return;
 if(!cur||cur.isRest||MIC.midi==null){FB.cls='';setFb('');return}
 const targets=cur.midis?.length?cur.midis:[cur.midi],target=targets.reduce((best,m)=>Math.abs(MIC.midi-m)<Math.abs(MIC.midi-best)?m:best,targets[0]),c=(MIC.midi-target)*100,dc=((c%1200)+1800)%1200-600,ac=Math.abs(c);
 let k=ac<15?'fb-ok':ac<50?'fb-near':'fb-bad',t=(ac>=50?mName(MIC.midi)+' · ':'')+(c>=0?'+':'')+Math.round(c)+' cent';
 if(ac>=50&&Math.abs(dc)<50){k='fb-near';t='Oktav farkı'}
 if(FB.cls==='fb-ok'&&k!=='fb-ok'){if(++FB.bad<6)return}else FB.bad=0;
 FB.cls=k;setFb(k,t)}
function micTick(){
 if(!MIC.on)return;
 if(REC.on){micRead();recStep();return}
 if(!prompterOpen)return;
 micRead();
 const P=prompterState,m=$('prMic').value;
 if(m==='follow'){followStep();return}
 if(m!=='fb'||!P.active){setFb('');return}
 if(P.currentIndex!==FB.idx){FB.idx=P.currentIndex;FB.t0=performance.now()}
 fbApply(P.stream[P.currentIndex])}
function followShow(){
 const P=prompterState,s=P.stream,i=FOL.i,cur=s[i]||null;
 P.currentIndex=i;invalidatePrompterRender();
 renderPrompter({beat:cur?cur.beat:0,current:cur,next:s.slice(i+1,i+1+P.lookAhead),index:i});
 if(!cur){FOL.run=false;$('prPlay').textContent='▶ Baştan';$('prSkip').hidden=true;setFb('')}}
function followGo(i){
 const P=prompterState,n=P.stream[i],now=performance.now();
 FOL.i=i;FOL.cand=0;FOL.dip=false;FOL.peak=MIC.rms;FB.t0=now;FB.cls='';
 if(n&&n.isRest)FOL.restUntil=now+(m=>(m.sec(n.beat+n.duration)-m.sec(n.beat))*1000)(mkTM(P.bpm,P.bpm/(+$('bpm').value||100)));
 followShow()}
function followSkip(){if(FOL.run&&prompterState.stream[FOL.i])followGo(FOL.i+1)}
function followStep(){
 const s=prompterState.stream,now=performance.now(),exp=s[FOL.i];
 if(!FOL.run||!exp)return;
 FOL.peak=Math.max(MIC.rms,FOL.peak*.97);
 if(MIC.rms<.012||MIC.rms<.5*FOL.peak)FOL.dip=true;
 if(exp.isRest){ // es: BPM'e göre süre dolunca ya da sonraki nota erken çalınırsa devam
  const nx=s.slice(FOL.i+1).find(n=>!n.isRest);
  if(now>=FOL.restUntil||(nx&&MIC.midi!=null&&(nx.midis||[nx.midi]).some(m=>Math.abs(MIC.midi-m)<.7)))followGo(FOL.i+1);
  return}
 const prev=s[FOL.i-1],rep=prev&&!prev.isRest&&(prev.midis||[prev.midi]).some(m=>(exp.midis||[exp.midi]).includes(m)); // aynı ses kümesinin tekrarı için atak (nefes/dil kesintisi) şart
 if(MIC.midi!=null&&(exp.midis||[exp.midi]).some(m=>Math.abs(MIC.midi-m)<.7)&&(!rep||FOL.dip)){
  if(!FOL.cand)FOL.cand=now;
  if(now-FOL.cand>60){followGo(FOL.i+1);return}
 }else FOL.cand=0;
 fbApply(exp)}
async function followToggle(){
 const P=prompterState;
 if(FOL.run){FOL.run=false;$('prPlay').textContent='▶ Devam';$('prSkip').hidden=true;setFb('');return}
 if(!(await micStart()))return;
 P.bpm=Math.max(20,Math.min(300,Number($('prBpm').value)||80));
 P.lookAhead=Math.max(1,Math.min(8,Number($('prLookAhead').value)||4));P.restMode=$('prRest').value;
 if(FOL.i<0||FOL.i>=P.stream.length){P.stream=buildPrompterStream(L);FOL.i=0}
 if(!P.stream.length){$('prStatus').textContent='Bu katmanda gösterilecek nota bulunamadı.';return}
 FOL.run=true;$('prPlay').textContent='Ⅱ Duraklat';$('prSkip').hidden=false;followGo(FOL.i)}
function rcView(run){$('rcSet').hidden=run;$('rcRun').hidden=!run}
function recOpen(){
 if(playing||prompterOpen){$('st').textContent='Çalarak yazmak için önce çalmayı durdur.';return}
 $('rcBpm').value=$('bpm').value;
 try{const o=JSON.parse(localStorage.getItem('porte.rec')||'null');if(o){['rcTr','rcMode','rcGrid','rcBpm'].forEach(k=>{if(o[k]!=null)$(k).value=o[k]});$('rcMet').checked=!!o.rcMet}}catch(e){}
 $('rcTm').hidden=$('rcMode').value==='free';$('rcHint').textContent='';rcView(false);$('rcDlg').hidden=false}
async function recGo(){
 const free=$('rcMode').value==='free',b=free?100:Math.round(+$('rcBpm').value);
 if(!(b>=20&&b<=300)){$('rcHint').textContent='Tempo 20–300 arası olmalı.';return}
 try{localStorage.setItem('porte.rec',JSON.stringify({rcTr:$('rcTr').value,rcMode:$('rcMode').value,rcGrid:$('rcGrid').value,rcBpm:$('rcBpm').value,rcMet:$('rcMet').checked}))}catch(e){}
 $('rcGo').disabled=true;const ok=await micStart();$('rcGo').disabled=false;
 if(!ok){$('rcHint').textContent=$('prCents').textContent||'Mikrofon açılamadı.';return}
 const nb=free?0:Math.max(1,Math.round(MB())),lead=free?800:300,spb=free?400:60000/b;MIC.thr=.006;
 Object.assign(REC,{bpm:b,tr:+$('rcTr').value,free,met:!free&&$('rcMet').checked,spb,nb:Math.max(1,nb),k:-nb,notes:[],cur:null,cand:null,gap:0,peak:0,dip:false,last:'',ph:'count',
  t0:performance.now()+lead+nb*spb,a0:ctx.currentTime+(lead+nb*spb)/1000});
 rcView(true);$('rcBig').textContent=nb;$('rcLive').textContent='';REC.on=true}
function recClose(te){const c=REC.cur;if(c){c.e=te;if(c.e-c.s>=70)REC.notes.push(c)}REC.cur=null;REC.cand=null;REC.gap=0;REC.dip=false}
function recOpenN(m,ts){REC.cur={m,s:ts,e:ts};REC.cand=null;REC.gap=0;REC.dip=false;REC.peak=MIC.rms;if(REC.notes.length>=800)recFinish(true)}
function recStep(){
 const now=performance.now(),ac=ctx.currentTime,lv=$('rcLvl');if(lv)lv.style.width=Math.min(100,MIC.rms*400)+'%';
 while(REC.a0+REC.k*REC.spb/1000<ac+.25){
  if(REC.k<0||REC.met)metroClick(Math.max(0,REC.a0+REC.k*REC.spb/1000-ac),REC.k%REC.nb===0);
  REC.k++}
 if(REC.ph==='count'){
  const left=Math.ceil((REC.t0-now)/REC.spb);
  if(left>0){const x=String(left);if($('rcBig').textContent!==x)$('rcBig').textContent=x;return}
  REC.ph='rec';$('rcBig').textContent='● Çal'}
 const t=now-REC.t0,r=MIC.rms,c=REC.cur,mf=MIC.midi,m=mf==null?null:(c&&Math.abs(mf-c.m)<.7?c.m:Math.round(mf));
 REC.peak=Math.max(r,REC.peak*.97);
 const dipNow=r<.012||r<.35*REC.peak;
 if(c){
  if(m==null){if(!REC.gap)REC.gap=t||1;if(t-REC.gap>=60)recClose(REC.gap)}
  else{
   REC.gap=0;
   if(m!==c.m){if(REC.cand&&REC.cand.m===m){if(t-REC.cand.t>=60){const ts=REC.cand.t;recClose(ts);recOpenN(m,ts)}}else REC.cand={m,t}}
   else{REC.cand=null;
    if(dipNow){if(!REC.dip){REC.dip=true;REC.dipT=t;REC.dipMin=r}else REC.dipMin=Math.min(REC.dipMin,r)}
    else if(REC.dip){REC.dip=false;if(r>1.8*REC.dipMin&&t-REC.dipT>=40){const ts=REC.dipT;recClose(ts);recOpenN(m,ts)}}}
  }
 }else if(m!=null){if(REC.cand&&REC.cand.m===m){if(t-REC.cand.t>=60)recOpenN(m,REC.cand.t)}else REC.cand={m,t}}
 else REC.cand=null;
 if(!REC.on)return;
 const x=(m==null?'Dinleniyor…':'Algılanan: '+mName(m+REC.tr))+' · Yazılan nota: '+REC.notes.length;
 if(x!==REC.last){REC.last=x;$('rcLive').textContent=x}}
function recFinish(save){
 if(!REC.on)return;
 if(REC.ph==='rec'&&REC.cur)recClose(performance.now()-REC.t0);
 REC.on=false;MIC.thr=0;if(!prompterOpen)micStop();$('rcDlg').hidden=true;
 if(!save)return;
 if(!REC.notes.length){$('st').textContent='Nota algılanmadı. Mikrofona daha yakın çal.';return}
 let evs,cnt;
 if(REC.free){cnt=REC.notes.length;evs=REC.notes.map(n=>{const da=pitchToDA(n.m+REC.tr);return dfN(da.d,dur,da.a)})}
 else{
  const q=$('rcGrid').value==='8'?2:1,u=REC.spb/4*q,raw=REC.notes.map(n=>({pitch:n.m+REC.tr,s:Math.max(0,Math.round((n.s-40)/u)*q),e:Math.round((n.e-40)/u)*q})).filter(n=>n.e>0).sort((a,b)=>a.s-b.s),vc=[];
  for(const n of raw){
   n.e=Math.max(n.e,n.s+q);const p=vc[vc.length-1];
   if(p){if(n.s<p.e){if(n.s>p.s)p.e=n.s;else{n.s=p.e;n.e=Math.max(n.e,n.s+q)}}else if(q===1&&n.s-p.e<=1)p.e=n.s}
   vc.push(n)}
  if(!vc.length){$('st').textContent='Nota algılanmadı. Mikrofona daha yakın çal.';return}
  cnt=vc.length;evs=voiceToEvents(vc,TS[0]*16/TS[1])}
 snap();sel.clear();
 if(cur==null)ev.push(...evs);else{ev.splice(cur,0,...evs);cur+=evs.length}
 if(!REC.free){$('bpm').value=REC.bpm;$('bpm').dispatchEvent(new Event('input'))}
 render();info();
 $('st').textContent=(REC.free?'Çalarak yazıldı: '+cnt+' nota.':'Çalarak yazıldı: '+cnt+' nota, tempo '+REC.bpm+'.')+' '+REC.notes.slice(0,14).map(n=>mName(n.m+REC.tr)).join(' ')}

;
/* ================= prompter.js ================= */
// Porte module: ui/prompter.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function buildPrompterStream(layerIndex=L){
 const layer=layers[layerIndex];
 if(!layer||!Array.isArray(layer.ev))return [];
 // timeline() tekrar işaretlerini ve ölçü içindeki gerçek nota sırasını çözer.
 return timeline(layer.ev).map((x,index)=>({
  index, sourceIndex:x.i, beat:x.t, duration:x.e.u,
  isRest:!!x.e.r,
  midi:x.e.r?null:midi(x.e),
  midis:x.e.r?[]:midis(x.e),
  note:x.e.r?null:{d:x.e.d,a:x.e.a||0,chord:(x.e.chord||[]).map(n=>({d:n.d,a:n.a||0})),u:x.e.u},
  clef:layer.clef||'G'
 }));
}
function buildPrompterAudioStream(scope='selected',selectedLayer=L){
 const indexes=scope==='all'?layers.map((_,i)=>i):[selectedLayer];
 const events=[];
 indexes.forEach(k=>{
  const layer=layers[k];if(!layer)return;
  timeline(layer.ev).forEach(x=>{
   if(x.e.r)return;
   midis(x.e).forEach(m=>events.push({beat:x.t,duration:x.e.u,midi:m,layerIndex:k}));
  });
 });
 return events.sort((a,b)=>a.beat-b.beat||a.layerIndex-b.layerIndex);
}
function ensurePrompterBus(){
 if(!ctx)ctx=mkCtx();
 if(!prompterBus||prompterBus.c!==ctx){
  const g=ctx.createGain();g.gain.value=0;g.connect(getBus());prompterBus={c:ctx,g};
 }
 return prompterBus.g;
}
function prompterPlayNote(m,len,layerIndex,when=0){
 if(!ctx)ctx=mkCtx();
 if(ctx.state==='suspended')ctx.resume();
 const layer=layers[layerIndex],velocity=(layer?.vol??100)/100;
 if(velocity<=0)return;
 let dest=ensurePrompterBus();
 if(prompterState.audioScope==='all'&&ctx.createStereoPanner&&layers.every(l=>l.ev.length)){const pn=ctx.createStereoPanner();pn.pan.value=layerIndex?.18:-.18;pn.connect(dest);dest=pn}
 voice(m,Math.max(.04,len),Math.max(ctx.currentTime,when),velocity,dest,voiceProfileForLayer(layerIndex));
}
function resetPrompterAudio(){
 prompterState.audioStream=prompterState.audioEnabled
  ?buildPrompterAudioStream(prompterState.audioScope,L):[];
 prompterState.audioCursor=0;
 prompterState.audioCursorBeat=prompterState.startBeat||0;
 while(prompterState.audioCursor<prompterState.audioStream.length&&prompterState.audioStream[prompterState.audioCursor].beat<prompterState.audioCursorBeat-1e-6)prompterState.audioCursor++;
 {const gm=[];prompterState.audioStream.forEach(n=>{if(voiceProfileForLayer(n.layerIndex)==='guitar')gm.push(n.midi)});
  if(gm.length){try{ctx=ctx||mkCtx();ksWarm(gm,{budget:5})}catch(e){}}} // arka planda, çalmayı beklemeden
 {const pm=[],em=[];prompterState.audioStream.forEach(n=>{const p=voiceProfileForLayer(n.layerIndex);if(p==='piano')pm.push(n.midi);else if(p==='eguitar')em.push(n.midi)});
  try{ctx=ctx||mkCtx();if(pm.length)pianoWarm(pm);if(em.length)egWarm(em)}catch(e){}}
}
function pumpPrompterAudio(beat){
 if(!prompterState.audioEnabled||!prompterState.audioStream.length)return;
 const stream=prompterState.audioStream,T=prompterState.tm,sec=x=>T?T.sec(x):x*60/prompterState.bpm,spb=60/(T?T.bpmAt(beat):prompterState.bpm);
 if(beat-prompterState.audioCursorBeat>4){
  while(prompterState.audioCursor<stream.length&&stream[prompterState.audioCursor].beat<beat)prompterState.audioCursor++;
  prompterState.audioCursorBeat=beat;
 }
 const la=Math.max(.12,.28/spb),lim=prLoopOn()?Math.min(beat+la,prompterState.loopEnd-1e-6):beat+la;
 while(prompterState.audioCursor<stream.length&&stream[prompterState.audioCursor].beat<=lim){
  const n=stream[prompterState.audioCursor++];
  if(sec(beat)-sec(n.beat)>.15)continue;
  const seconds=(sec(n.beat+n.duration)-sec(n.beat))*.94;
  const when=ctx.currentTime+Math.max(0,sec(n.beat)-sec(beat));
  prompterPlayNote(n.midi,seconds,n.layerIndex,when);
 }
 prompterState.audioCursorBeat=beat;
}
function prompterSnapshot(beat){
 const s=prompterState.stream;
 if(!s.length)return {beat,current:null,next:[]};
 // Beat normalde ileri aktığı için akışın başından aramak yerine kursoru ilerlet.
 // Başlangıç/seek gibi geri dönüşlerde kursor startPrompterClock tarafından sıfırlanır.
 let i=prompterState.snapshotCursor;
 while(i<s.length&&beat>=s[i].beat+s[i].duration-1e-7)i++;
 // Akışta küçük boşluk varsa o aralıkta mevcut nota göstermeyelim.
 const index=i<s.length&&beat>=s[i].beat-1e-7?i:(i>=s.length?s.length:-1);
 prompterState.snapshotCursor=i;
 const current=index>=0&&index<s.length?s[index]:null;
 const nextStart=index<0?0:index+1;
 const next=s.slice(nextStart,nextStart+prompterState.lookAhead);
 return {beat,current,next,index};
}
function emitPrompterTick(beat){
 // Ses için gerçek beat kullanılır (pump fonksiyonları); görsel, kulaklık gecikmesi kadar geride kalır.
 const P=prompterState;
 const dBeats=P.audioEnabled?((Number(P.audioLatency)||0)/1000)*((P.tm?P.tm.bpmAt(beat):P.bpm)/60):0;
 // Görsel, bu geçişin başladığı beat'in (başlangıç / döngü başı) gerisine inmez.
 const visualBeat=Math.max(P.startBeat||0,beat-dBeats);
 const snapshot=prompterSnapshot(visualBeat);
 prompterState.currentIndex=snapshot.index??-1;
 document.dispatchEvent(new CustomEvent('porte-prompter-tick',{detail:snapshot}));
 return snapshot;
}
function hmSync(){
 const v=Math.max(0,Math.min(500,Math.round(Number(prompterState.audioLatency)||0)));
 prompterState.audioLatency=v;
 if($('hmSlider'))$('hmSlider').value=v;
 if($('hmVal'))$('hmVal').textContent=v+' ms';
 hmMark();
}
function hmMark(){
 const v=prompterState.audioLatency;
 document.querySelectorAll('#prHm,[onclick="hmOpen()"]').forEach(b=>{b.textContent=v?'🎧 Kulaklık modu: Açık':'🎧 Kulaklık modu'});
 $('hmOff').hidden=!v;
}
function hmStore(){try{localStorage.setItem('porte.hmLat',String(prompterState.audioLatency))}catch(e){}}
function hmState(name){$('hmIntro').hidden=name!=='intro';$('hmMeas').hidden=name!=='measuring';$('hmRes').hidden=name!=='result'}
function hmClearTimers(){clearTimeout(hmWaitT);clearTimeout(hmMissT);hmWaitT=hmMissT=null;hmArmed=false}
function hmOpen(){
 if(playing)stopPlay();
 if(prompterState.active)stopPrompterClock();
 hmMeasurements=[];hmSync();$('hmRt').value=hmRt;hmState('intro');$('hm').hidden=false;
 try{$('hmGo').focus()}catch(e){}
}
function hmClose(){hmClearTimers();$('hm').hidden=true}
function hmNext(msg){
 hmClearTimers();
 if(!ctx)ctx=mkCtx();
 if(ctx.state==='suspended')ctx.resume();
 $('hmTap').hidden=false;
 $('hmCount').textContent=(hmMeasurements.length+1)+' / '+HM_ROUNDS;
 $('hmHint').textContent=msg||'Hazır ol; sesi duyar duymaz bas.';
 hmWaitT=setTimeout(hmBeep,1200+Math.random()*1800); // rastgele bekleme: önceden tahmin edilemesin
}
function hmBeep(){
 if(ctx.state!=='running'){hmWaitT=setTimeout(hmBeep,150);return}
 const lead=.12,c=ctx.currentTime,p=performance.now(),t=c+lead; // aynı anda örneklenen ses/performans saati
 const osc=ctx.createOscillator(),g=ctx.createGain();
 osc.type='sine';osc.frequency.value=1000;
 g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(.4,t+.005);
 g.gain.setTargetAtTime(0,t+.08,.05);
 osc.connect(g);g.connect(getBus());
 osc.start(t);osc.stop(t+.2);
 hmBeepPerf=p+lead*1000;hmArmed=true; // referans: sesin planlanan başlangıcı (performance.now ekseninde)
 hmMissT=setTimeout(()=>{if(hmArmed)hmNext('Duyulmadı; bu tur tekrarlanıyor.')},lead*1000+HM_TIMEOUT);
}
function hmStart(){hmMeasurements=[];hmState('measuring');hmNext()}
function hmOnTap(e){
 if($('hmMeas').hidden||(e&&e.repeat))return;
 const now=performance.now(),ts=e&&e.timeStamp>0&&Math.abs(e.timeStamp-now)<1000?e.timeStamp:now; // olay zamanı: işleyici gecikmesinden etkilenmez
 const m=ts-hmBeepPerf;
 if(!hmArmed||m<HM_MIN_RT){hmNext('Çok erken! Sesi bekle, duyunca bas.');return}
 hmClearTimers();
 hmMeasurements.push(m);
 if(hmMeasurements.length<HM_ROUNDS)hmNext('Bir daha.');else hmShowResult();
}
function hmEstimate(){
 // En düşük ve en yüksek ölçüm atılır, kalanın ortalaması alınır (5 ölçümde 3 değer)
 const s=[...hmMeasurements].sort((a,b)=>a-b),k=s.length>=5?s.slice(1,-1):s;
 const mean=k.length?k.reduce((a,b)=>a+b,0)/k.length:0,spread=k.length?k[k.length-1]-k[0]:0;
 return{mean,spread,rt:hmRt,latency:Math.max(0,Math.min(500,Math.round((mean-hmRt)/5)*5))};
}
function hmShowResult(){
 const e=hmEstimate(),q=e.spread<=40?'tutarlı':e.spread<=90?'orta':'dağınık, tekrar denemen önerilir';
 $('hmResTxt').textContent='Ortalama: '+Math.round(e.mean)+' ms − tepki payı '+e.rt+' ms = tahmini gecikme '+e.latency+' ms. Ölçümler '+q+' (fark '+Math.round(e.spread)+' ms).';
 hmState('result');
}
function hmApply(){
 prompterState.audioLatency=hmEstimate().latency;
 hmClose();hmSync();hmStore();
 $('st').textContent='Kulaklık gecikmesi: '+prompterState.audioLatency+' ms';
}
function prElapsedBeat(el){const P=prompterState,T=P.tm;return T?T.beat(T.sec(P.startBeat)+el):P.startBeat+el*(P.bpm/60)}
function prBuildTM(){return mkTM(prompterState.bpm,prompterState.bpm/(+$('bpm').value||100))}
function currentPrompterBeat(){
 if(!prompterState.active)return prompterState.pausedBeat||0;
 if(prompterState.countdownTimer!==null)return prompterState.startBeat;
 if(prompterState.audioEnabled&&ctx)return prElapsedBeat(ctx.currentTime-prompterState.audioStartTime);
 return prElapsedBeat((performance.now()-prompterState.startedAt)/1000);
}
function stopPrompterClock(natural=false){
 if(prompterState.active)prompterState.pausedBeat=Math.max(0,currentPrompterBeat());
 if(prompterState.timer!==null){clearInterval(prompterState.timer);prompterState.timer=null;}
 if(prompterState.countdownTimer!==null){clearInterval(prompterState.countdownTimer);prompterState.countdownTimer=null;}
 prompterState.active=false;
 prompterState.countdownUntil=0;
 if(prompterBus&&ctx&&prompterBus.c===ctx){prompterBus.g.gain.cancelScheduledValues(ctx.currentTime);prompterBus.g.gain.setValueAtTime(prompterBus.g.gain.value,ctx.currentTime);prompterBus.g.gain.linearRampToValueAtTime(0,ctx.currentTime+.02);}
 document.dispatchEvent(new CustomEvent('porte-prompter-stop',{detail:{natural:!!natural}}));
}
function pumpPrompterMetronome(){
 if(!prompterState.metronomeEnabled)return;
 ctx=ctx||mkCtx();if(ctx.state==='suspended')ctx.resume();
 const interval=60/Math.max(20,Math.min(300,Number(prompterState.metronomeBpm)||120)),now=ctx.currentTime;
 if(!prompterState.metroNextTime)prompterState.metroNextTime=now;
 while(prompterState.metroNextTime<=now+.08){if(now-prompterState.metroNextTime<=.1)metroClick(Math.max(0,prompterState.metroNextTime-now),prompterState.metroCount%MB()<1e-6);prompterState.metroNextTime+=interval;prompterState.metroCount++;}
}
function seekPrompterCursors(beat){
 const P=prompterState;
 let si=P.stream.findIndex(n=>beat<n.beat+n.duration-1e-7);
 P.snapshotCursor=si<0?P.stream.length:si;
 let ai=P.audioStream.findIndex(n=>n.beat>=beat-1e-7);
 P.audioCursor=ai<0?P.audioStream.length:ai;
 P.audioCursorBeat=beat;
}
function rewindPrompterLoop(beat){
 const P=prompterState,ls=P.loopStart,over=Math.min(Math.max(0,beat-P.loopEnd),.25);
 P.startBeat=ls+over;P.pausedBeat=ls;P.startedAt=performance.now();
 if(P.audioEnabled&&ctx)P.audioStartTime=ctx.currentTime;
 seekPrompterCursors(ls);
 invalidatePrompterRender();
 pumpPrompterAudio(P.startBeat);emitPrompterTick(P.startBeat);
}
function prMeasure(n){const old=ev;ev=layers[L].ev;try{const o=layout().o[n.sourceIndex];return o?o.m+1:null}finally{ev=old}}
function prClampLoop(){
 const P=prompterState,s=P.stream,end=s.length?s[s.length-1].beat+s[s.length-1].duration:0;
 if(P.loopEnd>end)P.loopEnd=end;
 if(P.loopStart>=end-1e-7)P.loopStart=0;
 if(P.loopEnd>0&&P.loopStart>=P.loopEnd-1e-7)P.loopEnd=0;
}
function prUpdateLoopUI(){
 const P=prompterState,s=P.stream;let t='Şu anki nota';
 if(P.loopEnabled&&s.length){
  const a=prNoteAt(P.loopStart),e=P.loopEnd>0?[...s].reverse().find(n=>n.beat<P.loopEnd-1e-7):null,ma=a&&prMeasure(a),mb=e&&prMeasure(e);
  t+=' · Döngü: '+(prLoopOn()&&ma&&mb?'ölçü '+(ma===mb?ma:ma+'–'+mb):ma?'A: ölçü '+ma+', B seçilmedi':'kapalı');
 }
 const k=document.querySelector('#prompter .pr-current .pr-kicker');if(k)k.textContent=t;
 const b=$('prLoop');if(b)b.setAttribute('aria-pressed',String(!!P.loopEnabled));
}
function prSetA(){
 const P=prompterState,n=prNoteAt(prCurBeat());
 if(!n){$('prStatus').textContent='A için ekranda bir nota olmalı.';return}
 P.loopStart=n.beat;if(P.loopEnd<=P.loopStart+1e-7)P.loopEnd=0;
 P.loopEnabled=true;prUpdateLoopUI();$('prStatus').textContent='A noktası ayarlandı.';
}
function prSetB(){
 const P=prompterState,n=prNoteAt(prCurBeat());
 if(!n){$('prStatus').textContent='B için ekranda bir nota olmalı.';return}
 const b=n.beat+n.duration;
 if(b<=P.loopStart+1e-7){$('prStatus').textContent='B, A’dan sonra olmalı.';return}
 P.loopEnd=b;P.loopEnabled=true;prUpdateLoopUI();$('prStatus').textContent='B noktası ayarlandı.';
}
function prToggleLoop(){
 const P=prompterState;P.loopEnabled=!P.loopEnabled;prUpdateLoopUI();
 $('prStatus').textContent=!P.loopEnabled?'Döngü kapalı.':P.loopEnd>P.loopStart+1e-7?'Döngü açık.':'Döngü için B noktasını da ayarla.';
}
function startPrompterClock(options={}){
 stopPrompterClock();
 const bpm=Math.max(20,Math.min(300,Number(options.bpm)||prompterState.bpm||80));
 const layerIndex=Number.isInteger(options.layerIndex)?options.layerIndex:L;
 prompterState.bpm=bpm;
 prompterState.tm=prBuildTM();
 prompterState.stream=buildPrompterStream(layerIndex);
 prompterState.snapshotCursor=0;
 prompterState.lookAhead=Math.max(1,Math.min(8,Number(options.lookAhead)||prompterState.lookAhead||4));
 prompterState.startBeat=Math.max(0,Number(options.startBeat)||0);
 prompterState.pausedBeat=prompterState.startBeat;
 resetPrompterAudio();
 if(!prompterState.stream.length)return false;
 prompterState.active=true;
 const countdown=Math.max(0,Math.min(30,Number(options.countdown??prompterState.countdownSeconds)||0));
 if(prompterState.metronomeEnabled){ctx=ctx||mkCtx();if(ctx.state==='suspended')ctx.resume();prompterState.metroNextTime=ctx.currentTime;prompterState.metroCount=0;}
 const begin=()=>{
  if(!prompterState.active)return;
  if(prompterState.audioEnabled){ctx=ctx||mkCtx();if(ctx.state==='suspended')ctx.resume();const pbus=ensurePrompterBus();pbus.gain.cancelScheduledValues(ctx.currentTime);pbus.gain.setValueAtTime(1,ctx.currentTime);prompterState.audioStartTime=ctx.currentTime;}
  prompterState.startedAt=performance.now();
  invalidatePrompterRender();
  if(!prompterState.metroNextTime)prompterState.metroNextTime=ctx?ctx.currentTime:0;
  const tick=()=>{
   if(!prompterState.active)return;
   const beat=currentPrompterBeat();
   if(prLoopOn()&&beat>=prompterState.loopEnd-1e-7){rewindPrompterLoop(beat);return}
   pumpPrompterAudio(beat);
   pumpPrompterMetronome();
   emitPrompterTick(beat);
   const last=prompterState.stream[prompterState.stream.length-1];
   if(beat>=last.beat+last.duration)stopPrompterClock(true);
  };
  pumpPrompterAudio(prompterState.startBeat);
  emitPrompterTick(prompterState.startBeat);
  prompterState.timer=setInterval(tick,25);
  document.dispatchEvent(new CustomEvent('porte-prompter-start'));
 };
 if(countdown>0){
  prompterState.countdownUntil=performance.now()+countdown*1000;
  document.dispatchEvent(new CustomEvent('porte-prompter-countdown',{detail:{seconds:countdown}}));
  let lastShown=countdown;
  const countTick=()=>{
   if(!prompterState.active)return;
   pumpPrompterMetronome();
   const remaining=Math.max(0,Math.ceil((prompterState.countdownUntil-performance.now())/1000));
   if(remaining!==lastShown){lastShown=remaining;document.dispatchEvent(new CustomEvent('porte-prompter-countdown',{detail:{seconds:remaining}}));}
   if(remaining<=0){clearInterval(prompterState.countdownTimer);prompterState.countdownTimer=null;begin();}
  };
  prompterState.countdownTimer=setInterval(countTick,80);
 }else begin();
 return true;
}
function setPrompterTempo(bpm){
 const beatBefore=prompterState.active?currentPrompterBeat():null;
 prompterState.bpm=Math.max(20,Math.min(300,Number(bpm)||80));
 prompterState.tm=prBuildTM();
 if(prompterState.active){
  const beat=beatBefore;
  prompterState.startBeat=beat;prompterState.pausedBeat=beat;
  prompterState.startedAt=performance.now();
  if(prompterState.audioEnabled&&ctx)prompterState.audioStartTime=ctx.currentTime;
 }
 if(prompterState.metronomeEnabled&&ctx){prompterState.metroNextTime=ctx.currentTime;prompterState.metroCount=0;}
 return prompterState.bpm;
}
function prompterNoteName(n){
 if(!n)return '—';
 if(n.isRest)return 'Es';
 const ns=[{d:n.note.d,a:n.note.a||0},...(n.note.chord||[])];
 return ns.map(v=>NAMES[((v.d%7)+7)%7]+(v.a>0?'♯':v.a<0?'♭':'')).join(' + ');
}
function prompterStaffSvg(n,small=false,restMode=prompterState.restMode){
 const w=small?180:720,h=small?82:170,mid=small?40:82,step=small?7:13;
 const clef=n&&n.clef==='F'?'F':'G',baseD=clef==='F'?-10:2;
 let s=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Nota portede" xmlns="${NS}">`;
 for(let i=0;i<5;i++){const y=mid-2*step+i*step;s+=`<line x1="${small?7:22}" x2="${w-(small?7:22)}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="${small?1:1.5}"/>`}
 s+=`<text x="${small?10:28}" y="${mid+step*1.5}" font-size="${small?30:64}" fill="var(--ink)">${clef==='F'?'𝄢':'𝄞'}</text>`;
 if(n){
  if(n.isRest){if(restMode!=='text'){if(n.duration===1){const k=step/10;s+=`<path d="${qRestD(w/2,mid-2*step+.8*step,k)}" fill="none" stroke="var(--ink)" stroke-width="${(2.4*k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`}else s+=`<text x="${w/2}" y="${mid+9}" text-anchor="middle" font-size="${small?23:46}" fill="var(--ink)">𝄽</text>`}}
  else{
   const x=w*(small?.66:.63),fill=n.duration<=1?'var(--ink)':'var(--card)',ns=[{d:n.note.d,a:n.note.a||0},...(n.note.chord||[])].sort((a,b)=>a.d-b.d);
   ns.forEach((v,j)=>{
    const staffStep=v.d-baseD,y=mid+2*step-staffStep*(step/2),prev=ns[j-1],off=prev&&Math.abs(v.d-prev.d)===1?(j%2?-5:5):0,nx=x+off;
    for(let q=-2;q>=staffStep;q-=2){const ledgerY=mid+2*step-q*step/2;s+=`<line x1="${nx-17}" x2="${nx+17}" y1="${ledgerY}" y2="${ledgerY}" stroke="var(--ink)" stroke-width="1.5"/>`}
    for(let q=10;q<=staffStep;q+=2){const ledgerY=mid+2*step-q*step/2;s+=`<line x1="${nx-17}" x2="${nx+17}" y1="${ledgerY}" y2="${ledgerY}" stroke="var(--ink)" stroke-width="1.5"/>`}
    s+=`<ellipse cx="${nx}" cy="${y}" rx="${small?7:13}" ry="${small?5:9}" transform="rotate(-20 ${nx} ${y})" fill="${fill}" stroke="var(--ink)" stroke-width="${small?1.3:2}"/>`;
    if(v.a){s+=`<text x="${nx-(small?17:30)}" y="${y+5}" font-size="${small?15:28}" fill="var(--ink)">${v.a>0?'♯':'♭'}</text>`}
   });
  }
 }
 return s+'</svg>';
}
function invalidatePrompterRender(){lastRenderedIndex=-2;lastRenderedNextKey='';}
function renderPrompter(snapshot){
 if(!prompterOpen)return;
 const mode=$('prDisplay').value;
 const effRestMode=mode==='staff'?'symbol':mode==='sol'?'text':prompterState.restMode;
 if(!prompterState.stream.length){invalidatePrompterRender();$('prStatus').textContent='Bu katmanda nota yok.';$('prCurrentName').textContent='—';$('prCurrentStaff').innerHTML='';$('prNext').innerHTML='';return;}
 const idx=snapshot?.index??-1,nextKey=(snapshot?.next||[]).map(n=>n.index).join(',');
 const renderKey=[idx,nextKey,mode,effRestMode,prompterState.lookAhead].join('|');
 if(idx===lastRenderedIndex&&renderKey===lastRenderedNextKey)return;
 lastRenderedIndex=idx;lastRenderedNextKey=renderKey;
 const cur=snapshot&&snapshot.current,next=snapshot&&snapshot.next||[];
 const showStaff=mode!=='sol',showSol=mode!=='staff';
 const currentStaff=$('prCurrentStaff'),currentName=$('prCurrentName');
 const countDisplay=$('prCountDisplay');
 currentStaff.innerHTML=showStaff&&cur?prompterStaffSvg(cur,false,effRestMode).replace(/^<svg[^>]*>|<\/svg>$/g,''):'';
 currentStaff.style.display=showStaff?'block':'none';
 currentName.textContent=cur?(cur.isRest?(effRestMode==='text'?'Es':''):prompterNoteName(cur)):'—';
 currentName.style.display=(showSol&&currentName.textContent)?'block':'none';
 
 $('prStatus').textContent=cur?'Nota '+(cur.index+1)+' / '+prompterState.stream.length:'Parça tamamlandı.';
 const box=$('prNext');box.innerHTML='';
 next.forEach(n=>{
  const card=document.createElement('div');card.className='pr-next-card';
  if(showStaff){const wrap=document.createElement('div');wrap.innerHTML=prompterStaffSvg(n,true,effRestMode);card.appendChild(wrap.firstElementChild)}
  if(showSol){const text=n.isRest?(effRestMode==='text'?'Es':''):prompterNoteName(n);if(text){const name=document.createElement('span');name.textContent=text;card.appendChild(name)}}
  box.appendChild(card);
 });
 for(let i=next.length;i<prompterState.lookAhead;i++){const card=document.createElement('div');card.className='pr-next-card';card.textContent='·';box.appendChild(card)}
 countDisplay.hidden=true;
}
function openPrompter(){
 if(playing)stopPlay();
 commit();
 prompterReturnFocus=document.activeElement;prompterOpen=true;$('prompter').hidden=false;
 prompterState.pausedBeat=0;prompterState.startBeat=0;
 prompterState.stream=buildPrompterStream(L);prClampLoop();
 prompterState.snapshotCursor=0;
 $('prBpm').value=String(prompterState.bpm);
 $('prCountdown').value=String(prompterState.countdownSeconds);
 $('prLookAhead').value=String(prompterState.lookAhead);
 $('prRest').value=prompterState.restMode;
 $('prAudio').value=prompterState.audioEnabled?'on':'off';
 $('prAudioScope').value=prompterState.audioScope;
 $('prAudioScopeWrap').hidden=!prompterState.audioEnabled;
 $('prMetro').checked=!!prompterState.metronomeEnabled;$('prMetroBpm').value=String(prompterState.metronomeBpm||120);$('prMetroBpm').disabled=!prompterState.metronomeEnabled;
 $('prPreview').checked=prompterState.previewEnabled!==false;$('prSize').value=prompterState.size||'medium';$('prDisplay').value=prompterState.display||'both';$('prWake').checked=!!prompterState.wake;
 $('prompter').classList.toggle('preview-off',!prompterState.previewEnabled);$('prompter').classList.remove('size-small','size-medium','size-large','size-xlarge');$('prompter').classList.add('size-'+(prompterState.size||'medium'));
 $('prPlay').textContent='▶ Oynat';invalidatePrompterRender();prUpdateLoopUI();
 renderPrompter(prompterSnapshot(0));
 if(prompterState.wake)setPrompterWakeLock(true);
 document.body.style.overflow='hidden';
 const firstPrompterControl=$('prFullscreen');if(firstPrompterControl)firstPrompterControl.focus();
}
function closePrompter(){
 stopPrompterClock();
 if(document.fullscreenElement===$('prompter'))document.exitFullscreen().catch(()=>{});
 setPrompterFocusMode(false);
 setPrompterWakeLock(false,false);
 prompterOpen=false;$('prompter').hidden=true;
 document.body.style.overflow='';
 if(prompterReturnFocus&&prompterReturnFocus.focus)prompterReturnFocus.focus();prompterReturnFocus=null;
}
function togglePrompter(){
 if(prompterState.active){stopPrompterClock();$('prCountDisplay').hidden=true;$('prPlay').textContent='▶ Devam';return}
 prompterState.bpm=Math.max(20,Math.min(300,Number($('prBpm').value)||80));
 prompterState.countdownSeconds=Math.max(0,Math.min(30,Number($('prCountdown').value)||0));
 prompterState.lookAhead=Math.max(1,Math.min(8,Number($('prLookAhead').value)||4));
 prompterState.restMode=$('prRest').value;
 prompterState.audioEnabled=$('prAudio').value==='on';
 prompterState.audioScope=$('prAudioScope').value;
 let st0=prompterState.pausedBeat||0;
 if(prLoopOn()&&st0>=prompterState.loopEnd-1e-7)st0=prompterState.loopStart;
 const ok=startPrompterClock({bpm:prompterState.bpm,layerIndex:L,lookAhead:prompterState.lookAhead,startBeat:st0,countdown:st0>0?0:prompterState.countdownSeconds});
 if(ok)$('prPlay').textContent='Ⅱ Duraklat';
 else $('prStatus').textContent='Bu katmanda gösterilecek nota bulunamadı.';
}
function restartPrompter(){
 stopPrompterClock();const rs=prLoopOn()?prompterState.loopStart:0;prompterState.pausedBeat=rs;prompterState.startBeat=rs;invalidatePrompterRender();
 $('prCountDisplay').hidden=true;
 if(prompterOpen){
  const ok=startPrompterClock({bpm:prompterState.bpm,layerIndex:L,lookAhead:prompterState.lookAhead,countdown:prompterState.countdownSeconds,startBeat:rs});
  if(ok)$('prPlay').textContent='Ⅱ Duraklat';else $('prStatus').textContent='Bu katmanda gösterilecek nota bulunamadı.';
 }
}
async function setPrompterWakeLock(on,updatePreference=true){
 if(updatePreference)prompterState.wake=!!on;
 if(!on){if(prompterState.wakeLock){try{await prompterState.wakeLock.release()}catch(e){}prompterState.wakeLock=null;}return;}
 try{
  if('wakeLock' in navigator){
   if(prompterState.wakeLock&&prompterState.wakeLock.released===false)return;
   const lock=await navigator.wakeLock.request('screen');prompterState.wakeLock=lock;
   lock.addEventListener('release',()=>{if(prompterState.wakeLock===lock)prompterState.wakeLock=null;});
  }else if(prompterOpen)$('prStatus').textContent='Bu tarayıcı ekranı açık tutmayı desteklemiyor.';
 }catch(e){prompterState.wakeLock=null;if(prompterOpen)$('prStatus').textContent='Ekran uyanık tutulamadı.';}
}
function setPrompterFocusMode(on){
 prompterCssFullscreen=!!on;
 $('prompter').classList.toggle('focus-mode',prompterCssFullscreen);
 $('prFullscreen').textContent=prompterCssFullscreen?'Tam ekrandan çık':'Tam ekran';
}

;
/* ================= editor.js ================= */
// Porte module: ui/editor.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function info(){
 $('st').textContent=sel.size?sel.size+' nota seçili.':(inp==='sol'?'Do, Re, Mi tuşlarına bas. Notaya dokun: düzenle.':'Notaya dokun: düzenle. Boşluğa dokun: ekle.');
 updateEditUI();
}
function updateEditUI(){
 const ed=$('ed');if(!ed||expS)return;
 if(sel.size!==1&&replaceMode)setReplace(false);
 if(!sel.size){ed.hidden=true;chordMode=false;$('chordModeBtn').setAttribute('aria-pressed','false');$('chordModeBtn').textContent='Aynı ana nota ekle';return}
 ed.hidden=false;
 const one=sel.size===1?ev[selIdx()[0]]:null,count=one&&!one.r?midis(one).length:0;
 const lyricInput=$('lyricInput');if(lyricInput){lyricInput.value=one&&!one.r?(one.lyric||''):'';lyricInput.disabled=!one||!!one.r}
 $('edStatus').textContent=sel.size===1?(count>1?'1 olay · '+count+' nota':'1 nota'):sel.size+' olay';
 const canChord=sel.size===1&&!ev[selIdx()[0]]?.r;
 $('chordModeBtn').disabled=!canChord;
 if(!canChord&&chordMode){chordMode=false;$('chordModeBtn').setAttribute('aria-pressed','false');$('chordModeBtn').textContent='Aynı ana nota ekle'}
}
function applyLyric(){
 const ids=selIdx();if(ids.length!==1||!ev[ids[0]]||ev[ids[0]].r){$('st').textContent='Şarkı sözü eklemek için tek bir nota seç.';return}
 const value=$('lyricInput').value.trim(),e=ev[ids[0]];
 if((e.lyric||'')===value)return;
 snap();if(value)e.lyric=value;else delete e.lyric;
 render();$('st').textContent=value?'Şarkı sözü notaya eklendi.':'Notanın şarkı sözü kaldırıldı.';
}
function toggleMultiSelect(){
 multiSelect=!multiSelect;
 const b2=$('mSel2');
 b2.setAttribute('aria-pressed',multiSelect);
 b2.textContent='Toplu: '+(multiSelect?'Açık':'Kapalı');
 if(!multiSelect&&sel.size>1){
  const last=[...sel].pop();
  sel.clear();sel.add(last);
  render();
  $('st').textContent='Toplu seçim kapandı; yalnızca son nota seçili.';
 }
}
function selIdx(){return[...sel].sort((a,b)=>a-b)}
function mut(fn){const ids=selIdx();if(!ids.length){$('st').textContent='Önce nota seç.';return false}snap();ids.forEach(i=>fn(ev[i]));render();return true}
function shift(d){if(mut(e=>{if(!e.r){const mv=(n,t)=>{const nd=Math.max(-16,Math.min(18,n.d+d));t.a=(n.a||0)===keyAcc(n.d)?keyAcc(nd):(n.a||0);t.d=nd};mv(e,e);if(e.chord)e.chord=e.chord.map(n=>{const o={...n};mv(n,o);return o})}})){const e=ev[selIdx()[0]];if(!e.r)midis(e).forEach(m=>beep(m,.4));$('st').textContent=label(e)+(sel.size>1?' (ilk nota)':'')}}
function longer(d){mut(e=>{e.u=DL[Math.max(0,Math.min(4,DL.indexOf(e.u)+d))]})}
function delSel(){if(!sel.size)return;snap();ev=ev.filter((_,i)=>!sel.has(i));sel.clear();cur=null;render();info()}
function copySel(){const ids=selIdx();if(!ids.length){$('st').textContent='Önce kopyalanacak notaları seç.';return}clip=ids.map(i=>({...ev[i]}));$('st').textContent=clip.length+' nota kopyalandı.'}
function pasteSel(){if(!clip.length){$('st').textContent='Önce kopyala.';return}snap();const ids=selIdx(),at=ids.length?ids[ids.length-1]+1:ev.length;ev.splice(at,0,...clip.map(e=>({...e})));cur=null;sel=new Set(clip.map((_,j)=>at+j));render();$('st').textContent=clip.length+' nota yapıştırıldı.'}
function selAll(){sel=new Set(ev.map((_,i)=>i));render();info()}
function clearSel(){sel.clear();render();info()}
function seq(st){
 const out=[],pass={};let i=st,g=0,vp=1; /* vp: tekrarın kaçıncı turu (volta parantezleri için) */
 while(i<ev.length&&g++<5000){
  const e=ev[i];
  if(e.vs&&e.vs!==vp){let j=i;while(j<ev.length&&!ev[j].ve)j++;if(j<ev.length){if(!(ev[j+1]&&ev[j+1].vs))vp=1;i=j+1;continue}}
  out.push(i);
  if(e.re){
   let a=0,inv=false;for(let j=i;j>=0;j--){if(ev[j].rs){a=j;break}if(j<i&&ev[j].ve)inv=true;if(j<i&&ev[j].re&&!inv){a=j+1;break}if(ev[j].vs)inv=false}
   pass[i]=(pass[i]||0)+1;
   if(pass[i]<e.re){vp++;i=a;continue}
   vp=1;
  }
  if(e.ve&&!(ev[i+1]&&ev[i+1].vs))vp=1;
  i++;
 }
 return out;
}
function insHere(){const ids=selIdx();if(!ids.length){$('st').textContent='Önce hangi notanın arkasına ekleneceğini seç.';return}cur=ids[ids.length-1]+1;sel.clear();ui();render();$('st').textContent='Yeni notalar kesikli çizgiye eklenir.'}
let replaceMode=false;
function setReplace(on){replaceMode=on;const b=$('repBtn');b.setAttribute('aria-pressed',String(on));b.textContent=on?'Değiştir: Açık':'Değiştir'}
function toggleReplaceMode(){
 if(playing)return;
 if(sel.size!==1){$('st').textContent='Değiştirmek için tek bir nota seç.';return}
 setReplace(!replaceMode);
 if(replaceMode&&chordMode)toggleChordMode();
 $('st').textContent=replaceMode?'Portede yeni perdeye dokun veya Solfej tuşlarına bas.':'Değiştirme kapatıldı.';
}
function replaceNote(d,a){
 const e=ev[selIdx()[0]];if(!e)return;
 snap();
 if(e.r){delete e.r;e.d=d;e.a=a}
 else{
  const list=pitches(e).map(n=>({...n}));let k=0;
  list.forEach((n,i)=>{if(Math.abs(n.d-d)<Math.abs(list[k].d-d))k=i});
  list[k]={...list[k],d,a};
  const u=list.filter((n,i)=>i===k||n.d!==d).sort((x,y)=>x.d-y.d);
  e.d=u[0].d;e.a=u[0].a||0;
  if(u.length>1)e.chord=u.slice(1).map(n=>({d:n.d,a:n.a||0}));else delete e.chord;
 }
 render();updateEditUI();previewNotes(e,.32);
 $('st').textContent='Nota değiştirildi.';
}
function setAcc(a){
 if(playing)return;
 if(mut(e=>{if(!e.r){e.a=a;if(e.chord)e.chord=e.chord.map(n=>({...n,a}))}})){const e=ev[selIdx()[0]];if(!e.r)previewNotes(e,.32)}
}
function playFrom(){const ids=selIdx();play(ids.length?ids[0]:0)}
function addRep(){
 const ids=selIdx();if(!ids.length){$('st').textContent='Önce tekrarlanacak ölçüleri seç.';return}
 const a=ids[0],b=ids[ids.length-1],n=Math.max(2,Math.min(16,Math.round(+$('rn').value)||2));
 snap();ev.forEach((e,i)=>{if(i>=a&&i<=b){delete e.rs;delete e.re}});ev[a].rs=1;ev[b].re=n;
 render();$('st').textContent='Tekrarlayıcı eklendi: bu bölüm '+n+' kez çalınır.';
}
function delRep(){const ids=selIdx();if(!ids.length){$('st').textContent='Tekrarı kaldırmak için bölümü seç.';return}snap();ids.forEach(i=>{delete ev[i].rs;delete ev[i].re});render();$('st').textContent='Tekrarlayıcı kaldırıldı.'}
function voltaSel(n){
 const ids=selIdx();if(!ids.length){$('st').textContent='Önce bitiş parantezi altına alınacak ölçüleri seç.';return}
 const o=layout().o,m0=o[ids[0]].m,m1=o[ids[ids.length-1]].m,a=o.findIndex(p=>p.m===m0),b=o.length-1-[...o].reverse().findIndex(p=>p.m===m1);
 snap();ev.forEach((e,i)=>{if(i>=a&&i<=b){delete e.vs;delete e.ve}});ev[a].vs=n;ev[b].ve=1;
 render();$('st').textContent=n+'. bitiş eklendi (ölçü '+(m0+1)+(m1>m0?'–'+(m1+1):'')+'). Tekrar işaretini (:‖) ayrıca ekle; 2. turda 1. bitiş atlanır.'}
function voltaDel(){
 const ids=selIdx();if(!ids.length){$('st').textContent='Önce kaldırılacak bitişin ölçüsünü seç.';return}
 let c=0;snap();
 ev.forEach((e,a)=>{if(!e.vs)return;let b=a;while(b<ev.length&&!ev[b].ve)b++;if(b>=ev.length)b=a;if(ids.some(i=>i>=a&&i<=b)){delete ev[a].vs;delete ev[b].ve;c++}});
 render();$('st').textContent=c?'Bitiş parantezi kaldırıldı.':'Seçimde bitiş parantezi yok.'}
async function initStore(){
 try{const c=window.claude;if(c){const u=await c.use('user'),d=await c.use('db');if(u&&d){const id=await u.id();if(id)store=d.collection('data/users/'+id)}}}catch(e){}
 loadList();
}
async function loadList(){
 try{
  if(store){const s=await store.get();saved=s.docs.map(d=>({id:d.id,...d.data()}))}
  else saved=JSON.parse(localStorage.getItem('porte.scores')||'[]');
 }catch(e){saved=[]}
 saved=[...saved.filter(x=>!x.preset),...PRESETS];saved.sort((a,b)=>(b.t||0)-(a.t||0));showList();
}
async function saveSc(){
 const name=($('nm').value||'').trim()||'Adsız parça';
 const old=saved.find(x=>x.name===name&&!x.preset),id=old?old.id:'s'+Date.now().toString(36);
 if(old){ask('Bu adla kayıtlı bir partisyon var. Üzerine yazılsın mı?',()=>doSave(name,id),1,name);return}
 doSave(name,id)
}
async function doSave(name,id){
 commit();const rec={name,title:($('pieceTitle').value||'').trim(),composer:($('composer').value||'').trim(),ts:TS.slice(),ks:KS,bpm:+$('bpm').value,l:JSON.parse(JSON.stringify(layers)),t:Date.now(),prompter:{bpm:prompterState.bpm,countdownSeconds:prompterState.countdownSeconds,lookAhead:prompterState.lookAhead,restMode:prompterState.restMode,audioEnabled:prompterState.audioEnabled,audioScope:prompterState.audioScope,metronomeEnabled:prompterState.metronomeEnabled,metronomeBpm:prompterState.metronomeBpm,previewEnabled:prompterState.previewEnabled,size:prompterState.size,display:prompterState.display,wake:prompterState.wake,loopEnabled:prompterState.loopEnabled,loopStart:prompterState.loopStart,loopEnd:prompterState.loopEnd,audioLatency:prompterState.audioLatency}};
 try{
  if(store)await store.doc(id).set(rec);
  else localStorage.setItem('porte.scores',JSON.stringify([{id,...rec},...saved.filter(x=>x.id!==id&&!x.preset)]));
  $('st').textContent='“'+name+'” kaydedildi.';
 }catch(e){$('st').textContent='Kaydedilemedi: bu tarayıcıda kayıt kullanılamıyor.'}
 loadList();
}
function openSc(id){const r=saved.find(x=>x.id===id);if(!r)return;snap();prompterState.pausedBeat=0;prompterState.startBeat=0;prompterState.loopEnabled=false;prompterState.loopStart=0;prompterState.loopEnd=0;const lat=prompterState.audioLatency;if(r.prompter)Object.assign(prompterState,r.prompter);prompterState.audioLatency=lat;prompterState.pausedBeat=0;prompterState.startBeat=0;TS=tsOk(r.ts)?r.ts.map(Number):[4,4];tsUI();setKS(r.ks);ksUI();layers=ensureLayers(JSON.parse(JSON.stringify(r.l||[{ev:r.ev||[],clef:'G'},{ev:[],clef:'F'}])));if(r.preset)layers.forEach(l=>l.voice='piano');L=0;ev=layers[0].ev;layerUI();hmSync();$('bpm').value=r.bpm||100;$('bv').textContent=$('bpm').value;$('nm').value=r.name;$('pieceTitle').value=r.title||'';$('composer').value=r.composer||'';sel.clear();cur=null;render();$('st').textContent='“'+r.name+'” açıldı.'}
async function delSc(id){try{if(store)await store.doc(id).delete();else localStorage.setItem('porte.scores',JSON.stringify(saved.filter(x=>x.id!==id&&!x.preset)))}catch(e){}loadList()}
function showList(){
 const box=$('lst');box.innerHTML='';
 if(!saved.length){box.textContent='Kayıtlı parça yok.';return}
 saved.forEach(r=>{const d=document.createElement('div');d.className='sv';const n=document.createElement('span');n.textContent=r.name;
  const a=document.createElement('button');a.textContent='Aç';a.onclick=()=>openSc(r.id);
  const x=document.createElement('button');x.textContent='Sil';x.onclick=()=>ask('Bu partisyonu silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.',()=>delSc(r.id),2,r.name);
  const e=document.createElement('button');e.textContent='✎';e.title='Yeniden adlandır';e.setAttribute('aria-label','Yeniden adlandır');e.onclick=()=>renameRow(d,r);
  d.append(n,a);if(!r.preset)d.append(e,x);box.appendChild(d)});
}
// Satırı yerinde düzenlenebilir ad kutusuna çevirir.
function renameRow(row,r){
 const i=document.createElement('input');i.type='text';i.maxLength=40;i.value=r.name;i.setAttribute('aria-label','Yeni ad');i.style.cssText='flex:1;min-width:0';
 const ok=document.createElement('button');ok.textContent='Tamam';ok.onclick=()=>{const v=i.value.trim();
  const err=!v?'Ad boş olamaz.':v!==r.name&&saved.some(x=>!x.preset&&x.name===v)?'Bu adla başka bir kayıt var.':'';
  if(err){i.setCustomValidity(document.documentElement.lang==='en'?window.porteT(err):err);i.reportValidity();return}
  renameSc(r.id,v)};
 i.oninput=()=>i.setCustomValidity('');
 const no=document.createElement('button');no.textContent='Vazgeç';no.onclick=showList;
 i.onkeydown=e=>{if(e.key==='Enter')ok.click();if(e.key==='Escape'){e.stopPropagation();showList()}};
 row.textContent='';row.append(i,ok,no);i.focus();i.select();
}
async function renameSc(id,name){
 const r=saved.find(x=>x.id===id&&!x.preset);if(!r)return;
 if(name===r.name){showList();return}
 const old=r.name,{id:_,...rec}={...r,name};
 try{
  if(store)await store.doc(id).set(rec);
  else localStorage.setItem('porte.scores',JSON.stringify(saved.filter(x=>!x.preset).map(x=>x.id===id?{...x,name}:x)));
  if($('nm').value===old)$('nm').value=name;
  $('st').textContent='Kayıt adı değiştirildi.';
 }catch(e){$('st').textContent='Ad değiştirilemedi: bu tarayıcıda kayıt kullanılamıyor.'}
 await loadList();
}
async function shareLink(){
 try{
  if(!hasNotes()){$('st').textContent='Bağlantı için önce nota ekle.';return}
  const data={v:1,ts:TS.slice(),ks:KS,b:+$('bpm').value,t:$('nm').value,l:layers.map(l=>({c:l.clef,e:l.ev,vol:l.vol,voice:l.voice,egt:l.egt,flt:l.flt}))},raw=new TextEncoder().encode(JSON.stringify(data));
  const z=typeof CompressionStream==='function'?'z'+u8b64(await zpipe(raw,CompressionStream)):'r'+u8b64(raw);
  const url=location.href.split('#')[0]+'#p='+z;
  try{history.replaceState(null,'','#p='+z)}catch(e){}
  let ok=false;
  try{await navigator.clipboard.writeText(url);ok=true}catch(e){}
  if(!ok&&navigator.share){try{await navigator.share({title:($('nm').value||'Porte'),url});ok=true}catch(e){if(e&&e.name==='AbortError')return}}
  if(!ok)prompt('Bağlantıyı kopyala:',url);
  $('st').textContent=(ok?'Bağlantı kopyalandı':'Bağlantı hazır')+' ('+(url.length/1000).toFixed(1)+' KB).'+(url.length>8000?' Uzun bağlantı; bazı uygulamalar kesebilir.':'')
 }catch(e){$('st').textContent='Bağlantı oluşturulamadı: '+(e&&e.message||e)}}
async function loadFromHash(){
 const m=/^#p=([zr])([\w-]+)$/.exec(location.hash);if(!m)return;
 try{
  let u=b64u8(m[2]);if(m[1]==='z')u=await zpipe(u,DecompressionStream);
  const d=JSON.parse(new TextDecoder().decode(u));if(!d||!Array.isArray(d.l))throw 0;
  const k=(v,lo,hi)=>Math.max(lo,Math.min(hi,Math.round(+v)||0));
  const cl=e=>{const o={d:k(e.d,-16,18),a:k(e.a,-1,1),u:+e.u};if(e.r)o.r=1;if(e.tie&&!e.r)o.tie=1;if(e.rs)o.rs=1;if(+e.vs>0)o.vs=k(e.vs,1,3);if(e.ve)o.ve=1;if(+e.tp>0)o.tp=k(e.tp,20,300);if(+e.re>1)o.re=k(e.re,2,16);
   if(Array.isArray(e.chord)&&!e.r)o.chord=e.chord.slice(0,8).map(n=>({d:k(n.d,-16,18),a:k(n.a,-1,1)}));return o};
  const ls=d.l.slice(0,5).map(l=>({ev:(Array.isArray(l.e)?l.e:[]).slice(0,2000).filter(e=>e&&[.25,.5,.75,1,1.5,2,3,4].includes(+e.u)).map(cl),clef:l.c==='F'?'F':'G',vol:l.vol==null?null:k(l.vol,0,150),voice:['piano','guitar','eguitar','stylophone','violin'].includes(l.voice)?l.voice:null,egt:typeof l.egt==='string'&&EGP[l.egt]?l.egt:undefined,flt:l.flt==='recorder'?'recorder':undefined}));
  loadLayers(ls,+d.b||0,String(d.t||''),d.ts,d.ks);
  $('st').textContent='Paylaşılan parça yüklendi.'
 }catch(e){$('st').textContent='Bağlantıdaki parça okunamadı.'}}
function tsUI(){const x=$('tsSel');if(!x)return;if(!x.options.length)TSL.forEach(t=>x.add(new Option(tsTxt(t),tsTxt(t))));x.value=tsTxt(TS)}
function ksUI(){const x=$('ksSel');if(x){if(!x.options.length)for(let k=-7;k<=7;k++)x.add(new Option(ksTxt(k),String(k)));x.value=String(KS)}try{ui()}catch(e){}}
function tpOpen(){if(playing)return;const ids=selIdx();if(!ids.length){$('st').textContent='Önce temponun değişeceği notayı seç.';return}
 tpIdx=ids[0];const e=ev[tpIdx];$('tpv').value=e.tp||$('bpm').value;$('tpDel').hidden=!e.tp;$('tpHint').textContent='';$('tpDlg').hidden=false;$('tpv').focus();$('tpv').select()}
function tpClose(){$('tpDlg').hidden=true;tpIdx=-1}
function tiedP(a,i){const e=a[i],n=a[i+1];if(!e||!e.tie||e.r||!n||n.r)return[];const b=pitches(n);return pitches(e).filter(p=>b.some(q=>q.d===p.d&&(q.a||0)===(p.a||0)))}
function tieSel(){
 const ids=selIdx();if(!ids.length){$('st').textContent='Önce nota seç.';return}
 if(ids.every(i=>ev[i].r)){$('st').textContent='Es bağlanamaz.';return}
 const on=!ids.every(i=>ev[i].r||ev[i].tie);
 snap();ids.forEach(i=>{if(ev[i].r)return;if(on)ev[i].tie=1;else delete ev[i].tie});render();
 const o=layout().o.map(p=>p.e),ok=ids.filter(i=>tiedP(o,i).length).length;
 $('st').textContent=!on?'Bağ kaldırıldı.':ok?'Bağ eklendi ('+ok+' nota).':'Bağ eklendi, ama sonraki nota aynı perdede değil; o yüzden çizilmiyor.'}

;
/* ================= dialogs.js ================= */
// Porte module: ui/dialogs.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function ask(q,yes,need,name){$('dq').textContent=q;$('dn').textContent=name?'“'+name+'”':'';$('dh').textContent='';$('clearOpt').hidden=true;$('clearOnly').checked=false;$('dyes').textContent='Evet';dlgYes=yes;dlgNeed=need||1;dlgN=0;dlgT=0;$('dlg').hidden=false;$('dno').focus()}
function dlgClose(){$('dlg').hidden=true;dlgYes=null}
function seg(id,items,get,set){
 const box=$(id);box.innerHTML='';
 items.forEach(([t,v])=>{const b=document.createElement('button');b.textContent=t;b.setAttribute('aria-pressed',get()===v);
  b.onclick=()=>{set(v);seg(id,items,get,set)};box.appendChild(b)});
}
function ui(){
 seg('gd',DURS.map(([t,v])=>[t,v]),()=>dur,v=>{dur=v;if(sel.size)mut(e=>{e.u=v})});
 seg('ga',KS?[['Armür','k'],['♮',0],['♯',1],['♭',-1]]:[['♮',0],['♯',1],['♭',-1]],()=>acc,v=>{acc=v;if(sel.size&&!chordMode)mut(e=>{if(!e.r)e.a=v==='k'?keyAcc(e.d):v})});
 seg('gm',[['Nota',false],['Es',true]],()=>rest,v=>rest=v);
 seg('gi',[['Porte','staff'],['Solfej','sol']],()=>inp,v=>{inp=v;if(!chordMode&&!replaceMode)sel.clear();ui();render();info()});
 seg('go',[['2. oktav',2],['3. oktav',3],['4. oktav',4],['5. oktav',5]],()=>oct,v=>oct=v);
 const sol=inp==='sol';
 $('keys').hidden=!sol;$('go').hidden=!sol;$('gm').hidden=sol;
 svg.style.cursor=inp==='staff'?'crosshair':'pointer';
 const k=$('keys');k.innerHTML='';
 NAMES.forEach((n,i)=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>{if(playing)return;const dd=(oct-4)*7+i;if(replaceMode&&sel.size===1)replaceNote(dd,accFor(dd));else if(chordMode)addChordTone(dd,accFor(dd));else addEv({d:dd,a:accFor(dd),u:dur})};k.appendChild(b)});
 const rb=document.createElement('button');rb.textContent='Es';rb.onclick=()=>{if(!playing)addEv({r:1,u:dur,d:0,a:0})};k.appendChild(rb);
}
function confirmClear(){if(playing)return;
 const msg=()=>$('clearOnly').checked?'Bu işlem seçili katmandaki tüm notaları silecektir.\nDevam etmek istiyor musunuz?':'Bu işlem tüm katmanlardaki notaları silecektir.\nDevam etmek istiyor musunuz?';
 ask(msg(),()=>{const only=$('clearOnly').checked;snap();if(only){layers[L].ev=[]}else{layers.forEach(l=>{l.ev=[]})}ev=layers[L].ev;sel.clear();cur=null;render();$('st').textContent=only?'Seçili katman temizlendi. Dokunarak yeniden başla.':'Tüm katmanlar temizlendi. Dokunarak yeniden başla.'},1);
 $('clearOpt').hidden=false;$('clearOnly').onchange=()=>{$('dq').textContent=msg()}}
function setVolumePreset(v){
 layers[L].vol=v;$('vol').value=v;$('vv').textContent='%'+v;
 [50,75,100].forEach(n=>$('vol'+n).setAttribute('aria-pressed',String(v===n)));
 if(lgs[L])lgs[L].gain.value=v/100;
}

;
/* ================= svg.js ================= */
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
 layers.forEach((l,k)=>{const b=ghostG[k]?.[hotG[k]]||null,was=lastGh[k]||null;
  if(b!==was){if(was)was.classList.remove('ghot');if(b)b.classList.add('ghot');lastGh[k]=b}});
}
function render(){
 const{o,n}=layout();let S=Math.ceil(n/PER);
 if(ghostOn){const old=ev;layers.forEach((l,k)=>{if(k===L)return;ev=l.ev;S=Math.max(S,Math.ceil(layout().n/PER))});ev=old}
 if(expS)S=expS;
 pos=[];noteG=[];ghostG=[];
 svg.setAttribute('viewBox',`0 0 ${W} ${TOP+(S-1)*SYSH+SP*4+50}`);svg.innerHTML='';poC=null;
 pmS=S;if(pmOn){const a=pmVis(S)[0];vs0=Math.max(0,Math.min(a,S-PWIN));vs1=Math.min(S,vs0+PWIN)}else{cullE=false;const g=cullOff?null:edGeo(S);if(g){cullE=true;vs0=Math.max(0,g.a-1);vs1=Math.min(S,g.b+2);ec0=Math.max(0,g.c0-1);ec1=Math.min(PER-1,g.c1+1)}else{vs0=0;vs1=1e9}}
 for(let s=0;s<S;s++){
  if(!inW(s))continue;
  const y0=TOP+s*SYSH;
  for(let i=0;i<5;i++)el('line',{x1:10,x2:W-12,y1:y0+i*SP,y2:y0+i*SP,class:'stf','stroke-width':1});
  for(let k=0;k<=PER;k++){const last=k===PER;el('line',{x1:LM+k*MW-(last?1:0),x2:LM+k*MW-(last?1:0),y1:y0,y2:y0+4*SP,class:'stf','stroke-width':last?2.5:1})}
  {const nm=ghostOn||expS?S*PER:n;for(let k=0;k<PER;k++){const j=s*PER+k;if(j<nm&&(!expS||L===expTop)){const t=el('text',{x:LM+k*MW+3,y:y0-6,'font-size':10,style:'fill:var(--muted)'});t.textContent=j+1}}}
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
 lastHot=hot>=0?noteG[hot]||null:null;lastGh=ghostG.map((g,k)=>g[hotG[k]]||null);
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
function drawGhost(){layers.forEach((l,k)=>{if(k!==L&&l.ev.length)drawGhostLayer(l,k)})} // etkin katman dışındaki tüm katmanlar
function drawGhostLayer(gl,k){
 const old=ev,notes=ghostG[k]=[];ev=gl.ev;const{o}=layout();ev=old;
 const bs=gl.clef==='F'?-10:2,G=el('g',{class:'gh',style:'opacity:.38;pointer-events:none'});
 o.forEach((p,i)=>{
  if(!inM(p.m))return;const g=notes[i]=el('g',{class:i===hotG[k]?'ghot':''},G),e=p.e,y0=TOP+Math.floor(p.m/PER)*SYSH,x=LM+(p.m%PER)*MW+14+p.dx;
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

;
/* ================= export.js ================= */
// Porte module: render/export.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

async function outFile(fn,bytes,type,label){
 try{const d=window.claude&&await window.claude.use('downloads');
  if(d){await d.save({filename:fn+'.zip',data:zipOne(fn,bytes)});$('st').textContent=label+' kaydedildi (zip içinde).';return}
 }catch(e){if(e&&e.code==='declined'){$('st').textContent='İndirme iptal edildi.';return}}
 const r=saveBlob(fn,bytes,type);
 $('st').textContent=r==='share'?'Paylaşma menüsünden '+label+' dosyasını kaydet.':r==='open'?label+' yeni sekmede açıldı; oradan kaydedebilirsin.':label+' indirildi.'}
// Dışa aktarma: notası olan tüm katmanlar alt alta, ortak vuruş hizasıyla çizilir (ekrandaki görünüm değişmez).
const BR=20,xkey=b=>Math.round(b*1000);
function exportColumns(list){
 const MBv=MB(),ms={},old=ev;
 list.forEach(k=>{ev=layers[k].ev;layout().o.forEach(p=>{const m=ms[p.m]=ms[p.m]||{on:new Map(),end:0,rs:false,re:false};
  m.on.set(xkey(p.b),p.b);m.end=Math.max(m.end,p.b+p.e.u);if(p.b===0&&p.e.rs)m.rs=true;if(p.b+p.e.u>=MBv-1e-9&&p.e.re)m.re=true})});
 ev=old;
 const X={};
 Object.entries(ms).forEach(([i,m])=>{
  const on=[...m.on.values()].sort((a,b)=>a-b),w=on.map((b,j)=>10+((j+1<on.length?on[j+1]:m.end)-b)*22),tot=w.reduce((a,b)=>a+b,0);
  const left=m.rs?32:14,room=MW-left-(m.re?30:14),k=m.end>=MBv-1e-9?room/tot:Math.min(room/tot,1.4);
  let c=0;on.forEach((b,j)=>{X[i+':'+xkey(b)]=left+c+w[j]*k/2-14;c+=w[j]*k})});
 return(m,b)=>X[m+':'+xkey(b)]||0}
function layerSVG(c,vb,sc){
 c.querySelectorAll('[style*="--accent"]').forEach(n=>n.remove());
 c.setAttribute('xmlns',NS);c.setAttribute('viewBox',vb.join(' '));c.setAttribute('width',vb[2]*sc);c.setAttribute('height',vb[3]*sc);c.removeAttribute('class');
 c.setAttribute('style','--ink:#1B2430;--line:#8A94A3;--muted:#6B7686;--accent:#1B2430;--play:#1B2430;color-scheme:light');
 const st=document.createElementNS(NS,'style');
 st.textContent='.ink{fill:#1B2430}.stroke{stroke:#1B2430;fill:none}.stf{stroke:#8A94A3}text{font-family:Figtree,system-ui,sans-serif}';
 c.insertBefore(st,c.firstChild);
 return new XMLSerializer().serializeToString(c)}
const svgImg=str=>new Promise((res,rej)=>{
 const u=URL.createObjectURL(new Blob([str],{type:'image/svg+xml;charset=utf-8'})),img=new Image();
 img.onload=()=>{URL.revokeObjectURL(u);res(img)};
 img.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('Görüntü oluşturulamadı.'))};
 img.src=u});
async function scoreSystems(maxScale){
 if(!hasNotes())throw new Error('Dışa aktarmak için önce nota ekle.');
 commit();
 const list=layers.map((l,k)=>k).filter(k=>layers[k].ev.length);
 const keep={L,ev,sel,cur,hot,ghostOn,SYSH,cullOff},GAP=300,PAD=120;
 const clones=[],bands=[];let S=1,height=0;
 try{
  sel=new Set();cur=null;hot=-1;ghostOn=false;cullOff=1;SYSH=GAP;
  list.forEach(k=>{ev=layers[k].ev;const o=layout().o;S=Math.max(S,Math.floor(o[o.length-1].m/PER)+1)});
  expCol=exportColumns(list);expS=S;expTop=list[0];
  list.forEach(k=>{
   L=k;ev=layers[k].ev;render();
   clones.push($('sc').cloneNode(true));
   const{o}=layout(),bs=base(),band=Array.from({length:S},()=>({up:36,down:28}));
   o.forEach(p=>{const b=band[Math.floor(p.m/PER)],e=p.e;
    if(e.vs||e.tp)b.up=Math.max(b.up,48);
    if(e.r)return;
    pitches(e).forEach(n=>{const y=(n.d-bs)*SP/2,stem=e.u<4?34:6;
     b.up=Math.max(b.up,y-4*SP+stem+8);b.down=Math.max(b.down,stem+8-y);
     if(namesOn)b.down=Math.max(b.down,38,18-y)});
    if(e.lyric)b.down=Math.max(b.down,32)});
   bands.push(band)});
  height=TOP+(S-1)*GAP+SP*4+50+PAD*2;
 }finally{
  expS=0;expCol=null;({L,ev,sel,cur,hot,ghostOn,SYSH,cullOff}=keep);render();
 }
 const multi=list.length>1,pad=multi?BR:0,width=W+pad;
 const total=bands.reduce((a,band)=>a+band.reduce((c,b)=>c+b.up+4*SP+b.down,0),0);
 const sc=Math.min(maxScale,Math.sqrt(12e6/(width*total)));
 const imgs=await Promise.all(clones.map(c=>svgImg(layerSVG(c,[0,-PAD,W,height],sc))));
 const tempo=+$('bpm').value,first=layers[list[0]].ev[0];
 const systems=[];
 for(let s=0;s<S;s++){
  const head=s===0&&!first?.tp?26:0,tops=[];let h=head;
  bands.forEach(band=>{tops.push(h+band[s].up);h+=band[s].up+4*SP+band[s].down});
  const cv=document.createElement('canvas');cv.width=Math.round(width*sc);cv.height=Math.round(h*sc);
  const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);
  bands.forEach((band,i)=>{const b=band[s],src=PAD+TOP+s*GAP-b.up,len=b.up+4*SP+b.down;
   x.drawImage(imgs[i],0,src*sc,W*sc,len*sc,pad*sc,(tops[i]-b.up)*sc,W*sc,len*sc)});
  x.scale(sc,sc);
  if(head){x.fillStyle='#586273';x.font='700 13px Figtree,system-ui,sans-serif';x.fillText('\u2669 = '+tempo,pad+12,16)}
  if(multi){
   const y1=tops[0],y2=tops[tops.length-1]+4*SP,mid=(y1+y2)/2,q=(y2-y1)/4,X=pad+10;
   x.strokeStyle='#8A94A3';
   for(let k=-1;k<=PER;k++){const px=k<0?X:pad+LM+k*MW-(k===PER?1:0);x.lineWidth=k===PER?2.5:1;
    for(let i=0;i<tops.length-1;i++){x.beginPath();x.moveTo(px,tops[i]+4*SP);x.lineTo(px,tops[i+1]);x.stroke()}
    if(k<0){x.beginPath();x.moveTo(px,y1);x.lineTo(px,y2);x.stroke()}}
   // süslü parantez
   x.fillStyle='#1B2430';x.beginPath();x.moveTo(X-4,y1);
   x.bezierCurveTo(X-22,y1+q*.8,X-2,mid-q*.8,X-18,mid);
   x.bezierCurveTo(X-2,mid+q*.8,X-22,y2-q*.8,X-4,y2);
   x.bezierCurveTo(X-16,y2-q*.9,X+3,mid+q*.7,X-18,mid);
   x.bezierCurveTo(X+3,mid-q*.7,X-16,y1+q*.9,X-4,y1);x.fill()}
  systems.push(cv)}
 return{systems,sc}}
function stackCanvas(list){
 const out=document.createElement('canvas');out.width=list[0].width;out.height=list.reduce((a,c)=>a+c.height,0);
 const x=out.getContext('2d');let y=0;list.forEach(c=>{x.drawImage(c,0,y);y+=c.height});return out}
function exportHeader(cv,sc){
 const title=($('pieceTitle').value||'').trim(),composer=($('composer').value||'').trim();
 if(!title&&!composer)return cv;
 const h=Math.round(58*sc),out=document.createElement('canvas');out.width=cv.width;out.height=cv.height+h;
 const x=out.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,out.width,out.height);
 x.fillStyle='#1B2430';x.textAlign='center';x.textBaseline='middle';
 if(title){x.font='600 '+Math.round(19*sc)+'px Figtree,system-ui,sans-serif';x.fillText(title,out.width/2,Math.round(21*sc),out.width-Math.round(36*sc))}
 if(composer){x.font='400 '+Math.round(11*sc)+'px Figtree,system-ui,sans-serif';x.fillStyle='#586273';x.fillText(composer,out.width/2,Math.round(title?42:29)*sc,out.width-Math.round(36*sc))}
 x.drawImage(cv,0,h);return out;
}
async function exportPNG(){
 try{const{systems,sc}=await scoreSystems(2),out=exportHeader(stackCanvas(systems),sc);await outFile(nmSafe()+'.png',await cvBytes(out,'image/png'),'image/png','PNG')}
 catch(e){$('st').textContent=e&&e.message||'PNG oluşturulamadı.'}}
function mkPdf(imgs){
 const PW=595,PH=842,M=28,te=new TextEncoder(),parts=[],off=[];let len=0;
 const add=x=>{const b=typeof x==='string'?te.encode(x):x;parts.push(b);len+=b.length};
 const obj=(n,f)=>{off[n]=len;add(n+' 0 obj\n');f();add('\nendobj\n')};
 const N=imgs.length;
 add('%PDF-1.4\n');
 obj(1,()=>add('<</Type/Catalog/Pages 2 0 R>>'));
 obj(2,()=>add('<</Type/Pages/Count '+N+'/Kids['+imgs.map((_,k)=>(5+3*k)+' 0 R').join(' ')+']>>'));
 imgs.forEach((im,k)=>{
  const w=PW-2*M,h=w*im.h/im.w,y=PH-M-h,c='q '+w.toFixed(2)+' 0 0 '+h.toFixed(2)+' '+M+' '+y.toFixed(2)+' cm /I Do Q';
  obj(3+3*k,()=>{add('<</Type/XObject/Subtype/Image/Width '+im.w+'/Height '+im.h+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+im.jpg.length+'>>\nstream\n');add(im.jpg);add('\nendstream')});
  obj(4+3*k,()=>add('<</Length '+c.length+'>>\nstream\n'+c+'\nendstream'));
  obj(5+3*k,()=>add('<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+PW+' '+PH+']/Resources<</XObject<</I '+(3+3*k)+' 0 R>>>>/Contents '+(4+3*k)+' 0 R>>'))});
 const total=3*N+3,xr=len;
 add('xref\n0 '+total+'\n0000000000 65535 f \n');
 for(let n=1;n<total;n++)add(String(off[n]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<</Size '+total+'/Root 1 0 R>>\nstartxref\n'+xr+'\n%%EOF');
 return new Blob(parts,{type:'application/pdf'})}
async function exportPDF(){
 try{
  const{systems,sc}=await scoreSystems(2.5),imgs=[],pages=[];
  const maxH=systems[0].width*(842-56)/(595-56);let page=[],used=58*sc; // ilk sayfada başlık payı
  systems.forEach(c=>{if(page.length&&used+c.height>maxH){pages.push(page);page=[];used=0}page.push(c);used+=c.height});
  pages.push(page);
  for(let k=0;k<pages.length;k++){ // sayfa kesimleri sistem sınırlarında
   const pc=stackCanvas(pages[k]),pageCanvas=k===0?exportHeader(pc,sc):pc;
   imgs.push({jpg:await cvBytes(pageCanvas,'image/jpeg',.92),w:pageCanvas.width,h:pageCanvas.height})}
  await outFile(nmSafe()+'.pdf',new Uint8Array(await mkPdf(imgs).arrayBuffer()),'application/pdf','PDF')
 }catch(e){$('st').textContent=e&&e.message||'PDF oluşturulamadı.'}}

;
/* ================= audioexport.js ================= */
// Porte module: audioexport.js
// Partisyonu uygulamada duyulanla AYNI sentez ve ses zinciriyle (voice(), getBus(), katman ses/pan ayarları)
// OfflineAudioContext'te render eder; MP3 (lamejs) ya da WAV olarak indirir.
// Tüm kod bir IIFE içinde: diğer dosyalarla isim çakışması olmaz. Dışarıya yalnızca window.exportAudio açılır.
(function(){
 const VER='v5';             // kartta küçük görünür: doğru sürümün yüklendiğini anlamak için
 const TAIL=2.5;             // son notadan sonra bırakılan sönüm payı (sn); sondaki sessizlik sonra kırpılır
 const WITH_METRONOME=false; // true yaparsan metronom seçiliyken tık sesleri de dosyaya yazılır
 const KBPS=128;             // MP3 bit hızı
 const LAME_URL='https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.min.js';
 let busy=false,sh=null,tk=null;

 const paint=()=>new Promise(res=>{
  const go=()=>setTimeout(res,0);
  if(window.requestAnimationFrame)requestAnimationFrame(go);else go();
 });
 const yieldUI=()=>new Promise(res=>setTimeout(res,0));

 function say(m){if(sh)sh.msg(m);const s=document.getElementById('st');if(s)s.textContent=m}
 function stopTick(){if(tk){clearInterval(tk);tk=null}}
 // Aşama mesajı + geçen süre sayacı: donmuş gibi görünen uzun işlerde hâlâ çalıştığını gösterir.
 function stage(label){
  stopTick();const t0=Date.now();say(label);
  tk=setInterval(()=>say(label+' · '+Math.round((Date.now()-t0)/1000)+' sn'),1000);
 }

 // Ekranın altında beliren kart: ilerlemeyi gösterir, dosya hazır olunca dokunulabilir İndir/Paylaş düğmeleri sunar.
 // (Mobil tarayıcılar uzun hazırlıktan sonra kendiliğinden başlayan indirmeyi engelleyebilir; kullanıcı dokunuşu bunu aşar.)
 function sheet(){
  const old=document.getElementById('expSheet');
  if(old){if(old._url)URL.revokeObjectURL(old._url);old.remove()}
  const dark=!!(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);
  const box=document.createElement('div');box.id='expSheet';
  box.style.cssText='position:fixed;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 112px);z-index:99999;padding:14px 16px;border-radius:16px;box-shadow:0 8px 28px rgba(0,0,0,.3);font:15px/1.4 system-ui,sans-serif;border:1px solid '+(dark?'rgba(255,255,255,.2)':'rgba(0,0,0,.15)')+';background:'+(dark?'#1d1f24':'#fff')+';color:'+(dark?'#f2f2f2':'#111');
  const m=document.createElement('div');m.style.cssText='font-weight:600';
  const sub=document.createElement('div');sub.style.cssText='opacity:.7;font-size:13px;margin-top:2px';
  sub.textContent='MP3/WAV dışa aktarma, programda duyduğun sesi aynen dosyaya yazar. Uzun partisyonlarda bu işlem birkaç dakika sürebilir.';
  const row=document.createElement('div');row.style.cssText='display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;align-items:center';
  const btn=(el,bg,fg)=>{el.style.cssText='display:inline-block;padding:10px 16px;border-radius:12px;border:0;font:600 15px system-ui,sans-serif;text-decoration:none;cursor:pointer;background:'+bg+';color:'+fg;return el};
  const dlA=btn(document.createElement('a'),'#2f5be7','#fff');dlA.textContent='İndir';dlA.hidden=true;
  const shB=btn(document.createElement('button'),dark?'#333':'#e8eaf0',dark?'#f2f2f2':'#111');shB.textContent='Paylaş';shB.hidden=true;
  const clB=btn(document.createElement('button'),dark?'#333':'#e8eaf0',dark?'#f2f2f2':'#111');clB.textContent='Kapat';
  const ver=document.createElement('span');ver.style.cssText='margin-left:auto;opacity:.45;font-size:11px';ver.textContent=VER;
  row.appendChild(dlA);row.appendChild(shB);row.appendChild(clB);row.appendChild(ver);
  box.appendChild(m);box.appendChild(sub);box.appendChild(row);document.body.appendChild(box);
  const close=()=>{stopTick();if(box._url)URL.revokeObjectURL(box._url);box.remove();if(sh===api)sh=null};
  clB.onclick=close;
  const api={
   msg(x){m.textContent=x},
   fail(x){m.textContent='Ses dosyası oluşturulamadı';sub.textContent=x},
   done(blob,name,note){
    const url=URL.createObjectURL(blob);box._url=url;
    m.textContent='Ses dosyası hazır';
    sub.textContent=name+' · '+(blob.size>=1048576?(blob.size/1048576).toFixed(1)+' MB':Math.max(1,Math.round(blob.size/1024))+' KB')+(note?' · '+note:'');
    dlA.href=url;dlA.download=name;dlA.hidden=false;
    try{
     const f=new File([blob],name,{type:blob.type});
     if(navigator.canShare&&navigator.canShare({files:[f]})){
      shB.hidden=false;
      shB.onclick=()=>navigator.share({files:[f],title:name}).catch(()=>{});
     }
    }catch(e){}
   }
  };
  return api;
 }

 function loadLame(){
  return new Promise((res,rej)=>{
   if(window.lamejs)return res();
   const s=document.createElement('script');
   s.src=LAME_URL;
   s.onload=()=>window.lamejs?res():rej(new Error('lamejs yok'));
   s.onerror=()=>rej(new Error('yüklenemedi'));
   document.head.appendChild(s);
  });
 }

 // Partisyonu çalma kuyruğuna çevirir (play() ile aynı mantık, T0=0 yani baştan sona).
 function plan(){
  commit();
  const bpm=+document.getElementById('bpm').value,tm=mkTM(bpm,1),tls=layers.map(l=>timeline(l.ev)),q=[],t0=tm.sec(0);
  let end=0;
  tls.forEach((tl,k)=>tl.forEach(x=>{
   const s0=tm.sec(x.t),d=tm.sec(x.t+x.e.u)-s0,w=s0-t0;
   end=Math.max(end,w+d);
   if(!x.e.r)queueNotes(q,x.e,k,w,d);
  }));
  const mo=document.getElementById('metroOn');
  if(WITH_METRONOME&&mo&&mo.checked){
   const bp=Math.max(20,Math.min(300,Number(document.getElementById('metroBpm').value)||120)),step=60/bp;
   for(let w=0;w<=end+1e-6;w+=step)q.push({w,click:true});
  }
  q.sort((a,b)=>a.w-b.w);
  return{q,end,tls};
 }

 // Küresel ses durumunu OfflineAudioContext'e çevirip tüm notaları zamanlar, sonra durumu hemen geri yükler.
 // (Render, düğümler oluşturulduktan sonra bağımsız ilerler; canlı çalmayla çakışma olmaz.)
 function schedule(P,sr){
  const {q,end}=P;
  const oc=new OfflineAudioContext(2,Math.ceil((end+TAIL)*sr),sr);
  oc.resume=()=>Promise.resolve(); // beep() askıdaki bağlam için resume() çağırır; çevrimdışı bağlamda gerekmez
  const sv={ctx,bus,outNode,mNode,lgs,noiseBuf,waves:Object.assign({},waves),ks:Object.assign({},ksCache)};
  try{
   ctx=oc;bus=null;noiseBuf=null;
   // Canlı bağlam için önceden hesaplanmış gitar tamponlarını yeniden kullan (AudioBuffer bağlama bağlı değildir).
   for(const k in ksCache){const e=ksCache[k];if(e&&e.c===sv.ctx)ksCache[k]={c:oc,b:e.b}}
   outNode=oc.createGain();outNode.connect(getBus());
   mNode=oc.createGain();mNode.connect(getDry());
   const both=!!oc.createStereoPanner&&layers.every(l=>l.ev.length);
   lgs=layers.map((l,k)=>{
    const g=oc.createGain();g.gain.value=(l.vol??100)/100;
    if(both){const pn=oc.createStereoPanner();pn.pan.value=k?.18:-.18;g.connect(pn);pn.connect(outNode)}
    else g.connect(outNode);
    return g;
   });
   q.forEach(n=>{
    if(n.click)metroClick(n.w);
    else beep(n.m,n.l,n.w,n.k,n.cs);
   });
  }finally{
   ctx=sv.ctx;bus=sv.bus;outNode=sv.outNode;mNode=sv.mNode;lgs=sv.lgs;noiseBuf=sv.noiseBuf;
   for(const k in waves)delete waves[k];Object.assign(waves,sv.waves);
   for(const k in ksCache)delete ksCache[k];Object.assign(ksCache,sv.ks);
  }
  return oc;
 }

 // Sondaki sessizliği kırpar (0.15 sn pay bırakır) ve iki kanal aynıysa tek kanala indirir (kodlama iki kat hızlanır).
 function finish(buf){
  const sr=buf.sampleRate;let l=buf.getChannelData(0),r=buf.getChannelData(1),n=l.length;
  while(n>0&&Math.abs(l[n-1])<1e-4&&Math.abs(r[n-1])<1e-4)n--;
  n=Math.min(l.length,n+Math.round(sr*.15));
  l=l.subarray(0,n);r=r.subarray(0,n);
  let same=true;for(let i=0;i<n;i++){if(l[i]!==r[i]){same=false;break}}
  return{chs:same?[l]:[l,r],sr};
 }

 function toInt16(f){
  const o=new Int16Array(f.length);
  for(let i=0;i<f.length;i++){const s=Math.max(-1,Math.min(1,f[i]));o[i]=s<0?s*32768:s*32767}
  return o;
 }

 function wavBlob(chs,sr){
  const nc=chs.length,n=chs[0].length,bps=2*nc,buf=new ArrayBuffer(44+n*bps),v=new DataView(buf);
  const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+n*bps,true);w(8,'WAVE');w(12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,nc,true);
  v.setUint32(24,sr,true);v.setUint32(28,sr*bps,true);v.setUint16(32,bps,true);v.setUint16(34,16,true);
  w(36,'data');v.setUint32(40,n*bps,true);
  const a=chs.map(toInt16);let o=44;
  for(let i=0;i<n;i++)for(let c=0;c<nc;c++){v.setInt16(o,a[c][i],true);o+=2}
  return new Blob([buf],{type:'audio/wav'});
 }

 async function mp3Blob(chs,sr){
  const nc=chs.length,enc=new lamejs.Mp3Encoder(nc,sr,KBPS),a=chs.map(toInt16),parts=[],B=1152,n=a[0].length;
  let t0=performance.now(),last=-1;
  for(let i=0;i<n;i+=B){
   const m=nc===2?enc.encodeBuffer(a[0].subarray(i,i+B),a[1].subarray(i,i+B)):enc.encodeBuffer(a[0].subarray(i,i+B));
   if(m.length)parts.push(new Int8Array(m));
   if(performance.now()-t0>40){
    const p=Math.round(i/n*100);if(p!==last){say('MP3 kodlanıyor… %'+p);last=p}
    await yieldUI();t0=performance.now();
   }
  }
  const f=enc.flush();if(f.length)parts.push(new Int8Array(f));
  return new Blob(parts,{type:'audio/mpeg'});
 }

 // fmt: 'mp3' (varsayılan) ya da 'wav' (anında). MP3 kodlayıcı yüklenemezse otomatik WAV'a döner.
 async function exportAudio(fmt){
  if(busy)return;
  if(!hasNotes()){alert('Dışa aktarılacak nota yok.');return}
  if(!window.OfflineAudioContext&&!window.webkitOfflineAudioContext){alert('Bu tarayıcı ses dışa aktarmayı desteklemiyor.');return}
  if(playing)stopPlay();
  busy=true;
  const btns=[...document.querySelectorAll?document.querySelectorAll('[data-expaudio]'):[]];
  btns.forEach(b=>b.disabled=true);
  sh=sheet();
  const T0=Date.now();
  try{
   say('Ses hazırlanıyor…');await paint(); // kartın ekrana çizilmesine izin ver, sonra ağır işe başla
   const P=plan();

   // Gitar: canlı çalmadaki gibi tamponları parça parça hazırla (ekran donmaz); sonuçlar sonraki dışa aktarmada da kullanılır.
   const gm=[];
   P.tls.forEach((tl,k)=>{if(voiceProfileForLayer(k)==='guitar')tl.forEach(x=>{if(!x.e.r)gm.push(...midis(x.e))})});
   if(gm.length){
    ctx=ctx||mkCtx();
    if(ksMissing(gm)>0){
     ksBusy=true;ksCancel=false;
     try{await ksWarm(gm,{budget:12,cancel:()=>false,onProg:(i,n)=>say('Gitar sesi hazırlanıyor… '+i+'/'+n)})}
     finally{ksBusy=false;ksCancel=false}
    }
   }

   const sr=(ctx&&ctx.sampleRate)||44100; // canlı bağlamın hızı: "duyduğunla aynı"
   stage('Notalar yerleştiriliyor…');await paint();
   const oc=schedule(P,sr);
   stage('Ses oluşturuluyor…');await paint();
   const buf=await oc.startRendering();
   stopTick();
   const {chs,sr:rate}=finish(buf);
   let blob=null,ext='mp3';
   if(fmt!=='wav'){
    try{say('MP3 kodlayıcı yükleniyor…');await loadLame();say('MP3 kodlanıyor… %0');await yieldUI();blob=await mp3Blob(chs,rate)}
    catch(e){console.error(e);blob=null}
   }
   if(!blob){
    blob=wavBlob(chs,rate);ext='wav';
    if(fmt!=='wav')alert('MP3 kodlayıcı yüklenemedi (internet gerekli). WAV olarak indirildi.');
   }
   sh.done(blob,'porte.'+ext,Math.round((Date.now()-T0)/1000)+' sn');
  }catch(e){
   console.error(e);
   if(sh)sh.fail(String(e&&e.message||e));
  }finally{
   stopTick();
   const s=document.getElementById('st');if(s)s.textContent='';
   busy=false;
   btns.forEach(b=>b.disabled=false);
  }
 }

 window.exportAudio=exportAudio;
})();

;
/* ================= score.js ================= */
// Porte core state and bootstrap. Other feature functions are loaded before this file.


let TS=[4,4];const TSL=[[2,2],[3,2],[4,2],[1,4],[2,4],[3,4],[4,4],[5,4],[6,4],[7,4],[2,8],[3,8],[4,8],[5,8],[6,8],[7,8],[9,8],[10,8],[11,8],[12,8],[15,8]],MB=()=>TS[0]*4/TS[1],tsOk=t=>Array.isArray(t)&&TSL.some(x=>x[0]===+t[0]&&x[1]===+t[1]),tsTxt=t=>t[0]+'/'+t[1];
let expS=0,expCol=null,expTop=0; // yalnızca PDF/PNG çizimi sırasında dolu
const SP=10,MW=190,PER=4,TOP=60;let LM=58,W=LM+MW*PER+12,SYSH=130; // LM/W armüre göre genişler (setKS)
const NAMES=['Do','Re','Mi','Fa','Sol','La','Si'],SEMI=[0,2,4,5,7,9,11];
/* --- Armür (tonalite): KS=+1…+7 diyez, −1…−7 bemol. Notalar mutlak perde (d,a) saklar; armür yalnızca gösterimi ve girişteki varsayılan aksidanı belirler. --- */
let KS=0;
const KS_ORD=[[3,0,4,1,5,2,6],[6,2,5,1,4,0,3]], // diyez: Fa Do Sol Re La Mi Si · bemol: Si Mi La Re Sol Do Fa (harf indeksi, Do=0)
 KS_POS=[[[10,7,11,8,5,9,6],[6,9,5,8,4,7,3]],[[-4,-7,-3,-6,-9,-5,-8],[-8,-5,-9,-6,-10,-7,-4]]], // [Sol|Fa anahtarı][diyez|bemol] → portedeki perde (d)
 keyAcc=d=>{if(!KS)return 0;const i=KS_ORD[KS>0?0:1].indexOf(((d%7)+7)%7);return i>=0&&i<Math.abs(KS)?(KS>0?1:-1):0},
 accSign=n=>{if(n.r)return '';const a=n.a||0,k=keyAcc(n.d);return a===k?'':a>0?'\u266F':a<0?'\u266D':'\u266E'}, // armürle çakışmayan aksidanı yaz
 accFor=d=>acc==='k'?keyAcc(d):acc,
 ksW=()=>KS?9*Math.abs(KS)+6:0;

const DURS=[['Birlik',4],['İkilik',2],['Dörtlük',1],['Sekizlik',.5],['Onaltılık',.25]];
const dfN=(d,u,a)=>({d,a:a||0,u}),dfR=u=>({r:1,u,d:0,a:0});
const dfS=()=>[dfN(5,.25,1),dfN(6,.25),dfN(7,1),dfR(1),dfN(11,.5),dfN(9,.5),dfN(9,.5)],dfA=()=>[dfN(8,.5),dfN(7,1),dfR(1),dfN(11,.5),dfN(9,.5),dfN(9,.5)],dfB=()=>[dfN(8,.25),dfN(8,.25,1),dfN(9,1),dfR(1),dfN(11,.5),dfN(9,.5),dfN(9,.5)],dfC=()=>[8,7,5,7,8,7,5,7].map(d=>dfN(d,.5)),dfD=()=>[dfR(.5),dfN(-3,.5),dfN(-5,.5),dfN(-5,.5),dfR(.5),dfN(-2,.5,1),dfN(-1,.5),dfN(0,.5)];
let ev=[...dfS(),...dfA(),...dfB(),...dfC(),...dfA(),...dfA(),...dfB(),...dfC(),dfN(8,.5),dfN(7,1),dfR(1)];
const dfBass=[dfN(-6,.5),dfN(-5,.5),dfR(1),dfR(.5),dfN(-2,.5,1),dfN(-1,.5),dfN(0,.5),...[1,2,3,4,5,6,7].flatMap(dfD),dfR(.5),dfN(-3,.5),dfN(-5,.5),dfN(-5,.5),dfR(.5)];
const PRESETS=(()=>{
 const pt=s=>{const[p,u]=s.split(':');if(p==='r')return dfR(+u);const f=p[1]==='b'?-1:p[1]==='#'?1:0;return dfN((+p[p.length-1]-4)*7+'CDEFGAB'.indexOf(p[0]),+u,f)};
 const M=[
 "D5:1.5 F5:.5 D5:1.5 F5:.5",
 "A5:.5 F5:.5 D5:2 r:1",
 "Bb5:1 Bb5:1 A5:.5 F5:1 E5:.5",
 "E5:1.5 r:2 F5:.5",
 "D5:1.5 F5:.5 D5:1.5 F5:.5",
 "A5:.5 F5:.5 D5:2 r:1",
 "Bb5:1 Bb5:1 A5:.5 F5:1 E5:.5",
 "E5:2 r:2",
 "r:1 D5:.5 D5:.5 C5:.5 C5:.5 Bb4:.5 Bb4:.5",
 "A4:1 r:1.5 D4:.5 C5:.5 C5:.5",
 "Bb4:1 r:1.5 Bb4:.5 Bb4:.5 Bb4:.5",
 "A4:1 r:2 F5:1",
 "D5:1 r:1 r:.5 D5:.5 D5:.5 D5:.5",
 "F5:1 D5:1 r:.5 D5:.5 C6:.5 C6:.5",
 "Bb5:1 r:1.5 Bb5:.5 Bb5:.5 Bb5:.5",
 "A5:1 r:2 F5:1",
 "D5:.5 C5:.5 Bb4:.5 A4:.5 G4:.5 F4:.5 E4:.5 D4:.5",
 "D5:.75 D5:.25 D5:.5 D5:.5 A4:1.5 A4:.5",
 "D5:.5 D5:.5 D5:.5 D5:.5 A4:1 r:1",
 "D5:.5 D5:.5 D5:.5 D5:.5 F5:1 D5:.5 D5:.5",
 "A5:.5 Bb5:.5 A5:.5 Bb5:.5 A5:2",
 "D5:1.5 F5:.5 D5:1.5 F5:.5",
 "A5:.5 F5:.5 D5:2 r:1",
 "Bb5:1 Bb5:1 A5:.5 F5:1 E5:.5",
 "E5:1.5 r:2 F5:.5",
 "D5:1.5 F5:.5 D5:1.5 F5:.5",
 "A5:.5 F5:.5 D5:2 r:1",
 "Bb5:1 Bb5:1 A5:.5 F5:1 E5:.5",
 "E5:2 r:2"
 ];
 const a='E5:1 B4:.5 C5:.5 D5:1 C5:.5 B4:.5',b='A4:1 A4:.5 C5:.5 E5:1 D5:.5 C5:.5',c='B4:1 B4:.5 C5:.5 D5:1 E5:1',d='C5:1 A4:1 A4:2',e='D5:.5 r:.5 F5:.5 r:.5 A5:1 G5:.5 F5:.5',f='E5:1.5 C5:.5 E5:1 D5:.5 C5:.5';
 const T=[a,b,c,d,e,f,c,d,a,b,c,d,e,f,c,d];
 const A='E3:2 G#3:2',B='A3:2 C4:2',C='B3:2 E3:2',D='A3:2 A2:2',E='D3:2 F3:2';
 const Bs=[A,B,C,D,E,D,A,D,A,B,C,D,E,D,A,D];
 return[
  {id:'preset-1',name:'Hazır Parça 1',bpm:126,t:0,preset:1,l:[{ev:M.join(' ').split(' ').map(pt),clef:'G'},{ev:[],clef:'F'}]},
  {id:'preset-2',name:'Hazır Parça 2',bpm:100,t:0,preset:1,l:[{ev:T.join(' ').split(' ').map(pt),clef:'G'},{ev:Bs.join(' ').split(' ').map(pt),clef:'F'}]},
  {id:'preset-3',name:'Hazır Parça 3',bpm:160,t:0,preset:1,l:[
   {clef:'G',ev:[
    'F5:.5 D5:.5 A4:.5 D5:.5 F5:.5 D5:.5 A4:.5 D5:.5','F5:.5 C5:.5 A4:.5 C5:.5 F5:.5 C5:.5 A4:.5 C5:.5',
    'E5:.5 C#5:.5 A4:.5 C#5:.5 E5:.5 C#5:.5 A4:.5 C#5:.5','E5:.5 C#5:.5 A4:.5 C#5:.5 E5:.5 C#5:.5 A5:1',
    'D5:3 E5:1','F5:4','A5:1.5 G5:1.5 A5:1','C5:4','D5:3 E5:1','F5:2 E5:2','G5:2 A5:2','G5:2 F5:2',
    'r:1 F5:1 F5:1 F5:1','A5:1 A5:1 G5:1 F5:1','r:1 A5:1 A5:1 A5:1','G5:1 A5:1 G5:1 F5:1',
    'r:1 F5:1 F5:1 F5:1','A5:1 A5:1 G5:1 F5:1','r:1 A5:1 A5:1 A5:1','r:1 C#6:1 C#6:1 C#6:1',
    'r:1 F5:.5 r:.5 F5:1 F5:1','A5:1 A5:1 G5:1 F5:1','r:1 Bb5:1 Bb5:1 Bb5:1','G5:2 C6:2','A5:2 C#6:2',
    'F5:.5 D5:.5 A4:.5 D5:.5 E5:.5 Db5:.5 A4:.5 Db5:.5','D5:.5 r:.5 r:1 D5:2'
   ].join(' ').split(' ').map(pt)},
   {clef:'F',ev:[
    'r:4','r:4','r:4','r:4','D3:4','D3:4','F3:4','F3:4','Bb2:4','Bb2:4','C3:4','A2:4',
    'D3:4','D3:4','F3:4','F3:4','Bb2:4','Bb2:4','C3:4','A2:4','D3:4','F3:4','Bb2:4','C3:4','A2:4','D3:3 r:1','r:4'
   ].join(' ').split(' ').map(pt)}
  ]}
 ];
})();
let dur=1,acc=0,rest=false,hot=-1,playing=false,ctx=null,inp='staff',oct=4,sel=new Set(),clip=[],hist=[],pos=[],cur=null,store=null,saved=[],layers=[{ev:ev,clef:'G'},{ev:dfBass,clef:'F'},{ev:[],clef:'G'},{ev:[],clef:'G'},{ev:[],clef:'G'}],L=0,redo=[],timers=[],outNode=null,ghostOn=false,namesOn=false,lgs=[],hotG=[],multiSelect=false,chordMode=false;
const $=id=>document.getElementById(id),msv=$('sc'),psv=$('psv'),NS='http://www.w3.org/2000/svg';let svg=msv,pmOn=false,pPos=0,pS=0,pB=0,pSpb=.6,pTM=null,ctlT=0;
const midiPitch=(d,a=0)=>12*(4+Math.floor(d/7)+1)+SEMI[((d%7)+7)%7]+a;
const midi=e=>midiPitch(e.d,e.a||0);
const pitches=e=>e.r?[]:[{d:e.d,a:e.a||0},...(Array.isArray(e.chord)?e.chord:[])];
const midis=e=>pitches(e).map(n=>midiPitch(n.d,n.a||0));
const freq=m=>440*Math.pow(2,(m-69)/12);


let noteG=[],ghostG=[],lastHot=null,lastGh=[];
// Oynatma modu sanal çizim: yalnızca ekrandaki (+ tampon) porteler çizilir; viewBox tam yükseklikte kalır, kaydırma çubuğu sabit
let vs0=0,vs1=1e9,pmS=1,pwRaf=0,ec0=0,ec1=99,cullE=false,cullOff=0,edRaf=0;
const PFIT=8,PWIN=9,inW=s=>(!pmOn&&!cullE)||(s>=vs0&&s<vs1),inC=c=>pmOn||!cullE||(c>=ec0&&c<=ec1),inM=m=>inW(Math.floor(m/PER))&&inC(m%PER);
let poC=null;const psvOff=()=>poC||(poC=(()=>{const w=$('pw'),a=psv.getBoundingClientRect(),b=w.getBoundingClientRect();return{t:a.top-b.top+w.scrollTop,l:a.left-b.left+w.scrollLeft,k:psv.clientWidth/W}})());const pmPad=()=>{const w=$('pw');w.style.paddingBottom=Math.max(104,w.clientHeight-120)+'px'};function pmFit(){const w=$('pw'),k=(w.clientWidth-16)/W;if(!(k>0))return;SYSH=Math.max(130,Math.min(260,((w.clientHeight-164)/k-TOP-98)/(PFIT-1)));poC=null}
addEventListener('resize',()=>{poC=null;if(pmOn){pmPad();pmFit();render()}}); // SVG'de offsetTop/Left her tarayıcıda yok










const bcN=u=>u<=.25?2:u<1?1:0;
const isDot=u=>[.75,1.5,3].some(v=>Math.abs(u-v)<1e-9);
/* Kiriş kuralları (4/4):
   - Yalnızca sekizlik ve daha kısa nota kirişlenir; es, uzun nota ya da ölçü sonu kirişi keser.
   - Kiriş orta ölçü çizgisini (3. vuruş) geçmez.
   - Yarım ölçüde yalnızca sekizlikler varsa tek kiriş; onaltılık/noktalı değer varsa vuruş vuruş gruplanır.
   - Sap yönü: porte ortasından en uzak nota belirler; ikinci kiriş onaltılıklarda, tek kalanlarda kısa çentik.
   - Eğim ilk-son nota arasından hesaplanır, en fazla 1 aralık; ara nota dışarıda kalırsa düz. */


let bus=null;




const HARMONICS={recorder:[1,.05,.16,.012,.035],flute:[1,.22,.09,.035,.012,.004],bass:[.7,1,.9,.6,.4,.25,.15,.08],bassflute:[1,.30,.08,.03,.012]},waves={};

let noiseBuf=null,mNode=null;

const ksCache={};
// Akustik gitar / bas gitar: Karplus-Strong tel modeli (her perde için bir kez üretilip önbelleğe alınır)

// Gitar tamponlarını çalmadan önce, ana iş parçacığını kilitlemeden küçük dilimlerle üretir.
// (Önceden her yeni perde çalma anında üretiliyordu; akorda birikince ses/arayüz takılıyordu.)
const ksFold=m=>{let f=freq(m);while(f<75)f*=2;return f};
const ksHave=f=>{const c=ksCache['g'+Math.round(f*20)];return !!(c&&c.c===ctx)};


let ksBusy=false,ksCancel=false;
// Bas gitar: temiz harmonik dalga + kapanan low-pass (tel koparma hissi), gürültüsüz ve perdesi sabit







svg.addEventListener('click',ev2=>{
 if(playing)return;
 const r=svg.getBoundingClientRect(),k=svg.viewBox.baseVal.width/r.width;
 const vx=(ev2.clientX-r.left)*k,vy=(ev2.clientY-r.top)*k;
 const{o,n}=layout(),S=Math.ceil(n/PER);
 let s=Math.floor((vy-TOP+45)/SYSH);s=Math.max(0,Math.min(S-1,s));
 const y0=TOP+s*SYSH;
 // 1) Ölçü numarası şeridi: o ölçüdeki tüm notaları seç
 if(vy>y0-22&&vy<y0-2&&vx>=LM&&vx<LM+PER*MW){
  const mi=s*PER+Math.floor((vx-LM)/MW);
  const ids=o.map((p,i)=>p.m===mi?i:-1).filter(i=>i>=0);
  if(ids.length){
   if(!multiSelect){sel.clear();ids.forEach(i=>sel.add(i))}
   else{const all=ids.every(i=>sel.has(i));ids.forEach(i=>all?sel.delete(i):sel.add(i))}
   render();info();return;
  }
 }
 // Değiştirme modu: dokunulan perde seçili notanın yerine geçer.
 if(replaceMode&&sel.size===1){
  if(vy<y0-18||vy>y0+4*SP+22)return;
  const st=Math.round((y0+4*SP-vy)/(SP/2)),d=Math.max(-16,Math.min(18,st+base()));
  replaceNote(d,accFor(d));
  return;
 }
 // Akor modu: seçili olayın zamanını koruyarak yeni perdeyi aynı ana ekle/çıkar.
 if(chordMode){
  if(vy<y0-18||vy>y0+4*SP+22)return;
  const st=Math.round((y0+4*SP-vy)/(SP/2)),d=Math.max(-16,Math.min(18,st+base()));
  addChordTone(d,accFor(d));
  return;
 }
 // 2) Mevcut notanın yakınına dokunuldu: seç
 let best=-1,bd=20;
 pos.forEach((p,i)=>{if(p&&Math.floor(p.m/PER)===s){const d=Math.abs(p.x-vx);if(d<bd){bd=d;best=i}}});
 if(best>=0){
  if(!multiSelect){if(sel.size===1&&sel.has(best))sel.clear();else{sel.clear();sel.add(best)}}
  else{sel.has(best)?sel.delete(best):sel.add(best)}
  render();info();return;
 }
 // 3) Boş alan: nota ekle (yalnızca Porte modunda)
 if(inp!=='staff')return;
 let st=Math.round((y0+4*SP-vy)/(SP/2));st=Math.max(-6,Math.min(14,st));
 addEv(rest?{r:1,u:dur,d:0,a:0}:{d:st+base(),a:accFor(st+base()),u:dur});
});






 // çok büyük parçalarda bellek şişmesin
const base=()=>layers[L].clef==='F'?-10:2;

















// PROMPTER — Aşama 1: notaları zaman çizelgesine dönüştürme ve bağımsız saat.
// Görsel arayüz sonraki aşamada bu durum/event akışını dinleyecek.
const prompterState={
 active:false, tm:null, bpm:80, startedAt:0, startBeat:0, pausedBeat:0, stream:[],
 currentIndex:-1, snapshotCursor:0, lookAhead:4, timer:null, countdownTimer:null,
 countdownSeconds:3, restMode:'symbol', countdownUntil:0,
 audioEnabled:false, audioScope:'selected', audioStream:[], audioCursor:0,
 audioStartTime:0, audioCursorBeat:0, metronomeEnabled:false, metronomeBpm:120,
 metroNextTime:0, metroCount:0, loopEnabled:false, loopStart:0, loopEnd:0, previewEnabled:true, size:'medium', display:'both', wake:false, wakeLock:null,
 audioLatency:0
};



let prompterBus=null;








// ---- Kulaklık modu: ses gecikmesi ölçümü ve ayarı ----
// 5 tur, rastgele bekleme, ses uygulamanın gerçek ses yolundan (getBus) çalar.
const HM_ROUNDS=5,HM_MIN_RT=90,HM_TIMEOUT=2500;
let hmMeasurements=[],hmBeepPerf=0,hmWaitT=null,hmMissT=null,hmArmed=false;
let hmRt=(()=>{let v=200;try{const s=localStorage.getItem('porte.hmRt');if(s!=null&&!isNaN(+s))v=+s}catch(e){}return Math.max(0,Math.min(400,Math.round(v)))})();












$('hmGo').onclick=hmStart;
$('hmRetry').onclick=hmStart;
$('hmApply').onclick=hmApply;
$('hmCancel0').onclick=hmClose;$('hmCancel1').onclick=hmClose;
$('hmTap').addEventListener('pointerdown',e=>{e.preventDefault();hmOnTap(e)});
$('hmTap').addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();hmOnTap(e)}});
$('hmRt').addEventListener('input',e=>{hmRt=Math.max(0,Math.min(400,Math.round(+e.target.value)||0));try{localStorage.setItem('porte.hmRt',String(hmRt))}catch(x){}if(hmMeasurements.length>=HM_ROUNDS)hmShowResult()});
$('hmSlider').addEventListener('input',e=>{prompterState.audioLatency=Number(e.target.value)||0;$('hmVal').textContent=prompterState.audioLatency+' ms';hmMark();hmStore()});
$('hmOff').onclick=()=>{prompterState.audioLatency=0;hmSync();hmStore();hmClose();$('st').textContent='Kulaklık modu kapatıldı.'};
try{prompterState.audioLatency=+localStorage.getItem('porte.hmLat')||0}catch(e){}
hmSync();
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('hm').hidden)hmClose()});





const prLoopOn=()=>prompterState.loopEnabled&&prompterState.loopEnd>prompterState.loopStart+1e-7;
const prCurBeat=()=>prompterState.active?currentPrompterBeat():(prompterState.pausedBeat||0);
const prNoteAt=b=>prompterState.stream.find(n=>b>=n.beat-1e-7&&b<n.beat+n.duration-1e-7)||null;











let prompterOpen=false,prompterReturnFocus=null;


let lastRenderedIndex=-2,lastRenderedNextKey='';







document.addEventListener('porte-prompter-countdown',e=>{
 if(!prompterOpen)return;
 $('prompter').classList.add('counting');
 $('prCurrentStaff').style.display='none';
 $('prCurrentName').style.display='none';
 $('prCountDisplay').hidden=false;
 $('prCountDisplay').textContent=e.detail.seconds>0?String(e.detail.seconds):'Başla!';
 $('prStatus').textContent='Hazırlan...';
});
document.addEventListener('porte-prompter-start',()=>{
 if(prompterOpen){$('prCountDisplay').hidden=true;$('prompter').classList.remove('counting');invalidatePrompterRender();renderPrompter(prompterSnapshot(currentPrompterBeat()));}
});
$('prBpm').addEventListener('change',e=>{
 let v=Number(e.target.value);if(!Number.isFinite(v))v=80;
 v=Math.max(20,Math.min(300,Math.round(v)));e.target.value=String(v);
 setPrompterTempo(v);
});
$('prCountdown').addEventListener('change',e=>{
 let v=Number(e.target.value);if(!Number.isFinite(v))v=3;
 v=Math.max(0,Math.min(30,Math.round(v)));e.target.value=String(v);
 prompterState.countdownSeconds=v;
});
$('prLookAhead').addEventListener('change',e=>{
 prompterState.lookAhead=Math.max(1,Math.min(8,Number(e.target.value)||4));
 if(prompterOpen)renderPrompter(prompterSnapshot(prompterState.active?currentPrompterBeat():prompterState.pausedBeat||0));
});

$('prPreview').addEventListener('change',e=>{
 prompterState.previewEnabled=e.target.checked;
 $('prompter').classList.toggle('preview-off',!prompterState.previewEnabled);
});
$('prSize').addEventListener('change',e=>{
 prompterState.size=e.target.value;invalidatePrompterRender();
 $('prompter').classList.remove('size-small','size-medium','size-large','size-xlarge');
 $('prompter').classList.add('size-'+prompterState.size);
});

$('prWake').addEventListener('change',e=>setPrompterWakeLock(e.target.checked));
$('prMetro').addEventListener('change',e=>{
 prompterState.metronomeEnabled=e.target.checked;
 $('prMetroBpm').disabled=!e.target.checked;
});
$('prMetroBpm').addEventListener('change',e=>{
 let v=Number(e.target.value);if(!Number.isFinite(v))v=120;
 v=Math.max(20,Math.min(300,Math.round(v)));e.target.value=String(v);
 prompterState.metronomeBpm=v;
});
let prompterCssFullscreen=false;

$('prFullscreen').addEventListener('click',async()=>{
 const root=$('prompter');
 if(document.fullscreenElement===root){
  try{await document.exitFullscreen()}catch(e){}
  return;
 }
 if(prompterCssFullscreen){setPrompterFocusMode(false);return}
 try{
  if(root.requestFullscreen){await root.requestFullscreen();}
  if(document.fullscreenElement!==root)setPrompterFocusMode(true);
 }catch(e){
  // CSS viewport mode remains useful on browsers without Fullscreen API support.
  setPrompterFocusMode(true);
 }
});
document.addEventListener('fullscreenchange',()=>{
 const active=document.fullscreenElement===$('prompter');
 if(active)setPrompterFocusMode(true);
 else setPrompterFocusMode(false);
});
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'&&$('prWake').checked&&!prompterState.wakeLock)setPrompterWakeLock(true);
 if(document.visibilityState==='hidden'&&prompterState.wakeLock&&prompterState.wakeLock.released)prompterState.wakeLock=null;
});
$('prAudio').addEventListener('change',e=>{
 const beat=prompterState.active?currentPrompterBeat():prompterState.pausedBeat||0;
 const was=prompterState.audioEnabled;prompterState.audioEnabled=e.target.value==='on';
 $('prAudioScopeWrap').hidden=!prompterState.audioEnabled;
 if(prompterState.active){
  prompterState.startBeat=beat;prompterState.pausedBeat=beat;prompterState.startedAt=performance.now();
  if(prompterState.audioEnabled){ctx=ctx||mkCtx();if(ctx.state==='suspended')ctx.resume();prompterState.audioStartTime=ctx.currentTime;const g=ensurePrompterBus();g.gain.cancelScheduledValues(ctx.currentTime);g.gain.setValueAtTime(1,ctx.currentTime);}
  else if(was&&prompterBus&&ctx){prompterBus.g.gain.cancelScheduledValues(ctx.currentTime);prompterBus.g.gain.setValueAtTime(prompterBus.g.gain.value,ctx.currentTime);prompterBus.g.gain.linearRampToValueAtTime(0,ctx.currentTime+.02);}
  resetPrompterAudio();
 }
});
$('prAudioScope').addEventListener('change',e=>{
 prompterState.audioScope=e.target.value;
 if(prompterState.active)resetPrompterAudio();
});

$('prRest').addEventListener('change',e=>{
 prompterState.restMode=e.target.value;invalidatePrompterRender();
 if(prompterOpen)renderPrompter(prompterSnapshot(prompterState.active?currentPrompterBeat():prompterState.pausedBeat||0));
});

document.addEventListener('porte-prompter-tick',e=>renderPrompter(e.detail));
document.addEventListener('porte-prompter-stop',e=>{
 if(e.detail?.natural)prompterState.pausedBeat=0;
 if(prompterOpen)$('prPlay').textContent=(!e.detail?.natural&&prompterState.pausedBeat>0)?'▶ Devam':'▶ Oynat';
});
$('prDisplay').addEventListener('change',()=>{prompterState.display=$('prDisplay').value;invalidatePrompterRender();renderPrompter(prompterSnapshot(
 prompterState.active?currentPrompterBeat():prompterState.pausedBeat||0
));});









const DL=[.25,.5,1,2,4];





















const sleep=ms=>new Promise(r=>setTimeout(r,ms));
/* --- Tempo geçişleri: olayda tp:bpm = bu olaydan itibaren yeni tempo --- */




const curPos=()=>playing?(pTM?pTM.beat(pTM.sec(pB)+ctx.currentTime-pS):pB+(ctx.currentTime-pS)/pSpb):pPos;










$('pw').addEventListener('scroll',pmScroll,{passive:true});
addEventListener('scroll',edScroll,{passive:true});addEventListener('resize',edScroll);msv.parentElement.addEventListener('scroll',edScroll,{passive:true});
let rq=0;function reqRender(){if(rq)return;rq=requestAnimationFrame(()=>{rq=0;render();follow()})}
let dlgYes=null,dlgNeed=1,dlgN=0,dlgT=0;




$('metroOn').onchange=e=>{$('metroBpm').disabled=!e.target.checked};
$('metroBpm').addEventListener('change',e=>{
 let v=Number(e.target.value);if(!Number.isFinite(v))v=120;
 v=Math.max(20,Math.min(300,Math.round(v)));e.target.value=String(v);
});
$('play').onclick=()=>playFrom();
$('undo').onclick=()=>{if(!playing&&hist.length){redo.push(stateStr());restoreKeepOct(hist.pop());render();$('st').textContent='Geri alındı.'}};
$('redo').onclick=()=>{if(!playing&&redo.length){hist.push(stateStr());restoreKeepOct(redo.pop());render();$('st').textContent='İleri alındı.'}};
$('clear').onclick=confirmClear;

$('bpm').oninput=e=>$('bv').textContent=e.target.value;
$('endb').onclick=()=>{cur=null;render();$('st').textContent='Notalar sona eklenecek.'};

$('vol').oninput=e=>{const v=+e.target.value;layers[L].vol=v;$('vv').textContent='%'+v;[50,75,100].forEach(n=>$('vol'+n).setAttribute('aria-pressed',String(v===n)));if(lgs[L])lgs[L].gain.value=v/100};
$('pw').addEventListener('click',()=>ctl($('pm').classList.contains('hc')));
$('dno').onclick=dlgClose;
$('dyes').onclick=()=>{const n=Date.now();if(dlgN&&n-dlgT<500)return;dlgN++;dlgT=n;if(dlgN>=dlgNeed){const f=dlgYes;dlgClose();if(f)f()}else{$('dyes').textContent='Evet ('+(dlgN+1)+'/'+dlgNeed+')';$('dh').textContent='Onaylamak için Evet’e bir kez daha bas.'}};
document.addEventListener('keydown',e=>{
 if(prompterOpen){
  const root=$('prompter');
  if(e.key==='Escape'){
   e.preventDefault();
   if(!$('dlg').hidden){dlgClose();return;}
   if(document.fullscreenElement===root){document.exitFullscreen().catch(()=>{});}
   else closePrompter();
   return;
  }
  if(e.key===' '&&$('dlg').hidden){
   const tag=e.target&&e.target.tagName;
   if(!['INPUT','SELECT','TEXTAREA'].includes(tag)){e.preventDefault();togglePrompter();return;}
  }
  if(e.key==='Tab'){
   const items=[...root.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>!el.hidden&&el.offsetParent!==null);
   if(items.length){const first=items[0],last=items[items.length-1];if(!root.contains(document.activeElement)){e.preventDefault();first.focus()}else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
  }
 }
 if(e.key==='Escape'){if(!$('dlg').hidden)dlgClose();else if(pmOn)exitPM();else if(sel.size)clearSel()}
 else if(e.key===' '&&pmOn&&$('dlg').hidden){e.preventDefault();pmToggle()}
});
$('egType').addEventListener('change',e=>{const t=EGP[e.target.value]?e.target.value:'crunch';layers[0].egt=t;egPrune(t);if(!playing){try{[52,59,64].forEach((m,i)=>beep(m,.9,i*GUITAR_STRUM,null,3))}catch(err){}}}); // tipi duyur: güç akoru
$('flType').addEventListener('change',e=>{if(e.target.value==='recorder')layers[0].flt='recorder';else delete layers[0].flt;if(!playing){try{beep(72,.6)}catch(err){}}});
$('voiceProfile').addEventListener('change',e=>{layers[0].voice=['piano','guitar','eguitar','stylophone','violin'].includes(e.target.value)?e.target.value:'flute';if(!playing){try{beep(72,.6)}catch(err){}};syncVoiceUI()});
layerUI();render();initStore();

/* ===== MIDI İÇE AKTARMA (harici kütüphane yok, çevrimdışı çalışır) ===== */

const PC2DIA=[0,0,1,1,2,3,3,4,4,5,5,6],PC2ACC=[0,1,0,1,0,0,1,0,1,0,1,0],PC2DIAF=[0,1,1,2,2,3,4,4,5,5,6,6],PC2ACCF=[0,-1,0,-1,0,0,-1,0,-1,0,-1,0];let SPELL=null; // bemol armürde bemollü yazım

// [s,e) aralığını (16'lık birim) ölçü çizgilerinde bölüp izinli sürelere ayırır

const NOTE_SZ=[16,12,8,6,4,3,2,1],REST_SZ=[16,8,4,2,1];


$('midiIn').addEventListener('change',e=>{importMidiFile(e.target.files[0]);e.target.value=''});

/* ===== MİKROFON: perde algılama (YIN), anlık geri bildirim, "beni takip et" ===== */
const MIC={on:false,stream:null,an:null,buf:null,timer:0,hist:[],midi:null,rms:0};
const FB={cls:'',bad:0,idx:-2,t0:0},FOL={run:false,i:-1,cand:0,dip:false,peak:0,restUntil:0};
const mName=m=>{const n=Math.round(m);return['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][((n%12)+12)%12]+(Math.floor(n/12)-1)};
let YX=null,YD=null; // tamponlar her tick yeniden ayrılmaz












$('prMic').addEventListener('change',async()=>{
 const v=$('prMic').value;FOL.run=false;FOL.i=-1;FB.cls='';setFb('');$('prSkip').hidden=true;
 if(prompterState.active)stopPrompterClock();
 $('prPlay').textContent='▶ Oynat';prompterState.currentIndex=-1;
 if(v==='off')micStop();
 else if(!(await micStart())){$('prMic').value='off';return}
 invalidatePrompterRender();prompterState.stream=buildPrompterStream(L);prompterState.snapshotCursor=0;renderPrompter(prompterSnapshot(0));
 if(v!=='off')$('prStatus').textContent=(v==='follow'?'Takip: Başlat\'a bas, ilk notayı çal. ':'Geri bildirim: Oynat\'a bas. ')+'Kulaklık takman önerilir.'});
{const _tp=togglePrompter,_rp=restartPrompter,_cp=closePrompter;
 togglePrompter=function(){return $('prMic').value==='follow'?followToggle():_tp()};
 restartPrompter=function(){if($('prMic').value==='follow'){FOL.run=false;FOL.i=-1;return followToggle()}return _rp()};
 closePrompter=function(){FOL.run=false;FOL.i=-1;micStop();setFb('');$('prMic').value='off';$('prSkip').hidden=true;return _cp()}}

/* Alt çalma çubuğu ve düzenleme çubuğu "Daha fazla" bağlantıları */
{const pl=$('play'),bv=$('bv'),bpm=$('bpm');
 const syncPlay=()=>{$('tbPlay').textContent=pl.textContent==='Durdur'?'■ Durdur':'▶ Çal'},syncBpm=()=>{const t=$('tbBpm');if(document.activeElement!==t)t.value=bv.textContent};
 new MutationObserver(syncPlay).observe(pl,{childList:true,characterData:true,subtree:true});
 new MutationObserver(syncBpm).observe(bv,{childList:true,characterData:true,subtree:true});
 bpm.addEventListener('input',syncBpm);syncPlay();syncBpm();
 $('tbPlay').onclick=()=>pl.click();$('tbUndo').onclick=()=>$('undo').click();$('tbRedo').onclick=()=>$('redo').click();
 const tempo=d=>{bpm.value=Math.max(+bpm.min,Math.min(+bpm.max,+bpm.value+d));bpm.dispatchEvent(new Event('input'))};
 {const tb=$('tbBpm');
  const apply=()=>{const v=Math.round(+tb.value),c=Math.max(+bpm.min,Math.min(+bpm.max,v>0?v:+bpm.value));bpm.value=c;bpm.dispatchEvent(new Event('input'));tb.value=c};
  tb.addEventListener('change',apply);tb.addEventListener('focus',()=>tb.select());tb.addEventListener('keydown',e=>{if(e.key==='Enter')tb.blur()})}
 $('tbSlow').onclick=()=>tempo(-5);$('tbFast').onclick=()=>tempo(5);
 $('edMore').onclick=()=>{const p=$('edMorePanel'),open=p.hidden;p.hidden=!open;$('edMore').setAttribute('aria-expanded',String(open));$('edMore').textContent=open?'Daha az ▴':'Daha fazla ▾'}}

/* Alt çubuk yüksekliği: "Daha fazla" paneli tam çalma çubuğunun üstünde durur */
(()=>{const tb=$('tbar');if(!tb)return;const set=()=>document.documentElement.style.setProperty('--tbh',tb.offsetHeight+'px');set();addEventListener('resize',set);if(window.ResizeObserver)new ResizeObserver(set).observe(tb)})();
/* Slider'lar yalnızca yatay kaydırmayla değişir: dokunma ve dikey kaydırma değeri değiştirmez */
(()=>{
 const all=()=>[...document.querySelectorAll('input[type=range]')];
 const prep=r=>{if(r.dataset.hs)return;r.dataset.hs='1';r.style.pointerEvents='none';const p=r.parentElement;if(p)p.style.touchAction='pan-y'};
 all().forEach(prep);
 let g=null;
 const hit=(x,y)=>all().find(r=>{prep(r);if(r.disabled||!r.getClientRects().length)return false;const b=r.getBoundingClientRect();return x>=b.left-6&&x<=b.right+6&&y>=b.top-14&&y<=b.bottom+14});
 document.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0){g=null;return}const r=hit(e.clientX,e.clientY);g=r?{r,id:e.pointerId,x0:e.clientX,y0:e.clientY,on:false,xa:0,va:0}:null},true);
 document.addEventListener('pointermove',e=>{
  if(!g||e.pointerId!==g.id)return;
  const r=g.r;
  if(!g.on){const dx=e.clientX-g.x0,dy=e.clientY-g.y0;if(Math.abs(dx)>=8&&Math.abs(dx)>Math.abs(dy)*1.5){g.on=true;g.xa=e.clientX;g.va=+r.value}else return}
  const b=r.getBoundingClientRect(),w=Math.max(40,b.width-16),mn=+r.min||0,mx=r.max===''?100:+r.max,st=+r.step||1;
  let v=g.va+(e.clientX-g.xa)/w*(mx-mn);v=Math.round((v-mn)/st)*st+mn;v=Math.max(mn,Math.min(mx,v));
  if(String(v)!==r.value){r.value=v;r.dispatchEvent(new Event('input',{bubbles:true}))}
 },true);
 const end=e=>{if(g&&e.pointerId===g.id){if(g.on)g.r.dispatchEvent(new Event('change',{bubbles:true}));g=null}};
 document.addEventListener('pointerup',end,true);document.addEventListener('pointercancel',end,true);
})();

/* ===== MusicXML · PNG/PDF · paylaşılabilir bağlantı (harici kütüphane yok) ===== */
const nmSafe=()=>(($('nm').value||'').trim()||'porte').replace(/[\\/:*?"<>|\s]+/g,'_');

const hasNotes=()=>{commit();return layers.some(l=>l.ev.some(e=>!e.r))};

/* --- MusicXML dışa aktarma (tekrarlar açılarak yazılır, her katman bir part) --- */
const XT={4:['whole',0],3:['half',1],2:['half',0],1.5:['quarter',1],1:['quarter',0],.75:['eighth',1],.5:['eighth',0],.25:['16th',0]};
const xEsc=t=>String(t).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));



/* --- parçayı katmanlara yükleme (MusicXML ve bağlantı için ortak) --- */


/* --- MusicXML içe aktarma (.xml / .musicxml / .mxl) --- */



$('xmlIn').addEventListener('change',e=>{importMusicXml(e.target.files[0]);e.target.value=''});

/* --- PNG / PDF: açık renkli, seçim ve çalma imleci olmadan --- */

const cvBytes=async(cv,type,qlt)=>new Uint8Array(await(await new Promise(r=>cv.toBlob(r,type,qlt))).arrayBuffer());





/* --- Paylaşılabilir bağlantı: parça #p=... içinde, sunucu yok --- */
const u8b64=u=>{let t='';for(let i=0;i<u.length;i+=8192)t+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(t).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const b64u8=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const zpipe=async(u,S)=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new S('deflate-raw'))).arrayBuffer());



$('tsSel').addEventListener('change',e=>{if(playing){tsUI();return}const[n,d]=e.target.value.split('/').map(Number);snap();commit();TS=[n,d];sel.clear();cur=null;render();info();$('st').textContent='Ölçü: '+tsTxt(TS)});
const KS_SH=['Sol majör / Mi minör','Re majör / Si minör','La majör / Fa♯ minör','Mi majör / Do♯ minör','Si majör / Sol♯ minör','Fa♯ majör / Re♯ minör','Do♯ majör / La♯ minör'],
 KS_FL=['Fa majör / Re minör','Si♭ majör / Sol minör','Mi♭ majör / Do minör','La♭ majör / Fa minör','Re♭ majör / Si♭ minör','Sol♭ majör / Mi♭ minör','Do♭ majör / La♭ minör'],
 ksTxt=k=>k===0?'Do majör / La minör':Math.abs(k)+(k>0?'♯':'♭')+' '+(k>0?KS_SH:KS_FL)[Math.abs(k)-1];

$('ksSel').addEventListener('change',e=>{if(playing){ksUI();return}snap();commit();setKS(e.target.value);if(KS)acc='k';sel.clear();cur=null;ui();render();info();$('st').textContent='Armür: '+ksTxt(KS)});
ksUI();
tsUI();
let tpIdx=-1;


$('tpNo').onclick=tpClose;
$('tpOk').onclick=()=>{const v=Math.round(+$('tpv').value);if(!(v>=20&&v<=300)){$('tpHint').textContent='20–300 arası bir değer gir.';return}if(tpIdx<0||!ev[tpIdx]){tpClose();return}snap();ev[tpIdx].tp=v;tpClose();render();info();$('st').textContent='Tempo değişimi: ♩='+v+' (seçili notadan itibaren).'};
$('tpDel').onclick=()=>{if(tpIdx<0||!ev[tpIdx]){tpClose();return}snap();delete ev[tpIdx].tp;tpClose();render();info();$('st').textContent='Tempo değişimi kaldırıldı.'};
$('tpv').addEventListener('keydown',e=>{if(e.key==='Enter')$('tpOk').click();if(e.key==='Escape')tpClose()});
loadFromHash();

/* --- Bağ (tie): olayda tie:1 = sonraki olayla aynı perdeler bağlı --- */




/* --- Çalarak nota yaz: mikrofondan algıla, tempoya göre nicemle, porteye ekle --- */
const REC={on:false,ph:'',t0:0,a0:0,spb:600,nb:4,k:0,bpm:80,tr:0,met:false,notes:[],cur:null,cand:null,gap:0,peak:0,dip:false,dipT:0,dipMin:0,last:''};







$('rcGo').onclick=recGo;$('rcNo').onclick=()=>{$('rcDlg').hidden=true};
$('rcMode').onchange=()=>{$('rcTm').hidden=$('rcMode').value==='free'};$('rcCancel').onclick=()=>recFinish(false);$('rcStop').onclick=()=>recFinish(true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('rcDlg').hidden){if(REC.on)recFinish(false);else $('rcDlg').hidden=true}});


function setKS(v){KS=Math.max(-7,Math.min(7,Math.round(+v)||0));LM=58+ksW();W=LM+MW*PER+12;if(!KS&&acc==='k')acc=0}
function layout(){const MBv=MB();let m=0,b=0;const o=ev.map(e=>{if(b+e.u>MBv+1e-9){m++;b=0}const p={e,m,b};b+=e.u;return p});if(b>=MBv-1e-9)m++;
 {const gS=e=>accSign(e)?32:21,gE=e=>(isDot(e.u)||(!e.r&&e.u<1&&e.d-base()<4))?30:21;let op=null;
  o.forEach(p=>{if(p.e.rs){op=p;p.g=gS(p.e)}if(p.e.re){const g=op?Math.max(op.g,gE(p.e)):gE(p.e);if(op)op.g=g;p.g=g;op=null}})}
 const gr={};o.forEach(p=>(gr[p.m]=gr[p.m]||[]).push(p));
 Object.values(gr).forEach(a=>{const wf=u=>10+u*22,tot=a.reduce((s,p)=>s+wf(p.e.u),0),bt=a.reduce((s,p)=>s+p.e.u,0),k=bt>=MBv-1e-9?(MW-28)/tot:Math.min((MW-28)/tot,1.4);let c=0;a.forEach(p=>{const w=wf(p.e.u)*k;p.dx=c+w/2;c+=w});
  const f0=a[0],l0=a[a.length-1],full=bt>=MBv-1e-9,X1=14+f0.dx,XL=14+l0.dx,rsB=f0.b===0&&f0.e.rs,reB=full&&l0.e.re;
  if(rsB||reB){const T1=rsB?f0.g:X1,TL=reB?MW-l0.g:XL;
   a.forEach(p=>{const X=14+p.dx;p.dx=(full?(XL-X1>1e-6?T1+(X-X1)*(TL-T1)/(XL-X1):(rsB&&reB?(T1+TL)/2:rsB?T1:TL)):X+(T1-X1))-14})}});
 if(expCol)o.forEach(p=>p.dx=expCol(p.m,p.b));
 return{o,n:Math.max(m+1,1)}}
function label(e){if(e.r)return 'Es';return NAMES[((e.d%7)+7)%7]+(4+Math.floor(e.d/7))+(e.a>0?'♯':e.a<0?'♭':'')}
function addChordTone(d,a){
 const ids=selIdx();
 if(ids.length!==1||ev[ids[0]]?.r){$('st').textContent='Aynı ana nota eklemek için tek bir normal nota seç.';return}
 const e=ev[ids[0]],list=pitches(e),at=list.findIndex(n=>n.d===d),oldAcc=at>=0?(list[at].a||0):null;
 if(at>=0&&list.length===1&&list[at].a===a){$('st').textContent='Akor en az bir notadan oluşmalı.';return}
 snap();
 if(at>=0&&list[at].a!==a){
  if(at===0)e.a=a;
  else e.chord[at-1].a=a;
 }else if(at===0){const next=list[1];e.d=next.d;e.a=next.a||0;e.chord=list.slice(2)}
 else if(at>0){e.chord=list.filter((_,j)=>j!==at).slice(1)}
 else{e.chord=[...(e.chord||[]),{d,a}].sort((u,v)=>u.d-v.d)}
 if(!e.chord.length)delete e.chord;
 render();
 previewNotes(e,.32);
 $('st').textContent=at>=0&&oldAcc!==a?'Nota bemol/bekar/diyez olarak güncellendi.':at>=0?'Akor notası kaldırıldı.':'Aynı anda çalacak nota eklendi.';
}
function toggleChordMode(){
 const ids=selIdx(),ok=ids.length===1&&!ev[ids[0]]?.r;
 if(!ok){chordMode=false;$('chordModeBtn').setAttribute('aria-pressed','false');$('st').textContent='Önce tek bir normal nota seç.';return}
 chordMode=!chordMode;
 if(chordMode)setReplace(false);
 $('chordModeBtn').setAttribute('aria-pressed',String(chordMode));
 $('chordModeBtn').textContent=chordMode?'Akor ekleme: Açık':'Aynı ana nota ekle';
 $('st').textContent=chordMode?'Portede başka bir perdeye dokun veya Solfej modunda nota tuşlarına bas. Nota aynı ana eklenecek.':'Akor ekleme kapatıldı.';
}
function addEv(e){
 snap();sel.clear();if(cur==null)ev.push(e);else{ev.splice(cur,0,e);cur++}render();
 $('st').textContent=e.r?'Es eklendi.':label(e)+' eklendi.';
 if(!e.r)beep(midi(e),.4);
}
function ensureLayers(src){const a=Array.isArray(src)?src.slice(0,5):[];while(a.length<5){const i=a.length;a.push({ev:[],clef:i===1?'F':'G'})}return a.map((l,i)=>({...l,ev:Array.isArray(l?.ev)?l.ev:[],clef:l?.clef==='F'?'F':'G'}))}
function commit(){layers[L].ev=ev}
function stateStr(){commit();return JSON.stringify({l:layers,L,ts:TS,ks:KS})}
function restore(s){const o=JSON.parse(s),vs=layers.map(l=>l.vol),vo=layers.map(l=>l.voice),ve=layers.map(l=>l.egt),vf=layers.map(l=>l.flt);layers=ensureLayers(o.l);layers.forEach((l,i)=>{if(vs[i]!=null)l.vol=vs[i];if(vo[i])l.voice=vo[i];else delete l.voice;if(ve[i])l.egt=ve[i];else delete l.egt;if(vf[i])l.flt=vf[i];else delete l.flt});L=o.L;if(tsOk(o.ts)){TS=o.ts.map(Number);tsUI()}setKS(o.ks);ksUI();ev=layers[L].ev;sel.clear();cur=null}
// Geri/ileri al yalnızca partisyonu değiştirir; seçili oktav korunur (anahtar değişmediyse).
function restoreKeepOct(s){const o=oct,c=layers[L].clef;restore(s);layerUI();if(layers[L].clef===c){oct=o;ui()}}
function snap(){hist.push(stateStr());while(hist.length>50||(hist.length>1&&hist.reduce((s,x)=>s+x.length,0)>16e6))hist.shift();redo=[]}
function syncVoiceUI(){const w=$('vpWrap');if(!w)return;w.hidden=L!==0;{const ew=$('egWrap');if(ew){ew.hidden=L!==0||layers[0]?.voice!=='eguitar';$('egType').value=egTypeOf()}}{const fw=$('flWrap');if(fw){const v=layers[0]?.voice;fw.hidden=L!==0||(!!v&&v!=='flute');$('flType').value=layers[0]?.flt==='recorder'?'recorder':'transverse'}}{const v=layers[0]?.voice;$('voiceProfile').value=v==='piano'||v==='guitar'||v==='eguitar'||v==='stylophone'||v==='violin'?v:'flute'}}
function layerUI(){
 syncVoiceUI();
 $('lyr').textContent='Katman: '+(L+1)+'/5';
 $('clf').textContent='Anahtar: '+(layers[L].clef==='F'?'Fa (bas'+(L===1?({bass:' · Bas gitar',ebass:' · Bas gitar',piano:' · Bas piyano',bassflute:' · Bas flüt',stylophone:' · Bas stylophone',violin:' · Bas keman'})[voiceProfileForLayer(1)]||'':'')+')':'Sol');
 {const v=layers[L].vol??100;$('vol').value=v;$('vv').textContent='%'+v;$('vt').textContent='Ses seviyesi (Katman '+(L+1)+')';[50,75,100].forEach(n=>$('vol'+n).setAttribute('aria-pressed',String(v===n)))}
 oct=layers[L].clef==='F'?3:4;ui();
}
function stepLayer(d){if(playing)return;commit();sel.clear();cur=null;L=(L+d+layers.length)%layers.length;ev=layers[L].ev;layerUI();render();$('st').textContent='Katman '+(L+1)+' düzenleniyor.'}
function toggleClef(){if(playing)return;snap();layers[L].clef=layers[L].clef==='F'?'G':'F';layerUI();render();$('st').textContent=layers[L].clef==='F'?'Fa (bas) anahtarı seçildi.':'Sol anahtarı seçildi.'}
function toggleNames(){namesOn=!namesOn;const b=$('nmb');b.setAttribute('aria-pressed',namesOn);b.textContent='Notaları isimlendir: '+(namesOn?'Açık':'Kapalı');render()}
function toggleGhost(){ghostOn=!ghostOn;const b=$('gst');b.setAttribute('aria-pressed',ghostOn);b.textContent='Saydam katman: '+(ghostOn?'Açık':'Kapalı');render()}

;
/* ================= autosave.js ================= */
// Porte modülü: autosave.js — Oto Kayıtlar
// Değişiklik varsa 2 dakikada bir kopya alır; kopyalar 24 saat sonra silinir.
// Ayrı bir IndexedDB kullanır, böylece normal kayıtların yerini doldurmaz.
// score.js'ten SONRA yüklenmelidir.
(()=>{
const EVERY=2*60*1000,KEEP=24*60*60*1000;
const en=()=>document.documentElement.lang==='en';
const tx=(tr,e)=>en()?e:tr;

/* --- depolama --- */
let dbP=null;
const openDb=()=>dbP||(dbP=new Promise((res,rej)=>{
 const q=indexedDB.open('porte.autosave',1);
 q.onupgradeneeded=()=>q.result.createObjectStore('s',{keyPath:'t'});
 q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);
}).catch(e=>{dbP=null;throw e}));
const run=async(mode,fn)=>{const db=await openDb();return new Promise((res,rej)=>{
 const tr=db.transaction('s',mode),out=fn(tr.objectStore('s'));
 tr.oncomplete=()=>res(out&&out.result);tr.onerror=tr.onabort=()=>rej(tr.error);
})};
const purge=()=>run('readwrite',s=>{s.delete(IDBKeyRange.upperBound(Date.now()-KEEP))});
const all=async()=>{await purge();return(await run('readonly',s=>s.getAll())).reverse()};

/* --- değişiklik algılama ve kayıt --- */
const content=()=>{commit();return JSON.stringify([layers,TS,KS,$('bpm').value,$('pieceTitle').value,$('composer').value])};
let last=content();

function snapshot(){
 const p=prompterState,keys=['bpm','countdownSeconds','lookAhead','restMode','audioEnabled','audioScope','metronomeEnabled','metronomeBpm','previewEnabled','size','display','wake','loopEnabled','loopStart','loopEnd','audioLatency'];
 return{t:Date.now(),name:($('nm').value||'').trim()||'Adsız parça',title:($('pieceTitle').value||'').trim(),composer:($('composer').value||'').trim(),
  ts:TS.slice(),ks:KS,bpm:+$('bpm').value,l:JSON.parse(JSON.stringify(layers)),prompter:Object.fromEntries(keys.map(k=>[k,p[k]]))};
}
async function flush(){
 if(VIEW.on)return; // toplulukta görüntülenen parça kullanıcının çalışması değil
 const now=content();if(now===last)return;
 const rec=snapshot(),before=last;last=now; // kopya, beklemeden ÖNCE alınır
 try{await run('readwrite',s=>{s.put(rec)});render_()}
 catch(e){last=before;note.textContent=tx('Oto-kayıt yapılamıyor: tarayıcı depolamaya izin vermiyor.','Autosave failed: the browser does not allow storage.')}
}

/* --- arayüz --- */
const box=document.createElement('details');box.style.marginTop='12px';
const head=document.createElement('summary');head.style.cssText='cursor:pointer;font-weight:600;min-height:32px';
const note=document.createElement('p');note.className='dn';note.style.minHeight='0';
const list=document.createElement('div');list.className='lst';list.style.cssText='max-height:320px;overflow-y:auto';
box.append(head,note,list);$('saveBar').appendChild(box);

const when=t=>{const d=new Date(t),loc=en()?'en-GB':'tr-TR';
 return(d.toDateString()===new Date().toDateString()?tx('Bugün','Today'):tx('Dün','Yesterday'))+' '+d.toLocaleTimeString(loc,{hour:'2-digit',minute:'2-digit'})};
const btn=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b};

async function render_(){
 let items=[];
 try{items=await all()}catch(e){}
 head.textContent=tx('Oto Kayıtlar','Autosaves')+' ('+items.length+')';
 note.textContent=tx('Değişiklik varsa 2 dakikada bir kaydedilir, 24 saat sonra silinir.','Saved every 2 minutes when there are changes, deleted after 24 hours.');
 list.textContent='';
 if(!box.open)return;
 items.forEach(r=>{const d=document.createElement('div');d.className='sv';
  const n=document.createElement('span');n.textContent=when(r.t)+', '+r.name;
  d.append(n,btn(tx('Aç','Open'),()=>openAuto(r)),btn(tx('Kaydet','Save'),()=>keepAuto(r)));list.appendChild(d)});
}

async function openAuto(r){
 if(playing)stopPlay();
 await flush(); // açmadan önce şu anki çalışmayı da sakla
 const id='auto-'+r.t;
 saved.push({...r,id});
 try{plainOpen(id)}finally{const i=saved.findIndex(x=>x.id===id);if(i>=0)saved.splice(i,1)}
 last=content();
}

// Kayıtlara ekler; aynı adlı kaydın üzerine yazmaz, saat ekleyerek yeni kayıt açar.
async function keepAuto(r){
 const taken=n=>saved.some(x=>!x.preset&&x.name===n);
 let name=r.name;
 if(taken(name)){const tag=when(r.t).split(' ').pop();let i=1;
  do{const s=' ('+tag+(i>1?' '+i:'')+')';name=r.name.slice(0,40-s.length)+s;i++}while(taken(name))}
 const id='s'+Date.now().toString(36),rec={...r,name,t:Date.now()};
 try{
  if(store)await store.doc(id).set(rec);
  else localStorage.setItem('porte.scores',JSON.stringify([{id,...rec},...saved.filter(x=>!x.preset)]));
  $('st').textContent=tx('“'+name+'” kayıtlara eklendi.','“'+name+'” added to saved scores.');
 }catch(e){$('st').textContent=tx('Kaydedilemedi: bu tarayıcıda kayıt kullanılamıyor.','Could not save in this browser.')}
 await loadList();
}

/* --- parça değişmeden hemen önce son hâli sakla --- */
const plainOpen=window.openSc;
window.openSc=id=>{flush();plainOpen(id);last=content()}; // kayıtlı parçayı açmak "değişiklik" sayılmaz
for(const fn of['loadLayers','confirmClear']){const f=window[fn];window[fn]=(...a)=>{flush();return f(...a)}}

box.addEventListener('toggle',render_);
$('langBtn')&&$('langBtn').addEventListener('click',()=>setTimeout(render_));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
setInterval(()=>{flush();purge().then(render_).catch(()=>{})},EVERY);
render_();
})();
