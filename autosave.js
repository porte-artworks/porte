// Porte module: ui/autosave.js
// Otomatik kayıt: her 2 dakikada bir (değişiklik varsa) partisyonu tarayıcıya kaydeder, 24 saat sonra siler.
// Kayıtlar 'porte.autosaves' anahtarında tutulur; ana "Kayıtlar" listesinden bağımsızdır.
// Tüm kod bir IIFE içinde: diğer dosyalarla isim çakışması olmaz. Dışarıya yalnızca window.porteAutosave açılır.
(function(){
 const KEY='porte.autosaves',EVERY=120000,KEEP=864e5,MAXN=720;
 let baseH=null;

 const hash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return(h>>>0).toString(36)+'.'+s.length.toString(36)};
 const read=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a.filter(x=>x&&x.rec&&x.t):[]}catch(e){return[]}};
 // Yeniden eskiye sıralı; 24 saati geçenleri ve üst sınırı aşanları atar.
 const prune=a=>a.filter(x=>Date.now()-x.t<KEEP).sort((p,q)=>q.t-p.t).slice(0,MAXN);
 // Kota dolarsa en eski kayıtları atıp tekrar dener.
 function write(a){
  a=a.slice();
  for(;;){
   try{localStorage.setItem(KEY,JSON.stringify(a));return true}
   catch(e){if(a.length<=1)return false;a.length=Math.max(1,Math.floor(a.length*.8))}
  }
 }
 const pad=n=>String(n).padStart(2,'0');
 function label(t){
  const d=new Date(t),n=new Date(),y=new Date(n.getFullYear(),n.getMonth(),n.getDate()-1),
   day=d.toDateString()===n.toDateString()?'Bugün':d.toDateString()===y.toDateString()?'Dün':pad(d.getDate())+'.'+pad(d.getMonth()+1);
  return day+' '+pad(d.getHours())+':'+pad(d.getMinutes());
 }
 const nameNow=()=>($('nm').value||'').trim()||'Adsız parça';
 const sig=rec=>hash(JSON.stringify({...rec,t:0}));

 function count(a){const n=$('autoN');if(n)n.textContent=a.length?'('+a.length+')':''}

 function render(){
  const a=prune(read());count(a);
  const box=$('autoLst'),det=$('autoBox');
  if(!box||(det&&!det.open))return;
  box.innerHTML='';
  if(!a.length){box.textContent='Henüz oto kayıt yok.';return}
  a.forEach(x=>{
   const d=document.createElement('div');d.className='sv';
   const n=document.createElement('span'),sm=document.createElement('small');
   n.textContent=x.rec.name||'Adsız parça';sm.textContent=' · '+label(x.t);n.appendChild(sm);
   const o=document.createElement('button');o.textContent='Aç';o.onclick=()=>openAuto(x.id);
   const m=document.createElement('button');m.textContent='Kayıtlara ekle';m.onclick=()=>toMain(x.id);
   d.append(n,o,m);box.appendChild(d);
  });
 }

 function tick(){
  try{
   let a=read();const b=prune(a);
   if(b.length!==a.length){write(b);a=b}else a=b;
   if(hasNotes()){
    const rec=mkRec(nameNow()),h=sig(rec);
    if(h!==baseH&&!(a[0]&&a[0].h===h)){
     a.unshift({id:'a'+rec.t.toString(36),t:rec.t,h,rec});
     write(a);
    }
   }
   render();
  }catch(e){console.error('autosave',e)}
 }

 function openAuto(id){
  if(playing)stopPlay();
  const x=read().find(y=>y.id===id);
  if(!x){$('st').textContent='Bu oto kayıt artık yok.';render();return}
  openRec(JSON.parse(JSON.stringify(x.rec)));
  $('st').textContent='Oto kayıt açıldı: “'+(x.rec.name||'Adsız parça')+'” ('+label(x.t)+')';
 }

 // Oto kaydı ana kayıt listesine (Kayıtlar) yeni bir partisyon olarak kopyalar.
 async function toMain(id){
  const x=read().find(y=>y.id===id);
  if(!x){$('st').textContent='Bu oto kayıt artık yok.';render();return}
  const d=new Date(x.t),suf=' (oto '+pad(d.getHours())+':'+pad(d.getMinutes())+')',
   base=String(x.rec.name||'Adsız parça').slice(0,40-suf.length);
  let name=base+suf,k=2;
  while(saved.some(s=>s.name===name&&!s.preset))name=base.slice(0,40-suf.length-3)+suf+' '+(k++);
  const sid='s'+Date.now().toString(36),rec={...JSON.parse(JSON.stringify(x.rec)),name,t:Date.now()};
  try{
   if(store)await store.doc(sid).set(rec);
   else localStorage.setItem('porte.scores',JSON.stringify([{id:sid,...rec},...saved.filter(s=>s.id!==sid&&!s.preset)]));
   $('st').textContent='“'+name+'” kayıtlara eklendi.';
  }catch(e){$('st').textContent='Eklenemedi: bu tarayıcıda kayıt kullanılamıyor.'}
  loadList();
 }

 try{baseH=sig(mkRec(nameNow()))}catch(e){} // açılıştaki (dokunulmamış) hâl kaydedilmez
 const det=$('autoBox');if(det)det.addEventListener('toggle',render);
 setInterval(tick,EVERY);
 // Mobilde arka plandaki sekmede zamanlayıcı durabilir: sekme gizlenirken de bir kez kaydet.
 document.addEventListener('visibilitychange',()=>{if(document.hidden)tick()});
 window.addEventListener('pagehide',tick);
 tick();
 window.porteAutosave={tick,render,read};
})();
