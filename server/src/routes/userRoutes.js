import { Router } from 'express';
import {
  createUser,
  deactivateUser,
  listUsers,
  updateUser,
} from '../controllers/userController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Strictly Admin-only employee & user management
router.use(requireAuth, requireRole('admin'));

router.get('/', listUsers);
router.post('/', createUser);
router.put('/:id', updateUser);
router.patch('/:id', updateUser);
router.delete('/:id', deactivateUser);

export default router;
