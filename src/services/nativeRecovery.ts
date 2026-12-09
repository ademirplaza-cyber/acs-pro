import type { SupabaseClient } from '@supabase/supabase-js';

/** Supabase Auth recovery by email OTP. Configure the recovery template with {{ .Token }}.
 *  Pass a dedicated, non-persistent client. Never uses the old password table.
 */
export function createNativeRecovery(client: SupabaseClient, mode: 'recover' | 'activate' = 'recover') {
  let confirmedSubject: string | null = null;
  const validEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  return {
    async request(rawEmail: string): Promise<boolean> {
      confirmedSubject=null;
      const email=rawEmail.trim().toLowerCase();
      if(!validEmail(email))return false;
      const {error}=mode==='activate'
        ? await client.auth.signInWithOtp({email,options:{shouldCreateUser:true}})
        : await client.auth.resetPasswordForEmail(email);
      return !error;
    },
    async verify(rawEmail: string, code: string): Promise<boolean> {
      confirmedSubject=null;
      const email=rawEmail.trim().toLowerCase();
      if(!validEmail(email)||!/^\d{6,10}$/.test(code))return false;
      const {data,error}=await client.auth.verifyOtp({email,token:code,type:mode==='activate'?'email':'recovery'});
      if(error||!data.session||!data.user?.id||data.user.email?.toLowerCase()!==email)return false;
      confirmedSubject=data.user.id;
      return true;
    },
    async update(password: string): Promise<boolean> {
      if(!confirmedSubject||password.length<12||new TextEncoder().encode(password).length>72||!password.trim())return false;
      const subject=confirmedSubject;
      confirmedSubject=null;
      try {
        const identity=await client.auth.getUser();
        if(identity.error||identity.data.user?.id!==subject)return false;
        const result=await client.auth.updateUser({password});
        return !result.error;
      } catch {
        return false;
      } finally {
        await client.auth.signOut({scope:'local'}).catch(() => {});
      }
    },
    async cancel(): Promise<void> {
      confirmedSubject=null;
      await client.auth.signOut({scope:'local'});
    }
  };
}
