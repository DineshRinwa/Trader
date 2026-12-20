import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { accessPasses } from '../db/schema/accessPasses.js';
import { ENV } from '../config/env.js';

const SCRYPT_KEYLEN = 64;

function safeEqualText(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a || '')).digest();
  const hashB = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hashPasscode(passcode) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(passcode), salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscode(passcode, storedHash) {
  if (!passcode || !storedHash || !String(storedHash).includes(':')) return false;
  const [salt, hexHash] = String(storedHash).split(':');
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(String(passcode), salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken({ role, passId = null, label = '', ttlMs }) {
  const payload = {
    role,
    passId,
    label,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', ENV.AUTH_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', ENV.AUTH_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || !payload.role || !payload.exp || Date.now() > Number(payload.exp)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export const accessPassService = {
  async authenticatePassword(rawPassword) {
    const password = String(rawPassword || '');
    if (!password) return null;

    if (ENV.OWNER_PASSWORD && safeEqualText(password, ENV.OWNER_PASSWORD)) {
      return { role: 'admin', passId: null, label: 'Dinesh' };
    }

    const activePasses = await db
      .select()
      .from(accessPasses)
      .where(eq(accessPasses.isActive, true));

    const now = Date.now();
    for (const pass of activePasses) {
      if (pass.expiresAt && new Date(pass.expiresAt).getTime() <= now) {
        continue;
      }
      if (verifyPasscode(password, pass.passcodeHash)) {
        await db
          .update(accessPasses)
          .set({ lastUsedAt: new Date() })
          .where(eq(accessPasses.id, pass.id))
          .catch(() => {});
        return { role: 'viewer', passId: pass.id, label: pass.label };
      }
    }

    return null;
  },

  async isViewerPassActive(passId) {
    if (!passId) return false;
    try {
      const [pass] = await db
        .select({
          id: accessPasses.id,
          isActive: accessPasses.isActive,
          expiresAt: accessPasses.expiresAt,
        })
        .from(accessPasses)
        .where(eq(accessPasses.id, passId))
        .limit(1);

      if (!pass || !pass.isActive) return false;
      if (pass.expiresAt && new Date(pass.expiresAt).getTime() <= Date.now()) return false;
      return true;
    } catch {
      return false;
    }
  },

  async list() {
    return db
      .select({
        id: accessPasses.id,
        label: accessPasses.label,
        isActive: accessPasses.isActive,
        expiresAt: accessPasses.expiresAt,
        lastUsedAt: accessPasses.lastUsedAt,
        createdAt: accessPasses.createdAt,
        updatedAt: accessPasses.updatedAt,
      })
      .from(accessPasses)
      .orderBy(desc(accessPasses.createdAt));
  },

  async create({ label, passcode, expiresAt = null }) {
    const cleanLabel = String(label || '').trim();
    const cleanPass = String(passcode || '');
    if (!cleanLabel) {
      const err = new Error('Label is required');
      err.statusCode = 400;
      throw err;
    }
    if (cleanPass.length < 4) {
      const err = new Error('Passcode must be at least 4 characters');
      err.statusCode = 400;
      throw err;
    }
    if (ENV.OWNER_PASSWORD && safeEqualText(cleanPass, ENV.OWNER_PASSWORD)) {
      const err = new Error('Viewer passcode cannot match the owner password');
      err.statusCode = 400;
      throw err;
    }

    const parsedExpiry = expiresAt ? new Date(expiresAt) : null;
    if (parsedExpiry && Number.isNaN(parsedExpiry.getTime())) {
      const err = new Error('Invalid expiry date');
      err.statusCode = 400;
      throw err;
    }

    const [created] = await db
      .insert(accessPasses)
      .values({
        label: cleanLabel,
        passcodeHash: hashPasscode(cleanPass),
        isActive: true,
        expiresAt: parsedExpiry,
      })
      .returning({
        id: accessPasses.id,
        label: accessPasses.label,
        isActive: accessPasses.isActive,
        expiresAt: accessPasses.expiresAt,
        lastUsedAt: accessPasses.lastUsedAt,
        createdAt: accessPasses.createdAt,
        updatedAt: accessPasses.updatedAt,
      });

    return created;
  },

  async update(id, { label, passcode, isActive, expiresAt }) {
    const patch = { updatedAt: new Date() };

    if (label !== undefined) {
      const cleanLabel = String(label || '').trim();
      if (!cleanLabel) {
        const err = new Error('Label cannot be empty');
        err.statusCode = 400;
        throw err;
      }
      patch.label = cleanLabel;
    }

    if (passcode !== undefined && String(passcode) !== '') {
      const cleanPass = String(passcode);
      if (cleanPass.length < 4) {
        const err = new Error('Passcode must be at least 4 characters');
        err.statusCode = 400;
        throw err;
      }
      if (ENV.OWNER_PASSWORD && safeEqualText(cleanPass, ENV.OWNER_PASSWORD)) {
        const err = new Error('Viewer passcode cannot match the owner password');
        err.statusCode = 400;
        throw err;
      }
      patch.passcodeHash = hashPasscode(cleanPass);
    }

    if (isActive !== undefined) {
      patch.isActive = Boolean(isActive);
    }

    if (expiresAt !== undefined) {
      if (expiresAt === null || expiresAt === '') {
        patch.expiresAt = null;
      } else {
        const parsedExpiry = new Date(expiresAt);
        if (Number.isNaN(parsedExpiry.getTime())) {
          const err = new Error('Invalid expiry date');
          err.statusCode = 400;
          throw err;
        }
        patch.expiresAt = parsedExpiry;
      }
    }

    const [updated] = await db
      .update(accessPasses)
      .set(patch)
      .where(eq(accessPasses.id, id))
      .returning({
        id: accessPasses.id,
        label: accessPasses.label,
        isActive: accessPasses.isActive,
        expiresAt: accessPasses.expiresAt,
        lastUsedAt: accessPasses.lastUsedAt,
        createdAt: accessPasses.createdAt,
        updatedAt: accessPasses.updatedAt,
      });

    if (!updated) {
      const err = new Error('Access passcode not found');
      err.statusCode = 404;
      throw err;
    }

    return updated;
  },

  async remove(id) {
    const [deleted] = await db
      .delete(accessPasses)
      .where(eq(accessPasses.id, id))
      .returning({ id: accessPasses.id });

    if (!deleted) {
      const err = new Error('Access passcode not found');
      err.statusCode = 404;
      throw err;
    }

    return deleted;
  },
};
