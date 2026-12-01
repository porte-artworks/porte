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
  const d=[...vl(0),0xC0+k,({flute:73,bassflute:73,piano:0,guitar:25,bass:33,stylophone:80})[voiceProfileForLayer(k)]??0];let last=0;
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
 const pr=vch>=0?progs[vch]:null,voice=pr==null?null:pr<=7?'piano':(pr>=24&&pr<=31)?'guitar':(pr>=72&&pr<=79)?'flute':null;
 return{voice,ppq:div||480,ts:tsm,ks:ksm,bpm:tempo?60000000/tempo:100,tempos:tmps.filter(x=>x.tv>0).map(x=>({tick:x.tick,bpm:60000000/x.tv})),notes:notes.map(n=>({pitch:n.pitch,ch:n.ch,t:n.t,d:Math.max(0,n.tick-n.t)}))}}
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
 if(m.voice)layers[0].voice=m.voice;
 L=0;ev=layers[0].ev;sel.clear();cur=null;
 const bpm=Math.max(20,Math.min(300,Math.round(m.bpm)));
 $('bpm').value=bpm;$('bv').textContent=bpm;
 $('nm').value=file.name.replace(/\.[^.]+$/,'').slice(0,40);
 layerUI();try{hmSync()}catch(e){}render();
 $('st').textContent=`MIDI yüklendi — ${evs.map((a,i)=>'Katman '+(i+1)+': '+a.length).join(', ')} olay, atlanan nota: ${skipped}`+(byCh?', kanal → katman eşlemesi':'')+(cut?`, kırpılan olay: ${cut}`:'')+(ntp?`, tempo değişimi: ${ntp}`:'')+(ntpCut?` (${ntpCut} değişim atlandı)`:'')+(Math.round(m.bpm)!==bpm?` (tempo ${Math.round(m.bpm)} → ${bpm})`:'')+(m.voice?', ses: '+({flute:'Flüt',piano:'Piyano',guitar:'Gitar'})[m.voice]:'')+'.'}
