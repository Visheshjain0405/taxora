import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  getGcsClient,
  getMaxUploadSizeBytes,
  getStorageConfig,
  isStorageConfigured,
  normalizePrivateKey,
  resetStorageClientCache,
} from '../config/storage.js';
import {
  STORAGE_PROVIDER,
  assertStorageKeyBelongsToFirm,
  buildObjectKey,
  createDownloadUrl,
  deleteFile,
  getFileMetadata,
  getFileTextPreview,
  objectExists,
  uploadFile,
} from '../services/storageService.js';
import { validateUploadedFile } from '../utils/fileValidation.js';

function createMockGcsBucket({ failUpload = false, exists = true } = {}) {
  const objects = new Map();
  const calls = {
    uploads: [],
    deletes: [],
    signedUrls: [],
    metadataReads: [],
  };

  const bucket = {
    async exists() {
      return [true];
    },
    async getFiles() {
      return [[]];
    },
    file(storageKey) {
      return {
        async exists() {
          return [objects.has(storageKey) ? true : exists && objects.has(storageKey)];
        },
        createWriteStream(options) {
          const stream = new PassThrough();
          const chunks = [];
          stream.on('data', (chunk) => chunks.push(chunk));
          stream.on('finish', () => {
            if (!failUpload) {
              objects.set(storageKey, {
                buffer: Buffer.concat(chunks),
                contentType: options.contentType,
                updated: new Date().toISOString(),
                etag: 'mock-etag-1',
              });
            }
          });
          if (failUpload) {
            setImmediate(() => {
              stream.emit('error', new Error('Simulated GCS upload failure'));
            });
          }
          calls.uploads.push({ storageKey, options });
          return stream;
        },
        createReadStream({ start = 0, end } = {}) {
          const stream = new PassThrough();
          const entry = objects.get(storageKey);
          setImmediate(() => {
            if (!entry) {
              stream.emit('error', Object.assign(new Error('No such object'), { code: 404 }));
              return;
            }
            const slice = entry.buffer.subarray(start, end !== undefined ? end + 1 : undefined);
            stream.end(slice);
          });
          return stream;
        },
        async getMetadata() {
          calls.metadataReads.push(storageKey);
          const entry = objects.get(storageKey);
          if (!entry) {
            const err = new Error('No such object');
            err.code = 404;
            throw err;
          }
          return [
            {
              contentType: entry.contentType,
              size: String(entry.buffer.length),
              updated: entry.updated,
              etag: entry.etag,
            },
          ];
        },
        async getSignedUrl(options) {
          calls.signedUrls.push({ storageKey, options });
          return [
            `https://storage.googleapis.com/mock-bucket/${encodeURIComponent(storageKey)}?X-Goog-Algorithm=GOOG4-RSA-SHA256`,
          ];
        },
        async delete(options) {
          calls.deletes.push({ storageKey, options });
          const existed = objects.delete(storageKey);
          if (!existed && !options?.ignoreNotFound) {
            const err = new Error('No such object');
            err.code = 404;
            throw err;
          }
        },
      };
    },
  };

  return { bucket, objects, calls };
}

test('Taxora GCS Storage Configuration & Service Tests', async (t) => {
  const originalEnv = {
    GCS_PROJECT_ID: process.env.GCS_PROJECT_ID,
    GCS_BUCKET_NAME: process.env.GCS_BUCKET_NAME,
    GCS_CLIENT_EMAIL: process.env.GCS_CLIENT_EMAIL,
    GCS_PRIVATE_KEY: process.env.GCS_PRIVATE_KEY,
    MAX_UPLOAD_SIZE_MB: process.env.MAX_UPLOAD_SIZE_MB,
  };

  const restoreEnv = () => {
    for (const [key, val] of Object.entries(originalEnv)) {
      if (val === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = val;
      }
    }
    resetStorageClientCache();
  };

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'taxora-gcs-test-'));

  try {
    await t.test('1. Missing environment variables are rejected cleanly', () => {
      delete process.env.GCS_PROJECT_ID;
      delete process.env.GCS_BUCKET_NAME;
      delete process.env.GCS_CLIENT_EMAIL;
      delete process.env.GCS_PRIVATE_KEY;
      resetStorageClientCache();

      assert.equal(isStorageConfigured(), false);
      assert.throws(
        () => getGcsClient(),
        (err) => err.statusCode === 503 && /Google Cloud Storage is not configured/i.test(err.message)
      );
      restoreEnv();
    });

    await t.test('2. GCS client initialization and private key newline normalization', () => {
      process.env.GCS_PROJECT_ID = 'taxora-518306';
      process.env.GCS_BUCKET_NAME = 'taxora-documents-prod';
      process.env.GCS_CLIENT_EMAIL = 'taxora-storage@taxora-518306.iam.gserviceaccount.com';
      process.env.GCS_PRIVATE_KEY = '"-----BEGIN PRIVATE KEY-----\\nMOCKKEYDATA\\n-----END PRIVATE KEY-----\\n"';
      resetStorageClientCache();

      assert.equal(isStorageConfigured(), true);
      const cfg = getStorageConfig();
      assert.equal(cfg.projectId, 'taxora-518306');
      assert.equal(cfg.bucketName, 'taxora-documents-prod');
      assert.ok(cfg.privateKey.includes('\nMOCKKEYDATA\n'));
      assert.ok(!cfg.privateKey.startsWith('"'));

      const normalized = normalizePrivateKey('line1\\r\\nline2');
      assert.equal(normalized, 'line1\nline2');

      const client = getGcsClient();
      assert.ok(client);
      restoreEnv();
    });

    await t.test('3. Successful upload, metadata, signed download/preview URLs, and deletion', async () => {
      const { bucket, objects, calls } = createMockGcsBucket();
      const firmId = '6b1417740b37af1e1b5051b6';
      const clientId = 'client123';
      const documentId = 'doc456';

      const pdfPath = path.join(tempDir, 'sample.pdf');
      const pdfBytes = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
      await fs.writeFile(pdfPath, pdfBytes);

      const uploadRes = await uploadFile({
        filePath: pdfPath,
        contentType: 'application/pdf',
        firmId,
        clientId,
        documentId,
        extension: 'pdf',
        bucketOverride: bucket,
      });

      assert.equal(uploadRes.storageProvider, STORAGE_PROVIDER);
      assert.equal(uploadRes.storageProvider, 'GOOGLE_CLOUD_STORAGE');
      assert.match(
        uploadRes.storageKey,
        new RegExp(`^firms/${firmId}/clients/${clientId}/documents/${documentId}/[a-f0-9]{32}\\.pdf$`)
      );
      assert.equal(objects.size, 1);

      const exists = await objectExists(uploadRes.storageKey, firmId, bucket);
      assert.equal(exists, true);

      const meta = await getFileMetadata(uploadRes.storageKey, firmId, bucket);
      assert.equal(meta.contentType, 'application/pdf');
      assert.equal(meta.contentLength, pdfBytes.length);

      const dl = await createDownloadUrl({
        storageKey: uploadRes.storageKey,
        fileName: 'ITR_2026.pdf',
        contentType: 'application/pdf',
        expiresInSeconds: 60,
        disposition: 'attachment',
        expectedFirmId: firmId,
        bucketOverride: bucket,
      });
      assert.ok(dl.downloadUrl.includes('https://storage.googleapis.com/'));
      assert.equal(dl.expiresIn, 60);
      assert.equal(calls.signedUrls[0].options.version, 'v4');
      assert.equal(calls.signedUrls[0].options.action, 'read');
      assert.equal(calls.signedUrls[0].options.responseDisposition, 'attachment; filename="ITR_2026.pdf"');

      const preview = await createDownloadUrl({
        storageKey: uploadRes.storageKey,
        fileName: 'ITR_2026.pdf',
        contentType: 'application/pdf',
        expiresInSeconds: 60,
        disposition: 'inline',
        expectedFirmId: firmId,
        bucketOverride: bucket,
      });
      assert.ok(preview.downloadUrl.includes('https://storage.googleapis.com/'));
      assert.equal(calls.signedUrls[1].options.responseDisposition, 'inline; filename="ITR_2026.pdf"');

      await deleteFile(uploadRes.storageKey, firmId, bucket);
      assert.equal(objects.size, 0);
      // Missing object deletion is safe (ignoreNotFound: true)
      await deleteFile(uploadRes.storageKey, firmId, bucket);
    });

    await t.test('4. Upload failure cleans up partial object', async () => {
      const { bucket, objects, calls } = createMockGcsBucket({ failUpload: true });
      const pdfPath = path.join(tempDir, 'fail.pdf');
      await fs.writeFile(pdfPath, Buffer.from('%PDF-1.4\n%fail\n'));

      await assert.rejects(
        () =>
          uploadFile({
            filePath: pdfPath,
            contentType: 'application/pdf',
            firmId: 'firmA',
            clientId: 'client1',
            documentId: 'doc1',
            extension: 'pdf',
            bucketOverride: bucket,
          }),
        /Simulated GCS upload failure/i
      );

      assert.equal(objects.size, 0);
      assert.equal(calls.deletes.length, 1);
      assert.equal(calls.deletes[0].options.ignoreNotFound, true);
    });

    await t.test('5. Missing object metadata throws 404 and text preview reads UTF-8', async () => {
      const { bucket } = createMockGcsBucket();
      const missingKey = 'firms/firmA/documents/doc999/missing.pdf';

      await assert.rejects(
        () => getFileMetadata(missingKey, 'firmA', bucket),
        (err) => err.statusCode === 404
      );

      const csvPath = path.join(tempDir, 'ledger.csv');
      await fs.writeFile(csvPath, 'Account,Amount\nSales,12500\n');
      const uploaded = await uploadFile({
        filePath: csvPath,
        contentType: 'text/csv',
        firmId: 'firmA',
        documentId: 'docCsv',
        extension: 'csv',
        bucketOverride: bucket,
      });

      const text = await getFileTextPreview(uploaded.storageKey, 1024, 'firmA', bucket);
      assert.ok(text.includes('Account,Amount'));
    });

    await t.test('6. Cross-firm storage access is rejected with 403', async () => {
      const { bucket } = createMockGcsBucket();
      const firmAKey = buildObjectKey({
        firmId: 'firmA',
        clientId: 'c1',
        documentId: 'd1',
        extension: 'pdf',
      });

      assert.throws(
        () => assertStorageKeyBelongsToFirm(firmAKey, 'firmB'),
        (err) => err.statusCode === 403
      );

      await assert.rejects(
        () => createDownloadUrl({ storageKey: firmAKey, fileName: 'x.pdf', expectedFirmId: 'firmB', bucketOverride: bucket }),
        (err) => err.statusCode === 403
      );
      await assert.rejects(
        () => getFileMetadata(firmAKey, 'firmB', bucket),
        (err) => err.statusCode === 403
      );
      await assert.rejects(
        () => deleteFile(firmAKey, 'firmB', bucket),
        (err) => err.statusCode === 403
      );
    });

    await t.test('7. File-size and MIME/magic-byte validation enforces limits', async () => {
      process.env.MAX_UPLOAD_SIZE_MB = '1';
      assert.equal(getMaxUploadSizeBytes(), 1 * 1024 * 1024);

      const pdfPath = path.join(tempDir, 'oversized.pdf');
      await fs.writeFile(pdfPath, Buffer.from('%PDF-1.7\n1234567890'));

      // Oversized file rejected
      await assert.rejects(
        () => validateUploadedFile(pdfPath, 'oversized.pdf', 2 * 1024 * 1024),
        /exceeds maximum allowed size/i
      );

      // Invalid extension/MIME rejected
      await assert.rejects(
        () => validateUploadedFile(pdfPath, 'malware.exe', 128),
        /Unsupported file format/i
      );

      // Spoofed magic bytes rejected
      const fakePdfPath = path.join(tempDir, 'spoof.pdf');
      await fs.writeFile(fakePdfPath, Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]));
      await assert.rejects(
        () => validateUploadedFile(fakePdfPath, 'spoof.pdf', 5),
        /does not match its extension|disallowed format/i
      );

      restoreEnv();
    });
  } finally {
    restoreEnv();
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
