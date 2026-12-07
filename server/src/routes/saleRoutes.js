import { Router } from 'express';
import {
  createSale,
  deleteVoidedSale,
  getSaleByInvoice,
  listSales,
  updateSaleNote,
  voidSale,
} from '../controllers/saleController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// Shared POS routes (purchaseRateSnapshot stripped for employees)
router.post('/', createSale);
router.get('/', listSales);
router.get('/invoice/:invoiceNo', getSaleByInvoice);

// Strictly Admin-only: Edit / Void / Delete Completed Bills
router.post('/:id/void', requireRole('admin'), voidSale);
router.put('/:id', requireRole('admin'), updateSaleNote);
router.patch('/:id', requireRole('admin'), updateSaleNote);
router.delete('/:id', requireRole('admin'), deleteVoidedSale);

export default router;
