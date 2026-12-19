import { getSql } from '../_lib/db.js';
import { requireAuth, requireAdmin, setCors } from '../_lib/auth.js';

export default async function handler(req, res) {
  setCors(res);
  const sql = getSql();

  if (req.method === 'GET') {
    const payload = requireAuth(req, res);
    if (!payload) return;

    try {
      const rows = await sql`SELECT name FROM custom_vehicles ORDER BY id ASC`;
      return res.status(200).json({ vehicles: rows.map((r) => r.name) });
    } catch (err) {
      console.error('GET /api/vehicles error:', err);
      return res.status(500).json({ error: 'Failed to load custom vehicles.' });
    }
  }

  if (req.method === 'POST') {
    const payload = requireAdmin(req, res);
    if (!payload) return;

    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const name = String(body.name || '').trim();
      if (!name) {
        return res.status(400).json({ error: 'Vehicle name is required.' });
      }

      await sql`
        INSERT INTO custom_vehicles (name)
        VALUES (${name})
        ON CONFLICT (name) DO NOTHING
      `;

      const rows = await sql`SELECT name FROM custom_vehicles ORDER BY id ASC`;
      return res.status(201).json({ vehicles: rows.map((r) => r.name) });
    } catch (err) {
      console.error('POST /api/vehicles error:', err);
      return res.status(500).json({ error: 'Failed to save custom vehicle.' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
