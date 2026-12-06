import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  clientLogin,
  getCsrfToken,
  getMe,
  getSetupStatus,
  login,
  logout,
  setupAdmin,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});

router.get('/csrf-token', getCsrfToken);
router.get('/setup-status', getSetupStatus);
router.post('/setup', authLimiter, csrfProtection, setupAdmin);
router.post('/login', authLimiter, csrfProtection, login);
router.post('/client/login', authLimiter, csrfProtection, clientLogin);
router.post('/logout', csrfProtection, logout);
router.get('/me', authenticate, authorize('ADMIN', 'STAFF', 'CLIENT'), getMe);

export default router;
