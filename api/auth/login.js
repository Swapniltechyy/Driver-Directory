import bcrypt from 'bcryptjs';
import { getSql } from '../_lib/db.js';
import { signToken, setCors } from '../_lib/auth.js';

export default async function handler(req, res) {
  setCors(res);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const identifier = String(body.identifier || body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const requireAdminRole = Boolean(body.adminOnly);

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Please enter both email/username and password.' });
    }

    if (!process.env.DATABASE_URL) {
      return res.status(500).json({
        error: 'DATABASE_URL is missing in Vercel Environment Variables. Add it and redeploy.',
      });
    }
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        error: 'JWT_SECRET is missing in Vercel Environment Variables. Add it and redeploy.',
      });
    }

    const sql = getSql();
    const rows = await sql`
      SELECT id, name, email, username, password_hash, role
      FROM users
      WHERE LOWER(email) = ${identifier} OR LOWER(COALESCE(username, '')) = ${identifier}
      LIMIT 1
    `;

    const user = rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if (requireAdminRole && user.role !== 'admin') {
      return res.status(403).json({ error: 'This account does not have admin access.' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = signToken(user);
    return res.status(200).json({
      token,
      session: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({
      error: `Server error during sign in: ${err?.code || err?.message || 'Unknown error'}`,
    });
  }
}
