import { SuperAdmin } from '../models/SuperAdmin.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { signAuthToken } from '../utils/jwt.js';
import { sanitizeSuperAdmin } from '../middleware/requireSuperAdmin.js';

async function logPlatformAuthEvent({
  userId = null,
  userName = 'Super Admin',
  userEmail = '',
  action,
  actionType,
  ipAddress = '',
  userAgent = '',
  metadata = {},
}) {
  try {
    await ActivityLog.create({
      scope: 'PLATFORM',
      firmId: null,
      userId,
      userName,
      userEmail,
      userRole: 'SUPER_ADMIN',
      action,
      actionType,
      ipAddress,
      userAgent,
      metadata,
    });
  } catch (err) {
    console.error('[PlatformActivityLog Error]', err.message);
  }
}

export async function authenticateSuperAdmin({ email, password, ipAddress = '', userAgent = '' }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const account = await SuperAdmin.findOne({ email: normalizedEmail }).select('+password');

  if (!account) {
    await logPlatformAuthEvent({
      userName: 'Unknown',
      userEmail: normalizedEmail,
      action: 'Failed Super Admin login attempt',
      actionType: 'SUPER_ADMIN_LOGIN_FAILED',
      ipAddress,
      userAgent,
      metadata: { reason: 'INVALID_CREDENTIALS' },
    });
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  const isPasswordValid = await account.comparePassword(password);
  if (!isPasswordValid) {
    await logPlatformAuthEvent({
      userId: account._id,
      userName: account.name,
      userEmail: account.email,
      action: 'Failed Super Admin login attempt',
      actionType: 'SUPER_ADMIN_LOGIN_FAILED',
      ipAddress,
      userAgent,
      metadata: { reason: 'INVALID_CREDENTIALS' },
    });
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }

  if (account.status !== 'ACTIVE') {
    await logPlatformAuthEvent({
      userId: account._id,
      userName: account.name,
      userEmail: account.email,
      action: 'Blocked login attempt for disabled Super Admin account',
      actionType: 'SUPER_ADMIN_LOGIN_FAILED',
      ipAddress,
      userAgent,
      metadata: { reason: 'ACCOUNT_DISABLED' },
    });
    const err = new Error('Your Super Admin account is disabled.');
    err.statusCode = 403;
    throw err;
  }

  account.lastLoginAt = new Date();
  await account.save();

  const token = signAuthToken({
    superAdminId: account._id.toString(),
    role: 'SUPER_ADMIN',
    scope: 'SUPER_ADMIN',
  });

  await logPlatformAuthEvent({
    userId: account._id,
    userName: account.name,
    userEmail: account.email,
    action: 'Super Admin signed in',
    actionType: 'SUPER_ADMIN_LOGIN',
    ipAddress,
    userAgent,
  });

  return {
    token,
    superAdmin: sanitizeSuperAdmin(account),
  };
}

export async function recordSuperAdminLogout({ superAdmin, ipAddress = '', userAgent = '' }) {
  if (!superAdmin) return;
  await logPlatformAuthEvent({
    userId: superAdmin.id,
    userName: superAdmin.name,
    userEmail: superAdmin.email,
    action: 'Super Admin signed out',
    actionType: 'SUPER_ADMIN_LOGOUT',
    ipAddress,
    userAgent,
  });
}
