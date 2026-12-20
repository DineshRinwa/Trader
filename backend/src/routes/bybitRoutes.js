import { Router } from 'express';
import { bybitController } from '../controllers/bybitController.js';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

// Connection status & wallet balance
router.get('/status', requireAuth, bybitController.getStatus);

// Live open positions & open limit orders
router.get('/live', requireAuth, bybitController.getLiveOrdersAndPositions);

// Connect / Authenticate API credentials (Owner only)
router.post('/connect', requireAdmin, bybitController.connect);

// Disconnect stored credentials (Owner only)
router.post('/disconnect', requireAdmin, bybitController.disconnect);

// Fetch trades closed on a specific date (YYYY-MM-DD)
router.get('/trades/:date', requireAuth, bybitController.getTradesForDate);

// Sync trades across a custom range (Owner only)
router.post('/sync', requireAdmin, bybitController.syncTrades);

// Permanent Archive & Long-Term Storage Endpoints (prevents 6-month Bybit deletion)
router.post('/archive/sync', requireAdmin, bybitController.syncArchive);
router.get('/archive/all', requireAuth, bybitController.getAllArchived);
router.post('/archive/backup-drive', requireAdmin, bybitController.backupToDrive);
router.post('/archive/import-csv', requireAdmin, bybitController.importCsv);

export default router;
