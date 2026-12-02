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
function violin(m,len,t,vel,dest){
 // KEMAN (prototip) — yaylı çalgı karakteri:
 //  • iki hafif detune testere dalgası (±5 sent): tek çizgi yerine zengin, "canlı" yay sesi
 //  • gövde rezonansları (peaking filtreler) + parlaklığı yay atağında açılan low-pass
 //  • yumuşak yay atağı, atakta hafif perde kayması (notaya aşağıdan girer) ve kısa yay hışırtısı
 //  • gecikmeli vibrato: nota oturduktan sonra giriyor (~±15 sent, 5-6 Hz)
 const f=freq(m);
 const lowComp=Math.min(1.5,Math.max(1,Math.pow(220/Math.max(110,f),.35)));
 const pk=Math.min(.5,.5*vel*.17*lowComp);
 const att=Math.min(.09,Math.max(.03,len*.3)),rel=.09,end=t+len+rel*8;
 const out=ctx.createGain(),lp=ctx.createBiquadFilter(),mix=ctx.createGain();
 const o1=ctx.createOscillator(),o2=ctx.createOscillator();
 o1.type=o2.type='sawtooth';o1.detune.value=-5;o2.detune.value=5;
 [o1,o2].forEach(o=>{ // atakta hafif aşağıdan giriş
  o.frequency.setValueAtTime(f*.988,t);
  o.frequency.exponentialRampToValueAtTime(f,t+.045);
 });
 mix.gain.value=.5;o1.connect(mix);o2.connect(mix);
 const cut=Math.min(9000,f*5+1400+vel*1800);
 lp.type='lowpass';lp.Q.value=.6;
 lp.frequency.setValueAtTime(cut*.45,t);
 lp.frequency.linearRampToValueAtTime(cut,t+att+.06);
 mix.connect(lp);
 let last=lp;
 [[300,2.5,3],[550,2,2.5],[2900,1.1,5]].forEach(([fr,q,g])=>{ // hava/ahşap rezonansı + köprü tepesi
  const b=ctx.createBiquadFilter();b.type='peaking';b.frequency.value=fr;b.Q.value=q;b.gain.value=g;
  last.connect(b);last=b;
 });
 out.gain.setValueAtTime(0,t);
 out.gain.linearRampToValueAtTime(pk,t+att);
 out.gain.setTargetAtTime(pk*.9,t+att,.25);
 out.gain.setTargetAtTime(0,t+len,rel);
 last.connect(out);out.connect(dest);
 o1.start(t);o2.start(t);o1.stop(end);o2.stop(end);
 if(len>.3){ // gecikmeli vibrato
  const lfo=ctx.createOscillator(),lg=ctx.createGain();
  lfo.frequency.value=5.2+Math.random()*.7;
  lg.gain.setValueAtTime(0,t);lg.gain.setValueAtTime(0,t+.18);
  lg.gain.linearRampToValueAtTime(f*.0085,t+.55);
  lfo.connect(lg);lg.connect(o1.frequency);lg.connect(o2.frequency);lfo.start(t);lfo.stop(end);
 }
 { // yay hışırtısı: atakta çok kısa, bant geçiren gürültü
  const ns=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),ng=ctx.createGain();
  ns.buffer=getNoise();bp.type='bandpass';bp.frequency.value=Math.min(5000,f*3);bp.Q.value=1;
  ng.gain.value=.06*vel;ns.connect(bp);bp.connect(ng);ng.connect(dest);ns.start(t);
 }
}
function voice(m,len,t,vel,dest,prof,cs){
 // cs: aynı anda çalan nota sayısı. Gitar akorunda her sesin payı 1/√cs: toplam seviye sabit kalır, bus sıkıştırıcısı pompalamaz.
 if(prof==='guitar'||prof==='bass')return pluck(m,len,t,prof==='guitar'&&cs>1?vel/Math.sqrt(cs):vel,dest,prof==='bass');
 if(prof==='bassflute')return bassFlute(m,len,t,vel,dest);
 if(prof==='stylophone')return stylophone(m,len,t,cs>1?vel/Math.sqrt(cs):vel,dest);
 if(prof==='violin')return violin(m,len,t,cs>1?vel/Math.sqrt(cs):vel,dest);
 const pn=prof==='piano',f=freq(m);
 if(pn){
  // Pes piyano notalarında telefon/hoparlörlerin düşük frekans hassasiyetini
  // dengelemek için yalnızca genlik telafisi uygula; perde ve harmonik yapı değişmez.
  const lowComp=Math.min(1.9,Math.max(1,Math.pow(220/Math.max(55,f),.5)));
  const pk=Math.min(.92,.5*vel*lowComp),tau=Math.max(.18,1-f/1800),att=.006,sus=.22,rel=.1,end=t+len+rel*8;
  const out=ctx.createGain(),o=ctx.createOscillator();
  out.gain.setValueAtTime(0,t);
  out.gain.linearRampToValueAtTime(pk,t+att);
  out.gain.setTargetAtTime(pk*sus,t+att,tau);
  out.gain.setTargetAtTime(0,t+len,rel);
  o.setPeriodicWave(getWave('piano'));o.frequency.value=f;
  o.connect(out);out.connect(dest);o.start(t);o.stop(end);
  return;
 }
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
function voiceProfileForLayer(k){
 const layer=layers[k];
 // Fa anahtarlı ikinci katman: ayrı bir bas enstrümanı değil,
 // aynı piyano tınısı; peslik yalnızca notanın MIDI frekansından gelir.
 if(k===1&&layer?.clef==='F'){const v=layers[0]?.voice;return v==='guitar'?'bass':v==='piano'?'piano':v==='stylophone'?'stylophone':v==='violin'?'violin':'bassflute'} // flüt melodisinde bas katman: bas flüt (piyano değil)
 return layer?.voice||(k===1?layers[0]?.voice:null)||'flute';
}
function beep(m,len,w=0,k,cs){
 const dest=(k!=null&&lgs[k])||outNode||getBus();
 if(ctx.state==='suspended')ctx.resume();
 const index=k==null?L:k;
 voice(m,len,ctx.currentTime+w,k==null?(layers[L].vol??100)/100:1,dest,voiceProfileForLayer(index),cs);
}
// Bir olayın seslerini çalma kuyruğuna ekler. Gitar akorunda: alttan üste hafif strum + akor kazancı (cs).
function queueNotes(q,e,k,w,d){
 const ms=midis(e),gt=ms.length>1&&voiceProfileForLayer(k)==='guitar',srt=gt?ms.slice().sort((a,b)=>a-b):ms;
 srt.forEach((m,j)=>{const off=gt?j*GUITAR_STRUM:0;q.push({w:w+off,m,l:Math.max(.05,d*.95-off),k,cs:ms.length})});
}
// Editörde/önizlemede bir olayın tüm seslerini çalar (aynı kural).
function previewNotes(e,len){
 const ms=midis(e),gt=ms.length>1&&voiceProfileForLayer(L)==='guitar',srt=gt?ms.slice().sort((a,b)=>a-b):ms;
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
async function play(st,T){
 if(ksBusy){ksCancel=true;return}
 if(playing){stopPlay();return}
 commit();
 if(!layers.some(l=>l.ev.length))return;
 ctx=ctx||mkCtx();
 if(ctx.state==='suspended')await ctx.resume();
 getBus();
 const spb=60/+$('bpm').value,tm=mkTM(+$('bpm').value,1),tls=layers.map(l=>timeline(l.ev));
 {const gm=[];tls.forEach((tl,k)=>{if(voiceProfileForLayer(k)==='guitar')tl.forEach(x=>{if(!x.e.r)gm.push(...midis(x.e))})});
  if(ksMissing(gm)>2){
   ksBusy=true;ksCancel=false;const b0=$('play').textContent;$('play').textContent='Hazırlanıyor…';
   let ok=false;try{ok=await ksWarm(gm,{budget:12,cancel:()=>ksCancel,onProg:(i,n)=>{$('st').textContent='Gitar sesi hazırlanıyor… '+i+'/'+n}})}finally{ksBusy=false;$('play').textContent=b0==='Hazırlanıyor…'?'Çal':b0}
   if(/^Gitar sesi/.test($('st').textContent))$('st').textContent='';
   if(!ok){ksCancel=false;return}
  }}
 const f=st?tls[L].find(x=>x.i===st):null,T0=T!=null?T:f?f.t:0;pSpb=spb;pTM=tm;pB=T0;pS=ctx.currentTime;
 playing=true;$('play').textContent='Durdur';pmIco();
 outNode=ctx.createGain();outNode.connect(getBus());mNode=ctx.createGain();mNode.connect(getDry());
 const both=!!ctx.createStereoPanner&&layers.every(l=>l.ev.length);
 lgs=layers.map((l,k)=>{const g=ctx.createGain();g.gain.value=(l.vol??100)/100;if(both){const pn=ctx.createStereoPanner();pn.pan.value=k?.18:-.18;g.connect(pn);pn.connect(outNode)}else g.connect(outNode);return g});
 let end=0;
 const q=[];
 tls.forEach((tl,k)=>tl.forEach(x=>{
  if(x.t<T0-1e-9)return;
  const s0=tm.sec(x.t),d=tm.sec(x.t+x.e.u)-s0,w=s0-tm.sec(T0);end=Math.max(end,w+d);
  if(!x.e.r)queueNotes(q,x.e,k,w,d);
  timers.push(setTimeout(()=>{if(playing){if(k===L)hot=x.i;else hotG=x.i;paintHot();follow()}},w*1000+(Number(prompterState.audioLatency)||0)));
 }));
 if($('metroOn').checked){
  const bpm=Math.max(20,Math.min(300,Number($('metroBpm').value)||120)),step=60/bpm;
  for(let w=0;w<=end+1e-6;w+=step)q.push({w,click:true});
 }
 q.sort((a,b)=>a.w-b.w);let qi=0;
 const pump=()=>{if(!playing)return;const el=ctx.currentTime-pS;while(qi<q.length&&q[qi].w<=el+.8){const n=q[qi++];if(n.w<el-.08)continue;if(n.click)metroClick(Math.max(0,n.w-el));else beep(n.m,n.l,Math.max(0,n.w-el),n.k,n.cs)}};
 pump();timers.push(setInterval(pump,150));
 timers.push(setTimeout(endPlay,end*1000+450));
}
function stopPlay(){timers.forEach(clearTimeout);timers=[];const o=outNode,m=mNode;try{if(o&&ctx){o.gain.cancelScheduledValues(ctx.currentTime);o.gain.setTargetAtTime(0,ctx.currentTime,.015)}}catch(e){}setTimeout(()=>{try{o&&o.disconnect()}catch(e){}try{m&&m.disconnect()}catch(e){}},220);outNode=null;mNode=null;playing=false;hot=-1;hotG=-1;$('play').textContent='Çal';pmIco();render()}
function totB(){return Math.max(0,...layers.map(l=>{const t=timeline(l.ev),x=t[t.length-1];return x?x.t+x.e.u:0}))}
function endPlay(){stopPlay();pPos=0;if(pmOn){hotAt(0);ctl(true)}}
function hotAt(p){hot=-1;hotG=-1;layers.forEach((l,k)=>{const x=timeline(l.ev).find(x=>p>=x.t-1e-9&&p<x.t+x.e.u-1e-9);if(x){if(k===L)hot=x.i;else if(k===(L+1)%layers.length)hotG=x.i}});render();follow()}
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
function exitPM(){if(playing)stopPlay();clearTimeout(ctlT);pmOn=false;svg=msv;$('pm').hidden=true;$('pw').style.paddingBottom='';SYSH=130;document.body.style.overflow='';hot=-1;hotG=-1;render()}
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
