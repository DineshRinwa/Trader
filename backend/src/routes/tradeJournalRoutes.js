import { Router } from 'express';
import { tradeJournalController } from '../controllers/tradeJournalController.js';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, tradeJournalController.getAll);
router.post('/', requireAdmin, tradeJournalController.create);
router.get('/orders/:orderKey', requireAuth, tradeJournalController.getByOrderKey);
router.put('/orders/:orderKey', requireAdmin, tradeJournalController.upsertByOrderKey);
router.get('/:id', requireAuth, tradeJournalController.getById);
router.patch('/:id', requireAdmin, tradeJournalController.updateById);
router.delete('/:id', requireAdmin, tradeJournalController.remove);

export default router;
