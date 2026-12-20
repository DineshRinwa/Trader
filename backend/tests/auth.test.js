import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPasscode,
  verifyPasscode,
  signSessionToken,
  verifySessionToken,
} from '../src/services/accessPassService.js';
import { parseCookies } from '../src/middlewares/authMiddleware.js';

test('scrypt passcode hashing verifies valid passcode and rejects invalid ones', () => {
  const stored = hashPasscode('mentor-2026');
  assert.ok(stored.includes(':'));
  assert.equal(verifyPasscode('mentor-2026', stored), true);
  assert.equal(verifyPasscode('wrong-pass', stored), false);
  assert.equal(verifyPasscode('', stored), false);
});

test('session token signing verifies valid token and rejects tampered or expired tokens', () => {
  const token = signSessionToken({
    role: 'admin',
    passId: null,
    label: 'Dinesh',
    ttlMs: 60_000,
  });
  const payload = verifySessionToken(token);
  assert.equal(payload.role, 'admin');
  assert.equal(payload.label, 'Dinesh');

  assert.equal(verifySessionToken(`${token}tamper`), null);

  const expired = signSessionToken({
    role: 'viewer',
    passId: 'p1',
    label: 'Recruiter',
    ttlMs: -1000,
  });
  assert.equal(verifySessionToken(expired), null);
});

test('parseCookies decodes multiple cookies safely', () => {
  const cookies = parseCookies({
    headers: {
      cookie: 'theme=dark; nag_session=abc%2Edef; empty=',
    },
  });
  assert.equal(cookies.theme, 'dark');
  assert.equal(cookies.nag_session, 'abc.def');
  assert.equal(cookies.empty, '');
});
