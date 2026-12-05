import { User } from '../models/User.js';
import { verifyAuthToken } from '../utils/jwt.js';
import { AUTH_COOKIE_NAME, clearAuthCookie } from '../utils/cookies.js';
import { sanitizeUser } from '../utils/validation.js';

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

    if (user.status !== 'ACTIVE') {
      clearAuthCookie(res);
      return res.status(403).json({
        success: false,
        message: 'Your account is inactive. Contact an administrator.',
      });
    }

    req.user = sanitizeUser(user);
    next();
  } catch (error) {
    clearAuthCookie(res);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session.',
    });
  }
}
