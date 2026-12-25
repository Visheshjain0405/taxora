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
import { SuperAdmin } from '../models/SuperAdmin.js';
import { Feedback } from '../models/Feedback.js';
import { ActivityLog } from '../models/ActivityLog.js';
import feedbackRoutes from '../routes/feedbackRoutes.js';
import superAdminFeedbackRoutes from '../routes/superAdminFeedbackRoutes.js';
import { signAuthToken } from '../utils/jwt.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/feedback', feedbackRoutes);
  app.use('/api/super-admin/feedback', superAdminFeedbackRoutes);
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

test('Phase 14.8: Feedback & Feature Request Management', async (t) => {
  await connectDatabase();

  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const createdFirmIds = [];
  const createdUserIds = [];
  const createdFeedbackIds = [];
  let superAdminDoc = null;

  const app = createTestApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    superAdminDoc = await SuperAdmin.create({
      name: `Feedback SA ${suffix}`,
      email: `fb-sa-${suffix.toLowerCase()}@taxora.test`,
      password: '$2a$10$testhashplaceholderfortestsuiteonly000000000000000',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });
    const superCookie = `taxora_super_admin_token=${signAuthToken({
      superAdminId: superAdminDoc._id.toString(),
      role: 'SUPER_ADMIN',
      scope: 'SUPER_ADMIN',
    })}`;

    const firmA = await Firm.create({
      firmCode: `FBA-${suffix}`,
      firmName: `Feedback Firm A ${suffix}`,
      email: `fba-${suffix.toLowerCase()}@taxora.test`,
      status: 'ACTIVE',
    });
    const firmB = await Firm.create({
      firmCode: `FBB-${suffix}`,
      firmName: `Feedback Firm B ${suffix}`,
      email: `fbb-${suffix.toLowerCase()}@taxora.test`,
      status: 'ACTIVE',
    });
    createdFirmIds.push(firmA._id, firmB._id);

    const adminA = await User.create({
      name: `Admin A ${suffix}`,
      email: `fb-admin-a-${suffix.toLowerCase()}@taxora.test`,
      password: '$2a$10$testhashplaceholderfortestsuiteonly000000000000000',
      role: 'ADMIN',
      firmId: firmA._id,
      status: 'ACTIVE',
    });
    const adminB = await User.create({
      name: `Admin B ${suffix}`,
      email: `fb-admin-b-${suffix.toLowerCase()}@taxora.test`,
      password: '$2a$10$testhashplaceholderfortestsuiteonly000000000000000',
      role: 'ADMIN',
      firmId: firmB._id,
      status: 'ACTIVE',
    });
    const clientA = await User.create({
      name: `Client A ${suffix}`,
      email: `fb-client-a-${suffix.toLowerCase()}@taxora.test`,
      password: '$2a$10$testhashplaceholderfortestsuiteonly000000000000000',
      role: 'CLIENT',
      firmId: firmA._id,
      status: 'ACTIVE',
    });
    createdUserIds.push(adminA._id, adminB._id, clientA._id);

    const adminACookie = `taxora_token=${signAuthToken({
      userId: adminA._id.toString(),
      role: 'ADMIN',
    })}`;
    const adminBCookie = `taxora_token=${signAuthToken({
      userId: adminB._id.toString(),
      role: 'ADMIN',
    })}`;
    const clientACookie = `taxora_token=${signAuthToken({
      userId: clientA._id.toString(),
      role: 'CLIENT',
    })}`;

    let feedbackAId = '';
    let feedbackBId = '';

    await t.test('1. CA Admin creates feedback, enforces validation, and ignores spoofed fields', async () => {
      const unauth = await apiRequest(baseUrl, '/api/feedback');
      assert.equal(unauth.status, 401);

      const clientForbidden = await apiRequest(baseUrl, '/api/feedback', {
        cookie: clientACookie,
      });
      assert.equal(clientForbidden.status, 403);

      const missingTitle = await apiRequest(baseUrl, '/api/feedback', {
        method: 'POST',
        cookie: adminACookie,
        body: { description: 'Valid detailed description text.', category: 'BUG_REPORT' },
      });
      assert.equal(missingTitle.status, 400);

      const missingDesc = await apiRequest(baseUrl, '/api/feedback', {
        method: 'POST',
        cookie: adminACookie,
        body: { title: 'Valid Title', category: 'BUG_REPORT' },
      });
      assert.equal(missingDesc.status, 400);

      const badCat = await apiRequest(baseUrl, '/api/feedback', {
        method: 'POST',
        cookie: adminACookie,
        body: {
          title: 'Valid Title',
          description: 'Valid detailed description text.',
          category: 'INVALID_CAT',
        },
      });
      assert.equal(badCat.status, 400);

      const badPrio = await apiRequest(baseUrl, '/api/feedback', {
        method: 'POST',
        cookie: adminACookie,
        body: {
          title: 'Valid Title',
          description: 'Valid detailed description text.',
          category: 'BUG_REPORT',
          priority: 'URGENT',
        },
      });
      assert.equal(badPrio.status, 400);

      // Spoofed firmId, status, adminResponse, internalNotes must be ignored
      const createA = await apiRequest(baseUrl, '/api/feedback', {
        method: 'POST',
        cookie: adminACookie,
        body: {
          firmId: firmB._id.toString(),
          status: 'COMPLETED',
          adminResponse: 'Hacked response',
          internalNotes: 'Hacked notes',
          title: `Bulk export CSV ${suffix}`,
          description: 'Need bulk CSV export for GST filing records.',
          category: 'FEATURE_REQUEST',
        },
      });
      assert.equal(createA.status, 201);
      assert.equal(createA.data.feedback.priority, 'MEDIUM');
      assert.equal(createA.data.feedback.status, 'NEW');
      assert.equal(createA.data.feedback.adminResponse, '');
      assert.equal(createA.data.feedback.internalNotes, undefined);
      feedbackAId = createA.data.feedback.id;
      createdFeedbackIds.push(feedbackAId);

      const createB = await apiRequest(baseUrl, '/api/feedback', {
        method: 'POST',
        cookie: adminBCookie,
        body: {
          title: `Firm B Bug ${suffix}`,
          description: 'Filter resets unexpectedly on page change.',
          category: 'BUG_REPORT',
          priority: 'HIGH',
        },
      });
      assert.equal(createB.status, 201);
      feedbackBId = createB.data.feedback.id;
      createdFeedbackIds.push(feedbackBId);
    });

    await t.test('2. Enforces firm isolation and hides internalNotes from CA Admin', async () => {
      const listA = await apiRequest(baseUrl, '/api/feedback', { cookie: adminACookie });
      assert.equal(listA.status, 200);
      assert.equal(listA.data.feedback.length, 1);
      assert.equal(listA.data.feedback[0].id, feedbackAId);
      assert.equal(listA.data.feedback[0].internalNotes, undefined);

      const crossRead = await apiRequest(baseUrl, `/api/feedback/${feedbackBId}`, {
        cookie: adminACookie,
      });
      assert.equal(crossRead.status, 404);

      const caToSuper = await apiRequest(baseUrl, '/api/super-admin/feedback', {
        cookie: adminACookie,
      });
      assert.equal(caToSuper.status, 401);
    });

    await t.test('3. Super Admin overview, search, filters, sorting, and pagination work', async () => {
      const [ovRes, listRes, paged1, paged2] = await Promise.all([
        apiRequest(baseUrl, '/api/super-admin/feedback/overview', { cookie: superCookie }),
        apiRequest(
          baseUrl,
          `/api/super-admin/feedback?search=${encodeURIComponent(suffix)}&category=BUG_REPORT&priority=HIGH`,
          { cookie: superCookie }
        ),
        apiRequest(
          baseUrl,
          `/api/super-admin/feedback?search=${encodeURIComponent(suffix)}&page=1&limit=1&sortBy=createdAt&sortOrder=asc`,
          { cookie: superCookie }
        ),
        apiRequest(
          baseUrl,
          `/api/super-admin/feedback?search=${encodeURIComponent(suffix)}&page=2&limit=1&sortBy=createdAt&sortOrder=asc`,
          { cookie: superCookie }
        ),
      ]);

      assert.equal(ovRes.status, 200);
      assert.ok(ovRes.data.overview.total >= 2);
      assert.ok(ovRes.data.overview.new >= 2);

      assert.equal(listRes.status, 200);
      assert.equal(listRes.data.feedback.length, 1);
      assert.equal(listRes.data.feedback[0].id, feedbackBId);
      assert.equal(listRes.data.feedback[0].firm.firmCode, firmB.firmCode);

      assert.equal(paged1.status, 200);
      assert.equal(paged2.status, 200);
      assert.equal(paged1.data.feedback.length, 1);
      assert.equal(paged2.data.feedback.length, 1);
      assert.notEqual(paged1.data.feedback[0].id, paged2.data.feedback[0].id);
    });

    await t.test('4. Super Admin updates status, priority, response, and internalNotes; rejects invalid IDs', async () => {
      const badId = await apiRequest(baseUrl, '/api/super-admin/feedback/not-an-id', {
        cookie: superCookie,
      });
      assert.equal(badId.status, 400);

      const badStatus = await apiRequest(baseUrl, `/api/super-admin/feedback/${feedbackAId}`, {
        method: 'PATCH',
        cookie: superCookie,
        body: { status: 'INVALID_STATUS' },
      });
      assert.equal(badStatus.status, 400);

      const updateRes = await apiRequest(baseUrl, `/api/super-admin/feedback/${feedbackAId}`, {
        method: 'PATCH',
        cookie: superCookie,
        body: {
          status: 'PLANNED',
          priority: 'HIGH',
          adminResponse: 'Planned for our upcoming Q1 release.',
          internalNotes: 'Secret triage note for engineering only.',
        },
      });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.data.feedback.status, 'PLANNED');
      assert.equal(updateRes.data.feedback.priority, 'HIGH');
      assert.equal(
        updateRes.data.feedback.adminResponse,
        'Planned for our upcoming Q1 release.'
      );
      assert.equal(
        updateRes.data.feedback.internalNotes,
        'Secret triage note for engineering only.'
      );

      // CA Admin sees adminResponse and updated status, NEVER internalNotes
      const firmRead = await apiRequest(baseUrl, `/api/feedback/${feedbackAId}`, {
        cookie: adminACookie,
      });
      assert.equal(firmRead.status, 200);
      assert.equal(firmRead.data.feedback.status, 'PLANNED');
      assert.equal(
        firmRead.data.feedback.adminResponse,
        'Planned for our upcoming Q1 release.'
      );
      assert.equal(firmRead.data.feedback.internalNotes, undefined);

      // ActivityLogs recorded
      const [firmLogs, platformLogs] = await Promise.all([
        ActivityLog.find({ firmId: firmA._id, actionType: 'FEEDBACK_CREATED' }).lean(),
        ActivityLog.find({
          scope: 'PLATFORM',
          userId: superAdminDoc._id,
          actionType: { $in: ['FEEDBACK_STATUS_UPDATED', 'FEEDBACK_RESPONSE_UPDATED'] },
        }).lean(),
      ]);
      assert.equal(firmLogs.length, 1);
      assert.equal(platformLogs.length, 2);
    });
  } finally {
    if (createdFeedbackIds.length) {
      await Feedback.deleteMany({ _id: { $in: createdFeedbackIds } });
    }
    if (createdFirmIds.length) {
      await ActivityLog.deleteMany({ firmId: { $in: createdFirmIds } });
      await Firm.deleteMany({ _id: { $in: createdFirmIds } });
    }
    if (createdUserIds.length) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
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

