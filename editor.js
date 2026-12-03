// Porte module: ui/editor.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function info(){
 $('st').textContent=sel.size?sel.size+' nota seçili.':(inp==='sol'?'Do, Re, Mi tuşlarına bas. Notaya dokun: düzenle.':'Notaya dokun: düzenle. Boşluğa dokun: ekle.');
 updateEditUI();
}
function updateEditUI(){
 const ed=$('ed');if(!ed)return;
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
function insHere(){const ids=selIdx();if(!ids.length){$('st').textContent='Önce hangi notanın arkasına ekleneceğini seç.';return}cur=ids[ids.length-1]+1;sel.clear();inp='staff';ui();render();$('st').textContent='Yeni notalar kesikli çizgiye eklenir.'}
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
function mkRec(name){commit();return {name,title:($('pieceTitle').value||'').trim(),composer:($('composer').value||'').trim(),ts:TS.slice(),ks:KS,bpm:+$('bpm').value,l:JSON.parse(JSON.stringify(layers)),t:Date.now(),prompter:{bpm:prompterState.bpm,countdownSeconds:prompterState.countdownSeconds,lookAhead:prompterState.lookAhead,restMode:prompterState.restMode,audioEnabled:prompterState.audioEnabled,audioScope:prompterState.audioScope,metronomeEnabled:prompterState.metronomeEnabled,metronomeBpm:prompterState.metronomeBpm,previewEnabled:prompterState.previewEnabled,size:prompterState.size,display:prompterState.display,wake:prompterState.wake,loopEnabled:prompterState.loopEnabled,loopStart:prompterState.loopStart,loopEnd:prompterState.loopEnd,audioLatency:prompterState.audioLatency}}}
async function doSave(name,id){
 const rec=mkRec(name);
 try{
  if(store)await store.doc(id).set(rec);
  else localStorage.setItem('porte.scores',JSON.stringify([{id,...rec},...saved.filter(x=>x.id!==id&&!x.preset)]));
  $('st').textContent='“'+name+'” kaydedildi.';
 }catch(e){$('st').textContent='Kaydedilemedi: bu tarayıcıda kayıt kullanılamıyor.'}
 loadList();
}
function openSc(id){const r=saved.find(x=>x.id===id);if(r)openRec(r)}
function openRec(r){snap();prompterState.pausedBeat=0;prompterState.startBeat=0;prompterState.loopEnabled=false;prompterState.loopStart=0;prompterState.loopEnd=0;if(r.prompter)Object.assign(prompterState,r.prompter);prompterState.pausedBeat=0;prompterState.startBeat=0;TS=tsOk(r.ts)?r.ts.map(Number):[4,4];tsUI();setKS(r.ks);ksUI();layers=ensureLayers(JSON.parse(JSON.stringify(r.l||[{ev:r.ev||[],clef:'G'},{ev:[],clef:'F'}])));if(r.preset)layers.forEach(l=>l.voice='piano');L=0;ev=layers[0].ev;layerUI();hmSync();$('bpm').value=r.bpm||100;$('bv').textContent=$('bpm').value;$('nm').value=r.name;$('pieceTitle').value=r.title||'';$('composer').value=r.composer||'';sel.clear();cur=null;render();$('st').textContent='“'+r.name+'” açıldı.'}
async function delSc(id){try{if(store)await store.doc(id).delete();else localStorage.setItem('porte.scores',JSON.stringify(saved.filter(x=>x.id!==id&&!x.preset)))}catch(e){}loadList()}
function showList(){
 const box=$('lst');box.innerHTML='';
 if(!saved.length){box.textContent='Kayıtlı parça yok.';return}
 saved.forEach(r=>{const d=document.createElement('div');d.className='sv';const n=document.createElement('span');n.textContent=r.name;
  const a=document.createElement('button');a.textContent='Aç';a.onclick=()=>openSc(r.id);
  const x=document.createElement('button');x.textContent='Sil';x.onclick=()=>ask('Bu partisyonu silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.',()=>delSc(r.id),2,r.name);
  d.append(n,a);if(!r.preset)d.append(x);box.appendChild(d)});
}
async function shareLink(){
 try{
  if(!hasNotes()){$('st').textContent='Bağlantı için önce nota ekle.';return}
  const data={v:1,ts:TS.slice(),ks:KS,b:+$('bpm').value,t:$('nm').value,l:layers.map(l=>({c:l.clef,e:l.ev,vol:l.vol,voice:l.voice}))},raw=new TextEncoder().encode(JSON.stringify(data));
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
  const ls=d.l.slice(0,5).map(l=>({ev:(Array.isArray(l.e)?l.e:[]).slice(0,2000).filter(e=>e&&[.25,.5,.75,1,1.5,2,3,4].includes(+e.u)).map(cl),clef:l.c==='F'?'F':'G',vol:l.vol==null?null:k(l.vol,0,150),voice:['piano','guitar'].includes(l.voice)?l.voice:null}));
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
