import assert from 'node:assert/strict';
import test from 'node:test';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import authRoutes from '../routes/authRoutes.js';
import clientRoutes from '../routes/clientRoutes.js';
import clientPortalRoutes from '../routes/clientPortalRoutes.js';
import superAdminDashboardRoutes from '../routes/superAdminDashboardRoutes.js';
import { authenticate } from '../middleware/authenticate.js';
import { signAuthToken } from '../utils/jwt.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/clients', clientRoutes);
  app.use('/api/client-portal', clientPortalRoutes);
  app.use('/api/super-admin/dashboard', superAdminDashboardRoutes);
  app.get('/api/test-firm-context', authenticate, (req, res) => {
    res.json({ success: true, user: req.user, firm: req.firm });
  });
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });
  return app;
}

function createSession(baseUrl) {
  let authCookie = '';
  let csrfCookie = '';
  let csrfToken = '';

  return {
    setAuthCookie(cookieVal) {
      authCookie = cookieVal;
    },
    async request(path, { method = 'GET', body, headers: extraHeaders = {} } = {}) {
      const headers = { 'Content-Type': 'application/json', ...extraHeaders };
      const cookieHeader = [authCookie, csrfCookie].filter(Boolean).join('; ');
      if (cookieHeader) headers.Cookie = cookieHeader;
      if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      for (const raw of res.headers.getSetCookie?.() || []) {
        const pair = raw.split(';')[0];
        if (pair.startsWith('taxora_token=') || pair.startsWith('taxora_super_admin_token=')) {
          authCookie = pair;
        } else if (pair.startsWith('taxora_csrf=')) {
          csrfCookie = pair;
          csrfToken = decodeURIComponent(pair.split('=')[1]);
        }
      }

      const data = await res.json().catch(() => ({}));
      if (data?.csrfToken) csrfToken = data.csrfToken;
      return { status: res.status, data };
    },
  };
}

test('Phase 14.4.6: Trusted Firm Context & Authentication Enforcement', async (t) => {
  await connectDatabase();

  const app = createTestApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const ts = Date.now();
  const createdFirmIds = [];
  const createdUserIds = [];
  const createdClientIds = [];
  let superAdmin = null;

  try {
    const firmA = await Firm.create({
      firmCode: `CTX_A_${ts}`,
      firmName: 'Context Test Firm A',
      email: `firma.${ts}@taxora.test`,
      status: 'ACTIVE',
    });
    const firmB = await Firm.create({
      firmCode: `CTX_B_${ts}`,
      firmName: 'Context Test Firm B',
      email: `firmb.${ts}@taxora.test`,
      status: 'TRIAL',
    });
    const firmSuspended = await Firm.create({
      firmCode: `CTX_S_${ts}`,
      firmName: 'Suspended Firm',
      email: `firms.${ts}@taxora.test`,
      status: 'SUSPENDED',
    });
    const firmDisabled = await Firm.create({
      firmCode: `CTX_D_${ts}`,
      firmName: 'Disabled Firm',
      email: `firmd.${ts}@taxora.test`,
      status: 'DISABLED',
    });
    createdFirmIds.push(firmA._id, firmB._id, firmSuspended._id, firmDisabled._id);

    const adminA = await User.create({
      name: 'Admin Firm A',
      email: `admin.a.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: firmA._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    const adminB = await User.create({
      name: 'Admin Firm B',
      email: `admin.b.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: firmB._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    const adminSuspended = await User.create({
      name: 'Admin Suspended',
      email: `admin.s.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: firmSuspended._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    const adminDisabledFirm = await User.create({
      name: 'Admin Disabled Firm',
      email: `admin.d.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: firmDisabled._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    const adminNonexistentFirm = await User.create({
      name: 'Admin Ghost Firm',
      email: `admin.ghost.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: new mongoose.Types.ObjectId(),
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    const adminInactiveUser = await User.create({
      name: 'Admin Inactive User',
      email: `admin.inactive.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: firmA._id,
      status: 'INACTIVE',
      accountStatus: 'DISABLED',
    });

    const clientA = await Client.create({
      firmId: firmA._id,
      fullName: 'Client A',
      email: `client.a.${ts}@taxora.test`,
      phone: '9876543210',
      clientType: 'INDIVIDUAL',
      address: '101 A St',
      city: 'Mumbai',
      state: 'MH',
      pinCode: '400001',
      status: 'ACTIVE',
      createdBy: adminA._id,
    });
    const clientB = await Client.create({
      firmId: firmB._id,
      fullName: 'Client B',
      email: `client.b.${ts}@taxora.test`,
      phone: '9876543211',
      clientType: 'INDIVIDUAL',
      address: '202 B St',
      city: 'Pune',
      state: 'MH',
      pinCode: '411001',
      status: 'ACTIVE',
      createdBy: adminB._id,
    });
    createdClientIds.push(clientA._id, clientB._id);

    const portalClientA = await User.create({
      name: 'Client A',
      email: `client.a.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'CLIENT',
      firmId: firmA._id,
      clientId: clientA._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });

    createdUserIds.push(
      adminA._id,
      adminB._id,
      adminSuspended._id,
      adminDisabledFirm._id,
      adminNonexistentFirm._id,
      adminInactiveUser._id,
      portalClientA._id
    );

    superAdmin = await SuperAdmin.create({
      name: 'Context Super Admin',
      email: `super.ctx.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });

    await t.test('1. User.create without firmId is rejected (no silent fallback)', async () => {
      await assert.rejects(
        () =>
          User.create({
            name: 'No Firm Admin',
            email: `nofirm.${ts}@taxora.test`,
            password: 'Password123!',
            role: 'ADMIN',
          }),
        /Firm ID is required/i
      );
    });

    await t.test('2. Valid ADMIN (ACTIVE firm) and CLIENT (ACTIVE firm) receive trusted req.firm', async () => {
      const adminToken = signAuthToken({ userId: adminA._id.toString(), role: 'ADMIN' });
      const sAdmin = createSession(baseUrl);
      sAdmin.setAuthCookie(`taxora_token=${adminToken}`);
      const resA = await sAdmin.request('/test-firm-context');
      assert.equal(resA.status, 200);
      assert.equal(resA.data.firm.id, firmA._id.toString());
      assert.equal(resA.data.firm.firmCode, firmA.firmCode);
      assert.equal(resA.data.firm.status, 'ACTIVE');

      const clientToken = signAuthToken({ userId: portalClientA._id.toString(), role: 'CLIENT' });
      const sClient = createSession(baseUrl);
      sClient.setAuthCookie(`taxora_token=${clientToken}`);
      const resClient = await sClient.request('/client-portal/firm-info');
      assert.equal(resClient.status, 200);
    });

    await t.test('3. TRIAL firm is allowed', async () => {
      const tokenB = signAuthToken({ userId: adminB._id.toString(), role: 'ADMIN' });
      const s = createSession(baseUrl);
      s.setAuthCookie(`taxora_token=${tokenB}`);
      const res = await s.request('/test-firm-context');
      assert.equal(res.status, 200);
      assert.equal(res.data.firm.status, 'TRIAL');
    });

    await t.test('4. SUSPENDED and DISABLED firms are rejected on both routes and login', async () => {
      const sSusp = createSession(baseUrl);
      sSusp.setAuthCookie(
        `taxora_token=${signAuthToken({ userId: adminSuspended._id.toString(), role: 'ADMIN' })}`
      );
      const r1 = await sSusp.request('/test-firm-context');
      assert.equal(r1.status, 403);
      assert.match(r1.data.message, /suspended/i);

      await sSusp.request('/auth/csrf-token');
      const loginSusp = await sSusp.request('/auth/login', {
        method: 'POST',
        body: { email: adminSuspended.email, password: 'Password123!' },
      });
      assert.equal(loginSusp.status, 403);

      const sDis = createSession(baseUrl);
      sDis.setAuthCookie(
        `taxora_token=${signAuthToken({ userId: adminDisabledFirm._id.toString(), role: 'ADMIN' })}`
      );
      const r2 = await sDis.request('/test-firm-context');
      assert.equal(r2.status, 403);
      assert.match(r2.data.message, /disabled/i);
    });

    await t.test('5. User with missing or nonexistent firmId is rejected (403)', async () => {
      // Simulate legacy/corrupted user without firmId directly in collection
      const rawUserId = new mongoose.Types.ObjectId();
      await mongoose.connection.db.collection('users').insertOne({
        _id: rawUserId,
        name: 'Missing Firm User',
        email: `missing.${ts}@taxora.test`,
        role: 'ADMIN',
        status: 'ACTIVE',
        accountStatus: 'ACTIVE',
      });
      createdUserIds.push(rawUserId);

      const sMissing = createSession(baseUrl);
      sMissing.setAuthCookie(
        `taxora_token=${signAuthToken({ userId: rawUserId.toString(), role: 'ADMIN' })}`
      );
      const rMissing = await sMissing.request('/test-firm-context');
      assert.equal(rMissing.status, 403);

      const sGhost = createSession(baseUrl);
      sGhost.setAuthCookie(
        `taxora_token=${signAuthToken({ userId: adminNonexistentFirm._id.toString(), role: 'ADMIN' })}`
      );
      const rGhost = await sGhost.request('/test-firm-context');
      assert.equal(rGhost.status, 403);
    });

    await t.test('6. Request body, query, and headers cannot override firm context; cross-firm access is blocked', async () => {
      const sA = createSession(baseUrl);
      sA.setAuthCookie(
        `taxora_token=${signAuthToken({ userId: adminA._id.toString(), role: 'ADMIN' })}`
      );
      await sA.request('/auth/csrf-token');

      const spoofRes = await sA.request(
        `/test-firm-context?firmId=${firmB._id.toString()}`,
        {
          headers: { 'x-firm-id': firmB._id.toString() },
        }
      );
      assert.equal(spoofRes.status, 200);
      assert.equal(spoofRes.data.firm.id, firmA._id.toString());

      // Firm A cannot read Firm B client
      const crossClientRes = await sA.request(`/clients/${clientB._id.toString()}`);
      assert.equal(crossClientRes.status, 404);
    });

    await t.test('7. Inactive user rejected, SuperAdmin unaffected even when firms are suspended, and status change takes effect immediately', async () => {
      const sInactive = createSession(baseUrl);
      sInactive.setAuthCookie(
        `taxora_token=${signAuthToken({ userId: adminInactiveUser._id.toString(), role: 'ADMIN' })}`
      );
      const rInactive = await sInactive.request('/test-firm-context');
      assert.equal(rInactive.status, 403);

      // SuperAdmin remains unaffected
      const sSuper = createSession(baseUrl);
      sSuper.setAuthCookie(
        `taxora_super_admin_token=${signAuthToken({
          superAdminId: superAdmin._id.toString(),
          role: 'SUPER_ADMIN',
          scope: 'SUPER_ADMIN',
        })}`
      );
      const superRes = await sSuper.request('/super-admin/dashboard/overview');
      assert.equal(superRes.status, 200);
      assert.equal(superRes.data.authenticated, true);

      // Suspend firmA -> immediate 403 on next request -> restore ACTIVE -> 200
      const sA = createSession(baseUrl);
      sA.setAuthCookie(
        `taxora_token=${signAuthToken({ userId: adminA._id.toString(), role: 'ADMIN' })}`
      );
      await Firm.findByIdAndUpdate(firmA._id, { status: 'SUSPENDED' });
      const blocked = await sA.request('/test-firm-context');
      assert.equal(blocked.status, 403);

      await Firm.findByIdAndUpdate(firmA._id, { status: 'ACTIVE' });
      const restored = await sA.request('/test-firm-context');
      assert.equal(restored.status, 200);
    });
  } finally {
    if (createdClientIds.length) await Client.deleteMany({ _id: { $in: createdClientIds } });
    if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
    if (createdFirmIds.length) await Firm.deleteMany({ _id: { $in: createdFirmIds } });
    if (superAdmin) await SuperAdmin.deleteOne({ _id: superAdmin._id });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
