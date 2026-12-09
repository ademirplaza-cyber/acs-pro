import { billingAccount, billingProvider, billingCheckoutOrigin, billingDatabase, planCents, parsePaymentReference, validSubscriptionId } from '../server/billingAccess.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });
  if (process.env.ACS_BILLING_ENABLED !== 'true') return res.status(503).json({ error: 'Cobrança em manutenção' });

  const { plan, cpfCnpj } = req.body ?? {};
  if ((plan !== 'monthly' && plan !== 'yearly') || (cpfCnpj != null &&
    (typeof cpfCnpj !== 'string' || !/^\d{11}$/.test(cpfCnpj)))) {
    return res.status(400).json({ error: 'Dados do plano ou cobrança inválidos' });
  }

  try {
    const account = await billingAccount(req);
    if (!account) return res.status(401).json({ error: 'Faça login para continuar' });
    const { id: userId, email: userEmail, name: userName } = account;
    const { key, url, sandbox } = billingProvider();
    const baseUrl = billingCheckoutOrigin();
    if (sandbox && !/@(?:example\.test|example\.com|example\.org|example\.net)$/.test(userEmail)) {
      return res.status(400).json({ error: 'No Sandbox use uma conta fictícia' });
    }
    const {origin:database,serviceKey} = billingDatabase();
    if(!serviceKey)return res.status(503).json({error:'Reserva temporariamente indisponível'});
    async function reserve(name:string,body:Record<string,string>){
      const r=await fetch(new URL('/rest/v1/rpc/'+name,database),{
        method:'POST',headers:{apikey:serviceKey!,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},
        body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000)
      });
      if(!r.ok)throw new Error('Reserva não confirmada');
      return r.json();
    }
    async function request(path:string,method='GET',body?:Record<string,unknown>){
      const r=await fetch(url+path,{method,headers:{access_token:key,'Content-Type':'application/json','User-Agent':'ACS-Top'},
        body:body&&JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000)});
      if(!r.ok){await r.body?.cancel();throw new Error('Asaas não confirmou a operação');}
      return r.json();
    }
    const isYearly=plan==='yearly';
    const cycle=isYearly?'YEARLY':'MONTHLY';
    const reservation=await reserve('acs_claim_checkout',{p_user_id:userId,p_plan:plan});
    let subscriptionId: string;
    let customerId: string;
    const customerPattern=/^cus_[a-z0-9_]{1,64}$/i;
    if(reservation?.state==='existing'&&validSubscriptionId(reservation.subscriptionId)){
      subscriptionId=reservation.subscriptionId;
      const stored=await request('/subscriptions/'+subscriptionId);
      const ref=parsePaymentReference(stored?.externalReference);
      if(stored?.id!==subscriptionId||stored?.status!=='ACTIVE'||stored?.deleted===true||
         !customerPattern.test(stored?.customer??'')||stored?.cycle!==cycle||ref?.userId!==userId||ref?.plan!==plan)
        return res.status(409).json({error:'A assinatura existente precisa ser conciliada'});
      customerId=stored.customer;
    }else if(reservation?.state==='claimed'){
      // If anything fails after this durable reservation, don't repeat the POST automatically.
      // Inspect the provider before resuming a reserved checkout.
      const customers=await request('/customers?email='+encodeURIComponent(userEmail));
      if(!Array.isArray(customers?.data)||customers.hasMore||customers.data.length>1)
        return res.status(409).json({error:'O cadastro no provedor precisa ser conciliado'});
      let customer=customers.data[0];
      if(customer&&(customer.externalReference!==userId||customer.email?.trim().toLowerCase()!==userEmail||
          (sandbox&&customer.notificationDisabled!==true)))
        return res.status(409).json({error:'O cadastro no provedor precisa ser conciliado'});
      if(!customer){
        customer=await request('/customers','POST',{name:userName||userEmail.split('@')[0],email:userEmail,
          externalReference:userId,...(sandbox&&{notificationDisabled:true}),...(cpfCnpj&&{cpfCnpj})});
      }
      if(!customerPattern.test(customer?.id??'')||customer.externalReference!==userId||
         (sandbox&&customer.notificationDisabled!==true))throw new Error('Cliente não conciliado');
      customerId=customer.id;
      if(cpfCnpj&&!customer.cpfCnpj)await request('/customers/'+customerId,'PUT',{cpfCnpj});
      const existing=await request('/subscriptions?customer='+customerId+'&limit=10');
      if(!Array.isArray(existing?.data)||existing.hasMore||existing.data.some((s:{status?:string;deleted?:boolean})=>
        s.status!=='INACTIVE'&&s.status!=='EXPIRED'&&s.deleted!==true))
        return res.status(409).json({error:'Já existe uma assinatura a conciliar'});
      const nextDueDate=new Date(Date.now()+86400000).toISOString().slice(0,10);
      const created=await request('/subscriptions','POST',{
        customer:customerId,billingType:'UNDEFINED',value:planCents(plan)/100,nextDueDate,cycle,
        description:isYearly?'ACS Top - Plano Anual (Recorrente)':'ACS Top - Plano Mensal (Recorrente)',
        externalReference:JSON.stringify({userId,plan}),
        callback:{successUrl:baseUrl+'/#/subscription?status=success',autoRedirect:true}
      });
      if(!validSubscriptionId(created?.id)||created.customer!==customerId||
          await reserve('acs_record_checkout',{p_user_id:userId,p_plan:plan,p_subscription_id:created.id})!==true)
        throw new Error('Assinatura não conciliada');
      subscriptionId=created.id;
    }else{
      return res.status(409).json({error:'Já existe uma assinatura em processamento ou a conciliar'});
    }
    const payments=await request('/subscriptions/'+subscriptionId+'/payments?limit=10&status=PENDING');
    const pending=Array.isArray(payments?.data)?payments.data.find((p:{status?:string;subscription?:string;customer?:string;invoiceUrl?:string})=>
      p.status==='PENDING'&&p.subscription===subscriptionId&&p.customer===customerId&&typeof p.invoiceUrl==='string'):null;
    if(!pending)return res.status(202).json({error:'Assinatura registrada; a cobrança ainda não está disponível'});
    const link = new URL(pending.invoiceUrl);
    const invoiceHosts=sandbox?['sandbox.asaas.com','www.sandbox.asaas.com']:['asaas.com','www.asaas.com'];
    if(link.protocol!=='https:'||!invoiceHosts.includes(link.hostname)||link.username||link.password||link.port)
      return res.status(502).json({ error:'O provedor não retornou um link válido' });
    return res.status(200).json({url:link.href,subscriptionId});
  } catch {
    return res.status(502).json({ error: 'Não foi possível confirmar o checkout. Não repita sem verificar a assinatura.' });
  }
}
