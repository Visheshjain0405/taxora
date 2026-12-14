import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  approveSubmissionHandler,
  cancelDocumentRequestHandler,
  createDocumentRequestHandler,
  downloadAdminSubmissionHandler,
  getAdminDocumentRequestHandler,
  getAdminReminderSummaryHandler,
  getRequestReminderHistoryHandler,
  getTemplatesHandler,
  listAdminDocumentRequestsHandler,
  listRequestSubmissionsHandler,
  previewAdminSubmissionHandler,
  rejectSubmissionHandler,
  sendManualReminderHandler,
} from '../controllers/documentRequestController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';

const router = Router();

const manualReminderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 30 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many reminder requests. Please wait a moment and try again.',
  },
});

router.use(authenticate);
router.use(authorize('ADMIN'));
router.use(csrfProtection);

router.get('/templates', getTemplatesHandler);
router.get('/reminders/summary', getAdminReminderSummaryHandler);
router.get('/', listAdminDocumentRequestsHandler);
router.post('/', createDocumentRequestHandler);
router.get('/:requestId', getAdminDocumentRequestHandler);
router.post('/:requestId/cancel', cancelDocumentRequestHandler);
router.post('/:requestId/remind', manualReminderLimiter, sendManualReminderHandler);
router.get('/:requestId/reminders', getRequestReminderHistoryHandler);
router.get('/:requestId/submissions', listRequestSubmissionsHandler);
router.get('/:requestId/submissions/:submissionId/preview', previewAdminSubmissionHandler);
router.get('/:requestId/submissions/:submissionId/download', downloadAdminSubmissionHandler);
router.post('/:requestId/submissions/:submissionId/approve', approveSubmissionHandler);
router.post('/:requestId/submissions/:submissionId/reject', rejectSubmissionHandler);

export default router;
