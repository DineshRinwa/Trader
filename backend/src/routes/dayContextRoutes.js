import { Router } from 'express';
import { dayContextController } from '../controllers/dayContextController.js';
import { requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', dayContextController.listAll);
router.get('/summary', dayContextController.getCalendarSummary);
router.get('/:date', dayContextController.getByDate);
router.put('/:date/macro', requireAdmin, dayContextController.upsertMacro);
router.post('/notes', requireAdmin, dayContextController.createNote);
router.put('/notes/:id', requireAdmin, dayContextController.updateNote);
router.delete('/notes/:id', requireAdmin, dayContextController.deleteNote);

export default router;
