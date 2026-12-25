import axios from 'axios';

export function resolveApiUrl() {
  const raw = (import.meta.env.VITE_API_URL || 'http://localhost:5005/api')
    .trim()
    .replace(/\/+$/, '');
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

export function resolveAdminUrl() {
  const raw = (import.meta.env.VITE_ADMIN_URL || '').trim().replace(/\/+$/, '');
  return raw || '';
}

const publicClient = axios.create({
  baseURL: resolveApiUrl(),
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export async function submitEarlyAccessRequest(payload) {
  try {
    const res = await publicClient.post('/public/early-access', payload);
    return res.data;
  } catch (err) {
    const message =
      err?.response?.data?.message ||
      err?.message ||
      'Unable to submit your request right now. Please try again.';
    throw new Error(message);
  }
}
