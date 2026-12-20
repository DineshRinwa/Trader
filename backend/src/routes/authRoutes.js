import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { sessionAuthController } from '../controllers/sessionAuthController.js';
import { requireAdmin, loginRateLimiter } from '../middlewares/authMiddleware.js';

const router = Router();

// Session authentication (cookie-based)
router.post('/login', loginRateLimiter, sessionAuthController.login);
router.get('/session', sessionAuthController.getSession);
router.post('/logout', sessionAuthController.logout);

// Get Google Drive connection status (Owner only)
router.get('/google/status', requireAdmin, authController.getDriveStatus);

// Get Google OAuth authorization URL (Owner only)
router.get('/google/url', requireAdmin, authController.getGoogleAuthUrl);

// Google OAuth callback (Redirect from Google)
router.get('/google/callback', authController.handleGoogleCallback);

// Disconnect Google Drive (Owner only)
router.post('/google/disconnect', requireAdmin, authController.disconnectDrive);

export default router;
