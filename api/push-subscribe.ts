import type { VercelRequest, VercelResponse } from '@vercel/node';

// Retired until notification delivery has authenticated callers and verified recipient scope.
export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(503).json({error:'Notificações push temporariamente indisponíveis.'});
}
