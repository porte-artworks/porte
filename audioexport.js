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
