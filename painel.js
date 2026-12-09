import { createClient } from '@supabase/supabase-js';
const client=createClient('https://sjegmnqvdkbhazjbtshk.supabase.co','sb_publishable_zdSt83OmfZr_fg-yQgDaRQ_BDh73K3E',{
 auth:{storageKey:'acs-pilot-panel-transient',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
});
const el=id=>document.getElementById(id), login=el('login'), summary=el('summary'), go=el('go');
const say=m=>{el('status').textContent=m;};
const clear=()=>{summary.hidden=true;login.hidden=false;el('hello').textContent='Seu painel';for(const k of ['familias','pessoas','visitas'])el(k).textContent='—';};
login.addEventListener('submit',async e=>{
 e.preventDefault(); if(go.disabled)return; go.disabled=true;
 const email=el('email').value.trim().toLowerCase(), password=el('password').value;
 say('Confirmando seu acesso…');
 try {
  const {data,error}=await client.auth.signInWithPassword({email,password});
  login.reset();
  if(error||!data.session)throw Error();
  const result=await client.rpc('acs_pilot_readonly_summary');
  if(result.error||!result.data||!['familias','pessoas','visitas'].every(k=>Number.isSafeInteger(result.data[k])&&result.data[k]>=0)){
   clear(); await client.auth.signOut({scope:'local'}).catch(()=>{});
   say('Este login não está autorizado no piloto ou o acesso já terminou.'); return;
  }
  for(const k of ['familias','pessoas','visitas'])el(k).textContent=String(result.data[k]);
  el('hello').textContent='Perfil autorizado';
  login.hidden=true;summary.hidden=false;
  say('Acesso confirmado. Estas são apenas as contagens do seu perfil.');
 } catch { clear();login.reset();say('Não foi possível entrar. Confira seus dados e tente novamente.'); }
 finally { go.disabled=false; }
});
el('leave').addEventListener('click',async()=>{clear();say('Você saiu do piloto.');await client.auth.signOut({scope:'local'}).catch(()=>{});});
