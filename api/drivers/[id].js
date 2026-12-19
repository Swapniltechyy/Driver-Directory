import { getSql, mapDriverRow } from '../../_lib/db.js';
import { requireAdmin, setCors } from '../../_lib/auth.js';

export default async function handler(req, res) {
  setCors(res);
  const { id } = req.query;

  if (!id) {
    return res.status(400).json({ error: 'Driver id is required.' });
  }

  const sql = getSql();

  if (req.method === 'PUT') {
    const payload = requireAdmin(req, res);
    if (!payload) return;

    try {
      const d = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const phones = Array.isArray(d.phones) ? d.phones : [];
      const vehicles = Array.isArray(d.vehicles) ? d.vehicles : [];
      const categories = Array.isArray(d.categories) ? d.categories : ['Driver'];

      const rows = await sql`
        UPDATE drivers
        SET
          name = ${String(d.name || '').trim()},
          phones = ${phones},
          whatsapp = ${String(d.whatsapp || '').trim()},
          vehicles = ${vehicles},
          city = ${String(d.city || '').trim()},
          area = ${String(d.area || '').trim()},
          number_plate = ${d.numberPlate === 'PRIVATE' ? 'PRIVATE' : 'COMMERCIAL'},
          vehicle_number = ${String(d.vehicleNumber || '').trim().toUpperCase()},
          categories = ${categories},
          vehicle_quality = ${String(d.vehicleQuality || 'UNKNOWN').toUpperCase()},
          driver_behavior = ${String(d.driverBehavior || 'UNKNOWN').toUpperCase()},
          rating = ${Number(d.rating) || 0},
          updated_at = NOW()
        WHERE id = ${id}
        RETURNING *
      `;

      if (rows.length === 0) {
        return res.status(404).json({ error: 'Driver record not found.' });
      }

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

      return res.status(200).json({ driver: mapDriverRow(rows[0]) });
    } catch (err) {
      console.error('PUT /api/drivers/[id] error:', err);
      return res.status(500).json({ error: 'Failed to update driver record.' });
    }
  }

  if (req.method === 'DELETE') {
    const payload = requireAdmin(req, res);
    if (!payload) return;

    try {
      await sql`DELETE FROM drivers WHERE id = ${id}`;
      return res.status(200).json({ ok: true, id });
    } catch (err) {
      console.error('DELETE /api/drivers/[id] error:', err);
      return res.status(500).json({ error: 'Failed to delete driver record.' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
