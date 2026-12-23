import { Router } from 'express';
import {
  createAccount,
  createLedgerEntry,
  deleteAccount,
  getAccountTransactions,
  getOverallLedger,
  listAccounts,
  recordManualAdjustment,
  updateAccount,
} from '../controllers/accountController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// Shared read (employee receives only active account names/types without balances)
router.get('/', listAccounts);

// Strictly Admin-only overall ledger, manual ledger entries, account management & history
router.get('/ledger', requireRole('admin'), getOverallLedger);
router.post('/ledger/entry', requireRole('admin'), createLedgerEntry);
router.post('/', requireRole('admin'), createAccount);
router.put('/:id', requireRole('admin'), updateAccount);
router.patch('/:id', requireRole('admin'), updateAccount);
router.delete('/:id', requireRole('admin'), deleteAccount);
router.post('/:id/adjustment', requireRole('admin'), recordManualAdjustment);
router.get('/:id/transactions', requireRole('admin'), getAccountTransactions);

export default router;
