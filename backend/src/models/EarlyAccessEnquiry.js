import mongoose from 'mongoose';

export const ENQUIRY_STATUSES = ['NEW', 'CONTACTED', 'APPROVED', 'DECLINED'];

const earlyAccessEnquirySchema = new mongoose.Schema(
  {
    firmName: {
      type: String,
      required: [true, 'CA firm name is required'],
      trim: true,
      minlength: [2, 'Firm name must be at least 2 characters'],
      maxlength: [150, 'Firm name cannot exceed 150 characters'],
    },
    contactPerson: {
      type: String,
      required: [true, 'Contact person is required'],
      trim: true,
      minlength: [2, 'Contact person must be at least 2 characters'],
      maxlength: [120, 'Contact person cannot exceed 120 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      lowercase: true,
      trim: true,
      maxlength: [150, 'Email cannot exceed 150 characters'],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      maxlength: [20, 'Phone number cannot exceed 20 characters'],
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      minlength: [2, 'City must be at least 2 characters'],
      maxlength: [100, 'City cannot exceed 100 characters'],
    },
    teamSize: {
      type: Number,
      default: null,
      min: [1, 'Team size must be at least 1'],
      max: [10000, 'Team size cannot exceed 10000'],
    },
    message: {
      type: String,
      trim: true,
      maxlength: [1500, 'Message cannot exceed 1500 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: ENQUIRY_STATUSES,
      default: 'NEW',
    },
    internalNotes: {
      type: String,
      trim: true,
      maxlength: [2000, 'Internal notes cannot exceed 2000 characters'],
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SuperAdmin',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

earlyAccessEnquirySchema.index({ email: 1, createdAt: -1 });
earlyAccessEnquirySchema.index({ status: 1, createdAt: -1 });
earlyAccessEnquirySchema.index({ createdAt: -1 });

export const EarlyAccessEnquiry = mongoose.model(
  'EarlyAccessEnquiry',
  earlyAccessEnquirySchema
);
