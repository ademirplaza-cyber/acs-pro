import {createClient} from '@supabase/supabase-js';
const supabase=createClient('https://dxdwwfdwsqjezpefblpb.supabase.co','sb_publishable_SngiZzw6rgIwZhU_6MH_wA_DU6qdiuM',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const form=document.querySelector('form'),status=document.querySelector('[role="status"]'),button=form.querySelector('button'),el=id=>document.getElementById(id);
form.onSubmit=null;
form.addEventListener('submit',async event=>{
 event.preventDefault();if(button.disabled)return;button.disabled=true;
 status.textContent='Verificando…';
 try{
  const {data,error}=await supabase.auth.signInWithPassword({email:el('email').value.trim(),password:el('password').value});
  form.reset();if(error||!data.session){status.textContent='Não foi possível autenticar a conta fictícia.';return;}
  const response=await fetch('/api/estado-sandbox',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token}});
  const answer=await response.json();
  status.textContent=response.ok&&answer.ok?'Conexão confirmada: o Asaas Sandbox aceitou a consulta de leitura.':answer.message||'Conexão ainda não verificada.';
 }catch{status.textContent='Não foi possível verificar a conexão.';}
 finally{form.reset();await supabase.auth.signOut({scope:'local'}).catch(()=>{});button.disabled=false;}
});
