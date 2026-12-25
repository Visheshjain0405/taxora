import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  acceptAdminInviteHandler,
  changePasswordHandler,
  clientLogin,
  forgotPasswordHandler,
  getCsrfToken,
  getMe,
  getSetupStatus,
  login,
  logout,
  resetPasswordHandler,
  setupAdmin,
  validateAdminInviteHandler,
  validateResetTokenHandler,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';

const router = Router();

const isProdEnv = process.env.NODE_ENV === 'production';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isProdEnv ? 15 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many password reset requests. Please try again after 15 minutes.',
  },
});

const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many password reset attempts. Please try again after 15 minutes.',
  },
});

router.get('/csrf-token', getCsrfToken);
router.get('/setup-status', getSetupStatus);
router.post('/setup', authLimiter, csrfProtection, setupAdmin);
router.get('/admin-invitations/:token', authLimiter, validateAdminInviteHandler);
router.post('/admin-invitations/accept', authLimiter, csrfProtection, acceptAdminInviteHandler);
router.post('/login', authLimiter, csrfProtection, login);
router.post('/client/login', authLimiter, csrfProtection, clientLogin);
router.post('/forgot-password', forgotPasswordLimiter, csrfProtection, forgotPasswordHandler);
router.get('/reset-password/:token/validate', resetPasswordLimiter, validateResetTokenHandler);
router.post('/reset-password', resetPasswordLimiter, csrfProtection, resetPasswordHandler);
router.post('/logout', csrfProtection, logout);
router.get('/me', authenticate, authorize('ADMIN', 'STAFF', 'CLIENT'), getMe);
router.post(
  '/change-password',
  authenticate,
  authorize('ADMIN', 'STAFF', 'CLIENT'),
  csrfProtection,
  changePasswordHandler
);

export default router;
