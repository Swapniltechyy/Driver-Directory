/**
 * Live data client backed by Vercel Serverless API + Neon PostgreSQL.
 */
import { getAuthHeaders } from './auth';

async function handleResponse(res, fallbackMessage) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || fallbackMessage);
  }
  return data;
}

export async function fetchDrivers() {
  const res = await fetch('/api/drivers', {
    headers: getAuthHeaders(),
  });
  const data = await handleResponse(res, 'Failed to load driver records.');
  return Array.isArray(data.drivers) ? data.drivers : [];
}

export async function createDriverApi(driver) {
  const res = await fetch('/api/drivers', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(driver),
  });
  const data = await handleResponse(res, 'Failed to save driver record.');
  return data.driver;
}

export async function updateDriverApi(driver) {
  const res = await fetch(`/api/drivers/${encodeURIComponent(driver.id)}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(driver),
  });
  const data = await handleResponse(res, 'Failed to update driver record.');
  return data.driver;
}

export async function deleteDriverApi(id) {
  const res = await fetch(`/api/drivers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  return handleResponse(res, 'Failed to delete driver record.');
}

export async function importDriversApi(records, mode = 'append') {
  const res = await fetch('/api/drivers/import', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ records, mode }),
  });
  const data = await handleResponse(res, 'Failed to import records.');
  return Array.isArray(data.drivers) ? data.drivers : [];
}

export async function fetchCustomVehicles() {
  const res = await fetch('/api/vehicles', {
    headers: getAuthHeaders(),
  });
  const data = await handleResponse(res, 'Failed to load custom vehicles.');
  return Array.isArray(data.vehicles) ? data.vehicles : [];
}

export async function addCustomVehicleApi(name) {
  const res = await fetch('/api/vehicles', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ name }),
  });
  const data = await handleResponse(res, 'Failed to save custom vehicle.');
  return Array.isArray(data.vehicles) ? data.vehicles : [];
}
