import mongoose from 'mongoose';

export const REMINDER_TYPES = ['UPCOMING', 'DUE_TODAY', 'OVERDUE', 'MANUAL'];

export const REMINDER_DELIVERY_STATUSES = [
  'PENDING',
  'PROCESSING',
  'SENT',
  'PARTIAL',
  'FAILED',
  'SKIPPED',
];

export const REMINDER_CHANNEL_STATUSES = [
  'PENDING',
  'SENT',
  'FAILED',
  'NOT_CONFIGURED',
  'DISABLED',
  'SKIPPED',
];

const documentRequestReminderSchema = new mongoose.Schema(
  {
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    documentRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentRequest',
      required: true,
      index: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
      index: true,
    },
    reminderType: {
      type: String,
      enum: REMINDER_TYPES,
      required: true,
      index: true,
    },
    sequenceNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    scheduledFor: {
      type: Date,
      required: true,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    deliveryStatus: {
      type: String,
      enum: REMINDER_DELIVERY_STATUSES,
      default: 'PENDING',
      index: true,
    },
    emailStatus: {
      type: String,
      enum: REMINDER_CHANNEL_STATUSES,
      default: 'PENDING',
    },
    inAppStatus: {
      type: String,
      enum: REMINDER_CHANNEL_STATUSES,
      default: 'PENDING',
    },
    errorDetails: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    initiatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
    },
    processingStartedAt: {
      type: Date,
      default: null,
    },
    attemptCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

documentRequestReminderSchema.index({ idempotencyKey: 1 }, { unique: true });
documentRequestReminderSchema.index({ firmId: 1, documentRequestId: 1, createdAt: -1 });
documentRequestReminderSchema.index({ firmId: 1, deliveryStatus: 1, scheduledFor: 1 });
documentRequestReminderSchema.index({ documentRequestId: 1, reminderType: 1, sequenceNumber: 1 });

export const DocumentRequestReminder = mongoose.model(
  'DocumentRequestReminder',
  documentRequestReminderSchema
);
