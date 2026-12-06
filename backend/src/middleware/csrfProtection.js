import { CSRF_COOKIE_NAME } from '../utils/cookies.js';
import { isOriginAllowed } from '../utils/origins.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit cookie + Origin verification for cookie-authenticated mutating routes.
 */
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const requestOrigin = req.get('origin');
  if (requestOrigin && !isOriginAllowed(requestOrigin)) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden origin.',
    });
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get('x-csrf-token');

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return res.status(403).json({
      success: false,
      message: 'Invalid or missing CSRF token.',
    });
  }

  next();
}
