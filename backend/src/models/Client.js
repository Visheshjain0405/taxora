import crypto from 'node:crypto';
import mongoose from 'mongoose';

const clientSchema = new mongoose.Schema(
  {
    clientId: {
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
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [120, 'Full name cannot exceed 120 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
      minlength: [7, 'Phone number is too short'],
      maxlength: [20, 'Phone number cannot exceed 20 characters'],
    },
    companyName: {
      type: String,
      trim: true,
      maxlength: [150, 'Company name cannot exceed 150 characters'],
      default: '',
    },
    clientType: {
      type: String,
      enum: {
        values: ['INDIVIDUAL', 'BUSINESS'],
        message: 'Client type must be INDIVIDUAL or BUSINESS',
      },
      required: [true, 'Client type is required'],
    },
    panNumber: {
      type: String,
      uppercase: true,
      trim: true,
      default: '',
      validate: {
        validator(val) {
          if (!val) return true;
          return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(val);
        },
        message: 'PAN number must follow the 10-character format (e.g. AABCA4821K)',
      },
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [80, 'City cannot exceed 80 characters'],
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
      maxlength: [80, 'State cannot exceed 80 characters'],
    },
    pinCode: {
      type: String,
      required: [true, 'PIN code is required'],
      trim: true,
      match: [/^[1-9][0-9]{5}$/, 'PIN code must be a valid 6-digit number'],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE',
      index: true,
    },
    totalDocuments: {
      type: Number,
      default: 0,
      min: 0,
    },
    portalUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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

// Prevent duplicate non-deleted clients with the same email within the same firm
clientSchema.index(
  { firmId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: { isDeleted: false },
  }
);

clientSchema.index({ firmId: 1, isDeleted: 1, status: 1, clientType: 1, createdAt: -1 });

clientSchema.pre('validate', async function assignClientId(next) {
  if (this.clientId) return next();

  const year = new Date().getFullYear().toString().slice(-2);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const candidate = `TXC-${year}-${suffix}`;
    const exists = await mongoose.models.Client.exists({ clientId: candidate });
    if (!exists) {
      this.clientId = candidate;
      return next();
    }
  }
  this.clientId = `TXC-${year}-${Date.now().toString(36).toUpperCase()}`;
  next();
});

export const Client = mongoose.model('Client', clientSchema);
