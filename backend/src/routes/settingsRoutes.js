import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import {
  isSmtpConfigured,
  mapSmtpError,
  verifySmtpConnection,
} from '../services/emailService.js';

const router = Router();

router.use(authenticate);
router.use(authorize('ADMIN'));

router.get('/email-status', async (_req, res) => {
  if (!isSmtpConfigured()) {
    return res.json({
      configured: false,
      connected: false,
      message:
        'SMTP is not configured. Please configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM_EMAIL.',
    });
  }

  try {
    await verifySmtpConnection();
    return res.json({
      configured: true,
      connected: true,
      message: 'SMTP connection verified successfully.',
    });
  } catch (err) {
    const safeError = mapSmtpError(err);
    return res.json({
      configured: true,
      connected: false,
      message: safeError.message,
    });
  }
});

export default router;
