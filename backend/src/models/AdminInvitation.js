import mongoose from 'mongoose';

const adminInvitationSchema = new mongoose.Schema(
  {
    firmId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Firm',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    hashedToken: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SuperAdmin',
      required: true,
    },
    emailStatus: {
      type: String,
      enum: ['NOT_CONFIGURED', 'SENT', 'FAILED'],
      default: 'NOT_CONFIGURED',
    },
  },
  {
    timestamps: true,
  }
);

adminInvitationSchema.index({ userId: 1, usedAt: 1, expiresAt: -1 });

export const AdminInvitation = mongoose.model('AdminInvitation', adminInvitationSchema);
