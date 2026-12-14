import mongoose from 'mongoose';

export const ACTIVITY_ACTION_TYPES = [
  'ADMIN_LOGIN',
  'ADMIN_LOGOUT',
  'PASSWORD_RESET_REQUESTED',
  'PASSWORD_RESET_COMPLETED',
  'PASSWORD_CHANGED',
  'CREATE_CLIENT',
  'UPDATE_CLIENT',
  'STATUS_CLIENT',
  'ARCHIVE_CLIENT',
  'CREATE_DOCUMENT',
  'UPDATE_DOCUMENT',
  'ARCHIVE_DOCUMENT',
  'RESTORE_DOCUMENT',
  'UPLOAD_DOCUMENT_FILE',
  'VIEW_DOCUMENT',
  'DOWNLOAD_DOCUMENT',
  'DOWNLOAD_DOCUMENT_FILE',
  'DELETE_DOCUMENT_FILE',
  'DOCUMENT_UPLOAD_FAILED',
  'CLIENT_PORTAL_INVITED',
  'CLIENT_PORTAL_INVITATION_RESENT',
  'CLIENT_PORTAL_INVITATION_EMAIL_SENT',
  'CLIENT_PORTAL_INVITATION_EMAIL_FAILED',
  'CLIENT_PORTAL_ACTIVATED',
  'CLIENT_PORTAL_LOGIN',
  'CLIENT_PORTAL_LOGOUT',
  'CLIENT_PORTAL_DISABLED',
  'CLIENT_PORTAL_ENABLED',
  'CLIENT_PORTAL_PASSWORD_CHANGED',
  'CLIENT_PORTAL_DOCUMENT_VIEWED',
  'CLIENT_PORTAL_DOCUMENT_PREVIEWED',
  'CLIENT_PORTAL_DOCUMENT_DOWNLOADED',
  'CLIENT_PORTAL_PROFILE_VIEWED',
  'DOCUMENT_REQUEST_CREATED',
  'DOCUMENT_REQUEST_UPDATED',
  'DOCUMENT_REQUEST_CANCELLED',
  'DOCUMENT_REQUEST_SUBMITTED',
  'DOCUMENT_SUBMISSION_APPROVED',
  'DOCUMENT_SUBMISSION_REJECTED',
  'DOCUMENT_REVISION_REQUESTED',
  'REMINDER_SETTINGS_UPDATED',
  'MANUAL_REMINDER_SENT',
  'AUTO_REMINDER_SENT',
  'REMINDER_DELIVERY_FAILED',
];

const activityLogSchema = new mongoose.Schema(
  {
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
    },
    userEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    userRole: {
      type: String,
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    actionType: {
      type: String,
      enum: ACTIVITY_ACTION_TYPES,
      required: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      index: true,
    },
    documentRefId: {
      type: String,
      trim: true,
      default: '',
    },
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentRequest',
      default: null,
    },
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentRequestSubmission',
      default: null,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      index: true,
    },
    clientName: {
      type: String,
      trim: true,
      default: '—',
    },
    details: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

activityLogSchema.index({ firmId: 1, createdAt: -1 });
activityLogSchema.index({ firmId: 1, actionType: 1, createdAt: -1 });
activityLogSchema.index({ firmId: 1, userId: 1, createdAt: -1 });
activityLogSchema.index({ firmId: 1, clientId: 1, createdAt: -1 });
activityLogSchema.index({ firmId: 1, documentId: 1, createdAt: -1 });

export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
