import { Router } from 'express';
import { tradeJournalController } from '../controllers/tradeJournalController.js';
import { requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', tradeJournalController.getAll);
router.post('/', requireAdmin, tradeJournalController.create);
router.get('/orders/:orderKey', tradeJournalController.getByOrderKey);
router.put('/orders/:orderKey', requireAdmin, tradeJournalController.upsertByOrderKey);
router.get('/:id', tradeJournalController.getById);
router.patch('/:id', requireAdmin, tradeJournalController.updateById);
router.delete('/:id', requireAdmin, tradeJournalController.remove);

export default router;
