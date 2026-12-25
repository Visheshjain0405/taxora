import {
  SUPER_ADMIN_COOKIE_NAME,
  clearSuperAdminAuthCookie,
  issueCsrfToken,
  setSuperAdminAuthCookie,
} from '../utils/cookies.js';
import { verifyAuthToken } from '../utils/jwt.js';
import { isValidEmail } from '../utils/validation.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import { sanitizeSuperAdmin } from '../middleware/requireSuperAdmin.js';
import {
  authenticateSuperAdmin,
  recordSuperAdminLogout,
} from '../services/superAdminAuthService.js';

export function getSuperAdminCsrf(_req, res) {
  const csrfToken = issueCsrfToken(res);
  res.json({ success: true, csrfToken });
}

export async function superAdminLogin(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.',
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }

    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const result = await authenticateSuperAdmin({
      email,
      password,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });

    setSuperAdminAuthCookie(res, result.token);
    const csrfToken = issueCsrfToken(res);

    res.json({
      success: true,
      message: 'Signed in successfully.',
      superAdmin: result.superAdmin,
      csrfToken,
    });
  } catch (error) {
    next(error);
  }
}

export function getSuperAdminMe(req, res) {
  res.json({
    success: true,
    superAdmin: req.superAdmin,
  });
}

export async function superAdminLogout(req, res) {
  const token = req.cookies?.[SUPER_ADMIN_COOKIE_NAME];
  if (token) {
    try {
      const decoded = verifyAuthToken(token);
      if (decoded?.scope === 'SUPER_ADMIN' && decoded?.superAdminId) {
        const account = await SuperAdmin.findById(decoded.superAdminId).lean();
        if (account) {
          await recordSuperAdminLogout({
            superAdmin: sanitizeSuperAdmin(account),
            ipAddress: req.ip || '',
            userAgent: req.get('user-agent') || '',
          });
        }
      }
    } catch {
      // Ignore invalid/expired token during logout
    }
  }

  clearSuperAdminAuthCookie(res);
  issueCsrfToken(res);
  res.json({
    success: true,
    message: 'Logged out successfully.',
  });
}
