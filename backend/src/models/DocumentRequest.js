import mongoose from 'mongoose';
import { DOCUMENT_CATEGORIES } from './Document.js';
import { getNextSequence } from './Counter.js';
import { ALLOWED_REQUEST_FILE_TYPES } from '../constants/documentRequestTemplates.js';

export const DOCUMENT_REQUEST_STATUSES = [
  'PENDING',
  'SUBMITTED',
  'UNDER_REVIEW',
  'REVISION_REQUESTED',
  'APPROVED',
  'CANCELLED',
  'OVERDUE',
];

export const DOCUMENT_REQUEST_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

const YEAR_FORMAT_REGEX = /^\d{4}-\d{2}$/;

const documentRequestSchema = new mongoose.Schema(
  {
    requestId: {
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
      required: [true, 'Client ID is required'],
      index: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Requested by user ID is required'],
    },
    templateKey: {
      type: String,
      trim: true,
      default: 'CUSTOM',
      maxlength: 60,
    },
    requestGroup: {
      type: String,
      trim: true,
      default: 'Custom',
      maxlength: 60,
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
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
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
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
      index: true,
    },
    priority: {
      type: String,
      enum: DOCUMENT_REQUEST_PRIORITIES,
      default: 'MEDIUM',
    },
    status: {
      type: String,
      enum: DOCUMENT_REQUEST_STATUSES,
      default: 'PENDING',
      index: true,
    },
    allowMultipleFiles: {
      type: Boolean,
      default: false,
    },
    allowedFileTypes: {
      type: [String],
      default: ['pdf', 'jpg', 'jpeg', 'png'],
      validate: {
        validator(arr) {
          if (!Array.isArray(arr) || arr.length === 0) return false;
          return arr.every((ext) => ALLOWED_REQUEST_FILE_TYPES.includes(String(ext).toLowerCase()));
        },
        message: 'Allowed file types contain unsupported formats.',
      },
    },
    maxFileSizeMB: {
      type: Number,
      default: 10,
      min: 1,
      max: 50,
    },
    submissionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

documentRequestSchema.index({ firmId: 1, clientId: 1, status: 1, createdAt: -1 });
documentRequestSchema.index({ firmId: 1, status: 1, createdAt: -1 });
documentRequestSchema.index({ firmId: 1, dueDate: 1, status: 1 });
documentRequestSchema.index({ clientId: 1, createdAt: -1 });

documentRequestSchema.pre('save', async function assignRequestId(next) {
  if (!this.requestId) {
    const year = new Date().getFullYear();
    const seq = await getNextSequence(`document_request_${year}`);
    this.requestId = `TXR-${year}-${String(seq).padStart(4, '0')}`;
  }
  if (Array.isArray(this.allowedFileTypes)) {
    this.allowedFileTypes = [...new Set(this.allowedFileTypes.map((e) => String(e).toLowerCase().trim()))];
  }
  next();
});

export const DocumentRequest = mongoose.model('DocumentRequest', documentRequestSchema);
