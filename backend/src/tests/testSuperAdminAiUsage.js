import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import authRoutes from '../routes/authRoutes.js';
import superAdminAuthRoutes from '../routes/superAdminAuthRoutes.js';
import superAdminAiUsageRoutes from '../routes/superAdminAiUsageRoutes.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { AiUsageRecord } from '../models/AiUsageRecord.js';
import { AiPlatformConfig } from '../models/AiPlatformConfig.js';
import { STORAGE_PROVIDER } from '../services/storageService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

async function startTestServer() {
  const testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());
  testApp.use('/api/auth', authRoutes);
  testApp.use('/api/super-admin/auth', superAdminAuthRoutes);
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

test('Taxora Phase 20.1: Super Admin Gemini AI Usage & Config Management', async (t) => {
  await connectDatabase();
  const { server, baseUrl } = await startTestServer();
  const ts = Date.now();

  let superAdmin = null;
  let firmA = null;
  let firmB = null;
  let adminA = null;
  let clientA = null;
  let clientB = null;
  let docA = null;
  let docB = null;

  let superCookie = '';
  let superCsrf = '';
  let adminCookie = '';

  try {
    await t.test('1. Setup Super Admin, two firms, CA Admin, and cross-firm usage records', async () => {
      superAdmin = await SuperAdmin.create({
        name: 'Super AI Tester',
        email: `super-ai-${ts}@taxora.test`,
        password: 'SuperAiPassword123!',
        status: 'ACTIVE',
      });

      firmA = await Firm.create({
        firmCode: `TXSA-A-${ts}`,
        firmName: 'Super AI Firm A',
        email: `sfa-${ts}@taxora.test`,
        status: 'ACTIVE',
      });
      firmB = await Firm.create({
        firmCode: `TXSA-B-${ts}`,
        firmName: 'Super AI Firm B',
        email: `sfb-${ts}@taxora.test`,
        status: 'ACTIVE',
      });

      adminA = await User.create({
        firmId: firmA._id,
        name: 'CA Admin A',
        email: `ca-admin-${ts}@taxora.test`,
        password: 'CaAdminPassword123!',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
      });

      clientA = await Client.create({
        firmId: firmA._id,
        clientId: `TXC-SA-${ts}`,
        fullName: 'Client A',
        email: `cla-${ts}@taxora.test`,
        phone: '9876543210',
        clientType: 'INDIVIDUAL',
        address: '101 Street',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
        status: 'ACTIVE',
        createdBy: adminA._id,
      });

      clientB = await Client.create({
        firmId: firmB._id,
        clientId: `TXC-SB-${ts}`,
        fullName: 'Client B',
        email: `clb-${ts}@taxora.test`,
        phone: '9876543211',
        clientType: 'INDIVIDUAL',
        address: '202 Street',
        city: 'Pune',
        state: 'Maharashtra',
        pinCode: '411001',
        status: 'ACTIVE',
        createdBy: adminA._id,
      });

      docA = await Document.create({
        firmId: firmA._id,
        clientId: clientA._id,
        title: 'Firm A Doc',
        category: 'ITR',
        status: 'ACTIVE',
        uploadStatus: 'UPLOADED',
        storageProvider: STORAGE_PROVIDER,
        fileName: 'a.pdf',
        uploadedBy: adminA._id,
      });

      docB = await Document.create({
        firmId: firmB._id,
        clientId: clientB._id,
        title: 'Firm B Doc',
        category: 'GST_RETURN',
        status: 'ACTIVE',
        uploadStatus: 'UPLOADED',
        storageProvider: STORAGE_PROVIDER,
        fileName: 'b.pdf',
        uploadedBy: adminA._id,
      });

      await AiUsageRecord.create([
        {
          firmId: firmA._id,
          userId: adminA._id,
          batchId: `TXB-SA-${ts}`,
          jobId: `TXAI-SA-${ts}`,
          documentId: docA._id,
          modelId: 'gemini-2.5-flash',
          usageAvailable: true,
          inputTokens: 1000,
          outputTokens: 200,
          totalTokens: 1200,
          status: 'SUCCESS',
          estimatedCostUsd: 0.0008,
          estimatedCostInr: 0.068,
          exchangeRateUsdToInr: 85,
        },
        {
          firmId: firmB._id,
          userId: adminA._id,
          batchId: `TXB-SB-${ts}`,
          jobId: `TXAI-SB-${ts}`,
          documentId: docB._id,
          modelId: 'gemini-2.5-flash-lite',
          usageAvailable: false,
          status: 'FAILED',
          errorCategory: 'RATE_LIMIT',
        },
      ]);

      // Login Super Admin
      const csrfSuperRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
      const csrfSuperCookie = csrfSuperRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      const { csrfToken: initSuperCsrf } = await csrfSuperRes.json();
      const loginSuper = await fetch(`${baseUrl}/api/super-admin/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: csrfSuperCookie,
          'X-CSRF-Token': initSuperCsrf,
        },
        body: JSON.stringify({ email: superAdmin.email, password: 'SuperAiPassword123!' }),
      });
      assert.equal(loginSuper.status, 200);
      const cookieMap = new Map();
      for (const raw of csrfSuperRes.headers.getSetCookie()) {
        const [nv] = raw.split(';');
        const eq = nv.indexOf('=');
        if (eq > 0) cookieMap.set(nv.slice(0, eq), nv);
      }
      for (const raw of loginSuper.headers.getSetCookie()) {
        const [nv] = raw.split(';');
        const eq = nv.indexOf('=');
        if (eq > 0) cookieMap.set(nv.slice(0, eq), nv);
      }
      superCookie = Array.from(cookieMap.values()).join('; ');
      const lsData = await loginSuper.json();
      superCsrf = lsData.csrfToken || initSuperCsrf;

      // Login CA Admin A
      const csrfAdminRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
      const csrfAdminCookie = csrfAdminRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      const { csrfToken: initAdminCsrf } = await csrfAdminRes.json();
      const loginAdmin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: csrfAdminCookie,
          'X-CSRF-Token': initAdminCsrf,
        },
        body: JSON.stringify({ email: adminA.email, password: 'CaAdminPassword123!' }),
      });
      assert.equal(loginAdmin.status, 200);
      adminCookie = [csrfAdminCookie, ...loginAdmin.headers.getSetCookie().map((c) => c.split(';')[0])].join('; ');
    });

    await t.test('2. CA Admin & unauthenticated requests are rejected from Super Admin AI usage endpoints', async () => {
      const unauth = await fetch(`${baseUrl}/api/super-admin/ai-usage/overview`);
      assert.equal(unauth.status, 401);

      const caOverview = await fetch(`${baseUrl}/api/super-admin/ai-usage/overview`, {
        headers: { Cookie: adminCookie },
      });
      assert.ok(caOverview.status === 401 || caOverview.status === 403);

      const caConfig = await fetch(`${baseUrl}/api/super-admin/ai-usage/config`, {
        headers: { Cookie: adminCookie },
      });
      assert.ok(caConfig.status === 401 || caConfig.status === 403);
    });

    await t.test('3. Super Admin overview, firms, trends, records, and filters return cross-firm analytics', async () => {
      const ovRes = await fetch(`${baseUrl}/api/super-admin/ai-usage/overview`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(ovRes.status, 200);
      const ovData = await ovRes.json();
      assert.ok(ovData.summary.totalRequests >= 2);
      assert.ok(ovData.byFirm.some((f) => f.firmId === firmA._id.toString()));
      assert.ok(ovData.byFirm.some((f) => f.firmId === firmB._id.toString()));
      assert.ok(ovData.byBatch.some((b) => b.batchId === `TXB-SA-${ts}`));

      const firmsRes = await fetch(
        `${baseUrl}/api/super-admin/ai-usage/firms?firmId=${firmA._id}`,
        { headers: { Cookie: superCookie } }
      );
      assert.equal(firmsRes.status, 200);
      const firmsData = await firmsRes.json();
      assert.equal(firmsData.firms.length, 1);
      assert.equal(firmsData.firms[0].firmCode, `TXSA-A-${ts}`);

      const failedRecs = await fetch(
        `${baseUrl}/api/super-admin/ai-usage/records?status=FAILED&modelId=gemini-2.5-flash-lite`,
        { headers: { Cookie: superCookie } }
      );
      assert.equal(failedRecs.status, 200);
      const failedData = await failedRecs.json();
      assert.ok(failedData.items.some((r) => r.errorCategory === 'RATE_LIMIT'));

      const trendsRes = await fetch(`${baseUrl}/api/super-admin/ai-usage/trends`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(trendsRes.status, 200);
      const trendsData = await trendsRes.json();
      assert.ok(Array.isArray(trendsData.daily));
      assert.ok(Array.isArray(trendsData.monthly));
      assert.ok(trendsData.daily.length >= 1);
      assert.ok(trendsData.monthly.length >= 1);
    });

    await t.test('4. Super Admin can read and update global Gemini configuration & rate cards', async () => {
      const getCfg = await fetch(`${baseUrl}/api/super-admin/ai-usage/config`, {
        headers: { Cookie: superCookie },
      });
      assert.equal(getCfg.status, 200);
      const cfgData = await getCfg.json();
      assert.equal(cfgData.activeModel, 'gemini-3.1-flash-lite');

      // CSRF required on PATCH
      const noCsrf = await fetch(`${baseUrl}/api/super-admin/ai-usage/config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: superCookie },
        body: JSON.stringify({ maxConcurrency: 3 }),
      });
      assert.equal(noCsrf.status, 403);

      const patchCfg = await fetch(`${baseUrl}/api/super-admin/ai-usage/config`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: superCookie,
          'X-CSRF-Token': superCsrf,
        },
        body: JSON.stringify({
          maxConcurrency: 3,
          usdToInrRate: 86.5,
          maxEstimatedCostInr: 2500,
        }),
      });
      assert.equal(patchCfg.status, 200);
      const patched = await patchCfg.json();
      assert.equal(patched.maxConcurrency, 3);
      assert.equal(patched.usdToInrRate, 86.5);
      assert.equal(patched.maxEstimatedCostInr, 2500);
    });
  } finally {
    await Promise.all([
      AiPlatformConfig.deleteMany({ configKey: 'GLOBAL_GEMINI_CONFIG' }),
      firmA ? AiUsageRecord.deleteMany({ firmId: firmA._id }) : null,
      firmB ? AiUsageRecord.deleteMany({ firmId: firmB._id }) : null,
      firmA ? Document.deleteMany({ firmId: firmA._id }) : null,
      firmB ? Document.deleteMany({ firmId: firmB._id }) : null,
      firmA ? Client.deleteMany({ firmId: firmA._id }) : null,
      firmB ? Client.deleteMany({ firmId: firmB._id }) : null,
      firmA ? User.deleteMany({ firmId: firmA._id }) : null,
      firmA ? Firm.deleteMany({ _id: firmA._id }) : null,
      firmB ? Firm.deleteMany({ _id: firmB._id }) : null,
      superAdmin ? SuperAdmin.deleteMany({ _id: superAdmin._id }) : null,
    ]);
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
