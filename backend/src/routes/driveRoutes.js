import { Router } from 'express';
import { driveController } from '../controllers/driveController.js';
import { upload } from '../middlewares/upload.js';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

// Upload chart screenshot into Google Drive folder using Option A naming (Owner only)
router.post('/upload', requireAdmin, upload.single('image'), driveController.upload);

// List charts for a specific date
router.get('/date/:date', requireAuth, driveController.listForDate);

// Stream private chart image binary directly from Google Drive
router.get('/stream/:fileId', requireAuth, driveController.stream);

// Delete chart (Owner only)
router.delete('/:fileId', requireAdmin, driveController.delete);

export default router;

