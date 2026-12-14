import mongoose from 'mongoose';

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  emailOnDocumentUploaded: true,
  emailOnDocumentUpdated: true,
  emailOnDocumentArchived: true,
  emailOnDocumentRestored: true,
};

export const DEFAULT_FIRM_PROFILE = {
  firmName: 'Taxora CA Associates',
  logoUrl: '',
  email: '',
  phone: '',
  address: '',
  website: '',
  frnNumber: '',
  gstin: '',
};

export const DEFAULT_REMINDER_PREFERENCES = {
  enabled: false,
  preDueDays: 3,
  dueDateReminderEnabled: true,
  overdueRemindersEnabled: true,
  overdueIntervalDays: 3,
  maxOverdueReminders: 3,
  emailEnabled: true,
  inAppEnabled: true,
  timezone: 'Asia/Kolkata',
};

const firmSettingsSchema = new mongoose.Schema(
  {
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      unique: true,
      index: true,
    },
    firmProfile: {
      firmName: { type: String, trim: true, maxlength: 150, default: 'Taxora CA Associates' },
      logoUrl: { type: String, trim: true, maxlength: 500, default: '' },
      email: { type: String, trim: true, lowercase: true, maxlength: 150, default: '' },
      phone: { type: String, trim: true, maxlength: 30, default: '' },
      address: { type: String, trim: true, maxlength: 500, default: '' },
      website: { type: String, trim: true, maxlength: 250, default: '' },
      frnNumber: { type: String, trim: true, maxlength: 50, default: '' },
      gstin: { type: String, trim: true, uppercase: true, maxlength: 20, default: '' },
    },
    notificationPreferences: {
      emailOnDocumentUploaded: { type: Boolean, default: true },
      emailOnDocumentUpdated: { type: Boolean, default: true },
      emailOnDocumentArchived: { type: Boolean, default: true },
      emailOnDocumentRestored: { type: Boolean, default: true },
    },
    reminderPreferences: {
      enabled: { type: Boolean, default: false },
      preDueDays: { type: Number, default: 3, min: 1, max: 30 },
      dueDateReminderEnabled: { type: Boolean, default: true },
      overdueRemindersEnabled: { type: Boolean, default: true },
      overdueIntervalDays: { type: Number, default: 3, min: 1, max: 30 },
      maxOverdueReminders: { type: Number, default: 3, min: 1, max: 10 },
      emailEnabled: { type: Boolean, default: true },
      inAppEnabled: { type: Boolean, default: true },
      timezone: { type: String, trim: true, default: 'Asia/Kolkata' },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const FirmSettings = mongoose.model('FirmSettings', firmSettingsSchema);
