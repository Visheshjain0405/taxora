import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { DocumentRequest } from '../models/DocumentRequest.js';
import { DocumentRequestSubmission } from '../models/DocumentRequestSubmission.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import superAdminAnalyticsRoutes from '../routes/superAdminAnalyticsRoutes.js';
import { signAuthToken } from '../utils/jwt.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/super-admin/analytics', superAdminAnalyticsRoutes);
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });
  return app;
}

async function apiGet(baseUrl, path, cookie) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('Phase 14.7: Firm Usage Analytics (Read-Only)', async (t) => {
  await connectDatabase();

  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const createdFirmIds = [];
  const createdUserIds = [];
  const createdClientIds = [];
  const createdDocIds = [];
  const createdReqIds = [];
  const createdSubIds = [];
  const createdLogIds = [];
  let superAdminDoc = null;

  const app = createTestApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    superAdminDoc = await SuperAdmin.create({
      name: `Analytics SA ${suffix}`,
      email: `ana-sa-${suffix.toLowerCase()}@taxora.test`,
      password: '$2a$10$testhashplaceholderfortestsuiteonly000000000000000',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });
    const superCookie = `taxora_super_admin_token=${signAuthToken({
      superAdminId: superAdminDoc._id.toString(),
      role: 'SUPER_ADMIN',
      scope: 'SUPER_ADMIN',
    })}`;

    const firmActive = await Firm.create({
      firmCode: `ANA1-${suffix}`,
      firmName: `Analytics Active Firm ${suffix}`,
      email: `ana1-${suffix.toLowerCase()}@taxora.test`,
      status: 'ACTIVE',
    });
    const firmEmpty = await Firm.create({
      firmCode: `ANA2-${suffix}`,
      firmName: `Analytics Empty Firm ${suffix}`,
      email: `ana2-${suffix.toLowerCase()}@taxora.test`,
      status: 'SUSPENDED',
    });
    createdFirmIds.push(firmActive._id, firmEmpty._id);

    const caAdmin = await User.create({
      name: `Analytics Admin ${suffix}`,
      email: `ana-admin-${suffix.toLowerCase()}@taxora.test`,
      password: '$2a$10$testhashplaceholderfortestsuiteonly000000000000000',
      role: 'ADMIN',
      firmId: firmActive._id,
      status: 'ACTIVE',
    });
    createdUserIds.push(caAdmin._id);

    const adminCookie = `taxora_token=${signAuthToken({
      userId: caAdmin._id.toString(),
      role: 'ADMIN',
    })}`;

    const now = new Date();
    const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);

    const client1 = await Client.create({
      firmId: firmActive._id,
      fullName: `Client One ${suffix}`,
      email: `c1-${suffix.toLowerCase()}@taxora.test`,
      phone: '9876543210',
      clientType: 'INDIVIDUAL',
      address: '101 MG Road',
      city: 'Mumbai',
      state: 'Maharashtra',
      pinCode: '400001',
      createdBy: caAdmin._id,
      createdAt: fortyDaysAgo,
    });
    createdClientIds.push(client1._id);

    // Recent uploaded doc with size, older uploaded doc with null fileSize, and FAILED doc (excluded from storage)
    const docRecent = await Document.create({
      firmId: firmActive._id,
      clientId: client1._id,
      title: `Recent ITR ${suffix}`,
      category: 'ITR',
      financialYear: '2025-26',
      uploadStatus: 'UPLOADED',
      fileSize: 2048,
      uploadedAt: now,
      uploadedBy: caAdmin._id,
    });
    const docOldNullSize = await Document.create({
      firmId: firmActive._id,
      clientId: client1._id,
      title: `Older GST ${suffix}`,
      category: 'GST_RETURN',
      financialYear: '2025-26',
      uploadStatus: 'UPLOADED',
      fileSize: null,
      uploadedAt: fortyDaysAgo,
      createdAt: fortyDaysAgo,
      uploadedBy: caAdmin._id,
    });
    const docFailed = await Document.create({
      firmId: firmActive._id,
      clientId: client1._id,
      title: `Failed Upload ${suffix}`,
      category: 'OTHER',
      uploadStatus: 'FAILED',
      fileSize: 999999,
      uploadedBy: caAdmin._id,
    });
    const docNegativeSize = await Document.create({
      firmId: firmActive._id,
      clientId: client1._id,
      title: `Negative Size ${suffix}`,
      category: 'OTHER',
      uploadStatus: 'UPLOADED',
      fileSize: -500,
      uploadedBy: caAdmin._id,
    });
    // Orphaned document with nonexistent firmId
    const orphanFirmId = new mongoose.Types.ObjectId();
    const docOrphan = await Document.create({
      firmId: orphanFirmId,
      clientId: client1._id,
      title: `Orphan Doc ${suffix}`,
      category: 'OTHER',
      uploadStatus: 'UPLOADED',
      fileSize: 512,
      uploadedBy: caAdmin._id,
    });
    createdDocIds.push(
      docRecent._id,
      docOldNullSize._id,
      docFailed._id,
      docNegativeSize._id,
      docOrphan._id
    );

    const reqPending = await DocumentRequest.create({
      firmId: firmActive._id,
      clientId: client1._id,
      requestedBy: caAdmin._id,
      title: `Pending Req ${suffix}`,
      category: 'ITR',
      dueDate: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
      status: 'PENDING',
    });
    const reqApproved = await DocumentRequest.create({
      firmId: firmActive._id,
      clientId: client1._id,
      requestedBy: caAdmin._id,
      title: `Approved Req ${suffix}`,
      category: 'GST_RETURN',
      dueDate: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
      status: 'APPROVED',
      approvedAt: now,
      completedAt: now,
    });
    const reqOverdue = await DocumentRequest.create({
      firmId: firmActive._id,
      clientId: client1._id,
      requestedBy: caAdmin._id,
      title: `Overdue Req ${suffix}`,
      category: 'FORM_16',
      dueDate: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      status: 'OVERDUE',
    });
    createdReqIds.push(reqPending._id, reqApproved._id, reqOverdue._id);

    const subApproved = await DocumentRequestSubmission.create({
      requestId: reqApproved._id,
      firmId: firmActive._id,
      clientId: client1._id,
      submittedBy: caAdmin._id,
      originalFileName: 'itr.pdf',
      sanitizedFileName: 'itr.pdf',
      fileType: 'pdf',
      contentType: 'application/pdf',
      fileSize: 1024,
      checksum: 'abc123',
      storageKey: 'our-circle/test/sub1.pdf',
      status: 'APPROVED',
    });
    const subRejected = await DocumentRequestSubmission.create({
      requestId: reqPending._id,
      firmId: firmActive._id,
      clientId: client1._id,
      submittedBy: caAdmin._id,
      originalFileName: 'bad.pdf',
      sanitizedFileName: 'bad.pdf',
      fileType: 'pdf',
      contentType: 'application/pdf',
      fileSize: 1024,
      checksum: 'def456',
      storageKey: 'our-circle/test/sub2.pdf',
      status: 'REJECTED',
      rejectionReason: 'Blurry scan',
    });
    createdSubIds.push(subApproved._id, subRejected._id);

    const firmLog = await ActivityLog.create({
      scope: 'FIRM',
      firmId: firmActive._id,
      userId: caAdmin._id,
      userName: caAdmin.name,
      userEmail: caAdmin.email,
      userRole: 'ADMIN',
      action: 'Uploaded document',
      actionType: 'UPLOAD_DOCUMENT_FILE',
    });
    createdLogIds.push(firmLog._id);

    await t.test('1. Rejects unauthenticated and CA Admin access', async () => {
      const unauth = await apiGet(baseUrl, '/api/super-admin/analytics/overview');
      assert.equal(unauth.status, 401);

      const caRes = await apiGet(baseUrl, '/api/super-admin/analytics/firms', adminCookie);
      assert.equal(caRes.status, 401);
    });

    await t.test('2. Returns accurate all-time overview vs period totals', async () => {
      const res7d = await apiGet(
        baseUrl,
        '/api/super-admin/analytics/overview?preset=7d',
        superCookie
      );
      assert.equal(res7d.status, 200);
      assert.ok(res7d.data.allTimeTotals.totalFirms >= 2);
      assert.ok(res7d.data.allTimeTotals.activeFirms >= 1);
      assert.ok(res7d.data.allTimeTotals.inactiveFirms >= 1);
      assert.ok(res7d.data.allTimeTotals.totalDocuments >= 2);
      assert.ok(res7d.data.allTimeTotals.totalStoredBytes >= 2048);
      assert.equal(res7d.data.allTimeTotals.measurementSource, 'DATABASE_METADATA');
      assert.ok(res7d.data.periodTotals.documentsUploaded >= 1);

      const resAll = await apiGet(
        baseUrl,
        '/api/super-admin/analytics/overview?preset=all',
        superCookie
      );
      assert.equal(resAll.status, 200);
      assert.equal(
        resAll.data.allTimeTotals.totalDocuments,
        res7d.data.allTimeTotals.totalDocuments
      );
      assert.ok(
        resAll.data.periodTotals.documentsUploaded >= res7d.data.periodTotals.documentsUploaded
      );
    });

    await t.test('3. Aggregates firm-wise usage, supports search/filter/pagination, and handles empty & orphaned data', async () => {
      const listRes = await apiGet(
        baseUrl,
        `/api/super-admin/analytics/firms?search=${encodeURIComponent(suffix)}&page=1&limit=10`,
        superCookie
      );
      assert.equal(listRes.status, 200);
      assert.equal(listRes.data.firms.length, 2);

      const activeRow = listRes.data.firms.find((f) => f.firmCode === firmActive.firmCode);
      const emptyRow = listRes.data.firms.find((f) => f.firmCode === firmEmpty.firmCode);
      assert.equal(activeRow.clientCount, 1);
      assert.equal(activeRow.documentCount, 3); // excludes FAILED upload; includes valid + null + negative-sanitized
      assert.equal(activeRow.storageBytes, 2048); // null & negative fileSize handled safely as 0
      assert.equal(activeRow.requestCount, 3);
      assert.equal(activeRow.submissionCount, 2);
      assert.ok(activeRow.lastActivityAt);

      assert.equal(emptyRow.clientCount, 0);
      assert.equal(emptyRow.documentCount, 0);
      assert.equal(emptyRow.storageBytes, 0);

      const suspendedOnly = await apiGet(
        baseUrl,
        `/api/super-admin/analytics/firms?search=${encodeURIComponent(suffix)}&status=SUSPENDED`,
        superCookie
      );
      assert.equal(suspendedOnly.status, 200);
      assert.equal(suspendedOnly.data.firms.length, 1);
      assert.equal(suspendedOnly.data.firms[0].firmCode, firmEmpty.firmCode);
    });

    await t.test('4. Validates date filters including custom and invalid ranges', async () => {
      const start = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const end = now.toISOString().slice(0, 10);

      const customRes = await apiGet(
        baseUrl,
        `/api/super-admin/analytics/documents?preset=custom&startDate=${start}&endDate=${end}`,
        superCookie
      );
      assert.equal(customRes.status, 200);
      assert.ok(customRes.data.periodDocuments >= 1);
      assert.ok(customRes.data.totalDocuments >= customRes.data.periodDocuments);

      const invalidRange = await apiGet(
        baseUrl,
        `/api/super-admin/analytics/overview?preset=custom&startDate=${end}&endDate=${start}`,
        superCookie
      );
      assert.equal(invalidRange.status, 400);

      const invalidPreset = await apiGet(
        baseUrl,
        '/api/super-admin/analytics/overview?preset=invalid',
        superCookie
      );
      assert.equal(invalidPreset.status, 400);
    });

    await t.test('5. Returns storage, requests/submissions, activity, and sanitized firm details', async () => {
      const [storageRes, reqRes, actRes, detailRes] = await Promise.all([
        apiGet(baseUrl, '/api/super-admin/analytics/storage?limit=10', superCookie),
        apiGet(baseUrl, '/api/super-admin/analytics/requests?preset=30d', superCookie),
        apiGet(baseUrl, '/api/super-admin/analytics/activity?preset=30d', superCookie),
        apiGet(baseUrl, `/api/super-admin/analytics/firms/${firmActive._id}`, superCookie),
      ]);

      assert.equal(storageRes.status, 200);
      assert.equal(storageRes.data.measurementSource, 'DATABASE_METADATA');

      assert.equal(reqRes.status, 200);
      assert.ok(reqRes.data.requests.total >= 3);
      assert.ok(reqRes.data.requests.completed >= 1);
      assert.ok(reqRes.data.requests.overdue >= 1);
      assert.ok(reqRes.data.submissions.approved >= 1);
      assert.ok(reqRes.data.submissions.rejected >= 1);

      assert.equal(actRes.status, 200);
      assert.ok(actRes.data.breakdown.documentUploads >= 1);

      assert.equal(detailRes.status, 200);
      assert.equal(detailRes.data.firm.firmCode, firmActive.firmCode);
      assert.equal(detailRes.data.usageSummary.storageBytes, 2048);
      assert.equal(detailRes.data.documents, undefined); // never expose private documents
      assert.equal(detailRes.data.monthlyTrend.length, 6);
    });

    await t.test('6. Covers 30d/90d presets, sorting, pagination, activity sanitization, and empty search results', async () => {
      const [res30d, res90d, paged1, paged2, emptySearch, actPage1] = await Promise.all([
        apiGet(baseUrl, '/api/super-admin/analytics/overview?preset=30d', superCookie),
        apiGet(baseUrl, '/api/super-admin/analytics/overview?preset=90d', superCookie),
        apiGet(
          baseUrl,
          `/api/super-admin/analytics/firms?search=${encodeURIComponent(suffix)}&sortBy=firmName&sortOrder=asc&page=1&limit=1`,
          superCookie
        ),
        apiGet(
          baseUrl,
          `/api/super-admin/analytics/firms?search=${encodeURIComponent(suffix)}&sortBy=firmName&sortOrder=asc&page=2&limit=1`,
          superCookie
        ),
        apiGet(
          baseUrl,
          `/api/super-admin/analytics/firms?search=NON_EXISTENT_${suffix}`,
          superCookie
        ),
        apiGet(baseUrl, '/api/super-admin/analytics/activity?preset=30d&page=1&limit=1', superCookie),
      ]);

      assert.equal(res30d.status, 200);
      assert.equal(res90d.status, 200);
      assert.ok(
        res90d.data.periodTotals.documentsUploaded >= res30d.data.periodTotals.documentsUploaded
      );

      assert.equal(paged1.status, 200);
      assert.equal(paged2.status, 200);
      assert.equal(paged1.data.firms.length, 1);
      assert.equal(paged2.data.firms.length, 1);
      assert.equal(paged1.data.pagination.total, 2);
      assert.equal(paged1.data.pagination.totalPages, 2);
      assert.notEqual(paged1.data.firms[0].id, paged2.data.firms[0].id);

      assert.equal(emptySearch.status, 200);
      assert.deepEqual(emptySearch.data.firms, []);
      assert.equal(emptySearch.data.pagination.total, 0);

      assert.equal(actPage1.status, 200);
      assert.ok(actPage1.data.items.length <= 1);
      if (actPage1.data.items[0]) {
        assert.equal(actPage1.data.items[0].userEmail, undefined);
        assert.equal(actPage1.data.items[0].storageKey, undefined);
      }
    });
  } finally {
    if (createdLogIds.length) await ActivityLog.deleteMany({ _id: { $in: createdLogIds } });
    if (createdSubIds.length) await DocumentRequestSubmission.deleteMany({ _id: { $in: createdSubIds } });
    if (createdReqIds.length) await DocumentRequest.deleteMany({ _id: { $in: createdReqIds } });
    if (createdDocIds.length) await Document.deleteMany({ _id: { $in: createdDocIds } });
    if (createdClientIds.length) await Client.deleteMany({ _id: { $in: createdClientIds } });
    if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
    if (createdFirmIds.length) await Firm.deleteMany({ _id: { $in: createdFirmIds } });
    if (superAdminDoc) await SuperAdmin.deleteOne({ _id: superAdminDoc._id });
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
