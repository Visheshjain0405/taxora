import { cleanupTempFile } from '../middleware/uploadMiddleware.js';
import {
  cancelBulkBatch,
  createBulkBatch,
  getBulkBatchStatus,
  prepareBulkBatchRetry,
  uploadBulkBatchItem,
  validateBulkItems,
} from '../services/bulkUploadService.js';

export async function validateBulkItemsHandler(req, res, next) {
  try {
    const result = await validateBulkItems({
      firmId: req.user.firmId,
      items: req.body?.items,
    });
    return res.json({
      success: true,
      valid: result.valid,
      summary: result.summary,
      results: result.results,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createBulkBatchHandler(req, res, next) {
  try {
    const batch = await createBulkBatch({
      user: req.user,
      items: req.body?.items,
    });
    return res.status(201).json({
      success: true,
      message: 'Bulk upload batch created.',
      batch,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getBulkBatchStatusHandler(req, res, next) {
  try {
    const batch = await getBulkBatchStatus({
      user: req.user,
      batchId: req.params.batchId,
    });
    return res.json({
      success: true,
      batch,
    });
  } catch (error) {
    return next(error);
  }
}

export async function uploadBulkBatchItemHandler(req, res, next) {
  try {
    const result = await uploadBulkBatchItem({
      user: req.user,
      batchId: req.params.batchId,
      itemKey: req.body?.itemKey,
      file: req.file,
    });
    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  } finally {
    if (req.file?.path) {
      await cleanupTempFile(req.file.path);
    }
  }
}

export async function retryBulkBatchHandler(req, res, next) {
  try {
    const batch = await prepareBulkBatchRetry({
      user: req.user,
      batchId: req.params.batchId,
      itemKeys: req.body?.itemKeys || null,
    });
    return res.json({
      success: true,
      message: 'Failed items reset for retry.',
      batch,
    });
  } catch (error) {
    return next(error);
  }
}

export async function cancelBulkBatchHandler(req, res, next) {
  try {
    const batch = await cancelBulkBatch({
      user: req.user,
      batchId: req.params.batchId,
    });
    return res.json({
      success: true,
      message: 'Pending batch items cancelled.',
      batch,
    });
  } catch (error) {
    return next(error);
  }
}
