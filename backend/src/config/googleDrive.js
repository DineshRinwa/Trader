import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ENV } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TOKENS_PATH = path.resolve(__dirname, '../../.google_tokens.json');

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

/**
 * Persists OAuth tokens to local JSON file for session-less background operation
 */
export function saveTokens(tokens) {
  try {
    fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2), 'utf-8');
    oauth2Client.setCredentials(tokens);
    console.log('✅ Google OAuth tokens saved to', TOKENS_PATH);
  } catch (err) {
    console.error('❌ Failed to save Google tokens:', err.message);
  }
}

/**
 * Loads persisted OAuth tokens from local JSON file
 */
export function loadTokens() {
  try {
    if (fs.existsSync(TOKENS_PATH)) {
      const data = fs.readFileSync(TOKENS_PATH, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.warn('⚠️  Failed to read Google tokens:', err.message);
  }
  return null;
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
