import crypto from 'node:crypto';

export const AUTH_COOKIE_NAME = 'taxora_token';
export const CSRF_COOKIE_NAME = 'taxora_csrf';

function getCookieBaseOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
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

export function issueCsrfToken(res) {
  const csrfToken = crypto.randomBytes(32).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...getCookieBaseOptions(),
    httpOnly: false,
    maxAge: 24 * 60 * 60 * 1000,
  });
  return csrfToken;
}
