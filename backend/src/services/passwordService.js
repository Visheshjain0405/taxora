import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { PasswordResetToken } from '../models/PasswordResetToken.js';
import { logAuthActivity } from './activityService.js';
import { isSmtpConfigured, sendPasswordResetEmail } from './emailService.js';
import { isValidEmail, validatePasswordStrength } from '../utils/validation.js';

const RESET_TOKEN_TTL_MINUTES = 15;
const NEUTRAL_FORGOT_PASSWORD_MESSAGE =
  'If an account exists with this email address, you will receive password reset instructions.';

export function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function getFrontendOrigin() {
  const frontendUrl = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (frontendUrl) return frontendUrl;

  const raw = process.env.CLIENT_URL || 'http://localhost:5173';
  const origins = raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return origins[origins.length - 1] || 'http://localhost:5173';
}

function isValidTokenFormat(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/i.test(token.trim());
}

export async function requestPasswordReset({ email, emailTransport = null }) {
  if (!isValidEmail(email)) {
    const err = new Error('Please provide a valid email address.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    return { success: true, message: NEUTRAL_FORGOT_PASSWORD_MESSAGE };
  }

  const accountStatus =
    user.accountStatus || (user.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED');

  if (user.status !== 'ACTIVE' || accountStatus !== 'ACTIVE') {
    return { success: true, message: NEUTRAL_FORGOT_PASSWORD_MESSAGE };
  }

  if (user.role === 'CLIENT') {
    if (!user.clientId) {
      return { success: true, message: NEUTRAL_FORGOT_PASSWORD_MESSAGE };
    }
    const client = await Client.findOne({
      _id: user.clientId,
      firmId: user.firmId,
      isDeleted: false,
      status: 'ACTIVE',
    })
      .select('_id')
      .lean();
    if (!client) {
      return { success: true, message: NEUTRAL_FORGOT_PASSWORD_MESSAGE };
    }
  }

  // Invalidate any previous unused reset tokens for this user
  await PasswordResetToken.updateMany(
    { userId: user._id, usedAt: null },
    { $set: { usedAt: new Date() } }
  );

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

  await PasswordResetToken.create({
    userId: user._id,
    tokenHash,
    expiresAt,
  });

  const resetUrl = `${getFrontendOrigin()}/reset-password/${rawToken}`;

  await logAuthActivity({
    user: {
      id: user._id.toString(),
      firmId: (user.firmId || user._id).toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    },
    action: 'Requested password reset',
    actionType: 'PASSWORD_RESET_REQUESTED',
  });

  if (emailTransport || isSmtpConfigured()) {
    try {
      await sendPasswordResetEmail(
        {
          to: user.email,
          userName: user.name,
          resetUrl,
          expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
        },
        emailTransport ? { transporter: emailTransport } : {}
      );
    } catch (err) {
      console.error('[PasswordResetEmail Error]', err?.code || 'EMAIL_SEND_FAILED');
    }
  }

  return { success: true, message: NEUTRAL_FORGOT_PASSWORD_MESSAGE };
}

export async function validatePasswordResetToken(rawToken) {
  if (!isValidTokenFormat(rawToken)) {
    return { valid: false, message: 'Invalid or expired password reset link.' };
  }

  const tokenHash = hashResetToken(rawToken.trim());
  const record = await PasswordResetToken.findOne({ tokenHash })
    .select('expiresAt usedAt')
    .lean();

  if (!record || record.usedAt !== null || record.expiresAt <= new Date()) {
    return { valid: false, message: 'Invalid or expired password reset link.' };
  }

  return { valid: true };
}

export async function resetPasswordWithToken({ token, newPassword }) {
  if (!isValidTokenFormat(token)) {
    const err = new Error('Invalid or expired password reset link.');
    err.statusCode = 400;
    throw err;
  }

  const passwordError = validatePasswordStrength(newPassword);
  if (passwordError) {
    const err = new Error(passwordError);
    err.statusCode = 400;
    throw err;
  }

  const tokenHash = hashResetToken(token.trim());
  const now = new Date();

  // Atomically claim the token so concurrent requests cannot reuse it
  const claimedToken = await PasswordResetToken.findOneAndUpdate(
    {
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: now },
    },
    { $set: { usedAt: now } },
    { new: true }
  );

  if (!claimedToken) {
    const err = new Error('Invalid or expired password reset link.');
    err.statusCode = 400;
    throw err;
  }

  const user = await User.findById(claimedToken.userId).select('+password');
  const accountStatus =
    user?.accountStatus || (user?.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED');

  if (!user || user.status !== 'ACTIVE' || accountStatus !== 'ACTIVE') {
    const err = new Error('Account is inactive or unavailable.');
    err.statusCode = 403;
    throw err;
  }

  user.password = newPassword;
  user.passwordChangedAt = now;
  await user.save();

  await PasswordResetToken.updateMany(
    { userId: user._id, usedAt: null },
    { $set: { usedAt: now } }
  );

  await logAuthActivity({
    user: {
      id: user._id.toString(),
      firmId: (user.firmId || user._id).toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    },
    action: 'Completed password reset',
    actionType: 'PASSWORD_RESET_COMPLETED',
  });

  return {
    success: true,
    message: 'Your password has been reset successfully. You can now sign in with your new password.',
  };
}

export async function changeUserPassword({ userId, currentPassword, newPassword }) {
  if (!currentPassword || typeof currentPassword !== 'string') {
    const err = new Error('Current password is required.');
    err.statusCode = 400;
    throw err;
  }

  const passwordError = validatePasswordStrength(newPassword);
  if (passwordError) {
    const err = new Error(passwordError);
    err.statusCode = 400;
    throw err;
  }

  const user = await User.findById(userId).select('+password');
  const accountStatus =
    user?.accountStatus || (user?.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED');

  if (!user || user.status !== 'ACTIVE' || accountStatus !== 'ACTIVE') {
    const err = new Error('Account is inactive or unavailable.');
    err.statusCode = 403;
    throw err;
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    const err = new Error('Current password is incorrect.');
    err.statusCode = 400;
    throw err;
  }

  const isSameAsCurrent = await user.comparePassword(newPassword);
  if (isSameAsCurrent) {
    const err = new Error('New password must be different from your current password.');
    err.statusCode = 400;
    throw err;
  }

  user.password = newPassword;
  user.passwordChangedAt = new Date();
  await user.save();

  await logAuthActivity({
    user: {
      id: user._id.toString(),
      firmId: (user.firmId || user._id).toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    },
    action: 'Changed account password',
    actionType: 'PASSWORD_CHANGED',
  });

  return {
    success: true,
    user,
    message: 'Password updated successfully.',
  };
}
