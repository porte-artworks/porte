// Porte module: core/recorder.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function yinHz(b,sr){ // tembel YIN: perde bulununca durur (sonuç eskisiyle birebir aynı)
 const lo=Math.floor(sr/2400),hi=Math.floor(sr/55),W=b.length-hi;if(W<256)return -1;
 let mean=0;for(let i=0;i<b.length;i++)mean+=b[i];mean/=b.length;
 if(!YX||YX.length!==b.length)YX=new Float32Array(b.length);
 const x=YX;for(let i=0;i<b.length;i++)x[i]=b[i]-mean;
 if(!YD||YD.length<hi+1)YD=new Float32Array(hi+1);
 const d=YD;d[0]=1;let run=0,k=0;
 const upto=n=>{while(k<n){k++;let q=0;for(let i=0;i<W;i++){const v=x[i]-x[i+k];q+=v*v}run+=q;d[k]=run>0?q*k/run:1}};
 let t0=-1;
 for(let t=Math.max(2,lo);t<hi;t++){upto(t);if(d[t]<.15){while(t+1<hi){upto(t+1);if(!(d[t+1]<d[t]))break;t++}t0=t;break}}
 if(t0<0)return -1;
 upto(t0+1);
 const a=d[t0-1],c=d[t0+1],den=2*(2*d[t0]-a-c);
 return sr/(t0+(den?(a-c)/den:0))}
async function micStart(){
 if(MIC.on)return true;
 try{
  ctx=ctx||mkCtx();if(ctx.state==='suspended')await ctx.resume();
  MIC.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  const src=ctx.createMediaStreamSource(MIC.stream),hp=ctx.createBiquadFilter(),lp=ctx.createBiquadFilter();
  hp.type='highpass';hp.frequency.value=45;lp.type='lowpass';lp.frequency.value=3200;
  MIC.an=ctx.createAnalyser();MIC.an.fftSize=2048;MIC.an.smoothingTimeConstant=0;MIC.buf=new Float32Array(2048);
  src.connect(hp);hp.connect(lp);lp.connect(MIC.an);
  MIC.on=true;MIC.hist=[];MIC.midi=null;MIC.timer=setInterval(micTick,30);return true;
 }catch(e){micStop();const n=e&&e.name||'';
  const t=!navigator.mediaDevices?'Bu pencerede mikrofon API\'si yok (güvenli bağlantı gerekir).':n==='NotAllowedError'?'Mikrofon izni yok. Sayfa HTTPS adresinden açılmalı; tarayıcıda ve Android ayarlarında mikrofon izni açık olmalı.':n==='NotFoundError'?'Mikrofon bulunamadı.':n==='NotReadableError'?'Mikrofon başka bir uygulama tarafından kullanılıyor.':'Mikrofon açılamadı: '+(e&&e.message||n||e);
  $('prCents').textContent=t;$('prStatus').textContent=t;return false}}
function micStop(){clearInterval(MIC.timer);MIC.timer=0;if(MIC.stream)MIC.stream.getTracks().forEach(t=>t.stop());MIC.stream=null;MIC.an=null;MIC.on=false;MIC.hist=[];MIC.midi=null}
function micRead(){
 MIC.an.getFloatTimeDomainData(MIC.buf);let q=0;for(let i=0;i<MIC.buf.length;i++)q+=MIC.buf[i]*MIC.buf[i];
 const r=MIC.rms=Math.sqrt(q/MIC.buf.length);
 if(r<(MIC.thr||.01)){MIC.hist=[];MIC.midi=null;return}
 const hz=yinHz(MIC.buf,ctx.sampleRate);
 if(hz<=0){MIC.midi=null;return}
 MIC.hist.push(69+12*Math.log2(hz/440));if(MIC.hist.length>5)MIC.hist.shift();
 const o=[...MIC.hist].sort((a,b)=>a-b);MIC.midi=o[o.length>>1]}
function setFb(c,t){const p=$('prompter');['fb-ok','fb-near','fb-bad'].forEach(k=>p.classList.toggle(k,k===c));const e=$('prCents'),v=t||'';if(e.textContent!==v)e.textContent=v}
function fbApply(cur){
 if(performance.now()-FB.t0<120)return;
 if(!cur||cur.isRest||MIC.midi==null){FB.cls='';setFb('');return}
 const targets=cur.midis?.length?cur.midis:[cur.midi],target=targets.reduce((best,m)=>Math.abs(MIC.midi-m)<Math.abs(MIC.midi-best)?m:best,targets[0]),c=(MIC.midi-target)*100,dc=((c%1200)+1800)%1200-600,ac=Math.abs(c);
 let k=ac<15?'fb-ok':ac<50?'fb-near':'fb-bad',t=(ac>=50?mName(MIC.midi)+' · ':'')+(c>=0?'+':'')+Math.round(c)+' cent';
 if(ac>=50&&Math.abs(dc)<50){k='fb-near';t='Oktav farkı'}
 if(FB.cls==='fb-ok'&&k!=='fb-ok'){if(++FB.bad<6)return}else FB.bad=0;
 FB.cls=k;setFb(k,t)}
function micTick(){
 if(!MIC.on)return;
 if(REC.on){micRead();recStep();return}
 if(!prompterOpen)return;
 micRead();
 const P=prompterState,m=$('prMic').value;
 if(m==='follow'){followStep();return}
 if(m!=='fb'||!P.active){setFb('');return}
 if(P.currentIndex!==FB.idx){FB.idx=P.currentIndex;FB.t0=performance.now()}
 fbApply(P.stream[P.currentIndex])}
function followShow(){
 const P=prompterState,s=P.stream,i=FOL.i,cur=s[i]||null;
 P.currentIndex=i;invalidatePrompterRender();
 renderPrompter({beat:cur?cur.beat:0,current:cur,next:s.slice(i+1,i+1+P.lookAhead),index:i});
 if(!cur){FOL.run=false;$('prPlay').textContent='▶ Baştan';$('prSkip').hidden=true;setFb('')}}
function followGo(i){
 const P=prompterState,n=P.stream[i],now=performance.now();
 FOL.i=i;FOL.cand=0;FOL.dip=false;FOL.peak=MIC.rms;FB.t0=now;FB.cls='';
 if(n&&n.isRest)FOL.restUntil=now+(m=>(m.sec(n.beat+n.duration)-m.sec(n.beat))*1000)(mkTM(P.bpm,P.bpm/(+$('bpm').value||100)));
 followShow()}
function followSkip(){if(FOL.run&&prompterState.stream[FOL.i])followGo(FOL.i+1)}
function followStep(){
 const s=prompterState.stream,now=performance.now(),exp=s[FOL.i];
 if(!FOL.run||!exp)return;
 FOL.peak=Math.max(MIC.rms,FOL.peak*.97);
 if(MIC.rms<.012||MIC.rms<.5*FOL.peak)FOL.dip=true;
 if(exp.isRest){ // es: BPM'e göre süre dolunca ya da sonraki nota erken çalınırsa devam
  const nx=s.slice(FOL.i+1).find(n=>!n.isRest);
  if(now>=FOL.restUntil||(nx&&MIC.midi!=null&&(nx.midis||[nx.midi]).some(m=>Math.abs(MIC.midi-m)<.7)))followGo(FOL.i+1);
  return}
 const prev=s[FOL.i-1],rep=prev&&!prev.isRest&&(prev.midis||[prev.midi]).some(m=>(exp.midis||[exp.midi]).includes(m)); // aynı ses kümesinin tekrarı için atak (nefes/dil kesintisi) şart
 if(MIC.midi!=null&&(exp.midis||[exp.midi]).some(m=>Math.abs(MIC.midi-m)<.7)&&(!rep||FOL.dip)){
  if(!FOL.cand)FOL.cand=now;
  if(now-FOL.cand>60){followGo(FOL.i+1);return}
 }else FOL.cand=0;
 fbApply(exp)}
async function followToggle(){
 const P=prompterState;
 if(FOL.run){FOL.run=false;$('prPlay').textContent='▶ Devam';$('prSkip').hidden=true;setFb('');return}
 if(!(await micStart()))return;
 P.bpm=Math.max(20,Math.min(300,Number($('prBpm').value)||80));
 P.lookAhead=Math.max(1,Math.min(8,Number($('prLookAhead').value)||4));P.restMode=$('prRest').value;
 if(FOL.i<0||FOL.i>=P.stream.length){P.stream=buildPrompterStream(L);FOL.i=0}
 if(!P.stream.length){$('prStatus').textContent='Bu katmanda gösterilecek nota bulunamadı.';return}
 FOL.run=true;$('prPlay').textContent='Ⅱ Duraklat';$('prSkip').hidden=false;followGo(FOL.i)}
function rcView(run){$('rcSet').hidden=run;$('rcRun').hidden=!run}
function recOpen(){
 if(playing||prompterOpen){$('st').textContent='Çalarak yazmak için önce çalmayı durdur.';return}
 $('rcBpm').value=$('bpm').value;
 try{const o=JSON.parse(localStorage.getItem('porte.rec')||'null');if(o){['rcTr','rcMode','rcGrid','rcBpm'].forEach(k=>{if(o[k]!=null)$(k).value=o[k]});$('rcMet').checked=!!o.rcMet}}catch(e){}
 $('rcTm').hidden=$('rcMode').value==='free';$('rcHint').textContent='';rcView(false);$('rcDlg').hidden=false}
async function recGo(){
 const free=$('rcMode').value==='free',b=free?100:Math.round(+$('rcBpm').value);
 if(!(b>=20&&b<=300)){$('rcHint').textContent='Tempo 20–300 arası olmalı.';return}
 try{localStorage.setItem('porte.rec',JSON.stringify({rcTr:$('rcTr').value,rcMode:$('rcMode').value,rcGrid:$('rcGrid').value,rcBpm:$('rcBpm').value,rcMet:$('rcMet').checked}))}catch(e){}
 $('rcGo').disabled=true;const ok=await micStart();$('rcGo').disabled=false;
 if(!ok){$('rcHint').textContent=$('prCents').textContent||'Mikrofon açılamadı.';return}
 const nb=free?0:Math.max(1,Math.round(MB())),lead=free?800:300,spb=free?400:60000/b;MIC.thr=.006;
 Object.assign(REC,{bpm:b,tr:+$('rcTr').value,free,met:!free&&$('rcMet').checked,spb,nb:Math.max(1,nb),k:-nb,notes:[],cur:null,cand:null,gap:0,peak:0,dip:false,last:'',ph:'count',
  t0:performance.now()+lead+nb*spb,a0:ctx.currentTime+(lead+nb*spb)/1000});
 rcView(true);$('rcBig').textContent=nb;$('rcLive').textContent='';REC.on=true}
function recClose(te){const c=REC.cur;if(c){c.e=te;if(c.e-c.s>=70)REC.notes.push(c)}REC.cur=null;REC.cand=null;REC.gap=0;REC.dip=false}
function recOpenN(m,ts){REC.cur={m,s:ts,e:ts};REC.cand=null;REC.gap=0;REC.dip=false;REC.peak=MIC.rms;if(REC.notes.length>=800)recFinish(true)}
function recStep(){
 const now=performance.now(),ac=ctx.currentTime,lv=$('rcLvl');if(lv)lv.style.width=Math.min(100,MIC.rms*400)+'%';
 while(REC.a0+REC.k*REC.spb/1000<ac+.25){
  if(REC.k<0||REC.met)metroClick(Math.max(0,REC.a0+REC.k*REC.spb/1000-ac),REC.k%REC.nb===0);
  REC.k++}
 if(REC.ph==='count'){
  const left=Math.ceil((REC.t0-now)/REC.spb);
  if(left>0){const x=String(left);if($('rcBig').textContent!==x)$('rcBig').textContent=x;return}
  REC.ph='rec';$('rcBig').textContent='● Çal'}
 const t=now-REC.t0,r=MIC.rms,c=REC.cur,mf=MIC.midi,m=mf==null?null:(c&&Math.abs(mf-c.m)<.7?c.m:Math.round(mf));
 REC.peak=Math.max(r,REC.peak*.97);
 const dipNow=r<.012||r<.35*REC.peak;
 if(c){
  if(m==null){if(!REC.gap)REC.gap=t||1;if(t-REC.gap>=60)recClose(REC.gap)}
  else{
   REC.gap=0;
   if(m!==c.m){if(REC.cand&&REC.cand.m===m){if(t-REC.cand.t>=60){const ts=REC.cand.t;recClose(ts);recOpenN(m,ts)}}else REC.cand={m,t}}
   else{REC.cand=null;
    if(dipNow){if(!REC.dip){REC.dip=true;REC.dipT=t;REC.dipMin=r}else REC.dipMin=Math.min(REC.dipMin,r)}
    else if(REC.dip){REC.dip=false;if(r>1.8*REC.dipMin&&t-REC.dipT>=40){const ts=REC.dipT;recClose(ts);recOpenN(m,ts)}}}
  }
 }else if(m!=null){if(REC.cand&&REC.cand.m===m){if(t-REC.cand.t>=60)recOpenN(m,REC.cand.t)}else REC.cand={m,t}}
 else REC.cand=null;
 if(!REC.on)return;
 const x=(m==null?'Dinleniyor…':'Algılanan: '+mName(m+REC.tr))+' · Yazılan nota: '+REC.notes.length;
 if(x!==REC.last){REC.last=x;$('rcLive').textContent=x}}
function recFinish(save){
 if(!REC.on)return;
 if(REC.ph==='rec'&&REC.cur)recClose(performance.now()-REC.t0);
 REC.on=false;MIC.thr=0;if(!prompterOpen)micStop();$('rcDlg').hidden=true;
 if(!save)return;
 if(!REC.notes.length){$('st').textContent='Nota algılanmadı. Mikrofona daha yakın çal.';return}
 let evs,cnt;
 if(REC.free){cnt=REC.notes.length;evs=REC.notes.map(n=>{const da=pitchToDA(n.m+REC.tr);return dfN(da.d,dur,da.a)})}
 else{
  const q=$('rcGrid').value==='8'?2:1,u=REC.spb/4*q,raw=REC.notes.map(n=>({pitch:n.m+REC.tr,s:Math.max(0,Math.round((n.s-40)/u)*q),e:Math.round((n.e-40)/u)*q})).filter(n=>n.e>0).sort((a,b)=>a.s-b.s),vc=[];
  for(const n of raw){
   n.e=Math.max(n.e,n.s+q);const p=vc[vc.length-1];
   if(p){if(n.s<p.e){if(n.s>p.s)p.e=n.s;else{n.s=p.e;n.e=Math.max(n.e,n.s+q)}}else if(q===1&&n.s-p.e<=1)p.e=n.s}
   vc.push(n)}
  if(!vc.length){$('st').textContent='Nota algılanmadı. Mikrofona daha yakın çal.';return}
  cnt=vc.length;evs=voiceToEvents(vc,TS[0]*16/TS[1])}
 snap();sel.clear();
 if(cur==null)ev.push(...evs);else{ev.splice(cur,0,...evs);cur+=evs.length}
 if(!REC.free){$('bpm').value=REC.bpm;$('bpm').dispatchEvent(new Event('input'))}
 render();info();
 $('st').textContent=(REC.free?'Çalarak yazıldı: '+cnt+' nota.':'Çalarak yazıldı: '+cnt+' nota, tempo '+REC.bpm+'.')+' '+REC.notes.slice(0,14).map(n=>mName(n.m+REC.tr)).join(' ')}
