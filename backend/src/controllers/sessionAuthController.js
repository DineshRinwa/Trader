import { ENV } from '../config/env.js';
import { accessPassService, signSessionToken } from '../services/accessPassService.js';
import {
  SESSION_COOKIE_NAME,
  resolveSession,
  recordLoginFailure,
  clearLoginFailures,
} from '../middlewares/authMiddleware.js';

const ADMIN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const VIEWER_TTL_MS = 24 * 60 * 60 * 1000;

function getCookieOptions(maxAge) {
  const isProd = ENV.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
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

      const authResult = await accessPassService.authenticatePassword(password);
      if (!authResult) {
        recordLoginFailure(req);
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_PASSWORD', message: 'Invalid password. Please try again.' },
        });
      }

      clearLoginFailures(req);
      const ttlMs = authResult.role === 'admin' ? ADMIN_TTL_MS : VIEWER_TTL_MS;
      const token = signSessionToken({
        role: authResult.role,
        passId: authResult.passId,
        label: authResult.label,
        ttlMs,
      });

      res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions(ttlMs));
      return res.json({
        success: true,
        data: {
          authenticated: true,
          role: authResult.role,
          label: authResult.label,
        },
      });
    } catch (err) {
      return next(err);
    }
  },

  async getSession(req, res, next) {
    try {
      const auth = await resolveSession(req);
      return res.json({
        success: true,
        data: {
          authenticated: Boolean(auth),
          role: auth?.role || null,
          label: auth?.label || null,
        },
      });
    } catch (err) {
      return next(err);
    }
  },

  async logout(_req, res) {
    res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions());
    return res.json({
      success: true,
      message: 'Logged out successfully',
    });
  },

  async listAccessPasses(_req, res, next) {
    try {
      const passes = await accessPassService.list();
      return res.json({ success: true, data: passes });
    } catch (err) {
      return next(err);
    }
  },

  async createAccessPass(req, res, next) {
    try {
      const { label, passcode, expiresAt } = req.body || {};
      const created = await accessPassService.create({ label, passcode, expiresAt });
      return res.status(201).json({ success: true, data: created });
    } catch (err) {
      return next(err);
    }
  },

  async updateAccessPass(req, res, next) {
    try {
      const { id } = req.params;
      const { label, passcode, isActive, expiresAt } = req.body || {};
      const updated = await accessPassService.update(id, { label, passcode, isActive, expiresAt });
      return res.json({ success: true, data: updated });
    } catch (err) {
      return next(err);
    }
  },

  async deleteAccessPass(req, res, next) {
    try {
      const { id } = req.params;
      await accessPassService.remove(id);
      return res.json({ success: true, message: 'Access passcode deleted' });
    } catch (err) {
      return next(err);
    }
  },
};
