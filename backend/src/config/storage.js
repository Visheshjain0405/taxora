import { Storage } from '@google-cloud/storage';

let cachedClient = null;
let cachedConfigKey = '';

export function getMaxUploadSizeBytes() {
  const mb = parseInt(process.env.MAX_UPLOAD_SIZE_MB || '25', 10);
  const safeMb = Number.isFinite(mb) && mb > 0 ? mb : 25;
  return safeMb * 1024 * 1024;
}

export function getSignedUrlExpiry() {
  const sec = parseInt(process.env.GCS_SIGNED_URL_EXPIRY || '60', 10);
  return Number.isFinite(sec) && sec > 0 ? sec : 60;
}

// Preserve existing import name used across document services and tests
export const getPresignedUrlExpiry = getSignedUrlExpiry;

export function normalizePrivateKey(rawKey) {
  if (!rawKey) return '';
  let normalized = String(rawKey).trim();
  if (
    (normalized.startsWith('"') && normalized.endsWith('"')) ||
    (normalized.startsWith("'") && normalized.endsWith("'"))
  ) {
    normalized = normalized.slice(1, -1);
  }
  return normalized.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
}

export function getStorageConfig() {
  return {
    projectId: (process.env.GCS_PROJECT_ID || '').trim(),
    bucketName: (process.env.GCS_BUCKET_NAME || '').trim(),
    clientEmail: (process.env.GCS_CLIENT_EMAIL || '').trim(),
    privateKey: normalizePrivateKey(process.env.GCS_PRIVATE_KEY || ''),
  };
}

export function isStorageConfigured() {
  const cfg = getStorageConfig();
  return Boolean(cfg.projectId && cfg.bucketName && cfg.clientEmail && cfg.privateKey);
}

export function resetStorageClientCache() {
  cachedClient = null;
  cachedConfigKey = '';
}

export function getGcsClient() {
  if (!isStorageConfigured()) {
    const err = new Error('Google Cloud Storage is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const cfg = getStorageConfig();
  const configKey = `${cfg.projectId}|${cfg.bucketName}|${cfg.clientEmail}|${cfg.privateKey.length}`;

  if (!cachedClient || cachedConfigKey !== configKey) {
    cachedClient = new Storage({
      projectId: cfg.projectId,
      credentials: {
        client_email: cfg.clientEmail,
        private_key: cfg.privateKey,
      },
    });
    cachedConfigKey = configKey;
  }

  return cachedClient;
}

export function getGcsBucket() {
  const cfg = getStorageConfig();
  const client = getGcsClient();
  return client.bucket(cfg.bucketName);
}
