import mongoose from 'mongoose';
import { DOCUMENT_CATEGORIES } from './Document.js';

export const BULK_BATCH_STATUSES = [
  'CREATED',
  'IN_PROGRESS',
  'COMPLETED',
  'COMPLETED_WITH_ERRORS',
  'CANCELLED',
];

export const BULK_ITEM_STATUSES = ['PENDING', 'UPLOADED', 'FAILED', 'CANCELLED'];

const bulkUploadItemSchema = new mongoose.Schema(
  {
    itemKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    originalFileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    sanitizedFileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },
    contentType: {
      type: String,
      trim: true,
      default: '',
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
    },
    category: {
      type: String,
      enum: DOCUMENT_CATEGORIES,
      required: true,
    },
    financialYear: {
      type: String,
      trim: true,
      default: '',
      maxlength: 20,
    },
    assessmentYear: {
      type: String,
      trim: true,
      default: '',
      maxlength: 20,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: BULK_ITEM_STATUSES,
      default: 'PENDING',
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    errorMessage: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const bulkUploadBatchSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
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
    status: {
      type: String,
      enum: BULK_BATCH_STATUSES,
      default: 'CREATED',
      index: true,
    },
    totalFiles: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
    },
    successCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    pendingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    cancelledCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    items: {
      type: [bulkUploadItemSchema],
      default: [],
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

bulkUploadBatchSchema.index({ firmId: 1, createdAt: -1 });
bulkUploadBatchSchema.index({ firmId: 1, batchId: 1 }, { unique: true });

export const BulkUploadBatch = mongoose.model('BulkUploadBatch', bulkUploadBatchSchema);
