import { Router } from 'express';
import { tradeController } from '../controllers/tradeController.js';
import { validate } from '../middlewares/validate.js';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';
import { z } from 'zod';

const router = Router();

const tradeSchema = z.object({
  patternId: z.string().uuid('Pattern ID must be a valid UUID'),
  symbol: z.string().min(1, 'Symbol is required'),
  direction: z.enum(['LONG', 'SHORT']),
  dateClosed: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  entry: z.number().positive('Entry price must be positive'),
  exit: z.number().positive('Exit price must be positive'),
  quantity: z.number().positive('Quantity must be positive'),
  fees: z.number().nonnegative().optional().default(0),
  stopLoss: z.number().optional().nullable(),
  target: z.number().optional().nullable(),
  timeframe: z.string().optional(),
  notes: z.string().optional().nullable(),
});

router.get('/', requireAuth, tradeController.getAll);
router.post('/', requireAdmin, validate(tradeSchema), tradeController.create);
router.put('/:id', requireAdmin, validate(tradeSchema.partial()), tradeController.update);
router.delete('/:id', requireAdmin, tradeController.delete);

export default router;

