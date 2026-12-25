import mongoose from 'mongoose';

export const FIRM_STATUSES = ['ACTIVE', 'TRIAL', 'SUSPENDED', 'DISABLED'];

const firmSchema = new mongoose.Schema(
  {
    firmCode: {
      type: String,
      required: [true, 'Firm code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Firm code must be at least 2 characters'],
      maxlength: [30, 'Firm code cannot exceed 30 characters'],
      match: [
        /^[A-Z0-9_-]+$/,
        'Firm code may only contain uppercase letters, numbers, hyphens, and underscores',
      ],
    },
    firmName: {
      type: String,
      required: [true, 'Firm name is required'],
      trim: true,
      minlength: [2, 'Firm name must be at least 2 characters'],
      maxlength: [150, 'Firm name cannot exceed 150 characters'],
    },
    email: {
      type: String,
      required: [true, 'Firm email is required'],
      lowercase: true,
      trim: true,
      maxlength: [150, 'Firm email cannot exceed 150 characters'],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, 'Phone number cannot exceed 30 characters'],
      default: '',
    },
    address: {
      type: String,
      trim: true,
      maxlength: [500, 'Address cannot exceed 500 characters'],
      default: '',
    },
    frnNumber: {
      type: String,
      trim: true,
      maxlength: [50, 'FRN number cannot exceed 50 characters'],
      default: '',
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [20, 'GSTIN cannot exceed 20 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: FIRM_STATUSES,
        message: 'Status must be ACTIVE, TRIAL, SUSPENDED, or DISABLED',
      },
      default: 'ACTIVE',
    },
    storageQuotaBytes: {
      type: Number,
      default: null,
      min: [0, 'Storage quota cannot be negative'],
      validate: {
        validator(val) {
          if (val === null || val === undefined) return true;
          return Number.isFinite(val) && val >= 0;
        },
        message: 'Storage quota must be a non-negative finite number',
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SuperAdmin',
      default: null,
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
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

firmSchema.index({ firmCode: 1 }, { unique: true });
firmSchema.index({ status: 1, createdAt: -1 });

export const Firm = mongoose.model('Firm', firmSchema);
