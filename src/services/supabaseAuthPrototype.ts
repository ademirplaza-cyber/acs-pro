import type { SupabaseClient } from '@supabase/supabase-js';
import { UserRole, UserStatus, type User } from '../types';

type AuthProfile = Pick<User, 'id' | 'name' | 'email' | 'role' | 'status' | 'subscriptionExpiresAt' | 'acceptedTermsAt' | 'createdAt' | 'phone' | 'cns' | 'microarea' | 'equipe' | 'address' | 'cityState'>;

function parseProfile(raw: unknown): AuthProfile | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const { id, name, email, role, status } = value;
  if (typeof id !== 'string' || !id || typeof name !== 'string' || typeof email !== 'string' ||
      (role !== UserRole.AGENT && role !== UserRole.ADMIN) ||
      (status !== UserStatus.ACTIVE && status !== UserStatus.PENDING)) return null;
  // Project the allow-list; never carry credentials or unexpected properties to the client.
  const personalKeys = ['phone','cns','microarea','equipe','address','cityState'] as const;
  const ownFields = Object.fromEntries(personalKeys.filter(key=>typeof value[key]==='string').map(key=>[key,value[key]]));
  return { id, name, email, role, status, ...ownFields, ...(typeof value.subscriptionExpiresAt === 'string' && { subscriptionExpiresAt: value.subscriptionExpiresAt }),
    ...(typeof value.acceptedTermsAt === 'string' && { acceptedTermsAt: value.acceptedTermsAt }),
    ...(typeof value.createdAt === 'string' && { createdAt: value.createdAt }) };
}

/** Proof of concept; deliberately not connected to the current login routes. */
export function createSupabaseAuthPrototype(client: SupabaseClient<any, any, any>) {
  const readProfile = async (offerVerifiedClaim = false) => {
    const profile = await client.rpc('acs_auth_profile');
    if (profile.error) return null;
    if (profile.data !== null || !offerVerifiedClaim) return parseProfile(profile.data);
    // The database derives the email from a verified Auth identity, never from the form.
    const claim = await client.rpc('acs_claim_agent_profile');
    if (claim.error || claim.data !== true) return null;
    const linked = await client.rpc('acs_auth_profile');
    return linked.error ? null : parseProfile(linked.data);
  };
  return {
    async restore(): Promise<AuthProfile | null> {
      const identity = await client.auth.getUser();
      return identity.error || !identity.data.user ? null : readProfile();
    },
    async login(email: string, password: string): Promise<AuthProfile | null> {
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error || !data.session) return null;
      try {
        const safe = await readProfile(true);
        if (safe) return safe;
      } catch {
        // A valid Auth token without a usable business profile is not an app login.
      }
      await client.auth.signOut({ scope: 'local' });
      return null;
    },
    async logout(): Promise<void> {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
    },
  };
}
