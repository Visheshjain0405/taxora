import {
  authenticateAdmin,
  authenticateClient,
  createInitialAdmin,
  isInitialSetupRequired,
} from '../services/authService.js';
import { logAuthActivity, logClientActivity } from '../services/activityService.js';
import { User } from '../models/User.js';
import { signAuthToken, verifyAuthToken } from '../utils/jwt.js';
import {
  changeUserPassword,
  requestPasswordReset,
  resetPasswordWithToken,
  validatePasswordResetToken,
} from '../services/passwordService.js';
import {
  acceptAdminInvitation,
  validateAdminInvitationToken,
} from '../services/superAdminFirmService.js';
import {
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  issueCsrfToken,
  setAuthCookie,
} from '../utils/cookies.js';
import { isValidEmail, sanitizeUser, validatePasswordStrength } from '../utils/validation.js';

export async function validateAdminInviteHandler(req, res, next) {
  try {
    const result = await validateAdminInvitationToken(req.params.token);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function acceptAdminInviteHandler(req, res, next) {
  try {
    const { token, password, confirmPassword } = req.body || {};
    const result = await acceptAdminInvitation({ token, password, confirmPassword });
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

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

export async function clientLogin(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid email and password are required.',
      });
    }

    const { token, user, client } = await authenticateClient({ email, password });

    setAuthCookie(res, token);
    issueCsrfToken(res);

    await logClientActivity({
      firmId: user.firmId,
      user,
      action: 'Client signed in to portal',
      actionType: 'CLIENT_PORTAL_LOGIN',
      client: { _id: client.id, fullName: client.fullName },
      details: `${client.clientId}`,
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
        const sanitized = sanitizeUser(userDoc);
        if (sanitized.role === 'CLIENT') {
          await logAuthActivity({
            user: sanitized,
            action: 'Client signed out of portal',
            actionType: 'CLIENT_PORTAL_LOGOUT',
          });
        } else {
          await logAuthActivity({
            user: sanitized,
            action: 'Signed out of admin console',
            actionType: 'ADMIN_LOGOUT',
          });
        }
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

export async function forgotPasswordHandler(req, res, next) {
  try {
    const result = await requestPasswordReset({ email: req.body?.email });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function validateResetTokenHandler(req, res, next) {
  try {
    const result = await validatePasswordResetToken(req.params.token);
    if (!result.valid) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function resetPasswordHandler(req, res, next) {
  try {
    const result = await resetPasswordWithToken({
      token: req.body?.token,
      newPassword: req.body?.newPassword,
    });
    clearAuthCookie(res);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function changePasswordHandler(req, res, next) {
  try {
    const result = await changeUserPassword({
      userId: req.user.id,
      currentPassword: req.body?.currentPassword,
      newPassword: req.body?.newPassword,
    });
    const token = signAuthToken({
      userId: result.user._id.toString(),
      role: result.user.role,
      firmId: (result.user.firmId || result.user._id).toString(),
    });
    setAuthCookie(res, token);
    const csrfToken = issueCsrfToken(res);
    return res.json({
      success: true,
      message: result.message,
      csrfToken,
    });
  } catch (error) {
    return next(error);
  }
}
