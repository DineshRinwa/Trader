import { Router } from 'express';
import { dayContextController } from '../controllers/dayContextController.js';

const router = Router();

router.get('/', dayContextController.listAll);
router.get('/summary', dayContextController.getCalendarSummary);
router.get('/:date', dayContextController.getByDate);
router.put('/:date/macro', dayContextController.upsertMacro);
router.post('/notes', dayContextController.createNote);
router.put('/notes/:id', dayContextController.updateNote);
router.delete('/notes/:id', dayContextController.deleteNote);

export default router;
