import crypto from 'node:crypto';

export const AUTH_COOKIE_NAME = 'taxora_token';
export const SUPER_ADMIN_COOKIE_NAME = 'taxora_super_admin_token';
export const CSRF_COOKIE_NAME = 'taxora_csrf';

function getCookieBaseOptions() {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
  return {
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  };
}

export function setAuthCookie(res, token) {
  const maxAgeMs = 24 * 60 * 60 * 1000; // 1 day
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...getCookieBaseOptions(),
    httpOnly: true,
    maxAge: maxAgeMs,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    ...getCookieBaseOptions(),
    httpOnly: true,
  });
}

export function setSuperAdminAuthCookie(res, token) {
  const maxAgeMs = 24 * 60 * 60 * 1000; // 1 day
  res.cookie(SUPER_ADMIN_COOKIE_NAME, token, {
    ...getCookieBaseOptions(),
    httpOnly: true,
    maxAge: maxAgeMs,
  });
}

export function clearSuperAdminAuthCookie(res) {
  res.clearCookie(SUPER_ADMIN_COOKIE_NAME, {
    ...getCookieBaseOptions(),
    httpOnly: true,
  });
}

export function issueCsrfToken(res) {
  const csrfToken = crypto.randomBytes(32).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...getCookieBaseOptions(),
    httpOnly: false,
    maxAge: 24 * 60 * 60 * 1000,
  });
  return csrfToken;
}
