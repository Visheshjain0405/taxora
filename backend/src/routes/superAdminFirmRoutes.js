import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  createFirmHandler,
  getFirmDetailsHandler,
  getFirmUsageHandler,
  listFirmsHandler,
  resendFirmInviteHandler,
  updateFirmProfileHandler,
  updateFirmStatusHandler,
} from '../controllers/superAdminFirmController.js';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';
import { csrfProtection } from '../middleware/csrfProtection.js';

const router = Router();
const isProdEnv = process.env.NODE_ENV === 'production';

const firmCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProdEnv ? 20 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many firm creation requests. Please try again later.',
  },
});

router.use(requireSuperAdmin);
router.use(csrfProtection);

router.get('/', listFirmsHandler);
router.post('/', firmCreateLimiter, createFirmHandler);
router.get('/:firmId', getFirmDetailsHandler);
router.patch('/:firmId', updateFirmProfileHandler);
router.patch('/:firmId/status', updateFirmStatusHandler);
router.get('/:firmId/usage', getFirmUsageHandler);
router.post('/:firmId/resend-invite', firmCreateLimiter, resendFirmInviteHandler);

export default router;
