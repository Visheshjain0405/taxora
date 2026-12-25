import mongoose from 'mongoose';
import { DOCUMENT_CATEGORIES } from './Document.js';

export const AI_JOB_STATUSES = [
  'PENDING',
  'RUNNING',
  'PAUSED',
  'COMPLETED',
  'COMPLETED_WITH_ERRORS',
  'FAILED',
  'CANCELLED',
];

export const AI_DOCUMENT_STATUSES = [
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'APPROVED',
  'REJECTED',
];

export const AI_MATCH_STATUSES = ['MATCHED', 'UNMATCHED', 'LOW_CONFIDENCE'];

const aiClientCandidateSchema = new mongoose.Schema(
  {
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true },
    clientCode: { type: String, trim: true, default: '' },
    fullName: { type: String, trim: true, default: '' },
    companyName: { type: String, trim: true, default: '' },
    confidence: { type: Number, min: 0, max: 1, default: 0 },
    reason: { type: String, trim: true, default: '', maxlength: 250 },
  },
  { _id: false }
);

const aiDocumentItemSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
    },
    documentCode: {
      type: String,
      trim: true,
      default: '',
    },
    fileName: {
      type: String,
      trim: true,
      default: '',
    },
    contentType: {
      type: String,
      trim: true,
      default: '',
    },
    manualAssignment: {
      clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
      category: { type: String, enum: [...DOCUMENT_CATEGORIES, null], default: null },
      financialYear: { type: String, trim: true, default: '' },
      assessmentYear: { type: String, trim: true, default: '' },
      title: { type: String, trim: true, default: '' },
    },
    status: {
      type: String,
      enum: AI_DOCUMENT_STATUSES,
      default: 'PENDING',
    },
    extracted: {
      category: { type: String, enum: [...DOCUMENT_CATEGORIES, null], default: null },
      extractedClientName: { type: String, trim: true, default: null, maxlength: 180 },
      financialYear: { type: String, trim: true, default: null, maxlength: 20 },
      assessmentYear: { type: String, trim: true, default: null, maxlength: 20 },
      documentDate: { type: String, trim: true, default: null, maxlength: 40 },
      referenceNote: { type: String, trim: true, default: null, maxlength: 300 },
      maskedIdentifier: { type: String, trim: true, default: null, maxlength: 32 },
      classificationConfidence: { type: Number, min: 0, max: 1, default: null },
      explanation: { type: String, trim: true, default: null, maxlength: 500 },
    },
    clientMatch: {
      matchStatus: { type: String, enum: AI_MATCH_STATUSES, default: 'UNMATCHED' },
      suggestedClientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
      suggestedClientCode: { type: String, trim: true, default: '' },
      suggestedClientName: { type: String, trim: true, default: '' },
      confidence: { type: Number, min: 0, max: 1, default: 0 },
      reason: { type: String, trim: true, default: '', maxlength: 250 },
      alternatives: { type: [aiClientCandidateSchema], default: [] },
    },
    review: {
      decision: {
        type: String,
        enum: ['PENDING_REVIEW', 'ACCEPTED_AI', 'CUSTOM', 'KEEP_MANUAL', 'REJECTED'],
        default: 'PENDING_REVIEW',
      },
      finalClientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
      finalCategory: { type: String, enum: [...DOCUMENT_CATEGORIES, null], default: null },
      finalFinancialYear: { type: String, trim: true, default: '' },
      finalAssessmentYear: { type: String, trim: true, default: '' },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      approvedAt: { type: Date, default: null },
    },
    attempts: { type: Number, default: 0, min: 0 },
    errorCategory: { type: String, trim: true, default: '', maxlength: 80 },
    errorMessage: { type: String, trim: true, default: '', maxlength: 300 },
    usageRecordId: { type: mongoose.Schema.Types.ObjectId, ref: 'AiUsageRecord', default: null },
    estimatedCostUsd: { type: Number, default: null },
    estimatedCostInr: { type: Number, default: null },
    processedAt: { type: Date, default: null },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const aiProcessingJobSchema = new mongoose.Schema(
  {
    jobId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    batchId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Firm',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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
    },
    status: {
      type: String,
      enum: AI_JOB_STATUSES,
      default: 'PENDING',
      index: true,
    },
    totalDocuments: { type: Number, required: true, min: 1 },
    completedCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
    pendingCount: { type: Number, default: 0, min: 0 },
    approvedCount: { type: Number, default: 0, min: 0 },
    items: { type: [aiDocumentItemSchema], default: [] },
    cancelRequested: { type: Boolean, default: false },
    isPaused: { type: Boolean, default: false },
    pausedAt: { type: Date, default: null },
    resumedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

aiProcessingJobSchema.index({ firmId: 1, batchId: 1, createdAt: -1 });
aiProcessingJobSchema.index({ firmId: 1, jobId: 1 }, { unique: true });

export const AiProcessingJob = mongoose.model('AiProcessingJob', aiProcessingJobSchema);
