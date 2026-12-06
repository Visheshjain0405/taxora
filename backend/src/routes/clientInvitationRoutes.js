import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  acceptInvitationHandler,
  validateInvitationHandler,
} from '../controllers/clientPortalController.js';
import { csrfProtection } from '../middleware/csrfProtection.js';

const router = Router();

const inviteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many invitation requests. Please try again later.',
  },
});

router.get('/:token', validateInvitationHandler);
router.post('/accept', inviteLimiter, csrfProtection, acceptInvitationHandler);

export default router;
