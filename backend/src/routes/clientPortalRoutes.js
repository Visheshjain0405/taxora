import { Router } from 'express';
import {
  downloadClientPortalDocumentHandler,
  getClientDashboardHandler,
  getClientPortalDocumentHandler,
  getClientPortalProfileHandler,
  listClientPortalDocumentsHandler,
  previewClientPortalDocumentHandler,
} from '../controllers/clientPortalController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';

const router = Router();

router.use(authenticate);
router.use(authorize('CLIENT'));

router.get('/dashboard', getClientDashboardHandler);
router.get('/documents', listClientPortalDocumentsHandler);
router.get('/documents/:documentId', getClientPortalDocumentHandler);
router.get('/documents/:documentId/preview', previewClientPortalDocumentHandler);
router.get('/documents/:documentId/download', downloadClientPortalDocumentHandler);
router.get('/profile', getClientPortalProfileHandler);

export default router;
