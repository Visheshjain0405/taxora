import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import {
  AI_PROVIDER,
  calculateEstimatedCost,
  getVertexAiAuthStatus,
  getVertexAiConfig,
} from '../config/gemini.js';
import authRoutes from '../routes/authRoutes.js';
import superAdminAuthRoutes from '../routes/superAdminAuthRoutes.js';
import aiProcessingRoutes from '../routes/aiProcessingRoutes.js';
import superAdminAiUsageRoutes from '../routes/superAdminAiUsageRoutes.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { BulkUploadBatch } from '../models/BulkUploadBatch.js';
import { AiProcessingJob } from '../models/AiProcessingJob.js';
import { AiUsageRecord } from '../models/AiUsageRecord.js';
import { AiPlatformConfig } from '../models/AiPlatformConfig.js';
import {
  analyzeDocumentWithVertexAi,
  validateAndSanitizeGeminiOutput,
} from '../services/geminiService.js';
import {
  approveBatchAiResults,
  pauseAiJob,
  resumeAiJob,
  reviewAiDocumentResult,
  startBatchAiProcessing,
} from '../services/aiProcessingService.js';
import {
  getPlatformAiConfig,
  getPlatformAiUsageOverview,
  updatePlatformAiConfig,
} from '../services/aiUsageService.js';
import {
  enqueueVertexAiRequest,
  resetGlobalVertexAiQueueForTests,
} from '../services/vertexAiQueueService.js';
import { assertStorageKeyBelongsToFirm, STORAGE_PROVIDER } from '../services/storageService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

async function startTestServer() {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());
  testApp.use('/api/auth', authRoutes);
  testApp.use('/api/super-admin/auth', superAdminAuthRoutes);
  testApp.use('/api/ai-processing', aiProcessingRoutes);
  testApp.use('/api/super-admin/ai-usage', superAdminAiUsageRoutes);
  testApp.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });

  const server = http.createServer(testApp);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

test('Taxora Phase 21: Google Vertex AI Gemini Backend Integration', async (t) => {
  await connectDatabase();
  await resetGlobalVertexAiQueueForTests();
  const { server, baseUrl } = await startTestServer();
  const ts = Date.now();

  let superAdmin = null;
  let firmA = null;
  let firmB = null;
  let adminA = null;
  let adminB = null;
  let clientA = null;
  let clientB = null;
  let docPdfA = null;
  let docImgA = null;
  let docPdfB = null;
  let superCookie = '';
  const createdBatchIds = [];

  try {
    await t.test('0. Setup Super Admin, isolated firms, admins, clients, and documents', async () => {
      superAdmin = await SuperAdmin.create({
        name: 'Vertex Super Tester',
        email: `vertex-sa-${ts}@taxora.test`,
        password: 'VertexPassword123!',
        status: 'ACTIVE',
      });

      firmA = await Firm.create({
        firmCode: `VTX-A-${ts}`,
        firmName: 'Vertex Firm A',
        email: `vtxa-${ts}@taxora.test`,
        status: 'ACTIVE',
      });
      firmB = await Firm.create({
        firmCode: `VTX-B-${ts}`,
        firmName: 'Vertex Firm B',
        email: `vtxb-${ts}@taxora.test`,
        status: 'ACTIVE',
      });

      adminA = await User.create({
        firmId: firmA._id,
        name: 'Vertex Admin A',
        email: `vtx-admin-a-${ts}@taxora.test`,
        password: 'VertexPassword123!',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
      });
      adminB = await User.create({
        firmId: firmB._id,
        name: 'Vertex Admin B',
        email: `vtx-admin-b-${ts}@taxora.test`,
        password: 'VertexPassword123!',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
      });

      clientA = await Client.create({
        firmId: firmA._id,
        clientId: `TXC-VA-${ts}`,
        fullName: 'Ramesh Kulkarni',
        email: `ramesh-${ts}@taxora.test`,
        phone: '9876543210',
        clientType: 'INDIVIDUAL',
        address: '101 Main St',
        city: 'Pune',
        state: 'Maharashtra',
        pinCode: '411001',
        status: 'ACTIVE',
        createdBy: adminA._id,
      });

      clientB = await Client.create({
        firmId: firmB._id,
        clientId: `TXC-VB-${ts}`,
        fullName: 'Anita Sharma',
        email: `anita-${ts}@taxora.test`,
        phone: '9876543211',
        clientType: 'INDIVIDUAL',
        address: '202 Main St',
        city: 'Delhi',
        state: 'Delhi',
        pinCode: '110001',
        status: 'ACTIVE',
        createdBy: adminB._id,
      });

      docPdfA = await Document.create({
        firmId: firmA._id,
        documentId: `TXD-VPDF-${ts}`,
        clientId: clientA._id,
        title: 'Pending PDF A',
        category: 'OTHER',
        financialYear: '2025-26',
        fileName: 'itr-ramesh.pdf',
        fileSize: 2048,
        contentType: 'application/pdf',
        storageProvider: STORAGE_PROVIDER,
        storageKey: `firms/${firmA._id}/documents/pdf-${ts}.pdf`,
        uploadStatus: 'UPLOADED',
        status: 'ACTIVE',
        uploadedBy: adminA._id,
      });

      docImgA = await Document.create({
        firmId: firmA._id,
        documentId: `TXD-VIMG-${ts}`,
        clientId: clientA._id,
        title: 'Pending IMG A',
        category: 'OTHER',
        financialYear: '2025-26',
        fileName: 'gst-ramesh.png',
        fileSize: 1024,
        contentType: 'image/png',
        storageProvider: STORAGE_PROVIDER,
        storageKey: `firms/${firmA._id}/documents/img-${ts}.png`,
        uploadStatus: 'UPLOADED',
        status: 'ACTIVE',
        uploadedBy: adminA._id,
      });

      docPdfB = await Document.create({
        firmId: firmB._id,
        documentId: `TXD-VPDFB-${ts}`,
        clientId: clientB._id,
        title: 'Pending PDF B',
        category: 'OTHER',
        financialYear: '2025-26',
        fileName: 'anita-gst.pdf',
        fileSize: 1500,
        contentType: 'application/pdf',
        storageProvider: STORAGE_PROVIDER,
        storageKey: `firms/${firmB._id}/documents/pdfb-${ts}.pdf`,
        uploadStatus: 'UPLOADED',
        status: 'ACTIVE',
        uploadedBy: adminB._id,
      });

      const csrfRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
      const csrfCookie = csrfRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      const { csrfToken: initCsrf } = await csrfRes.json();

      const loginRes = await fetch(`${baseUrl}/api/super-admin/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: csrfCookie,
          'X-CSRF-Token': initCsrf,
        },
        body: JSON.stringify({
          email: `vertex-sa-${ts}@taxora.test`,
          password: 'VertexPassword123!',
        }),
      });
      assert.equal(loginRes.status, 200);
      const cookieMap = new Map();
      for (const raw of [...csrfRes.headers.getSetCookie(), ...loginRes.headers.getSetCookie()]) {
        const [nv] = raw.split(';');
        const eq = nv.indexOf('=');
        if (eq > 0) cookieMap.set(nv.slice(0, eq), nv);
      }
      superCookie = Array.from(cookieMap.values()).join('; ');
    });

    await t.test('1. Vertex AI API key authentication configuration (no JSON credentials required)', async () => {
      const prevKey = process.env.VERTEX_AI_API_KEY;
      const prevProj = process.env.GOOGLE_CLOUD_PROJECT;
      const prevLoc = process.env.GOOGLE_CLOUD_LOCATION;
      const prevModel = process.env.VERTEX_AI_MODEL;

      try {
        process.env.VERTEX_AI_API_KEY = 'test-vertex-api-key-placeholder';
        process.env.GOOGLE_CLOUD_PROJECT = 'taxora-518306';
        process.env.GOOGLE_CLOUD_LOCATION = 'global';
        process.env.VERTEX_AI_MODEL = 'gemini-3.1-flash-lite';

        const authStatus = getVertexAiAuthStatus();
        assert.equal(authStatus.provider, AI_PROVIDER);
        assert.equal(authStatus.authMode, 'VERTEX_AI_API_KEY');
        assert.equal(authStatus.apiKeyConfigured, true);
        assert.equal(authStatus.configured, true);
        assert.equal(authStatus.apiKey, undefined);

        const cfg = getVertexAiConfig();
        assert.equal(cfg.projectId, 'taxora-518306');
        assert.equal(cfg.location, 'global');
        assert.equal(cfg.model, 'gemini-3.1-flash-lite');

        delete process.env.VERTEX_AI_API_KEY;
        const missingKeyStatus = getVertexAiAuthStatus();
        assert.equal(missingKeyStatus.apiKeyConfigured, false);
        assert.equal(missingKeyStatus.configured, false);
      } finally {
        if (prevKey !== undefined) process.env.VERTEX_AI_API_KEY = prevKey;
        else delete process.env.VERTEX_AI_API_KEY;
        if (prevProj !== undefined) process.env.GOOGLE_CLOUD_PROJECT = prevProj;
        else delete process.env.GOOGLE_CLOUD_PROJECT;
        if (prevLoc !== undefined) process.env.GOOGLE_CLOUD_LOCATION = prevLoc;
        else delete process.env.GOOGLE_CLOUD_LOCATION;
        if (prevModel !== undefined) process.env.VERTEX_AI_MODEL = prevModel;
        else delete process.env.VERTEX_AI_MODEL;
      }
    });

    await t.test('2. Successful text/structured response, 3. PDF processing, 4. Image processing', async () => {
      const mockClient = {
        models: {
          async generateContent({ contents }) {
            const mime = contents[0].parts[1].inlineData.mimeType;
            const isPdf = mime === 'application/pdf';
            return {
              text: JSON.stringify({
                documentType: isPdf ? 'ITR-V Acknowledgement' : 'GST Certificate',
                title: isPdf ? 'Ramesh ITR-V FY 2025-26' : 'Ramesh GST Cert',
                category: isPdf ? 'ITR' : 'GST_RETURN',
                extractedClientName: 'Ramesh Kulkarni',
                financialYear: '2025-26',
                assessmentYear: '2026-27',
                classificationConfidence: isPdf ? 0.96 : 0.91,
                explanation: isPdf ? 'Matched ITR-V text' : 'Matched GST registration',
              }),
              usageMetadata: {
                promptTokenCount: 800,
                candidatesTokenCount: 160,
                totalTokenCount: 960,
                cachedContentTokenCount: 0,
              },
            };
          },
        },
      };

      const pdfRes = await analyzeDocumentWithVertexAi({
        buffer: Buffer.from('%PDF-1.4 mock'),
        contentType: 'application/pdf',
        fileName: 'itr.pdf',
        projectId: 'vishesh-project79',
        location: 'global',
        modelId: 'gemini-3.1-flash-lite',
        clientOverride: mockClient,
        bypassQueue: true,
      });
      assert.equal(pdfRes.provider, 'VERTEX_AI');
      assert.equal(pdfRes.projectId, 'vishesh-project79');
      assert.equal(pdfRes.location, 'global');
      assert.equal(pdfRes.modelId, 'gemini-3.1-flash-lite');
      assert.equal(pdfRes.extracted.category, 'ITR');
      assert.equal(pdfRes.usage.totalTokens, 960);

      const imgRes = await analyzeDocumentWithVertexAi({
        buffer: Buffer.from('png-binary-mock'),
        contentType: 'image/png',
        fileName: 'gst.png',
        projectId: 'vishesh-project79',
        location: 'global',
        modelId: 'gemini-3.1-flash-lite',
        clientOverride: mockClient,
        bypassQueue: true,
      });
      assert.equal(imgRes.extracted.category, 'GST_RETURN');
      assert.equal(imgRes.extracted.documentType, 'GST Certificate');
    });

    await t.test('5. Structured JSON validation & sensitive ID masking', async () => {
      const sanitized = validateAndSanitizeGeminiOutput({
        documentType: 'PAN ABCDE1234F Form 16',
        title: 'Aadhaar 1234 5678 9012 Copy',
        category: 'itR',
        extractedClientName: 'Ramesh Kulkarni',
        financialYear: '2025-26',
        assessmentYear: 'invalid-ay',
        classificationConfidence: 1.8,
        explanation: 'Ref ABCDE1234F',
      });
      assert.equal(sanitized.category, 'ITR');
      assert.equal(sanitized.assessmentYear, null);
      assert.equal(sanitized.classificationConfidence, 1);
      assert.ok(!sanitized.documentType.includes('ABCDE1234F'));
      assert.ok(sanitized.documentType.includes('XXXXXX234F'));
      assert.ok(!sanitized.title.includes('1234 5678 9012'));
      assert.ok(sanitized.title.includes('XXXX-XXXX-9012'));
    });

    await t.test('6. Token usage recording & 7. Cost calculation', async () => {
      const costGlobal = calculateEstimatedCost({
        modelId: 'gemini-3.1-flash-lite',
        location: 'global',
        inputTokens: 1_000_000,
        outputTokens: 1_000_000,
        cachedTokens: 0,
        usdToInrRate: 85,
      });
      assert.equal(costGlobal.costAvailable, true);
      assert.equal(costGlobal.estimatedCostUsd, 1.75);
      assert.equal(costGlobal.estimatedCostInr, 148.75);
      assert.equal(costGlobal.pricingVersion, '2026-Q4-VERTEX');

      const costRegional = calculateEstimatedCost({
        modelId: 'gemini-3.1-flash-lite',
        location: 'us-central1',
        inputTokens: 1_000_000,
        outputTokens: 1_000_000,
        cachedTokens: 0,
        usdToInrRate: 85,
      });
      assert.equal(costRegional.estimatedCostUsd, 1.925);
    });

    await t.test('8. Model configuration via Super Admin API & 17. No credential leakage', async () => {
      const updated = await updatePlatformAiConfig({
        superAdminId: superAdmin._id,
        payload: {
          projectId: 'vishesh-project79',
          location: 'global',
          activeModel: 'gemini-3.1-flash-lite',
          maxConcurrency: 1,
          requestsPerMinute: 10,
          maxRetries: 3,
          usdToInrRate: 86,
        },
      });
      assert.equal(updated.provider, 'VERTEX_AI');
      assert.equal(updated.projectId, 'vishesh-project79');
      assert.equal(updated.location, 'global');
      assert.equal(updated.activeModel, 'gemini-3.1-flash-lite');
      assert.equal(updated.requestsPerMinute, 10);
      assert.equal(updated.maxRetries, 3);
      assert.equal(updated.apiKey, undefined);

      const res = await fetch(`${baseUrl}/api/super-admin/ai-usage/config`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.provider, 'VERTEX_AI');
      assert.equal(body.activeModel, 'gemini-3.1-flash-lite');
      assert.equal(JSON.stringify(body).includes('PRIVATE KEY'), false);
      assert.equal(body.apiKey, undefined);
    });

    await t.test('9. 429 quota handling & 10. 503 retry handling with backoff', async () => {
      let calls429 = 0;
      const client429 = {
        models: {
          async generateContent() {
            calls429 += 1;
            if (calls429 < 2) {
              const err = new Error('RESOURCE_EXHAUSTED: Quota exceeded');
              err.status = 429;
              throw err;
            }
            return {
              text: JSON.stringify({ category: 'ITR', classificationConfidence: 0.9 }),
              usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, totalTokenCount: 120 },
            };
          },
        },
      };
      const res429 = await analyzeDocumentWithVertexAi({
        buffer: Buffer.from('%PDF-1.4'),
        contentType: 'application/pdf',
        fileName: 'q.pdf',
        projectId: 'vishesh-project79',
        location: 'global',
        modelId: 'gemini-3.1-flash-lite',
        maxRetries: 2,
        retryBaseMs: 10,
        clientOverride: client429,
        bypassQueue: true,
      });
      assert.equal(calls429, 2);
      assert.equal(res429.retryCount, 1);

      let calls503 = 0;
      const client503 = {
        models: {
          async generateContent() {
            calls503 += 1;
            if (calls503 < 3) {
              const err = new Error('Service Unavailable');
              err.status = 503;
              throw err;
            }
            return {
              text: JSON.stringify({ category: 'GST_RETURN', classificationConfidence: 0.85 }),
              usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, totalTokenCount: 120 },
            };
          },
        },
      };
      const res503 = await analyzeDocumentWithVertexAi({
        buffer: Buffer.from('%PDF-1.4'),
        contentType: 'application/pdf',
        fileName: 's.pdf',
        projectId: 'vishesh-project79',
        location: 'global',
        modelId: 'gemini-3.1-flash-lite',
        maxRetries: 3,
        retryBaseMs: 10,
        clientOverride: client503,
        bypassQueue: true,
      });
      assert.equal(calls503, 3);
      assert.equal(res503.retryCount, 2);
    });

    await t.test('11. 404 model unavailable no-retry behavior', async () => {
      let calls404 = 0;
      const client404 = {
        models: {
          async generateContent() {
            calls404 += 1;
            const err = new Error('Model not found');
            err.status = 404;
            throw err;
          },
        },
      };
      await assert.rejects(
        () =>
          analyzeDocumentWithVertexAi({
            buffer: Buffer.from('%PDF-1.4'),
            contentType: 'application/pdf',
            fileName: 'missing.pdf',
            projectId: 'vishesh-project79',
            location: 'global',
            modelId: 'nonexistent-model',
            maxRetries: 3,
            retryBaseMs: 10,
            clientOverride: client404,
            bypassQueue: true,
          }),
        (err) => err.statusCode === 404 && err.errorCategory === 'MODEL_UNAVAILABLE'
      );
      assert.equal(calls404, 1);
    });

    await t.test('12. Global request queue & 13. Multi-firm shared quota', async () => {
      await resetGlobalVertexAiQueueForTests();
      let active = 0;
      let maxObserved = 0;

      const tasks = [1, 2, 3, 4].map((idx) =>
        enqueueVertexAiRequest({
          maxConcurrency: 1,
          requestsPerMinute: 60,
          task: async () => {
            active += 1;
            maxObserved = Math.max(maxObserved, active);
            await new Promise((r) => setTimeout(r, 20));
            active -= 1;
            return idx;
          },
        })
      );

      const results = await Promise.all(tasks);
      assert.deepEqual(results, [1, 2, 3, 4]);
      assert.equal(maxObserved, 1);
    });

    await t.test('14. Idempotent processing, pause/resume, 15. GCS firm ownership, 16. Approval required', async () => {
      const batchIdA = `TXB-VTXA-${ts}`;
      const batchIdB = `TXB-VTXB-${ts}`;
      createdBatchIds.push(batchIdA, batchIdB);

      await BulkUploadBatch.create({
        batchId: batchIdA,
        firmId: firmA._id,
        createdBy: adminA._id,
        totalFiles: 2,
        uploadedCount: 2,
        failedCount: 0,
        status: 'COMPLETED',
        items: [
          {
            itemKey: 'k1',
            originalFileName: docPdfA.fileName,
            sanitizedFileName: docPdfA.fileName,
            title: docPdfA.title,
            contentType: docPdfA.contentType,
            fileSize: docPdfA.fileSize,
            clientId: clientA._id,
            category: 'OTHER',
            financialYear: '2025-26',
            status: 'UPLOADED',
            documentId: docPdfA._id,
            documentCode: docPdfA.documentId,
          },
          {
            itemKey: 'k2',
            originalFileName: docImgA.fileName,
            sanitizedFileName: docImgA.fileName,
            title: docImgA.title,
            contentType: docImgA.contentType,
            fileSize: docImgA.fileSize,
            clientId: clientA._id,
            category: 'OTHER',
            financialYear: '2025-26',
            status: 'UPLOADED',
            documentId: docImgA._id,
            documentCode: docImgA.documentId,
          },
        ],
      });

      const mockStorage = {
        async downloadFileBuffer(storageKey, expectedFirmId) {
          assertStorageKeyBelongsToFirm(storageKey, expectedFirmId);
          return Buffer.from('%PDF-1.4 mock-content');
        },
      };

      let aiCallCount = 0;
      const mockGeminiClient = {
        models: {
          async generateContent() {
            aiCallCount += 1;
            return {
              text: JSON.stringify({
                documentType: 'ITR-V',
                category: 'ITR',
                extractedClientName: 'Ramesh Kulkarni',
                financialYear: '2025-26',
                assessmentYear: '2026-27',
                classificationConfidence: 0.95,
              }),
              usageMetadata: {
                promptTokenCount: 500,
                candidatesTokenCount: 100,
                totalTokenCount: 600,
              },
            };
          },
        },
      };

      const adminAUser = {
        id: adminA._id.toString(),
        firmId: firmA._id.toString(),
        name: adminA.name,
        role: 'ADMIN',
      };

      const job = await startBatchAiProcessing({
        user: adminAUser,
        batchId: batchIdA,
        runAsync: false,
        storage: mockStorage,
        geminiClient: mockGeminiClient,
      });
      assert.equal(job.status, 'COMPLETED');
      assert.equal(job.completedCount, 2);
      assert.equal(aiCallCount, 2);

      // 14. Idempotency: cannot re-start already completed batch
      await assert.rejects(
        () =>
          startBatchAiProcessing({
            user: adminAUser,
            batchId: batchIdA,
            runAsync: false,
            storage: mockStorage,
            geminiClient: mockGeminiClient,
          }),
        (err) => err.statusCode === 409
      );

      // 15. GCS firm ownership check rejects cross-firm storageKey
      assert.throws(
        () => assertStorageKeyBelongsToFirm(docPdfB.storageKey, firmA._id.toString()),
        (err) => err.statusCode === 403
      );

      // 16. Document remains at original category until CA Admin reviews & approves
      const beforeApprove = await Document.findById(docPdfA._id).lean();
      assert.equal(beforeApprove.category, 'OTHER');

      await reviewAiDocumentResult({
        user: adminAUser,
        documentId: docPdfA._id.toString(),
        payload: { decision: 'ACCEPTED_AI' },
      });

      const approval = await approveBatchAiResults({
        user: adminAUser,
        batchId: batchIdA,
      });
      assert.equal(approval.approvedCount, 2);

      const afterApprove = await Document.findById(docPdfA._id).lean();
      assert.equal(afterApprove.clientId.toString(), clientA._id.toString());
      assert.equal(afterApprove.category, 'ITR');

      // Verify pause/resume on a fresh job
      await BulkUploadBatch.create({
        batchId: batchIdB,
        firmId: firmB._id,
        createdBy: adminB._id,
        totalFiles: 1,
        uploadedCount: 1,
        failedCount: 0,
        status: 'COMPLETED',
        items: [
          {
            itemKey: 'kb1',
            originalFileName: docPdfB.fileName,
            sanitizedFileName: docPdfB.fileName,
            title: docPdfB.title,
            contentType: docPdfB.contentType,
            fileSize: docPdfB.fileSize,
            clientId: clientB._id,
            category: 'OTHER',
            financialYear: '2025-26',
            status: 'UPLOADED',
            documentId: docPdfB._id,
            documentCode: docPdfB.documentId,
          },
        ],
      });

      const pendingJob = await AiProcessingJob.create({
        jobId: `TXAI-PAUSE-${ts}`,
        batchId: batchIdB,
        firmId: firmB._id,
        createdBy: adminB._id,
        provider: 'VERTEX_AI',
        projectId: 'vishesh-project79',
        location: 'global',
        modelId: 'gemini-3.1-flash-lite',
        status: 'RUNNING',
        totalDocuments: 1,
        pendingCount: 1,
        items: [
          {
            documentId: docPdfB._id,
            documentCode: docPdfB.documentId,
            fileName: docPdfB.fileName,
            contentType: docPdfB.contentType,
            status: 'PENDING',
          },
        ],
      });

      const paused = await pauseAiJob({
        user: { id: adminB._id.toString(), firmId: firmB._id.toString(), role: 'ADMIN' },
        jobId: pendingJob.jobId,
      });
      assert.equal(paused.status, 'PAUSED');
      assert.equal(paused.isPaused, true);

      const resumed = await resumeAiJob({
        user: { id: adminB._id.toString(), firmId: firmB._id.toString(), role: 'ADMIN' },
        jobId: pendingJob.jobId,
        runAsync: false,
        storage: mockStorage,
        geminiClient: mockGeminiClient,
      });
      assert.equal(resumed.status, 'COMPLETED');
      assert.equal(resumed.isPaused, false);

      const overview = await getPlatformAiUsageOverview({ query: { firmId: firmA._id.toString() } });
      assert.ok(overview.costLabel.includes('Not Actual GCP Billing'));
      assert.ok(overview.summary.totalRequests >= 2);
    });
  } finally {
    await resetGlobalVertexAiQueueForTests();
    await AiProcessingJob.deleteMany({
      firmId: { $in: [firmA?._id, firmB?._id].filter(Boolean) },
    });
    await AiUsageRecord.deleteMany({
      firmId: { $in: [firmA?._id, firmB?._id].filter(Boolean) },
    });
    await BulkUploadBatch.deleteMany({ batchId: { $in: createdBatchIds } });
    await Document.deleteMany({
      _id: { $in: [docPdfA?._id, docImgA?._id, docPdfB?._id].filter(Boolean) },
    });
    await Client.deleteMany({
      _id: { $in: [clientA?._id, clientB?._id].filter(Boolean) },
    });
    await User.deleteMany({
      _id: { $in: [adminA?._id, adminB?._id].filter(Boolean) },
    });
    await Firm.deleteMany({
      _id: { $in: [firmA?._id, firmB?._id].filter(Boolean) },
    });
    await SuperAdmin.deleteMany({ _id: superAdmin?._id });
    await AiPlatformConfig.deleteMany({ configKey: 'GLOBAL_GEMINI_CONFIG' });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
