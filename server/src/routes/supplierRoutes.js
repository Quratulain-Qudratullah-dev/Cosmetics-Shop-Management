import { Router } from 'express';
import {
  createSupplier,
  deleteSupplier,
  getSupplierById,
  getSupplierLedger,
  listSuppliers,
  recordSupplierPayment,
  recordSupplierPurchase,
  updateSupplier,
} from '../controllers/supplierController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Strictly Admin-only: Suppliers & Khata must never be exposed to employees
router.use(requireAuth, requireRole('admin'));

router.get('/', listSuppliers);
router.post('/', createSupplier);
router.get('/:id', getSupplierById);
router.put('/:id', updateSupplier);
router.patch('/:id', updateSupplier);
router.delete('/:id', deleteSupplier);

router.post('/:id/purchase', recordSupplierPurchase);
router.post('/:id/payment', recordSupplierPayment);
router.get('/:id/ledger', getSupplierLedger);

export default router;
