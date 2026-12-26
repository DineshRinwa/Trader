import { ENV } from '../config/env.js';
import { safeEqualText, signSessionToken } from '../utils/sessionToken.js';
import {
  SESSION_COOKIE_NAME,
  resolveSession,
  recordLoginFailure,
  clearLoginFailures,
} from '../middlewares/authMiddleware.js';

const ADMIN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function getCookieOptions(req, maxAge) {
  const isHttps = Boolean(
    req?.secure || req?.headers?.['x-forwarded-proto']?.split(',')[0]?.trim() === 'https'
  );
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
    ...(maxAge !== undefined ? { maxAge } : {}),
  };
}

export const sessionAuthController = {
  async login(req, res, next) {
    try {
      const { password } = req.body || {};
      if (!password || typeof password !== 'string') {
        return res.status(400).json({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'Password is required' },
        });
      }

      if (!ENV.OWNER_PASSWORD) {
        return res.status(503).json({
          success: false,
          error: {
            code: 'AUTH_NOT_CONFIGURED',
            message: 'Owner password is not configured on the server (set OWNER_PASSWORD in .env).',
          },
        });
      }

      const isOwner = safeEqualText(password, ENV.OWNER_PASSWORD);
      if (!isOwner) {
        recordLoginFailure(req);
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_PASSWORD', message: 'Invalid password. Please try again.' },
        });
      }

      clearLoginFailures(req);
      const token = signSessionToken({
        role: 'admin',
        label: 'Dinesh',
        ttlMs: ADMIN_TTL_MS,
      });

      res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions(req, ADMIN_TTL_MS));
      return res.json({
        success: true,
        data: {
          authenticated: true,
          role: 'admin',
          label: 'Dinesh',
        },
      });
    } catch (err) {
      return next(err);
    }
  },

  async getSession(req, res, next) {
    try {
      const auth = await resolveSession(req);
      if (auth?.role === 'admin') {
        const refreshed = signSessionToken({
          role: 'admin',
          label: auth.label,
          ttlMs: ADMIN_TTL_MS,
        });
        res.cookie(SESSION_COOKIE_NAME, refreshed, getCookieOptions(req, ADMIN_TTL_MS));
      }
      return res.json({
        success: true,
        data: {
          authenticated: Boolean(auth),
          role: auth?.role || 'viewer',
          label: auth?.label || 'Public Proof of Work',
        },
      });
    } catch (err) {
      return next(err);
    }
  },

  async logout(req, res) {
    res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions(req));
    return res.json({
      success: true,
      message: 'Logged out successfully',
    });
  },
};
