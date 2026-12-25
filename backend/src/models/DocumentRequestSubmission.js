import mongoose from 'mongoose';

export const SUBMISSION_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'SUPERSEDED',
];

const documentRequestSubmissionSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentRequest',
      required: [true, 'DocumentRequest ID is required'],
      index: true,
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
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Submitted by user ID is required'],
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
    fileType: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    contentType: {
      type: String,
      required: true,
      trim: true,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },
    checksum: {
      type: String,
      required: true,
      trim: true,
    },
    storageProvider: {
      type: String,
      enum: ['GOOGLE_CLOUD_STORAGE'],
      default: 'GOOGLE_CLOUD_STORAGE',
    },
    storageKey: {
      type: String,
      required: true,
      select: false,
    },
    status: {
      type: String,
      enum: SUBMISSION_STATUSES,
      default: 'SUBMITTED',
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    approvedDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

documentRequestSubmissionSchema.index({ requestId: 1, createdAt: -1 });
documentRequestSubmissionSchema.index({ firmId: 1, clientId: 1, status: 1 });
documentRequestSubmissionSchema.index({ requestId: 1, checksum: 1 });

export const DocumentRequestSubmission = mongoose.model(
  'DocumentRequestSubmission',
  documentRequestSubmissionSchema
);
