import {spawnSync} from 'node:child_process';
if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='homologacao-cobranca-acs-top'){
 console.error('Este build é exclusivo da prévia de homologação. Não publicar em produção.');
 process.exit(1);
}
const env={...process.env,
 VITE_SUPABASE_URL:'https://dxdwwfdwsqjezpefblpb.supabase.co',
 VITE_SUPABASE_ANON_KEY:'sb_publishable_SngiZzw6rgIwZhU_6MH_wA_DU6qdiuM',
 VITE_ACS_NATIVE_AUTH:'true',VITE_ACS_NATIVE_OTP:'false',
 VITE_ACS_STAGING_AUTH:'false',VITE_ACS_PRIVATE_PILOT:'false',VITE_ACS_RELEASE_TEST:'true',
};
for(const cmd of ['tsc','vite']){
 const args=cmd==='vite'?['build']:[];
 const p=spawnSync('./node_modules/.bin/'+cmd,args,{env,stdio:'inherit'});
 if(p.status!==0)process.exit(p.status||1);
}
