import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  getS3Client,
  getStorageConfig,
  isStorageConfigured,
} from '../config/storage.js';

export function buildObjectKey({ firmId, clientId, documentId, extension }) {
  const randomId = crypto.randomBytes(16).toString('hex');
  const safeExt = String(extension || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const baseKey = `firms/${firmId}/clients/${clientId}/documents/${documentId}/${randomId}.${safeExt}`;
  const { keyPrefix } = getStorageConfig();
  return keyPrefix ? `${keyPrefix}/${baseKey}` : baseKey;
}

function normalizeStorageError(error, operation) {
  const httpStatus = error?.$metadata?.httpStatusCode || error?.statusCode || 502;
  const code = error?.Code || error?.code || error?.name || 'StorageError';
  const rawMessage = error?.message || 'Backblaze B2 storage operation failed.';

  console.error('[Storage Error]', {
    operation,
    name: error?.name,
    code,
    httpStatus,
    message: rawMessage,
  });

  const wrapped = new Error(`Storage error (${code}): ${rawMessage}`);
  wrapped.statusCode = httpStatus >= 400 && httpStatus < 600 ? httpStatus : 502;
  wrapped.code = code;
  return wrapped;
}

export async function checkStorageConfiguration() {
  if (!isStorageConfigured()) {
    return { configured: false, reachable: false };
  }
  try {
    const client = getS3Client();
    const { bucketName } = getStorageConfig();
    await client.send(new HeadBucketCommand({ Bucket: bucketName }));
    return { configured: true, reachable: true };
  } catch {
    return { configured: true, reachable: false };
  }
}

export async function uploadFile({
  filePath,
  contentType,
  firmId,
  clientId,
  documentId,
  extension,
}) {
  const client = getS3Client();
  const { bucketName } = getStorageConfig();
  const storageKey = buildObjectKey({ firmId, clientId, documentId, extension });

  const fileStream = fs.createReadStream(filePath);
  fileStream.on('error', (streamErr) => {
    console.error('[Storage Stream Error]', streamErr.message);
  });

  try {
    const uploader = new Upload({
      client,
      params: {
        Bucket: bucketName,
        Key: storageKey,
        Body: fileStream,
        ContentType: contentType,
        // Explicitly keep private; never set public-read ACL
      },
      queueSize: 4,
      partSize: 5 * 1024 * 1024,
      leavePartsOnError: false,
    });

    await uploader.done();

    return {
      storageKey,
      storageProvider: 'BACKBLAZE_B2',
    };
  } catch (error) {
    throw normalizeStorageError(error, 'uploadFile');
  } finally {
    fileStream.destroy();
  }
}

export async function getFileMetadata(storageKey) {
  try {
    const client = getS3Client();
    const { bucketName } = getStorageConfig();
    const res = await client.send(
      new HeadObjectCommand({
        Bucket: bucketName,
        Key: storageKey,
      })
    );
    return {
      contentType: res.ContentType,
      contentLength: res.ContentLength,
      lastModified: res.LastModified,
      eTag: res.ETag,
    };
  } catch (error) {
    throw normalizeStorageError(error, 'getFileMetadata');
  }
}

export async function createDownloadUrl({
  storageKey,
  fileName,
  contentType,
  expiresInSeconds = 60,
  disposition = 'attachment',
}) {
  try {
    const client = getS3Client();
    const { bucketName } = getStorageConfig();
    const safeName = String(fileName || 'document').replace(/["\r\n]/g, '_');
    const safeDisposition = disposition === 'inline' ? 'inline' : 'attachment';

    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: storageKey,
      ResponseContentDisposition: `${safeDisposition}; filename="${safeName}"`,
      ...(contentType ? { ResponseContentType: contentType } : {}),
    });

    const signedUrl = await getSignedUrl(client, command, {
      expiresIn: expiresInSeconds,
    });

    return {
      downloadUrl: signedUrl,
      expiresIn: expiresInSeconds,
    };
  } catch (error) {
    throw normalizeStorageError(error, 'createDownloadUrl');
  }
}

export async function getFileTextPreview(storageKey, maxBytes = 256 * 1024) {
  try {
    const client = getS3Client();
    const { bucketName } = getStorageConfig();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucketName,
        Key: storageKey,
        Range: `bytes=0-${maxBytes - 1}`,
      })
    );
    const text = await res.Body.transformToString('utf8');
    return text;
  } catch (error) {
    throw normalizeStorageError(error, 'getFileTextPreview');
  }
}

export async function deleteFile(storageKey) {
  if (!storageKey) return;
  try {
    const client = getS3Client();
    const { bucketName } = getStorageConfig();
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucketName,
        Key: storageKey,
      })
    );
  } catch (error) {
    throw normalizeStorageError(error, 'deleteFile');
  }
}
