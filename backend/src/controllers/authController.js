import { oauth2Client, DRIVE_SCOPES, saveTokens, clearTokens, isDriveConnected } from '../config/googleDrive.js';
import { ENV } from '../config/env.js';

export const authController = {
  /**
   * Returns current Google Drive connection status
   */
  getDriveStatus(req, res) {
    res.json({
      success: true,
      connected: isDriveConnected(),
      folderId: ENV.GOOGLE.FOLDER_ID || null,
    });
  },

  /**
   * Generates Google OAuth consent URL with Drive scopes
   */
  getGoogleAuthUrl(req, res) {
    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: DRIVE_SCOPES,
      prompt: 'consent',
    });
    res.json({ success: true, url });
  },

  /**
   * Handles Google OAuth callback and exchanges code for tokens
   */
  async handleGoogleCallback(req, res, next) {
    try {
      const { code } = req.query;
      if (!code) {
        return res.redirect(`${ENV.CLIENT_URL}?auth_error=missing_code`);
      }

      const { tokens } = await oauth2Client.getToken(code);
      await saveTokens(tokens);

      res.redirect(`${ENV.CLIENT_URL}?drive_connected=true`);
    } catch (err) {
      console.error('Google OAuth Callback Error:', err);
      res.redirect(`${ENV.CLIENT_URL}?auth_error=oauth_failed`);
    }
  },

  /**
   * Disconnects Google Drive by removing saved tokens
   */
  async disconnectDrive(req, res) {
    try {
      await clearTokens();
      res.json({ success: true, message: 'Google Drive disconnected successfully' });
    } catch (err) {
      res.status(500).json({ success: false, error: { message: err.message } });
    }
  },
};
