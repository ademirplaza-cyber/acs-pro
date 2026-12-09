import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { UserStatus } from '../types';

type Agent = { id: string; name: string; email: string; status: UserStatus; subscription_expires_at: string | null };
const labels: Record<UserStatus, string> = {ACTIVE:'Ativo',PENDING:'Pendente',BLOCKED:'Bloqueado'};

export default function NativeAdmin() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = useCallback(async (start: number) => {
    setLoading(true);
    try {
      const result = await supabase.rpc('acs_admin_agents', {p_offset:start});
      if (result.error || !Array.isArray(result.data)) throw new Error();
      setAgents(result.data);
    } catch {
      setAgents([]);
      setMessage('Não foi possível carregar as contas de agentes.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(offset); }, [load, offset]);
  const change = async (agent: Agent, next: UserStatus) => {
    if (busy || !window.confirm(`${next===UserStatus.ACTIVE?'Ativar':'Bloquear'} esta conta de agente?`)) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await supabase.rpc('acs_admin_set_agent_status',{p_id:agent.id,p_expected:agent.status,p_next:next});
      if (result.error) throw new Error();
      setMessage(result.data===true?'Situação da conta atualizada.':'A conta já mudou. Confira a lista atualizada.');
      await load(offset);
    } catch { setMessage('Não foi possível mudar a situação da conta.'); }
    finally { setBusy(false); }
  };
  return <section className="mx-auto max-w-5xl rounded-2xl bg-white p-5 shadow-sm">
    <h1 className="text-xl font-bold text-slate-900">Gestão de agentes</h1>
    <p className="my-2 text-sm text-slate-600">Este painel não exibe prontuários nem senhas. Alterações de cobrança não são feitas nesta tela.</p>
    {message && <p role="status" className="my-3 text-sm">{message}</p>}
    {loading ? <p>Carregando agentes…</p> : <ul className="divide-y divide-slate-200">
      {agents.map(agent => <li key={agent.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><p className="font-medium">{agent.name}</p><p className="break-all text-sm text-slate-600">{agent.email} · {labels[agent.status] ?? 'Situação não reconhecida'}</p>
        {agent.subscription_expires_at && <p className="text-sm text-slate-600">Assinatura até {new Date(agent.subscription_expires_at).toLocaleDateString('pt-BR')}</p>}</div>
        {agent.status in labels && <div className="flex gap-2">
          {agent.status!==UserStatus.ACTIVE && <button className="rounded border px-3 py-1.5" disabled={busy} onClick={() => void change(agent,UserStatus.ACTIVE)}>Ativar</button>}
          {agent.status!==UserStatus.BLOCKED && <button className="rounded border px-3 py-1.5" disabled={busy} onClick={() => void change(agent,UserStatus.BLOCKED)}>Bloquear</button>}
        </div>}
      </li>)}
      {!agents.length && <li className="py-3">Nenhuma conta nesta página.</li>}
    </ul>}
    <div className="mt-4 flex gap-4">
      <button disabled={loading||busy||!offset} onClick={() => {setMessage('');setOffset(offset-100);}} className="rounded border px-3 py-1.5 disabled:opacity-40">Anterior</button>
      <button disabled={loading||busy||agents.length<100} onClick={() => {setMessage('');setOffset(offset+100);}} className="rounded border px-3 py-1.5 disabled:opacity-40">Próxima</button>
    </div>
  </section>;
}
