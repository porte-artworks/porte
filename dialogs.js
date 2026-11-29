// Porte module: ui/dialogs.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

function ask(q,yes,need,name){$('dq').textContent=q;$('dn').textContent=name?'“'+name+'”':'';$('dh').textContent='';$('clearOpt').hidden=true;$('clearOnly').checked=false;$('dyes').textContent='Evet';dlgYes=yes;dlgNeed=need||1;dlgN=0;dlgT=0;$('dlg').hidden=false;$('dno').focus()}
function dlgClose(){$('dlg').hidden=true;dlgYes=null}
function seg(id,items,get,set){
 const box=$(id);box.innerHTML='';
 items.forEach(([t,v])=>{const b=document.createElement('button');b.textContent=t;b.setAttribute('aria-pressed',get()===v);
  b.onclick=()=>{set(v);seg(id,items,get,set)};box.appendChild(b)});
}
function ui(){
 seg('gd',DURS.map(([t,v])=>[t,v]),()=>dur,v=>{dur=v;if(sel.size)mut(e=>{e.u=v})});
 seg('ga',KS?[['Armür','k'],['♮',0],['♯',1],['♭',-1]]:[['♮',0],['♯',1],['♭',-1]],()=>acc,v=>{acc=v;if(sel.size&&!chordMode)mut(e=>{if(!e.r)e.a=v==='k'?keyAcc(e.d):v})});
 seg('gm',[['Nota',false],['Es',true]],()=>rest,v=>rest=v);
 seg('gi',[['Porte','staff'],['Solfej','sol']],()=>inp,v=>{inp=v;if(!chordMode)sel.clear();ui();render();info()});
 seg('go',[['2. oktav',2],['3. oktav',3],['4. oktav',4],['5. oktav',5]],()=>oct,v=>oct=v);
 const sol=inp==='sol';
 $('keys').hidden=!sol;$('go').hidden=!sol;$('gm').hidden=sol;
 svg.style.cursor=inp==='staff'?'crosshair':'pointer';
 const k=$('keys');k.innerHTML='';
 NAMES.forEach((n,i)=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>{if(playing)return;const dd=(oct-4)*7+i;if(chordMode)addChordTone(dd,accFor(dd));else addEv({d:dd,a:accFor(dd),u:dur})};k.appendChild(b)});
 const rb=document.createElement('button');rb.textContent='Es';rb.onclick=()=>{if(!playing)addEv({r:1,u:dur,d:0,a:0})};k.appendChild(rb);
}
function confirmClear(){if(playing)return;
 const msg=()=>$('clearOnly').checked?'Bu işlem seçili katmandaki tüm notaları silecektir.\nDevam etmek istiyor musunuz?':'Bu işlem tüm katmanlardaki notaları silecektir.\nDevam etmek istiyor musunuz?';
 ask(msg(),()=>{const only=$('clearOnly').checked;snap();if(only){layers[L].ev=[]}else{layers.forEach(l=>{l.ev=[]})}ev=layers[L].ev;sel.clear();cur=null;render();$('st').textContent=only?'Seçili katman temizlendi. Dokunarak yeniden başla.':'Tüm katmanlar temizlendi. Dokunarak yeniden başla.'},1);
 $('clearOpt').hidden=false;$('clearOnly').onchange=()=>{$('dq').textContent=msg()}}
function setVolumePreset(v){
 layers[L].vol=v;$('vol').value=v;$('vv').textContent='%'+v;
 [50,75,100].forEach(n=>$('vol'+n).setAttribute('aria-pressed',String(v===n)));
 if(lgs[L])lgs[L].gain.value=v/100;
}
