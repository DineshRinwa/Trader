import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middlewares/authMiddleware.js';
import { riskGuardrailsService } from '../services/riskGuardrailsService.js';

const router = Router();

router.get('/', requireAuth, async (_req, res, next) => {
  try {
    const data = await riskGuardrailsService.get();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.put('/', requireAdmin, async (req, res, next) => {
  try {
    const data = await riskGuardrailsService.update(req.body || {});
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export default router;
