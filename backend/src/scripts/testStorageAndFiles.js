import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { buildObjectKey } from '../services/storageService.js';
import { getPresignedUrlExpiry } from '../config/storage.js';
import { sanitizeFileName, validateUploadedFile } from '../utils/fileValidation.js';
import {
  archiveDocumentById,
  createDocument,
  deleteDocumentFile,
  getDocumentDownloadUrl,
  getDocumentPreview,
  uploadDocumentFile,
} from '../services/documentService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

test('Taxora Phase 5: File Validation, Storage & Upload Flow Verification', async (t) => {
  await connectDatabase();

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'taxora-test-'));
  const firmId = new mongoose.Types.ObjectId().toString();
  const userId = new mongoose.Types.ObjectId().toString();
  const mockUser = { id: userId, firmId, name: 'Test Admin', role: 'ADMIN' };

  let testClient = null;
  let testDoc = null;

  await t.test('1. Object key generation is unpredictable and excludes PII', () => {
    const key1 = buildObjectKey({
      firmId,
      clientId: 'cl123',
      documentId: 'doc456',
      extension: 'PDF',
    });
    const key2 = buildObjectKey({
      firmId,
      clientId: 'cl123',
      documentId: 'doc456',
      extension: 'PDF',
    });
    assert.notEqual(key1, key2);
    assert.match(key1, new RegExp(`firms/${firmId}/clients/cl123/documents/doc456/[a-f0-9]{32}\\.pdf$`));
  });

  await t.test('2. Filename sanitization strips path traversal and unsafe characters', () => {
    const clean = sanitizeFileName('../../secret<script> file?.pdf');
    assert.ok(!clean.includes('..'));
    assert.ok(!clean.includes('/'));
    assert.ok(clean.endsWith('.pdf'));
  });

  await t.test('3. File signature validation accepts valid PDF and rejects spoofed EXE/HTML/empty', async () => {
    const validPdfPath = path.join(tempDir, 'valid.pdf');
    await fs.writeFile(validPdfPath, Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n'));
    const validRes = await validateUploadedFile(validPdfPath, 'ITR Return 2025.pdf', 32);
    assert.equal(validRes.extension, 'pdf');
    assert.equal(validRes.contentType, 'application/pdf');
    assert.equal(validRes.checksum.length, 64);

    // Spoofed executable disguised as .pdf
    const fakePdfPath = path.join(tempDir, 'fake.pdf');
    await fs.writeFile(fakePdfPath, Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]));
    await assert.rejects(
      () => validateUploadedFile(fakePdfPath, 'fake.pdf', 5),
      /disallowed format|does not match/i
    );

    // HTML disguised as .csv
    const fakeCsvPath = path.join(tempDir, 'evil.csv');
    await fs.writeFile(fakeCsvPath, '<!DOCTYPE html><script>alert(1)</script>');
    await assert.rejects(
      () => validateUploadedFile(fakeCsvPath, 'evil.csv', 40),
      /disallowed format|does not match/i
    );

    // Empty file
    const emptyPath = path.join(tempDir, 'empty.pdf');
    await fs.writeFile(emptyPath, Buffer.alloc(0));
    await assert.rejects(
      () => validateUploadedFile(emptyPath, 'empty.pdf', 0),
      /empty/i
    );
  });

  await t.test('4. Upload, duplicate rejection, signed download URL, and delete file lifecycle', async () => {
    testClient = await Client.create({
      firmId,
      createdBy: userId,
      fullName: 'Phase 5 Test Client',
      email: `p5.${Date.now()}@taxoratest.in`,
      phone: '+91 98200 55443',
      companyName: 'Phase 5 Co',
      clientType: 'BUSINESS',
      address: '10, B2 Plaza',
      city: 'Mumbai',
      state: 'Maharashtra',
      pinCode: '400001',
    });

    testDoc = await createDocument({
      user: mockUser,
      payload: {
        clientId: testClient._id.toString(),
        title: 'GSTR-9 Annual Filing',
        category: 'GST_RETURN',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
      },
    });

    const storedObjects = new Map();
    const mockStorage = {
      async uploadFile({ firmId: fId, clientId: cId, documentId: dId, extension }) {
        const key = buildObjectKey({ firmId: fId, clientId: cId, documentId: dId, extension });
        storedObjects.set(key, true);
        return { storageKey: key, storageProvider: 'GOOGLE_CLOUD_STORAGE' };
      },
      async createDownloadUrl({ storageKey, expiresInSeconds, disposition = 'attachment' }) {
        return {
          downloadUrl: `https://mock-b2.example.invalid/${encodeURIComponent(storageKey)}?X-Amz-Expires=${expiresInSeconds}&disp=${disposition}`,
          expiresIn: expiresInSeconds,
        };
      },
      async deleteFile(storageKey) {
        storedObjects.delete(storageKey);
      },
    };

    const pdfPath = path.join(tempDir, 'gstr9.pdf');
    const pdfBuf = Buffer.from('%PDF-1.4\n%TaxoraTest\n');
    await fs.writeFile(pdfPath, pdfBuf);

    // Upload file
    const uploaded = await uploadDocumentFile({
      user: mockUser,
      id: testDoc.id,
      file: { path: pdfPath, originalname: 'GSTR-9_FY25-26.pdf', size: pdfBuf.length },
      storage: mockStorage,
    });

    assert.equal(uploaded.uploadStatus, 'UPLOADED');
    assert.equal(uploaded.fileName, 'GSTR-9_FY25-26.pdf');
    assert.equal(uploaded.storageKey, undefined); // never exposed in DTO
    assert.equal(storedObjects.size, 1);

    // Reject duplicate upload without deleting existing file
    await assert.rejects(
      () =>
        uploadDocumentFile({
          user: mockUser,
          id: testDoc.id,
          file: { path: pdfPath, originalname: 'GSTR-9_FY25-26.pdf', size: pdfBuf.length },
          storage: mockStorage,
        }),
      /already has an attached file/i
    );

    // Issue signed download URL
    const dl = await getDocumentDownloadUrl({
      user: mockUser,
      id: testDoc.id,
      storage: mockStorage,
    });
    const expectedExpiry = getPresignedUrlExpiry();
    assert.equal(dl.expiresIn, expectedExpiry);
    assert.equal(dl.fileName, 'GSTR-9_FY25-26.pdf');
    assert.ok(dl.downloadUrl.includes(`X-Amz-Expires=${expectedExpiry}`));

    // Issue signed preview URL (inline) and verify VIEW_DOCUMENT log
    const prev = await getDocumentPreview({
      user: mockUser,
      id: testDoc.id,
      storage: mockStorage,
    });
    assert.equal(prev.previewSupported, true);
    assert.equal(prev.previewType, 'pdf');
    assert.ok(prev.previewUrl.includes('disp=inline'));

    // Cross-firm preview rejected
    const otherFirmUser = {
      id: new mongoose.Types.ObjectId().toString(),
      firmId: new mongoose.Types.ObjectId().toString(),
      name: 'Other Firm Admin',
      role: 'ADMIN',
    };
    await assert.rejects(
      () => getDocumentPreview({ user: otherFirmUser, id: testDoc.id, storage: mockStorage }),
      /not found/i
    );

    // Delete file
    const afterDelete = await deleteDocumentFile({
      user: mockUser,
      id: testDoc.id,
      storage: mockStorage,
    });
    assert.equal(afterDelete.uploadStatus, 'PENDING');
    assert.equal(afterDelete.fileName, null);
    assert.equal(storedObjects.size, 0);

    // Verify activity logs recorded upload, preview, download, and delete
    const logs = await ActivityLog.find({ documentId: testDoc.id }).lean();
    const actionTypes = logs.map((l) => l.actionType);
    assert.ok(actionTypes.includes('UPLOAD_DOCUMENT_FILE'));
    assert.ok(actionTypes.includes('VIEW_DOCUMENT'));
    assert.ok(actionTypes.includes('DOWNLOAD_DOCUMENT_FILE'));
    assert.ok(actionTypes.includes('DELETE_DOCUMENT_FILE'));

    // Reject upload on archived document
    await archiveDocumentById({ user: mockUser, id: testDoc.id });
    await assert.rejects(
      () =>
        uploadDocumentFile({
          user: mockUser,
          id: testDoc.id,
          file: { path: pdfPath, originalname: 'GSTR-9_FY25-26.pdf', size: pdfBuf.length },
          storage: mockStorage,
        }),
      /archived/i
    );
  });

  await t.test('5. Cleanup test data', async () => {
    if (testDoc) {
      await ActivityLog.deleteMany({ documentId: testDoc.id });
      await Document.deleteMany({ _id: testDoc.id });
    }
    if (testClient) {
      await ActivityLog.deleteMany({ clientId: testClient._id });
      await Client.deleteMany({ _id: testClient._id });
    }
    await fs.rm(tempDir, { recursive: true, force: true });
    await mongoose.disconnect();
  });
});
