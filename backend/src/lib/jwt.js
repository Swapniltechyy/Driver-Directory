const jwt = require('jsonwebtoken');
const prisma = require('./prisma');

const USER_JWT_SECRET = () => process.env.JWT_SECRET || 'dev-user-jwt-secret-change-in-env';
const ADMIN_JWT_SECRET = () => process.env.ADMIN_JWT_SECRET || 'dev-admin-jwt-secret-change-in-env';
const JWT_EXPIRES_IN = () => process.env.JWT_EXPIRES_IN || '7d';

function computeExpiryDate() {
  const raw = JWT_EXPIRES_IN();
  const match = String(raw).trim().match(/^(\d+)([smhd])$/i);
  const now = Date.now();
  if (!match) return new Date(now + 7 * 24 * 60 * 60 * 1000);
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return new Date(now + amount * multipliers[unit]);
}

function signUserToken(user, sessionId) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: 'user', jti: sessionId },
    USER_JWT_SECRET(),
    { expiresIn: JWT_EXPIRES_IN() }
  );
}

function signAdminToken(admin, sessionId) {
  return jwt.sign(
    { sub: admin.id, email: admin.email, role: 'admin', jti: sessionId },
    ADMIN_JWT_SECRET(),
    { expiresIn: JWT_EXPIRES_IN() }
  );
}

function extractBearerToken(req) {
  const header = req.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

async function verifyUserToken(token) {
  const payload = jwt.verify(token, USER_JWT_SECRET());
  if (payload.role !== 'user' || !payload.jti) {
    throw new Error('Invalid user token');
  }
  const session = await prisma.userSession.findUnique({
    where: { id: payload.jti },
    include: { user: true }
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.user?.isActive) {
    throw new Error('User session expired or revoked');
  }
  return { user: session.user, sessionId: session.id };
}

async function verifyAdminToken(token) {
  const payload = jwt.verify(token, ADMIN_JWT_SECRET());
  if (payload.role !== 'admin' || !payload.jti) {
    throw new Error('Invalid admin token');
  }
  const session = await prisma.adminSession.findUnique({
    where: { id: payload.jti },
    include: { admin: true }
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.admin?.isActive) {
    throw new Error('Admin session expired or revoked');
  }
  return { admin: session.admin, sessionId: session.id };
}

async function requireUserAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const { user, sessionId } = await verifyUserToken(token);
    req.user = user;
    req.userSessionId = sessionId;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

async function requireAdminAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Admin authentication required' });
  }
  try {
    const { admin, sessionId } = await verifyAdminToken(token);
    req.admin = admin;
    req.adminSessionId = sessionId;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired admin session' });
  }
}

async function requireDirectoryAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const { user, sessionId } = await verifyUserToken(token);
    req.user = user;
    req.userSessionId = sessionId;
    return next();
  } catch {
    // Also allow an authenticated admin to query directory/location endpoints.
  }
  try {
    const { admin, sessionId } = await verifyAdminToken(token);
    req.admin = admin;
    req.adminSessionId = sessionId;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

module.exports = {
  computeExpiryDate,
  signUserToken,
  signAdminToken,
  extractBearerToken,
  requireUserAuth,
  requireAdminAuth,
  requireDirectoryAuth
};
