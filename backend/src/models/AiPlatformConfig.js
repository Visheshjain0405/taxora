import mongoose from 'mongoose';

const rateCardEntrySchema = new mongoose.Schema(
  {
    modelId: { type: String, required: true, trim: true },
    displayName: { type: String, required: true, trim: true },
    pricingVersion: { type: String, required: true, trim: true },
    effectiveDate: { type: String, required: true, trim: true },
    source: {
      type: String,
      trim: true,
      default: 'https://cloud.google.com/vertex-ai/generative-ai/pricing',
    },
    provider: { type: String, trim: true, default: 'VERTEX_AI' },
    inputRateUsdPerMillion: { type: Number, required: true, min: 0 },
    outputRateUsdPerMillion: { type: Number, required: true, min: 0 },
    cachedInputRateUsdPerMillion: { type: Number, default: 0, min: 0 },
    regionalInputRateUsdPerMillion: { type: Number, default: null, min: 0 },
    regionalOutputRateUsdPerMillion: { type: Number, default: null, min: 0 },
    regionalCachedInputRateUsdPerMillion: { type: Number, default: null, min: 0 },
  },
  { _id: false }
);

const aiPlatformConfigSchema = new mongoose.Schema(
  {
    configKey: {
      type: String,
      required: true,
      unique: true,
      default: 'GLOBAL_GEMINI_CONFIG',
    },
    provider: {
      type: String,
      required: true,
      trim: true,
      default: 'VERTEX_AI',
    },
    projectId: {
      type: String,
      trim: true,
      default: 'taxora-518306',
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
      default: 'gemini-3.1-flash-lite',
    },
    maxConcurrency: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      default: 1,
    },
    requestsPerMinute: {
      type: Number,
      required: true,
      min: 1,
      max: 120,
      default: 10,
    },
    maxRetries: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
      default: 3,
    },
    maxOutputTokens: {
      type: Number,
      required: true,
      min: 128,
      max: 8192,
      default: 1024,
    },
    maxJobDocuments: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
      default: 500,
    },
    maxEstimatedCostInr: {
      type: Number,
      default: null,
      min: 0,
    },
    usdToInrRate: {
      type: Number,
      required: true,
      min: 1,
      default: 85,
    },
    rateCards: {
      type: [rateCardEntrySchema],
      default: [],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SuperAdmin',
      default: null,
    },
  },
  { timestamps: true }
);

export const AiPlatformConfig = mongoose.model('AiPlatformConfig', aiPlatformConfigSchema);
