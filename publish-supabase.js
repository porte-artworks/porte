// Porte module: publish-supabase.js
// PorteCloud için Supabase adapter'ı. Kütüphane kullanmaz, yalnızca fetch ile REST çağırır;
// ileride başka bir sunucuya geçmek için bu dosyayı değiştirmek yeter.
// Buradaki anahtar "publishable" anahtardır, tarayıcıda durması güvenlidir. Güvenliği veritabanı kuralları (RLS) sağlar.
// ASLA service_role / sb_secret_ anahtarını buraya koyma.
(function(){
 if(/[?&]cloud=demo\b/.test(location.search))return;
 const U='https://kfzfarnvvrzduhysedam.supabase.co',K='sb_publishable_-jibp56H9Pz_WdOSi-4hKA_rNW7Lxp9',SK='porte.sb';
 let S=null;
 const save=()=>{try{S?localStorage.setItem(SK,JSON.stringify(S)):localStorage.removeItem(SK)}catch(e){}};

 // E-posta bağlantısından dönüşte oturum adres çubuğunun # kısmında gelir; al ve adresi temizle.
 try{
  const h=new URLSearchParams(location.hash.slice(1));
  if(h.get('access_token')&&h.get('refresh_token')){
   S={access_token:h.get('access_token'),refresh_token:h.get('refresh_token'),expires_at:Math.floor(Date.now()/1000)+(+h.get('expires_in')||3600)};
   save();history.replaceState(null,'',location.pathname+location.search);
  }else S=JSON.parse(localStorage.getItem(SK)||'null');
 }catch(e){S=null}

 const authErr=m=>{const e=new Error(m||'Önce giriş yapmalısın.');e.code='auth';return e};
 async function token(){
  if(!S)return null;
  if(S.expires_at-60>Date.now()/1000)return S.access_token;
  try{
   const r=await fetch(U+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:K,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:S.refresh_token})});
   const j=await r.json();if(!r.ok||!j.access_token)throw 0;
   S={access_token:j.access_token,refresh_token:j.refresh_token||S.refresh_token,expires_at:Math.floor(Date.now()/1000)+(j.expires_in||3600)};save();return S.access_token;
  }catch(e){S=null;save();return null}
 }
 async function api(path,{method='GET',body,auth,headers={}}={}){
  const h={apikey:K,...headers};if(body!==undefined)h['Content-Type']='application/json';
  if(auth){const t=await token();if(!t)throw authErr();h.Authorization='Bearer '+t}
  let r;try{r=await fetch(U+path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body)})}catch(e){throw new Error('Sunucuya ulaşılamadı.')}
  const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null}catch(e){}
  if(!r.ok){const e=new Error((j&&(j.message||j.msg||j.error_description))||'İstek başarısız ('+r.status+').');e.code=r.status===401?'auth':'api';throw e}
  return j;
 }
 const uid=()=>{try{return JSON.parse(atob(S.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub}catch(e){return null}};
 const meta=r=>({id:r.id,title:r.title,composer:r.composer,allowCopy:r.allow_copy,t:Date.parse(r.created_at),mine:!!S&&r.user_id===uid()});
 const q=encodeURIComponent;

 PorteCloud.use({
  name:'supabase',
  signedIn:()=>!!S,
  signIn:email=>api('/auth/v1/otp?redirect_to='+q(location.origin+location.pathname),{method:'POST',body:{email,create_user:true}}),
  signOut:async()=>{try{await api('/auth/v1/logout',{method:'POST',auth:true})}catch(e){}S=null;save()},
  async publish(rec){
   const r=await api('/rest/v1/scores?select=id',{method:'POST',auth:true,headers:{Prefer:'return=representation'},
    body:{title:rec.title,composer:rec.composer,allow_copy:rec.allowCopy,data:{v:rec.v,ts:rec.ts,ks:rec.ks,bpm:rec.bpm,l:rec.l}}});
   return{id:r[0].id};
  },
  async list(){return(await api('/rest/v1/scores?select=id,user_id,title,composer,allow_copy,created_at&order=created_at.desc&limit=50')).map(meta)},
  async get(id){
   const r=await api('/rest/v1/scores?select=*&id=eq.'+q(id));
   if(!r.length)throw new Error('Parça bulunamadı.');
   return{...meta(r[0]),...r[0].data};
  },
  async remove(id){await api('/rest/v1/scores?id=eq.'+q(id),{method:'DELETE',auth:true})}
 });
 if(typeof pubInit==='function')pubInit();
})();
