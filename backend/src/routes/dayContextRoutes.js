import { Router } from 'express';
import { dayContextController } from '../controllers/dayContextController.js';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, dayContextController.listAll);
router.get('/summary', requireAuth, dayContextController.getCalendarSummary);
router.get('/:date', requireAuth, dayContextController.getByDate);
router.put('/:date/macro', requireAdmin, dayContextController.upsertMacro);
router.post('/notes', requireAdmin, dayContextController.createNote);
router.put('/notes/:id', requireAdmin, dayContextController.updateNote);
router.delete('/notes/:id', requireAdmin, dayContextController.deleteNote);

export default router;
