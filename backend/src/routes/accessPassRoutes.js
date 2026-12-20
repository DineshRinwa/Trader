import { Router } from 'express';
import { sessionAuthController } from '../controllers/sessionAuthController.js';
import { requireAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAdmin);

router.get('/', sessionAuthController.listAccessPasses);
router.post('/', sessionAuthController.createAccessPass);
router.patch('/:id', sessionAuthController.updateAccessPass);
router.delete('/:id', sessionAuthController.deleteAccessPass);

export default router;
