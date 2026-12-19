import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { eq } from 'drizzle-orm';
import { ENV } from './env.js';
import { db } from './db.js';
import { users } from '../db/schema/users.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TOKENS_PATH = path.resolve(__dirname, '../../.google_tokens.json');
const DEFAULT_USER_EMAIL = 'default@nagfunds.local';

let tokenCache = null;

/**
 * Free Google OAuth2 Client for Google Drive access
 */
export const oauth2Client = new google.auth.OAuth2(
  ENV.GOOGLE.CLIENT_ID,
  ENV.GOOGLE.CLIENT_SECRET,
  ENV.GOOGLE.REDIRECT_URI
);

// Required scopes for private Google Drive folder image sync
export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
];

function readTokensFromDisk() {
  try {
    if (fs.existsSync(TOKENS_PATH)) {
      return JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf-8'));
    }
  } catch (err) {
    console.warn('⚠️  Failed to read Google tokens:', err.message);
  }
  return null;
}

/**
 * Loads persisted Google OAuth tokens from PostgreSQL on startup (seeds DB from disk if needed)
 */
export async function initDriveTokensFromDb() {
  try {
    const [row] = await db
      .select({ googleRefreshToken: users.googleRefreshToken })
      .from(users)
      .where(eq(users.email, DEFAULT_USER_EMAIL))
      .limit(1);

    if (row?.googleRefreshToken) {
      tokenCache = JSON.parse(row.googleRefreshToken);
      oauth2Client.setCredentials(tokenCache);
      try {
        fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokenCache, null, 2), 'utf-8');
      } catch {}
      return tokenCache;
    }

    const diskTokens = readTokensFromDisk();
    if (diskTokens) {
      await saveTokens(diskTokens);
      return diskTokens;
    }
  } catch (err) {
    console.warn('⚠️  Failed to load Google tokens from DB, using disk fallback:', err.message);
  }
  return readTokensFromDisk();
}

/**
 * Persists OAuth tokens in memory, PostgreSQL, and local JSON fallback
 */
export async function saveTokens(tokens) {
  tokenCache = tokens;
  oauth2Client.setCredentials(tokens);
  try {
    fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2), 'utf-8');
  } catch (err) {
    console.warn('⚠️  Failed to write Google tokens to disk:', err.message);
  }
  try {
    const serialized = JSON.stringify(tokens);
    await db
      .insert(users)
      .values({
        email: DEFAULT_USER_EMAIL,
        name: 'Default Trader',
        googleRefreshToken: serialized,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          googleRefreshToken: serialized,
          updatedAt: new Date(),
        },
      });
  } catch (err) {
    console.warn('⚠️  Failed to save Google tokens to DB:', err.message);
  }
}

/**
 * Loads persisted OAuth tokens from memory cache or local JSON file
 */
export function loadTokens() {
  if (tokenCache) return tokenCache;
  tokenCache = readTokensFromDisk();
  return tokenCache;
}

/**
 * Removes persisted OAuth tokens from memory, disk, and PostgreSQL
 */
export async function clearTokens() {
  tokenCache = null;
  try {
    if (fs.existsSync(TOKENS_PATH)) {
      fs.unlinkSync(TOKENS_PATH);
    }
  } catch (err) {
    console.warn('⚠️  Failed to clear Google tokens from disk:', err.message);
  }
  try {
    await db
      .update(users)
      .set({ googleRefreshToken: null, updatedAt: new Date() })
      .where(eq(users.email, DEFAULT_USER_EMAIL));
  } catch (err) {
    console.warn('⚠️  Failed to clear Google tokens from DB:', err.message);
  }
}

/**
 * Checks if Google Drive is authorized with valid tokens
 */
export function isDriveConnected() {
  const tokens = loadTokens();
  return Boolean(tokens && (tokens.access_token || tokens.refresh_token));
}

/**
 * Returns an authenticated Google Drive API v3 instance
 */
export function getDriveClient(tokens) {
  const activeTokens = tokens || loadTokens();
  const client = new google.auth.OAuth2(
    ENV.GOOGLE.CLIENT_ID,
    ENV.GOOGLE.CLIENT_SECRET,
    ENV.GOOGLE.REDIRECT_URI
  );

  if (activeTokens) {
    client.setCredentials(activeTokens);
    // Auto-refresh token if expired
    client.on('tokens', (refreshedTokens) => {
      saveTokens({ ...activeTokens, ...refreshedTokens });
    });
  }

  return google.drive({ version: 'v3', auth: client });
}
