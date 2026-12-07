import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getMe, login } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please wait a few minutes and try again.' },
});

router.post('/login', loginLimiter, login);
router.get('/me', requireAuth, getMe);

export default router;
