import { Router } from 'express';
import { processSyncBatch } from '../controllers/syncController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.post('/batch', processSyncBatch);

export default router;
