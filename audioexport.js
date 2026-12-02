// Porte module: audioexport.js
// Partisyonu uygulamada duyulanla AYNI sentez ve ses zinciriyle (voice(), getBus(), katman ses/pan ayarları)
// OfflineAudioContext'te render eder; MP3 (lamejs) ya da WAV olarak indirir.
// Tüm kod bir IIFE içinde: diğer dosyalarla isim çakışması olmaz. Dışarıya yalnızca window.exportAudio açılır.
(function(){
 const SR=44100;            // örnekleme hızı
 const TAIL=2.5;            // son notadan sonra bırakılan sönüm payı (sn); sondaki sessizlik sonra kırpılır
 const WITH_METRONOME=false; // true yaparsan metronom seçiliyken tık sesleri de dosyaya yazılır
 const KBPS=192;            // MP3 bit hızı
 const LAME_URL='https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.min.js';
 let busy=false;

 const tick=()=>new Promise(r=>setTimeout(r,30));
 let sh=null; // ekrandaki durum/indirme kartı
 function say(m){if(sh)sh.msg(m);const s=document.getElementById('st');if(s)s.textContent=m}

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
  const row=document.createElement('div');row.style.cssText='display:flex;gap:8px;margin-top:12px;flex-wrap:wrap';
  const btn=(el,bg,fg)=>{el.style.cssText='display:inline-block;padding:10px 16px;border-radius:12px;border:0;font:600 15px system-ui,sans-serif;text-decoration:none;cursor:pointer;background:'+bg+';color:'+fg;return el};
  const dlA=btn(document.createElement('a'),'#2f5be7','#fff');dlA.textContent='İndir';dlA.hidden=true;
  const shB=btn(document.createElement('button'),dark?'#333':'#e8eaf0',dark?'#f2f2f2':'#111');shB.textContent='Paylaş';shB.hidden=true;
  const clB=btn(document.createElement('button'),dark?'#333':'#e8eaf0',dark?'#f2f2f2':'#111');clB.textContent='Kapat';
  row.appendChild(dlA);row.appendChild(shB);row.appendChild(clB);
  box.appendChild(m);box.appendChild(sub);box.appendChild(row);document.body.appendChild(box);
  const close=()=>{if(box._url)URL.revokeObjectURL(box._url);box.remove();if(sh===api)sh=null};
  clB.onclick=close;
  const api={
   msg(x){m.textContent=x},
   fail(x){m.textContent='Ses dosyası oluşturulamadı';sub.textContent=x},
   done(blob,name){
    const url=URL.createObjectURL(blob);box._url=url;
    m.textContent='Ses dosyası hazır';
    sub.textContent=name+' · '+(blob.size>=1048576?(blob.size/1048576).toFixed(1)+' MB':Math.max(1,Math.round(blob.size/1024))+' KB');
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
  return{q,end};
 }

 // Küresel ses durumunu OfflineAudioContext'e çevirip tüm notaları zamanlar, sonra durumu hemen geri yükler.
 // (Render, düğümler oluşturulduktan sonra bağımsız ilerler; canlı çalmayla çakışma olmaz.)
 function schedule(){
  const {q,end}=plan();
  const oc=new OfflineAudioContext(2,Math.ceil((end+TAIL)*SR),SR);
  oc.resume=()=>Promise.resolve(); // beep() askıdaki bağlam için resume() çağırır; çevrimdışı bağlamda gerekmez
  const sv={ctx,bus,outNode,mNode,lgs,noiseBuf,waves:Object.assign({},waves),ks:Object.assign({},ksCache)};
  try{
   ctx=oc;bus=null;noiseBuf=null;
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

 // Sondaki sessizliği kırpar (0.15 sn pay bırakır).
 function trimEnd(l,r){
  let n=l.length;
  while(n>0&&Math.abs(l[n-1])<1e-4&&Math.abs(r[n-1])<1e-4)n--;
  n=Math.min(l.length,n+Math.round(SR*.15));
  return[l.subarray(0,n),r.subarray(0,n)];
 }

 function toInt16(f){
  const o=new Int16Array(f.length);
  for(let i=0;i<f.length;i++){const s=Math.max(-1,Math.min(1,f[i]));o[i]=s<0?s*32768:s*32767}
  return o;
 }

 function wavBlob(l,r,sr){
  const n=l.length,buf=new ArrayBuffer(44+n*4),v=new DataView(buf);
  const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+n*4,true);w(8,'WAVE');w(12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);
  v.setUint32(24,sr,true);v.setUint32(28,sr*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);
  w(36,'data');v.setUint32(40,n*4,true);
  const a=toInt16(l),b=toInt16(r);let o=44;
  for(let i=0;i<n;i++){v.setInt16(o,a[i],true);v.setInt16(o+2,b[i],true);o+=4}
  return new Blob([buf],{type:'audio/wav'});
 }

 async function mp3Blob(l,r,sr){
  const enc=new lamejs.Mp3Encoder(2,sr,KBPS),a=toInt16(l),b=toInt16(r),parts=[],B=1152;
  let t0=performance.now();
  for(let i=0;i<a.length;i+=B){
   const m=enc.encodeBuffer(a.subarray(i,i+B),b.subarray(i,i+B));
   if(m.length)parts.push(new Int8Array(m));
   if(performance.now()-t0>30){say('MP3 kodlanıyor… %'+Math.round(i/a.length*100));await new Promise(res=>setTimeout(res,0));t0=performance.now()}
  }
  const f=enc.flush();if(f.length)parts.push(new Int8Array(f));
  return new Blob(parts,{type:'audio/mpeg'});
 }

 // fmt: 'mp3' (varsayılan) ya da 'wav'. MP3 kodlayıcı yüklenemezse otomatik WAV'a döner.
 async function exportAudio(fmt){
  if(busy)return;
  if(!hasNotes()){alert('Dışa aktarılacak nota yok.');return}
  if(!window.OfflineAudioContext&&!window.webkitOfflineAudioContext){alert('Bu tarayıcı ses dışa aktarmayı desteklemiyor.');return}
  if(playing)stopPlay();
  busy=true;
  const btn=document.getElementById('expAudio');
  if(btn)btn.disabled=true;
  sh=sheet();
  try{
   say('Ses hazırlanıyor…');await tick();
   const oc=schedule();
   const buf=await oc.startRendering();
   const [l,r]=trimEnd(buf.getChannelData(0),buf.getChannelData(1));
   let blob=null,ext='mp3';
   if(fmt!=='wav'){
    try{say('MP3 kodlanıyor…');await loadLame();blob=await mp3Blob(l,r,buf.sampleRate)}
    catch(e){blob=null}
   }
   if(!blob){
    blob=wavBlob(l,r,buf.sampleRate);ext='wav';
    if(fmt!=='wav')alert('MP3 kodlayıcı yüklenemedi (internet gerekli). WAV olarak indirildi.');
   }
   sh.done(blob,'porte.'+ext);
  }catch(e){
   console.error(e);
   if(sh)sh.fail(String(e&&e.message||e));
  }finally{
   const s=document.getElementById('st');if(s)s.textContent='';
   busy=false;
   if(btn)btn.disabled=false;
  }
 }

 window.exportAudio=exportAudio;
})();
