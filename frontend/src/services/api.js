const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const USER_TOKEN_KEY = 'driver-directory-user-token';
const ADMIN_TOKEN_KEY = 'driver-directory-admin-token';

export function getUserToken() {
  return localStorage.getItem(USER_TOKEN_KEY);
}

export function clearUserToken() {
  localStorage.removeItem(USER_TOKEN_KEY);
  localStorage.removeItem('driver-directory-auth');
}

export function getAdminToken() {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function clearAdminToken() {
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem('driver-directory-admin-auth');
}

async function parseErrorDetail(response, fallbackMessage) {
  let detail = `${fallbackMessage} (${response.status})`;
  try {
    const body = await response.json();
    if (body && body.error) detail = body.error;
  } catch {
    // Keep HTTP status message when response body is not JSON.
  }
  return detail;
}

async function requestWithAuth(url, token, onUnauthorized, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) {
    if (onUnauthorized) onUnauthorized();
    const message = await parseErrorDetail(response, 'Session expired');
    throw new Error(message);
  }
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response, 'Request failed'));
  }
  return response.json();
}

function getActiveDirectoryToken() {
  const isAdminRoute = window.location.pathname.replace(/\/$/, '') === '/admin';
  if (isAdminRoute && getAdminToken()) return getAdminToken();
  return getUserToken() || getAdminToken();
}

function directoryRequest(path, options = {}) {
  const token = getActiveDirectoryToken();
  const isAdminRoute = window.location.pathname.replace(/\/$/, '') === '/admin';
  return requestWithAuth(
    `${API_BASE_URL}${path}`,
    token,
    () => {
      if (isAdminRoute) {
        clearAdminToken();
        window.location.assign('/admin');
      } else {
        clearUserToken();
        clearAdminToken();
        window.location.assign('/');
      }
    },
    options
  );
}

function adminRequest(path, options = {}) {
  return requestWithAuth(
    `${API_BASE_URL}/admin${path}`,
    getAdminToken(),
    () => {
      clearAdminToken();
      window.location.assign('/admin');
    },
    options
  );
}

// --- User & Role-Based Authentication ---
export async function loginUser(email, password, role = 'user') {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, role })
  });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response, 'Sign in failed'));
  }
  const data = await response.json();
  if (data.user?.role === 'admin') {
    clearUserToken();
    localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
  } else {
    localStorage.setItem(USER_TOKEN_KEY, data.token);
  }
  return data;
}

export async function signupAccount({ name, email, password, role = 'user' }) {
  const response = await fetch(`${API_BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, role })
  });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response, 'Sign up failed'));
  }
  const data = await response.json();
  if (data.user?.role === 'admin') {
    localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
  } else {
    localStorage.setItem(USER_TOKEN_KEY, data.token);
  }
  return data;
}

export async function logoutUser() {
  const token = getUserToken();
  try {
    if (token) {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
    }
  } finally {
    clearUserToken();
  }
}

export function fetchCurrentUser() {
  return requestWithAuth(`${API_BASE_URL}/auth/me`, getUserToken(), clearUserToken);
}

// --- Admin Authentication ---
export async function loginAdmin(email, password) {
  const response = await fetch(`${API_BASE_URL}/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response, 'Admin sign in failed'));
  }
  const data = await response.json();
  localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
  return data;
}

export async function logoutAdmin() {
  const token = getAdminToken();
  try {
    if (token) {
      await fetch(`${API_BASE_URL}/admin/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
    }
  } finally {
    clearAdminToken();
  }
}

export function fetchCurrentAdmin() {
  return requestWithAuth(`${API_BASE_URL}/admin/me`, getAdminToken(), clearAdminToken);
}

// --- Public / Directory APIs (JWT-authenticated) ---
export function fetchCities() {
  return directoryRequest('/cities');
}

export function fetchAreas(cityId) {
  let path = '/areas';
  if (cityId && cityId !== 'all') {
    path += `?cityId=${encodeURIComponent(cityId)}`;
  }
  return directoryRequest(path);
}

export function fetchVehicleCategories() {
  return directoryRequest('/vehicle-categories');
}

export function fetchDrivers({ searchQuery, selectedCity, selectedArea, selectedCarCategory, selectedCategories, sortOption }) {
  const params = new URLSearchParams();
  if (searchQuery && searchQuery.trim()) params.append('search', searchQuery.trim());
  if (selectedCity && selectedCity !== 'all') params.append('cityId', selectedCity);
  if (selectedArea && selectedArea !== 'all') params.append('areaId', selectedArea);
  if (selectedCarCategory && selectedCarCategory !== 'all') params.append('carCategory', selectedCarCategory);
  if (selectedCategories && selectedCategories.length > 0) params.append('categories', selectedCategories.join(','));
  if (sortOption) params.append('sort', sortOption);

  return directoryRequest(`/drivers?${params.toString()}`);
}

export function updateDriverRating(id, rating) {
  return directoryRequest(`/drivers/${id}/rating`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rating })
  });
}

// --- Admin APIs ---
export function fetchAdminDrivers(search = '') {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  return adminRequest(`/drivers${query}`);
}

export function createAdminDriver(driver) {
  return adminRequest('/drivers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(driver)
  });
}

export function updateAdminDriver(id, driver) {
  return adminRequest(`/drivers/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(driver)
  });
}

export function deleteAdminDriver(id) {
  return adminRequest(`/drivers/${id}`, { method: 'DELETE' });
}

export function importAdminDrivers(file) {
  const formData = new FormData();
  formData.append('file', file);
  return adminRequest('/import', { method: 'POST', body: formData });
}

export async function downloadAdminFile(format) {
  const token = getAdminToken();
  const response = await fetch(`${API_BASE_URL}/admin/export.${format}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (response.status === 401) {
    clearAdminToken();
    window.location.assign('/admin');
    throw new Error('Admin session expired');
  }
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response, 'Export failed'));
  }
  const blob = await response.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `driver-directory.${format}`;
  link.click();
  URL.revokeObjectURL(link.href);
}
