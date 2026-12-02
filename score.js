// Porte core state and bootstrap. Other feature functions are loaded before this file.


let TS=[4,4];const TSL=[[2,2],[3,2],[4,2],[1,4],[2,4],[3,4],[4,4],[5,4],[6,4],[7,4],[2,8],[3,8],[4,8],[5,8],[6,8],[7,8],[9,8],[10,8],[11,8],[12,8],[15,8]],MB=()=>TS[0]*4/TS[1],tsOk=t=>Array.isArray(t)&&TSL.some(x=>x[0]===+t[0]&&x[1]===+t[1]),tsTxt=t=>t[0]+'/'+t[1];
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
let dur=1,acc=0,rest=false,hot=-1,playing=false,ctx=null,inp='staff',oct=4,sel=new Set(),clip=[],hist=[],pos=[],cur=null,store=null,saved=[],layers=[{ev:ev,clef:'G'},{ev:dfBass,clef:'F'},{ev:[],clef:'G'},{ev:[],clef:'G'},{ev:[],clef:'G'}],L=0,redo=[],timers=[],outNode=null,ghostOn=false,namesOn=false,lgs=[],hotG=-1,multiSelect=false,chordMode=false;
const $=id=>document.getElementById(id),msv=$('sc'),psv=$('psv'),NS='http://www.w3.org/2000/svg';let svg=msv,pmOn=false,pPos=0,pS=0,pB=0,pSpb=.6,pTM=null,ctlT=0;
const midiPitch=(d,a=0)=>12*(4+Math.floor(d/7)+1)+SEMI[((d%7)+7)%7]+a;
const midi=e=>midiPitch(e.d,e.a||0);
const pitches=e=>e.r?[]:[{d:e.d,a:e.a||0},...(Array.isArray(e.chord)?e.chord:[])];
const midis=e=>pitches(e).map(n=>midiPitch(n.d,n.a||0));
const freq=m=>440*Math.pow(2,(m-69)/12);


let noteG=[],ghostG=[],lastHot=null,lastGh=null;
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




const HARMONICS={flute:[1,.22,.09,.035,.012,.004],piano:[1,.62,.42,.30,.20,.13,.08,.05,.03],bass:[.7,1,.9,.6,.4,.25,.15,.08],bassflute:[1,.30,.08,.03,.012]},waves={};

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
$('hmSlider').addEventListener('input',e=>{prompterState.audioLatency=Number(e.target.value)||0;$('hmVal').textContent=prompterState.audioLatency+' ms'});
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
$('play').onclick=()=>play(0);
$('undo').onclick=()=>{if(!playing&&hist.length){redo.push(stateStr());restore(hist.pop());layerUI();render();$('st').textContent='Geri alındı.'}};
$('redo').onclick=()=>{if(!playing&&redo.length){hist.push(stateStr());restore(redo.pop());layerUI();render();$('st').textContent='İleri alındı.'}};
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
$('voiceProfile').addEventListener('change',e=>{layers[0].voice=['piano','guitar','stylophone','violin'].includes(e.target.value)?e.target.value:'flute';if(!playing){try{beep(72,.6)}catch(err){}}});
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
function restore(s){const o=JSON.parse(s),vs=layers.map(l=>l.vol),vo=layers.map(l=>l.voice);layers=ensureLayers(o.l);layers.forEach((l,i)=>{if(vs[i]!=null)l.vol=vs[i];if(vo[i])l.voice=vo[i];else delete l.voice});L=o.L;if(tsOk(o.ts)){TS=o.ts.map(Number);tsUI()}setKS(o.ks);ksUI();ev=layers[L].ev;sel.clear();cur=null}
function snap(){hist.push(stateStr());while(hist.length>50||(hist.length>1&&hist.reduce((s,x)=>s+x.length,0)>16e6))hist.shift();redo=[]}
function syncVoiceUI(){const w=$('vpWrap');if(!w)return;w.hidden=L!==0;{const v=layers[0]?.voice;$('voiceProfile').value=v==='piano'||v==='guitar'||v==='stylophone'||v==='violin'?v:'flute'}}
function layerUI(){
 syncVoiceUI();
 $('lyr').textContent='Katman: '+(L+1)+'/5';
 $('clf').textContent='Anahtar: '+(layers[L].clef==='F'?'Fa (bas'+(L===1?({bass:' · Bas gitar',piano:' · Bas piyano',bassflute:' · Bas flüt',stylophone:' · Bas stylophone',violin:' · Bas keman'})[voiceProfileForLayer(1)]||'':'')+')':'Sol');
 {const v=layers[L].vol??100;$('vol').value=v;$('vv').textContent='%'+v;$('vt').textContent='Ses seviyesi (Katman '+(L+1)+')';[50,75,100].forEach(n=>$('vol'+n).setAttribute('aria-pressed',String(v===n)))}
 oct=layers[L].clef==='F'?3:4;ui();
}
function nextLayer(){if(playing)return;commit();sel.clear();cur=null;L=(L+1)%layers.length;ev=layers[L].ev;layerUI();render();$('st').textContent='Katman '+(L+1)+' düzenleniyor.'}
function toggleClef(){if(playing)return;snap();layers[L].clef=layers[L].clef==='F'?'G':'F';layerUI();render();$('st').textContent=layers[L].clef==='F'?'Fa (bas) anahtarı seçildi.':'Sol anahtarı seçildi.'}
function toggleNames(){namesOn=!namesOn;const b=$('nmb');b.setAttribute('aria-pressed',namesOn);b.textContent='Notaları isimlendir: '+(namesOn?'Açık':'Kapalı');render()}
function toggleGhost(){ghostOn=!ghostOn;const b=$('gst');b.setAttribute('aria-pressed',ghostOn);b.textContent='Saydam katman: '+(ghostOn?'Açık':'Kapalı');render()}
