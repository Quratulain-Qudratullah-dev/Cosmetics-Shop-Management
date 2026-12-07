import { Router } from 'express';
import { createReturn, listReturns } from '../controllers/returnController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.post('/', createReturn);
router.get('/', listReturns);

export default router;
