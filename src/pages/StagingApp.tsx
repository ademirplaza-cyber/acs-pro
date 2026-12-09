import { useEffect, useRef, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { createSupabaseAuthPrototype } from '../services/supabaseAuthPrototype';
import { UserRole, type User } from '../types';
import { Login } from './Login';
import StagingEditor from './StagingEditor';

const stagedAuth = createSupabaseAuthPrototype(supabase);

export default function StagingApp() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<string | null>(null);
  const version = useRef(0);
  const refresh = async () => {
    const current = ++version.current;
    try {
      const profile = await stagedAuth.restore();
      if (current === version.current) setUser(profile);
    } catch {
      if (current === version.current) setUser(null);
    } finally {
      if (current === version.current) setLoading(false);
    }
  };
  useEffect(() => {
    void refresh();
    return () => { ++version.current; };
  }, []);
  useEffect(() => {
    let active = true;
    setSummary(null);
    if (!user) return;
    if (user.role === UserRole.ADMIN) {
      void supabase.rpc('acs_auth_admin_summary').then(({ data, error }) => {
        if (active) setSummary(error ? 'Gestão indisponível' : 'Contas de agente: ' + String(data));
      });
    } else {
      void Promise.all([
        supabase.from('families').select('id', { count: 'exact', head: true }),
        supabase.from('visits').select('id', { count: 'exact', head: true })
      ]).then(([families, visits]) => {
        if (active) setSummary(families.error || visits.error ? 'Consultas indisponíveis' :
          `Famílias próprias: ${families.count ?? 0} · Visitas próprias: ${visits.count ?? 0}`);
      });
    }
    return () => { active = false; };
  }, [user]);
  const login = async (email: string, password: string) => {
    const current = ++version.current;
    try {
      const profile = await stagedAuth.login(email, password);
      if (current !== version.current) return false;
      setUser(profile);
      return !!profile;
    } catch {
      if (current === version.current) setUser(null);
      return false;
    } finally {
      if (current === version.current) setLoading(false);
    }
  };
  const logout = () => {
    ++version.current;
    setUser(null);
    void stagedAuth.logout().catch(() => { setSummary('Não foi possível encerrar a sessão. Feche esta aba.'); });
  };
  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading: loading, isAuthenticated: !!user,
      register: async () => false, refreshUser: refresh }}>
      <aside className="bg-amber-100 p-3 text-center font-medium">Homologação do ACS Top · somente dados fictícios</aside>
      {loading ? <p className="p-6">Verificando a sessão de teste…</p> : !user ? <>
        {summary && <p role="alert" className="p-3">{summary}</p>}
        <Login stagingOnly />
      </> :
        <main className="p-8 space-y-4">
          <h1>{user.role === UserRole.ADMIN ? 'Gestão de teste' : 'Painel do agente de teste'}</h1>
          <p>{user.name}</p>
          {user.role !== UserRole.ADMIN && <p>Assinatura: {user.subscriptionExpiresAt
            ? (Date.parse(user.subscriptionExpiresAt) > Date.now() ? 'ativa' : 'vencida')
            : 'não verificada'}</p>}
          <p>{summary ?? 'Conferindo permissões…'}</p>
          {user.role === UserRole.AGENT && user.status === 'ACTIVE' && user.subscriptionExpiresAt &&
            Date.parse(user.subscriptionExpiresAt) > Date.now() && <StagingEditor key={user.id} />}
          <button onClick={logout}>Sair</button>
        </main>}
    </AuthContext.Provider>
  );
}
