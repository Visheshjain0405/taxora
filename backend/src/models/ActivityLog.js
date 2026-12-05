import mongoose from 'mongoose';

export const ACTIVITY_ACTION_TYPES = [
  'ADMIN_LOGIN',
  'ADMIN_LOGOUT',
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
