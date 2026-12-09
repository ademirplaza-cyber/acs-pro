import { useEffect,useState,useRef,type ReactNode } from 'react';
import { AuthContext } from './AuthContext';
import { supabase } from '../lib/supabase';
import { createSupabaseAuthPrototype } from '../services/supabaseAuthPrototype';
import type { User } from '../types';

const auth=createSupabaseAuthPrototype(supabase);
export const nativeAuthEnabled=import.meta.env.VITE_ACS_NATIVE_AUTH==='true';

/** Candidate: no fallback to the old browser-stored profile or password. */
export function NativeAuthProvider({children}:{children:ReactNode}) {
 const [user,setUser]=useState<User|null>(null);
 const [isLoading,setLoading]=useState(true);
 const v=useRef(0);
 const refresh=async()=>{
  const seq=++v.current;
  try { const profile=await auth.restore(); if(seq===v.current)setUser(profile); }
  catch { if(seq===v.current)setUser(null); }
  finally { if(seq===v.current)setLoading(false); }
 };
 useEffect(()=>{
  // Remove legacy credential cache; only native Auth session is trusted.
  localStorage.removeItem('acs_current_user');
  // Remove downloaded copies; leave queued, unsynced edits untouched for a reviewed migration.
  for(const key of Object.keys(localStorage)) {
   if(key.startsWith('families_cache_')||key.startsWith('visits_cache_'))localStorage.removeItem(key);
  }
  if('caches' in window)void caches.delete('supabase-api').catch(()=>{});
  void refresh();
  const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{
   if(event==='SIGNED_OUT'){++v.current;setUser(null);setLoading(false);}
  });
  return ()=>{++v.current;subscription.unsubscribe();};
 },[]);
 const login=async(email:string,password:string)=>{
  const seq=++v.current;
  try{const current=await auth.login(email,password);if(seq!==v.current)return false;setUser(current);return !!current;}
  catch{if(seq===v.current)setUser(null);return false;}
  finally{if(seq===v.current)setLoading(false);}
 };
 const logout=()=>{
  ++v.current;
  setUser(null);
  localStorage.removeItem('acs_current_user');
  void auth.logout().catch(()=>{ console.error('Sessão não pôde ser encerrada no servidor'); });
  window.location.hash='#/home';
 };
 return <AuthContext.Provider value={{user,isAuthenticated:!!user,isLoading,login,logout,
   refreshUser:refresh,register:async()=>false}}>{children}</AuthContext.Provider>;
}
