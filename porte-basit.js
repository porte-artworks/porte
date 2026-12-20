// Porte basit arayüz. porte.js ve porte-ek.js'ten SONRA yüklenir.
// Hiçbir düğmenin kimliğini/işlevini değiştirmez; yalnızca yerlerini, boyutlarını ve renklerini değiştirir.
// Sağ üstteki "Tüm araçlar" düğmesi eski görünümü geri getirir.
(()=>{
const en=()=>document.documentElement.lang==='en',q=s=>document.querySelector(s);
const tr=f=>{try{f()}catch(e){console.warn('porte-basit',e)}}; // biri patlarsa uygulama çalışmaya devam eder
let simple=true;try{simple=localStorage.getItem('porte.simple')!=='0'}catch(e){}
const LB=[];
const lab=(el,t,e)=>{if(el)LB.push({el,t,e,o:el.textContent})};
const sx=(t,e)=>{const d=document.createElement('details'),s=document.createElement('summary');d.className='sx';d.appendChild(s);lab(s,t,e);return d};
const dark='--paper:#10141A;--card:#181D25';

/* ---------- Stil ---------- */
const light='--paper:#F4F8FF;--border:#DAE3F6;--accent:#4C6FFF';
const css=`
@media(prefers-color-scheme:light){html:not([data-theme]) body.simple{${light}}}
html[data-theme=light] body.simple{${light}}
body.simple h1{font:800 34px/1.1 Figtree,system-ui,sans-serif;letter-spacing:-.02em}
body.simple .sub{font-size:17px;color:var(--ink);opacity:.8}
body.simple .settings-intro,body.simple .eyebrow,body.simple .tempo-control,body.simple .lc>.settings-card-head{display:none}
body.simple button{border-radius:14px}
body.simple .grp{border-radius:14px}
body.simple .panel{border-radius:20px}
body.simple .settings-panel{padding:6px;border:0;background:transparent;box-shadow:none}
body.simple .settings-card{border:0;border-radius:20px;background:var(--card);box-shadow:0 2px 12px rgba(40,60,110,.08)}
body.simple .settings-card-head h3{font-size:18px}
body.simple .settings-card-head p{font-size:14px}
body.simple #gd button{min-height:48px;font-size:17px}
body.simple #ga button,body.simple #gm button,body.simple #gi button,body.simple #go button{min-height:44px;font-size:15px}
body.simple .keys{gap:8px}
body.simple .keys button{min-height:62px;font-size:19px;font-weight:700;border:0;background:color-mix(in srgb,hsl(var(--h,220) 90% 58%) 27%,var(--card))}
body.simple .keys button:nth-child(1){--h:0}body.simple .keys button:nth-child(2){--h:30}
body.simple .keys button:nth-child(3){--h:50}body.simple .keys button:nth-child(4){--h:130}
body.simple .keys button:nth-child(5){--h:185}body.simple .keys button:nth-child(6){--h:225}
body.simple .keys button:nth-child(7){--h:275}body.simple .keys button:nth-child(8){--h:220}
body.simple .playback-actions button{min-height:46px;font-size:15px}
body.simple .tbar{border-radius:24px 24px 0 0}
body.simple .tbar .primary{min-height:54px;font-size:19px;border-radius:999px}
body.simple #ed{border-radius:18px}
body.simple #ed .edit-actions button{min-height:46px;font-size:16px}
body.simple #ed .edit-more>*{grid-column:span 4!important}
body.simple #ed .edit-more .edit-lyric{grid-column:1/-1!important}
.sx{margin-top:10px}
.sx>summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center;list-style:none}
.sx>summary::-webkit-details-marker{display:none}
.sx>summary::after{content:'＋';margin-left:auto;color:var(--muted)}
.sx[open]>summary::after{content:'−'}
body.simple .sx{border:1px dashed var(--border);border-radius:16px;padding:0 14px 6px;background:var(--paper)}
body.simple .sx[open]>summary{border-bottom:1px solid var(--border);margin-bottom:10px}
body:not(.simple) .sx{margin:0;padding:0}
body:not(.simple) .sx>summary{display:none}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

/* ---------- Yeniden düzenleme ---------- */
tr(()=>{ // 1) çalma kartı: ikincil araçlar tek bir katlanır kutuda
 const card=q('.playback-card'),pa=q('.playback-actions'),ps=q('.playback-settings');
 const d=sx('🧰 Daha fazla araç','🧰 More tools'),w=document.createElement('div');w.className='playback-actions';
 [...pa.children].forEach(b=>{if(/hmOpen|recOpen|exportAudio/.test(b.getAttribute('onclick')||''))w.appendChild(b)});
 d.append(w,ps);card.appendChild(d);
 lab(card.querySelector('h3'),'🎧 Dinle ve dene','🎧 Listen and try');
 lab(card.querySelector('p'),'Çalmak için alttaki ▶ düğmesine bas.','Press ▶ below to play.');
});
tr(()=>{ // 2) katman/ses kartı: başlık yerine katlanır kutu
 const lc=q('#lyr').closest('.settings-card'),h=lc.querySelector('.settings-card-head'),d=sx('🎚️ Katmanlar, ses ve görünüm','🎚️ Layers, volume and view');
 lc.classList.add('lc');[...lc.children].forEach(c=>{if(c!==h)d.appendChild(c)});lc.appendChild(d);
});
tr(()=>{ // 3) kayıt satırı: ad + Kaydet kalır, gerisi katlanır kutuya
 const row=q('#saveBar .row'),ok=row.querySelector('button.primary'),rest=[];
 for(let n=ok.nextElementSibling;n;n=n.nextElementSibling)if(!/^(pubBtn|comBtn)$/.test(n.id))rest.push(n);
 const d=sx('📤 Parça bilgisi, dışa aktar, içe aktar','📤 Piece info, export, import'),w=document.createElement('div');
 w.className='row';[$('pieceTitle'),$('composer'),...rest].forEach(n=>w.appendChild(n));d.appendChild(w);
 row.after(d);$('nm').placeholder='Parçana bir ad ver';
});
tr(()=>{ // 4) düzenleme çubuğu: ana satırda yalnızca temel düğmeler
 const more=$('edMorePanel'),pick=['#mSel2','#repBtn','[onclick^="shift(7"]','[onclick^="shift(-7"]','[onclick^="copySel"]','[onclick^="pasteSel"]','[onclick^="tieSel"]','.edit-lyric'];
 pick.forEach(s=>{const n=q('#ed '+s);if(n)more.prepend(n)});
});
tr(()=>{ // 5) metinler: kısa ve samimi
 lab(q('.sub'),'Porteye dokun, nota yaz. Sonra alttaki ▶ Çal’a bas!','Tap the staff to write notes. Then press ▶ Play below!');
 lab(q('.note-card h3'),'🎹 Nota ekle','🎹 Add notes');
 lab(q('.note-card p'),'Önce süreyi seç, sonra porteye dokun ya da tuşlara bas.','Pick a length, then tap the staff or press a key.');
});

/* ---------- Basit / Tüm araçlar düğmesi ---------- */
const b=document.createElement('button');b.type='button';b.style.fontWeight='600';
const apply=()=>{
 document.body.classList.toggle('simple',simple);
 document.querySelectorAll('details.sx').forEach(d=>{d.open=!simple});
 LB.forEach(x=>{x.el.textContent=simple?(en()?x.e:x.t):x.o});
 b.textContent=simple?(en()?'🛠️ All tools':'🛠️ Tüm araçlar'):(en()?'✨ Simple':'✨ Basit görünüm');
};
b.onclick=()=>{simple=!simple;try{localStorage.setItem('porte.simple',simple?'1':'0')}catch(e){}apply()};
const lb=$('langBtn');if(lb){lb.parentElement.prepend(b);lb.addEventListener('click',()=>setTimeout(apply))}
else document.querySelector('main').prepend(b);
apply();
})();
