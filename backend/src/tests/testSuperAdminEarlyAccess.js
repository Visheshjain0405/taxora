import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { EarlyAccessEnquiry } from '../models/EarlyAccessEnquiry.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import { ActivityLog } from '../models/ActivityLog.js';
import publicRoutes from '../routes/publicRoutes.js';
import superAdminEarlyAccessRoutes from '../routes/superAdminEarlyAccessRoutes.js';
import { signAuthToken } from '../utils/jwt.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/public', publicRoutes);
  app.use('/api/super-admin/early-access', superAdminEarlyAccessRoutes);
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });
  return app;
}

async function apiRequest(
  baseUrl,
  path,
  { method = 'GET', cookie, body, includeCsrf = true } = {}
) {
  const csrfToken = crypto.randomBytes(16).toString('hex');
  const headers = {
    'Content-Type': 'application/json',
    Cookie: [cookie, includeCsrf ? `taxora_csrf=${csrfToken}` : ''].filter(Boolean).join('; '),
    ...(method !== 'GET' && includeCsrf ? { 'X-CSRF-Token': csrfToken } : {}),
  };
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('Phase 16: Super Admin Early Access Enquiry Management', async (t) => {
  await connectDatabase();

  const suffix = crypto.randomBytes(4).toString('hex').toLowerCase();
  const createdEnquiryIds = [];
  const createdFirmIds = [];
  const createdUserIds = [];
  let superAdminDoc = null;

  const app = createTestApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    superAdminDoc = await SuperAdmin.create({
      name: `EA SuperAdmin ${suffix}`,
      email: `ea-sa-${suffix}@taxora.test`,
      password: '$2a$10$testhashplaceholderfortestsuiteonly000000000000000',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });
    const superCookie = `taxora_super_admin_token=${signAuthToken({
      superAdminId: superAdminDoc._id.toString(),
      role: 'SUPER_ADMIN',
      scope: 'SUPER_ADMIN',
    })}`;

    const tempFirm = await Firm.create({
      firmCode: `EAF-${suffix.toUpperCase()}`,
      firmName: `EA Temp Firm ${suffix}`,
      email: `eaf-${suffix}@taxora.test`,
      status: 'ACTIVE',
    });
    createdFirmIds.push(tempFirm._id);

    const caAdmin = await User.create({
      name: `EA CA Admin ${suffix}`,
      email: `ea-admin-${suffix}@taxora.test`,
      password: '$2a$10$testhashplaceholderfortestsuiteonly000000000000000',
      role: 'ADMIN',
      firmId: tempFirm._id,
      status: 'ACTIVE',
    });
    createdUserIds.push(caAdmin._id);

    const adminCookie = `taxora_token=${signAuthToken({
      userId: caAdmin._id.toString(),
      role: 'ADMIN',
    })}`;

    const e1 = await EarlyAccessEnquiry.create({
      firmName: `Alpha CA ${suffix}`,
      contactPerson: 'Aarav Shah',
      email: `alpha.${suffix}@taxoratest.in`,
      phone: '+919876543210',
      city: 'Mumbai',
      teamSize: 8,
      message: 'Need early access for GST practice.',
      status: 'NEW',
    });
    const e2 = await EarlyAccessEnquiry.create({
      firmName: `Beta Associates ${suffix}`,
      contactPerson: 'Priya Nair',
      email: `beta.${suffix}@taxoratest.in`,
      phone: '+919811112222',
      city: 'Bengaluru',
      teamSize: 15,
      message: 'Interested in client portal.',
      status: 'CONTACTED',
      internalNotes: 'Initial call completed.',
    });
    createdEnquiryIds.push(e1._id, e2._id);

    await t.test('1. Rejects unauthenticated and CA Admin requests; public GET stays blocked', async () => {
      const unauth = await apiRequest(baseUrl, '/api/super-admin/early-access');
      assert.equal(unauth.status, 401);

      const caRes = await apiRequest(baseUrl, '/api/super-admin/early-access', {
        cookie: adminCookie,
      });
      assert.equal(caRes.status, 401);

      const pubGet = await apiRequest(baseUrl, '/api/public/early-access');
      assert.equal(pubGet.status, 404);
    });

    await t.test('2. Lists enquiries with search, status filtering, pagination, and overview counts', async () => {
      const [listAll, searchBeta, statusNew, page1, page2, ovRes] = await Promise.all([
        apiRequest(
          baseUrl,
          `/api/super-admin/early-access?search=${encodeURIComponent(suffix)}`,
          { cookie: superCookie }
        ),
        apiRequest(
          baseUrl,
          `/api/super-admin/early-access?search=${encodeURIComponent(`Bengaluru`)}`,
          { cookie: superCookie }
        ),
        apiRequest(
          baseUrl,
          `/api/super-admin/early-access?search=${encodeURIComponent(suffix)}&status=NEW`,
          { cookie: superCookie }
        ),
        apiRequest(
          baseUrl,
          `/api/super-admin/early-access?search=${encodeURIComponent(suffix)}&page=1&limit=1&sortOrder=asc`,
          { cookie: superCookie }
        ),
        apiRequest(
          baseUrl,
          `/api/super-admin/early-access?search=${encodeURIComponent(suffix)}&page=2&limit=1&sortOrder=asc`,
          { cookie: superCookie }
        ),
        apiRequest(baseUrl, '/api/super-admin/early-access/overview', { cookie: superCookie }),
      ]);

      assert.equal(listAll.status, 200);
      assert.equal(listAll.data.enquiries.length, 2);

      assert.equal(searchBeta.status, 200);
      assert.ok(searchBeta.data.enquiries.some((x) => x.id === e2._id.toString()));

      assert.equal(statusNew.status, 200);
      assert.equal(statusNew.data.enquiries.length, 1);
      assert.equal(statusNew.data.enquiries[0].id, e1._id.toString());

      assert.equal(page1.status, 200);
      assert.equal(page2.status, 200);
      assert.equal(page1.data.enquiries.length, 1);
      assert.equal(page2.data.enquiries.length, 1);
      assert.notEqual(page1.data.enquiries[0].id, page2.data.enquiries[0].id);

      assert.equal(ovRes.status, 200);
      assert.ok(ovRes.data.overview.total >= 2);
      assert.ok(ovRes.data.overview.new >= 1);
      assert.ok(ovRes.data.overview.contacted >= 1);
      assert.ok(ovRes.data.overview.currentMonth >= 2);
    });

    await t.test('3. Details API returns full authorized data and rejects invalid IDs', async () => {
      const badId = await apiRequest(baseUrl, '/api/super-admin/early-access/invalid-id', {
        cookie: superCookie,
      });
      assert.equal(badId.status, 400);

      const detRes = await apiRequest(baseUrl, `/api/super-admin/early-access/${e2._id}`, {
        cookie: superCookie,
      });
      assert.equal(detRes.status, 200);
      assert.equal(detRes.data.enquiry.firmName, e2.firmName);
      assert.equal(detRes.data.enquiry.internalNotes, 'Initial call completed.');
    });

    await t.test('4. Updates status & internalNotes, blocks modifying original fields, does not auto-create Firm, and logs activity', async () => {
      const badStatus = await apiRequest(baseUrl, `/api/super-admin/early-access/${e1._id}`, {
        method: 'PATCH',
        cookie: superCookie,
        body: { status: 'INVALID' },
      });
      assert.equal(badStatus.status, 400);

      const modifyOriginal = await apiRequest(baseUrl, `/api/super-admin/early-access/${e1._id}`, {
        method: 'PATCH',
        cookie: superCookie,
        body: { status: 'CONTACTED', firmName: 'Tampered Name' },
      });
      assert.equal(modifyOriginal.status, 400);

      const approveRes = await apiRequest(baseUrl, `/api/super-admin/early-access/${e1._id}`, {
        method: 'PATCH',
        cookie: superCookie,
        body: {
          status: 'APPROVED',
          internalNotes: 'Approved for manual onboarding next week.',
        },
      });
      assert.equal(approveRes.status, 200);
      assert.equal(approveRes.data.enquiry.status, 'APPROVED');
      assert.equal(
        approveRes.data.enquiry.internalNotes,
        'Approved for manual onboarding next week.'
      );
      assert.equal(approveRes.data.enquiry.firmName, e1.firmName);

      // APPROVED must NOT auto-create a Firm or User
      const [autoFirm, autoUser] = await Promise.all([
        Firm.exists({ email: e1.email }),
        User.exists({ email: e1.email }),
      ]);
      assert.equal(autoFirm, null);
      assert.equal(autoUser, null);

      const logs = await ActivityLog.find({
        scope: 'PLATFORM',
        userId: superAdminDoc._id,
        actionType: { $in: ['EARLY_ACCESS_STATUS_UPDATED', 'EARLY_ACCESS_NOTE_UPDATED'] },
      }).lean();
      assert.equal(logs.length, 2);
    });
  } finally {
    if (createdEnquiryIds.length) {
      await EarlyAccessEnquiry.deleteMany({ _id: { $in: createdEnquiryIds } });
    }
    if (createdUserIds.length) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (createdFirmIds.length) {
      await Firm.deleteMany({ _id: { $in: createdFirmIds } });
    }
    if (superAdminDoc) {
      await ActivityLog.deleteMany({ scope: 'PLATFORM', userId: superAdminDoc._id });
      await SuperAdmin.deleteOne({ _id: superAdminDoc._id });
    }
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
