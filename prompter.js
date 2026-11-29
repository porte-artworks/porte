// Porte module: ui/prompter.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function buildPrompterStream(layerIndex=L){
 const layer=layers[layerIndex];
 if(!layer||!Array.isArray(layer.ev))return [];
 // timeline() tekrar işaretlerini ve ölçü içindeki gerçek nota sırasını çözer.
 return timeline(layer.ev).map((x,index)=>({
  index, sourceIndex:x.i, beat:x.t, duration:x.e.u,
  isRest:!!x.e.r,
  midi:x.e.r?null:midi(x.e),
  midis:x.e.r?[]:midis(x.e),
  note:x.e.r?null:{d:x.e.d,a:x.e.a||0,chord:(x.e.chord||[]).map(n=>({d:n.d,a:n.a||0})),u:x.e.u},
  clef:layer.clef||'G'
 }));
}
function buildPrompterAudioStream(scope='selected',selectedLayer=L){
 const indexes=scope==='all'?layers.map((_,i)=>i):[selectedLayer];
 const events=[];
 indexes.forEach(k=>{
  const layer=layers[k];if(!layer)return;
  timeline(layer.ev).forEach(x=>{
   if(x.e.r)return;
   midis(x.e).forEach(m=>events.push({beat:x.t,duration:x.e.u,midi:m,layerIndex:k}));
  });
 });
 return events.sort((a,b)=>a.beat-b.beat||a.layerIndex-b.layerIndex);
}
function ensurePrompterBus(){
 if(!ctx)ctx=mkCtx();
 if(!prompterBus||prompterBus.c!==ctx){
  const g=ctx.createGain();g.gain.value=0;g.connect(getBus());prompterBus={c:ctx,g};
 }
 return prompterBus.g;
}
function prompterPlayNote(m,len,layerIndex,when=0){
 if(!ctx)ctx=mkCtx();
 if(ctx.state==='suspended')ctx.resume();
 const layer=layers[layerIndex],velocity=(layer?.vol??100)/100;
 if(velocity<=0)return;
 let dest=ensurePrompterBus();
 if(prompterState.audioScope==='all'&&ctx.createStereoPanner&&layers.every(l=>l.ev.length)){const pn=ctx.createStereoPanner();pn.pan.value=layerIndex?.18:-.18;pn.connect(dest);dest=pn}
 voice(m,Math.max(.04,len),Math.max(ctx.currentTime,when),velocity,dest,voiceProfileForLayer(layerIndex));
}
function resetPrompterAudio(){
 prompterState.audioStream=prompterState.audioEnabled
  ?buildPrompterAudioStream(prompterState.audioScope,L):[];
 prompterState.audioCursor=0;
 prompterState.audioCursorBeat=prompterState.startBeat||0;
 while(prompterState.audioCursor<prompterState.audioStream.length&&prompterState.audioStream[prompterState.audioCursor].beat<prompterState.audioCursorBeat-1e-6)prompterState.audioCursor++;
 {const gm=[];prompterState.audioStream.forEach(n=>{if(voiceProfileForLayer(n.layerIndex)==='guitar')gm.push(n.midi)});
  if(gm.length){try{ctx=ctx||mkCtx();ksWarm(gm,{budget:5})}catch(e){}}} // arka planda, çalmayı beklemeden
}
function pumpPrompterAudio(beat){
 if(!prompterState.audioEnabled||!prompterState.audioStream.length)return;
 const stream=prompterState.audioStream,T=prompterState.tm,sec=x=>T?T.sec(x):x*60/prompterState.bpm,spb=60/(T?T.bpmAt(beat):prompterState.bpm);
 if(beat-prompterState.audioCursorBeat>4){
  while(prompterState.audioCursor<stream.length&&stream[prompterState.audioCursor].beat<beat)prompterState.audioCursor++;
  prompterState.audioCursorBeat=beat;
 }
 const la=Math.max(.12,.28/spb),lim=prLoopOn()?Math.min(beat+la,prompterState.loopEnd-1e-6):beat+la;
 while(prompterState.audioCursor<stream.length&&stream[prompterState.audioCursor].beat<=lim){
  const n=stream[prompterState.audioCursor++];
  if(sec(beat)-sec(n.beat)>.15)continue;
  const seconds=(sec(n.beat+n.duration)-sec(n.beat))*.94;
  const when=ctx.currentTime+Math.max(0,sec(n.beat)-sec(beat));
  prompterPlayNote(n.midi,seconds,n.layerIndex,when);
 }
 prompterState.audioCursorBeat=beat;
}
function prompterSnapshot(beat){
 const s=prompterState.stream;
 if(!s.length)return {beat,current:null,next:[]};
 // Beat normalde ileri aktığı için akışın başından aramak yerine kursoru ilerlet.
 // Başlangıç/seek gibi geri dönüşlerde kursor startPrompterClock tarafından sıfırlanır.
 let i=prompterState.snapshotCursor;
 while(i<s.length&&beat>=s[i].beat+s[i].duration-1e-7)i++;
 // Akışta küçük boşluk varsa o aralıkta mevcut nota göstermeyelim.
 const index=i<s.length&&beat>=s[i].beat-1e-7?i:(i>=s.length?s.length:-1);
 prompterState.snapshotCursor=i;
 const current=index>=0&&index<s.length?s[index]:null;
 const nextStart=index<0?0:index+1;
 const next=s.slice(nextStart,nextStart+prompterState.lookAhead);
 return {beat,current,next,index};
}
function emitPrompterTick(beat){
 // Ses için gerçek beat kullanılır (pump fonksiyonları); görsel, kulaklık gecikmesi kadar geride kalır.
 const P=prompterState;
 const dBeats=P.audioEnabled?((Number(P.audioLatency)||0)/1000)*((P.tm?P.tm.bpmAt(beat):P.bpm)/60):0;
 // Görsel, bu geçişin başladığı beat'in (başlangıç / döngü başı) gerisine inmez.
 const visualBeat=Math.max(P.startBeat||0,beat-dBeats);
 const snapshot=prompterSnapshot(visualBeat);
 prompterState.currentIndex=snapshot.index??-1;
 document.dispatchEvent(new CustomEvent('porte-prompter-tick',{detail:snapshot}));
 return snapshot;
}
function hmSync(){
 const v=Math.max(0,Math.min(500,Math.round(Number(prompterState.audioLatency)||0)));
 prompterState.audioLatency=v;
 if($('hmSlider'))$('hmSlider').value=v;
 if($('hmVal'))$('hmVal').textContent=v+' ms';
}
function hmState(name){$('hmIntro').hidden=name!=='intro';$('hmMeas').hidden=name!=='measuring';$('hmRes').hidden=name!=='result'}
function hmClearTimers(){clearTimeout(hmWaitT);clearTimeout(hmMissT);hmWaitT=hmMissT=null;hmArmed=false}
function hmOpen(){
 if(playing)stopPlay();
 if(prompterState.active)stopPrompterClock();
 hmMeasurements=[];hmSync();$('hmRt').value=hmRt;hmState('intro');$('hm').hidden=false;
 try{$('hmGo').focus()}catch(e){}
}
function hmClose(){hmClearTimers();$('hm').hidden=true}
function hmNext(msg){
 hmClearTimers();
 if(!ctx)ctx=mkCtx();
 if(ctx.state==='suspended')ctx.resume();
 $('hmTap').hidden=false;
 $('hmCount').textContent=(hmMeasurements.length+1)+' / '+HM_ROUNDS;
 $('hmHint').textContent=msg||'Hazır ol; sesi duyar duymaz bas.';
 hmWaitT=setTimeout(hmBeep,1200+Math.random()*1800); // rastgele bekleme: önceden tahmin edilemesin
}
function hmBeep(){
 if(ctx.state!=='running'){hmWaitT=setTimeout(hmBeep,150);return}
 const lead=.12,c=ctx.currentTime,p=performance.now(),t=c+lead; // aynı anda örneklenen ses/performans saati
 const osc=ctx.createOscillator(),g=ctx.createGain();
 osc.type='sine';osc.frequency.value=1000;
 g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(.4,t+.005);
 g.gain.setTargetAtTime(0,t+.08,.05);
 osc.connect(g);g.connect(getBus());
 osc.start(t);osc.stop(t+.2);
 hmBeepPerf=p+lead*1000;hmArmed=true; // referans: sesin planlanan başlangıcı (performance.now ekseninde)
 hmMissT=setTimeout(()=>{if(hmArmed)hmNext('Duyulmadı; bu tur tekrarlanıyor.')},lead*1000+HM_TIMEOUT);
}
function hmStart(){hmMeasurements=[];hmState('measuring');hmNext()}
function hmOnTap(e){
 if($('hmMeas').hidden||(e&&e.repeat))return;
 const now=performance.now(),ts=e&&e.timeStamp>0&&Math.abs(e.timeStamp-now)<1000?e.timeStamp:now; // olay zamanı: işleyici gecikmesinden etkilenmez
 const m=ts-hmBeepPerf;
 if(!hmArmed||m<HM_MIN_RT){hmNext('Çok erken! Sesi bekle, duyunca bas.');return}
 hmClearTimers();
 hmMeasurements.push(m);
 if(hmMeasurements.length<HM_ROUNDS)hmNext('Bir daha.');else hmShowResult();
}
function hmEstimate(){
 // En düşük ve en yüksek ölçüm atılır, kalanın ortalaması alınır (5 ölçümde 3 değer)
 const s=[...hmMeasurements].sort((a,b)=>a-b),k=s.length>=5?s.slice(1,-1):s;
 const mean=k.length?k.reduce((a,b)=>a+b,0)/k.length:0,spread=k.length?k[k.length-1]-k[0]:0;
 return{mean,spread,rt:hmRt,latency:Math.max(0,Math.min(500,Math.round((mean-hmRt)/5)*5))};
}
function hmShowResult(){
 const e=hmEstimate(),q=e.spread<=40?'tutarlı':e.spread<=90?'orta':'dağınık, tekrar denemen önerilir';
 $('hmResTxt').textContent='Ortalama: '+Math.round(e.mean)+' ms − tepki payı '+e.rt+' ms = tahmini gecikme '+e.latency+' ms. Ölçümler '+q+' (fark '+Math.round(e.spread)+' ms).';
 hmState('result');
}
function hmApply(){
 prompterState.audioLatency=hmEstimate().latency;
 hmClose();hmSync();
 $('st').textContent='Kulaklık gecikmesi: '+prompterState.audioLatency+' ms';
}
function prElapsedBeat(el){const P=prompterState,T=P.tm;return T?T.beat(T.sec(P.startBeat)+el):P.startBeat+el*(P.bpm/60)}
function prBuildTM(){return mkTM(prompterState.bpm,prompterState.bpm/(+$('bpm').value||100))}
function currentPrompterBeat(){
 if(!prompterState.active)return prompterState.pausedBeat||0;
 if(prompterState.countdownTimer!==null)return prompterState.startBeat;
 if(prompterState.audioEnabled&&ctx)return prElapsedBeat(ctx.currentTime-prompterState.audioStartTime);
 return prElapsedBeat((performance.now()-prompterState.startedAt)/1000);
}
function stopPrompterClock(natural=false){
 if(prompterState.active)prompterState.pausedBeat=Math.max(0,currentPrompterBeat());
 if(prompterState.timer!==null){clearInterval(prompterState.timer);prompterState.timer=null;}
 if(prompterState.countdownTimer!==null){clearInterval(prompterState.countdownTimer);prompterState.countdownTimer=null;}
 prompterState.active=false;
 prompterState.countdownUntil=0;
 if(prompterBus&&ctx&&prompterBus.c===ctx){prompterBus.g.gain.cancelScheduledValues(ctx.currentTime);prompterBus.g.gain.setValueAtTime(prompterBus.g.gain.value,ctx.currentTime);prompterBus.g.gain.linearRampToValueAtTime(0,ctx.currentTime+.02);}
 document.dispatchEvent(new CustomEvent('porte-prompter-stop',{detail:{natural:!!natural}}));
}
function pumpPrompterMetronome(){
 if(!prompterState.metronomeEnabled)return;
 ctx=ctx||mkCtx();if(ctx.state==='suspended')ctx.resume();
 const interval=60/Math.max(20,Math.min(300,Number(prompterState.metronomeBpm)||120)),now=ctx.currentTime;
 if(!prompterState.metroNextTime)prompterState.metroNextTime=now;
 while(prompterState.metroNextTime<=now+.08){if(now-prompterState.metroNextTime<=.1)metroClick(Math.max(0,prompterState.metroNextTime-now),prompterState.metroCount%MB()<1e-6);prompterState.metroNextTime+=interval;prompterState.metroCount++;}
}
function seekPrompterCursors(beat){
 const P=prompterState;
 let si=P.stream.findIndex(n=>beat<n.beat+n.duration-1e-7);
 P.snapshotCursor=si<0?P.stream.length:si;
 let ai=P.audioStream.findIndex(n=>n.beat>=beat-1e-7);
 P.audioCursor=ai<0?P.audioStream.length:ai;
 P.audioCursorBeat=beat;
}
function rewindPrompterLoop(beat){
 const P=prompterState,ls=P.loopStart,over=Math.min(Math.max(0,beat-P.loopEnd),.25);
 P.startBeat=ls+over;P.pausedBeat=ls;P.startedAt=performance.now();
 if(P.audioEnabled&&ctx)P.audioStartTime=ctx.currentTime;
 seekPrompterCursors(ls);
 invalidatePrompterRender();
 pumpPrompterAudio(P.startBeat);emitPrompterTick(P.startBeat);
}
function prMeasure(n){const old=ev;ev=layers[L].ev;try{const o=layout().o[n.sourceIndex];return o?o.m+1:null}finally{ev=old}}
function prClampLoop(){
 const P=prompterState,s=P.stream,end=s.length?s[s.length-1].beat+s[s.length-1].duration:0;
 if(P.loopEnd>end)P.loopEnd=end;
 if(P.loopStart>=end-1e-7)P.loopStart=0;
 if(P.loopEnd>0&&P.loopStart>=P.loopEnd-1e-7)P.loopEnd=0;
}
function prUpdateLoopUI(){
 const P=prompterState,s=P.stream;let t='Şu anki nota';
 if(P.loopEnabled&&s.length){
  const a=prNoteAt(P.loopStart),e=P.loopEnd>0?[...s].reverse().find(n=>n.beat<P.loopEnd-1e-7):null,ma=a&&prMeasure(a),mb=e&&prMeasure(e);
  t+=' · Döngü: '+(prLoopOn()&&ma&&mb?'ölçü '+(ma===mb?ma:ma+'–'+mb):ma?'A: ölçü '+ma+', B seçilmedi':'kapalı');
 }
 const k=document.querySelector('#prompter .pr-current .pr-kicker');if(k)k.textContent=t;
 const b=$('prLoop');if(b)b.setAttribute('aria-pressed',String(!!P.loopEnabled));
}
function prSetA(){
 const P=prompterState,n=prNoteAt(prCurBeat());
 if(!n){$('prStatus').textContent='A için ekranda bir nota olmalı.';return}
 P.loopStart=n.beat;if(P.loopEnd<=P.loopStart+1e-7)P.loopEnd=0;
 P.loopEnabled=true;prUpdateLoopUI();$('prStatus').textContent='A noktası ayarlandı.';
}
function prSetB(){
 const P=prompterState,n=prNoteAt(prCurBeat());
 if(!n){$('prStatus').textContent='B için ekranda bir nota olmalı.';return}
 const b=n.beat+n.duration;
 if(b<=P.loopStart+1e-7){$('prStatus').textContent='B, A’dan sonra olmalı.';return}
 P.loopEnd=b;P.loopEnabled=true;prUpdateLoopUI();$('prStatus').textContent='B noktası ayarlandı.';
}
function prToggleLoop(){
 const P=prompterState;P.loopEnabled=!P.loopEnabled;prUpdateLoopUI();
 $('prStatus').textContent=!P.loopEnabled?'Döngü kapalı.':P.loopEnd>P.loopStart+1e-7?'Döngü açık.':'Döngü için B noktasını da ayarla.';
}
function startPrompterClock(options={}){
 stopPrompterClock();
 const bpm=Math.max(20,Math.min(300,Number(options.bpm)||prompterState.bpm||80));
 const layerIndex=Number.isInteger(options.layerIndex)?options.layerIndex:L;
 prompterState.bpm=bpm;
 prompterState.tm=prBuildTM();
 prompterState.stream=buildPrompterStream(layerIndex);
 prompterState.snapshotCursor=0;
 prompterState.lookAhead=Math.max(1,Math.min(8,Number(options.lookAhead)||prompterState.lookAhead||4));
 prompterState.startBeat=Math.max(0,Number(options.startBeat)||0);
 prompterState.pausedBeat=prompterState.startBeat;
 resetPrompterAudio();
 if(!prompterState.stream.length)return false;
 prompterState.active=true;
 const countdown=Math.max(0,Math.min(30,Number(options.countdown??prompterState.countdownSeconds)||0));
 if(prompterState.metronomeEnabled){ctx=ctx||mkCtx();if(ctx.state==='suspended')ctx.resume();prompterState.metroNextTime=ctx.currentTime;prompterState.metroCount=0;}
 const begin=()=>{
  if(!prompterState.active)return;
  if(prompterState.audioEnabled){ctx=ctx||mkCtx();if(ctx.state==='suspended')ctx.resume();const pbus=ensurePrompterBus();pbus.gain.cancelScheduledValues(ctx.currentTime);pbus.gain.setValueAtTime(1,ctx.currentTime);prompterState.audioStartTime=ctx.currentTime;}
  prompterState.startedAt=performance.now();
  invalidatePrompterRender();
  if(!prompterState.metroNextTime)prompterState.metroNextTime=ctx?ctx.currentTime:0;
  const tick=()=>{
   if(!prompterState.active)return;
   const beat=currentPrompterBeat();
   if(prLoopOn()&&beat>=prompterState.loopEnd-1e-7){rewindPrompterLoop(beat);return}
   pumpPrompterAudio(beat);
   pumpPrompterMetronome();
   emitPrompterTick(beat);
   const last=prompterState.stream[prompterState.stream.length-1];
   if(beat>=last.beat+last.duration)stopPrompterClock(true);
  };
  pumpPrompterAudio(prompterState.startBeat);
  emitPrompterTick(prompterState.startBeat);
  prompterState.timer=setInterval(tick,25);
  document.dispatchEvent(new CustomEvent('porte-prompter-start'));
 };
 if(countdown>0){
  prompterState.countdownUntil=performance.now()+countdown*1000;
  document.dispatchEvent(new CustomEvent('porte-prompter-countdown',{detail:{seconds:countdown}}));
  let lastShown=countdown;
  const countTick=()=>{
   if(!prompterState.active)return;
   pumpPrompterMetronome();
   const remaining=Math.max(0,Math.ceil((prompterState.countdownUntil-performance.now())/1000));
   if(remaining!==lastShown){lastShown=remaining;document.dispatchEvent(new CustomEvent('porte-prompter-countdown',{detail:{seconds:remaining}}));}
   if(remaining<=0){clearInterval(prompterState.countdownTimer);prompterState.countdownTimer=null;begin();}
  };
  prompterState.countdownTimer=setInterval(countTick,80);
 }else begin();
 return true;
}
function setPrompterTempo(bpm){
 const beatBefore=prompterState.active?currentPrompterBeat():null;
 prompterState.bpm=Math.max(20,Math.min(300,Number(bpm)||80));
 prompterState.tm=prBuildTM();
 if(prompterState.active){
  const beat=beatBefore;
  prompterState.startBeat=beat;prompterState.pausedBeat=beat;
  prompterState.startedAt=performance.now();
  if(prompterState.audioEnabled&&ctx)prompterState.audioStartTime=ctx.currentTime;
 }
 if(prompterState.metronomeEnabled&&ctx){prompterState.metroNextTime=ctx.currentTime;prompterState.metroCount=0;}
 return prompterState.bpm;
}
function prompterNoteName(n){
 if(!n)return '—';
 if(n.isRest)return 'Es';
 const ns=[{d:n.note.d,a:n.note.a||0},...(n.note.chord||[])];
 return ns.map(v=>NAMES[((v.d%7)+7)%7]+(v.a>0?'♯':v.a<0?'♭':'')).join(' + ');
}
function prompterStaffSvg(n,small=false,restMode=prompterState.restMode){
 const w=small?180:720,h=small?82:170,mid=small?40:82,step=small?7:13;
 const clef=n&&n.clef==='F'?'F':'G',baseD=clef==='F'?-10:2;
 let s=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Nota portede" xmlns="${NS}">`;
 for(let i=0;i<5;i++){const y=mid-2*step+i*step;s+=`<line x1="${small?7:22}" x2="${w-(small?7:22)}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="${small?1:1.5}"/>`}
 s+=`<text x="${small?10:28}" y="${mid+step*1.5}" font-size="${small?30:64}" fill="var(--ink)">${clef==='F'?'𝄢':'𝄞'}</text>`;
 if(n){
  if(n.isRest){if(restMode!=='text'){if(n.duration===1){const k=step/10;s+=`<path d="${qRestD(w/2,mid-2*step+.8*step,k)}" fill="none" stroke="var(--ink)" stroke-width="${(2.4*k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`}else s+=`<text x="${w/2}" y="${mid+9}" text-anchor="middle" font-size="${small?23:46}" fill="var(--ink)">𝄽</text>`}}
  else{
   const x=w*(small?.66:.63),fill=n.duration<=1?'var(--ink)':'var(--card)',ns=[{d:n.note.d,a:n.note.a||0},...(n.note.chord||[])].sort((a,b)=>a.d-b.d);
   ns.forEach((v,j)=>{
    const staffStep=v.d-baseD,y=mid+2*step-staffStep*(step/2),prev=ns[j-1],off=prev&&Math.abs(v.d-prev.d)===1?(j%2?-5:5):0,nx=x+off;
    for(let q=-2;q>=staffStep;q-=2){const ledgerY=mid+2*step-q*step/2;s+=`<line x1="${nx-17}" x2="${nx+17}" y1="${ledgerY}" y2="${ledgerY}" stroke="var(--ink)" stroke-width="1.5"/>`}
    for(let q=10;q<=staffStep;q+=2){const ledgerY=mid+2*step-q*step/2;s+=`<line x1="${nx-17}" x2="${nx+17}" y1="${ledgerY}" y2="${ledgerY}" stroke="var(--ink)" stroke-width="1.5"/>`}
    s+=`<ellipse cx="${nx}" cy="${y}" rx="${small?7:13}" ry="${small?5:9}" transform="rotate(-20 ${nx} ${y})" fill="${fill}" stroke="var(--ink)" stroke-width="${small?1.3:2}"/>`;
    if(v.a){s+=`<text x="${nx-(small?17:30)}" y="${y+5}" font-size="${small?15:28}" fill="var(--ink)">${v.a>0?'♯':'♭'}</text>`}
   });
  }
 }
 return s+'</svg>';
}
function invalidatePrompterRender(){lastRenderedIndex=-2;lastRenderedNextKey='';}
function renderPrompter(snapshot){
 if(!prompterOpen)return;
 const mode=$('prDisplay').value;
 const effRestMode=mode==='staff'?'symbol':mode==='sol'?'text':prompterState.restMode;
 if(!prompterState.stream.length){invalidatePrompterRender();$('prStatus').textContent='Bu katmanda nota yok.';$('prCurrentName').textContent='—';$('prCurrentStaff').innerHTML='';$('prNext').innerHTML='';return;}
 const idx=snapshot?.index??-1,nextKey=(snapshot?.next||[]).map(n=>n.index).join(',');
 const renderKey=[idx,nextKey,mode,effRestMode,prompterState.lookAhead].join('|');
 if(idx===lastRenderedIndex&&renderKey===lastRenderedNextKey)return;
 lastRenderedIndex=idx;lastRenderedNextKey=renderKey;
 const cur=snapshot&&snapshot.current,next=snapshot&&snapshot.next||[];
 const showStaff=mode!=='sol',showSol=mode!=='staff';
 const currentStaff=$('prCurrentStaff'),currentName=$('prCurrentName');
 const countDisplay=$('prCountDisplay');
 currentStaff.innerHTML=showStaff&&cur?prompterStaffSvg(cur,false,effRestMode).replace(/^<svg[^>]*>|<\/svg>$/g,''):'';
 currentStaff.style.display=showStaff?'block':'none';
 currentName.textContent=cur?(cur.isRest?(effRestMode==='text'?'Es':''):prompterNoteName(cur)):'—';
 currentName.style.display=(showSol&&currentName.textContent)?'block':'none';
 
 $('prStatus').textContent=cur?'Nota '+(cur.index+1)+' / '+prompterState.stream.length:'Parça tamamlandı.';
 const box=$('prNext');box.innerHTML='';
 next.forEach(n=>{
  const card=document.createElement('div');card.className='pr-next-card';
  if(showStaff){const wrap=document.createElement('div');wrap.innerHTML=prompterStaffSvg(n,true,effRestMode);card.appendChild(wrap.firstElementChild)}
  if(showSol){const text=n.isRest?(effRestMode==='text'?'Es':''):prompterNoteName(n);if(text){const name=document.createElement('span');name.textContent=text;card.appendChild(name)}}
  box.appendChild(card);
 });
 for(let i=next.length;i<prompterState.lookAhead;i++){const card=document.createElement('div');card.className='pr-next-card';card.textContent='·';box.appendChild(card)}
 countDisplay.hidden=true;
}
function openPrompter(){
 if(playing)stopPlay();
 commit();
 prompterReturnFocus=document.activeElement;prompterOpen=true;$('prompter').hidden=false;
 prompterState.pausedBeat=0;prompterState.startBeat=0;
 prompterState.stream=buildPrompterStream(L);prClampLoop();
 prompterState.snapshotCursor=0;
 $('prBpm').value=String(prompterState.bpm);
 $('prCountdown').value=String(prompterState.countdownSeconds);
 $('prLookAhead').value=String(prompterState.lookAhead);
 $('prRest').value=prompterState.restMode;
 $('prAudio').value=prompterState.audioEnabled?'on':'off';
 $('prAudioScope').value=prompterState.audioScope;
 $('prAudioScopeWrap').hidden=!prompterState.audioEnabled;
 $('prMetro').checked=!!prompterState.metronomeEnabled;$('prMetroBpm').value=String(prompterState.metronomeBpm||120);$('prMetroBpm').disabled=!prompterState.metronomeEnabled;
 $('prPreview').checked=prompterState.previewEnabled!==false;$('prSize').value=prompterState.size||'medium';$('prDisplay').value=prompterState.display||'both';$('prWake').checked=!!prompterState.wake;
 $('prompter').classList.toggle('preview-off',!prompterState.previewEnabled);$('prompter').classList.remove('size-small','size-medium','size-large','size-xlarge');$('prompter').classList.add('size-'+(prompterState.size||'medium'));
 $('prPlay').textContent='▶ Oynat';invalidatePrompterRender();prUpdateLoopUI();
 renderPrompter(prompterSnapshot(0));
 if(prompterState.wake)setPrompterWakeLock(true);
 document.body.style.overflow='hidden';
 const firstPrompterControl=$('prFullscreen');if(firstPrompterControl)firstPrompterControl.focus();
}
function closePrompter(){
 stopPrompterClock();
 if(document.fullscreenElement===$('prompter'))document.exitFullscreen().catch(()=>{});
 setPrompterFocusMode(false);
 setPrompterWakeLock(false,false);
 prompterOpen=false;$('prompter').hidden=true;
 document.body.style.overflow='';
 if(prompterReturnFocus&&prompterReturnFocus.focus)prompterReturnFocus.focus();prompterReturnFocus=null;
}
function togglePrompter(){
 if(prompterState.active){stopPrompterClock();$('prCountDisplay').hidden=true;$('prPlay').textContent='▶ Devam';return}
 prompterState.bpm=Math.max(20,Math.min(300,Number($('prBpm').value)||80));
 prompterState.countdownSeconds=Math.max(0,Math.min(30,Number($('prCountdown').value)||0));
 prompterState.lookAhead=Math.max(1,Math.min(8,Number($('prLookAhead').value)||4));
 prompterState.restMode=$('prRest').value;
 prompterState.audioEnabled=$('prAudio').value==='on';
 prompterState.audioScope=$('prAudioScope').value;
 let st0=prompterState.pausedBeat||0;
 if(prLoopOn()&&st0>=prompterState.loopEnd-1e-7)st0=prompterState.loopStart;
 const ok=startPrompterClock({bpm:prompterState.bpm,layerIndex:L,lookAhead:prompterState.lookAhead,startBeat:st0,countdown:st0>0?0:prompterState.countdownSeconds});
 if(ok)$('prPlay').textContent='Ⅱ Duraklat';
 else $('prStatus').textContent='Bu katmanda gösterilecek nota bulunamadı.';
}
function restartPrompter(){
 stopPrompterClock();const rs=prLoopOn()?prompterState.loopStart:0;prompterState.pausedBeat=rs;prompterState.startBeat=rs;invalidatePrompterRender();
 $('prCountDisplay').hidden=true;
 if(prompterOpen){
  const ok=startPrompterClock({bpm:prompterState.bpm,layerIndex:L,lookAhead:prompterState.lookAhead,countdown:prompterState.countdownSeconds,startBeat:rs});
  if(ok)$('prPlay').textContent='Ⅱ Duraklat';else $('prStatus').textContent='Bu katmanda gösterilecek nota bulunamadı.';
 }
}
async function setPrompterWakeLock(on,updatePreference=true){
 if(updatePreference)prompterState.wake=!!on;
 if(!on){if(prompterState.wakeLock){try{await prompterState.wakeLock.release()}catch(e){}prompterState.wakeLock=null;}return;}
 try{
  if('wakeLock' in navigator){
   if(prompterState.wakeLock&&prompterState.wakeLock.released===false)return;
   const lock=await navigator.wakeLock.request('screen');prompterState.wakeLock=lock;
   lock.addEventListener('release',()=>{if(prompterState.wakeLock===lock)prompterState.wakeLock=null;});
  }else if(prompterOpen)$('prStatus').textContent='Bu tarayıcı ekranı açık tutmayı desteklemiyor.';
 }catch(e){prompterState.wakeLock=null;if(prompterOpen)$('prStatus').textContent='Ekran uyanık tutulamadı.';}
}
function setPrompterFocusMode(on){
 prompterCssFullscreen=!!on;
 $('prompter').classList.toggle('focus-mode',prompterCssFullscreen);
 $('prFullscreen').textContent=prompterCssFullscreen?'Tam ekrandan çık':'Tam ekran';
}
