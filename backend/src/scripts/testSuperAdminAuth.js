import assert from 'node:assert/strict';
import test from 'node:test';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { seedSuperAdminAccount } from './seedSuperAdmin.js';
import superAdminAuthRoutes from '../routes/superAdminAuthRoutes.js';
import superAdminDashboardRoutes from '../routes/superAdminDashboardRoutes.js';
import authRoutes from '../routes/authRoutes.js';
import clientRoutes from '../routes/clientRoutes.js';
import { signAuthToken } from '../utils/jwt.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/super-admin/auth', superAdminAuthRoutes);
  app.use('/api/super-admin/dashboard', superAdminDashboardRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/clients', clientRoutes);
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
    getCookies: () => ({ authCookie, csrfCookie, csrfToken }),
    setAuthCookie: (val) => {
      authCookie = val;
    },
    clearCookies: () => {
      authCookie = '';
      csrfCookie = '';
      csrfToken = '';
    },
    async request(path, { method = 'GET', body, includeCsrf = true, rawCookies } = {}) {
      const headers = { 'Content-Type': 'application/json' };
      const cookieHeader =
        rawCookies !== undefined
          ? rawCookies
          : [authCookie, csrfCookie].filter(Boolean).join('; ');
      if (cookieHeader) headers.Cookie = cookieHeader;
      if (method !== 'GET' && includeCsrf && csrfToken) {
        headers['X-CSRF-Token'] = csrfToken;
      }

      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      const setCookies = res.headers.getSetCookie?.() || [];
      for (const raw of setCookies) {
        const pair = raw.split(';')[0];
        if (pair.startsWith('taxora_super_admin_token=') || pair.startsWith('taxora_token=')) {
          authCookie = pair;
        } else if (pair.startsWith('taxora_csrf=')) {
          csrfCookie = pair;
          csrfToken = decodeURIComponent(pair.split('=')[1]);
        }
      }

      const data = await res.json().catch(() => ({}));
      if (data?.csrfToken) csrfToken = data.csrfToken;
      return { status: res.status, data, setCookies };
    },
  };
}

test('Phase 14.2: Super Admin Authentication & Authorization', async (t) => {
  await connectDatabase();

  const app = createTestApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const ts = Date.now();
  const superEmail = `super.test.${ts}@taxora.test`;
  const superPassword = 'SuperSecurePassword123!';
  const caEmail = `ca.admin.${ts}@taxora.test`;
  const clientEmail = `client.portal.${ts}@taxora.test`;

  let createdSuperAdminId = null;
  let caUser = null;
  let clientRecord = null;
  let clientUser = null;
  let existingSuperAdmins = [];

  try {
    existingSuperAdmins = await SuperAdmin.find({}).select('_id').lean();

    // 1. Account creation & seed idempotency
    await t.test('1. Seed script creates account, hashes password, and is idempotent', async () => {
      // Remove any existing test SuperAdmin only if none existed before, else test direct model + seed helper
      if (existingSuperAdmins.length === 0) {
        const first = await seedSuperAdminAccount({
          name: 'Platform Owner',
          email: superEmail,
          password: superPassword,
        });
        assert.equal(first.created, true);
        createdSuperAdminId = first.id;

        const second = await seedSuperAdminAccount({
          name: 'Overwrite Attempt',
          email: `other.${ts}@taxora.test`,
          password: 'DifferentPassword123!',
        });
        assert.equal(second.created, false);
        assert.equal(second.reason, 'SUPER_ADMIN_EXISTS');
      } else {
        const account = await SuperAdmin.create({
          name: 'Platform Owner',
          email: superEmail,
          password: superPassword,
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
        });
        createdSuperAdminId = account._id.toString();

        const rerun = await seedSuperAdminAccount({
          name: 'Overwrite Attempt',
          email: superEmail,
          password: 'DifferentPassword123!',
        });
        assert.equal(rerun.created, false);
      }

      const stored = await SuperAdmin.findById(createdSuperAdminId).select('+password');
      assert.ok(stored);
      assert.notEqual(stored.password, superPassword);
      assert.ok(stored.password.startsWith('$2'));

      await assert.rejects(
        () =>
          SuperAdmin.create({
            name: 'Duplicate Email',
            email: superEmail.toUpperCase(),
            password: superPassword,
          }),
        /duplicate key/i
      );
    });

    // Seed CA Admin & Client user for cross-role isolation checks
    caUser = await User.create({
      name: 'CA Firm Admin',
      email: caEmail,
      password: 'CaPassword123!',
      role: 'ADMIN',
      firmId: new mongoose.Types.ObjectId(),
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });

    clientRecord = await Client.create({
      firmId: caUser.firmId,
      fullName: 'Portal Client',
      email: clientEmail,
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
      name: 'Portal Client',
      email: clientEmail,
      password: 'ClientPassword123!',
      role: 'CLIENT',
      firmId: caUser.firmId,
      clientId: clientRecord._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });

    // 2. CSRF validation & No public registration
    await t.test('2. CSRF is enforced on login/logout and no public registration exists', async () => {
      const noCsrf = await fetch(`${baseUrl}/super-admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: superEmail, password: superPassword }),
      });
      assert.equal(noCsrf.status, 403);

      const regRes = await fetch(`${baseUrl}/super-admin/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: `hack.${ts}@taxora.test`, password: 'Password123!' }),
      });
      assert.equal(regRes.status, 404);
    });

    // 3. Valid login, cookie flags, no JWT in JSON, /me, /overview, logout
    await t.test('3. Valid login sets HttpOnly cookie, omits JWT in JSON, and verifies /me & /overview', async () => {
      const session = createSession(baseUrl);
      await session.request('/super-admin/auth/csrf');

      const loginRes = await session.request('/super-admin/auth/login', {
        method: 'POST',
        body: { email: superEmail.toUpperCase(), password: superPassword },
      });

      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.data.success, true);
      assert.equal(loginRes.data.token, undefined);
      assert.equal(loginRes.data.superAdmin.role, 'SUPER_ADMIN');
      assert.equal(loginRes.data.superAdmin.password, undefined);

      const authSetCookie = loginRes.setCookies.find((c) =>
        c.startsWith('taxora_super_admin_token=')
      );
      assert.ok(authSetCookie);
      assert.match(authSetCookie, /HttpOnly/i);

      const meRes = await session.request('/super-admin/auth/me');
      assert.equal(meRes.status, 200);
      assert.equal(meRes.data.superAdmin.email, superEmail);

      const overviewRes = await session.request('/super-admin/dashboard/overview');
      assert.equal(overviewRes.status, 200);
      assert.equal(overviewRes.data.authenticated, true);

      // Super Admin token must NOT grant access to CA firm routes
      const caMeRes = await session.request('/auth/me');
      assert.equal(caMeRes.status, 401);

      const caClientsRes = await session.request('/clients');
      assert.equal(caClientsRes.status, 401);

      // Logout clears session
      const logoutRes = await session.request('/super-admin/auth/logout', { method: 'POST' });
      assert.equal(logoutRes.status, 200);

      const afterLogoutMe = await session.request('/super-admin/auth/me');
      assert.equal(afterLogoutMe.status, 401);
    });

    // 4. Invalid credentials, missing credentials, invalid/expired JWT
    await t.test('4. Rejects missing/invalid credentials and invalid/expired JWTs', async () => {
      const session = createSession(baseUrl);
      await session.request('/super-admin/auth/csrf');

      const missingRes = await session.request('/super-admin/auth/login', {
        method: 'POST',
        body: { email: superEmail },
      });
      assert.equal(missingRes.status, 400);

      const wrongPassRes = await session.request('/super-admin/auth/login', {
        method: 'POST',
        body: { email: superEmail, password: 'WrongPassword123!' },
      });
      assert.equal(wrongPassRes.status, 401);

      const unknownEmailRes = await session.request('/super-admin/auth/login', {
        method: 'POST',
        body: { email: `nobody.${ts}@taxora.test`, password: 'WrongPassword123!' },
      });
      assert.equal(unknownEmailRes.status, 401);
      assert.equal(wrongPassRes.data.message, unknownEmailRes.data.message);

      // Unauthenticated
      const unauthRes = await session.request('/super-admin/dashboard/overview', {
        rawCookies: '',
      });
      assert.equal(unauthRes.status, 401);

      // Invalid JWT
      const badJwtRes = await session.request('/super-admin/dashboard/overview', {
        rawCookies: 'taxora_super_admin_token=invalid.jwt.token',
      });
      assert.equal(badJwtRes.status, 401);

      // Expired JWT
      const expiredToken = jwt.sign(
        { superAdminId: createdSuperAdminId, role: 'SUPER_ADMIN', scope: 'SUPER_ADMIN' },
        process.env.JWT_SECRET,
        { expiresIn: '-10s' }
      );
      const expiredRes = await session.request('/super-admin/dashboard/overview', {
        rawCookies: `taxora_super_admin_token=${expiredToken}`,
      });
      assert.equal(expiredRes.status, 401);
    });

    // 5. Cross-role rejection: CA ADMIN and CLIENT cannot access Super Admin APIs
    await t.test('5. CA ADMIN and CLIENT tokens are rejected by Super Admin APIs', async () => {
      const caToken = signAuthToken({ userId: caUser._id.toString(), role: 'ADMIN' });
      const clientToken = signAuthToken({ userId: clientUser._id.toString(), role: 'CLIENT' });

      const caAttempt = await fetch(`${baseUrl}/super-admin/dashboard/overview`, {
        headers: { Cookie: `taxora_super_admin_token=${caToken}` },
      });
      assert.equal(caAttempt.status, 403);

      const clientAttempt = await fetch(`${baseUrl}/super-admin/dashboard/overview`, {
        headers: { Cookie: `taxora_super_admin_token=${clientToken}` },
      });
      assert.equal(clientAttempt.status, 403);
    });

    // 6. Disabled Super Admin cannot login or access protected endpoints
    await t.test('6. Disabled Super Admin account is rejected on login and protected routes', async () => {
      const session = createSession(baseUrl);
      await session.request('/super-admin/auth/csrf');
      const loginRes = await session.request('/super-admin/auth/login', {
        method: 'POST',
        body: { email: superEmail, password: superPassword },
      });
      assert.equal(loginRes.status, 200);

      await SuperAdmin.findByIdAndUpdate(createdSuperAdminId, { status: 'DISABLED' });

      const protectedRes = await session.request('/super-admin/dashboard/overview');
      assert.equal(protectedRes.status, 403);

      session.clearCookies();
      await session.request('/super-admin/auth/csrf');
      const disabledLogin = await session.request('/super-admin/auth/login', {
        method: 'POST',
        body: { email: superEmail, password: superPassword },
      });
      assert.equal(disabledLogin.status, 403);

      await SuperAdmin.findByIdAndUpdate(createdSuperAdminId, { status: 'ACTIVE' });
    });

    // 7. ActivityLog isolation check
    await t.test('7. Super Admin auth events use PLATFORM scope and never leak into CA firm logs', async () => {
      const platformLogs = await ActivityLog.find({
        scope: 'PLATFORM',
        userEmail: superEmail,
      }).lean();
      assert.ok(platformLogs.length >= 1);
      assert.equal(platformLogs[0].firmId, null);

      const firmLogs = await ActivityLog.find({ firmId: caUser.firmId }).lean();
      assert.equal(
        firmLogs.some((l) => l.userRole === 'SUPER_ADMIN'),
        false
      );
    });
  } finally {
    if (createdSuperAdminId) {
      await SuperAdmin.deleteOne({ _id: createdSuperAdminId });
    }
    if (clientUser) await User.deleteOne({ _id: clientUser._id });
    if (clientRecord) await Client.deleteOne({ _id: clientRecord._id });
    if (caUser) await User.deleteOne({ _id: caUser._id });
    await ActivityLog.deleteMany({ scope: 'PLATFORM', userEmail: superEmail });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
