import { INITIAL_DRIVERS } from '../data/constants';

const DRIVERS_KEY = 'drivers_contact_records_v1';
const ADMIN_AUTH_KEY = 'drivers_contact_admin_auth_v1';

export function loadDrivers() {
  try {
    const raw = localStorage.getItem(DRIVERS_KEY);
    if (!raw) {
      localStorage.setItem(DRIVERS_KEY, JSON.stringify(INITIAL_DRIVERS));
      return INITIAL_DRIVERS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_DRIVERS;
  } catch {
    return INITIAL_DRIVERS;
  }
}

export function saveDrivers(drivers) {
  try {
    localStorage.setItem(DRIVERS_KEY, JSON.stringify(drivers));
  } catch (err) {
    console.error('Failed to save drivers:', err);
  }
}

export function resetDrivers() {
  saveDrivers(INITIAL_DRIVERS);
  return INITIAL_DRIVERS;
}

export function loadAdminAuth() {
  try {
    return sessionStorage.getItem(ADMIN_AUTH_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAdminAuth(isAuthenticated) {
  try {
    if (isAuthenticated) {
      sessionStorage.setItem(ADMIN_AUTH_KEY, 'true');
    } else {
      sessionStorage.removeItem(ADMIN_AUTH_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
