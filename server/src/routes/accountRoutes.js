import { Router } from 'express';
import {
  createAccount,
  deleteAccount,
  getAccountTransactions,
  listAccounts,
  recordManualAdjustment,
  updateAccount,
} from '../controllers/accountController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// Shared read (employee receives only active account names/types without balances)
router.get('/', listAccounts);

// Strictly Admin-only account management, manual deposits/withdrawals & transaction history
router.post('/', requireRole('admin'), createAccount);
router.put('/:id', requireRole('admin'), updateAccount);
router.patch('/:id', requireRole('admin'), updateAccount);
router.delete('/:id', requireRole('admin'), deleteAccount);
router.post('/:id/adjustment', requireRole('admin'), recordManualAdjustment);
router.get('/:id/transactions', requireRole('admin'), getAccountTransactions);

export default router;
