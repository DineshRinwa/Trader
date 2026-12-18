import { googleDriveService } from '../services/googleDriveService.js';
import { isDriveConnected, loadTokens } from '../config/googleDrive.js';

function isExpiredTokenError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const oauthErr = String(err?.response?.data?.error || '').toLowerCase();
  const reason = String(err?.errors?.[0]?.reason || '').toLowerCase();
  return (
    msg.includes('invalid_grant') ||
    oauthErr === 'invalid_grant' ||
    msg.includes('invalid credentials') ||
    msg.includes('insufficient permission') ||
    reason === 'insufficientpermissions'
  );
}

export const driveController = {
  /**
   * Uploads chart image to Google Drive folder using Option A naming
   */
  async upload(req, res, next) {
    try {
      if (!isDriveConnected()) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'DRIVE_NOT_CONNECTED',
            message: 'Google Drive is not connected. Please connect your Google account first.',
          },
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: { message: 'Image file is required' },
        });
      }

      const { date, timeframe, folderId, sessionName, subFolder, isNewSession } = req.body;
      if (!date || !timeframe) {
        return res.status(400).json({
          success: false,
          error: { message: 'Date and timeframe are required' },
        });
      }

      const tokens = req.user?.googleTokens || loadTokens();

      const result = await googleDriveService.uploadChart({
        fileBuffer: req.file.buffer,
        mimeType: req.file.mimetype,
        dateString: date,
        timeframe,
        tokens,
        folderId,
        sessionName,
        subFolder,
        isNewSession: isNewSession === true || isNewSession === 'true',
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      if (isExpiredTokenError(err)) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'DRIVE_NOT_CONNECTED',
            message: 'Google Drive permission missing or expired. Please reconnect Google Drive and allow file access.',
          },
        });
      }
      next(err);
    }
  },

  /**
   * Lists all chart images for a given date in Option A format
   */
  async listForDate(req, res, next) {
    try {
      if (!isDriveConnected()) {
        return res.json({ success: true, data: [], sessions: [], isConnected: false });
      }

      const { date } = req.params;
      const { folderId, sessionName } = req.query;
      const tokens = req.user?.googleTokens || loadTokens();

      const files = await googleDriveService.listChartsForDate({
        dateString: date,
        tokens,
        folderId,
        sessionName,
      });

      res.json({
        success: true,
        data: files,
        sessions: files.sessions || [],
        isConnected: true,
      });
    } catch (err) {
      if (isExpiredTokenError(err)) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'DRIVE_NOT_CONNECTED',
            message: 'Google Drive permission missing or expired. Please reconnect Google Drive and allow file access.',
          },
        });
      }
      next(err);
    }
  },

  /**
   * Securely streams private image from Google Drive to the frontend
   */
  async stream(req, res, next) {
    try {
      if (!isDriveConnected()) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'DRIVE_NOT_CONNECTED',
            message: 'Google Drive is not connected.',
          },
        });
      }
      const { fileId } = req.params;
      const tokens = req.user?.googleTokens || loadTokens();

      const { stream, mimeType, fileName } = await googleDriveService.streamImage({
        fileId,
        tokens,
      });

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
      stream.pipe(res);
    } catch (err) {
      if (isExpiredTokenError(err)) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'DRIVE_NOT_CONNECTED',
            message: 'Google Drive permission missing or expired. Please reconnect Google Drive and allow file access.',
          },
        });
      }
      next(err);
    }
  },

  /**
   * Deletes a chart image
   */
  async delete(req, res, next) {
    try {
      const { fileId } = req.params;
      const tokens = req.user?.googleTokens || loadTokens();

      await googleDriveService.deleteChart({ fileId, tokens });
      res.json({ success: true, message: 'Chart deleted from Google Drive' });
    } catch (err) {
      if (isExpiredTokenError(err)) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'DRIVE_NOT_CONNECTED',
            message: 'Google Drive permission missing or expired. Please reconnect Google Drive and allow file access.',
          },
        });
      }
      next(err);
    }
  },
};
