import { Router } from 'express';
import {
  createBulkProductVariants,
  createProduct,
  deleteProduct,
  generateBarcode,
  getProductAlerts,
  getProductByBarcode,
  getProductById,
  listProducts,
  updateProduct,
} from '../controllers/productController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// Shared routes (response fields & alerts are strictly filtered for employees)
router.get('/', listProducts);
router.get('/alerts', getProductAlerts);
router.get('/barcode/:code', getProductByBarcode);
router.get('/:id', getProductById);

// Admin-only routes (creating/editing products, costs, archiving, barcode generation)
router.post('/generate-barcode', requireRole('admin'), generateBarcode);
router.post('/bulk-variants', requireRole('admin'), createBulkProductVariants);
router.post('/', requireRole('admin'), createProduct);
router.put('/:id', requireRole('admin'), updateProduct);
router.patch('/:id', requireRole('admin'), updateProduct);
router.delete('/:id', requireRole('admin'), deleteProduct);

export default router;
