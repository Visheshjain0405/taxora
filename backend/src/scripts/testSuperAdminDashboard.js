import assert from 'node:assert/strict';
import test from 'node:test';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { ActivityLog } from '../models/ActivityLog.js';
import superAdminDashboardRoutes from '../routes/superAdminDashboardRoutes.js';
import { signAuthToken } from '../utils/jwt.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/super-admin/dashboard', superAdminDashboardRoutes);
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });
  return app;
}

test('Phase 14.3: Super Admin Dashboard Backend Integration', async (t) => {
  await connectDatabase();

  const app = createTestApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/super-admin/dashboard`;

  const ts = Date.now();
  let superAdmin = null;
  let caUser = null;
  let clientRecord = null;
  let clientUser = null;
  const createdDocIds = [];
  const createdLogIds = [];

  try {
    superAdmin = await SuperAdmin.create({
      name: 'Dash Super Admin',
      email: `dash.super.${ts}@taxora.test`,
      password: 'SuperPassword123!',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });

    caUser = await User.create({
      name: 'Dash CA Admin',
      email: `dash.ca.${ts}@taxora.test`,
      password: 'CaPassword123!',
      role: 'ADMIN',
      firmId: new mongoose.Types.ObjectId(),
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });

    clientRecord = await Client.create({
      firmId: caUser.firmId,
      fullName: 'Dash Client',
      email: `dash.client.${ts}@taxora.test`,
      phone: '9876543210',
      clientType: 'INDIVIDUAL',
      address: '101 Test St',
      city: 'Mumbai',
      state: 'MH',
      pinCode: '400001',
      status: 'ACTIVE',
      createdBy: caUser._id,
    });

    clientUser = await User.create({
      name: 'Dash Client',
      email: `dash.client.${ts}@taxora.test`,
      password: 'ClientPassword123!',
      role: 'CLIENT',
      firmId: caUser.firmId,
      clientId: clientRecord._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });

    const superCookie = `taxora_super_admin_token=${signAuthToken({
      superAdminId: superAdmin._id.toString(),
      role: 'SUPER_ADMIN',
      scope: 'SUPER_ADMIN',
    })}`;
    const caCookie = `taxora_super_admin_token=${signAuthToken({
      userId: caUser._id.toString(),
      role: 'ADMIN',
    })}`;
    const clientCookie = `taxora_super_admin_token=${signAuthToken({
      userId: clientUser._id.toString(),
      role: 'CLIENT',
    })}`;

    const endpoints = [
      '/overview',
      '/firm-growth',
      '/revenue',
      '/storage',
      '/recent-firms',
      '/recent-activity',
    ];

    await t.test('1. Rejects unauthenticated, CA ADMIN, and CLIENT requests on all dashboard endpoints', async () => {
      for (const path of endpoints) {
        const unauth = await fetch(`${baseUrl}${path}`);
        assert.equal(unauth.status, 401, `${path} must return 401 unauthenticated`);

        const caRes = await fetch(`${baseUrl}${path}`, { headers: { Cookie: caCookie } });
        assert.equal(caRes.status, 403, `${path} must reject CA ADMIN with 403`);

        const clientRes = await fetch(`${baseUrl}${path}`, { headers: { Cookie: clientCookie } });
        assert.equal(clientRes.status, 403, `${path} must reject CLIENT with 403`);
      }
    });

    await t.test('2. Storage metrics accurately aggregate UPLOADED documents and ignore PENDING/FAILED', async () => {
      const beforeRes = await fetch(`${baseUrl}/overview`, { headers: { Cookie: superCookie } });
      assert.equal(beforeRes.status, 200);
      const beforeData = await beforeRes.json();
      const beforeCount = beforeData.metrics.storage.totalUploadedDocuments;
      const beforeBytes = beforeData.metrics.storage.totalBytes;

      const uploadedBytes = 1024 * 1024 * 5; // 5 MB
      const docUploaded = await Document.create({
        firmId: caUser.firmId,
        clientId: clientRecord._id,
        title: 'Uploaded Test Doc',
        category: 'ITR',
        storageProvider: 'GOOGLE_CLOUD_STORAGE',
        storageKey: 'secret/key/should-never-leak.pdf',
        fileSize: uploadedBytes,
        uploadStatus: 'UPLOADED',
        uploadedBy: caUser._id,
      });
      const docPending = await Document.create({
        firmId: caUser.firmId,
        clientId: clientRecord._id,
        title: 'Pending Test Doc',
        category: 'ITR',
        fileSize: 999999,
        uploadStatus: 'PENDING',
        uploadedBy: caUser._id,
      });
      createdDocIds.push(docUploaded._id, docPending._id);

      const afterRes = await fetch(`${baseUrl}/overview`, { headers: { Cookie: superCookie } });
      assert.equal(afterRes.status, 200);
      const afterData = await afterRes.json();

      assert.equal(afterData.metrics.storage.available, true);
      assert.equal(afterData.metrics.storage.measurementSource, 'DATABASE_METADATA');
      assert.equal(afterData.metrics.storage.totalUploadedDocuments, beforeCount + 1);
      assert.equal(afterData.metrics.storage.totalBytes, beforeBytes + uploadedBytes);
      assert.equal(
        afterData.metrics.storage.totalGB,
        Number(((beforeBytes + uploadedBytes) / (1024 * 1024 * 1024)).toFixed(4))
      );

      // Unconfigured modules must explicitly report NOT_CONFIGURED
      assert.equal(afterData.metrics.firms.available, false);
      assert.equal(afterData.metrics.firms.status, 'NOT_CONFIGURED');
      assert.equal(afterData.metrics.firms.value, null);
      assert.equal(afterData.metrics.subscriptions, undefined);
      assert.equal(afterData.metrics.payments.available, false);
      assert.equal(afterData.metrics.payments.status, 'NOT_CONFIGURED');
    });

    await t.test('3. Analytics endpoints return chronological storage data and NOT_CONFIGURED for firms/revenue', async () => {
      const [fgRes, revRes, stRes, rfRes] = await Promise.all([
        fetch(`${baseUrl}/firm-growth`, { headers: { Cookie: superCookie } }),
        fetch(`${baseUrl}/revenue`, { headers: { Cookie: superCookie } }),
        fetch(`${baseUrl}/storage`, { headers: { Cookie: superCookie } }),
        fetch(`${baseUrl}/recent-firms?page=1&limit=5`, { headers: { Cookie: superCookie } }),
      ]);

      assert.equal(fgRes.status, 200);
      const fg = await fgRes.json();
      assert.equal(fg.available, false);
      assert.equal(fg.status, 'NOT_CONFIGURED');

      assert.equal(revRes.status, 200);
      const rev = await revRes.json();
      assert.equal(rev.available, false);
      assert.equal(rev.status, 'NOT_CONFIGURED');

      assert.equal(stRes.status, 200);
      const st = await stRes.json();
      assert.equal(st.available, true);
      assert.equal(st.timezone, 'UTC');
      assert.equal(st.data.length, 6);

      assert.equal(rfRes.status, 200);
      const rf = await rfRes.json();
      assert.equal(rf.available, false);
      assert.equal(rf.status, 'NOT_CONFIGURED');
    });

    await t.test('4. Recent platform activity enforces PLATFORM scope, pagination, and strips sensitive fields', async () => {
      const p1 = await ActivityLog.create({
        scope: 'PLATFORM',
        firmId: null,
        userId: superAdmin._id,
        userName: superAdmin.name,
        userEmail: superAdmin.email,
        userRole: 'SUPER_ADMIN',
        action: 'Platform test event 1',
        actionType: 'SUPER_ADMIN_LOGIN',
      });
      const p2 = await ActivityLog.create({
        scope: 'PLATFORM',
        firmId: null,
        userId: superAdmin._id,
        userName: superAdmin.name,
        userEmail: superAdmin.email,
        userRole: 'SUPER_ADMIN',
        action: 'Platform test event 2',
        actionType: 'SUPER_ADMIN_LOGOUT',
      });
      const firmOnly = await ActivityLog.create({
        scope: 'FIRM',
        firmId: caUser.firmId,
        userId: caUser._id,
        userName: caUser.name,
        userEmail: caUser.email,
        userRole: 'ADMIN',
        action: 'Firm-scoped secret PAN action',
        actionType: 'CREATE_CLIENT',
      });
      createdLogIds.push(p1._id, p2._id, firmOnly._id);

      const page1Res = await fetch(`${baseUrl}/recent-activity?page=1&limit=1`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(page1Res.status, 200);
      const page1 = await page1Res.json();
      assert.equal(page1.items.length, 1);
      assert.equal(page1.pagination.page, 1);
      assert.equal(page1.pagination.limit, 1);
      assert.ok(page1.pagination.total >= 2);
      assert.equal(page1.items[0].ipAddress, undefined);
      assert.equal(page1.items[0].userAgent, undefined);

      const allRes = await fetch(`${baseUrl}/recent-activity?page=1&limit=50`, {
        headers: { Cookie: superCookie },
      });
      const all = await allRes.json();
      assert.equal(
        all.items.some((item) => item.action === 'Firm-scoped secret PAN action'),
        false
      );
    });

    await t.test('5. Invalid pagination query parameters are rejected with 400', async () => {
      for (const badQuery of ['page=0', 'page=-1', 'page=abc', 'limit=0', 'limit=1000']) {
        const res1 = await fetch(`${baseUrl}/recent-activity?${badQuery}`, {
          headers: { Cookie: superCookie },
        });
        assert.equal(res1.status, 400, `recent-activity?${badQuery} must return 400`);

        const res2 = await fetch(`${baseUrl}/recent-firms?${badQuery}`, {
          headers: { Cookie: superCookie },
        });
        assert.equal(res2.status, 400, `recent-firms?${badQuery} must return 400`);
      }
    });
  } finally {
    if (createdDocIds.length) await Document.deleteMany({ _id: { $in: createdDocIds } });
    if (createdLogIds.length) await ActivityLog.deleteMany({ _id: { $in: createdLogIds } });
    if (clientUser) await User.deleteOne({ _id: clientUser._id });
    if (clientRecord) await Client.deleteOne({ _id: clientRecord._id });
    if (caUser) await User.deleteOne({ _id: caUser._id });
    if (superAdmin) await SuperAdmin.deleteOne({ _id: superAdmin._id });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
