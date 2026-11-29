// Porte module: render/export.js
// Classic script is intentional: shared top-level lexical scope preserves legacy integrations.

async function outFile(fn,bytes,type,label){
 try{const d=window.claude&&await window.claude.use('downloads');
  if(d){await d.save({filename:fn+'.zip',data:zipOne(fn,bytes)});$('st').textContent=label+' kaydedildi (zip içinde).';return}
 }catch(e){if(e&&e.code==='declined'){$('st').textContent='İndirme iptal edildi.';return}}
 const r=saveBlob(fn,bytes,type);
 $('st').textContent=r==='share'?'Paylaşma menüsünden '+label+' dosyasını kaydet.':r==='open'?label+' yeni sekmede açıldı; oradan kaydedebilirsin.':label+' indirildi.'}
function scoreCanvas(maxScale){
 return new Promise((res,rej)=>{
  const sv=$('sc'),vb=sv.viewBox&&sv.viewBox.baseVal;
  if(!vb||!vb.width||!hasNotes())return rej(new Error('Dışa aktarmak için önce nota ekle.'));
  if(cullE){cullOff=1;render()}
   const c=sv.cloneNode(true);
   if(cullOff){cullOff=0;render()}
  c.querySelectorAll('[style*="--accent"]').forEach(n=>n.remove());
  c.setAttribute('xmlns',NS);c.setAttribute('width',vb.width);c.setAttribute('height',vb.height);c.removeAttribute('class');
  c.setAttribute('style','--ink:#1B2430;--line:#8A94A3;--muted:#6B7686;--accent:#1B2430;--play:#1B2430;color-scheme:light');
  const st=document.createElementNS(NS,'style');
  st.textContent='.ink{fill:#1B2430}.stroke{stroke:#1B2430;fill:none}.stf{stroke:#8A94A3}text{font-family:Figtree,system-ui,sans-serif}';
  c.insertBefore(st,c.firstChild);
  const sc=Math.min(maxScale,Math.sqrt(12e6/(vb.width*vb.height))),w=Math.round(vb.width*sc),h=Math.round(vb.height*sc);
  const u=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)],{type:'image/svg+xml;charset=utf-8'})),img=new Image();
  img.onload=()=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(img,0,0,w,h);URL.revokeObjectURL(u);res({cv,sc,H:vb.height})};
  img.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('Görüntü oluşturulamadı.'))};
  img.src=u})}
function exportHeader(cv,sc){
 const title=($('pieceTitle').value||'').trim(),composer=($('composer').value||'').trim();
 if(!title&&!composer)return cv;
 const h=Math.round(58*sc),out=document.createElement('canvas');out.width=cv.width;out.height=cv.height+h;
 const x=out.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,out.width,out.height);
 x.fillStyle='#1B2430';x.textAlign='center';x.textBaseline='middle';
 if(title){x.font='600 '+Math.round(19*sc)+'px Figtree,system-ui,sans-serif';x.fillText(title,out.width/2,Math.round(21*sc),out.width-Math.round(36*sc))}
 if(composer){x.font='400 '+Math.round(11*sc)+'px Figtree,system-ui,sans-serif';x.fillStyle='#586273';x.fillText(composer,out.width/2,Math.round(title?42:29)*sc,out.width-Math.round(36*sc))}
 x.drawImage(cv,0,h);return out;
}
async function exportPNG(){
 try{const{cv,sc}=await scoreCanvas(2),out=exportHeader(cv,sc);await outFile(nmSafe()+'.png',await cvBytes(out,'image/png'),'image/png','PNG')}
 catch(e){$('st').textContent=e&&e.message||'PNG oluşturulamadı.'}}
function mkPdf(imgs){
 const PW=595,PH=842,M=28,te=new TextEncoder(),parts=[],off=[];let len=0;
 const add=x=>{const b=typeof x==='string'?te.encode(x):x;parts.push(b);len+=b.length};
 const obj=(n,f)=>{off[n]=len;add(n+' 0 obj\n');f();add('\nendobj\n')};
 const N=imgs.length;
 add('%PDF-1.4\n');
 obj(1,()=>add('<</Type/Catalog/Pages 2 0 R>>'));
 obj(2,()=>add('<</Type/Pages/Count '+N+'/Kids['+imgs.map((_,k)=>(5+3*k)+' 0 R').join(' ')+']>>'));
 imgs.forEach((im,k)=>{
  const w=PW-2*M,h=w*im.h/im.w,y=PH-M-h,c='q '+w.toFixed(2)+' 0 0 '+h.toFixed(2)+' '+M+' '+y.toFixed(2)+' cm /I Do Q';
  obj(3+3*k,()=>{add('<</Type/XObject/Subtype/Image/Width '+im.w+'/Height '+im.h+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+im.jpg.length+'>>\nstream\n');add(im.jpg);add('\nendstream')});
  obj(4+3*k,()=>add('<</Length '+c.length+'>>\nstream\n'+c+'\nendstream'));
  obj(5+3*k,()=>add('<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+PW+' '+PH+']/Resources<</XObject<</I '+(3+3*k)+' 0 R>>>>/Contents '+(4+3*k)+' 0 R>>'))});
 const total=3*N+3,xr=len;
 add('xref\n0 '+total+'\n0000000000 65535 f \n');
 for(let n=1;n<total;n++)add(String(off[n]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<</Size '+total+'/Root 1 0 R>>\nstartxref\n'+xr+'\n%%EOF');
 return new Blob(parts,{type:'application/pdf'})}
async function exportPDF(){
 try{
  const{cv,sc,H}=await scoreCanvas(2.5),per=8,S=Math.max(1,Math.round((H-TOP-SP*4-50)/SYSH)+1),np=Math.ceil(S/per),imgs=[];
  for(let k=0;k<np;k++){ // sayfa kesimleri sistem (porte satırı) sınırlarında
   const y0=k?TOP+k*per*SYSH-45:0,y1=k===np-1?H:TOP+(k+1)*per*SYSH-45,sy=Math.round(y0*sc),sh=Math.max(1,Math.round(y1*sc)-sy);
   const pc=document.createElement('canvas');pc.width=cv.width;pc.height=sh;
   const x=pc.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,pc.width,sh);x.drawImage(cv,0,sy,cv.width,sh,0,0,cv.width,sh);
   const pageCanvas=k===0?exportHeader(pc,sc):pc;
   imgs.push({jpg:await cvBytes(pageCanvas,'image/jpeg',.92),w:pageCanvas.width,h:pageCanvas.height})}
  await outFile(nmSafe()+'.pdf',new Uint8Array(await mkPdf(imgs).arrayBuffer()),'application/pdf','PDF')
 }catch(e){$('st').textContent=e&&e.message||'PDF oluşturulamadı.'}}
