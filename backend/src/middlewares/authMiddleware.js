import { accessPassService, verifySessionToken } from '../services/accessPassService.js';

export const SESSION_COOKIE_NAME = 'nag_session';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;
const loginFailures = new Map();

export function parseCookies(req) {
  const header = req.headers?.cookie;
  if (!header) return {};
  const result = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export async function resolveSession(req) {
  if (req._authResolved) return req.auth;
  req._authResolved = true;
  req.auth = null;

  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  const payload = verifySessionToken(token);
  if (!payload) return null;

  if (payload.role === 'admin') {
    req.auth = { role: 'admin', passId: null, label: payload.label || 'Dinesh' };
    return req.auth;
  }

  if (payload.role === 'viewer') {
    const active = await accessPassService.isViewerPassActive(payload.passId);
    if (!active) return null;
    req.auth = { role: 'viewer', passId: payload.passId, label: payload.label || 'Viewer' };
    return req.auth;
  }

  return null;
}

export async function requireAuth(req, res, next) {
  try {
    const auth = await resolveSession(req);
    if (!auth) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function requireAdmin(req, res, next) {
  try {
    const auth = await resolveSession(req);
    if (!auth) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
    }
    if (auth.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Owner access required (read-only viewer mode)' },
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

function getClientIp(req) {
  return req.ip || req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown';
}

export function loginRateLimiter(req, res, next) {
  const ip = getClientIp(req);
  const entry = loginFailures.get(ip);
  const now = Date.now();
  if (entry && now < entry.resetAt && entry.count >= LOGIN_MAX_FAILURES) {
    return res.status(429).json({
      success: false,
      error: {
        code: 'TOO_MANY_ATTEMPTS',
        message: 'Too many failed login attempts. Please try again in 15 minutes.',
      },
    });
  }
  return next();
}

export function recordLoginFailure(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry || now >= entry.resetAt) {
    loginFailures.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(req) {
  loginFailures.delete(getClientIp(req));
}
