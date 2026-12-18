import { Router } from 'express';
import { patternController } from '../controllers/patternController.js';
import { validate } from '../middlewares/validate.js';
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
  notes: z.string().optional(),
});

router.get('/', patternController.getAll);
router.get('/:id', patternController.getById);
router.post('/', validate(patternSchema), patternController.create);
router.put('/:id', validate(patternSchema.partial()), patternController.update);
router.patch('/:id/archive', patternController.archive);
router.delete('/:id', patternController.delete);

export default router;

