import {createClient} from '@supabase/supabase-js';
const url='https://dxdwwfdwsqjezpefblpb.supabase.co';
const key='sb_publishable_SngiZzw6rgIwZhU_6MH_wA_DU6qdiuM';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({message:'Método não permitido.'});
 if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='homologacao-cobranca-acs-top')return res.status(503).json({message:'Esta consulta só existe na prévia isolada.'});
 const bearer=req.headers.authorization;
 if(typeof bearer!=='string'||!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(bearer))return res.status(401).json({message:'Conta de teste necessária.'});
 try{
  const supabase=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await supabase.auth.getUser(bearer.slice(7));
  if(error||data.user?.id!=='a070673c-5298-499b-85cb-b60ff3e1f731')return res.status(403).json({message:'Conta de teste não autorizada.'});
  const secret=process.env.ACS_BILLING_SANDBOX_ASAAS_API_KEY;
  if(!secret)return res.status(503).json({message:'A chave de testes ainda não está configurada nesta prévia.'});
  const only=await fetch('https://api-sandbox.asaas.com/v3/subscriptions?limit=1',{headers:{access_token:secret},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(only.body)await only.body.cancel();
  if(!only.ok)return res.status(502).json({message:'O Asaas Sandbox recusou a consulta de leitura.',providerStatus:only.status});
  return res.status(200).json({ok:true});
 }catch{return res.status(502).json({message:'Não foi possível consultar o Asaas Sandbox.'});}
}
