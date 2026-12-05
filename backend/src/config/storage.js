import net from 'node:net';
import { S3Client } from '@aws-sdk/client-s3';

// Prevent Node.js Happy Eyeballs 250ms default timeout on high-latency B2 regions
if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === 'function') {
  net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
}

let cachedClient = null;

export function getMaxUploadSizeBytes() {
  const mb = parseInt(process.env.MAX_UPLOAD_SIZE_MB || '25', 10);
  const safeMb = Number.isFinite(mb) && mb > 0 ? mb : 25;
  return safeMb * 1024 * 1024;
}

export function getPresignedUrlExpiry() {
  const sec = parseInt(process.env.B2_PRESIGNED_URL_EXPIRY || '60', 10);
  return Number.isFinite(sec) && sec > 0 ? sec : 60;
}

export function getStorageConfig() {
  const rawPrefix = (process.env.B2_KEY_PREFIX || '').trim().replace(/^\/+|\/+$/g, '');
  return {
    endpoint: process.env.B2_ENDPOINT?.trim() || '',
    region: process.env.B2_REGION?.trim() || '',
    bucketName: process.env.B2_BUCKET_NAME?.trim() || '',
    keyPrefix: rawPrefix,
    keyId: (process.env.B2_KEY_ID || process.env.B2_ACCESS_KEY_ID || '').trim(),
    applicationKey: (
      process.env.B2_APPLICATION_KEY ||
      process.env.B2_SECRET_ACCESS_KEY ||
      ''
    ).trim(),
  };
}

export function isStorageConfigured() {
  const cfg = getStorageConfig();
  return Boolean(cfg.endpoint && cfg.region && cfg.bucketName && cfg.keyId && cfg.applicationKey);
}

export function getS3Client() {
  if (!isStorageConfigured()) {
    const err = new Error('Backblaze B2 storage is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  if (!cachedClient) {
    const cfg = getStorageConfig();
    cachedClient = new S3Client({
      endpoint: cfg.endpoint,
      region: cfg.region,
      forcePathStyle: true,
      credentials: {
        accessKeyId: cfg.keyId,
        secretAccessKey: cfg.applicationKey,
      },
    });
  }

  return cachedClient;
}
