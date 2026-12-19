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
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!name) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const sql = getSql();
    const existing = await sql`
      SELECT id FROM users WHERE LOWER(email) = ${email} LIMIT 1
    `;
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const id = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const passwordHash = await bcrypt.hash(password, 10);

    const rows = await sql`
      INSERT INTO users (id, name, email, username, password_hash, role)
      VALUES (${id}, ${name}, ${email}, NULL, ${passwordHash}, 'user')
      RETURNING id, name, email, role
    `;

    const user = rows[0];
    const token = signToken(user);

    return res.status(201).json({
      token,
      session: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Server error during sign up.' });
  }
}
