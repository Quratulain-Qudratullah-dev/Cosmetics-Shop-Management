import { Router } from 'express';
import {
  createExpense,
  deleteExpense,
  listExpenses,
  updateExpense,
} from '../controllers/expenseController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// Both Admin & Employee can read (filtered by role) and add (employees restricted to daily petty only)
router.get('/', listExpenses);
router.post('/', createExpense);

// Strictly Admin-only: employees can add daily petty expenses only, never edit or delete
router.put('/:id', requireRole('admin'), updateExpense);
router.patch('/:id', requireRole('admin'), updateExpense);
router.delete('/:id', requireRole('admin'), deleteExpense);

export default router;
