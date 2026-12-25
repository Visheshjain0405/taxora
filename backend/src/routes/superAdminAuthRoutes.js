import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getSuperAdminCsrf,
  getSuperAdminMe,
  superAdminLogin,
  superAdminLogout,
} from '../controllers/superAdminAuthController.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';

const router = Router();
const isProdEnv = process.env.NODE_ENV === 'production';

const superAdminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProdEnv ? 10 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});

router.get('/csrf', getSuperAdminCsrf);
router.post('/login', superAdminAuthLimiter, csrfProtection, superAdminLogin);
router.post('/logout', csrfProtection, superAdminLogout);
router.get('/me', requireSuperAdmin, getSuperAdminMe);

export default router;
