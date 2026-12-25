import mongoose from 'mongoose';
import { AI_PROVIDER, VERTEX_AI_RATE_CARDS, getVertexAiConfig } from '../config/gemini.js';
import { AiPlatformConfig } from '../models/AiPlatformConfig.js';
import { AiUsageRecord } from '../models/AiUsageRecord.js';

const COST_DISCLAIMER_LABEL = 'Estimated Vertex AI Model Usage Cost (Not Actual GCP Billing)';

function buildPlatformUsageMatch({ firmId, from, to, batchId, modelId, status }) {
  const match = {};

  if (firmId && firmId !== 'all' && mongoose.Types.ObjectId.isValid(firmId)) {
    match.firmId = new mongoose.Types.ObjectId(firmId);
  }

  if (from || to) {
    match.requestedAt = {};
    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) match.requestedAt.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        toDate.setUTCHours(23, 59, 59, 999);
        match.requestedAt.$lte = toDate;
      }
    }
    if (Object.keys(match.requestedAt).length === 0) delete match.requestedAt;
  }

  if (batchId && String(batchId).trim() && batchId !== 'all') {
    match.batchId = String(batchId).trim().toUpperCase();
  }

  if (modelId && String(modelId).trim() && modelId !== 'all') {
    match.modelId = String(modelId).trim();
  }

  if (status && ['SUCCESS', 'FAILED'].includes(String(status).trim().toUpperCase())) {
    match.status = String(status).trim().toUpperCase();
  }

  return match;
}

export async function getEffectiveGeminiConfig() {
  const envCfg = getVertexAiConfig();
  const dbCfg = await AiPlatformConfig.findOne({ configKey: 'GLOBAL_GEMINI_CONFIG' }).lean();

  if (!dbCfg) {
    return {
      ...envCfg,
      rateCards: Object.values(VERTEX_AI_RATE_CARDS),
    };
  }

  const rateCards =
    Array.isArray(dbCfg.rateCards) && dbCfg.rateCards.length > 0
      ? dbCfg.rateCards
      : Object.values(VERTEX_AI_RATE_CARDS);

  const projectId = dbCfg.projectId || envCfg.projectId;
  const location = dbCfg.location || envCfg.location;
  const model = dbCfg.modelId || envCfg.model;
  const configured = Boolean(envCfg.apiKeyConfigured && projectId && location && model);

  return {
    provider: dbCfg.provider || AI_PROVIDER,
    projectId,
    location,
    authMode: envCfg.authMode,
    apiKeyConfigured: envCfg.apiKeyConfigured,
    configured,
    model,
    maxConcurrency: dbCfg.maxConcurrency ?? envCfg.maxConcurrency,
    requestsPerMinute: dbCfg.requestsPerMinute ?? envCfg.requestsPerMinute,
    maxRetries: dbCfg.maxRetries ?? envCfg.maxRetries,
    maxOutputTokens: dbCfg.maxOutputTokens ?? envCfg.maxOutputTokens,
    maxJobDocuments: dbCfg.maxJobDocuments ?? envCfg.maxJobDocuments,
    maxEstimatedCostInr:
      dbCfg.maxEstimatedCostInr !== undefined ? dbCfg.maxEstimatedCostInr : envCfg.maxEstimatedCostInr,
    usdToInrRate: dbCfg.usdToInrRate ?? envCfg.usdToInrRate,
    rateCards,
  };
}

export const getEffectiveVertexAiConfig = getEffectiveGeminiConfig;

export async function getPlatformAiUsageOverview({ query = {} } = {}) {
  const match = buildPlatformUsageMatch({
    firmId: query.firmId,
    from: query.from,
    to: query.to,
    batchId: query.batchId,
    modelId: query.modelId,
    status: query.status,
  });

  const [summaryRows, byFirmRows, byModelRows, byDateRows, byBatchRows] = await Promise.all([
    AiUsageRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          successfulRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
          },
          failedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          inputTokens: { $sum: { $ifNull: ['$inputTokens', 0] } },
          outputTokens: { $sum: { $ifNull: ['$outputTokens', 0] } },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
          estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
        },
      },
    ]),
    AiUsageRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$firmId',
          requests: { $sum: 1 },
          successfulRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
          },
          failedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          inputTokens: { $sum: { $ifNull: ['$inputTokens', 0] } },
          outputTokens: { $sum: { $ifNull: ['$outputTokens', 0] } },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
          estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
        },
      },
      {
        $lookup: {
          from: 'firms',
          localField: '_id',
          foreignField: '_id',
          as: 'firm',
        },
      },
      { $unwind: { path: '$firm', preserveNullAndEmptyArrays: true } },
      { $sort: { estimatedCostInr: -1, requests: -1 } },
    ]),
    AiUsageRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$modelId',
          requests: { $sum: 1 },
          successfulRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
          },
          failedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          inputTokens: { $sum: { $ifNull: ['$inputTokens', 0] } },
          outputTokens: { $sum: { $ifNull: ['$outputTokens', 0] } },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
          estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
        },
      },
      { $sort: { requests: -1 } },
    ]),
    AiUsageRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$requestedAt', timezone: 'Asia/Kolkata' },
          },
          requests: { $sum: 1 },
          successfulRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
          },
          failedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 30 },
    ]),
    AiUsageRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: { batchId: '$batchId', firmId: '$firmId' },
          requests: { $sum: 1 },
          successfulRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
          },
          failedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
          lastRequestedAt: { $max: '$requestedAt' },
        },
      },
      {
        $lookup: {
          from: 'firms',
          localField: '_id.firmId',
          foreignField: '_id',
          as: 'firm',
        },
      },
      { $unwind: { path: '$firm', preserveNullAndEmptyArrays: true } },
      { $sort: { lastRequestedAt: -1 } },
      { $limit: 25 },
    ]),
  ]);

  const summary = summaryRows[0] || {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
    estimatedCostInr: 0,
  };

  return {
    costLabel: COST_DISCLAIMER_LABEL,
    summary: {
      totalRequests: summary.totalRequests,
      successfulRequests: summary.successfulRequests,
      failedRequests: summary.failedRequests,
      inputTokens: summary.inputTokens,
      outputTokens: summary.outputTokens,
      totalTokens: summary.totalTokens,
      estimatedCostUsd: Number((summary.estimatedCostUsd || 0).toFixed(6)),
      estimatedCostInr: Number((summary.estimatedCostInr || 0).toFixed(4)),
    },
    byFirm: byFirmRows.map((r) => ({
      firmId: r._id ? r._id.toString() : null,
      firmCode: r.firm?.firmCode || 'UNKNOWN',
      firmName: r.firm?.firmName || 'Unknown Firm',
      requests: r.requests,
      successfulRequests: r.successfulRequests,
      failedRequests: r.failedRequests,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      totalTokens: r.totalTokens,
      estimatedCostUsd: Number((r.estimatedCostUsd || 0).toFixed(6)),
      estimatedCostInr: Number((r.estimatedCostInr || 0).toFixed(4)),
    })),
    byModel: byModelRows.map((r) => ({
      modelId: r._id,
      requests: r.requests,
      successfulRequests: r.successfulRequests,
      failedRequests: r.failedRequests,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      totalTokens: r.totalTokens,
      estimatedCostUsd: Number((r.estimatedCostUsd || 0).toFixed(6)),
      estimatedCostInr: Number((r.estimatedCostInr || 0).toFixed(4)),
    })),
    byDate: byDateRows.map((r) => ({
      date: r._id,
      requests: r.requests,
      successfulRequests: r.successfulRequests,
      failedRequests: r.failedRequests,
      totalTokens: r.totalTokens,
      estimatedCostInr: Number((r.estimatedCostInr || 0).toFixed(4)),
    })),
    byBatch: byBatchRows.map((r) => ({
      batchId: r._id?.batchId || '',
      firmId: r._id?.firmId ? r._id.firmId.toString() : null,
      firmCode: r.firm?.firmCode || 'UNKNOWN',
      firmName: r.firm?.firmName || 'Unknown Firm',
      requests: r.requests,
      successfulRequests: r.successfulRequests,
      failedRequests: r.failedRequests,
      totalTokens: r.totalTokens,
      estimatedCostInr: Number((r.estimatedCostInr || 0).toFixed(4)),
      lastRequestedAt: r.lastRequestedAt,
    })),
  };
}

export async function getPlatformAiUsageFirms({ query = {} } = {}) {
  const overview = await getPlatformAiUsageOverview({ query });
  return {
    costLabel: overview.costLabel,
    firms: overview.byFirm,
  };
}

export async function getPlatformAiUsageTrends({ query = {} } = {}) {
  const match = buildPlatformUsageMatch({
    firmId: query.firmId,
    from: query.from,
    to: query.to,
    batchId: query.batchId,
    modelId: query.modelId,
    status: query.status,
  });

  const [dailyRows, monthlyRows] = await Promise.all([
    AiUsageRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$requestedAt', timezone: 'Asia/Kolkata' },
          },
          requests: { $sum: 1 },
          successfulRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
          },
          failedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          inputTokens: { $sum: { $ifNull: ['$inputTokens', 0] } },
          outputTokens: { $sum: { $ifNull: ['$outputTokens', 0] } },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 90 },
    ]),
    AiUsageRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m', date: '$requestedAt', timezone: 'Asia/Kolkata' },
          },
          requests: { $sum: 1 },
          successfulRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
          },
          failedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 24 },
    ]),
  ]);

  return {
    costLabel: COST_DISCLAIMER_LABEL,
    daily: dailyRows.map((r) => ({
      date: r._id,
      requests: r.requests,
      successfulRequests: r.successfulRequests,
      failedRequests: r.failedRequests,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      totalTokens: r.totalTokens,
      estimatedCostInr: Number((r.estimatedCostInr || 0).toFixed(4)),
    })),
    monthly: monthlyRows.map((r) => ({
      month: r._id,
      requests: r.requests,
      successfulRequests: r.successfulRequests,
      failedRequests: r.failedRequests,
      totalTokens: r.totalTokens,
      estimatedCostInr: Number((r.estimatedCostInr || 0).toFixed(4)),
    })),
  };
}

export async function getPlatformAiUsageRecords({ query = {} } = {}) {
  const match = buildPlatformUsageMatch({
    firmId: query.firmId,
    from: query.from,
    to: query.to,
    batchId: query.batchId,
    modelId: query.modelId,
    status: query.status,
  });

  const page = Math.max(1, parseInt(query.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit || '20', 10) || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    AiUsageRecord.find(match)
      .populate('firmId', 'firmCode firmName')
      .populate('documentId', 'documentId fileName title')
      .sort({ requestedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AiUsageRecord.countDocuments(match),
  ]);

  return {
    items: items.map((r) => ({
      id: r._id.toString(),
      firmId: r.firmId?._id ? r.firmId._id.toString() : null,
      firmCode: r.firmId?.firmCode || '',
      firmName: r.firmId?.firmName || '',
      batchId: r.batchId,
      jobId: r.jobId,
      documentId: r.documentId?._id ? r.documentId._id.toString() : null,
      documentCode: r.documentId?.documentId || '',
      fileName: r.documentId?.fileName || '',
      provider: r.provider || AI_PROVIDER,
      projectId: r.projectId || '',
      location: r.location || 'global',
      modelId: r.modelId,
      requestedAt: r.requestedAt,
      usageAvailable: Boolean(r.usageAvailable),
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      totalTokens: r.totalTokens,
      status: r.status,
      retryCount: r.retryCount || 0,
      errorCategory: r.errorCategory || '',
      estimatedCostUsd: r.estimatedCostUsd,
      estimatedCostInr: r.estimatedCostInr,
      exchangeRateUsdToInr: r.exchangeRateUsdToInr,
      pricingVersion: r.pricingVersion,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getPlatformAiConfig() {
  const cfg = await getEffectiveGeminiConfig();
  return {
    provider: cfg.provider || AI_PROVIDER,
    projectId: cfg.projectId || '',
    location: cfg.location || 'global',
    authMode: cfg.authMode,
    apiKeyConfigured: cfg.apiKeyConfigured,
    geminiConfigured: cfg.configured,
    vertexAiConfigured: cfg.configured,
    activeModel: cfg.model,
    maxConcurrency: cfg.maxConcurrency,
    requestsPerMinute: cfg.requestsPerMinute,
    maxRetries: cfg.maxRetries,
    maxOutputTokens: cfg.maxOutputTokens,
    maxJobDocuments: cfg.maxJobDocuments,
    maxEstimatedCostInr: cfg.maxEstimatedCostInr,
    usdToInrRate: cfg.usdToInrRate,
    costLabel: COST_DISCLAIMER_LABEL,
    rateCards: cfg.rateCards,
  };
}

export async function updatePlatformAiConfig({ superAdminId, payload = {} }) {
  const current = await getEffectiveGeminiConfig();

  const nextProjectId =
    payload.projectId !== undefined ? String(payload.projectId || '').trim() : current.projectId;
  if (payload.projectId !== undefined && !nextProjectId) {
    const err = new Error('projectId cannot be empty.');
    err.statusCode = 400;
    throw err;
  }

  const nextLocation =
    payload.location !== undefined ? String(payload.location || '').trim() : current.location;
  if (!nextLocation) {
    const err = new Error('location is required.');
    err.statusCode = 400;
    throw err;
  }

  const nextModelId =
    payload.activeModel !== undefined
      ? String(payload.activeModel || '').trim()
      : current.model;
  if (!nextModelId) {
    const err = new Error('activeModel is required.');
    err.statusCode = 400;
    throw err;
  }

  const nextConcurrency =
    payload.maxConcurrency !== undefined
      ? Number(payload.maxConcurrency)
      : current.maxConcurrency;
  if (!Number.isInteger(nextConcurrency) || nextConcurrency < 1 || nextConcurrency > 5) {
    const err = new Error('maxConcurrency must be an integer between 1 and 5.');
    err.statusCode = 400;
    throw err;
  }

  const nextRequestsPerMinute =
    payload.requestsPerMinute !== undefined
      ? Number(payload.requestsPerMinute)
      : current.requestsPerMinute;
  if (!Number.isInteger(nextRequestsPerMinute) || nextRequestsPerMinute < 1 || nextRequestsPerMinute > 120) {
    const err = new Error('requestsPerMinute must be an integer between 1 and 120.');
    err.statusCode = 400;
    throw err;
  }

  const nextMaxRetries =
    payload.maxRetries !== undefined ? Number(payload.maxRetries) : current.maxRetries;
  if (!Number.isInteger(nextMaxRetries) || nextMaxRetries < 0 || nextMaxRetries > 6) {
    const err = new Error('maxRetries must be an integer between 0 and 6.');
    err.statusCode = 400;
    throw err;
  }

  const nextMaxOutputTokens =
    payload.maxOutputTokens !== undefined
      ? Number(payload.maxOutputTokens)
      : current.maxOutputTokens;
  if (!Number.isInteger(nextMaxOutputTokens) || nextMaxOutputTokens < 128 || nextMaxOutputTokens > 8192) {
    const err = new Error('maxOutputTokens must be an integer between 128 and 8192.');
    err.statusCode = 400;
    throw err;
  }

  const nextMaxJobDocuments =
    payload.maxJobDocuments !== undefined
      ? Number(payload.maxJobDocuments)
      : current.maxJobDocuments;
  if (!Number.isInteger(nextMaxJobDocuments) || nextMaxJobDocuments < 1 || nextMaxJobDocuments > 500) {
    const err = new Error('maxJobDocuments must be an integer between 1 and 500.');
    err.statusCode = 400;
    throw err;
  }

  const nextUsdToInrRate =
    payload.usdToInrRate !== undefined ? Number(payload.usdToInrRate) : current.usdToInrRate;
  if (!Number.isFinite(nextUsdToInrRate) || nextUsdToInrRate <= 0) {
    const err = new Error('usdToInrRate must be a positive number.');
    err.statusCode = 400;
    throw err;
  }

  let nextMaxCostInr = current.maxEstimatedCostInr;
  if (payload.maxEstimatedCostInr !== undefined) {
    if (payload.maxEstimatedCostInr === null || payload.maxEstimatedCostInr === '') {
      nextMaxCostInr = null;
    } else {
      const parsed = Number(payload.maxEstimatedCostInr);
      if (!Number.isFinite(parsed) || parsed < 0) {
        const err = new Error('maxEstimatedCostInr must be non-negative or null.');
        err.statusCode = 400;
        throw err;
      }
      nextMaxCostInr = parsed;
    }
  }

  let nextRateCards = current.rateCards;
  if (Array.isArray(payload.rateCards) && payload.rateCards.length > 0) {
    nextRateCards = payload.rateCards.map((rc) => ({
      modelId: String(rc.modelId || '').trim(),
      displayName: String(rc.displayName || rc.modelId || '').trim(),
      pricingVersion: String(rc.pricingVersion || 'CUSTOM').trim(),
      effectiveDate: String(rc.effectiveDate || new Date().toISOString().slice(0, 10)).trim(),
      source: String(rc.source || 'https://cloud.google.com/vertex-ai/generative-ai/pricing').trim(),
      provider: String(rc.provider || AI_PROVIDER).trim(),
      inputRateUsdPerMillion: Math.max(0, Number(rc.inputRateUsdPerMillion) || 0),
      outputRateUsdPerMillion: Math.max(0, Number(rc.outputRateUsdPerMillion) || 0),
      cachedInputRateUsdPerMillion: Math.max(0, Number(rc.cachedInputRateUsdPerMillion) || 0),
    }));
  }

  await AiPlatformConfig.findOneAndUpdate(
    { configKey: 'GLOBAL_GEMINI_CONFIG' },
    {
      $set: {
        provider: AI_PROVIDER,
        projectId: nextProjectId,
        location: nextLocation,
        modelId: nextModelId,
        maxConcurrency: nextConcurrency,
        requestsPerMinute: nextRequestsPerMinute,
        maxRetries: nextMaxRetries,
        maxOutputTokens: nextMaxOutputTokens,
        maxJobDocuments: nextMaxJobDocuments,
        maxEstimatedCostInr: nextMaxCostInr,
        usdToInrRate: nextUsdToInrRate,
        rateCards: nextRateCards,
        updatedBy: superAdminId || null,
      },
    },
    { upsert: true, new: true }
  );

  return getPlatformAiConfig();
}
