import type { VercelRequest,VercelResponse } from '@vercel/node';
import { billingAccount,billingProvider,paidStates,resolvePaymentReference,paymentCents,planCents,validPaymentId } from '../server/billingAccess.js';
export default async function handler(req:VercelRequest,res:VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Método não permitido'});
 if(process.env.ACS_BILLING_ENABLED!=='true')return res.status(503).json({error:'Cobrança em manutenção'});
 const id=req.body?.paymentId ?? req.body?.sessionId;
 if(!validPaymentId(id))return res.status(400).json({error:'Cobrança inválida'});
 try {
  const account=await billingAccount(req);
  if(!account)return res.status(401).json({error:'Faça login para continuar'});
  const provider=billingProvider();
  const {key,url}=provider;
  const r=await fetch(`${url}/payments/${id}`,{headers:{access_token:key},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!r.ok)return res.status(404).json({error:'Cobrança não encontrada'});
  const observed=await r.json();
  if(observed?.id!==id)return res.status(404).json({error:'Cobrança não encontrada'});
  const ref=await resolvePaymentReference(observed,provider);
  if(ref?.userId!==account.id||paymentCents(observed.value)!==planCents(ref.plan))return res.status(404).json({error:'Cobrança não encontrada'});
  return res.status(200).json({success:true,paid:paidStates.has(observed.status),plan:ref.plan});
 } catch {return res.status(502).json({error:'Não foi possível confirmar a cobrança'});}
}
