const STAGING_ORIGIN = 'https://dxdwwfdwsqjezpefblpb.supabase.co';
export function assertStagingTarget(rawUrl: string, key: string) {
  const u = new URL(rawUrl);
  const local = u.origin === 'http://127.0.0.1:4173' && key === 'fixture-publishable-local';
  const hosted = u.origin === STAGING_ORIGIN && key.startsWith('sb_publishable_');
  if ((!local && !hosted) || u.username || u.password || u.search || u.hash || u.pathname !== '/') {
    throw new Error('A homologação só pode usar o Supabase de testes ou a base fictícia local.');
  }
}
export const stagingAuthEnabled = import.meta.env.VITE_ACS_STAGING_AUTH === 'true';
