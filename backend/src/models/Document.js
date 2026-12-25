import mongoose from 'mongoose';
import { getNextSequence } from './Counter.js';

export const DOCUMENT_CATEGORIES = [
  'ITR',
  'GST_RETURN',
  'BALANCE_SHEET',
  'AUDIT_REPORT',
  'FORM_16',
  'FINANCIAL_STATEMENT',
  'TAX_NOTICE',
  'OTHER',
];

const YEAR_FORMAT_REGEX = /^\d{4}-\d{2}$/;

const documentSchema = new mongoose.Schema(
  {
    documentId: {
      type: String,
      unique: true,
      index: true,
      trim: true,
    },
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, 'Firm ID is required'],
      index: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: [true, 'Client reference is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Document title is required'],
      trim: true,
      minlength: [2, 'Title must be at least 2 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    category: {
      type: String,
      enum: {
        values: DOCUMENT_CATEGORIES,
        message: 'Invalid document category',
      },
      required: [true, 'Document category is required'],
      index: true,
    },
    financialYear: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(val) {
          if (!val) return true;
          return YEAR_FORMAT_REGEX.test(val);
        },
        message: 'Financial year must follow YYYY-YY format (e.g. 2025-26)',
      },
    },
    assessmentYear: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(val) {
          if (!val) return true;
          return YEAR_FORMAT_REGEX.test(val);
        },
        message: 'Assessment year must follow YYYY-YY format (e.g. 2026-27)',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    // File metadata & private storage fields
    storageProvider: {
      type: String,
      enum: ['GOOGLE_CLOUD_STORAGE', null],
      default: null,
    },
    storageKey: {
      type: String,
      select: false,
      default: null,
    },
    fileName: {
      type: String,
      trim: true,
      default: null,
    },
    fileType: {
      type: String,
      trim: true,
      default: null,
    },
    contentType: {
      type: String,
      trim: true,
      default: null,
    },
    fileSize: {
      type: Number,
      default: null,
    },
    checksum: {
      type: String,
      default: null,
    },
    uploadedAt: {
      type: Date,
      default: null,
    },
    uploadStatus: {
      type: String,
      enum: ['PENDING', 'UPLOADED', 'FAILED'],
      default: 'PENDING',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'ARCHIVED'],
      default: 'ACTIVE',
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.storageKey;
        delete ret.__v;
        return ret;
      },
    },
  }
);

documentSchema.index({ firmId: 1, status: 1, createdAt: -1 });
documentSchema.index({ firmId: 1, clientId: 1, status: 1, createdAt: -1 });
documentSchema.index({ firmId: 1, category: 1, financialYear: 1, status: 1 });
documentSchema.index({ uploadStatus: 1, createdAt: -1 });

documentSchema.pre('validate', async function assignDocumentId(next) {
  if (this.documentId) return next();
  try {
    const year = new Date().getFullYear().toString().slice(-2);
    const seq = await getNextSequence(`document_${year}`);
    this.documentId = `TXD-${year}-${String(seq).padStart(6, '0')}`;
    next();
  } catch (err) {
    next(err);
  }
});

export const Document = mongoose.model('Document', documentSchema);
