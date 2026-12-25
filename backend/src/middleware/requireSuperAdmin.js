import { SuperAdmin } from '../models/SuperAdmin.js';
import { verifyAuthToken } from '../utils/jwt.js';
import { SUPER_ADMIN_COOKIE_NAME, clearSuperAdminAuthCookie } from '../utils/cookies.js';

export function sanitizeSuperAdmin(doc) {
  if (!doc) return null;
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    status: doc.status,
    lastLoginAt: doc.lastLoginAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Dedicated authorization middleware for Super Admin routes.
 * Strictly verifies SuperAdmin collection, SUPER_ADMIN role, and ACTIVE status.
 */
export async function requireSuperAdmin(req, res, next) {
  try {
    const token = req.cookies?.[SUPER_ADMIN_COOKIE_NAME];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Super Admin authentication required.',
      });
    }

    const decoded = verifyAuthToken(token);
    if (
      !decoded ||
      decoded.scope !== 'SUPER_ADMIN' ||
      decoded.role !== 'SUPER_ADMIN' ||
      !decoded.superAdminId
    ) {
      clearSuperAdminAuthCookie(res);
      return res.status(403).json({
        success: false,
        message: 'Super Admin access required.',
      });
    }

    const account = await SuperAdmin.findById(decoded.superAdminId);
    if (!account || account.role !== 'SUPER_ADMIN') {
      clearSuperAdminAuthCookie(res);
      return res.status(401).json({
        success: false,
        message: 'Session is no longer valid.',
      });
    }

    if (account.status !== 'ACTIVE') {
      clearSuperAdminAuthCookie(res);
      return res.status(403).json({
        success: false,
        message: 'Super Admin account is disabled.',
      });
    }

    if (account.passwordChangedAt && decoded.iat) {
      const changedAtSeconds = Math.floor(account.passwordChangedAt.getTime() / 1000);
      if (decoded.iat < changedAtSeconds) {
        clearSuperAdminAuthCookie(res);
        return res.status(401).json({
          success: false,
          message: 'Session expired due to password change. Please sign in again.',
        });
      }
    }

    req.superAdmin = sanitizeSuperAdmin(account);
    next();
  } catch {
    clearSuperAdminAuthCookie(res);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired Super Admin session.',
    });
  }
}
