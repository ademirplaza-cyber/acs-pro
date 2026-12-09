import { createClient } from '@supabase/supabase-js';
import type { VercelRequest } from '@vercel/node';

export type BillingAccount = { id: string; email: string; name: string };
export const isUuid = (v: unknown): v is string => typeof v==='string' &&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const validPaymentId = (v: unknown): v is string => typeof v==='string' && /^pay_[a-z0-9_]{1,64}$/i.test(v);
export const validSubscriptionId=(v: unknown): v is string => typeof v==='string'&&/^sub_[a-z0-9_]{1,64}$/i.test(v);
export const paidStates = new Set(['CONFIRMED','RECEIVED','RECEIVED_IN_CASH']);
export function parsePaymentReference(raw: unknown): { userId: string; plan: 'monthly' | 'yearly' } | null {
 try {
  if(typeof raw!=='string'||raw.length>300)return null;
  const o=JSON.parse(raw);
  return isUuid(o?.userId)&&(o.plan==='monthly'||o.plan==='yearly')?{userId:o.userId,plan:o.plan}:null;
 } catch { return null; }
}
type PaymentReference = NonNullable<ReturnType<typeof parsePaymentReference>>;

// Asaas issues a new payment for each cycle. Identify it through its subscription
// even when the payment itself has no externalReference.
export async function resolvePaymentReference(payment: unknown, provider: {key:string;url:string}): Promise<PaymentReference|null> {
 if(typeof payment!=='object'||payment===null)return null;
 const p=payment as Record<string,unknown>;
 const direct=parsePaymentReference(p.externalReference);
 if(p.subscription==null||p.subscription==='')return direct;
 if(!validSubscriptionId(p.subscription)||
    typeof p.customer!=='string'||!/^cus_[a-z0-9_]{1,64}$/i.test(p.customer))return null;
 if(p.externalReference!=null&&p.externalReference!==''&&!direct)return null;
 const response=await fetch(`${provider.url}/subscriptions/${p.subscription}`,{
  headers:{access_token:provider.key},redirect:'error',signal:AbortSignal.timeout(8000)
 });
 if(response.status===404)return null;
 if(!response.ok)throw new Error('Não foi possível verificar a recorrência');
 const source=await response.json();
 const ref=parsePaymentReference(source?.externalReference);
 if(source?.id!==p.subscription||source?.customer!==p.customer||!ref||
    source.cycle!==(ref.plan==='yearly'?'YEARLY':'MONTHLY')||
    (direct&&(direct.userId!==ref.userId||direct.plan!==ref.plan)))return null;
 return ref;
}
export function paymentCents(raw: unknown): number | null {
 if(typeof raw!=='number'||!Number.isFinite(raw)||raw<=0)return null;
 const cents=Math.round(raw*100);
 return Math.abs(raw*100-cents)<1e-7?cents:null;
}
export const planCents=(plan:PaymentReference['plan'])=>plan==='yearly'?9990:990;
const SANDBOX_DB = 'https://dxdwwfdwsqjezpefblpb.supabase.co';
const LIVE_DB = 'https://sjegmnqvdkbhazjbtshk.supabase.co';
const sandboxMode = () => process.env.ACS_BILLING_SANDBOX_ONLY !== 'false';

function checkoutOrigin(raw: string | undefined) {
 if(!raw)throw new Error('Endereço do banco ausente');
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.pathname!=='/'||u.username||u.password||u.search||u.hash)throw new Error('Banco não autorizado');
 return u.origin;
}

export function billingDatabase() {
 const staging=sandboxMode();
 const origin=checkoutOrigin(staging?process.env.ACS_BILLING_SANDBOX_SUPABASE_URL:process.env.SUPABASE_URL);
 const fixture=process.env.NODE_ENV==='test'&&origin==='https://fixture.invalid';
 if(staging&&origin!==SANDBOX_DB&&!fixture)throw new Error('Sandbox deve usar o banco isolado');
 if(!staging&&(process.env.VERCEL_ENV!=='production'||origin!==LIVE_DB))
  throw new Error('Cobrança real exige implantação e banco de produção');
 return {
  origin,
  publicKey:staging?process.env.ACS_BILLING_SANDBOX_SUPABASE_PUBLISHABLE_KEY:process.env.SUPABASE_PUBLISHABLE_KEY,
  serviceKey:staging?process.env.ACS_BILLING_SANDBOX_SUPABASE_SERVICE_ROLE_KEY:process.env.SUPABASE_SERVICE_ROLE_KEY
 };
}
export function billingCheckoutOrigin() {
 if(!sandboxMode())return 'https://acstop.com.br';
 const value=checkoutOrigin(process.env.ACS_BILLING_SANDBOX_APP_ORIGIN);
 if(process.env.NODE_ENV==='test' && value==='https://billing-fixture.invalid')return value;
 if(!/^https:\/\/[a-z0-9-]+-ademirplaza-cybers-projects\.vercel\.app$/.test(value))
  throw new Error('Retorno do Sandbox exige uma prévia do projeto');
 return value;
}
export function billingWebhookToken() {
 return sandboxMode()?process.env.ACS_BILLING_SANDBOX_WEBHOOK_TOKEN:process.env.ASAAS_WEBHOOK_TOKEN;
}

export async function billingAccount(req: VercelRequest): Promise<BillingAccount | null> {
 const auth=req.headers.authorization;
 if(typeof auth!=='string'||!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(auth))return null;
 const {origin:url,publicKey:key}=billingDatabase();
 if(!url||!key?.startsWith('sb_publishable_'))throw new Error('Configuração de autenticação ausente');
 const client=createClient(url,key,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await client.auth.getUser(auth.slice(7));
 const u=data.user;
 if(error||!u?.email||!u.email_confirmed_at)return null;
 const profile=await client.rpc('acs_auth_profile');
 const p=profile.data;
 if(profile.error||!isUuid(p?.id)||p.role!=='AGENT'||
  p.status!=='ACTIVE'||typeof p.name!=='string'||
  typeof p.email!=='string'||p.email.trim().toLowerCase()!==u.email.trim().toLowerCase())return null;
 return {id:p.id,email:u.email.trim().toLowerCase(),name:p.name};
}
export function billingProvider() {
 const staging=sandboxMode();
 billingDatabase();
 const live='https://api.asaas.com';
 const test='https://api-sandbox.asaas.com';
 const key=staging?process.env.ACS_BILLING_SANDBOX_ASAAS_API_KEY:process.env.ASAAS_API_KEY;
 const endpoint=new URL(process.env.ASAAS_API_URL || (staging?test:live)+'/v3');
 if(!key||endpoint.origin!==(staging?test:live)||
   endpoint.pathname.replace(/\/$/,'')!=='/v3'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash) {
   throw new Error('Configuração do provedor inválida para este ambiente');
 }
 return { key,url:endpoint.origin+'/v3', sandbox:staging };
}
