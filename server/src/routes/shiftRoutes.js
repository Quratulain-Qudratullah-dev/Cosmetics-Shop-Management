import { Router } from 'express';
import {
  closeShift,
  getCurrentShift,
  listShifts,
  openShift,
} from '../controllers/shiftController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// Both Admin & Employee can view current open shift status, open shift, and close shift
router.get('/current', getCurrentShift);
router.post('/open', openShift);
router.post('/close', closeShift);

// Strictly Admin-only: historical shift reconciliation & variance reports
router.get('/', requireRole('admin'), listShifts);

export default router;
