import {
  authenticateAdmin,
  createInitialAdmin,
  isInitialSetupRequired,
} from '../services/authService.js';
import { logAuthActivity } from '../services/activityService.js';
import { User } from '../models/User.js';
import { verifyAuthToken } from '../utils/jwt.js';
import {
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  issueCsrfToken,
  setAuthCookie,
} from '../utils/cookies.js';
import { isValidEmail, sanitizeUser, validatePasswordStrength } from '../utils/validation.js';

export function getCsrfToken(_req, res) {
  const csrfToken = issueCsrfToken(res);
  res.json({ success: true, csrfToken });
}

export async function getSetupStatus(_req, res, next) {
  try {
    issueCsrfToken(res);
    const setupRequired = await isInitialSetupRequired();
    res.json({
      success: true,
      setupRequired,
    });
  } catch (error) {
    next(error);
  }
}

export async function setupAdmin(req, res, next) {
  try {
    const { name, email, password } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Name must be at least 2 characters long.',
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }

    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      return res.status(400).json({
        success: false,
        message: passwordError,
      });
    }

    const user = await createInitialAdmin({ name, email, password });

    return res.status(201).json({
      success: true,
      message: 'Administrator account created successfully. Please sign in.',
      user,
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid email and password are required.',
      });
    }

    const { token, user } = await authenticateAdmin({ email, password });

    setAuthCookie(res, token);
    issueCsrfToken(res);

    await logAuthActivity({
      user,
      action: 'Signed in to admin console',
      actionType: 'ADMIN_LOGIN',
    });

    return res.json({
      success: true,
      user,
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req, res) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (token) {
      const decoded = verifyAuthToken(token);
      const userDoc = await User.findById(decoded.userId);
      if (userDoc) {
        await logAuthActivity({
          user: sanitizeUser(userDoc),
          action: 'Signed out of admin console',
          actionType: 'ADMIN_LOGOUT',
        });
      }
    }
  } catch {
    // Ignore expired/invalid token during logout
  }

  clearAuthCookie(res);
  return res.json({
    success: true,
    message: 'Signed out successfully.',
  });
}

export function getMe(req, res) {
  issueCsrfToken(res);
  return res.json({
    success: true,
    user: req.user,
  });
}
