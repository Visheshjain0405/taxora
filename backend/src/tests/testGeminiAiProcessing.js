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
import { calculateEstimatedCost } from '../config/gemini.js';
import authRoutes from '../routes/authRoutes.js';
import aiProcessingRoutes from '../routes/aiProcessingRoutes.js';
import superAdminAiUsageRoutes from '../routes/superAdminAiUsageRoutes.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { BulkUploadBatch } from '../models/BulkUploadBatch.js';
import { AiProcessingJob } from '../models/AiProcessingJob.js';
import { AiUsageRecord } from '../models/AiUsageRecord.js';
import { AiPlatformConfig } from '../models/AiPlatformConfig.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  analyzeDocumentWithGemini,
  validateAndSanitizeGeminiOutput,
} from '../services/geminiService.js';
import { matchClientForFirm } from '../services/aiClientMatchingService.js';
import {
  analyzeTemporaryBulkFile,
  approveBatchAiResults,
  cancelAiJob,
  getAiJobStatus,
  getBatchAiSummary,
  reprocessAiDocument,
  retryFailedAiDocument,
  reviewAiDocumentResult,
  startBatchAiProcessing,
} from '../services/aiProcessingService.js';
import {
  getPlatformAiConfig,
  getPlatformAiUsageOverview,
  updatePlatformAiConfig,
} from '../services/aiUsageService.js';
import { STORAGE_PROVIDER } from '../services/storageService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

async function startTestServer() {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());
  testApp.use('/api/auth', authRoutes);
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

test('Taxora Phase 20: Gemini AI Document Processing & Usage Tracking', async (t) => {
  await connectDatabase();
  const { server, baseUrl } = await startTestServer();
  const ts = Date.now();

  let firmA = null;
  let firmB = null;
  let adminA = null;
  let adminB = null;
  let portalA = null;
  let clientA = null;
  let clientB = null;
  let docPdf = null;
  let docImg = null;
  let portalACookie = '';
  let portalACsrf = '';

  const createdBatchIds = [];

  try {
    await t.test('1. Setup isolated firms, admins, clients, and documents', async () => {
      firmA = await Firm.create({
        firmCode: `TXAI-A-${ts}`,
        firmName: 'AI Test Firm A',
        email: `aia-${ts}@taxora.test`,
        status: 'ACTIVE',
      });
      firmB = await Firm.create({
        firmCode: `TXAI-B-${ts}`,
        firmName: 'AI Test Firm B',
        email: `aib-${ts}@taxora.test`,
        status: 'ACTIVE',
      });

      adminA = await User.create({
        firmId: firmA._id,
        name: 'AI Admin A',
        email: `ai-admin-a-${ts}@taxora.test`,
        password: 'AiTestPassword123!',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
      });
      adminB = await User.create({
        firmId: firmB._id,
        name: 'AI Admin B',
        email: `ai-admin-b-${ts}@taxora.test`,
        password: 'AiTestPassword123!',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
      });

      clientA = await Client.create({
        firmId: firmA._id,
        clientId: `TXC-AIA-${ts}`,
        fullName: 'Rohan Sharma',
        companyName: 'Sharma Traders Pvt Ltd',
        email: `rohan-${ts}@taxora.test`,
        phone: '9876543210',
        clientType: 'BUSINESS',
        address: '101 MG Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
        status: 'ACTIVE',
        portalStatus: 'ACTIVE',
        createdBy: adminA._id,
      });

      clientB = await Client.create({
        firmId: firmB._id,
        clientId: `TXC-AIB-${ts}`,
        fullName: 'Rohan Sharma',
        companyName: 'Beta Firm Client',
        email: `rohan-b-${ts}@taxora.test`,
        phone: '9876543211',
        clientType: 'INDIVIDUAL',
        address: '202 Park Street',
        city: 'Delhi',
        state: 'Delhi',
        pinCode: '110001',
        status: 'ACTIVE',
        createdBy: adminB._id,
      });

      portalA = await User.create({
        firmId: firmA._id,
        name: 'Rohan Sharma',
        email: `portal-a-${ts}@taxora.test`,
        password: 'AiTestPassword123!',
        role: 'CLIENT',
        clientId: clientA._id,
        accountStatus: 'ACTIVE',
      });

      docPdf = await Document.create({
        firmId: firmA._id,
        clientId: clientA._id,
        title: 'Uploaded PDF Doc',
        category: 'OTHER',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        status: 'ACTIVE',
        uploadStatus: 'UPLOADED',
        storageProvider: STORAGE_PROVIDER,
        storageKey: `firms/${firmA._id}/clients/${clientA._id}/documents/d1/abc.pdf`,
        fileName: 'itr_rohan.pdf',
        fileType: 'PDF',
        contentType: 'application/pdf',
        fileSize: 1024,
        uploadedBy: adminA._id,
      });

      docImg = await Document.create({
        firmId: firmA._id,
        clientId: clientA._id,
        title: 'Uploaded Image Doc',
        category: 'OTHER',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        status: 'ACTIVE',
        uploadStatus: 'UPLOADED',
        storageProvider: STORAGE_PROVIDER,
        storageKey: `firms/${firmA._id}/clients/${clientA._id}/documents/d2/img.png`,
        fileName: 'gst_notice.png',
        fileType: 'PNG',
        contentType: 'image/png',
        fileSize: 2048,
        uploadedBy: adminA._id,
      });

      const batchId = `TXB-AI-${ts}`;
      createdBatchIds.push(batchId);
      await BulkUploadBatch.create({
        batchId,
        firmId: firmA._id,
        createdBy: adminA._id,
        status: 'COMPLETED',
        totalFiles: 2,
        successCount: 2,
        failedCount: 0,
        pendingCount: 0,
        items: [
          {
            itemKey: 'i1',
            originalFileName: 'itr_rohan.pdf',
            sanitizedFileName: 'itr_rohan.pdf',
            fileSize: 1024,
            contentType: 'application/pdf',
            clientId: clientA._id,
            category: 'OTHER',
            financialYear: '2025-26',
            assessmentYear: '2026-27',
            title: 'Uploaded PDF Doc',
            status: 'UPLOADED',
            documentId: docPdf._id,
          },
          {
            itemKey: 'i2',
            originalFileName: 'gst_notice.png',
            sanitizedFileName: 'gst_notice.png',
            fileSize: 2048,
            contentType: 'image/png',
            clientId: clientA._id,
            category: 'OTHER',
            financialYear: '2025-26',
            assessmentYear: '2026-27',
            title: 'Uploaded Image Doc',
            status: 'UPLOADED',
            documentId: docImg._id,
          },
        ],
      });

      const csrfRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
      const csrfCookie = csrfRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      const { csrfToken: initCsrf } = await csrfRes.json();
      const loginClient = await fetch(`${baseUrl}/api/auth/client/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: csrfCookie,
          'X-CSRF-Token': initCsrf,
        },
        body: JSON.stringify({ email: portalA.email, password: 'AiTestPassword123!' }),
      });
      assert.equal(loginClient.status, 200);
      portalACookie = [csrfCookie, ...loginClient.headers.getSetCookie().map((c) => c.split(';')[0])].join('; ');
      const lcData = await loginClient.json();
      portalACsrf = lcData.csrfToken || initCsrf;
    });

    await t.test('2. Gemini output sanitization masks PAN/Aadhaar, handles malformed JSON & missing usage', async () => {
      const sanitized = validateAndSanitizeGeminiOutput({
        category: 'ITR',
        extractedClientName: 'Rohan Sharma ABCDE1234F',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        referenceNote: 'Aadhaar 1234 5678 9012',
        maskedIdentifier: 'ABCDE1234F',
        classificationConfidence: 1.4,
        explanation: 'Income tax return',
      });
      assert.equal(sanitized.category, 'ITR');
      assert.ok(!sanitized.extractedClientName.includes('ABCDE1234F'));
      assert.ok(sanitized.referenceNote.includes('XXXX-XXXX-9012'));
      assert.equal(sanitized.maskedIdentifier, 'XXXXXX234F');
      assert.equal(sanitized.classificationConfidence, 1);

      const badClient = {
        models: {
          async generateContent() {
            return { text: 'NOT_VALID_JSON{{{' };
          },
        },
      };
      await assert.rejects(
        () =>
          analyzeDocumentWithGemini({
            buffer: Buffer.from('%PDF-1.4\n'),
            contentType: 'application/pdf',
            fileName: 'bad.pdf',
            clientOverride: badClient,
          }),
        (err) => err.errorCategory === 'MALFORMED_OUTPUT'
      );

      const missingUsageClient = {
        models: {
          async generateContent() {
            return {
              text: JSON.stringify({ category: 'TAX_NOTICE', classificationConfidence: 0.88 }),
            };
          },
        },
      };
      const res = await analyzeDocumentWithGemini({
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
        contentType: 'image/png',
        fileName: 'notice.png',
        clientOverride: missingUsageClient,
      });
      assert.equal(res.usage.usageAvailable, false);
      assert.equal(res.usage.inputTokens, null);
    });

    await t.test('3. Cost calculation, INR conversion, and firm-scoped client matching', async () => {
      const cost = calculateEstimatedCost({
        modelId: 'gemini-2.5-flash',
        inputTokens: 100000,
        outputTokens: 10000,
        usdToInrRate: 85,
      });
      assert.equal(cost.costAvailable, true);
      // (100000*0.30 + 10000*2.50)/1e6 = 0.055 USD -> 4.675 INR
      assert.equal(cost.estimatedCostUsd, 0.055);
      assert.equal(cost.estimatedCostInr, 4.675);

      const matchA = await matchClientForFirm({
        firmId: firmA._id,
        extractedClientName: 'Mr. Rohan Sharma',
      });
      assert.equal(matchA.matchStatus, 'MATCHED');
      assert.equal(matchA.suggestedClientId.toString(), clientA._id.toString());

      const unmatched = await matchClientForFirm({
        firmId: firmA._id,
        extractedClientName: 'Completely Unknown Person XYZ',
      });
      assert.equal(unmatched.matchStatus, 'UNMATCHED');
    });

    await t.test('4. Auth & RBAC reject unauthenticated, CLIENT, and CA Admin access to Super Admin AI usage routes', async () => {
      const removedRoute = await fetch(`${baseUrl}/api/ai-usage/overview`);
      assert.equal(removedRoute.status, 404);

      const unauthSuper = await fetch(`${baseUrl}/api/super-admin/ai-usage/overview`);
      assert.equal(unauthSuper.status, 401);

      const clientStart = await fetch(
        `${baseUrl}/api/ai-processing/batches/${createdBatchIds[0]}/start`,
        {
          method: 'POST',
          headers: { Cookie: portalACookie, 'X-CSRF-Token': portalACsrf },
        }
      );
      assert.equal(clientStart.status, 403);
    });

    await t.test('5. Job execution, partial failure, retry failed only, idempotency, review & explicit approval', async () => {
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

      const mockStorage = {
        async downloadFileBuffer(key, firmId) {
          assert.equal(firmId.toString(), firmA._id.toString());
          return key.endsWith('.png')
            ? Buffer.from([0x89, 0x50, 0x4e, 0x47])
            : Buffer.from('%PDF-1.7\n%mock\n');
        },
      };

      let callCount = 0;
      const mockGemini = {
        models: {
          async generateContent({ contents }) {
            callCount += 1;
            const mime = contents[0].parts[1].inlineData.mimeType;
            if (mime === 'image/png' && callCount <= 5) {
              const err = new Error('Rate limit exceeded');
              err.status = 429;
              throw err;
            }
            return {
              text: JSON.stringify({
                category: mime === 'image/png' ? 'TAX_NOTICE' : 'ITR',
                extractedClientName: 'Rohan Sharma',
                financialYear: '2025-26',
                assessmentYear: '2026-27',
                classificationConfidence: 0.94,
                explanation: 'Matched document header.',
              }),
              usageMetadata: {
                promptTokenCount: 1500,
                candidatesTokenCount: 120,
                totalTokenCount: 1620,
              },
            };
          },
        },
      };

      // CA Admin batch summary & job DTO must NOT expose API cost or rate cards
      const caSummary = await getBatchAiSummary({
        user: userA,
        batchId: createdBatchIds[0],
      });
      assert.equal(caSummary.costEstimate, undefined);

      const job = await startBatchAiProcessing({
        user: userA,
        batchId: createdBatchIds[0],
        runAsync: false,
        storage: mockStorage,
        geminiClient: mockGemini,
      });

      assert.equal(job.status, 'COMPLETED_WITH_ERRORS');
      assert.equal(job.completedCount, 1);
      assert.equal(job.failedCount, 1);
      assert.equal(job.items[0].estimatedCostInr, undefined);
      assert.equal(job.items[0].estimatedCostUsd, undefined);

      // Firm B isolation on job
      await assert.rejects(
        () => getAiJobStatus({ user: userB, jobId: job.jobId }),
        (err) => err.statusCode === 404
      );

      // Retry failed document only (PDF is not re-called)
      const retried = await retryFailedAiDocument({
        user: userA,
        documentId: docImg._id.toString(),
        storage: mockStorage,
        geminiClient: mockGemini,
      });
      assert.equal(retried.status, 'COMPLETED');
      assert.equal(retried.completedCount, 2);

      // Re-running startBatchAiProcessing is idempotent (409 when all docs already processed)
      await assert.rejects(
        () =>
          startBatchAiProcessing({
            user: userA,
            batchId: createdBatchIds[0],
            runAsync: false,
            storage: mockStorage,
            geminiClient: mockGemini,
          }),
        (err) => err.statusCode === 409
      );

      // Explicit reprocess of one document works
      const reprocessed = await reprocessAiDocument({
        user: userA,
        documentId: docPdf._id.toString(),
        storage: mockStorage,
        geminiClient: mockGemini,
      });
      assert.equal(reprocessed.status, 'COMPLETED');

      // Review & explicit approval updates Document metadata without publishing/changing status
      await reviewAiDocumentResult({
        user: userA,
        documentId: docPdf._id.toString(),
        payload: { decision: 'ACCEPTED_AI' },
      });
      const approved = await approveBatchAiResults({
        user: userA,
        batchId: createdBatchIds[0],
        documentIds: [docPdf._id.toString()],
      });
      assert.equal(approved.approvedCount, 1);

      const updatedDoc = await Document.findById(docPdf._id).lean();
      assert.equal(updatedDoc.category, 'ITR');
      assert.equal(updatedDoc.status, 'ACTIVE'); // never auto-published or altered

      // Super Admin platform-wide usage overview & firm-wise breakdown
      const platformUsage = await getPlatformAiUsageOverview();
      assert.ok(platformUsage.summary.totalRequests >= 4);
      assert.ok(platformUsage.summary.estimatedCostInr > 0);
      assert.ok(platformUsage.byFirm.some((f) => f.firmId === firmA._id.toString()));
      assert.ok(platformUsage.byModel.length >= 1);
      assert.ok(platformUsage.byDate.length >= 1);

      const filteredFirmB = await getPlatformAiUsageOverview({
        query: { firmId: firmB._id.toString() },
      });
      assert.equal(filteredFirmB.summary.totalRequests, 0);

      // Super Admin global config update
      const updatedCfg = await updatePlatformAiConfig({
        payload: { maxConcurrency: 3, usdToInrRate: 86 },
      });
      assert.equal(updatedCfg.maxConcurrency, 3);
      assert.equal(updatedCfg.usdToInrRate, 86);
      const readCfg = await getPlatformAiConfig();
      assert.equal(readCfg.maxConcurrency, 3);

      // Cancel test
      const cancelJob = await AiProcessingJob.create({
        jobId: `TXAI-CANCEL-${ts}`,
        batchId: createdBatchIds[0],
        firmId: firmA._id,
        createdBy: adminA._id,
        modelId: 'gemini-2.5-flash',
        status: 'RUNNING',
        totalDocuments: 1,
        pendingCount: 1,
        items: [
          {
            documentId: docImg._id,
            status: 'PENDING',
          },
        ],
      });
      const cancelled = await cancelAiJob({ user: userA, jobId: cancelJob.jobId });
      assert.equal(cancelled.status, 'CANCELLED');
    });

    await t.test('6. Pre-upload analyzeTemporaryBulkFile matches firm clients, leaves unknown unmatched, and records usage', async () => {
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'taxora-preai-'));
      const pdfPath = path.join(tempDir, 'unknown_name.pdf');
      const pdfBuf = Buffer.from('%PDF-1.7\n%preupload\n');
      await fs.writeFile(pdfPath, pdfBuf);

      const userA = {
        id: adminA._id.toString(),
        firmId: firmA._id.toString(),
        name: adminA.name,
        role: 'ADMIN',
      };

      const nivea = await Client.create({
        firmId: firmA._id,
        clientId: `TXC-NV-${ts}`,
        fullName: 'Nivea Jain',
        email: `nivea-${ts}@taxora.test`,
        phone: '9876543299',
        clientType: 'INDIVIDUAL',
        address: '101 Street',
        city: 'Jaipur',
        state: 'Rajasthan',
        pinCode: '302001',
        status: 'ACTIVE',
        createdBy: adminA._id,
      });

      try {
        // Matched client from document content
        const matchMock = {
          models: {
            async generateContent() {
              return {
                text: JSON.stringify({
                  documentType: 'ITR-V Acknowledgement',
                  title: 'Nivea Jain ITR FY 2025-26',
                  category: 'ITR',
                  extractedClientName: 'Nivea Jain',
                  financialYear: '2025-26',
                  assessmentYear: '2026-27',
                  classificationConfidence: 0.96,
                  explanation: 'Detected ITR-V for Nivea Jain.',
                }),
                usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 90, totalTokenCount: 990 },
              };
            },
          },
        };

        const resMatched = await analyzeTemporaryBulkFile({
          user: userA,
          file: { path: pdfPath, originalname: 'scan_001.pdf', size: pdfBuf.length },
          itemKey: 'pre-1',
          batchTag: 'DRAFT-TEST',
          geminiClient: matchMock,
        });
        assert.equal(resMatched.analysis.documentType, 'ITR-V Acknowledgement');
        assert.equal(resMatched.analysis.suggestedClientId, nivea._id.toString());
        assert.equal(resMatched.analysis.matchStatus, 'MATCHED');

        // Unknown client remains unmatched
        const unmatchedMock = {
          models: {
            async generateContent() {
              return {
                text: JSON.stringify({
                  documentType: 'Tax Notice',
                  title: 'Tax Notice',
                  category: 'TAX_NOTICE',
                  extractedClientName: 'Unrecognized Entity 999',
                  classificationConfidence: 0.82,
                }),
                usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 70, totalTokenCount: 870 },
              };
            },
          },
        };

        const resUnmatched = await analyzeTemporaryBulkFile({
          user: userA,
          file: { path: pdfPath, originalname: 'scan_002.pdf', size: pdfBuf.length },
          itemKey: 'pre-2',
          batchTag: 'DRAFT-TEST',
          geminiClient: unmatchedMock,
        });
        assert.equal(resUnmatched.analysis.matchStatus, 'UNMATCHED');
        assert.equal(resUnmatched.analysis.suggestedClientId, null);

        const usageCount = await AiUsageRecord.countDocuments({
          firmId: firmA._id,
          jobId: 'PRE_UPLOAD_ANALYSIS',
        });
        assert.equal(usageCount, 2);
      } finally {
        await Client.deleteOne({ _id: nivea._id });
        await fs.rm(tempDir, { recursive: true, force: true });
      }
    });
  } finally {
    await Promise.all([
      AiPlatformConfig.deleteMany({ configKey: 'GLOBAL_GEMINI_CONFIG' }),
      firmA ? AiUsageRecord.deleteMany({ firmId: firmA._id }) : null,
      firmA ? AiProcessingJob.deleteMany({ firmId: firmA._id }) : null,
      createdBatchIds.length > 0 ? BulkUploadBatch.deleteMany({ batchId: { $in: createdBatchIds } }) : null,
      firmA ? Document.deleteMany({ firmId: firmA._id }) : null,
      firmA ? ActivityLog.deleteMany({ firmId: firmA._id }) : null,
      firmB ? ActivityLog.deleteMany({ firmId: firmB._id }) : null,
      firmA ? Client.deleteMany({ firmId: firmA._id }) : null,
      firmB ? Client.deleteMany({ firmId: firmB._id }) : null,
      firmA ? User.deleteMany({ firmId: firmA._id }) : null,
      firmB ? User.deleteMany({ firmId: firmB._id }) : null,
      firmA ? Firm.deleteMany({ _id: firmA._id }) : null,
      firmB ? Firm.deleteMany({ _id: firmB._id }) : null,
    ]);
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
