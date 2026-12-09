// The retired password table is never part of a hosted recovery flow.
export function legacyRecoveryFixtureEnabled(): boolean {
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') return false;
  if (process.env.ACS_LOCAL_RECOVERY_FIXTURE !== 'true') return false;
  try {
    const u = new URL(process.env.SUPABASE_URL || '');
    return u.origin === 'http://127.0.0.1:4173' || u.origin === 'https://fixture.invalid';
  } catch { return false; }
}
