import { neon } from '@neondatabase/serverless';

export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL environment variable is not set.');
  }
  return neon(url);
}

export function mapDriverRow(row) {
  return {
    id: row.id,
    name: row.name,
    phones: Array.isArray(row.phones) ? row.phones : [],
    whatsapp: row.whatsapp || '',
    vehicles: Array.isArray(row.vehicles) ? row.vehicles : [],
    city: row.city,
    area: row.area,
    numberPlate: row.number_plate || 'COMMERCIAL',
    vehicleNumber: row.vehicle_number || '',
    categories: Array.isArray(row.categories) ? row.categories : [],
    vehicleQuality: row.vehicle_quality || 'UNKNOWN',
    driverBehavior: row.driver_behavior || 'UNKNOWN',
    rating: Number(row.rating) || 0,
    createdAt: row.created_at,
  };
}
