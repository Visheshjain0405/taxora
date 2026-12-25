import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Firm, FIRM_STATUSES } from '../models/Firm.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { DocumentRequest } from '../models/DocumentRequest.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { AdminInvitation } from '../models/AdminInvitation.js';
import { Counter, getNextSequence } from '../models/Counter.js';
import {
  isSmtpConfigured,
  sendAdminInvitationEmail,
} from './emailService.js';
import { isValidEmail, validatePasswordStrength } from '../utils/validation.js';
import { parsePaginationParams } from './superAdminDashboardService.js';

const BYTES_PER_GB = 1024 * 1024 * 1024;
const ADMIN_INVITE_TTL_HOURS = 48;

function hashInviteToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getAdminActivationBaseUrl() {
  const candidates = [
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    'http://localhost:5173',
  ]
    .filter(Boolean)
    .join(',')
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return candidates[0] || 'http://localhost:5173';
}

function sanitizeFirm(doc) {
  if (!doc) return null;
  return {
    id: doc._id.toString(),
    firmCode: doc.firmCode,
    firmName: doc.firmName,
    email: doc.email,
    phone: doc.phone || '',
    address: doc.address || '',
    frnNumber: doc.frnNumber || '',
    gstin: doc.gstin || '',
    status: doc.status,
    storageQuotaBytes: doc.storageQuotaBytes ?? null,
    createdBy: doc.createdBy ? doc.createdBy.toString() : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function sanitizeInitialAdmin(userDoc) {
  if (!userDoc) return null;
  return {
    id: userDoc._id.toString(),
    name: userDoc.name,
    email: userDoc.email,
    phone: userDoc.phone || '',
    role: userDoc.role,
    status: userDoc.status,
    accountStatus: userDoc.accountStatus || 'ACTIVE',
    lastLoginAt: userDoc.lastLoginAt || userDoc.lastLogin || null,
    createdAt: userDoc.createdAt,
  };
}

async function logPlatformFirmEvent({
  superAdmin,
  action,
  actionType,
  metadata = {},
}) {
  try {
    await ActivityLog.create({
      scope: 'PLATFORM',
      firmId: null,
      userId: superAdmin?.id || null,
      userName: superAdmin?.name || 'Super Admin',
      userEmail: superAdmin?.email || '',
      userRole: 'SUPER_ADMIN',
      action,
      actionType,
      metadata,
    });
  } catch (err) {
    console.error('[PlatformFirmActivityLog Error]', err.message);
  }
}

async function ensureFirmCodeCounterInitialized() {
  const existing = await Counter.findById('firm_code').lean();
  if (existing) return;

  const firms = await Firm.find({ firmCode: /^TXF-\d+$/ })
    .select('firmCode')
    .lean();
  let maxNum = 0;
  for (const f of firms) {
    const num = Number.parseInt(String(f.firmCode).replace('TXF-', ''), 10);
    if (Number.isFinite(num) && num > maxNum) {
      maxNum = num;
    }
  }

  await Counter.findOneAndUpdate(
    { _id: 'firm_code' },
    { $setOnInsert: { seq: maxNum } },
    { upsert: true }
  );
}

export async function generateUniqueFirmCode() {
  await ensureFirmCodeCounterInitialized();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const seq = await getNextSequence('firm_code');
    const candidate = `TXF-${String(seq).padStart(3, '0')}`;
    const exists = await Firm.exists({ firmCode: candidate });
    if (!exists) {
      return candidate;
    }
  }
  const err = new Error('Unable to generate a unique firm code.');
  err.statusCode = 500;
  throw err;
}

export async function listFirms({ query = {} }) {
  const { page, limit, skip } = parsePaginationParams(query, {
    defaultLimit: 10,
    maxLimit: 50,
  });
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const status = typeof query.status === 'string' ? query.status.trim().toUpperCase() : '';
  const sortOrder = String(query.sort || 'desc').toLowerCase() === 'asc' ? 1 : -1;

  const filter = {};
  if (status && status !== 'ALL') {
    if (!FIRM_STATUSES.includes(status)) {
      const err = new Error('Invalid status filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.status = status;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ firmName: regex }, { firmCode: regex }, { email: regex }];
  }

  const [items, total] = await Promise.all([
    Firm.find(filter)
      .sort({ createdAt: sortOrder, _id: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Firm.countDocuments(filter),
  ]);

  return {
    items: items.map(sanitizeFirm),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function createFirmWithAdmin({
  payload = {},
  superAdmin,
  emailTransport = null,
}) {
  const firmName = typeof payload.firmName === 'string' ? payload.firmName.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const adminName = typeof payload.adminName === 'string' ? payload.adminName.trim() : '';
  const adminEmail =
    typeof payload.adminEmail === 'string' ? payload.adminEmail.trim().toLowerCase() : '';

  if (firmName.length < 2) {
    const err = new Error('Firm name must be at least 2 characters.');
    err.statusCode = 400;
    throw err;
  }
  if (!isValidEmail(email)) {
    const err = new Error('Please provide a valid firm email address.');
    err.statusCode = 400;
    throw err;
  }
  if (adminName.length < 2) {
    const err = new Error('Administrator name must be at least 2 characters.');
    err.statusCode = 400;
    throw err;
  }
  if (!isValidEmail(adminEmail)) {
    const err = new Error('Please provide a valid administrator email address.');
    err.statusCode = 400;
    throw err;
  }

  let storageQuotaBytes = null;
  if (payload.storageQuotaBytes !== undefined && payload.storageQuotaBytes !== null && payload.storageQuotaBytes !== '') {
    const parsedQuota = Number(payload.storageQuotaBytes);
    if (!Number.isFinite(parsedQuota) || parsedQuota < 0) {
      const err = new Error('Storage quota must be a non-negative number.');
      err.statusCode = 400;
      throw err;
    }
    storageQuotaBytes = parsedQuota;
  }

  const duplicateAdmin = await User.exists({ email: adminEmail });
  if (duplicateAdmin) {
    const err = new Error('A user account with this administrator email already exists.');
    err.statusCode = 409;
    throw err;
  }

  const firmCode = await generateUniqueFirmCode();
  const firmObjectId = new mongoose.Types.ObjectId();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = hashInviteToken(rawToken);
  const expiresAt = new Date(Date.now() + ADMIN_INVITE_TTL_HOURS * 60 * 60 * 1000);

  let createdFirm = null;
  let createdAdmin = null;
  let createdInvitation = null;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const [firmDoc] = await Firm.create(
        [
          {
            _id: firmObjectId,
            firmCode,
            firmName,
            email,
            phone: typeof payload.phone === 'string' ? payload.phone.trim() : '',
            address: typeof payload.address === 'string' ? payload.address.trim() : '',
            frnNumber: typeof payload.frnNumber === 'string' ? payload.frnNumber.trim() : '',
            gstin: typeof payload.gstin === 'string' ? payload.gstin.trim().toUpperCase() : '',
            status: 'ACTIVE',
            storageQuotaBytes,
            createdBy: superAdmin.id,
          },
        ],
        { session }
      );

      const [adminDoc] = await User.create(
        [
          {
            name: adminName,
            email: adminEmail,
            phone: typeof payload.adminPhone === 'string' ? payload.adminPhone.trim() : '',
            password: null,
            role: 'ADMIN',
            firmId: firmDoc._id,
            status: 'ACTIVE',
            accountStatus: 'INVITED',
          },
        ],
        { session }
      );

      const [inviteDoc] = await AdminInvitation.create(
        [
          {
            firmId: firmDoc._id,
            userId: adminDoc._id,
            hashedToken,
            expiresAt,
            createdBy: superAdmin.id,
            emailStatus: 'NOT_CONFIGURED',
          },
        ],
        { session }
      );

      createdFirm = firmDoc;
      createdAdmin = adminDoc;
      createdInvitation = inviteDoc;
    });
  } catch (err) {
    if (err?.code === 11000) {
      const conflictErr = new Error(
        'Firm code or administrator email conflict detected. Please retry.'
      );
      conflictErr.statusCode = 409;
      throw conflictErr;
    }
    throw err;
  } finally {
    await session.endSession();
  }

  let emailStatus = 'NOT_CONFIGURED';
  const activationUrl = `${getAdminActivationBaseUrl()}/admin/activate/${rawToken}`;

  if (emailTransport || isSmtpConfigured()) {
    try {
      await sendAdminInvitationEmail(
        {
          to: createdAdmin.email,
          adminName: createdAdmin.name,
          activationUrl,
          expiresInHours: ADMIN_INVITE_TTL_HOURS,
          firmName: createdFirm.firmName,
          firmCode: createdFirm.firmCode,
        },
        emailTransport ? { transporter: emailTransport } : undefined
      );
      emailStatus = 'SENT';
    } catch {
      emailStatus = 'FAILED';
    }
    await AdminInvitation.findByIdAndUpdate(createdInvitation._id, { emailStatus });
  }

  await Promise.all([
    logPlatformFirmEvent({
      superAdmin,
      action: `Created firm ${createdFirm.firmCode} (${createdFirm.firmName})`,
      actionType: 'SUPER_ADMIN_FIRM_CREATED',
      metadata: {
        firmId: createdFirm._id.toString(),
        firmCode: createdFirm.firmCode,
      },
    }),
    logPlatformFirmEvent({
      superAdmin,
      action: `Provisioned initial ADMIN for ${createdFirm.firmCode}`,
      actionType: 'SUPER_ADMIN_FIRM_ADMIN_CREATED',
      metadata: {
        firmId: createdFirm._id.toString(),
        adminUserId: createdAdmin._id.toString(),
        emailStatus,
      },
    }),
  ]);

  return {
    firm: sanitizeFirm(createdFirm),
    admin: sanitizeInitialAdmin(createdAdmin),
    invitation: {
      emailStatus,
      expiresAt,
    },
  };
}

export async function getFirmUsageSummary(firmId) {
  if (!mongoose.Types.ObjectId.isValid(firmId)) {
    const err = new Error('Invalid firm ID.');
    err.statusCode = 400;
    throw err;
  }
  const firmObjId = new mongoose.Types.ObjectId(firmId);
  const firm = await Firm.findById(firmObjId).lean();
  if (!firm) {
    const err = new Error('Firm not found.');
    err.statusCode = 404;
    throw err;
  }

  const [totalClients, storageAgg, totalDocumentRequests, activeClientPortalAccounts] =
    await Promise.all([
      Client.countDocuments({ firmId: firmObjId, isDeleted: false }),
      Document.aggregate([
        { $match: { firmId: firmObjId, uploadStatus: 'UPLOADED' } },
        {
          $group: {
            _id: null,
            totalUploadedDocuments: { $sum: 1 },
            totalStorageBytes: { $sum: { $ifNull: ['$fileSize', 0] } },
          },
        },
      ]),
      DocumentRequest.countDocuments({ firmId: firmObjId }),
      User.countDocuments({
        firmId: firmObjId,
        role: 'CLIENT',
        status: 'ACTIVE',
        accountStatus: 'ACTIVE',
      }),
    ]);

  const totalUploadedDocuments = storageAgg[0]?.totalUploadedDocuments || 0;
  const totalStorageBytes = storageAgg[0]?.totalStorageBytes || 0;

  return {
    firmId: firm._id.toString(),
    firmCode: firm.firmCode,
    totalClients,
    totalUploadedDocuments,
    totalStorageBytes,
    totalStorageGB: Number((totalStorageBytes / BYTES_PER_GB).toFixed(4)),
    totalDocumentRequests,
    activeClientPortalAccounts,
    measurementSource: 'DATABASE_METADATA',
    aggregatedAt: new Date().toISOString(),
  };
}

export async function getFirmDetails(firmId) {
  if (!mongoose.Types.ObjectId.isValid(firmId)) {
    const err = new Error('Invalid firm ID.');
    err.statusCode = 400;
    throw err;
  }
  const firmObjId = new mongoose.Types.ObjectId(firmId);
  const firm = await Firm.findById(firmObjId).lean();
  if (!firm) {
    const err = new Error('Firm not found.');
    err.statusCode = 404;
    throw err;
  }

  const [initialAdmin, usage, lastActivity] = await Promise.all([
    User.findOne({ firmId: firmObjId, role: 'ADMIN' })
      .sort({ createdAt: 1 })
      .select('name email phone role status accountStatus lastLoginAt lastLogin createdAt')
      .lean(),
    getFirmUsageSummary(firmId),
    ActivityLog.findOne({ firmId: firmObjId, scope: 'FIRM' })
      .sort({ createdAt: -1 })
      .select('action actionType userName createdAt')
      .lean(),
  ]);

  return {
    firm: sanitizeFirm(firm),
    initialAdmin: sanitizeInitialAdmin(initialAdmin),
    metrics: {
      clientCount: usage.totalClients,
      documentCount: usage.totalUploadedDocuments,
      uploadedStorageBytes: usage.totalStorageBytes,
      uploadedStorageGB: usage.totalStorageGB,
      measurementSource: usage.measurementSource,
    },
    lastActivity: lastActivity
      ? {
          action: lastActivity.action,
          actionType: lastActivity.actionType,
          actorName: lastActivity.userName,
          createdAt: lastActivity.createdAt,
        }
      : null,
  };
}

export async function updateFirmProfile({ firmId, payload = {}, superAdmin }) {
  if (!mongoose.Types.ObjectId.isValid(firmId)) {
    const err = new Error('Invalid firm ID.');
    err.statusCode = 400;
    throw err;
  }

  const firm = await Firm.findById(firmId);
  if (!firm) {
    const err = new Error('Firm not found.');
    err.statusCode = 404;
    throw err;
  }

  const updatedFields = [];
  if (payload.firmName !== undefined) {
    firm.firmName = String(payload.firmName || '').trim();
    updatedFields.push('firmName');
  }
  if (payload.email !== undefined) {
    firm.email = String(payload.email || '').trim().toLowerCase();
    updatedFields.push('email');
  }
  if (payload.phone !== undefined) {
    firm.phone = String(payload.phone || '').trim();
    updatedFields.push('phone');
  }
  if (payload.address !== undefined) {
    firm.address = String(payload.address || '').trim();
    updatedFields.push('address');
  }
  if (payload.frnNumber !== undefined) {
    firm.frnNumber = String(payload.frnNumber || '').trim();
    updatedFields.push('frnNumber');
  }
  if (payload.gstin !== undefined) {
    firm.gstin = String(payload.gstin || '').trim().toUpperCase();
    updatedFields.push('gstin');
  }
  if (payload.storageQuotaBytes !== undefined) {
    firm.storageQuotaBytes =
      payload.storageQuotaBytes === null || payload.storageQuotaBytes === ''
        ? null
        : Number(payload.storageQuotaBytes);
    updatedFields.push('storageQuotaBytes');
  }

  await firm.save();

  await logPlatformFirmEvent({
    superAdmin,
    action: `Updated firm ${firm.firmCode} profile`,
    actionType: 'SUPER_ADMIN_FIRM_UPDATED',
    metadata: {
      firmId: firm._id.toString(),
      firmCode: firm.firmCode,
      updatedFields,
    },
  });

  return sanitizeFirm(firm);
}

export async function updateFirmStatus({ firmId, status, reason = '', superAdmin }) {
  if (!mongoose.Types.ObjectId.isValid(firmId)) {
    const err = new Error('Invalid firm ID.');
    err.statusCode = 400;
    throw err;
  }

  const nextStatus = typeof status === 'string' ? status.trim().toUpperCase() : '';
  if (!FIRM_STATUSES.includes(nextStatus)) {
    const err = new Error('Invalid status. Must be ACTIVE, TRIAL, SUSPENDED, or DISABLED.');
    err.statusCode = 400;
    throw err;
  }

  const firm = await Firm.findById(firmId);
  if (!firm) {
    const err = new Error('Firm not found.');
    err.statusCode = 404;
    throw err;
  }

  const previousStatus = firm.status;
  firm.status = nextStatus;
  await firm.save();

  await logPlatformFirmEvent({
    superAdmin,
    action: `Changed firm ${firm.firmCode} status from ${previousStatus} to ${nextStatus}`,
    actionType: 'SUPER_ADMIN_FIRM_STATUS_CHANGED',
    metadata: {
      firmId: firm._id.toString(),
      firmCode: firm.firmCode,
      previousStatus,
      nextStatus,
      reason: typeof reason === 'string' ? reason.trim().slice(0, 200) : '',
    },
  });

  return sanitizeFirm(firm);
}

export async function resendFirmAdminInvitation({
  firmId,
  superAdmin,
  emailTransport = null,
}) {
  if (!mongoose.Types.ObjectId.isValid(firmId)) {
    const err = new Error('Invalid firm ID.');
    err.statusCode = 400;
    throw err;
  }

  const firm = await Firm.findById(firmId).lean();
  if (!firm) {
    const err = new Error('Firm not found.');
    err.statusCode = 404;
    throw err;
  }

  const adminUser = await User.findOne({
    firmId: firm._id,
    role: 'ADMIN',
    accountStatus: 'INVITED',
  }).lean();

  if (!adminUser) {
    const err = new Error('No pending invited administrator found for this firm.');
    err.statusCode = 400;
    throw err;
  }

  const now = new Date();
  await AdminInvitation.updateMany(
    { firmId: firm._id, userId: adminUser._id, usedAt: null },
    { $set: { usedAt: now } }
  );

  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = hashInviteToken(rawToken);
  const expiresAt = new Date(Date.now() + ADMIN_INVITE_TTL_HOURS * 60 * 60 * 1000);

  const inviteDoc = await AdminInvitation.create({
    firmId: firm._id,
    userId: adminUser._id,
    hashedToken,
    expiresAt,
    createdBy: superAdmin.id,
    emailStatus: 'NOT_CONFIGURED',
  });

  let emailStatus = 'NOT_CONFIGURED';
  const activationUrl = `${getAdminActivationBaseUrl()}/admin/activate/${rawToken}`;

  if (emailTransport || isSmtpConfigured()) {
    try {
      await sendAdminInvitationEmail(
        {
          to: adminUser.email,
          adminName: adminUser.name,
          activationUrl,
          expiresInHours: ADMIN_INVITE_TTL_HOURS,
          firmName: firm.firmName,
          firmCode: firm.firmCode,
        },
        emailTransport ? { transporter: emailTransport } : undefined
      );
      emailStatus = 'SENT';
    } catch {
      emailStatus = 'FAILED';
    }
    await AdminInvitation.findByIdAndUpdate(inviteDoc._id, { emailStatus });
  }

  return {
    emailStatus,
    expiresAt,
  };
}

export async function validateAdminInvitationToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') {
    const err = new Error('Invalid invitation link.');
    err.statusCode = 404;
    throw err;
  }

  const hashedToken = hashInviteToken(rawToken.trim());
  const invitation = await AdminInvitation.findOne({ hashedToken }).lean();

  if (!invitation) {
    const err = new Error('Invalid invitation link.');
    err.statusCode = 404;
    throw err;
  }
  if (invitation.usedAt || new Date(invitation.expiresAt) <= new Date()) {
    const err = new Error('This invitation link has expired or already been used.');
    err.statusCode = 410;
    throw err;
  }

  const [adminUser, firm] = await Promise.all([
    User.findById(invitation.userId).select('name email role accountStatus firmId').lean(),
    Firm.findById(invitation.firmId).select('firmName firmCode status').lean(),
  ]);

  if (
    !adminUser ||
    adminUser.role !== 'ADMIN' ||
    adminUser.accountStatus !== 'INVITED' ||
    adminUser.firmId?.toString() !== invitation.firmId.toString() ||
    !firm ||
    !['ACTIVE', 'TRIAL'].includes(firm.status)
  ) {
    const err = new Error('This invitation is no longer valid.');
    err.statusCode = 410;
    throw err;
  }

  return {
    valid: true,
    adminName: adminUser.name,
    email: adminUser.email,
    firmName: firm.firmName,
    firmCode: firm.firmCode,
    expiresAt: invitation.expiresAt,
  };
}

export async function acceptAdminInvitation({ token, password, confirmPassword }) {
  if (!token || typeof token !== 'string') {
    const err = new Error('Invitation token is required.');
    err.statusCode = 400;
    throw err;
  }

  const passwordError = validatePasswordStrength(password);
  if (passwordError) {
    const err = new Error(passwordError);
    err.statusCode = 400;
    throw err;
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    const err = new Error('Passwords do not match.');
    err.statusCode = 400;
    throw err;
  }

  const hashedToken = hashInviteToken(token.trim());
  const now = new Date();

  const invitation = await AdminInvitation.findOneAndUpdate(
    { hashedToken, usedAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
    { new: true }
  );

  if (!invitation) {
    const err = new Error('This invitation link is invalid, expired, or already used.');
    err.statusCode = 410;
    throw err;
  }

  const [adminUser, firm] = await Promise.all([
    User.findById(invitation.userId).select('+password'),
    Firm.findById(invitation.firmId).select('_id status').lean(),
  ]);

  if (
    !adminUser ||
    adminUser.role !== 'ADMIN' ||
    adminUser.accountStatus !== 'INVITED' ||
    adminUser.firmId?.toString() !== invitation.firmId.toString() ||
    !firm ||
    !['ACTIVE', 'TRIAL'].includes(firm.status)
  ) {
    const err = new Error('Account is no longer eligible for activation.');
    err.statusCode = 400;
    throw err;
  }

  adminUser.password = password;
  adminUser.status = 'ACTIVE';
  adminUser.accountStatus = 'ACTIVE';
  adminUser.passwordChangedAt = now;
  await adminUser.save();

  await ActivityLog.create({
    scope: 'FIRM',
    firmId: invitation.firmId,
    userId: adminUser._id,
    userName: adminUser.name,
    userEmail: adminUser.email,
    userRole: 'ADMIN',
    action: 'Activated firm administrator account',
    actionType: 'ADMIN_PORTAL_ACTIVATED',
  });

  return {
    message: 'Your firm administrator account is now active. You may sign in.',
  };
}
