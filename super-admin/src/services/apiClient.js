import axios from 'axios';

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);
let memoryCsrfToken = null;

function getCookieValue(name) {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

export function resolveApiBaseUrl() {
  const raw = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5005/api')
    .trim()
    .replace(/\/+$/, '');
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

export const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(callback) {
  onUnauthorizedCallback = callback;
}

export function clearCsrfMemory() {
  memoryCsrfToken = null;
}

apiClient.interceptors.request.use(
  async (config) => {
    const method = (config.method || 'get').toLowerCase();
    if (MUTATING_METHODS.has(method)) {
      let csrfToken = getCookieValue('taxora_csrf') || memoryCsrfToken;
      if (!csrfToken && !String(config.url || '').includes('/super-admin/auth/csrf')) {
        try {
          const res = await axios.get(`${resolveApiBaseUrl()}/super-admin/auth/csrf`, {
            withCredentials: true,
          });
          if (res?.data?.csrfToken) {
            csrfToken = res.data.csrfToken;
            memoryCsrfToken = csrfToken;
          }
        } catch {
          // Let request proceed so backend returns explicit CSRF/auth error
        }
      }
      if (csrfToken) {
        config.headers['X-CSRF-Token'] = csrfToken;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => {
    if (response?.data?.csrfToken) {
      memoryCsrfToken = response.data.csrfToken;
    }
    return response.data;
  },
  (error) => {
    const status = error?.response?.status;
    const message =
      error?.response?.data?.message ||
      error?.message ||
      'An unexpected network error occurred.';

    if (status === 401 && onUnauthorizedCallback) {
      const requestUrl = String(error?.config?.url || '');
      if (
        !requestUrl.includes('/super-admin/auth/login') &&
        !requestUrl.includes('/super-admin/auth/me')
      ) {
        onUnauthorizedCallback();
      }
    }

    const normalizedError = new Error(message);
    normalizedError.status = status;
    return Promise.reject(normalizedError);
  }
);
