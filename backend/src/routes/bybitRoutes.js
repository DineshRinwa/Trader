import { Router } from 'express';
import { bybitController } from '../controllers/bybitController.js';

const router = Router();

// Connection status & wallet balance
router.get('/status', bybitController.getStatus);

// Live open positions & open limit orders
router.get('/live', bybitController.getLiveOrdersAndPositions);

// Connect / Authenticate API credentials
router.post('/connect', bybitController.connect);

// Disconnect stored credentials
router.post('/disconnect', bybitController.disconnect);

// Fetch trades closed on a specific date (YYYY-MM-DD)
router.get('/trades/:date', bybitController.getTradesForDate);

// Sync trades across a custom range
router.post('/sync', bybitController.syncTrades);

// Permanent Archive & Long-Term Storage Endpoints (prevents 6-month Bybit deletion)
router.post('/archive/sync', bybitController.syncArchive);
router.get('/archive/all', bybitController.getAllArchived);
router.post('/archive/backup-drive', bybitController.backupToDrive);
router.post('/archive/import-csv', bybitController.importCsv);

export default router;
