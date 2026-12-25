import { cleanupTempFile } from '../middleware/uploadMiddleware.js';
import {
  analyzeTemporaryBulkFile,
  approveBatchAiResults,
  cancelAiJob,
  getAiJobStatus,
  getBatchAiSummary,
  pauseAiJob,
  reprocessAiDocument,
  resumeAiJob,
  retryFailedAiDocument,
  reviewAiDocumentResult,
  startBatchAiProcessing,
} from '../services/aiProcessingService.js';

export async function getBatchAiSummaryHandler(req, res, next) {
  try {
    const summary = await getBatchAiSummary({
      user: req.user,
      batchId: req.params.batchId,
    });
    return res.json({ success: true, ...summary });
  } catch (error) {
    return next(error);
  }
}

export async function startBatchAiProcessingHandler(req, res, next) {
  try {
    const job = await startBatchAiProcessing({
      user: req.user,
      batchId: req.params.batchId,
      runAsync: true,
    });
    return res.status(202).json({
      success: true,
      message: 'AI processing job started.',
      job,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAiJobStatusHandler(req, res, next) {
  try {
    const job = await getAiJobStatus({
      user: req.user,
      jobId: req.params.jobId,
    });
    return res.json({ success: true, job });
  } catch (error) {
    return next(error);
  }
}

export async function cancelAiJobHandler(req, res, next) {
  try {
    const job = await cancelAiJob({
      user: req.user,
      jobId: req.params.jobId,
    });
    return res.json({
      success: true,
      message: 'AI processing job cancelled.',
      job,
    });
  } catch (error) {
    return next(error);
  }
}

export async function pauseAiJobHandler(req, res, next) {
  try {
    const job = await pauseAiJob({
      user: req.user,
      jobId: req.params.jobId,
    });
    return res.json({
      success: true,
      message: 'AI processing job paused.',
      job,
    });
  } catch (error) {
    return next(error);
  }
}

export async function resumeAiJobHandler(req, res, next) {
  try {
    const job = await resumeAiJob({
      user: req.user,
      jobId: req.params.jobId,
      runAsync: true,
    });
    return res.json({
      success: true,
      message: 'AI processing job resumed.',
      job,
    });
  } catch (error) {
    return next(error);
  }
}

export async function retryFailedAiDocumentHandler(req, res, next) {
  try {
    const job = await retryFailedAiDocument({
      user: req.user,
      documentId: req.params.documentId,
    });
    return res.json({
      success: true,
      message: 'Document retried.',
      job,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reprocessAiDocumentHandler(req, res, next) {
  try {
    const job = await reprocessAiDocument({
      user: req.user,
      documentId: req.params.documentId,
    });
    return res.json({
      success: true,
      message: 'Document reprocessed.',
      job,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reviewAiDocumentResultHandler(req, res, next) {
  try {
    const job = await reviewAiDocumentResult({
      user: req.user,
      documentId: req.params.documentId,
      payload: req.body || {},
    });
    return res.json({
      success: true,
      message: 'AI suggestion review saved.',
      job,
    });
  } catch (error) {
    return next(error);
  }
}

export async function analyzeTemporaryBulkFileHandler(req, res, next) {
  try {
    const result = await analyzeTemporaryBulkFile({
      user: req.user,
      file: req.file,
      itemKey: req.body?.itemKey || '',
      batchTag: req.body?.batchTag || 'PRE_UPLOAD_DRAFT',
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

export async function approveBatchAiResultsHandler(req, res, next) {
  try {
    const result = await approveBatchAiResults({
      user: req.user,
      batchId: req.params.batchId,
      documentIds: req.body?.documentIds || null,
    });
    return res.json({
      success: true,
      message: `Approved ${result.approvedCount} reviewed document(s).`,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}
