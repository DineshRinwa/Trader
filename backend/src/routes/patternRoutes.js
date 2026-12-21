import { Router } from 'express';
import { patternController } from '../controllers/patternController.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';
import { z } from 'zod';

const router = Router();

const patternSchema = z.object({
  name: z.string().min(1, 'Pattern name is required'),
  category: z.string().optional(),
  direction: z.string().optional(),
  timeframe: z.string().optional(),
  defaultRisk: z.number().or(z.string()).optional(),
  entryRules: z.string().optional(),
  exitRules: z.string().optional(),
  stopLossRule: z.string().optional(),
  targetRule: z.string().optional(),
  idealMarket: z.string().optional(),
  playbookUrl: z.string().optional().nullable(),
  videoUrl: z.string().optional().nullable(),
  notes: z.string().optional(),
});

router.get('/', requireAuth, patternController.getAll);
router.get('/:id', requireAuth, patternController.getById);
router.post('/', requireAdmin, validate(patternSchema), patternController.create);
router.put('/:id', requireAdmin, validate(patternSchema.partial()), patternController.update);
router.patch('/:id/archive', requireAdmin, patternController.archive);
router.delete('/:id', requireAdmin, patternController.delete);

export default router;

