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
