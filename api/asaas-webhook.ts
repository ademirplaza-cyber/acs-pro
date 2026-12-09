import { timingSafeEqual } from 'node:crypto';
import type { VercelRequest,VercelResponse } from '@vercel/node';
import { billingProvider,billingDatabase,billingWebhookToken,paidStates,resolvePaymentReference,paymentCents,planCents,validPaymentId } from '../server/billingAccess.js';

function validToken(observed: unknown,expected: string): boolean {
 if(typeof observed!=='string'||observed.length>512)return false;
 const a=Buffer.from(observed),b=Buffer.from(expected);
 return a.length===b.length&&timingSafeEqual(a,b);
}
export default async function handler(req:VercelRequest,res:VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Método não permitido'});
 if(process.env.ACS_BILLING_ENABLED!=='true')return res.status(503).json({error:'Cobrança em manutenção'});
 const expected=billingWebhookToken();
 if(!expected||expected.length<16)return res.status(503).json({error:'Webhook não configurado'});
 if(!validToken(req.headers['asaas-access-token'],expected))return res.status(401).json({error:'Não autorizado'});
 const kind=req.body?.event;
 if(kind==='PAYMENT_REFUNDED'||kind==='PAYMENT_DELETED'){
  // A renovação anterior não será revertida automaticamente sem conciliação do histórico.
  return res.status(503).json({error:'Estorno ou cancelamento exige conciliação'});
 }
 if(kind!=='PAYMENT_CONFIRMED'&&kind!=='PAYMENT_RECEIVED')return res.status(200).json({received:true});
 const paymentId=req.body?.payment?.id;
 if(!validPaymentId(paymentId))return res.status(400).json({error:'Identificador inválido'});
 try{
  const {origin:database,serviceKey:service}=billingDatabase();
  if(!service)return res.status(503).json({error:'Serviço não configurado'});
  const provider=billingProvider();
  const {key,url}=provider;
  const result=await fetch(`${url}/payments/${paymentId}`,{headers:{access_token:key},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!result.ok)return res.status(502).json({error:'Não foi possível verificar a cobrança'});
  const trusted=await result.json();
  if(trusted?.id!==paymentId||!paidStates.has(trusted.status))return res.status(409).json({error:'Cobrança não conciliada'});
  const ref=await resolvePaymentReference(trusted,provider);
  const cents=paymentCents(trusted.value);
  if(!ref||cents!==planCents(ref.plan))return res.status(409).json({error:'Valor não conciliado'});
  const saved=await fetch(new URL('/rest/v1/rpc/acs_apply_verified_payment',database),{
   method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},
   body:JSON.stringify({p_payment_id:paymentId,p_user_id:ref.userId,p_plan:ref.plan,p_cents:cents}),
  });
  if(!saved.ok)return res.status(503).json({error:'Pagamento não registrado'});
  const state=await saved.json();
  if(state!=='applied'&&state!=='duplicate')return res.status(409).json({error:'Pagamento não conciliado'});
  return res.status(200).json({received:true});
 }catch{return res.status(502).json({error:'Não foi possível processar a cobrança'});}
}
