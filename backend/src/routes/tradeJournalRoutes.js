import { Router } from 'express';
import { tradeJournalController } from '../controllers/tradeJournalController.js';

const router = Router();

router.get('/', tradeJournalController.getAll);
router.post('/', tradeJournalController.create);
router.get('/orders/:orderKey', tradeJournalController.getByOrderKey);
router.put('/orders/:orderKey', tradeJournalController.upsertByOrderKey);
router.get('/:id', tradeJournalController.getById);
router.patch('/:id', tradeJournalController.updateById);
router.delete('/:id', tradeJournalController.remove);

export default router;
