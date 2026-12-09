import {createClient} from '@supabase/supabase-js';
const supabase=createClient('https://dxdwwfdwsqjezpefblpb.supabase.co','sb_publishable_SngiZzw6rgIwZhU_6MH_wA_DU6qdiuM',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const form=document.querySelector('form'),status=document.querySelector('[role="status"]'),button=form.querySelector('button'),el=id=>document.getElementById(id);

form.addEventListener('submit',async event=>{
 event.preventDefault();if(button.disabled)return;button.disabled=true;
 status.textContent='Verificando…';
 try{
  const action=el('action').value;
  const {data,error}=await supabase.auth.signInWithPassword({email:el('email').value.trim(),password:el('password').value});
  form.reset();if(error||!data.session){status.textContent='Não foi possível autenticar a conta fictícia.';return;}
  const response=await fetch('/api/ciclo-sandbox',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action})});
  const answer=await response.json();
  status.textContent=[answer.step,answer.status,answer.state,...(answer.payments||[]).map(p=>p.dueDate+' '+p.status+' (referência '+p.reference+')')].filter(Boolean).join(' · ');
 }catch{status.textContent='Não foi possível verificar a conexão.';}
 finally{form.reset();await supabase.auth.signOut({scope:'local'}).catch(()=>{});button.disabled=false;}
});
