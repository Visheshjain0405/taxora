import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import express from 'express';
import cookieParser from 'cookie-parser';
import { connectDatabase } from '../config/database.js';
import authRoutes from '../routes/authRoutes.js';
import documentRoutes from '../routes/documentRoutes.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { BulkUploadBatch } from '../models/BulkUploadBatch.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  cancelBulkBatch,
  createBulkBatch,
  getBulkBatchStatus,
  prepareBulkBatchRetry,
  uploadBulkBatchItem,
  validateBulkItems,
} from '../services/bulkUploadService.js';
import { buildObjectKey, STORAGE_PROVIDER } from '../services/storageService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

async function startTestServer() {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());
  testApp.use('/api/auth', authRoutes);
  testApp.use('/api/documents', documentRoutes);
  testApp.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });

  const server = http.createServer(testApp);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

test('Taxora Phase 19: Bulk Document Upload & Batch Isolation', async (t) => {
  await connectDatabase();
  const { server, baseUrl } = await startTestServer();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'taxora-bulk-test-'));
  const ts = Date.now();

  let firmA = null;
  let firmB = null;
  let adminA = null;
  let adminB = null;
  let portalA = null;
  let clientA = null;
  let clientB = null;
  let adminACookie = '';
  let adminACsrf = '';
  let portalACookie = '';
  let portalACsrf = '';

  const createdBatchIds = [];

  try {
    await t.test('1. Setup isolated firms, admins, clients, and sessions', async () => {
      const hash = await bcrypt.hash('BulkTestPass123!', 10);

      firmA = await Firm.create({
        firmCode: `TXB-A-${ts}`,
        firmName: 'Bulk Test Firm A',
        email: `bulka-${ts}@taxora.test`,
        status: 'ACTIVE',
      });
      firmB = await Firm.create({
        firmCode: `TXB-B-${ts}`,
        firmName: 'Bulk Test Firm B',
        email: `bulkb-${ts}@taxora.test`,
        status: 'ACTIVE',
      });

      adminA = await User.create({
        firmId: firmA._id,
        name: 'Bulk Admin A',
        email: `admin-a-${ts}@taxora.test`,
        password: 'BulkTestPass123!',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
      });
      adminB = await User.create({
        firmId: firmB._id,
        name: 'Bulk Admin B',
        email: `admin-b-${ts}@taxora.test`,
        password: 'BulkTestPass123!',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
      });

      clientA = await Client.create({
        firmId: firmA._id,
        clientId: `TXC-BA-${ts}`,
        fullName: 'Client Alpha',
        email: `ca-${ts}@taxora.test`,
        phone: '9876543210',
        clientType: 'INDIVIDUAL',
        address: '101 Test Street',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
        status: 'ACTIVE',
        portalStatus: 'ACTIVE',
        createdBy: adminA._id,
      });
      clientB = await Client.create({
        firmId: firmB._id,
        clientId: `TXC-BB-${ts}`,
        fullName: 'Client Beta',
        email: `cb-${ts}@taxora.test`,
        phone: '9876543211',
        clientType: 'INDIVIDUAL',
        address: '202 Test Street',
        city: 'Pune',
        state: 'Maharashtra',
        pinCode: '411001',
        status: 'ACTIVE',
        createdBy: adminB._id,
      });

      portalA = await User.create({
        firmId: firmA._id,
        name: 'Client Portal A',
        email: `pa-${ts}@taxora.test`,
        password: 'BulkTestPass123!',
        role: 'CLIENT',
        clientId: clientA._id,
        accountStatus: 'ACTIVE',
      });

      // Fetch CSRF token for Admin A login
      const csrfAdminRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
      const csrfAdminCookie = csrfAdminRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      const { csrfToken: initAdminCsrf } = await csrfAdminRes.json();

      // Login Admin A
      const loginAdminRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: csrfAdminCookie,
          'X-CSRF-Token': initAdminCsrf,
        },
        body: JSON.stringify({ email: adminA.email, password: 'BulkTestPass123!' }),
      });
      assert.equal(loginAdminRes.status, 200);
      adminACookie = [csrfAdminCookie, ...loginAdminRes.headers.getSetCookie().map((c) => c.split(';')[0])].join('; ');
      const loginAdminData = await loginAdminRes.json();
      adminACsrf = loginAdminData.csrfToken || initAdminCsrf;

      // Fetch CSRF token for Client A login
      const csrfClientRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
      const csrfClientCookie = csrfClientRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      const { csrfToken: initClientCsrf } = await csrfClientRes.json();

      // Login Client A
      const loginClientRes = await fetch(`${baseUrl}/api/auth/client/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: csrfClientCookie,
          'X-CSRF-Token': initClientCsrf,
        },
        body: JSON.stringify({ email: portalA.email, password: 'BulkTestPass123!' }),
      });
      assert.equal(loginClientRes.status, 200);
      portalACookie = [csrfClientCookie, ...loginClientRes.headers.getSetCookie().map((c) => c.split(';')[0])].join('; ');
      const loginClientData = await loginClientRes.json();
      portalACsrf = loginClientData.csrfToken || initClientCsrf;
    });

    await t.test('2. Unauthenticated and CLIENT access to bulk endpoints are rejected', async () => {
      const unauth = await fetch(`${baseUrl}/api/documents/bulk/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [] }),
      });
      assert.equal(unauth.status, 401);

      const clientAttempt = await fetch(`${baseUrl}/api/documents/bulk/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: portalACookie,
          'X-CSRF-Token': portalACsrf,
        },
        body: JSON.stringify({ items: [] }),
      });
      assert.equal(clientAttempt.status, 403);
    });

    await t.test('3. Validation rejects cross-firm clients, invalid extensions, and duplicates', async () => {
      const res = await validateBulkItems({
        firmId: firmA._id.toString(),
        items: [
          {
            itemKey: 'bad-ext',
            fileName: 'script.exe',
            fileSize: 1024,
            clientId: clientA._id.toString(),
            category: 'ITR',
          },
          {
            itemKey: 'cross-firm',
            fileName: 'itr.pdf',
            fileSize: 1024,
            clientId: clientB._id.toString(),
            category: 'ITR',
          },
          {
            itemKey: 'dup-1',
            fileName: 'same.pdf',
            fileSize: 500,
            clientId: clientA._id.toString(),
            category: 'ITR',
          },
          {
            itemKey: 'dup-2',
            fileName: 'same.pdf',
            fileSize: 500,
            clientId: clientA._id.toString(),
            category: 'ITR',
          },
        ],
      });

      assert.equal(res.valid, false);
      assert.equal(res.summary.invalidCount, 3); // bad-ext, cross-firm, dup-2
      assert.ok(res.results[0].errors.some((e) => /Unsupported/i.test(e)));
      assert.ok(res.results[1].errors.some((e) => /not found in your firm/i.test(e)));
      assert.ok(res.results[3].errors.some((e) => /Duplicate file/i.test(e)));
    });

    await t.test('4. Batch creation, partial failure, retry without duplication, and firm isolation', async () => {
      const pdf1 = path.join(tempDir, 'doc1.pdf');
      const pdf2 = path.join(tempDir, 'doc2.pdf');
      const pdfBuf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
      await fs.writeFile(pdf1, pdfBuf);
      await fs.writeFile(pdf2, pdfBuf);

      const userA = {
        id: adminA._id.toString(),
        firmId: firmA._id.toString(),
        name: adminA.name,
        role: 'ADMIN',
      };
      const userB = {
        id: adminB._id.toString(),
        firmId: firmB._id.toString(),
        name: adminB.name,
        role: 'ADMIN',
      };

      // Create batch via HTTP API
      const createRes = await fetch(`${baseUrl}/api/documents/bulk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminACookie,
          'X-CSRF-Token': adminACsrf,
        },
        body: JSON.stringify({
          items: [
            {
              itemKey: 'k1',
              fileName: 'doc1.pdf',
              fileSize: pdfBuf.length,
              clientId: clientA._id.toString(),
              category: 'ITR',
              financialYear: '2025-26',
              assessmentYear: '2026-27',
              title: 'ITR Doc 1',
            },
            {
              itemKey: 'k2',
              fileName: 'doc2.pdf',
              fileSize: pdfBuf.length,
              clientId: clientA._id.toString(),
              category: 'GST_RETURN',
              financialYear: '2025-26',
              assessmentYear: '2026-27',
              title: 'GST Doc 2',
            },
          ],
        }),
      });
      const createData = await createRes.json();
      assert.equal(createRes.status, 201, `Unexpected create status ${createRes.status}: ${JSON.stringify(createData)}`);
      const batchId = createData.batch.batchId;
      createdBatchIds.push(batchId);
      assert.equal(createData.batch.totalFiles, 2);

      // Mock storage: fail only on k2 first time
      const storedObjects = new Map();
      let failNextUpload = false;
      const mockStorage = {
        async uploadFile({ firmId: fId, clientId: cId, documentId: dId, extension }) {
          if (failNextUpload) {
            throw new Error('Simulated GCS failure');
          }
          const key = buildObjectKey({ firmId: fId, clientId: cId, documentId: dId, extension });
          storedObjects.set(key, true);
          return { storageKey: key, storageProvider: STORAGE_PROVIDER };
        },
        async deleteFile(key) {
          storedObjects.delete(key);
        },
      };

      // Upload k1 succeeds
      const res1 = await uploadBulkBatchItem({
        user: userA,
        batchId,
        itemKey: 'k1',
        file: { path: pdf1, originalname: 'doc1.pdf', size: pdfBuf.length },
        storage: mockStorage,
      });
      assert.equal(res1.alreadyUploaded, false);
      assert.equal(res1.batch.successCount, 1);

      // Upload k2 fails
      failNextUpload = true;
      await assert.rejects(
        () =>
          uploadBulkBatchItem({
            user: userA,
            batchId,
            itemKey: 'k2',
            file: { path: pdf2, originalname: 'doc2.pdf', size: pdfBuf.length },
            storage: mockStorage,
          }),
        /Simulated GCS failure/i
      );

      const midStatus = await getBulkBatchStatus({ user: userA, batchId });
      assert.equal(midStatus.status, 'COMPLETED_WITH_ERRORS');
      assert.equal(midStatus.successCount, 1);
      assert.equal(midStatus.failedCount, 1);

      // Firm B cannot access Firm A's batch
      await assert.rejects(
        () => getBulkBatchStatus({ user: userB, batchId }),
        (err) => err.statusCode === 404
      );
      await assert.rejects(
        () => prepareBulkBatchRetry({ user: userB, batchId }),
        (err) => err.statusCode === 404
      );

      // Retry k2 succeeds
      failNextUpload = false;
      const retryBatch = await prepareBulkBatchRetry({ user: userA, batchId, itemKeys: ['k2'] });
      assert.equal(retryBatch.pendingCount, 1);
      assert.equal(retryBatch.successCount, 1);

      const res2 = await uploadBulkBatchItem({
        user: userA,
        batchId,
        itemKey: 'k2',
        file: { path: pdf2, originalname: 'doc2.pdf', size: pdfBuf.length },
        storage: mockStorage,
      });
      assert.equal(res2.batch.status, 'COMPLETED');
      assert.equal(res2.batch.successCount, 2);

      // Re-uploading k1 is idempotent and creates no duplicate Document
      const dupRes = await uploadBulkBatchItem({
        user: userA,
        batchId,
        itemKey: 'k1',
        file: { path: pdf1, originalname: 'doc1.pdf', size: pdfBuf.length },
        storage: mockStorage,
      });
      assert.equal(dupRes.alreadyUploaded, true);
      const docCount = await Document.countDocuments({ firmId: firmA._id });
      assert.equal(docCount, 2);
    });

    await t.test('5. DB failure cleans up uploaded GCS object & cancelBatch marks pending items cancelled', async () => {
      const pdf3 = path.join(tempDir, 'doc3.pdf');
      const pdfBuf = Buffer.from('%PDF-1.7\n%cleanup\n');
      await fs.writeFile(pdf3, pdfBuf);

      const userA = {
        id: adminA._id.toString(),
        firmId: firmA._id.toString(),
        name: adminA.name,
        role: 'ADMIN',
      };

      const batch = await createBulkBatch({
        user: userA,
        items: [
          {
            itemKey: 'db-fail',
            fileName: 'doc3.pdf',
            fileSize: pdfBuf.length,
            clientId: clientA._id.toString(),
            category: 'AUDIT_REPORT',
            financialYear: '2025-26',
            assessmentYear: '2026-27',
          },
          {
            itemKey: 'to-cancel',
            fileName: 'doc4.pdf',
            fileSize: pdfBuf.length,
            clientId: clientA._id.toString(),
            category: 'OTHER',
            financialYear: '2025-26',
            assessmentYear: '2026-27',
          },
        ],
      });
      createdBatchIds.push(batch.batchId);

      const deletedKeys = [];
      const mockStorage = {
        async uploadFile({ firmId: fId, clientId: cId, documentId: dId, extension }) {
          return {
            storageKey: buildObjectKey({ firmId: fId, clientId: cId, documentId: dId, extension }),
            storageProvider: STORAGE_PROVIDER,
          };
        },
        async deleteFile(key) {
          deletedKeys.push(key);
        },
      };

      // Temporarily force Document.create to fail
      const origCreate = Document.create.bind(Document);
      Document.create = async () => {
        throw new Error('Simulated MongoDB failure');
      };

      try {
        await assert.rejects(
          () =>
            uploadBulkBatchItem({
              user: userA,
              batchId: batch.batchId,
              itemKey: 'db-fail',
              file: { path: pdf3, originalname: 'doc3.pdf', size: pdfBuf.length },
              storage: mockStorage,
            }),
          /Simulated MongoDB failure/i
        );
      } finally {
        Document.create = origCreate;
      }

      assert.equal(deletedKeys.length, 1, 'Orphaned GCS object must be deleted on DB failure');

      const cancelled = await cancelBulkBatch({ user: userA, batchId: batch.batchId });
      assert.equal(cancelled.pendingCount, 0);
      assert.equal(cancelled.cancelledCount, 1);
    });
  } finally {
    await Promise.all([
      createdBatchIds.length > 0 ? BulkUploadBatch.deleteMany({ batchId: { $in: createdBatchIds } }) : null,
      firmA ? Document.deleteMany({ firmId: firmA._id }) : null,
      firmB ? Document.deleteMany({ firmId: firmB._id }) : null,
      firmA ? ActivityLog.deleteMany({ firmId: firmA._id }) : null,
      firmB ? ActivityLog.deleteMany({ firmId: firmB._id }) : null,
      firmA ? Client.deleteMany({ firmId: firmA._id }) : null,
      firmB ? Client.deleteMany({ firmId: firmB._id }) : null,
      firmA ? User.deleteMany({ firmId: firmA._id }) : null,
      firmB ? User.deleteMany({ firmId: firmB._id }) : null,
      firmA ? Firm.deleteMany({ _id: firmA._id }) : null,
      firmB ? Firm.deleteMany({ _id: firmB._id }) : null,
    ]);
    await fs.rm(tempDir, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
