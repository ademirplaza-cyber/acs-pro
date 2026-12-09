import { createClient } from '@supabase/supabase-js';
const client=createClient('https://sjegmnqvdkbhazjbtshk.supabase.co','sb_publishable_zdSt83OmfZr_fg-yQgDaRQ_BDh73K3E',{
 auth:{storageKey:'acs-pilot-activation-transient',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
});
const byId=id=>document.getElementById(id);
const verify=byId('verify'), pass=byId('password'), status=byId('status');
const say=m=>status.textContent=m;
let subject=null;
verify.addEventListener('submit',async event=>{
 event.preventDefault();
 const control=byId('verify-button'); if(control.disabled)return;
 const email=byId('email').value.trim().toLowerCase(), token=byId('code').value.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\d{6,10}$/.test(token))return;
 control.disabled=true;
 say('Verificando o código…');
 try{
  const {data,error}=await client.auth.verifyOtp({email,token,type:'recovery'});
  if(error||!data.session||!data.user?.id||data.user.email?.toLowerCase()!==email){
   say('Código inválido ou vencido. Confira o e-mail e o código ou peça um novo pela conversa.');
   return;
  }
  subject=data.user.id;
  verify.reset();verify.hidden=true;pass.hidden=false;
  say('E-mail confirmado. Crie uma senha de pelo menos 12 caracteres.');
  byId('new-password').focus();
 }catch{say('Não foi possível verificar agora. Confira sua conexão.');}
 finally{control.disabled=false;}
});
pass.addEventListener('submit',async event=>{
 event.preventDefault();
 const control=byId('save-button'); if(control.disabled||!subject)return;
 const password=byId('new-password').value;
 if(password.length<12||new TextEncoder().encode(password).length>72||!password.trim()){
  say('Use ao menos 12 caracteres e uma senha de até 72 bytes.');return;
 }
 if(password!==byId('repeat-password').value){say('As senhas não coincidem.');return;}
 control.disabled=true;
 try{
  const identity=await client.auth.getUser();
  if(identity.error||identity.data.user?.id!==subject){say('Sua sessão expirou. Peça um novo código.');return;}
  const {error}=await client.auth.updateUser({password});
  if(error){say('A senha não foi salva. Tente outra senha forte ou peça um novo código.');return;}
  subject=null;pass.reset();pass.hidden=true;
  say('Senha salva. Pode fechar esta página e avisar na conversa quando terminar.');
  await client.auth.signOut({scope:'local'}).catch(()=>{});
 }catch{say('Não foi possível salvar agora. Confira sua conexão.');}
 finally{control.disabled=false;}
});
