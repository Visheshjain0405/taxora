import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { BulkUploadBatch } from '../models/BulkUploadBatch.js';
import { AiProcessingJob } from '../models/AiProcessingJob.js';
import { AiUsageRecord } from '../models/AiUsageRecord.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  approveBatchAiResults,
  reviewAiDocumentResult,
  startBatchAiProcessing,
} from '../services/aiProcessingService.js';
import { resetGlobalVertexAiQueueForTests } from '../services/vertexAiQueueService.js';
import { STORAGE_PROVIDER } from '../services/storageService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

test('Taxora Phase 20.2: Synthetic Document Processing Workflow (ITR, Form 16, Bank Statement, Salary Slip)', async (t) => {
  await connectDatabase();
  await resetGlobalVertexAiQueueForTests();
  const ts = Date.now();

  let firm = null;
  let admin = null;
  let clientA = null;
  let clientB = null;
  const docs = [];
  const batchId = `TXB-SYNTH-${ts}`;

  try {
    await t.test('1. Setup firm, clients, and 4 synthetic documents', async () => {
      firm = await Firm.create({
        firmCode: `SYNTH-${ts}`,
        firmName: 'Synthetic Test CA Firm',
        email: `synth-${ts}@taxora.test`,
        status: 'ACTIVE',
      });

      admin = await User.create({
        firmId: firm._id,
        name: 'Synthetic CA Admin',
        email: `synth-admin-${ts}@taxora.test`,
        password: 'SynthPassword123!',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
      });

      clientA = await Client.create({
        firmId: firm._id,
        clientId: `TXC-SYNA-${ts}`,
        fullName: 'Aarav Mehta',
        email: `aarav-${ts}@taxora.test`,
        phone: '9876500001',
        clientType: 'INDIVIDUAL',
        address: '10 Test Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
        status: 'ACTIVE',
        createdBy: admin._id,
      });

      clientB = await Client.create({
        firmId: firm._id,
        clientId: `TXC-SYNB-${ts}`,
        fullName: 'Meera Nair',
        email: `meera-${ts}@taxora.test`,
        phone: '9876500002',
        clientType: 'INDIVIDUAL',
        address: '20 Test Road',
        city: 'Pune',
        state: 'Maharashtra',
        pinCode: '411001',
        status: 'ACTIVE',
        createdBy: admin._id,
      });

      const syntheticSpecs = [
        { fileName: 'itr-acknowledgement-aarav.pdf', contentType: 'application/pdf', title: 'Synthetic ITR Ack' },
        { fileName: 'form16-meera.pdf', contentType: 'application/pdf', title: 'Synthetic Form 16' },
        { fileName: 'bank-statement-aarav.pdf', contentType: 'application/pdf', title: 'Synthetic Bank Stmt' },
        { fileName: 'salary-slip-unknown.png', contentType: 'image/png', title: 'Synthetic Salary Slip' },
      ];

      for (let i = 0; i < syntheticSpecs.length; i += 1) {
        const spec = syntheticSpecs[i];
        const doc = await Document.create({
          firmId: firm._id,
          documentId: `TXD-SYN-${ts}-${i + 1}`,
          clientId: clientA._id,
          title: spec.title,
          category: 'OTHER',
          financialYear: '2025-26',
          fileName: spec.fileName,
          fileSize: 1024,
          contentType: spec.contentType,
          storageProvider: STORAGE_PROVIDER,
          storageKey: `firms/${firm._id}/documents/${spec.fileName}`,
          uploadStatus: 'UPLOADED',
          status: 'ACTIVE',
          uploadedBy: admin._id,
        });
        docs.push(doc);
      }

      await BulkUploadBatch.create({
        batchId,
        firmId: firm._id,
        createdBy: admin._id,
        totalFiles: docs.length,
        uploadedCount: docs.length,
        failedCount: 0,
        status: 'COMPLETED',
        items: docs.map((d, idx) => ({
          itemKey: `synth-${idx}`,
          originalFileName: d.fileName,
          sanitizedFileName: d.fileName,
          title: d.title,
          contentType: d.contentType,
          fileSize: d.fileSize,
          clientId: clientA._id,
          category: 'OTHER',
          financialYear: '2025-26',
          status: 'UPLOADED',
          documentId: d._id,
          documentCode: d.documentId,
        })),
      });
    });

    await t.test('2. Classify synthetic docs, match clients, handle unmatched, review & require explicit approval', async () => {
      const mockStorage = {
        async downloadFileBuffer(storageKey) {
          return Buffer.from(`%PDF-1.4 synthetic ${storageKey}`);
        },
      };

      const responseByHint = {
        'itr-acknowledgement-aarav.pdf': {
          documentType: 'ITR-V Acknowledgement',
          title: 'Aarav Mehta ITR-V FY 2025-26',
          category: 'ITR',
          extractedClientName: 'Aarav Mehta',
          financialYear: '2025-26',
          assessmentYear: '2026-27',
          classificationConfidence: 0.96,
          explanation: 'Identified ITR-V acknowledgement for AY 2026-27.',
        },
        'form16-meera.pdf': {
          documentType: 'Form 16',
          title: 'Meera Nair Form 16 FY 2025-26',
          category: 'FORM_16',
          extractedClientName: 'Meera Nair',
          financialYear: '2025-26',
          assessmentYear: '2026-27',
          classificationConfidence: 0.94,
          explanation: 'Identified Form 16 TDS certificate.',
        },
        'bank-statement-aarav.pdf': {
          documentType: 'Bank Statement',
          title: 'Aarav Mehta Bank Statement FY 2025-26',
          category: 'FINANCIAL_STATEMENT',
          extractedClientName: 'Aarav Mehta',
          financialYear: '2025-26',
          assessmentYear: '2026-27',
          classificationConfidence: 0.89,
          explanation: 'Identified annual bank statement.',
        },
        'salary-slip-unknown.png': {
          documentType: 'Salary Slip',
          title: 'Unmatched Employee Salary Slip',
          category: 'OTHER',
          extractedClientName: 'Unknown Person XYZ',
          financialYear: '2025-26',
          assessmentYear: '2026-27',
          classificationConfidence: 0.82,
          explanation: 'Identified monthly salary slip; client not in directory.',
        },
      };

      const mockClient = {
        models: {
          async generateContent({ contents }) {
            const promptText = contents[0].parts[0].text;
            const matchedKey = Object.keys(responseByHint).find((k) => promptText.includes(k));
            const payload = responseByHint[matchedKey];
            return {
              text: JSON.stringify(payload),
              usageMetadata: {
                promptTokenCount: 600,
                candidatesTokenCount: 140,
                totalTokenCount: 740,
              },
            };
          },
        },
      };

      const adminUser = {
        id: admin._id.toString(),
        firmId: firm._id.toString(),
        name: admin.name,
        role: 'ADMIN',
      };

      const job = await startBatchAiProcessing({
        user: adminUser,
        batchId,
        runAsync: false,
        storage: mockStorage,
        geminiClient: mockClient,
      });

      assert.equal(job.status, 'COMPLETED');
      assert.equal(job.completedCount, 4);

      const itrItem = job.items.find((it) => it.documentId === docs[0]._id.toString());
      const form16Item = job.items.find((it) => it.documentId === docs[1]._id.toString());
      const bankItem = job.items.find((it) => it.documentId === docs[2]._id.toString());
      const salaryItem = job.items.find((it) => it.documentId === docs[3]._id.toString());

      assert.equal(itrItem.extracted.category, 'ITR');
      assert.equal(itrItem.extracted.financialYear, '2025-26');
      assert.equal(itrItem.extracted.assessmentYear, '2026-27');
      assert.equal(itrItem.clientMatch.matchStatus, 'MATCHED');
      assert.equal(itrItem.clientMatch.suggestedClientId, clientA._id.toString());

      assert.equal(form16Item.extracted.category, 'FORM_16');
      assert.equal(form16Item.clientMatch.matchStatus, 'MATCHED');
      assert.equal(form16Item.clientMatch.suggestedClientId, clientB._id.toString());

      assert.equal(bankItem.extracted.category, 'FINANCIAL_STATEMENT');
      assert.equal(salaryItem.clientMatch.matchStatus, 'UNMATCHED');

      // Documents must NOT be auto-updated before CA Admin review & approval
      const preApprovalDoc = await Document.findById(docs[0]._id).lean();
      assert.equal(preApprovalDoc.category, 'OTHER');

      // Review & correct Form 16 + Accept ITR
      await reviewAiDocumentResult({
        user: adminUser,
        documentId: docs[0]._id.toString(),
        payload: { decision: 'ACCEPTED_AI' },
      });
      await reviewAiDocumentResult({
        user: adminUser,
        documentId: docs[1]._id.toString(),
        payload: {
          decision: 'CUSTOM',
          finalClientId: clientB._id.toString(),
          finalCategory: 'FORM_16',
          finalFinancialYear: '2025-26',
          finalAssessmentYear: '2026-27',
        },
      });

      const approved = await approveBatchAiResults({
        user: adminUser,
        batchId,
        documentIds: [docs[0]._id.toString(), docs[1]._id.toString()],
      });
      assert.equal(approved.approvedCount, 2);

      const postItr = await Document.findById(docs[0]._id).lean();
      const postForm16 = await Document.findById(docs[1]._id).lean();
      assert.equal(postItr.category, 'ITR');
      assert.equal(postForm16.category, 'FORM_16');
      assert.equal(postForm16.clientId.toString(), clientB._id.toString());
    });
  } finally {
    await resetGlobalVertexAiQueueForTests();
    await ActivityLog.deleteMany({ firmId: firm?._id });
    await AiProcessingJob.deleteMany({ firmId: firm?._id });
    await AiUsageRecord.deleteMany({ firmId: firm?._id });
    await BulkUploadBatch.deleteMany({ batchId });
    await Document.deleteMany({ firmId: firm?._id });
    await Client.deleteMany({ firmId: firm?._id });
    await User.deleteMany({ firmId: firm?._id });
    await Firm.deleteMany({ _id: firm?._id });
    await mongoose.disconnect();
  }
});
