import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { verifyAuthToken } from '../utils/jwt.js';
import { AUTH_COOKIE_NAME, clearAuthCookie } from '../utils/cookies.js';
import { sanitizeUser } from '../utils/validation.js';
import { requireActiveFirm } from './requireActiveFirm.js';

export async function authenticate(req, res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    const decoded = verifyAuthToken(token);
    const user = await User.findById(decoded.userId);

    if (!user) {
      clearAuthCookie(res);
      return res.status(401).json({
        success: false,
        message: 'Session is no longer valid.',
      });
    }

    const accountStatus =
      user.accountStatus || (user.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED');

    if (user.status !== 'ACTIVE' || accountStatus !== 'ACTIVE') {
      clearAuthCookie(res);
      return res.status(403).json({
        success: false,
        message: 'Your account is inactive or disabled. Contact an administrator.',
      });
    }

    if (user.passwordChangedAt && decoded.iat) {
      const changedAtSeconds = Math.floor(user.passwordChangedAt.getTime() / 1000);
      if (decoded.iat < changedAtSeconds) {
        clearAuthCookie(res);
        return res.status(401).json({
          success: false,
          message: 'Session expired due to password change. Please log in again.',
        });
      }
    }

    if (user.role === 'CLIENT') {
      if (!user.clientId) {
        clearAuthCookie(res);
        return res.status(403).json({
          success: false,
          message: 'Client portal account is not linked to a valid client record.',
        });
      }
      const linkedClient = await Client.findOne({
        _id: user.clientId,
        firmId: user.firmId,
        isDeleted: false,
      })
        .select('_id status')
        .lean();

      if (!linkedClient) {
        clearAuthCookie(res);
        return res.status(403).json({
          success: false,
          message: 'Associated client record is no longer active.',
        });
      }
    }

    if (!user.firmId) {
      return res.status(403).json({
        success: false,
        message: 'User account is missing a valid firm association.',
      });
    }

    req.user = sanitizeUser(user);
    return requireActiveFirm(req, res, next);
  } catch (error) {
    clearAuthCookie(res);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session.',
    });
  }
}
