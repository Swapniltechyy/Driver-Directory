import { getSql, mapDriverRow } from '../../_lib/db.js';
import { requireAdmin, setCors } from '../../_lib/auth.js';

export default async function handler(req, res) {
  setCors(res);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const payload = requireAdmin(req, res);
  if (!payload) return;

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const records = Array.isArray(body.records) ? body.records : [];
    const mode = body.mode === 'replace' ? 'replace' : 'append';

    if (records.length === 0) {
      return res.status(400).json({ error: 'No records provided to import.' });
    }

    const sql = getSql();

    if (mode === 'replace') {
      await sql`DELETE FROM drivers`;
    }

    const vehicleSet = new Set();

    for (const d of records) {
      const id = d.id || `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const phones = Array.isArray(d.phones) ? d.phones : [];
      const vehicles = Array.isArray(d.vehicles) ? d.vehicles : [];
      const categories = Array.isArray(d.categories) ? d.categories : ['Driver'];

      vehicles.forEach((v) => {
        const cleanV = String(v || '').trim();
        if (cleanV && cleanV !== 'Unspecified') vehicleSet.add(cleanV);
      });

      await sql`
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
        ON CONFLICT (id) DO NOTHING
      `;
    }

    for (const cleanV of vehicleSet) {
      await sql`
        INSERT INTO custom_vehicles (name)
        VALUES (${cleanV})
        ON CONFLICT (name) DO NOTHING
      `;
    }

    const rows = await sql`SELECT * FROM drivers ORDER BY created_at DESC`;
    return res.status(200).json({ drivers: rows.map(mapDriverRow) });
  } catch (err) {
    console.error('POST /api/drivers/import error:', err);
    return res.status(500).json({ error: 'Failed to import records.' });
  }
}
