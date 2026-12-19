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

    const normalized = records.map((d, idx) => ({
      id: String(d.id || `imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`),
      name: String(d.name || 'Unnamed Contact').trim(),
      phones: Array.isArray(d.phones) ? d.phones.map((p) => String(p).trim()).filter(Boolean) : [],
      whatsapp: String(d.whatsapp || '').trim(),
      vehicles: Array.isArray(d.vehicles)
        ? d.vehicles.map((v) => String(v).trim()).filter(Boolean)
        : [],
      city: String(d.city || 'Unknown').trim(),
      area: String(d.area || 'Main Stand').trim(),
      number_plate: String(d.numberPlate || '').toUpperCase() === 'PRIVATE' ? 'PRIVATE' : 'COMMERCIAL',
      vehicle_number: String(d.vehicleNumber || '').trim().toUpperCase(),
      categories: Array.isArray(d.categories) && d.categories.length > 0
        ? d.categories.map((c) => String(c).trim()).filter(Boolean)
        : ['Driver'],
      vehicle_quality: String(d.vehicleQuality || 'UNKNOWN').toUpperCase(),
      driver_behavior: String(d.driverBehavior || 'UNKNOWN').toUpperCase(),
      rating: Math.max(0, Math.min(5, Math.round(Number(d.rating) || 0))),
    }));

    const vehicleSet = new Set();
    normalized.forEach((d) => {
      d.vehicles.forEach((v) => {
        if (v && v !== 'Unspecified') vehicleSet.add(v);
      });
    });
    const uniqueVehicles = Array.from(vehicleSet);

    if (mode === 'replace') {
      await sql`DELETE FROM drivers`;
    }

    const payloadJson = JSON.stringify(normalized);

    // Single bulk insert — handles hundreds/thousands of rows in <100ms
    await sql`
      INSERT INTO drivers (
        id, name, phones, whatsapp, vehicles, city, area,
        number_plate, vehicle_number, categories,
        vehicle_quality, driver_behavior, rating, updated_at
      )
      SELECT
        r.id,
        r.name,
        COALESCE(ARRAY(SELECT jsonb_array_elements_text(r.phones)), '{}'::text[]),
        r.whatsapp,
        COALESCE(ARRAY(SELECT jsonb_array_elements_text(r.vehicles)), '{}'::text[]),
        r.city,
        r.area,
        r.number_plate,
        r.vehicle_number,
        COALESCE(ARRAY(SELECT jsonb_array_elements_text(r.categories)), '{Driver}'::text[]),
        r.vehicle_quality,
        r.driver_behavior,
        r.rating,
        NOW()
      FROM jsonb_to_recordset(${payloadJson}::jsonb) AS r(
        id text,
        name text,
        phones jsonb,
        whatsapp text,
        vehicles jsonb,
        city text,
        area text,
        number_plate text,
        vehicle_number text,
        categories jsonb,
        vehicle_quality text,
        driver_behavior text,
        rating smallint
      )
      ON CONFLICT (id) DO NOTHING
    `;

    if (uniqueVehicles.length > 0) {
      await sql`
        INSERT INTO custom_vehicles (name)
        SELECT DISTINCT v
        FROM unnest(${uniqueVehicles}::text[]) AS v
        ON CONFLICT (name) DO NOTHING
      `;
    }

    const rows = await sql`SELECT * FROM drivers ORDER BY created_at DESC`;
    return res.status(200).json({ drivers: rows.map(mapDriverRow) });
  } catch (err) {
    console.error('POST /api/drivers/import error:', err);
    return res.status(500).json({
      error: `Failed to import records: ${err?.code || err?.message || 'Unknown error'}`,
    });
  }
}
