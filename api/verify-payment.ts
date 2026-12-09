import type { VercelRequest,VercelResponse } from '@vercel/node';
import { billingAccount,billingProvider,paidStates,resolvePaymentReference,paymentCents,planCents,validPaymentId,validSubscriptionId,billingEnabled,fixtureBillingRpc } from '../server/billingAccess.js';
export default async function handler(req:VercelRequest,res:VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Método não permitido'});
 if(!billingEnabled())return res.status(503).json({error:'Cobrança em manutenção'});
 let id=req.body?.paymentId ?? req.body?.sessionId;
 if(id!=null&&!validPaymentId(id))return res.status(400).json({error:'Cobrança inválida'});
 try {
  const account=await billingAccount(req);
  if(!account)return res.status(401).json({error:'Faça login para continuar'});
  const provider=billingProvider();
  const {key,url}=provider;
  const subId=await fixtureBillingRpc('acs_read_checkout',{p_user_id:account.id});
  if(!validSubscriptionId(subId))return res.status(404).json({error:'Nenhum checkout confirmado'});
  if(id==null){
   const list=await fetch(`${url}/subscriptions/${subId}/payments?limit=20`,{
    headers:{access_token:key},redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!list.ok)return res.status(502).json({error:'Consulta indisponível'});
   const json=await list.json();
   const newest=Array.isArray(json?.data)?json.data.filter((p:{id?:string;dueDate?:string;subscription?:string})=>
    p.subscription===subId&&validPaymentId(p.id)&&typeof p.dueDate==='string').sort((a:{dueDate:string},b:{dueDate:string})=>b.dueDate.localeCompare(a.dueDate))[0]:null;
   id=newest?.id;
   if(!validPaymentId(id))return res.status(404).json({error:'Cobrança ainda não gerada'});
  }
  const r=await fetch(`${url}/payments/${id}`,{headers:{access_token:key},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!r.ok)return res.status(404).json({error:'Cobrança não encontrada'});
  const observed=await r.json();
  if(observed?.id!==id||observed.subscription!==subId)return res.status(404).json({error:'Cobrança não encontrada'});
  const ref=await resolvePaymentReference(observed,provider);
  if(ref?.userId!==account.id||paymentCents(observed.value)!==planCents(ref.plan))return res.status(404).json({error:'Cobrança não encontrada'});
  const paid=paidStates.has(observed.status);
  if(paid){
   const state=await fixtureBillingRpc('acs_apply_verified_payment',{p_user_id:account.id,p_payment_id:id,p_plan:ref.plan,p_cents:planCents(ref.plan)});
   if(state!=='applied'&&state!=='duplicate')return res.status(503).json({error:'Pagamento não registrado'});
  }
  return res.status(200).json({success:true,paid,plan:ref.plan});
 } catch {return res.status(502).json({error:'Não foi possível confirmar a cobrança'});}
}
