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
import { AdminInvitation } from '../models/AdminInvitation.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import superAdminFirmRoutes from '../routes/superAdminFirmRoutes.js';
import superAdminAuthRoutes from '../routes/superAdminAuthRoutes.js';
import authRoutes from '../routes/authRoutes.js';
import clientRoutes from '../routes/clientRoutes.js';
import {
  createFirmWithAdmin,
  resendFirmAdminInvitation,
} from '../services/superAdminFirmService.js';
import { signAuthToken } from '../utils/jwt.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/super-admin/auth', superAdminAuthRoutes);
  app.use('/api/super-admin/firms', superAdminFirmRoutes);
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

async function apiRequest(baseUrl, path, { method = 'GET', cookie, body } = {}) {
  const csrfToken = crypto.randomBytes(16).toString('hex');
  const headers = {
    'Content-Type': 'application/json',
    Cookie: [cookie, `taxora_csrf=${csrfToken}`].filter(Boolean).join('; '),
    ...(method !== 'GET' ? { 'X-CSRF-Token': csrfToken } : {}),
  };
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('Phase 14.5.1: Super Admin Firm Management Backend', async (t) => {
  await connectDatabase();

  const app = createTestApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const ts = Date.now();
  const createdFirmIds = [];
  const createdUserIds = [];
  let superAdmin = null;
  let caFirmA = null;
  let caAdminA = null;

  try {
    superAdmin = await SuperAdmin.create({
      name: 'Firm Mgmt Super Admin',
      email: `super.firms.${ts}@taxora.test`,
      password: 'SuperPassword123!',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });

    caFirmA = await Firm.create({
      firmCode: `TMPA_${ts}`,
      firmName: 'Non Super Admin Firm',
      email: `nonsuper.${ts}@taxora.test`,
      status: 'ACTIVE',
    });
    createdFirmIds.push(caFirmA._id);

    caAdminA = await User.create({
      name: 'Normal CA Admin',
      email: `ca.nonsuper.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: caFirmA._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    createdUserIds.push(caAdminA._id);

    const superCookie = `taxora_super_admin_token=${signAuthToken({
      superAdminId: superAdmin._id.toString(),
      role: 'SUPER_ADMIN',
      scope: 'SUPER_ADMIN',
    })}`;
    const caCookie = `taxora_token=${signAuthToken({
      userId: caAdminA._id.toString(),
      role: 'ADMIN',
    })}`;

    await t.test('1-2. Super Admin can list firms; non-SuperAdmin cannot', async () => {
      const saRes = await apiRequest(
        baseUrl,
        `/super-admin/firms?search=${encodeURIComponent(caFirmA.firmCode)}`,
        { cookie: superCookie }
      );
      assert.equal(saRes.status, 200);
      assert.ok(saRes.data.items.some((f) => f.firmCode === caFirmA.firmCode));

      const caRes = await apiRequest(baseUrl, '/super-admin/firms', { cookie: caCookie });
      assert.equal(caRes.status, 401);

      const caTokenInSuperCookie = caCookie.replace('taxora_token=', 'taxora_super_admin_token=');
      const caSpoofRes = await apiRequest(baseUrl, '/super-admin/firms', {
        cookie: caTokenInSuperCookie,
      });
      assert.equal(caSpoofRes.status, 403);

      const unauthRes = await apiRequest(baseUrl, '/super-admin/firms');
      assert.equal(unauthRes.status, 401);
    });

    let provisionedFirmId = null;
    let provisionedAdminId = null;

    await t.test('3-7. Create firm atomically, ignore spoofed firmId, prevent duplicate admin email, and isolate metrics', async () => {
      const spoofedFirmId = new mongoose.Types.ObjectId().toString();
      const adminEmail = `new.firm.admin.${ts}@taxora.test`;

      const createRes = await apiRequest(baseUrl, '/super-admin/firms', {
        method: 'POST',
        cookie: superCookie,
        body: {
          firmId: spoofedFirmId,
          firmCode: 'HACK-999',
          status: 'DISABLED',
          firmName: `Test Provisioned Firm ${ts}`,
          email: `firm.contact.${ts}@taxora.test`,
          phone: '+91 99999 00000',
          adminName: 'Provisioned Admin',
          adminEmail,
        },
      });

      assert.equal(createRes.status, 201);
      assert.equal(createRes.data.success, true);
      assert.notEqual(createRes.data.firm.id, spoofedFirmId);
      assert.match(createRes.data.firm.firmCode, /^TXF-\d{3,}$/);
      assert.equal(createRes.data.firm.status, 'ACTIVE');
      assert.equal(createRes.data.firm.createdBy, superAdmin._id.toString());
      assert.equal(createRes.data.admin.role, 'ADMIN');
      assert.equal(createRes.data.admin.accountStatus, 'INVITED');
      assert.equal(createRes.data.admin.password, undefined);
      assert.equal(createRes.data.invitation.token, undefined);

      provisionedFirmId = createRes.data.firm.id;
      provisionedAdminId = createRes.data.admin.id;
      createdFirmIds.push(new mongoose.Types.ObjectId(provisionedFirmId));
      createdUserIds.push(new mongoose.Types.ObjectId(provisionedAdminId));

      // Verify Admin belongs to new Firm and no fake Client was created
      const dbAdmin = await User.findById(provisionedAdminId).lean();
      assert.equal(dbAdmin.firmId.toString(), provisionedFirmId);
      const fakeClient = await Client.countDocuments({ firmId: provisionedFirmId });
      assert.equal(fakeClient, 0);

      // Duplicate admin email rejected safely (409)
      const dupRes = await apiRequest(baseUrl, '/super-admin/firms', {
        method: 'POST',
        cookie: superCookie,
        body: {
          firmName: 'Duplicate Admin Firm',
          email: `dup.${ts}@taxora.test`,
          adminName: 'Dup Admin',
          adminEmail: adminEmail.toUpperCase(),
        },
      });
      assert.equal(dupRes.status, 409);

      // Details & Usage show only this firm's metrics (0 clients/docs)
      const detailsRes = await apiRequest(baseUrl, `/super-admin/firms/${provisionedFirmId}`, {
        cookie: superCookie,
      });
      assert.equal(detailsRes.status, 200);
      assert.equal(detailsRes.data.metrics.clientCount, 0);
      assert.equal(detailsRes.data.metrics.documentCount, 0);

      const usageRes = await apiRequest(baseUrl, `/super-admin/firms/${provisionedFirmId}/usage`, {
        cookie: superCookie,
      });
      assert.equal(usageRes.status, 200);
      assert.equal(usageRes.data.usage.totalClients, 0);
      assert.equal(usageRes.data.usage.measurementSource, 'DATABASE_METADATA');
    });

    await t.test('9-10. Firm update works and protected fields cannot be mass-assigned', async () => {
      const updRes = await apiRequest(baseUrl, `/super-admin/firms/${provisionedFirmId}`, {
        method: 'PATCH',
        cookie: superCookie,
        body: {
          firmName: `Updated Firm ${ts}`,
          phone: '+91 88888 11111',
          firmCode: 'TXF-99999',
          status: 'SUSPENDED',
          createdBy: new mongoose.Types.ObjectId().toString(),
        },
      });
      assert.equal(updRes.status, 200);
      assert.equal(updRes.data.firm.firmName, `Updated Firm ${ts}`);
      assert.equal(updRes.data.firm.phone, '+91 88888 11111');
      assert.notEqual(updRes.data.firm.firmCode, 'TXF-99999');
      assert.equal(updRes.data.firm.status, 'ACTIVE');
    });

    await t.test('11-13 & 16-17. Invitation failure recovery, activation, suspension, reactivation, and disablement', async () => {
      // Simulate failed email on creation & recover via resend
      const failTransport = {
        async sendMail() {
          throw new Error('Simulated SMTP outage');
        },
      };
      const recoverable = await createFirmWithAdmin({
        payload: {
          firmName: `Recoverable Firm ${ts}`,
          email: `rec.${ts}@taxora.test`,
          adminName: 'Recoverable Admin',
          adminEmail: `rec.admin.${ts}@taxora.test`,
        },
        superAdmin: { id: superAdmin._id.toString(), name: superAdmin.name, email: superAdmin.email },
        emailTransport: failTransport,
      });
      assert.equal(recoverable.invitation.emailStatus, 'FAILED');
      createdFirmIds.push(new mongoose.Types.ObjectId(recoverable.firm.id));
      createdUserIds.push(new mongoose.Types.ObjectId(recoverable.admin.id));

      let capturedActivationUrl = '';
      const okTransport = {
        async sendMail(opts) {
          const match = String(opts.text).match(/https?:\/\/\S+\/admin\/activate\/([a-f0-9]+)/i);
          capturedActivationUrl = match ? match[1] : '';
          return { messageId: '<ok@taxora.test>' };
        },
      };
      const resent = await resendFirmAdminInvitation({
        firmId: recoverable.firm.id,
        superAdmin: { id: superAdmin._id.toString(), name: superAdmin.name, email: superAdmin.email },
        emailTransport: okTransport,
      });
      assert.equal(resent.emailStatus, 'SENT');
      assert.ok(capturedActivationUrl);

      // Plaintext token must not be stored in MongoDB, and old invite must be invalidated
      const invitesInDb = await AdminInvitation.find({ firmId: recoverable.firm.id })
        .sort({ createdAt: 1 })
        .lean();
      assert.equal(invitesInDb.length, 2);
      assert.ok(invitesInDb[0].usedAt, 'Old invitation must be invalidated on resend');
      assert.equal(invitesInDb[1].usedAt, null);
      assert.notEqual(invitesInDb[1].hashedToken, capturedActivationUrl);

      // CSRF must be enforced on Super Admin POST/PATCH and admin invitation acceptance
      const noCsrfRes = await fetch(`${baseUrl}/super-admin/firms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: superCookie },
        body: JSON.stringify({ firmName: 'No CSRF', email: 'a@b.com', adminName: 'A', adminEmail: 'b@c.com' }),
      });
      assert.equal(noCsrfRes.status, 403);

      // Activate admin via public invitation endpoint
      const valRes = await apiRequest(baseUrl, `/auth/admin-invitations/${capturedActivationUrl}`);
      assert.equal(valRes.status, 200);
      assert.equal(valRes.data.firmCode, recoverable.firm.firmCode);

      const actRes = await apiRequest(baseUrl, '/auth/admin-invitations/accept', {
        method: 'POST',
        body: {
          token: capturedActivationUrl,
          password: 'NewAdminPassword123!',
          confirmPassword: 'NewAdminPassword123!',
        },
      });
      assert.equal(actRes.status, 200);

      // Single-use enforcement: reusing token must fail (410)
      const reuseRes = await apiRequest(baseUrl, '/auth/admin-invitations/accept', {
        method: 'POST',
        body: {
          token: capturedActivationUrl,
          password: 'NewAdminPassword123!',
          confirmPassword: 'NewAdminPassword123!',
        },
      });
      assert.equal(reuseRes.status, 410);

      // Login after activation via /api/auth/login succeeds
      const loginRes = await apiRequest(baseUrl, '/auth/login', {
        method: 'POST',
        body: { email: recoverable.admin.email, password: 'NewAdminPassword123!' },
      });
      assert.equal(loginRes.status, 200);

      // Expired invitation token must be rejected (410)
      const expRaw = crypto.randomBytes(32).toString('hex');
      await AdminInvitation.create({
        firmId: recoverable.firm.id,
        userId: recoverable.admin.id,
        hashedToken: crypto.createHash('sha256').update(expRaw).digest('hex'),
        expiresAt: new Date(Date.now() - 60000),
        createdBy: superAdmin._id,
      });
      const expValRes = await apiRequest(baseUrl, `/auth/admin-invitations/${expRaw}`);
      assert.equal(expValRes.status, 410);

      const recAdminCookie = `taxora_token=${signAuthToken({
        userId: recoverable.admin.id,
        role: 'ADMIN',
      })}`;
      assert.equal((await apiRequest(baseUrl, '/clients', { cookie: recAdminCookie })).status, 200);

      // Suspend -> CA blocked (403), SuperAdmin still works (200)
      const suspRes = await apiRequest(baseUrl, `/super-admin/firms/${recoverable.firm.id}/status`, {
        method: 'PATCH',
        cookie: superCookie,
        body: { status: 'SUSPENDED', reason: 'Billing review' },
      });
      assert.equal(suspRes.status, 200);
      assert.equal((await apiRequest(baseUrl, '/clients', { cookie: recAdminCookie })).status, 403);
      assert.equal((await apiRequest(baseUrl, '/super-admin/firms', { cookie: superCookie })).status, 200);

      // Reactivate -> CA restored (200)
      const actFirmRes = await apiRequest(baseUrl, `/super-admin/firms/${recoverable.firm.id}/status`, {
        method: 'PATCH',
        cookie: superCookie,
        body: { status: 'ACTIVE' },
      });
      assert.equal(actFirmRes.status, 200);
      assert.equal((await apiRequest(baseUrl, '/clients', { cookie: recAdminCookie })).status, 200);

      // Disable -> CA blocked (403)
      const disRes = await apiRequest(baseUrl, `/super-admin/firms/${recoverable.firm.id}/status`, {
        method: 'PATCH',
        cookie: superCookie,
        body: { status: 'DISABLED' },
      });
      assert.equal(disRes.status, 200);
      assert.equal((await apiRequest(baseUrl, '/clients', { cookie: recAdminCookie })).status, 403);
    });

    await t.test('14-15 & 18. Concurrent firm creation generates unique codes, logs platform activity, disables /auth/setup, and preserves existing test firm', async () => {
      const [c1, c2] = await Promise.all([
        apiRequest(baseUrl, '/super-admin/firms', {
          method: 'POST',
          cookie: superCookie,
          body: {
            firmName: `Concurrent Firm 1 ${ts}`,
            email: `conc1.${ts}@taxora.test`,
            adminName: 'Conc Admin 1',
            adminEmail: `conc1.admin.${ts}@taxora.test`,
          },
        }),
        apiRequest(baseUrl, '/super-admin/firms', {
          method: 'POST',
          cookie: superCookie,
          body: {
            firmName: `Concurrent Firm 2 ${ts}`,
            email: `conc2.${ts}@taxora.test`,
            adminName: 'Conc Admin 2',
            adminEmail: `conc2.admin.${ts}@taxora.test`,
          },
        }),
      ]);

      assert.equal(c1.status, 201);
      assert.equal(c2.status, 201);
      assert.notEqual(c1.data.firm.firmCode, c2.data.firm.firmCode);
      createdFirmIds.push(
        new mongoose.Types.ObjectId(c1.data.firm.id),
        new mongoose.Types.ObjectId(c2.data.firm.id)
      );
      createdUserIds.push(
        new mongoose.Types.ObjectId(c1.data.admin.id),
        new mongoose.Types.ObjectId(c2.data.admin.id)
      );

      // Legacy public /auth/setup must be disabled (403)
      const setupRes = await apiRequest(baseUrl, '/auth/setup', {
        method: 'POST',
        body: { name: 'Hacker', email: `hack.${ts}@taxora.test`, password: 'Password123!' },
      });
      assert.equal(setupRes.status, 403);

      // Platform ActivityLogs recorded
      const logs = await ActivityLog.find({
        scope: 'PLATFORM',
        actionType: {
          $in: [
            'SUPER_ADMIN_FIRM_CREATED',
            'SUPER_ADMIN_FIRM_UPDATED',
            'SUPER_ADMIN_FIRM_STATUS_CHANGED',
            'SUPER_ADMIN_FIRM_ADMIN_CREATED',
          ],
        },
        userId: superAdmin._id,
      }).lean();
      assert.ok(logs.length >= 4);

      // Existing isolated test firm remains untouched
      const preservedFirm = await Firm.findById(caFirmA._id).lean();
      assert.equal(preservedFirm.firmCode, caFirmA.firmCode);
      assert.equal(preservedFirm.status, 'ACTIVE');
    });
  } finally {
    if (createdFirmIds.length) {
      await AdminInvitation.deleteMany({ firmId: { $in: createdFirmIds } });
      await ActivityLog.deleteMany({ firmId: { $in: createdFirmIds } });
      await Firm.deleteMany({ _id: { $in: createdFirmIds } });
    }
    if (createdUserIds.length) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (superAdmin) {
      await ActivityLog.deleteMany({ scope: 'PLATFORM', userId: superAdmin._id });
      await SuperAdmin.deleteOne({ _id: superAdmin._id });
    }
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
