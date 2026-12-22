/**
 * Live authentication client backed by Vercel Serverless API + Neon PostgreSQL.
 * Uses sessionStorage so closing the tab clears the session and requires login again.
 */

const TOKEN_KEY = 'drivers_contact_token_v1';
const SESSION_KEY = 'drivers_contact_session_v1';

// Clear any legacy persistent tokens from localStorage
try {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_KEY);
} catch {
  // ignore storage errors
}

export function getToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getAuthHeaders() {
  const token = getToken();
  return token
    ? {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      }
    : { 'Content-Type': 'application/json' };
}

function saveAuth(token, session) {
  try {
    if (token && session) {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    }
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getCurrentSession() {
  try {
    const token = getToken();
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!token || !raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function verifySession() {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch('/api/auth/me', {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      logout();
      return null;
    }
    const data = await res.json();
    if (data?.session) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(data.session));
      return data.session;
    }
    return null;
  } catch {
    return getCurrentSession();
  }
}

export async function loginAdmin({ identifier, password }) {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, adminOnly: true }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Invalid admin credentials.' };
    }
    saveAuth(data.token, data.session);
    return { ok: true, session: data.session };
  } catch {
    return { ok: false, error: 'Unable to reach server. Please try again.' };
  }
}

export async function loginUser({ email, password }) {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Invalid email or password.' };
    }
    saveAuth(data.token, data.session);
    return { ok: true, session: data.session };
  } catch {
    return { ok: false, error: 'Unable to reach server. Please try again.' };
  }
}

export async function registerUser({ name, email, password }) {
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Failed to create account.' };
    }
    saveAuth(data.token, data.session);
    return { ok: true, session: data.session };
  } catch {
    return { ok: false, error: 'Unable to reach server. Please try again.' };
  }
}

export function logout() {
  saveAuth(null, null);
}
