import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = [
  'DOCUMENT_UPLOADED',
  'DOCUMENT_UPDATED',
  'DOCUMENT_ARCHIVED',
  'DOCUMENT_RESTORED',
  'DOCUMENT_REQUEST_CREATED',
  'DOCUMENT_REQUEST_DUE_SOON',
  'DOCUMENT_REQUEST_DUE_TODAY',
  'DOCUMENT_REQUEST_OVERDUE',
  'DOCUMENT_REQUEST_MANUAL_REMINDER',
  'DOCUMENT_REQUEST_SUBMITTED',
  'DOCUMENT_SUBMISSION_APPROVED',
  'DOCUMENT_SUBMISSION_REJECTED',
  'DOCUMENT_REVISION_REQUESTED',
];

export const NOTIFICATION_EMAIL_STATUSES = [
  'PENDING',
  'SENT',
  'FAILED',
  'NOT_CONFIGURED',
  'DISABLED',
];

const notificationSchema = new mongoose.Schema(
  {
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    recipientUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    relatedDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    relatedRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentRequest',
      default: null,
    },
    documentTitle: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
    documentCategory: {
      type: String,
      trim: true,
      default: '',
      maxlength: 50,
    },
    financialYear: {
      type: String,
      trim: true,
      default: '',
      maxlength: 20,
    },
    eventKey: {
      type: String,
      default: null,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    emailStatus: {
      type: String,
      enum: NOTIFICATION_EMAIL_STATUSES,
      default: 'PENDING',
    },
    emailSentAt: {
      type: Date,
      default: null,
    },
    emailError: {
      type: String,
      default: '',
      maxlength: 300,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipientUserId: 1, createdAt: -1 });
notificationSchema.index({ firmId: 1, recipientUserId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ firmId: 1, clientId: 1, createdAt: -1 });
notificationSchema.index(
  { firmId: 1, eventKey: 1 },
  {
    unique: true,
    partialFilterExpression: { eventKey: { $type: 'string' } },
  }
);

export const Notification = mongoose.model('Notification', notificationSchema);
