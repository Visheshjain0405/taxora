import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { submitEarlyAccessEnquiryHandler } from '../controllers/earlyAccessController.js';

const router = Router();
const isProdEnv = process.env.NODE_ENV === 'production';

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProdEnv ? 10 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many early access requests. Please try again later.',
  },
});

router.post('/early-access', enquiryLimiter, submitEarlyAccessEnquiryHandler);

export default router;
