import { Router } from 'express';
import { getSettings, updateSettings } from '../controllers/settingsController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Both Admin & Employee can read settings (for POS receipt header/footer & printer width)
router.get('/', requireAuth, getSettings);

// Only Admin can modify shop settings
router.put('/', requireAuth, requireRole('admin'), updateSettings);

export default router;
