import { legacyRecoveryFixtureEnabled } from '../server/legacyRecoveryFixture';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!legacyRecoveryFixtureEnabled()) return res.status(410).json({ error: 'Use a recuperação da tela de login atual.' });
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

  const { email, code, newPassword } = req.body ?? {};
  if (typeof email !== 'string' || email.length > 254 || !email.trim().includes('@') ||
      typeof code !== 'string' || !/^\d{6}$/.test(code) ||
      typeof newPassword !== 'string' || !newPassword.trim() ||
      newPassword.length < 6 || newPassword.length > 256) {
    return res.status(400).json({ error: 'Verifique o e-mail, o código e a nova senha' });
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(500).json({ error: 'Configuração do servidor incompleta' });

  try {
    const result = await fetch(new URL('/rest/v1/rpc/acs_consume_reset_code', url), {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_email: email.trim().toLowerCase(), p_code: code, p_password: newPassword }),
    });
    if (!result.ok) throw new Error('Falha na operação de recuperação');
    if (await result.json() !== true) {
      return res.status(400).json({ error: 'Código inválido ou expirado. Solicite um novo.' });
    }
    return res.status(200).json({ message: 'Senha alterada com sucesso!' });
  } catch {
    console.error('Falha na redefinição de senha');
    return res.status(500).json({ error: 'Não foi possível redefinir a senha agora' });
  }
}
