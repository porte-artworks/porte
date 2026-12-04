// Porte module: community.js
// Topluluk galerisi. PorteCloud (publish.js) üzerinden yayınlanan parçaları listeler, açar, kopyalar, siler.
// "Yalnızca görüntüle" bir arayüz kuralıdır: düzenleme, kaydetme ve dışa aktarma kapatılır; veri teknik olarak okunabilir kalır.

const VIEW={on:false,rec:null,stash:null};

// Yabancı veriyi temizler (loadFromHash ile aynı sınırlar).
function sanitizeScore(d){
 if(!d||!Array.isArray(d.l))throw new Error('Parça biçimi geçersiz.');
 const k=(v,lo,hi)=>Math.max(lo,Math.min(hi,Math.round(+v)||0));
 const cl=e=>{const o={d:k(e.d,-16,18),a:k(e.a,-1,1),u:+e.u};if(e.r)o.r=1;if(e.tie&&!e.r)o.tie=1;if(e.rs)o.rs=1;if(+e.vs>0)o.vs=k(e.vs,1,3);if(e.ve)o.ve=1;if(+e.tp>0)o.tp=k(e.tp,20,300);if(+e.re>1)o.re=k(e.re,2,16);
  if(Array.isArray(e.chord)&&!e.r)o.chord=e.chord.slice(0,8).map(n=>({d:k(n.d,-16,18),a:k(n.a,-1,1)}));return o};
 const ls=d.l.slice(0,5).map(l=>({ev:(Array.isArray(l.e)?l.e:[]).slice(0,2000).filter(e=>e&&[.25,.5,.75,1,1.5,2,3,4].includes(+e.u)).map(cl),clef:l.c==='F'?'F':'G',vol:l.vol==null?null:k(l.vol,0,150),voice:['piano','guitar'].includes(l.voice)?l.voice:null}));
 if(!ls.length||!ls.some(l=>l.ev.length))throw new Error('Parça boş.');
 return{ls,bpm:k(d.bpm,20,300)||100,ts:d.ts,ks:k(d.ks,-7,7)};
}

const comTxt=(s,n)=>String(s||'').slice(0,n);
function comLoad(r,title){
 const s=sanitizeScore(r);
 loadLayers(s.ls,s.bpm,title,s.ts,s.ks);
 $('pieceTitle').value=title;$('composer').value=comTxt(r.composer,80);
}
function comAsk(go){
 if(!VIEW.on&&hasNotes())ask('Bu işlem şu anki çalışmanın yerini alır. Kaydetmediysen önce Kaydet’e bas. Devam edilsin mi?',go);
 else go();
}

async function comOpen(){
 $('comDlg').hidden=false;const box=$('comList'),msg=$('comMsg');
 box.textContent='';msg.textContent='Yükleniyor…';
 try{
  const rows=await PorteCloud.list();
  msg.textContent=rows.length?'':'Henüz yayınlanmış parça yok.';
  rows.forEach(r=>{
   const row=document.createElement('div');row.className='com-row';
   const h=document.createElement('div');h.style.fontWeight='600';h.textContent=comTxt(r.title,80);
   const m=document.createElement('div');m.className='dn';m.style.minHeight='0';
   m.textContent=[comTxt(r.composer,80),new Date(r.t).toLocaleDateString(),r.mine?'Senin':'',r.allowCopy?'Kopyalanabilir':'Yalnızca görüntüle'].filter(Boolean).join(' · ');
   const bs=document.createElement('div');bs.className='dbtn';bs.style.marginTop='6px';
   const add=(t,f)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=f;bs.appendChild(b)};
   add('Aç',()=>comGet(r.id,'view'));
   if(r.allowCopy||r.mine)add('Kopyala',()=>comGet(r.id,'copy'));
   if(r.mine)add('Sil',()=>ask('Bu yayın herkesten kaldırılsın mı?',async()=>{try{await PorteCloud.remove(r.id);comOpen()}catch(e){msg.textContent=e.message||'Silinemedi.'}},1,comTxt(r.title,80)));
   row.append(h,m,bs);box.appendChild(row);
  });
 }catch(e){msg.textContent=(e&&e.message)||'Liste alınamadı.'}
}
function comClose(){$('comDlg').hidden=true}

async function comGet(id,mode){
 try{
  const r=await PorteCloud.get(id);sanitizeScore(r); // geçersizse burada düşer
  comAsk(()=>{
   if(!VIEW.on){commit();VIEW.stash={l:JSON.parse(JSON.stringify(layers)),ts:TS.slice(),ks:KS,bpm:+$('bpm').value,nm:$('nm').value,title:$('pieceTitle').value,composer:$('composer').value}}
   const title=comTxt(r.title,80)||'Adsız parça';
   comLoad(r,title);comClose();
   if(mode==='copy'){comEnd(true);$('nm').value=title;$('st').textContent='Kopya açıldı. Kaydet ile sakla.';return}
   VIEW.on=true;VIEW.rec={id,allowCopy:!!r.allowCopy,mine:!!r.mine};
   $('nm').value='';document.body.classList.add('vo');
   $('voTxt').textContent='Görüntüleme: '+title;$('voCopy').hidden=!(r.allowCopy||r.mine);$('voBar').hidden=false;
   $('st').textContent='“'+title+'” görüntüleniyor. Çalabilirsin.';
  });
 }catch(e){$('comMsg').textContent=(e&&e.message)||'Parça açılamadı.'}
}

// keep=true: yüklenen parça düzenlenebilir kopya olarak kalır; false: önceki çalışma geri gelir.
function comEnd(keep){
 const s=VIEW.stash;
 if(!keep&&s){loadLayers(JSON.parse(JSON.stringify(s.l)),s.bpm,s.title,s.ts,s.ks);$('nm').value=s.nm;$('pieceTitle').value=s.title;$('composer').value=s.composer}
 VIEW.on=false;VIEW.rec=null;VIEW.stash=null;document.body.classList.remove('vo');$('voBar').hidden=true;
}
function comInit(){
 const names=new Set(['saveSc','doSave']);
 document.querySelectorAll('[onclick]').forEach(b=>{const m=/^\s*(\w+)\(/.exec(b.getAttribute('onclick'));if(m&&/^(export\w*|share\w*|pubOpen|\w*[Aa]udio\w*|\w*[Mm]p3\w*|\w*[Ww]av\w*)$/.test(m[1]))names.add(m[1])});
 names.forEach(n=>{const f=window[n];if(typeof f!=='function')return;
  window[n]=function(...a){if(VIEW.on){$('st').textContent='Görüntüleme modunda bu işlem kapalı.';return}return f.apply(this,a)}});
 // Düzenleme kısayollarını kapat; çalma (boşluk), Esc, Tab ve form alanları serbest.
 addEventListener('keydown',e=>{
  if(!VIEW.on||(typeof prompterOpen!=='undefined'&&prompterOpen))return;
  if(['INPUT','SELECT','TEXTAREA','BUTTON'].includes(e.target&&e.target.tagName))return;
  if(e.key===' '||e.key==='Escape'||e.key==='Tab')return;
  e.stopImmediatePropagation();
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('comDlg').hidden)comClose()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',comInit);else comInit();
