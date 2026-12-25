import { Router } from 'express';
import {
  createFirmFeedbackHandler,
  getFirmFeedbackByIdHandler,
  listFirmFeedbackHandler,
} from '../controllers/feedbackController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';

const router = Router();

router.use(authenticate);
router.use(authorize('ADMIN', 'STAFF'));
router.use(csrfProtection);

router.post('/', createFirmFeedbackHandler);
router.get('/', listFirmFeedbackHandler);
router.get('/:id', getFirmFeedbackByIdHandler);

export default router;

