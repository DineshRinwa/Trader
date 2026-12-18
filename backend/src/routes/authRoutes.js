import { Router } from 'express';
import { authController } from '../controllers/authController.js';

const router = Router();

// Get Google Drive connection status
router.get('/google/status', authController.getDriveStatus);

// Get Google OAuth authorization URL
router.get('/google/url', authController.getGoogleAuthUrl);

// Google OAuth callback
router.get('/google/callback', authController.handleGoogleCallback);

// Disconnect Google Drive
router.post('/google/disconnect', authController.disconnectDrive);

export default router;
