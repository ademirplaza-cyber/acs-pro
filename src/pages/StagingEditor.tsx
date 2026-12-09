import { useState } from 'react';
import { supabase } from '../lib/supabase';

const kinds = {
  families: { column: 'notes', title: 'Observação da família' },
  people: { column: 'name', title: 'Nome da pessoa' },
  visits: { column: 'observations', title: 'Observação da visita' }
} as const;
type Kind = keyof typeof kinds;
type Selected = { kind: Kind; id: string };
type Option = Selected & { text: string };
const optionsFor = async (kind: Kind): Promise<Option[]> => {
  const field = kinds[kind].column;
  const {data,error} = await supabase.from(kind).select(`id,${field}`).order('id').limit(10);
  if (error) throw error;
  return (data ?? []).flatMap(raw => {
    const row = raw as unknown as Record<string, unknown>;
    return typeof row.id === 'string' ? [{kind,id:row.id,text:String(row[field] ?? '')}] : [];
  });
};

export default function StagingEditor() {
  const [options,setOptions] = useState<Option[]>([]);
  const [selected,setSelected] = useState<Selected | null>(null);
  const [text,setText] = useState('');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const list = async () => {
    setBusy(true);setMessage('');
    try { setOptions((await Promise.all((Object.keys(kinds) as Kind[]).map(optionsFor))).flat()); }
    catch { setMessage('Não foi possível listar os registros de teste.'); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if(!selected || busy) return;
    const column = kinds[selected.kind].column;
    const value = text.trim();
    if (value.length > 500 || (selected.kind === 'people' && !value)) {
      setMessage('Preencha um valor válido, de até 500 caracteres.');
      return;
    }
    setBusy(true);setMessage('');
    try {
      const {data,error} = await supabase.from(selected.kind).update({[column]:value})
        .eq('id',selected.id).select('id').maybeSingle();
      if(error || !data) throw new Error('Gravação não confirmada');
      setOptions(os=>os.map(o=>o.kind===selected.kind && o.id===selected.id ? {...o,text:value}:o));
      setMessage('Alteração confirmada na homologação.');
    } catch { setMessage('A alteração não foi confirmada.'); }
    finally { setBusy(false); }
  };
  return <section aria-label="Edição de dados fictícios" className="space-y-3">
    <h2>Edição de dados fictícios</h2>
    <button type="button" disabled={busy} onClick={()=>void list()}>Listar registros de teste</button>
    <ul>{options.map(o=><li key={o.kind+o.id}><button type="button" disabled={busy}
      onClick={()=>{setSelected(o);setText(o.text);setMessage('');}}>
      {kinds[o.kind].title}: {o.id}</button></li>)}</ul>
    {selected && <><label htmlFor="fixture-edit">Novo valor de teste</label><textarea id="fixture-edit"
      value={text} maxLength={500} onChange={e=>setText(e.target.value)} disabled={busy} />
      <button type="button" disabled={busy} onClick={()=>void save()}>Salvar alteração de teste</button></>}
    {message && <p role="status">{message}</p>}
  </section>;
}
