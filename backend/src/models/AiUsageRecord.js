import mongoose from 'mongoose';

export const AI_USAGE_STATUSES = ['SUCCESS', 'FAILED'];

const aiUsageRecordSchema = new mongoose.Schema(
  {
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Firm',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    batchId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    jobId: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'PRE_UPLOAD_ANALYSIS',
      index: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
      index: true,
    },
    provider: {
      type: String,
      trim: true,
      default: 'VERTEX_AI',
    },
    projectId: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      default: 'global',
    },
    modelId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    usageAvailable: {
      type: Boolean,
      default: false,
    },
    inputTokens: { type: Number, default: null, min: 0 },
    outputTokens: { type: Number, default: null, min: 0 },
    totalTokens: { type: Number, default: null, min: 0 },
    cachedTokens: { type: Number, default: null, min: 0 },
    thinkingTokens: { type: Number, default: null, min: 0 },
    status: {
      type: String,
      enum: AI_USAGE_STATUSES,
      required: true,
      index: true,
    },
    retryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    errorCategory: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    estimatedCostUsd: { type: Number, default: null, min: 0 },
    estimatedCostInr: { type: Number, default: null, min: 0 },
    exchangeRateUsdToInr: { type: Number, default: null, min: 0 },
    pricingVersion: { type: String, trim: true, default: null },
    pricingEffectiveDate: { type: String, trim: true, default: null },
  },
  { timestamps: true }
);

aiUsageRecordSchema.index({ firmId: 1, requestedAt: -1 });
aiUsageRecordSchema.index({ firmId: 1, batchId: 1, requestedAt: -1 });

export const AiUsageRecord = mongoose.model('AiUsageRecord', aiUsageRecordSchema);
