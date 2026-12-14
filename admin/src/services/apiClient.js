import axios from 'axios';

function getCookieValue(name) {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const CSRF_STORAGE_KEY = 'taxora_csrf_token';
let memoryCsrfToken = null;

function getStoredCsrfToken() {
  if (memoryCsrfToken) return memoryCsrfToken;
  if (typeof window !== 'undefined') {
    try {
      const stored = window.sessionStorage.getItem(CSRF_STORAGE_KEY);
      if (stored) {
        memoryCsrfToken = stored;
        return stored;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return null;
}

function setStoredCsrfToken(token) {
  if (!token) return;
  memoryCsrfToken = token;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(CSRF_STORAGE_KEY, token);
    } catch {
      // Ignore storage access errors
    }
  }
}

function resolveApiBaseUrl() {
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app')) {
    return '/api';
  }
  const raw = (
    import.meta.env.Backend_URL ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5005/api'
  )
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

apiClient.interceptors.request.use(
  async (config) => {
    const method = (config.method || 'get').toLowerCase();
    if (MUTATING_METHODS.has(method)) {
      let csrfToken = getCookieValue('taxora_csrf') || getStoredCsrfToken();
      if (!csrfToken && !String(config.url || '').includes('/auth/csrf-token')) {
        try {
          const res = await axios.get(`${resolveApiBaseUrl()}/auth/csrf-token`, {
            withCredentials: true,
          });
          if (res?.data?.csrfToken) {
            csrfToken = res.data.csrfToken;
            setStoredCsrfToken(csrfToken);
          }
        } catch {
          // Let request proceed and surface backend error if needed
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

let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(callback) {
  onUnauthorizedCallback = callback;
}

apiClient.interceptors.response.use(
  (response) => {
    if (response?.data?.csrfToken) {
      setStoredCsrfToken(response.data.csrfToken);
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
      const requestUrl = error?.config?.url || '';
      if (!requestUrl.includes('/auth/login') && !requestUrl.includes('/auth/me')) {
        onUnauthorizedCallback();
      }
    }

    const normalizedError = new Error(message);
    normalizedError.status = status;
    return Promise.reject(normalizedError);
  }
);

export const IS_MOCK_MODE = true;
