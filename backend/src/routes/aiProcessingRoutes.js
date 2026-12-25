import { Router } from 'express';
import {
  analyzeTemporaryBulkFileHandler,
  approveBatchAiResultsHandler,
  cancelAiJobHandler,
  getAiJobStatusHandler,
  getBatchAiSummaryHandler,
  pauseAiJobHandler,
  reprocessAiDocumentHandler,
  resumeAiJobHandler,
  retryFailedAiDocumentHandler,
  reviewAiDocumentResultHandler,
  startBatchAiProcessingHandler,
} from '../controllers/aiProcessingController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { handleSingleFileUpload } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate);
router.use(authorize('ADMIN', 'STAFF'));
router.use(csrfProtection);

router.post('/analyze-file', handleSingleFileUpload, analyzeTemporaryBulkFileHandler);
router.post('/batches/:batchId/start', startBatchAiProcessingHandler);
router.get('/batches/:batchId', getBatchAiSummaryHandler);
router.post('/batches/:batchId/approve', approveBatchAiResultsHandler);
router.get('/jobs/:jobId', getAiJobStatusHandler);
router.post('/jobs/:jobId/cancel', cancelAiJobHandler);
router.post('/jobs/:jobId/pause', pauseAiJobHandler);
router.post('/jobs/:jobId/resume', resumeAiJobHandler);
router.post('/documents/:documentId/retry', retryFailedAiDocumentHandler);
router.post('/documents/:documentId/reprocess', reprocessAiDocumentHandler);
router.patch('/documents/:documentId/review', reviewAiDocumentResultHandler);

export default router;
