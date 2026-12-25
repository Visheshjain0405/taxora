import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { AI_PROVIDER, calculateEstimatedCost, getRateCardForModel } from '../config/gemini.js';
import { validateUploadedFile } from '../utils/fileValidation.js';
import { getEffectiveGeminiConfig } from './aiUsageService.js';
import { AiProcessingJob } from '../models/AiProcessingJob.js';
import { AiUsageRecord } from '../models/AiUsageRecord.js';
import { BulkUploadBatch } from '../models/BulkUploadBatch.js';
import { Client } from '../models/Client.js';
import { Document, DOCUMENT_CATEGORIES } from '../models/Document.js';
import { logDocumentActivity } from './activityService.js';
import { matchClientForFirm } from './aiClientMatchingService.js';
import { analyzeDocumentWithGemini } from './geminiService.js';
import * as storageService from './storageService.js';

const YEAR_FORMAT_REGEX = /^\d{4}-\d{2}$/;

function createJobId() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TXAI-${datePart}-${randPart}`;
}

function toJobDTO(job) {
  if (!job) return null;
  return {
    id: job._id.toString(),
    jobId: job.jobId,
    batchId: job.batchId,
    provider: job.provider || AI_PROVIDER,
    projectId: job.projectId || '',
    location: job.location || 'global',
    modelId: job.modelId,
    status: job.status,
    totalDocuments: job.totalDocuments,
    completedCount: job.completedCount,
    failedCount: job.failedCount,
    pendingCount: job.pendingCount,
    approvedCount: job.approvedCount || 0,
    cancelRequested: Boolean(job.cancelRequested),
    isPaused: Boolean(job.isPaused),
    pausedAt: job.pausedAt || null,
    resumedAt: job.resumedAt || null,
    startedAt: job.startedAt || null,
    completedAt: job.completedAt || null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    items: (job.items || []).map((it) => ({
      documentId: it.documentId.toString(),
      documentCode: it.documentCode || '',
      fileName: it.fileName || '',
      contentType: it.contentType || '',
      manualAssignment: {
        clientId: it.manualAssignment?.clientId ? it.manualAssignment.clientId.toString() : null,
        category: it.manualAssignment?.category || null,
        financialYear: it.manualAssignment?.financialYear || '',
        assessmentYear: it.manualAssignment?.assessmentYear || '',
        title: it.manualAssignment?.title || '',
      },
      status: it.status,
      extracted: it.extracted || {},
      clientMatch: {
        matchStatus: it.clientMatch?.matchStatus || 'UNMATCHED',
        suggestedClientId: it.clientMatch?.suggestedClientId
          ? it.clientMatch.suggestedClientId.toString()
          : null,
        suggestedClientCode: it.clientMatch?.suggestedClientCode || '',
        suggestedClientName: it.clientMatch?.suggestedClientName || '',
        confidence: it.clientMatch?.confidence ?? 0,
        reason: it.clientMatch?.reason || '',
        alternatives: (it.clientMatch?.alternatives || []).map((alt) => ({
          clientId: alt.clientId.toString(),
          clientCode: alt.clientCode || '',
          fullName: alt.fullName || '',
          companyName: alt.companyName || '',
          confidence: alt.confidence ?? 0,
          reason: alt.reason || '',
        })),
      },
      review: {
        decision: it.review?.decision || 'PENDING_REVIEW',
        finalClientId: it.review?.finalClientId ? it.review.finalClientId.toString() : null,
        finalCategory: it.review?.finalCategory || null,
        finalFinancialYear: it.review?.finalFinancialYear || '',
        finalAssessmentYear: it.review?.finalAssessmentYear || '',
        reviewedAt: it.review?.reviewedAt || null,
        approvedAt: it.review?.approvedAt || null,
      },
      attempts: it.attempts || 0,
      errorCategory: it.errorCategory || '',
      errorMessage: it.errorMessage || '',
      processedAt: it.processedAt || null,
    })),
  };
}

async function recalculateJobCounts(jobId, firmId) {
  const job = await AiProcessingJob.findOne({ jobId, firmId }).lean();
  if (!job) return null;

  let completedCount = 0;
  let failedCount = 0;
  let pendingCount = 0;
  let approvedCount = 0;

  for (const it of job.items || []) {
    if (it.status === 'APPROVED') {
      approvedCount += 1;
      completedCount += 1;
    } else if (it.status === 'COMPLETED' || it.status === 'REJECTED') {
      completedCount += 1;
    } else if (it.status === 'FAILED') {
      failedCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  let status = 'RUNNING';
  let completedAt = null;

  if (job.cancelRequested && pendingCount === 0) {
    status = 'CANCELLED';
    completedAt = new Date();
  } else if (job.isPaused && pendingCount > 0) {
    status = 'PAUSED';
    completedAt = null;
  } else if (pendingCount === 0) {
    completedAt = new Date();
    if (failedCount === job.totalDocuments) status = 'FAILED';
    else if (failedCount > 0) status = 'COMPLETED_WITH_ERRORS';
    else status = 'COMPLETED';
  }

  return AiProcessingJob.findOneAndUpdate(
    { jobId, firmId },
    {
      $set: {
        completedCount,
        failedCount,
        pendingCount,
        approvedCount,
        status,
        completedAt,
      },
    },
    { new: true }
  ).lean();
}

export async function processSingleAiDocumentItem({
  jobId,
  batchId,
  firmId,
  userId,
  documentId,
  modelId,
  storage = storageService,
  geminiClient = null,
}) {
  const cfg = await getEffectiveGeminiConfig();
  const activeModel = modelId || cfg.model;
  const activeProjectId = cfg.projectId || '';
  const activeLocation = cfg.location || 'global';
  const activeRateCard =
    (cfg.rateCards || []).find((rc) => rc.modelId === activeModel) ||
    getRateCardForModel(activeModel);

  // Idempotency guard: never reprocess a document already COMPLETED or APPROVED in this job unless explicit reprocess
  const existingJob = await AiProcessingJob.findOne({ jobId, firmId }).lean();
  const existingItem = existingJob?.items?.find(
    (it) => it.documentId.toString() === String(documentId)
  );
  if (existingItem && (existingItem.status === 'COMPLETED' || existingItem.status === 'APPROVED')) {
    return existingJob;
  }

  await AiProcessingJob.findOneAndUpdate(
    { jobId, firmId, 'items.documentId': documentId },
    {
      $set: {
        'items.$.status': 'PROCESSING',
        'items.$.errorCategory': '',
        'items.$.errorMessage': '',
        'items.$.updatedAt': new Date(),
      },
    }
  );

  let doc = null;
  try {
    doc = await Document.findOne({
      _id: documentId,
      firmId,
      status: 'ACTIVE',
      uploadStatus: 'UPLOADED',
    }).select('+storageKey');

    if (!doc || !doc.storageKey) {
      const err = new Error('Uploaded document not found in firm.');
      err.errorCategory = 'DOCUMENT_NOT_FOUND';
      throw err;
    }

    const fileBuffer = await storage.downloadFileBuffer(doc.storageKey, firmId);
    const aiResult = await analyzeDocumentWithGemini({
      buffer: fileBuffer,
      contentType: doc.contentType,
      fileName: doc.fileName,
      projectId: activeProjectId,
      location: activeLocation,
      modelId: activeModel,
      maxOutputTokens: cfg.maxOutputTokens,
      maxRetries: cfg.maxRetries,
      clientOverride: geminiClient,
    });

    const clientMatch = await matchClientForFirm({
      firmId,
      extractedClientName: aiResult.extracted.extractedClientName,
      maskedIdentifier: aiResult.extracted.maskedIdentifier,
    });

    const costInfo = aiResult.usage.usageAvailable
      ? calculateEstimatedCost({
          modelId: aiResult.modelId,
          location: aiResult.location || activeLocation,
          inputTokens: aiResult.usage.inputTokens,
          outputTokens: aiResult.usage.outputTokens,
          cachedTokens: aiResult.usage.cachedTokens || 0,
          usdToInrRate: cfg.usdToInrRate,
          rateCardOverride: activeRateCard,
        })
      : {
          estimatedCostUsd: null,
          estimatedCostInr: null,
          exchangeRateUsdToInr: cfg.usdToInrRate,
          pricingVersion: activeRateCard?.pricingVersion || null,
          pricingEffectiveDate: activeRateCard?.effectiveDate || null,
        };

    const usageDoc = await AiUsageRecord.create({
      firmId,
      userId,
      batchId,
      jobId,
      documentId: doc._id,
      provider: AI_PROVIDER,
      projectId: aiResult.projectId || activeProjectId,
      location: aiResult.location || activeLocation,
      modelId: aiResult.modelId,
      requestedAt: new Date(),
      usageAvailable: aiResult.usage.usageAvailable,
      inputTokens: aiResult.usage.inputTokens,
      outputTokens: aiResult.usage.outputTokens,
      totalTokens: aiResult.usage.totalTokens,
      cachedTokens: aiResult.usage.cachedTokens,
      thinkingTokens: aiResult.usage.thinkingTokens,
      status: 'SUCCESS',
      retryCount: aiResult.retryCount || 0,
      estimatedCostUsd: costInfo.estimatedCostUsd,
      estimatedCostInr: costInfo.estimatedCostInr,
      exchangeRateUsdToInr: costInfo.exchangeRateUsdToInr,
      pricingVersion: costInfo.pricingVersion,
      pricingEffectiveDate: costInfo.pricingEffectiveDate,
    });

    await AiProcessingJob.findOneAndUpdate(
      { jobId, firmId, 'items.documentId': documentId },
      {
        $set: {
          'items.$.status': 'COMPLETED',
          'items.$.extracted': aiResult.extracted,
          'items.$.clientMatch': clientMatch,
          'items.$.usageRecordId': usageDoc._id,
          'items.$.estimatedCostUsd': costInfo.estimatedCostUsd,
          'items.$.estimatedCostInr': costInfo.estimatedCostInr,
          'items.$.errorCategory': '',
          'items.$.errorMessage': '',
          'items.$.processedAt': new Date(),
          'items.$.updatedAt': new Date(),
        },
        $inc: { 'items.$.attempts': 1 },
      }
    );

    return await recalculateJobCounts(jobId, firmId);
  } catch (error) {
    const errorCategory = error?.errorCategory || 'PROVIDER_ERROR';
    const safeErrorMessage = String(error?.message || 'AI processing failed.').slice(0, 300);

    await AiUsageRecord.create({
      firmId,
      userId,
      batchId,
      jobId,
      documentId,
      provider: AI_PROVIDER,
      projectId: activeProjectId,
      location: activeLocation,
      modelId: activeModel,
      requestedAt: new Date(),
      usageAvailable: false,
      status: 'FAILED',
      retryCount: Number(error?.retryCount || 0),
      errorCategory,
      exchangeRateUsdToInr: cfg.usdToInrRate,
      pricingVersion: activeRateCard?.pricingVersion || null,
      pricingEffectiveDate: activeRateCard?.effectiveDate || null,
    }).catch(() => {});

    await AiProcessingJob.findOneAndUpdate(
      { jobId, firmId, 'items.documentId': documentId },
      {
        $set: {
          'items.$.status': 'FAILED',
          'items.$.errorCategory': errorCategory,
          'items.$.errorMessage': safeErrorMessage,
          'items.$.updatedAt': new Date(),
        },
        $inc: { 'items.$.attempts': 1 },
      }
    );

    return await recalculateJobCounts(jobId, firmId);
  }
}

export async function runAiJobQueue({
  jobId,
  firmId,
  userId,
  storage = storageService,
  geminiClient = null,
}) {
  const cfg = await getEffectiveGeminiConfig();
  const job = await AiProcessingJob.findOneAndUpdate(
    { jobId, firmId },
    { $set: { status: 'RUNNING', startedAt: new Date() } },
    { new: true }
  ).lean();

  if (!job) return null;

  const pendingItems = (job.items || []).filter((it) => it.status === 'PENDING');
  let cursor = 0;
  const workerCount = Math.min(cfg.maxConcurrency, Math.max(1, pendingItems.length));

  const worker = async () => {
    while (true) {
      const latest = await AiProcessingJob.findOne({ jobId, firmId })
        .select('cancelRequested isPaused')
        .lean();
      if (!latest || latest.cancelRequested || latest.isPaused) break;

      const idx = cursor;
      cursor += 1;
      if (idx >= pendingItems.length) break;

      await processSingleAiDocumentItem({
        jobId,
        batchId: job.batchId,
        firmId,
        userId,
        documentId: pendingItems[idx].documentId,
        modelId: job.modelId,
        storage,
        geminiClient,
      });
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return recalculateJobCounts(jobId, firmId);
}

export async function getBatchAiSummary({ user, batchId }) {
  const normalizedBatchId = String(batchId || '').trim().toUpperCase();
  const batch = await BulkUploadBatch.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  }).lean();

  if (!batch) {
    const err = new Error('Bulk upload batch not found.');
    err.statusCode = 404;
    throw err;
  }

  const uploadedDocIds = (batch.items || [])
    .filter((it) => it.status === 'UPLOADED' && it.documentId)
    .map((it) => it.documentId);

  const eligibleDocs =
    uploadedDocIds.length > 0
      ? await Document.find({
          _id: { $in: uploadedDocIds },
          firmId: user.firmId,
          status: 'ACTIVE',
          uploadStatus: 'UPLOADED',
        })
          .select('_id')
          .lean()
      : [];

  const latestJob = await AiProcessingJob.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  })
    .sort({ createdAt: -1 })
    .lean();

  const cfg = await getEffectiveGeminiConfig();

  return {
    batchId: normalizedBatchId,
    eligibleCount: eligibleDocs.length,
    geminiConfigured: cfg.configured,
    limits: {
      maxJobDocuments: cfg.maxJobDocuments,
      maxConcurrency: cfg.maxConcurrency,
    },
    latestJob: toJobDTO(latestJob),
  };
}

export async function startBatchAiProcessing({
  user,
  batchId,
  runAsync = true,
  storage = storageService,
  geminiClient = null,
}) {
  const cfg = await getEffectiveGeminiConfig();
  if (!geminiClient && !cfg.configured) {
    const err = new Error(
      'Vertex AI is not configured on the server. Set VERTEX_AI_API_KEY, GOOGLE_CLOUD_PROJECT, GOOGLE_CLOUD_LOCATION, and VERTEX_AI_MODEL.'
    );
    err.statusCode = 503;
    throw err;
  }

  const normalizedBatchId = String(batchId || '').trim().toUpperCase();
  const batch = await BulkUploadBatch.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  }).lean();

  if (!batch) {
    const err = new Error('Bulk upload batch not found.');
    err.statusCode = 404;
    throw err;
  }

  const runningJob = await AiProcessingJob.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
    status: { $in: ['PENDING', 'RUNNING'] },
  }).lean();

  if (runningJob) {
    const err = new Error('An AI processing job is already running for this batch.');
    err.statusCode = 409;
    throw err;
  }

  const uploadedDocIds = (batch.items || [])
    .filter((it) => it.status === 'UPLOADED' && it.documentId)
    .map((it) => it.documentId);

  const eligibleDocs =
    uploadedDocIds.length > 0
      ? await Document.find({
          _id: { $in: uploadedDocIds },
          firmId: user.firmId,
          status: 'ACTIVE',
          uploadStatus: 'UPLOADED',
        }).lean()
      : [];

  if (eligibleDocs.length === 0) {
    const err = new Error('No eligible uploaded documents found in this batch for AI processing.');
    err.statusCode = 400;
    throw err;
  }

  if (eligibleDocs.length > cfg.maxJobDocuments) {
    const err = new Error(
      `Batch exceeds maximum AI job limit of ${cfg.maxJobDocuments} documents.`
    );
    err.statusCode = 400;
    throw err;
  }

  // Idempotency: avoid reprocessing documents already completed/approved for this batch
  const previousJobs = await AiProcessingJob.find({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  }).lean();

  const alreadyProcessedSet = new Set();
  for (const prev of previousJobs) {
    for (const it of prev.items || []) {
      if (it.status === 'COMPLETED' || it.status === 'APPROVED') {
        alreadyProcessedSet.add(it.documentId.toString());
      }
    }
  }

  const targetDocs = eligibleDocs.filter((d) => !alreadyProcessedSet.has(d._id.toString()));
  if (targetDocs.length === 0) {
    const err = new Error(
      'All uploaded documents in this batch have already been processed by AI. Use explicit reprocess for individual documents.'
    );
    err.statusCode = 409;
    throw err;
  }

  const jobId = createJobId();
  const jobItems = targetDocs.map((doc) => ({
    documentId: doc._id,
    documentCode: doc.documentId || '',
    fileName: doc.fileName || '',
    contentType: doc.contentType || '',
    manualAssignment: {
      clientId: doc.clientId || null,
      category: doc.category || null,
      financialYear: doc.financialYear || '',
      assessmentYear: doc.assessmentYear || '',
      title: doc.title || '',
    },
    status: 'PENDING',
    review: {
      decision: 'PENDING_REVIEW',
      finalClientId: doc.clientId || null,
      finalCategory: doc.category || null,
      finalFinancialYear: doc.financialYear || '',
      finalAssessmentYear: doc.assessmentYear || '',
    },
  }));

  const job = await AiProcessingJob.create({
    jobId,
    batchId: normalizedBatchId,
    firmId: user.firmId,
    createdBy: user.id,
    provider: AI_PROVIDER,
    projectId: cfg.projectId || '',
    location: cfg.location || 'global',
    modelId: cfg.model,
    status: 'PENDING',
    totalDocuments: jobItems.length,
    completedCount: 0,
    failedCount: 0,
    pendingCount: jobItems.length,
    approvedCount: 0,
    items: jobItems,
  });

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Started Gemini AI document processing job',
    actionType: 'AI_PROCESSING_STARTED',
    details: `${jobId} · ${normalizedBatchId} · ${jobItems.length} documents`,
  });

  if (runAsync) {
    setImmediate(() => {
      runAiJobQueue({
        jobId,
        firmId: user.firmId,
        userId: user.id,
        storage,
        geminiClient,
      }).catch((err) => {
        console.error('[AI Job Background Error]', err?.message || err);
      });
    });
  } else {
    const finished = await runAiJobQueue({
      jobId,
      firmId: user.firmId,
      userId: user.id,
      storage,
      geminiClient,
    });
    return toJobDTO(finished);
  }

  return toJobDTO(job);
}

export async function getAiJobStatus({ user, jobId }) {
  const normalizedJobId = String(jobId || '').trim().toUpperCase();
  const job = await AiProcessingJob.findOne({
    jobId: normalizedJobId,
    firmId: user.firmId,
  }).lean();

  if (!job) {
    const err = new Error('AI processing job not found.');
    err.statusCode = 404;
    throw err;
  }

  return toJobDTO(job);
}

export async function cancelAiJob({ user, jobId }) {
  const normalizedJobId = String(jobId || '').trim().toUpperCase();
  const job = await AiProcessingJob.findOne({
    jobId: normalizedJobId,
    firmId: user.firmId,
  });

  if (!job) {
    const err = new Error('AI processing job not found.');
    err.statusCode = 404;
    throw err;
  }

  job.cancelRequested = true;
  for (const it of job.items) {
    if (it.status === 'PENDING') {
      it.status = 'REJECTED';
      it.errorCategory = 'CANCELLED';
      it.errorMessage = 'Job cancelled by CA Admin.';
      it.updatedAt = new Date();
    }
  }
  await job.save();

  const updated = await recalculateJobCounts(normalizedJobId, user.firmId);

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Cancelled Gemini AI processing job',
    actionType: 'AI_PROCESSING_CANCELLED',
    details: normalizedJobId,
  });

  return toJobDTO(updated);
}

export async function pauseAiJob({ user, jobId }) {
  const normalizedJobId = String(jobId || '').trim().toUpperCase();
  const job = await AiProcessingJob.findOne({
    jobId: normalizedJobId,
    firmId: user.firmId,
  });

  if (!job) {
    const err = new Error('AI processing job not found.');
    err.statusCode = 404;
    throw err;
  }

  if (!['PENDING', 'RUNNING'].includes(job.status)) {
    const err = new Error('Only pending or running AI jobs can be paused.');
    err.statusCode = 400;
    throw err;
  }

  job.isPaused = true;
  job.pausedAt = new Date();
  job.status = 'PAUSED';
  await job.save();

  const updated = await recalculateJobCounts(normalizedJobId, user.firmId);
  return toJobDTO(updated);
}

export async function resumeAiJob({
  user,
  jobId,
  runAsync = true,
  storage = storageService,
  geminiClient = null,
}) {
  const normalizedJobId = String(jobId || '').trim().toUpperCase();
  const job = await AiProcessingJob.findOne({
    jobId: normalizedJobId,
    firmId: user.firmId,
  });

  if (!job) {
    const err = new Error('AI processing job not found.');
    err.statusCode = 404;
    throw err;
  }

  if (job.cancelRequested || job.status === 'CANCELLED') {
    const err = new Error('Cancelled AI processing jobs cannot be resumed.');
    err.statusCode = 400;
    throw err;
  }

  job.isPaused = false;
  job.resumedAt = new Date();
  job.status = 'RUNNING';
  await job.save();

  if (runAsync) {
    setImmediate(() => {
      runAiJobQueue({
        jobId: normalizedJobId,
        firmId: user.firmId,
        userId: user.id,
        storage,
        geminiClient,
      }).catch((err) => {
        console.error('[AI Job Resume Error]', err?.message || err);
      });
    });
    return toJobDTO(job.toObject());
  }

  const finished = await runAiJobQueue({
    jobId: normalizedJobId,
    firmId: user.firmId,
    userId: user.id,
    storage,
    geminiClient,
  });
  return toJobDTO(finished);
}

export async function recoverInterruptedAiJobs({
  storage = storageService,
  geminiClient = null,
  runAsync = true,
} = {}) {
  const interrupted = await AiProcessingJob.find({
    status: 'RUNNING',
    isPaused: false,
    cancelRequested: false,
  });

  let recoveredCount = 0;
  for (const job of interrupted) {
    let changed = false;
    for (const item of job.items || []) {
      if (item.status === 'PROCESSING') {
        item.status = 'PENDING';
        item.updatedAt = new Date();
        changed = true;
      }
    }
    if (changed) {
      await job.save();
    }
    recoveredCount += 1;
    if (runAsync) {
      setImmediate(() => {
        runAiJobQueue({
          jobId: job.jobId,
          firmId: job.firmId,
          userId: job.createdBy,
          storage,
          geminiClient,
        }).catch((err) => {
          console.error('[AI Job Recovery Error]', err?.message || err);
        });
      });
    } else {
      await runAiJobQueue({
        jobId: job.jobId,
        firmId: job.firmId,
        userId: job.createdBy,
        storage,
        geminiClient,
      });
    }
  }

  return recoveredCount;
}

export async function retryFailedAiDocument({
  user,
  documentId,
  storage = storageService,
  geminiClient = null,
}) {
  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    const err = new Error('Invalid document ID.');
    err.statusCode = 400;
    throw err;
  }

  const job = await AiProcessingJob.findOne({
    firmId: user.firmId,
    'items.documentId': documentId,
  })
    .sort({ createdAt: -1 })
    .lean();

  if (!job) {
    const err = new Error('AI processing record not found for this document.');
    err.statusCode = 404;
    throw err;
  }

  const item = job.items.find((it) => it.documentId.toString() === String(documentId));
  if (!item || item.status !== 'FAILED') {
    const err = new Error('Only failed AI document items can be retried.');
    err.statusCode = 400;
    throw err;
  }

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Retried failed AI document processing',
    actionType: 'AI_PROCESSING_RETRIED',
    details: `${job.jobId} · ${item.documentCode || documentId}`,
  });

  const updatedJob = await processSingleAiDocumentItem({
    jobId: job.jobId,
    batchId: job.batchId,
    firmId: user.firmId,
    userId: user.id,
    documentId: item.documentId,
    modelId: job.modelId,
    storage,
    geminiClient,
  });

  return toJobDTO(updatedJob);
}

export async function reprocessAiDocument({
  user,
  documentId,
  storage = storageService,
  geminiClient = null,
}) {
  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    const err = new Error('Invalid document ID.');
    err.statusCode = 400;
    throw err;
  }

  const job = await AiProcessingJob.findOne({
    firmId: user.firmId,
    'items.documentId': documentId,
  })
    .sort({ createdAt: -1 })
    .lean();

  if (!job) {
    const err = new Error('AI processing record not found for this document.');
    err.statusCode = 404;
    throw err;
  }

  const item = job.items.find((it) => it.documentId.toString() === String(documentId));
  if (!item) {
    const err = new Error('Document not found in AI processing job.');
    err.statusCode = 404;
    throw err;
  }

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Explicitly reprocessed AI document',
    actionType: 'AI_PROCESSING_REPROCESSED',
    details: `${job.jobId} · ${item.documentCode || documentId}`,
  });

  const updatedJob = await processSingleAiDocumentItem({
    jobId: job.jobId,
    batchId: job.batchId,
    firmId: user.firmId,
    userId: user.id,
    documentId: item.documentId,
    modelId: job.modelId,
    storage,
    geminiClient,
  });

  return toJobDTO(updatedJob);
}

export async function reviewAiDocumentResult({ user, documentId, payload = {} }) {
  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    const err = new Error('Invalid document ID.');
    err.statusCode = 400;
    throw err;
  }

  const job = await AiProcessingJob.findOne({
    firmId: user.firmId,
    'items.documentId': documentId,
  }).sort({ createdAt: -1 });

  if (!job) {
    const err = new Error('AI processing record not found for this document.');
    err.statusCode = 404;
    throw err;
  }

  const item = job.items.find((it) => it.documentId.toString() === String(documentId));
  if (!item) {
    const err = new Error('Document not found in AI job.');
    err.statusCode = 404;
    throw err;
  }

  const decision = String(payload.decision || 'CUSTOM').trim().toUpperCase();
  if (!['ACCEPTED_AI', 'CUSTOM', 'KEEP_MANUAL', 'REJECTED'].includes(decision)) {
    const err = new Error('Invalid review decision.');
    err.statusCode = 400;
    throw err;
  }

  let finalClientId = item.manualAssignment?.clientId || null;
  if (payload.finalClientId !== undefined) {
    if (payload.finalClientId === null || payload.finalClientId === '') {
      finalClientId = null;
    } else {
      if (!mongoose.Types.ObjectId.isValid(payload.finalClientId)) {
        const err = new Error('Invalid finalClientId.');
        err.statusCode = 400;
        throw err;
      }
      const owned = await Client.findOne({
        _id: payload.finalClientId,
        firmId: user.firmId,
        isDeleted: false,
      }).select('_id');
      if (!owned) {
        const err = new Error('Assigned client not found in your firm.');
        err.statusCode = 404;
        throw err;
      }
      finalClientId = owned._id;
    }
  } else if (decision === 'ACCEPTED_AI' && !finalClientId && item.clientMatch?.suggestedClientId) {
    finalClientId = item.clientMatch.suggestedClientId;
  }

  let finalCategory = item.manualAssignment?.category || null;
  if (payload.finalCategory !== undefined && payload.finalCategory !== null) {
    const cat = String(payload.finalCategory).trim().toUpperCase();
    if (!DOCUMENT_CATEGORIES.includes(cat)) {
      const err = new Error('Invalid document category.');
      err.statusCode = 400;
      throw err;
    }
    finalCategory = cat;
  } else if (decision === 'ACCEPTED_AI' && item.extracted?.category) {
    finalCategory = item.extracted.category;
  }

  let finalFinancialYear = item.manualAssignment?.financialYear || '';
  if (payload.finalFinancialYear !== undefined) {
    const fy = String(payload.finalFinancialYear || '').trim();
    if (fy && !YEAR_FORMAT_REGEX.test(fy)) {
      const err = new Error('Financial year must follow YYYY-YY format.');
      err.statusCode = 400;
      throw err;
    }
    finalFinancialYear = fy;
  } else if (decision === 'ACCEPTED_AI' && item.extracted?.financialYear) {
    finalFinancialYear = item.extracted.financialYear;
  }

  let finalAssessmentYear = item.manualAssignment?.assessmentYear || '';
  if (payload.finalAssessmentYear !== undefined) {
    const ay = String(payload.finalAssessmentYear || '').trim();
    if (ay && !YEAR_FORMAT_REGEX.test(ay)) {
      const err = new Error('Assessment year must follow YYYY-YY format.');
      err.statusCode = 400;
      throw err;
    }
    finalAssessmentYear = ay;
  } else if (decision === 'ACCEPTED_AI' && item.extracted?.assessmentYear) {
    finalAssessmentYear = item.extracted.assessmentYear;
  }

  item.review = {
    ...item.review,
    decision,
    finalClientId,
    finalCategory,
    finalFinancialYear,
    finalAssessmentYear,
    reviewedBy: user.id,
    reviewedAt: new Date(),
  };
  if (decision === 'REJECTED') {
    item.status = 'REJECTED';
  }
  item.updatedAt = new Date();

  await job.save();
  const updated = await recalculateJobCounts(job.jobId, user.firmId);

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Reviewed AI document suggestion',
    actionType: 'AI_SUGGESTION_REVIEWED',
    details: `${job.jobId} · ${item.documentCode || documentId} · ${decision}`,
  });

  return toJobDTO(updated);
}

export async function approveBatchAiResults({ user, batchId, documentIds = null }) {
  const normalizedBatchId = String(batchId || '').trim().toUpperCase();
  const job = await AiProcessingJob.findOne({
    batchId: normalizedBatchId,
    firmId: user.firmId,
  }).sort({ createdAt: -1 });

  if (!job) {
    const err = new Error('AI processing job not found for this batch.');
    err.statusCode = 404;
    throw err;
  }

  const filterSet =
    Array.isArray(documentIds) && documentIds.length > 0
      ? new Set(documentIds.map((d) => String(d)))
      : null;

  let approvedNow = 0;

  for (const item of job.items) {
    if (item.status !== 'COMPLETED') continue;
    if (filterSet && !filterSet.has(item.documentId.toString())) continue;
    if (item.review?.decision === 'REJECTED') continue;

    // Preserve existing manual client assignment unless explicitly overridden in review
    const targetClientId =
      item.review?.finalClientId || item.manualAssignment?.clientId || null;
    const targetCategory =
      item.review?.finalCategory || item.manualAssignment?.category || null;
    const targetFy =
      item.review?.finalFinancialYear !== undefined && item.review?.finalFinancialYear !== ''
        ? item.review.finalFinancialYear
        : item.manualAssignment?.financialYear || '';
    const targetAy =
      item.review?.finalAssessmentYear !== undefined && item.review?.finalAssessmentYear !== ''
        ? item.review.finalAssessmentYear
        : item.manualAssignment?.assessmentYear || '';

    const updateFields = {};
    if (targetClientId) {
      const owned = await Client.findOne({
        _id: targetClientId,
        firmId: user.firmId,
        isDeleted: false,
      }).select('_id');
      if (owned) updateFields.clientId = owned._id;
    }
    if (targetCategory && DOCUMENT_CATEGORIES.includes(targetCategory)) {
      updateFields.category = targetCategory;
    }
    if (targetFy) updateFields.financialYear = targetFy;
    if (targetAy) updateFields.assessmentYear = targetAy;

    // Never auto-publish or alter document status/visibility on AI approval
    if (Object.keys(updateFields).length > 0) {
      await Document.updateOne(
        { _id: item.documentId, firmId: user.firmId },
        { $set: updateFields }
      );
    }

    item.status = 'APPROVED';
    item.review.approvedBy = user.id;
    item.review.approvedAt = new Date();
    item.updatedAt = new Date();
    approvedNow += 1;
  }

  await job.save();
  const updated = await recalculateJobCounts(job.jobId, user.firmId);

  await logDocumentActivity({
    firmId: user.firmId,
    user,
    action: 'Approved reviewed AI document results',
    actionType: 'AI_RESULTS_APPROVED',
    details: `${job.jobId} · ${normalizedBatchId} · ${approvedNow} approved`,
  });

  return {
    approvedCount: approvedNow,
    job: toJobDTO(updated),
  };
}

export async function analyzeTemporaryBulkFile({
  user,
  file,
  itemKey = '',
  batchTag = 'PRE_UPLOAD_DRAFT',
  geminiClient = null,
}) {
  if (!file || !file.path) {
    const err = new Error('No file was provided for AI analysis.');
    err.statusCode = 400;
    throw err;
  }

  const cfg = await getEffectiveGeminiConfig();
  if (!geminiClient && !cfg.configured) {
    const err = new Error(
      'Vertex AI is not configured on the server. Set VERTEX_AI_API_KEY, GOOGLE_CLOUD_PROJECT, GOOGLE_CLOUD_LOCATION, and VERTEX_AI_MODEL.'
    );
    err.statusCode = 503;
    throw err;
  }

  const activeModel = cfg.model;
  const activeProjectId = cfg.projectId || '';
  const activeLocation = cfg.location || 'global';
  const activeRateCard =
    (cfg.rateCards || []).find((rc) => rc.modelId === activeModel) ||
    getRateCardForModel(activeModel);

  const normalizedBatchTag = String(batchTag || 'PRE_UPLOAD_DRAFT')
    .trim()
    .toUpperCase()
    .slice(0, 40);

  try {
    const validation = await validateUploadedFile(
      file.path,
      file.originalname || 'document',
      file.size
    );

    const fileBuffer = await fs.readFile(file.path);

    const aiResult = await analyzeDocumentWithGemini({
      buffer: fileBuffer,
      contentType: validation.contentType,
      fileName: validation.sanitizedName,
      projectId: activeProjectId,
      location: activeLocation,
      modelId: activeModel,
      maxOutputTokens: cfg.maxOutputTokens,
      maxRetries: cfg.maxRetries,
      clientOverride: geminiClient,
    });

    const clientMatch = await matchClientForFirm({
      firmId: user.firmId,
      extractedClientName: aiResult.extracted.extractedClientName,
      maskedIdentifier: aiResult.extracted.maskedIdentifier,
    });

    const costInfo = aiResult.usage.usageAvailable
      ? calculateEstimatedCost({
          modelId: aiResult.modelId,
          location: aiResult.location || activeLocation,
          inputTokens: aiResult.usage.inputTokens,
          outputTokens: aiResult.usage.outputTokens,
          cachedTokens: aiResult.usage.cachedTokens || 0,
          usdToInrRate: cfg.usdToInrRate,
          rateCardOverride: activeRateCard,
        })
      : {
          estimatedCostUsd: null,
          estimatedCostInr: null,
          exchangeRateUsdToInr: cfg.usdToInrRate,
          pricingVersion: activeRateCard?.pricingVersion || null,
          pricingEffectiveDate: activeRateCard?.effectiveDate || null,
        };

    await AiUsageRecord.create({
      firmId: user.firmId,
      userId: user.id,
      batchId: normalizedBatchTag,
      jobId: 'PRE_UPLOAD_ANALYSIS',
      documentId: null,
      provider: AI_PROVIDER,
      projectId: aiResult.projectId || activeProjectId,
      location: aiResult.location || activeLocation,
      modelId: aiResult.modelId,
      requestedAt: new Date(),
      usageAvailable: aiResult.usage.usageAvailable,
      inputTokens: aiResult.usage.inputTokens,
      outputTokens: aiResult.usage.outputTokens,
      totalTokens: aiResult.usage.totalTokens,
      cachedTokens: aiResult.usage.cachedTokens,
      thinkingTokens: aiResult.usage.thinkingTokens,
      status: 'SUCCESS',
      retryCount: aiResult.retryCount || 0,
      estimatedCostUsd: costInfo.estimatedCostUsd,
      estimatedCostInr: costInfo.estimatedCostInr,
      exchangeRateUsdToInr: costInfo.exchangeRateUsdToInr,
      pricingVersion: costInfo.pricingVersion,
      pricingEffectiveDate: costInfo.pricingEffectiveDate,
    });

    return {
      itemKey: String(itemKey || ''),
      analysis: {
        documentType: aiResult.extracted.documentType || null,
        title: aiResult.extracted.title || null,
        category: aiResult.extracted.category || null,
        extractedClientName: aiResult.extracted.extractedClientName || null,
        financialYear: aiResult.extracted.financialYear || null,
        assessmentYear: aiResult.extracted.assessmentYear || null,
        classificationConfidence: aiResult.extracted.classificationConfidence ?? null,
        explanation: aiResult.extracted.explanation || null,
        matchStatus: clientMatch.matchStatus,
        suggestedClientId: clientMatch.suggestedClientId
          ? clientMatch.suggestedClientId.toString()
          : null,
        suggestedClientCode: clientMatch.suggestedClientCode || '',
        suggestedClientName: clientMatch.suggestedClientName || '',
        matchConfidence: clientMatch.confidence ?? 0,
        matchReason: clientMatch.reason || '',
        alternatives: (clientMatch.alternatives || []).map((alt) => ({
          clientId: alt.clientId.toString(),
          clientCode: alt.clientCode || '',
          fullName: alt.fullName || '',
          companyName: alt.companyName || '',
          confidence: alt.confidence ?? 0,
          reason: alt.reason || '',
        })),
      },
    };
  } catch (error) {
    const errorCategory = error?.errorCategory || 'PROVIDER_ERROR';

    await AiUsageRecord.create({
      firmId: user.firmId,
      userId: user.id,
      batchId: normalizedBatchTag,
      jobId: 'PRE_UPLOAD_ANALYSIS',
      documentId: null,
      provider: AI_PROVIDER,
      projectId: activeProjectId,
      location: activeLocation,
      modelId: activeModel,
      requestedAt: new Date(),
      usageAvailable: false,
      status: 'FAILED',
      retryCount: Number(error?.retryCount || 0),
      errorCategory,
      exchangeRateUsdToInr: cfg.usdToInrRate,
      pricingVersion: activeRateCard?.pricingVersion || null,
      pricingEffectiveDate: activeRateCard?.effectiveDate || null,
    }).catch(() => {});

    throw error;
  }
}
