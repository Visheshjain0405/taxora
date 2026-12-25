import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { DocumentRequest } from '../models/DocumentRequest.js';
import { DocumentRequestSubmission } from '../models/DocumentRequestSubmission.js';
import { Notification } from '../models/Notification.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  approveSubmission,
  cancelAdminDocumentRequest,
  createDocumentRequest,
  getAdminSubmissionAccess,
  rejectSubmission,
  submitRequestFile,
  syncOverdueRequests,
} from '../services/documentRequestService.js';
import { deleteDocumentFile } from '../services/documentService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

const BASE_URL = `http://localhost:${process.env.PORT || 5005}/api`;
const ORIGIN = 'http://localhost:5174';
const uniq = crypto.randomBytes(4).toString('hex');

function createMockTransport() {
  const sentMessages = [];
  return {
    sentMessages,
    async sendMail(mailOptions) {
      sentMessages.push(mailOptions);
      return { messageId: `<req-${sentMessages.length}@taxora.test>` };
    },
  };
}

function createMockStorage({ shouldFail = false } = {}) {
  let counter = 0;
  return {
    async uploadFile({ clientId, documentId, extension }) {
      if (shouldFail) {
        const err = new Error('Simulated B2 upload failure');
        err.statusCode = 502;
        throw err;
      }
      counter += 1;
      return {
        storageProvider: 'GOOGLE_CLOUD_STORAGE',
        storageKey: `mock-req/${clientId}/${documentId}/${counter}.${extension}`,
      };
    },
    async createDownloadUrl({ storageKey, fileName, contentType, disposition }) {
      return {
        downloadUrl: `https://signed.example.test/${encodeURIComponent(storageKey)}?disposition=${disposition}&file=${encodeURIComponent(fileName)}&ct=${encodeURIComponent(contentType)}`,
        expiresIn: 60,
      };
    },
    async deleteFile() {},
  };
}

function createSession() {
  let authCookie = '';
  let csrfCookie = '';
  let csrfToken = '';

  return {
    async request(urlPath, { method = 'GET', body } = {}) {
      const headers = {
        Origin: ORIGIN,
        'Content-Type': 'application/json',
      };
      const cookieParts = [];
      if (authCookie) cookieParts.push(authCookie);
      if (csrfCookie) cookieParts.push(csrfCookie);
      if (cookieParts.length) headers.Cookie = cookieParts.join('; ');
      if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

      const res = await fetch(`${BASE_URL}${urlPath}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      for (const header of res.headers.getSetCookie?.() || []) {
        const pair = header.split(';')[0];
        if (pair.startsWith('taxora_token=')) {
          authCookie = pair.split('=')[1] ? pair : '';
        }
        if (pair.startsWith('taxora_csrf=')) {
          csrfCookie = pair;
          csrfToken = decodeURIComponent(pair.split('=')[1]);
        }
      }

      const data = await res.json().catch(() => ({}));
      if (data.csrfToken) csrfToken = data.csrfToken;
      return { status: res.status, data };
    },
  };
}

test('Phase 12: Document Request & Client Submission Workflow', async (t) => {
  await connectDatabase();

  const adminUser = await User.findOne({ role: 'ADMIN', isDeleted: { $ne: true } }).lean();
  assert.ok(adminUser, 'Seeded ADMIN user must exist');

  const firmId = adminUser.firmId;
  const adminActor = {
    id: adminUser._id.toString(),
    firmId: firmId.toString(),
    name: adminUser.name,
    email: adminUser.email,
    role: 'ADMIN',
  };

  const clientPass = `ReqPass!${uniq}`;
  const clientAEmail = `reqa.${uniq}@taxoratest.in`;
  const clientBEmail = `reqb.${uniq}@taxoratest.in`;

  let clientA;
  let clientB;
  let userA;
  let userB;
  let reqMain;
  let reqCancel;
  let reqOverdueTest;
  const createdReqIds = [];

  const tmpPdf1 = path.join(os.tmpdir(), `taxora-req1-${uniq}.pdf`);
  const tmpPdf2 = path.join(os.tmpdir(), `taxora-req2-${uniq}.pdf`);
  const tmpSpoofExe = path.join(os.tmpdir(), `taxora-spoof-${uniq}.pdf`);
  const tmpOversized = path.join(os.tmpdir(), `taxora-big-${uniq}.pdf`);

  await fs.writeFile(tmpPdf1, '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n%v1');
  await fs.writeFile(tmpPdf2, '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n%v2-corrected');
  await fs.writeFile(tmpSpoofExe, Buffer.from([0x4d, 0x5a, 0x90, 0x00])); // MZ exe header
  await fs.writeFile(tmpOversized, Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(11 * 1024 * 1024)]));

  t.after(async () => {
    await Promise.all([
      fs.unlink(tmpPdf1).catch(() => {}),
      fs.unlink(tmpPdf2).catch(() => {}),
      fs.unlink(tmpSpoofExe).catch(() => {}),
      fs.unlink(tmpOversized).catch(() => {}),
    ]);
    const cIds = [clientA?._id, clientB?._id].filter(Boolean);
    const uIds = [userA?._id, userB?._id].filter(Boolean);
    if (createdReqIds.length) {
      await DocumentRequestSubmission.deleteMany({ requestId: { $in: createdReqIds } });
      await DocumentRequest.deleteMany({ _id: { $in: createdReqIds } });
    }
    if (cIds.length) {
      await Notification.deleteMany({ clientId: { $in: cIds } });
      await Document.deleteMany({ clientId: { $in: cIds } });
      await ActivityLog.deleteMany({ clientId: { $in: cIds } });
      await Client.deleteMany({ _id: { $in: cIds } });
    }
    if (uIds.length) {
      await User.deleteMany({ _id: { $in: uIds } });
    }
    await mongoose.disconnect();
  });

  await t.test('1. Setup two active portal clients', async () => {
    clientA = await Client.create({
      firmId,
      fullName: `Req Client A ${uniq}`,
      email: clientAEmail,
      phone: '9876543210',
      clientType: 'INDIVIDUAL',
      pan: 'ABCDE1234F',
      address: '101 Marine Lines',
      city: 'Mumbai',
      state: 'Maharashtra',
      pinCode: '400020',
      status: 'ACTIVE',
      createdBy: adminUser._id,
    });
    clientB = await Client.create({
      firmId,
      fullName: `Req Client B ${uniq}`,
      email: clientBEmail,
      phone: '9876543211',
      clientType: 'INDIVIDUAL',
      pan: 'BCDEF2345G',
      address: '202 Colaba',
      city: 'Mumbai',
      state: 'Maharashtra',
      pinCode: '400005',
      status: 'ACTIVE',
      createdBy: adminUser._id,
    });

    userA = await User.create({
      name: clientA.fullName,
      email: clientAEmail,
      password: clientPass,
      role: 'CLIENT',
      firmId,
      clientId: clientA._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    userB = await User.create({
      name: clientB.fullName,
      email: clientBEmail,
      password: clientPass,
      role: 'CLIENT',
      firmId,
      clientId: clientB._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
  });

  await t.test('2. Request creation validation & overdue handling', async () => {
    const transport = createMockTransport();
    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await assert.rejects(
      () =>
        createDocumentRequest({
          user: adminActor,
          payload: { clientId: 'bad-id', title: 'Form 16', category: 'FORM_16', dueDate: futureDate },
        }),
      /Invalid client ID/i
    );

    await assert.rejects(
      () =>
        createDocumentRequest({
          user: adminActor,
          payload: {
            clientId: clientA._id.toString(),
            title: 'Bad Category',
            category: 'INVALID_CAT',
            dueDate: futureDate,
          },
        }),
      /Invalid document category/i
    );

    await assert.rejects(
      () =>
        createDocumentRequest({
          user: adminActor,
          payload: {
            clientId: clientA._id.toString(),
            title: 'Bad Due Date',
            category: 'FORM_16',
            dueDate: 'not-a-date',
          },
        }),
      /valid due date/i
    );

    // Cross-firm client rejection
    const otherFirmAdmin = {
      ...adminActor,
      firmId: new mongoose.Types.ObjectId().toString(),
    };
    await assert.rejects(
      () =>
        createDocumentRequest({
          user: otherFirmAdmin,
          payload: {
            clientId: clientA._id.toString(),
            title: 'Cross Firm',
            category: 'FORM_16',
            dueDate: futureDate,
          },
        }),
      /Client not found/i
    );

    reqMain = await createDocumentRequest({
      user: adminActor,
      payload: {
        clientId: clientA._id.toString(),
        templateKey: 'FORM_16',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        dueDate: futureDate,
        priority: 'HIGH',
        allowMultipleFiles: false,
        allowedFileTypes: ['pdf'],
        maxFileSizeMB: 5,
      },
      emailTransport: transport,
    });
    createdReqIds.push(reqMain.id);
    assert.equal(reqMain.status, 'PENDING');
    assert.equal(reqMain.title, 'Form 16');
    assert.equal(transport.sentMessages.length, 1);

    // Cancelled request & Overdue sync check
    reqCancel = await createDocumentRequest({
      user: adminActor,
      payload: {
        clientId: clientA._id.toString(),
        title: 'Cancelled Test',
        category: 'OTHER',
        dueDate: futureDate,
      },
      emailTransport: transport,
    });
    createdReqIds.push(reqCancel.id);
    const cancelled = await cancelAdminDocumentRequest({
      user: adminActor,
      requestId: reqCancel.id,
    });
    assert.equal(cancelled.status, 'CANCELLED');

    const pastDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    reqOverdueTest = await createDocumentRequest({
      user: adminActor,
      payload: {
        clientId: clientA._id.toString(),
        title: 'Overdue Test',
        category: 'ITR',
        dueDate: pastDate,
      },
      emailTransport: transport,
    });
    createdReqIds.push(reqOverdueTest.id);
    await syncOverdueRequests({ firmId });
    const storedOverdue = await DocumentRequest.findById(reqOverdueTest.id).lean();
    assert.equal(storedOverdue.status, 'OVERDUE');

    // Cancelled request must remain CANCELLED even if dueDate is in the past
    await DocumentRequest.updateOne({ _id: reqCancel.id }, { $set: { dueDate: new Date(pastDate) } });
    await syncOverdueRequests({ firmId });
    const storedCancel = await DocumentRequest.findById(reqCancel.id).lean();
    assert.equal(storedCancel.status, 'CANCELLED');
  });

  await t.test('3. Client submission validation, B2 failure, isolation & idempotency', async () => {
    const clientActorA = {
      id: userA._id.toString(),
      firmId: firmId.toString(),
      clientId: clientA._id.toString(),
      name: userA.name,
      email: userA.email,
      role: 'CLIENT',
    };
    const clientActorB = {
      id: userB._id.toString(),
      firmId: firmId.toString(),
      clientId: clientB._id.toString(),
      name: userB.name,
      email: userB.email,
      role: 'CLIENT',
    };

    const mockStorage = createMockStorage();
    const failStorage = createMockStorage({ shouldFail: true });
    const transport = createMockTransport();

    const pdf1Stat = await fs.stat(tmpPdf1);
    const bigStat = await fs.stat(tmpOversized);
    const spoofStat = await fs.stat(tmpSpoofExe);

    // Client B cannot submit to Client A's request
    await assert.rejects(
      () =>
        submitRequestFile({
          user: clientActorB,
          requestId: reqMain.id,
          file: { path: tmpPdf1, originalname: 'form16.pdf', size: pdf1Stat.size },
          storage: mockStorage,
        }),
      /Document request not found/i
    );

    // Client cannot submit to cancelled request
    await assert.rejects(
      () =>
        submitRequestFile({
          user: clientActorA,
          requestId: reqCancel.id,
          file: { path: tmpPdf1, originalname: 'form16.pdf', size: pdf1Stat.size },
          storage: mockStorage,
        }),
      /cancelled/i
    );

    // Reject oversized file
    await assert.rejects(
      () =>
        submitRequestFile({
          user: clientActorA,
          requestId: reqMain.id,
          file: { path: tmpOversized, originalname: 'big.pdf', size: bigStat.size },
          storage: mockStorage,
        }),
      /exceeds maximum/i
    );

    // Reject spoofed EXE disguised as PDF
    await assert.rejects(
      () =>
        submitRequestFile({
          user: clientActorA,
          requestId: reqMain.id,
          file: { path: tmpSpoofExe, originalname: 'evil.pdf', size: spoofStat.size },
          storage: mockStorage,
        }),
      /does not match its extension/i
    );

    // B2 upload failure does NOT create submission
    await assert.rejects(
      () =>
        submitRequestFile({
          user: clientActorA,
          requestId: reqMain.id,
          file: { path: tmpPdf1, originalname: 'form16.pdf', size: pdf1Stat.size },
          storage: failStorage,
        }),
      /Simulated B2 upload failure/i
    );
    const countAfterFail = await DocumentRequestSubmission.countDocuments({ requestId: reqMain.id });
    assert.equal(countAfterFail, 0);

    // Valid submission succeeds
    const subRes = await submitRequestFile({
      user: clientActorA,
      requestId: reqMain.id,
      file: { path: tmpPdf1, originalname: 'form16_partA.pdf', size: pdf1Stat.size },
      storage: mockStorage,
      emailTransport: transport,
    });
    assert.equal(subRes.submission.status, 'SUBMITTED');
    assert.equal(subRes.request.status, 'SUBMITTED');

    // Retried identical submission is deduplicated
    const retryRes = await submitRequestFile({
      user: clientActorA,
      requestId: reqMain.id,
      file: { path: tmpPdf1, originalname: 'form16_partA.pdf', size: pdf1Stat.size },
      storage: mockStorage,
    });
    assert.equal(retryRes.deduplicated, true);

    // Multiple file restriction (allowMultipleFiles: false) rejects a different file while active
    const pdf2Stat = await fs.stat(tmpPdf2);
    await assert.rejects(
      () =>
        submitRequestFile({
          user: clientActorA,
          requestId: reqMain.id,
          file: { path: tmpPdf2, originalname: 'form16_other.pdf', size: pdf2Stat.size },
          storage: mockStorage,
        }),
      /already been submitted/i
    );

    // Unapproved submission must NOT be in client Document library
    const docsBeforeApproval = await Document.countDocuments({ clientId: clientA._id });
    assert.equal(docsBeforeApproval, 0);
  });

  await t.test('4. CA preview, reject (mandatory reason), resubmission, and approve -> client Document library', async () => {
    const clientActorA = {
      id: userA._id.toString(),
      firmId: firmId.toString(),
      clientId: clientA._id.toString(),
      name: userA.name,
      email: userA.email,
      role: 'CLIENT',
    };
    const mockStorage = createMockStorage();
    const transport = createMockTransport();

    const subs = await DocumentRequestSubmission.find({ requestId: reqMain.id }).lean();
    assert.equal(subs.length, 1);
    const firstSubId = subs[0]._id.toString();

    // Admin previews submission
    const preview = await getAdminSubmissionAccess({
      user: adminActor,
      requestId: reqMain.id,
      submissionId: firstSubId,
      disposition: 'inline',
      storage: mockStorage,
    });
    assert.ok(preview.url.includes('disposition=inline'));

    // Reject without reason fails
    await assert.rejects(
      () =>
        rejectSubmission({
          user: adminActor,
          requestId: reqMain.id,
          submissionId: firstSubId,
          reason: '',
        }),
      /Rejection reason is required/i
    );

    // Reject with valid reason
    const rejRes = await rejectSubmission({
      user: adminActor,
      requestId: reqMain.id,
      submissionId: firstSubId,
      reason: 'Part B is missing from Form 16.',
      emailTransport: transport,
    });
    assert.equal(rejRes.submission.status, 'REJECTED');
    assert.equal(rejRes.request.status, 'REVISION_REQUESTED');

    // Client uploads corrected file -> first becomes SUPERSEDED
    const pdf2Stat = await fs.stat(tmpPdf2);
    const resubRes = await submitRequestFile({
      user: clientActorA,
      requestId: reqMain.id,
      file: { path: tmpPdf2, originalname: 'form16_complete.pdf', size: pdf2Stat.size },
      storage: mockStorage,
      emailTransport: transport,
    });
    assert.equal(resubRes.submission.status, 'SUBMITTED');
    const firstAfterResub = await DocumentRequestSubmission.findById(firstSubId).lean();
    assert.equal(firstAfterResub.status, 'SUPERSEDED');

    // Admin approves corrected submission concurrently -> creates EXACTLY ONE finalized Document
    const [appRes1, appRes2] = await Promise.all([
      approveSubmission({
        user: adminActor,
        requestId: reqMain.id,
        submissionId: resubRes.submission.id,
        emailTransport: transport,
      }),
      approveSubmission({
        user: adminActor,
        requestId: reqMain.id,
        submissionId: resubRes.submission.id,
        emailTransport: transport,
      }),
    ]);
    const appRes = appRes1.documentId ? appRes1 : appRes2;
    assert.equal(appRes.submission.status, 'APPROVED');
    assert.equal(appRes.request.status, 'APPROVED');
    assert.ok(appRes.documentId);

    const docsCountAfterApprove = await Document.countDocuments({ clientId: clientA._id });
    assert.equal(docsCountAfterApprove, 1);

    const finalizedDoc = await Document.findById(appRes.documentId).select('+storageKey').lean();
    assert.ok(finalizedDoc);
    assert.equal(finalizedDoc.status, 'ACTIVE');
    assert.equal(finalizedDoc.uploadStatus, 'UPLOADED');
    assert.equal(finalizedDoc.clientId.toString(), clientA._id.toString());
    assert.equal(finalizedDoc.firmId.toString(), firmId.toString());
    assert.equal(finalizedDoc.checksum, resubRes.submission.checksum || finalizedDoc.checksum);

    // Deleting file on the approved Document must NOT delete shared B2 object while submission references it
    let deletedKeys = [];
    const trackingStorage = {
      async deleteFile(key) {
        deletedKeys.push(key);
      },
    };
    await deleteDocumentFile({
      user: adminActor,
      id: finalizedDoc._id.toString(),
      storage: trackingStorage,
    });
    assert.equal(deletedKeys.length, 0, 'Shared B2 storageKey must not be deleted while submission references it');

    // Verify activity logs recorded
    const logCount = await ActivityLog.countDocuments({
      requestId: reqMain.id,
      actionType: {
        $in: [
          'DOCUMENT_REQUEST_CREATED',
          'DOCUMENT_REQUEST_SUBMITTED',
          'DOCUMENT_SUBMISSION_REJECTED',
          'DOCUMENT_REVISION_REQUESTED',
          'DOCUMENT_SUBMISSION_APPROVED',
        ],
      },
    });
    assert.ok(logCount >= 5);
  });

  await t.test('5. HTTP endpoints enforce ADMIN & CLIENT roles and firm isolation', async () => {
    const pub = createSession();
    assert.equal((await pub.request('/document-requests')).status, 401);
    assert.equal((await pub.request('/client-portal/document-requests')).status, 401);

    const clientSessionB = createSession();
    await clientSessionB.request('/auth/csrf-token');
    const loginB = await clientSessionB.request('/auth/client/login', {
      method: 'POST',
      body: { email: clientBEmail, password: clientPass },
    });
    assert.equal(loginB.status, 200);

    // Client cannot access admin document-requests endpoints
    assert.equal((await clientSessionB.request('/document-requests')).status, 403);
    assert.equal((await clientSessionB.request('/document-requests', { method: 'POST', body: {} })).status, 403);

    // Client B cannot view Client A's request
    assert.equal((await clientSessionB.request(`/client-portal/document-requests/${reqMain.id}`)).status, 404);

    // Admin can list requests & templates
    const adminSession = createSession();
    await adminSession.request('/auth/csrf-token');
    const loginA = await adminSession.request('/auth/login', {
      method: 'POST',
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(loginA.status, 200);

    const templatesRes = await adminSession.request('/document-requests/templates');
    assert.equal(templatesRes.status, 200);
    assert.ok(templatesRes.data.groups.length >= 6);

    const listRes = await adminSession.request('/document-requests?page=1&limit=5');
    assert.equal(listRes.status, 200);
    assert.ok(Array.isArray(listRes.data.requests));
    assert.ok(listRes.data.summary);
  });
});
