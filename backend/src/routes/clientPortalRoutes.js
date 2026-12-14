import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  downloadClientPortalDocumentHandler,
  getClientDashboardHandler,
  getClientFirmInfoHandler,
  getClientPortalDocumentHandler,
  getClientPortalProfileHandler,
  getClientUnreadNotificationCountHandler,
  listClientNotificationsHandler,
  listClientPortalDocumentsHandler,
  markAllClientNotificationsReadHandler,
  markClientNotificationReadHandler,
  previewClientPortalDocumentHandler,
} from '../controllers/clientPortalController.js';
import {
  downloadClientSubmissionHandler,
  getClientDocumentRequestHandler,
  listClientDocumentRequestsHandler,
  previewClientSubmissionHandler,
  submitClientRequestFileHandler,
} from '../controllers/documentRequestController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { handleSingleFileUpload } from '../middleware/uploadMiddleware.js';

const submissionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 30 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many file submission attempts. Please try again shortly.',
  },
});

const router = Router();

router.use(authenticate);
router.use(authorize('CLIENT'));
router.use(csrfProtection);

router.get('/dashboard', getClientDashboardHandler);
router.get('/documents', listClientPortalDocumentsHandler);
router.get('/documents/:documentId', getClientPortalDocumentHandler);
router.get('/documents/:documentId/preview', previewClientPortalDocumentHandler);
router.get('/documents/:documentId/download', downloadClientPortalDocumentHandler);
router.get('/profile', getClientPortalProfileHandler);
router.get('/firm-info', getClientFirmInfoHandler);
router.get('/notifications', listClientNotificationsHandler);
router.get('/notifications/unread-count', getClientUnreadNotificationCountHandler);
router.patch('/notifications/read-all', markAllClientNotificationsReadHandler);
router.patch('/notifications/:notificationId/read', markClientNotificationReadHandler);

router.get('/document-requests', listClientDocumentRequestsHandler);
router.get('/document-requests/:requestId', getClientDocumentRequestHandler);
router.post(
  '/document-requests/:requestId/submissions',
  submissionLimiter,
  handleSingleFileUpload,
  submitClientRequestFileHandler
);
router.get(
  '/document-requests/:requestId/submissions/:submissionId/preview',
  previewClientSubmissionHandler
);
router.get(
  '/document-requests/:requestId/submissions/:submissionId/download',
  downloadClientSubmissionHandler
);

export default router;
