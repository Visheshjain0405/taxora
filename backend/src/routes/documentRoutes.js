import { Router } from 'express';
import {
  archiveDocumentHandler,
  createDocumentHandler,
  deleteDocumentFileHandler,
  downloadDocumentFileHandler,
  getDocumentByIdHandler,
  listDocumentsHandler,
  previewDocumentFileHandler,
  restoreDocumentHandler,
  updateDocumentHandler,
  uploadDocumentFileHandler,
} from '../controllers/documentController.js';
import {
  cancelBulkBatchHandler,
  createBulkBatchHandler,
  getBulkBatchStatusHandler,
  retryBulkBatchHandler,
  uploadBulkBatchItemHandler,
  validateBulkItemsHandler,
} from '../controllers/bulkUploadController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { handleSingleFileUpload } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate);
router.use(authorize('ADMIN', 'STAFF'));
router.use(csrfProtection);

// Bulk upload routes (must be registered before /:id routes)
router.post('/bulk/validate', validateBulkItemsHandler);
router.post('/bulk', createBulkBatchHandler);
router.get('/bulk/:batchId', getBulkBatchStatusHandler);
router.post('/bulk/:batchId/upload', handleSingleFileUpload, uploadBulkBatchItemHandler);
router.post('/bulk/:batchId/retry', retryBulkBatchHandler);
router.post('/bulk/:batchId/cancel', cancelBulkBatchHandler);

// Single document routes
router.post('/', createDocumentHandler);
router.get('/', listDocumentsHandler);
router.get('/:id', getDocumentByIdHandler);
router.put('/:id', updateDocumentHandler);
router.patch('/:id/archive', archiveDocumentHandler);
router.patch('/:id/restore', restoreDocumentHandler);
router.post('/:id/upload', handleSingleFileUpload, uploadDocumentFileHandler);
router.get('/:id/preview', previewDocumentFileHandler);
router.get('/:id/download', downloadDocumentFileHandler);
router.delete('/:id/file', deleteDocumentFileHandler);

export default router;
