// Porte module: publish.js
// Yayınlama katmanı. Arka uç (Supabase vb.) bir "adapter" olarak takılır; arayüz yalnızca PorteCloud'u bilir.
// Adapter arayüzü: { name, publish(rec)->{id}, list()->[meta], get(id)->rec, remove(id) }
// Adapter takılı değilse "Yayınla" düğmesi gizli kalır. Test için: adres sonuna ?cloud=demo ekle.

const PorteCloud=(()=>{
 let A=null;
 const MAX_BYTES=200*1024;
 const need=()=>{if(!A)throw new Error('Yayınlama şu an kullanılamıyor.');return A};

 // Yalnızca arayüzü denemek için: kayıtlar bu tarayıcıda kalır, kimseyle paylaşılmaz.
 const KEY='porte.cloudDemo';
 const rd=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch(e){return[]}};
 const wr=a=>{try{localStorage.setItem(KEY,JSON.stringify(a))}catch(e){throw new Error('Demo kaydı yazılamadı.')}};
 const demo={
  name:'demo',
  async publish(rec){const id='d'+Date.now().toString(36);wr([{id,t:Date.now(),author:'Sen (demo)',...rec},...rd()]);return{id}},
  async list(){return rd().map(({l,...meta})=>meta)},
  async get(id){const r=rd().find(x=>x.id===id);if(!r)throw new Error('Parça bulunamadı.');return r},
  async remove(id){wr(rd().filter(x=>x.id!==id))}
 };

 // Uygulama durumundan yayınlanacak kaydı üretir (shareLink ile aynı parça biçimi, v:1).
 function buildRecord({title,composer,allowCopy}){
  if(!hasNotes())throw new Error('Yayınlamak için önce nota ekle.');
  const rec={v:1,title:String(title||'').trim().slice(0,80)||'Adsız parça',composer:String(composer||'').trim().slice(0,80),
   allowCopy:!!allowCopy,ts:TS.slice(),ks:KS,bpm:+$('bpm').value,
   l:layers.map(l=>({c:l.clef,e:l.ev,vol:l.vol,voice:l.voice}))};
  if(new TextEncoder().encode(JSON.stringify(rec)).length>MAX_BYTES)throw new Error('Parça çok büyük; yayınlanamaz.');
  return rec;
 }

 return{
  demo,
  use(a){A=a},
  available:()=>!!A,
  buildRecord,
  publish:opts=>Promise.resolve().then(()=>need().publish(buildRecord(opts))),
  list:()=>Promise.resolve().then(()=>need().list()),
  get:id=>Promise.resolve().then(()=>need().get(id)),
  remove:id=>Promise.resolve().then(()=>need().remove(id)),
  signedIn:()=>A&&A.signedIn?A.signedIn():true,
  signIn:email=>Promise.resolve().then(()=>{if(!A||!A.signIn)throw new Error('Giriş desteklenmiyor.');return A.signIn(email)})
 };
})();

/* --- Yayınlama penceresi --- */
function pubOpen(){
 if(!PorteCloud.available())return;
 if(!hasNotes()){$('st').textContent='Yayınlamak için önce nota ekle.';return}
 $('pubTitle').value=($('pieceTitle').value||$('nm').value||'').trim();
 $('pubComposer').value=($('composer').value||'').trim();
 document.querySelector('input[name="pubPerm"][value="view"]').checked=true;
 $('pubMsg').textContent='';$('pubOk').disabled=false;$('pubAuth').hidden=PorteCloud.signedIn();
 $('pubDlg').hidden=false;$('pubTitle').focus();
}
function pubClose(){$('pubDlg').hidden=true}
async function pubGo(){
 const b=$('pubOk');b.disabled=true;$('pubMsg').textContent='Yayınlanıyor…';
 try{
  const rec=await PorteCloud.publish({title:$('pubTitle').value,composer:$('pubComposer').value,
   allowCopy:document.querySelector('input[name="pubPerm"]:checked').value==='copy'});
  pubClose();$('st').textContent='“'+rec.title+'” yayınlandı.';
 }catch(e){$('pubMsg').textContent=(e&&e.message)||'Yayınlanamadı.';if(e&&e.code==='auth')$('pubAuth').hidden=false;b.disabled=false}
}
async function pubSendLink(){
 const m=$('pubEmail').value.trim();
 if(!/^\S+@\S+\.\S+$/.test(m)){$('pubMsg').textContent='Geçerli bir e-posta yaz.';return}
 $('pubSend').disabled=true;
 try{await PorteCloud.signIn(m);$('pubMsg').textContent='Bağlantı gönderildi. E-postandaki bağlantıya dokun.'}
 catch(e){$('pubMsg').textContent=(e&&e.message)||'Gönderilemedi.'}
 $('pubSend').disabled=false;
}

// Adapter takıldıktan sonra çağır: düğmeyi gösterir/gizler.
function pubInit(){
 const b=document.getElementById('pubBtn');if(b)b.hidden=!PorteCloud.available();
 const c=document.getElementById('comBtn');if(c)c.hidden=!PorteCloud.available();
}
(function(){
 if(/[?&]cloud=demo\b/.test(location.search))PorteCloud.use(PorteCloud.demo);
 const go=()=>{pubInit();document.addEventListener('keydown',e=>{const d=$('pubDlg');if(e.key==='Escape'&&d&&!d.hidden)pubClose()})};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
