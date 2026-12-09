import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
 plugins:[react()],
 define:{
  'import.meta.env.VITE_ACS_STAGING_AUTH':'"true"',
  'import.meta.env.VITE_SUPABASE_URL':'"https://dxdwwfdwsqjezpefblpb.supabase.co"',
  'import.meta.env.VITE_SUPABASE_ANON_KEY':'"sb_publishable_SngiZzw6rgIwZhU_6MH_wA_DU6qdiuM"'
 },
 build:{sourcemap:false}
});
