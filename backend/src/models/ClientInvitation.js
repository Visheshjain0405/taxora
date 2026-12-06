import mongoose from 'mongoose';

const clientInvitationSchema = new mongoose.Schema(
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
      index: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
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
      ref: 'User',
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

clientInvitationSchema.index({ clientId: 1, usedAt: 1, expiresAt: -1 });

export const ClientInvitation = mongoose.model('ClientInvitation', clientInvitationSchema);
