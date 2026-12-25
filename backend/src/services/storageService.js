import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  getGcsBucket,
  getSignedUrlExpiry,
  isStorageConfigured,
} from '../config/storage.js';

export const STORAGE_PROVIDER = 'GOOGLE_CLOUD_STORAGE';

export function buildObjectKey({ firmId, clientId, documentId, extension }) {
  const randomId = crypto.randomBytes(16).toString('hex');
  const safeExt = String(extension || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const extSuffix = safeExt ? `.${safeExt}` : '';

  if (clientId) {
    return `firms/${firmId}/clients/${clientId}/documents/${documentId}/${randomId}${extSuffix}`;
  }
  return `firms/${firmId}/documents/${documentId}/${randomId}${extSuffix}`;
}

function normalizeStorageError(error, operation) {
  const httpStatus = Number(error?.code || error?.statusCode) || 502;
  const code = error?.errors?.[0]?.reason || error?.code || error?.name || 'StorageError';
  const rawMessage = error?.message || 'Google Cloud Storage operation failed.';

  console.error('[GCS Storage Error]', {
    operation,
    code,
    httpStatus,
    message: rawMessage,
  });

  const wrapped = new Error(`Storage error (${code}): ${rawMessage}`);
  wrapped.statusCode = httpStatus >= 400 && httpStatus < 600 ? httpStatus : 502;
  wrapped.code = code;
  return wrapped;
}

export function assertStorageKeyBelongsToFirm(storageKey, expectedFirmId) {
  if (!expectedFirmId) return;
  const key = String(storageKey || '');
  const firmSegment = `firms/${String(expectedFirmId)}/`;

  if (!key.startsWith(firmSegment) || key.includes('..')) {
    const err = new Error('Storage object does not belong to the authorized firm.');
    err.statusCode = 403;
    throw err;
  }
}

export async function checkStorageConfiguration(bucketOverride = null) {
  if (!bucketOverride && !isStorageConfigured()) {
    return { configured: false, reachable: false };
  }
  try {
    const bucket = bucketOverride || getGcsBucket();
    await bucket.getFiles({ maxResults: 1 });
    return { configured: true, reachable: true };
  } catch {
    return { configured: true, reachable: false };
  }
}

export async function objectExists(storageKey, expectedFirmId = null, bucketOverride = null) {
  assertStorageKeyBelongsToFirm(storageKey, expectedFirmId);
  try {
    const bucket = bucketOverride || getGcsBucket();
    const [exists] = await bucket.file(storageKey).exists();
    return Boolean(exists);
  } catch (error) {
    throw normalizeStorageError(error, 'objectExists');
  }
}

export async function uploadFile({
  filePath,
  contentType,
  firmId,
  clientId,
  documentId,
  extension,
  bucketOverride = null,
}) {
  const bucket = bucketOverride || getGcsBucket();
  const storageKey = buildObjectKey({ firmId, clientId, documentId, extension });
  const gcsFile = bucket.file(storageKey);

  const readStream = fs.createReadStream(filePath);
  const writeStream = gcsFile.createWriteStream({
    resumable: false,
    contentType,
    metadata: {
      contentType,
    },
  });

  try {
    await new Promise((resolve, reject) => {
      readStream.on('error', reject);
      writeStream.on('error', reject);
      writeStream.on('finish', resolve);
      readStream.pipe(writeStream);
    });

    return {
      storageKey,
      storageProvider: STORAGE_PROVIDER,
    };
  } catch (error) {
    // Clean up any partial object on failure
    await gcsFile.delete({ ignoreNotFound: true }).catch(() => {});
    throw normalizeStorageError(error, 'uploadFile');
  } finally {
    readStream.destroy();
    if (!writeStream.destroyed) {
      writeStream.destroy();
    }
  }
}

export async function getFileMetadata(storageKey, expectedFirmId = null, bucketOverride = null) {
  assertStorageKeyBelongsToFirm(storageKey, expectedFirmId);
  try {
    const bucket = bucketOverride || getGcsBucket();
    const [metadata] = await bucket.file(storageKey).getMetadata();
    return {
      contentType: metadata?.contentType || null,
      contentLength: metadata?.size !== undefined ? Number(metadata.size) : null,
      lastModified: metadata?.updated || null,
      eTag: metadata?.etag || null,
    };
  } catch (error) {
    throw normalizeStorageError(error, 'getFileMetadata');
  }
}

export async function createDownloadUrl({
  storageKey,
  fileName,
  contentType,
  expiresInSeconds = getSignedUrlExpiry(),
  disposition = 'attachment',
  expectedFirmId = null,
  bucketOverride = null,
}) {
  assertStorageKeyBelongsToFirm(storageKey, expectedFirmId);
  try {
    const bucket = bucketOverride || getGcsBucket();
    const gcsFile = bucket.file(storageKey);
    const safeName = String(fileName || 'document').replace(/["\r\n]/g, '_');
    const safeDisposition = disposition === 'inline' ? 'inline' : 'attachment';
    const safeExpiry =
      Number.isFinite(expiresInSeconds) && expiresInSeconds > 0
        ? expiresInSeconds
        : getSignedUrlExpiry();

    const [signedUrl] = await gcsFile.getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + safeExpiry * 1000,
      responseDisposition: `${safeDisposition}; filename="${safeName}"`,
      ...(contentType ? { responseType: contentType } : {}),
    });

    return {
      downloadUrl: signedUrl,
      expiresIn: safeExpiry,
    };
  } catch (error) {
    throw normalizeStorageError(error, 'createDownloadUrl');
  }
}

export async function getFileTextPreview(
  storageKey,
  maxBytes = 256 * 1024,
  expectedFirmId = null,
  bucketOverride = null
) {
  assertStorageKeyBelongsToFirm(storageKey, expectedFirmId);
  try {
    const bucket = bucketOverride || getGcsBucket();
    const gcsFile = bucket.file(storageKey);

    const chunks = [];
    await new Promise((resolve, reject) => {
      const stream = gcsFile.createReadStream({
        start: 0,
        end: Math.max(0, maxBytes - 1),
      });
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('error', reject);
      stream.on('end', resolve);
    });

    return Buffer.concat(chunks).toString('utf8');
  } catch (error) {
    throw normalizeStorageError(error, 'getFileTextPreview');
  }
}

export async function downloadFileBuffer(
  storageKey,
  expectedFirmId = null,
  bucketOverride = null
) {
  assertStorageKeyBelongsToFirm(storageKey, expectedFirmId);
  try {
    const bucket = bucketOverride || getGcsBucket();
    const gcsFile = bucket.file(storageKey);
    const [buffer] = await gcsFile.download();
    return buffer;
  } catch (error) {
    throw normalizeStorageError(error, 'downloadFileBuffer');
  }
}

export async function deleteFile(storageKey, expectedFirmId = null, bucketOverride = null) {
  if (!storageKey) return;
  assertStorageKeyBelongsToFirm(storageKey, expectedFirmId);
  try {
    const bucket = bucketOverride || getGcsBucket();
    await bucket.file(storageKey).delete({ ignoreNotFound: true });
  } catch (error) {
    throw normalizeStorageError(error, 'deleteFile');
  }
}
