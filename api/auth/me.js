import { requireAuth, setCors } from '../_lib/auth.js';

export default async function handler(req, res) {
  setCors(res);

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const payload = requireAuth(req, res);
  if (!payload) return;

  return res.status(200).json({
    session: {
      id: payload.sub,
      name: payload.name,
      email: payload.email,
      role: payload.role,
    },
  });
}
