import { Router } from 'express';
import { driveController } from '../controllers/driveController.js';
import { upload } from '../middlewares/upload.js';

const router = Router();

// Upload chart screenshot into Google Drive folder using Option A naming
router.post('/upload', upload.single('image'), driveController.upload);

// List charts for a specific date
router.get('/date/:date', driveController.listForDate);

// Stream private chart image binary directly from Google Drive
router.get('/stream/:fileId', driveController.stream);

// Delete chart
router.delete('/:fileId', driveController.delete);

export default router;

