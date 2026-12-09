import {createClient} from '@supabase/supabase-js';

const origin='https://api-sandbox.asaas.com/v3';
const stage='https://dxdwwfdwsqjezpefblpb.supabase.co';
const stageKey='sb_publishable_SngiZzw6rgIwZhU_6MH_wA_DU6qdiuM';
const fixtureId='a070673c-5298-499b-85cb-b60ff3e1f731';
const reference='acstop-sandbox-recorrencia-20261209-v1';
const mockCpf='12345678909';
const email='acstop-sandbox-recorrencia-20261209@example.com';
const safeId=(v,prefix)=>typeof v==='string'&&v.length<80&&new RegExp('^'+prefix+'[A-Za-z0-9_]+$').test(v);
function stop(step,status=409){throw Object.assign(new Error(step),{step,status});}
const send=(res,status,body)=>res.status(status).json(body);

export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return send(res,405,{step:'metodo'});
 if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='homologacao-cobranca-acs-top')return send(res,503,{step:'ambiente'});
 const header=req.headers.authorization;
 if(typeof header!=='string'||!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(header))return send(res,401,{step:'sessao'});
 try{
  const supabase=createClient(stage,stageKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await supabase.auth.getUser(header.slice(7));
  if(error||data.user?.id!==fixtureId||data.user.email!=='acs-fixture-agent@example.com')return send(res,403,{step:'conta-ficticia'});
  const token=process.env.ACS_BILLING_SANDBOX_ASAAS_API_KEY;
  if(!token)return send(res,503,{step:'chave-sandbox'});
  const action=req.body?.action;
  if(!['prepare','inspect','generate-next','confirm-first','confirm-next','cancel'].includes(action))return send(res,400,{step:'acao'});
  async function call(path,step,method='GET',body,discard=false){
   const r=await fetch(origin+path,{method,headers:{access_token:token,'Content-Type':'application/json','User-Agent':'ACS-Top-Sandbox'},body:body&&JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!r.ok){
    let reason;
    if(r.status===400){
     try{
      const d=await r.json();
      const message=(Array.isArray(d.errors)?d.errors:[]).map(x=>x.description||'').join(' ').toLowerCase();
      if(/cpf|cnpj/.test(message))reason='documento';
      else if(/valor|minimum/.test(message))reason='valor';
      else if(/endereço|endere[cç]o|cep/.test(message))reason='endereco';
      else if(/vencimento|date/.test(message))reason='data';
      else if(/permissão|habilitad|aprova|aprovad/.test(message))reason='permissao-conta';
      else reason='outro-campo';
     }catch{}
    }else await r.body?.cancel();
    stop(reason?step+'-'+reason:step,r.status);
   }
   if(discard){await r.body?.cancel();return;}
   return r.json();
  }
  const customers=await call('/customers?limit=10&email='+encodeURIComponent(email),'listar-cliente');
  if(!Array.isArray(customers.data)||customers.hasMore||customers.data.length>1)stop('cliente-ambiguo');
  let customer=customers.data[0];
  if(!customer&&action==='prepare'){
   customer=await call('/customers','criar-cliente','POST',{name:'ACS Top cliente ficticio homologacao',email,externalReference:reference,notificationDisabled:true,cpfCnpj:mockCpf});
  }
  if(!customer)return send(res,200,{step:'sem-cliente'});
  if(!safeId(customer.id,'cus_')||customer.email!==email||customer.externalReference!==reference||customer.notificationDisabled!==true)stop('cliente-nao-validado');
  if(action==='prepare'&&!customer.cpfCnpj){
   customer=await call('/customers/'+customer.id,'documento-cliente','PUT',{cpfCnpj:mockCpf,notificationDisabled:true});
   if(!safeId(customer.id,'cus_')||customer.email!==email||customer.externalReference!==reference||customer.notificationDisabled!==true)stop('cliente-nao-validado');
  }
  const listed=await call('/subscriptions?customer='+customer.id+'&limit=10','listar-assinatura');
  if(!Array.isArray(listed.data)||listed.hasMore||listed.data.length>1)stop('assinatura-ambigua');
  let sub=listed.data[0];
  if(!sub&&action==='prepare'){
   const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10);
   sub=await call('/subscriptions','criar-assinatura','POST',{customer:customer.id,billingType:'BOLETO',value:9.9,nextDueDate:tomorrow,cycle:'MONTHLY',description:'ACS Top TESTE sem valor real',externalReference:reference});
  }
  if(!sub)return send(res,200,{step:'sem-assinatura',customer:true});
  if(!safeId(sub.id,'sub_')||sub.customer!==customer.id||sub.externalReference!==reference||sub.cycle!=='MONTHLY'||sub.value!==9.9)stop('assinatura-nao-validada');
  async function payments(){
   const result=await call('/subscriptions/'+sub.id+'/payments?limit=10','listar-cobrancas');
   if(!Array.isArray(result.data)||result.hasMore)stop('cobrancas-ambiguas');
   const list=result.data;
   if(list.some(p=>!safeId(p.id,'pay_')||p.customer!==customer.id||p.subscription!==sub.id||Math.round(p.value*100)!==990||!/^\d{4}-\d\d-\d\d$/.test(p.dueDate)))stop('cobranca-nao-validada');
   return list.sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  }
  let list=await payments();
  if(action==='generate-next'){
   if(!list.length)stop('primeira-cobranca-ainda-indisponivel');
   if(list.length===1){
    const month=new Date(list[0].dueDate+'T12:00:00Z');
    month.setUTCDate(1);month.setUTCMonth(month.getUTCMonth()+1);
    await call('/subscriptions/'+sub.id+'/paymentBook?month='+(month.getUTCMonth()+1)+'&year='+month.getUTCFullYear(),'gerar-proximo-ciclo','GET',undefined,true);
    list=await payments();
   }
  }else if(action==='confirm-first'||action==='confirm-next'){
   const payment=list[action==='confirm-first'?0:1];
   if(!payment)stop('cobranca-ainda-indisponivel');
   if(payment.status==='PENDING'||payment.status==='OVERDUE'){
    await call('/sandbox/payment/'+payment.id+'/confirm','simular-pagamento','POST',{},true);
    list=await payments();
   }
  }else if(action==='cancel'){
   await call('/subscriptions/'+sub.id,'cancelar-assinatura-teste','DELETE',undefined,true);
   return send(res,200,{step:'assinatura-teste-cancelada'});
  }
  return send(res,200,{step:'assinatura-validada',state:sub.status,payments:list.map(p=>({dueDate:p.dueDate,status:p.status,reference:p.externalReference===reference?'propagada':p.externalReference==null||p.externalReference===''?'ausente':'diferente'}))});
 }catch(e){return send(res,502,{step:e.step||'comunicacao',...(e.status?{status:e.status}:{})});}
}
