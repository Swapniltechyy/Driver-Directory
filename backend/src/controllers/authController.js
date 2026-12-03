const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { computeExpiryDate, signAdminToken, signUserToken } = require('../lib/jwt');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeRole(rawRole, fallback = 'user') {
  const value = String(rawRole || fallback).trim().toLowerCase();
  return value === 'admin' || value === 'user' ? value : null;
}

exports.signup = async (req, res) => {
  try {
    const rawEmail = req.body?.email ?? req.body?.username ?? '';
    const email = String(rawEmail).trim().toLowerCase();
    const name = String(req.body?.name ?? '').trim();
    const password = String(req.body?.password ?? '');
    const role = normalizeRole(req.body?.role, 'user');

    if (!role) {
      return res.status(400).json({ error: 'Role must be either user or admin' });
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    if (role === 'admin') {
      const existingAdmin = await prisma.admin.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } }
      });
      if (existingAdmin) {
        return res.status(409).json({ error: 'An admin account with this email already exists' });
      }

      const { admin, session } = await prisma.$transaction(async tx => {
        const createdAdmin = await tx.admin.create({
          data: {
            email,
            name: name || 'Administrator',
            passwordHash,
            isActive: true
          }
        });
        const createdSession = await tx.adminSession.create({
          data: {
            adminId: createdAdmin.id,
            expiresAt: computeExpiryDate()
          }
        });
        return { admin: createdAdmin, session: createdSession };
      }, { maxWait: 10000, timeout: 15000 });

      const token = signAdminToken(admin, session.id);
      return res.status(201).json({
        token,
        user: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: 'admin'
        }
      });
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } }
    });
    if (existingUser) {
      return res.status(409).json({ error: 'A user account with this email already exists' });
    }

    const { user, session } = await prisma.$transaction(async tx => {
      const createdUser = await tx.user.create({
        data: {
          email,
          name: name || 'Directory User',
          passwordHash,
          isActive: true
        }
      });
      const createdSession = await tx.userSession.create({
        data: {
          userId: createdUser.id,
          expiresAt: computeExpiryDate()
        }
      });
      return { user: createdUser, session: createdSession };
    }, { maxWait: 10000, timeout: 15000 });

    const token = signUserToken(user, session.id);
    return res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: 'user'
      }
    });
  } catch (error) {
    console.error('[Auth] Signup error:', error);
    return res.status(500).json({ error: 'Unable to create account' });
  }
};

exports.login = async (req, res) => {
  try {
    const rawIdentifier = req.body?.email ?? req.body?.username ?? '';
    const email = String(rawIdentifier).trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const role = normalizeRole(req.body?.role, 'user');

    if (!role) {
      return res.status(400).json({ error: 'Role must be either user or admin' });
    }
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    if (role === 'admin') {
      const admin = await prisma.admin.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } }
      });

      if (!admin || !admin.isActive) {
        return res.status(401).json({ error: 'Invalid admin credentials' });
      }

      const passwordValid = await bcrypt.compare(password, admin.passwordHash);
      if (!passwordValid) {
        return res.status(401).json({ error: 'Invalid admin credentials' });
      }

      const session = await prisma.adminSession.create({
        data: {
          adminId: admin.id,
          expiresAt: computeExpiryDate()
        }
      });

      const token = signAdminToken(admin, session.id);
      return res.json({
        token,
        user: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: 'admin'
        }
      });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } }
    });

    const userValid = user && user.isActive && await bcrypt.compare(password, user.passwordHash);
    if (!userValid) {
      // Allow admin credentials on the normal sign-in page to open the user directory view
      const admin = await prisma.admin.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } }
      });
      if (admin && admin.isActive && await bcrypt.compare(password, admin.passwordHash)) {
        const adminSession = await prisma.adminSession.create({
          data: {
            adminId: admin.id,
            expiresAt: computeExpiryDate()
          }
        });
        const adminToken = signAdminToken(admin, adminSession.id);
        return res.json({
          token: adminToken,
          user: {
            id: admin.id,
            email: admin.email,
            name: admin.name,
            role: 'admin'
          }
        });
      }
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const session = await prisma.userSession.create({
      data: {
        userId: user.id,
        expiresAt: computeExpiryDate()
      }
    });

    const token = signUserToken(user, session.id);

    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: 'user'
      }
    });
  } catch (error) {
    console.error('[Auth] User login error:', error);
    return res.status(500).json({ error: 'Unable to authenticate user' });
  }
};

exports.logout = async (req, res) => {
  try {
    if (req.userSessionId) {
      await prisma.userSession.updateMany({
        where: { id: req.userSessionId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('[Auth] User logout error:', error);
    res.status(500).json({ error: 'Unable to sign out' });
  }
};

exports.me = (req, res) => {
  res.json({
    user: {
      id: req.user.id,
      email: req.user.email,
      name: req.user.name,
      role: 'user'
    }
  });
};
