(async()=>{
'use strict';
const el=id=>document.getElementById(id),msg=t=>el('status').textContent=t;
let key='',digest='',client,uid;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const clear=()=>{key='';digest='';el('copy').hidden=true};
window.addEventListener('pagehide',clear);
async function manage(action){
 const {data:{user}}=await client.auth.getUser();
 if(!user||user.id!==uid)throw Error();
 const {data,error}=await client.rpc('ps_tori_manage',{action,fingerprint_hex:digest||null});
 if(error)throw Error();return data;
}
async function refresh(){
 const s=await manage('check');
 el('setup').hidden=false;el('start').hidden=!!s.expires;el('stop').hidden=!s.expires;
 el('copy').hidden=!(s.matches&&key);
 msg(s.expires?'Acceso emitido hasta '+new Date(s.expires).toLocaleString('es-US',{timeZone:'America/New_York'})+' NY. '+(key&&s.matches?'Copia la clave ahora. Se borrará de esta página en cinco minutos.':'Si perdiste la clave, revócala antes de generar otra.'):'Dirección verificada. No hay conexión autorizada en tu usuario.');
}
const fail=()=>{clear();el('setup').hidden=true;msg('No se pudo verificar el acceso. Inicia sesión en Finanzas con tu propia cuenta de dirección y recarga esta página.')};
try{
 if(window.self!==window.top||location.origin!=='https://portal.provensolutionseastcoast.com'||window.PORTAL_CONFIG.SUPABASE_URL.replace(/\/$/,'')!=='https://wzqnomzzgazukjmzxxfh.supabase.co')throw Error();
 client=window.supabase.createClient(window.PORTAL_CONFIG.SUPABASE_URL,window.PORTAL_CONFIG.SUPABASE_ANON_KEY,{auth:{detectSessionInUrl:false}});
 uid=(await client.auth.getUser()).data.user?.id;if(!uid)throw Error();
 await refresh();
 el('start').onclick=async()=>{
 el('start').disabled=true;
 try{
 key='tor1_'+hex(crypto.getRandomValues(new Uint8Array(32)));
 digest=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)));
 await manage('enable');await refresh();setTimeout(()=>{clear();refresh().catch(fail)},300000);
 }catch{fail()}finally{el('start').disabled=false}};
 el('copy').onclick=async()=>{if(!key)return;try{await navigator.clipboard.writeText(key);el('feedback').textContent='Pega la clave solo en el encabezado privado de Claude y limpia el portapapeles.'}catch{el('feedback').textContent='Autoriza el portapapeles en este navegador y vuelve a intentar.'}};
 el('stop').onclick=async()=>{if(!confirm('¿Revocar la conexión de Tori de tu usuario?'))return;try{clear();await manage('revoke');await refresh()}catch{fail()}};
}catch{fail()}
})();