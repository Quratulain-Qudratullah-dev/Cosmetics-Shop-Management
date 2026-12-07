import { Router } from 'express';
import {
  exportReport,
  getDashboardOverview,
  getProfitLossReport,
} from '../controllers/reportController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Strictly Admin-only: employees must NEVER access COGS, Net Profit, Balances, or Financial Reports
router.use(requireAuth, requireRole('admin'));

router.get('/dashboard', getDashboardOverview);
router.get('/profit-loss', getProfitLossReport);
router.get('/export', exportReport);

export default router;
