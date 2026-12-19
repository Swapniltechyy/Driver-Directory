import { getSql, mapDriverRow } from '../_lib/db.js';
import { requireAuth, requireAdmin, setCors } from '../_lib/auth.js';

export default async function handler(req, res) {
  setCors(res);
  const sql = getSql();

  if (req.method === 'GET') {
    const payload = requireAuth(req, res);
    if (!payload) return;

    try {
      const rows = await sql`
        SELECT * FROM drivers
        ORDER BY created_at DESC
      `;
      return res.status(200).json({ drivers: rows.map(mapDriverRow) });
    } catch (err) {
      console.error('GET /api/drivers error:', err);
      return res.status(500).json({ error: 'Failed to load driver records.' });
    }
  }

  if (req.method === 'POST') {
    const payload = requireAdmin(req, res);
    if (!payload) return;

    try {
      const d = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const id = d.id || `drv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const phones = Array.isArray(d.phones) ? d.phones : [];
      const vehicles = Array.isArray(d.vehicles) ? d.vehicles : [];
      const categories = Array.isArray(d.categories) ? d.categories : ['Driver'];

      const rows = await sql`
        INSERT INTO drivers (
          id, name, phones, whatsapp, vehicles, city, area,
          number_plate, vehicle_number, categories,
          vehicle_quality, driver_behavior, rating, updated_at
        )
        VALUES (
          ${id},
          ${String(d.name || '').trim()},
          ${phones},
          ${String(d.whatsapp || '').trim()},
          ${vehicles},
          ${String(d.city || '').trim()},
          ${String(d.area || '').trim()},
          ${d.numberPlate === 'PRIVATE' ? 'PRIVATE' : 'COMMERCIAL'},
          ${String(d.vehicleNumber || '').trim().toUpperCase()},
          ${categories},
          ${String(d.vehicleQuality || 'UNKNOWN').toUpperCase()},
          ${String(d.driverBehavior || 'UNKNOWN').toUpperCase()},
          ${Number(d.rating) || 0},
          NOW()
        )
        RETURNING *
      `;

      // Automatically save any custom vehicles
      for (const v of vehicles) {
        const cleanV = String(v || '').trim();
        if (cleanV && cleanV !== 'Unspecified') {
          await sql`
            INSERT INTO custom_vehicles (name)
            VALUES (${cleanV})
            ON CONFLICT (name) DO NOTHING
          `;
        }
      }

      return res.status(201).json({ driver: mapDriverRow(rows[0]) });
    } catch (err) {
      console.error('POST /api/drivers error:', err);
      return res.status(500).json({ error: 'Failed to save driver record.' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
