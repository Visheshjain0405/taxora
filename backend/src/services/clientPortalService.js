import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { User } from '../models/User.js';
import { Firm } from '../models/Firm.js';
import { ClientInvitation } from '../models/ClientInvitation.js';
import { logClientActivity } from './activityService.js';
import { isSmtpConfigured, mapSmtpError, sendClientInvitationEmail } from './emailService.js';
import { validatePasswordStrength } from '../utils/validation.js';

const INVITATION_TTL_HOURS = 24;
const INVITATION_RESEND_COOLDOWN_MS = 60 * 1000;

function assertValidObjectId(id, label = 'identifier') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error(`Invalid ${label}.`);
    err.statusCode = 400;
    throw err;
  }
}

export function hashInvitationToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function getPrimaryClientOrigin() {
  const frontendUrl = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (frontendUrl) {
    return frontendUrl;
  }
  const raw = process.env.CLIENT_URL || 'http://localhost:5173';
  const origins = raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  // Prefer localhost:5174 if configured, otherwise first origin
  return origins[origins.length - 1] || 'http://localhost:5173';
}

export async function getClientPortalStatus({ user, clientId }) {
  assertValidObjectId(clientId, 'client ID');

  const client = await Client.findOne({
    _id: clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  const portalUser = await User.findOne({
    clientId: client._id,
    firmId: user.firmId,
    role: 'CLIENT',
  }).lean();

  if (!portalUser) {
    return {
      exists: false,
      accountStatus: 'NOT_INVITED',
      email: client.email,
      lastLoginAt: null,
      invitedAt: null,
    };
  }

  const latestInvite = await ClientInvitation.findOne({
    userId: portalUser._id,
    clientId: client._id,
  })
    .sort({ createdAt: -1 })
    .select('createdAt expiresAt usedAt emailStatus')
    .lean();

  return {
    exists: true,
    accountStatus: portalUser.accountStatus || 'INVITED',
    email: portalUser.email,
    lastLoginAt: portalUser.lastLoginAt || portalUser.lastLogin || null,
    invitedAt: latestInvite?.createdAt || portalUser.createdAt,
    invitationExpiresAt: latestInvite?.expiresAt || null,
    emailStatus: latestInvite?.emailStatus || null,
  };
}

export async function inviteClientToPortal({ user, clientId, emailTransport = null }) {
  assertValidObjectId(clientId, 'client ID');

  const client = await Client.findOne({
    _id: clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  if (client.status !== 'ACTIVE') {
    const err = new Error('Cannot create a portal account for an inactive client.');
    err.statusCode = 400;
    throw err;
  }

  let portalUser = await User.findOne({
    clientId: client._id,
    role: 'CLIENT',
  });

  let isResend = false;

  if (portalUser) {
    if (portalUser.accountStatus === 'ACTIVE' || portalUser.accountStatus === 'DISABLED') {
      const err = new Error('A portal account already exists for this client.');
      err.statusCode = 409;
      throw err;
    }
    // Existing INVITED account -> enforce resend cooldown unless previous email delivery failed
    isResend = true;
    const latestInvite = await ClientInvitation.findOne({
      userId: portalUser._id,
      usedAt: null,
    }).sort({ createdAt: -1 });

    if (
      latestInvite &&
      latestInvite.emailStatus !== 'FAILED' &&
      Date.now() - new Date(latestInvite.createdAt).getTime() < INVITATION_RESEND_COOLDOWN_MS
    ) {
      const err = new Error('Please wait at least 60 seconds before resending an invitation.');
      err.statusCode = 429;
      throw err;
    }
  } else {
    // Prevent email collision with existing Admin/Staff/other User
    const existingEmailUser = await User.findOne({ email: client.email });
    if (existingEmailUser) {
      const err = new Error('A user account with this client email already exists.');
      err.statusCode = 409;
      throw err;
    }

    portalUser = await User.create({
      name: client.fullName,
      email: client.email,
      password: null,
      role: 'CLIENT',
      firmId: user.firmId,
      clientId: client._id,
      status: 'INACTIVE',
      accountStatus: 'INVITED',
    });

    client.portalUserId = portalUser._id;
    await client.save();
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = hashInvitationToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 60 * 60 * 1000);

  const newInvitation = await ClientInvitation.create({
    firmId: user.firmId,
    userId: portalUser._id,
    clientId: client._id,
    hashedToken,
    expiresAt,
    createdBy: user.id,
    emailStatus: 'NOT_CONFIGURED',
  });

  await logClientActivity({
    firmId: user.firmId,
    user,
    action: isResend ? 'Resent client portal invitation' : 'Created client portal invitation',
    actionType: isResend ? 'CLIENT_PORTAL_INVITATION_RESENT' : 'CLIENT_PORTAL_INVITED',
    client,
    details: `${client.clientId} · ${client.email}`,
  });

  const activationUrl = `${getPrimaryClientOrigin()}/client/activate/${rawToken}`;
  const emailConfigured = Boolean(emailTransport) || isSmtpConfigured();
  let emailSent = false;
  let emailError = null;

  if (emailConfigured) {
    try {
      await sendClientInvitationEmail(
        {
          to: portalUser.email,
          clientName: client.fullName,
          activationUrl,
          expiresInHours: INVITATION_TTL_HOURS,
        },
        emailTransport ? { transporter: emailTransport } : {}
      );
      emailSent = true;
      newInvitation.emailStatus = 'SENT';
      await newInvitation.save();

      await ClientInvitation.updateMany(
        { _id: { $ne: newInvitation._id }, userId: portalUser._id, usedAt: null },
        { $set: { usedAt: new Date() } }
      );

      await logClientActivity({
        firmId: user.firmId,
        user,
        action: 'Sent client portal invitation email',
        actionType: 'CLIENT_PORTAL_INVITATION_EMAIL_SENT',
        client,
        details: `${client.clientId} · ${portalUser.email}`,
      });
    } catch (err) {
      const safeError = mapSmtpError(err);
      emailSent = false;
      emailError = safeError.message;
      newInvitation.emailStatus = 'FAILED';
      await newInvitation.save();

      await logClientActivity({
        firmId: user.firmId,
        user,
        action: 'Failed to send client portal invitation email',
        actionType: 'CLIENT_PORTAL_INVITATION_EMAIL_FAILED',
        client,
        details: `${client.clientId} · ${portalUser.email} · ${safeError.code}`,
      });
    }
  } else {
    await ClientInvitation.updateMany(
      { _id: { $ne: newInvitation._id }, userId: portalUser._id, usedAt: null },
      { $set: { usedAt: new Date() } }
    );
  }

  let message;
  if (emailSent) {
    message = isResend
      ? `Portal invitation email resent to ${portalUser.email}.`
      : `Portal invitation email sent to ${portalUser.email}.`;
  } else if (emailConfigured && emailError) {
    message = 'Invitation created, but email delivery failed. You can retry sending the invitation.';
  } else {
    message = isResend
      ? 'Portal invitation regenerated. SMTP is not configured.'
      : 'Portal invitation created. SMTP is not configured.';
  }

  const response = {
    success: true,
    message,
    emailSent,
    emailConfigured,
    ...(emailError ? { emailError } : {}),
    portalStatus: {
      exists: true,
      accountStatus: portalUser.accountStatus,
      email: portalUser.email,
      expiresAt,
      emailStatus: newInvitation.emailStatus,
    },
  };

  // Safe development-only URL retrieval (never exposed in production)
  if (process.env.NODE_ENV !== 'production') {
    response.devInvitationUrl = activationUrl;
  }

  return response;
}

export async function validateClientInvitation(rawToken) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 32) {
    const err = new Error('Invalid invitation link.');
    err.statusCode = 400;
    throw err;
  }

  const hashedToken = hashInvitationToken(rawToken);
  const invitation = await ClientInvitation.findOne({ hashedToken }).lean();

  if (!invitation) {
    const err = new Error('Invitation link is invalid.');
    err.statusCode = 404;
    throw err;
  }

  if (invitation.usedAt) {
    const err = new Error('This invitation link has already been used.');
    err.statusCode = 410;
    throw err;
  }

  if (new Date(invitation.expiresAt) <= new Date()) {
    const err = new Error('This invitation link has expired.');
    err.statusCode = 410;
    throw err;
  }

  const [portalUser, client, firm] = await Promise.all([
    User.findById(invitation.userId).select('email accountStatus firmId').lean(),
    Client.findOne({ _id: invitation.clientId, firmId: invitation.firmId, isDeleted: false })
      .select('fullName companyName clientId status firmId')
      .lean(),
    Firm.findById(invitation.firmId).select('_id status').lean(),
  ]);

  if (
    !portalUser ||
    portalUser.accountStatus !== 'INVITED' ||
    portalUser.firmId?.toString() !== invitation.firmId.toString() ||
    !client ||
    !firm ||
    !['ACTIVE', 'TRIAL'].includes(firm.status)
  ) {
    const err = new Error('This invitation is no longer valid.');
    err.statusCode = 410;
    throw err;
  }

  return {
    valid: true,
    clientName: client.fullName,
    companyName: client.companyName || '',
    email: portalUser.email,
    expiresAt: invitation.expiresAt,
  };
}

export async function acceptClientInvitation({ token, password, confirmPassword }) {
  if (!token || typeof token !== 'string') {
    const err = new Error('Invitation token is required.');
    err.statusCode = 400;
    throw err;
  }

  const passwordErr = validatePasswordStrength(password);
  if (passwordErr) {
    const err = new Error(passwordErr);
    err.statusCode = 400;
    throw err;
  }

  if (password !== confirmPassword) {
    const err = new Error('Passwords do not match.');
    err.statusCode = 400;
    throw err;
  }

  const hashedToken = hashInvitationToken(token);
  const now = new Date();

  // Atomic single-use claim to prevent concurrent token reuse
  const invitation = await ClientInvitation.findOneAndUpdate(
    {
      hashedToken,
      usedAt: null,
      expiresAt: { $gt: now },
    },
    { $set: { usedAt: now } },
    { new: true }
  );

  if (!invitation) {
    const existing = await ClientInvitation.findOne({ hashedToken }).lean();
    if (!existing) {
      const err = new Error('Invalid invitation link.');
      err.statusCode = 404;
      throw err;
    }
    const err = new Error(
      existing.usedAt
        ? 'This invitation link has already been used.'
        : 'This invitation link has expired.'
    );
    err.statusCode = 410;
    throw err;
  }

  const [portalUser, client, firm] = await Promise.all([
    User.findById(invitation.userId).select('+password'),
    Client.findOne({ _id: invitation.clientId, firmId: invitation.firmId, isDeleted: false }),
    Firm.findById(invitation.firmId).select('_id status').lean(),
  ]);

  if (
    !portalUser ||
    portalUser.accountStatus !== 'INVITED' ||
    portalUser.firmId?.toString() !== invitation.firmId.toString() ||
    !client ||
    !firm ||
    !['ACTIVE', 'TRIAL'].includes(firm.status)
  ) {
    const err = new Error('Account is no longer eligible for activation.');
    err.statusCode = 400;
    throw err;
  }

  portalUser.password = password;
  portalUser.status = 'ACTIVE';
  portalUser.accountStatus = 'ACTIVE';
  portalUser.passwordChangedAt = now;
  await portalUser.save();

  await logClientActivity({
    firmId: invitation.firmId,
    user: {
      id: portalUser._id.toString(),
      name: portalUser.name,
      email: portalUser.email,
      role: 'CLIENT',
    },
    action: 'Activated client portal account',
    actionType: 'CLIENT_PORTAL_ACTIVATED',
    client,
    details: `${client.clientId} · ${portalUser.email}`,
  });

  return {
    message: 'Your portal account is now active. You may sign in.',
    email: portalUser.email,
  };
}

export async function disableClientPortal({ user, clientId }) {
  assertValidObjectId(clientId, 'client ID');

  const client = await Client.findOne({
    _id: clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  const portalUser = await User.findOne({
    clientId: client._id,
    firmId: user.firmId,
    role: 'CLIENT',
  });

  if (!portalUser) {
    const err = new Error('No portal account exists for this client.');
    err.statusCode = 404;
    throw err;
  }

  portalUser.status = 'INACTIVE';
  portalUser.accountStatus = 'DISABLED';
  await portalUser.save();

  await logClientActivity({
    firmId: user.firmId,
    user,
    action: 'Disabled client portal account',
    actionType: 'CLIENT_PORTAL_DISABLED',
    client,
    details: `${client.clientId} · ${portalUser.email}`,
  });

  return {
    exists: true,
    accountStatus: portalUser.accountStatus,
    email: portalUser.email,
    lastLoginAt: portalUser.lastLoginAt || portalUser.lastLogin || null,
  };
}

export async function enableClientPortal({ user, clientId }) {
  assertValidObjectId(clientId, 'client ID');

  const client = await Client.findOne({
    _id: clientId,
    firmId: user.firmId,
    isDeleted: false,
  });

  if (!client) {
    const err = new Error('Client not found.');
    err.statusCode = 404;
    throw err;
  }

  const portalUser = await User.findOne({
    clientId: client._id,
    firmId: user.firmId,
    role: 'CLIENT',
  });

  if (!portalUser) {
    const err = new Error('No portal account exists for this client.');
    err.statusCode = 404;
    throw err;
  }

  if (portalUser.accountStatus === 'INVITED') {
    const err = new Error('Client has not accepted their invitation yet.');
    err.statusCode = 400;
    throw err;
  }

  portalUser.status = 'ACTIVE';
  portalUser.accountStatus = 'ACTIVE';
  await portalUser.save();

  await logClientActivity({
    firmId: user.firmId,
    user,
    action: 'Enabled client portal account',
    actionType: 'CLIENT_PORTAL_ENABLED',
    client,
    details: `${client.clientId} · ${portalUser.email}`,
  });

  return {
    exists: true,
    accountStatus: portalUser.accountStatus,
    email: portalUser.email,
    lastLoginAt: portalUser.lastLoginAt || portalUser.lastLogin || null,
  };
}
