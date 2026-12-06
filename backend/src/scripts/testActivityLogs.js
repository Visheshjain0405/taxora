import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

const BASE_URL = `http://localhost:${process.env.PORT || 5005}/api`;
const ORIGIN = 'http://localhost:5174';

let authCookie = '';
let csrfCookie = '';
let csrfToken = '';
let currentUserId = '';
let createdClientId = '';
let createdDocId = '';
let otherFirmLogId = '';

const uniq = crypto.randomBytes(4).toString('hex');

function parseCookies(setCookieHeaders = []) {
  const map = {};
  for (const header of setCookieHeaders) {
    const [pair] = header.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      map[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
    }
  }
  return map;
}

async function apiRequest(path, { method = 'GET', body, withAuth = true } = {}) {
  const headers = {
    Origin: ORIGIN,
    'Content-Type': 'application/json',
  };

  if (withAuth && authCookie) {
    headers.Cookie = `${authCookie}; ${csrfCookie}`;
    if (method !== 'GET') headers['X-CSRF-Token'] = csrfToken;
  } else if (csrfCookie) {
    headers.Cookie = csrfCookie;
    if (method !== 'GET') headers['X-CSRF-Token'] = csrfToken;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const rawCookies = res.headers.getSetCookie?.() || [];
  const parsed = parseCookies(rawCookies);
  if (parsed.taxora_token) authCookie = `taxora_token=${parsed.taxora_token}`;
  if (parsed.taxora_csrf) {
    csrfToken = parsed.taxora_csrf;
    csrfCookie = `taxora_csrf=${parsed.taxora_csrf}`;
  }

  const data = await res.json();
  return { status: res.status, data };
}

test('Taxora Phase 6: Activity Logs API & Coverage Verification', async (t) => {
  await connectDatabase();

  await t.test('1. Reject unauthenticated access to GET /api/activity-logs', async () => {
    const res = await apiRequest('/activity-logs', { withAuth: false });
    assert.equal(res.status, 401);
  });

  await t.test('2. Admin login records ADMIN_LOGIN activity', async () => {
    await apiRequest('/auth/csrf-token', { withAuth: false });
    const loginRes = await apiRequest('/auth/login', {
      method: 'POST',
      withAuth: false,
      body: {
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      },
    });
    assert.equal(loginRes.status, 200);
    currentUserId = loginRes.data.user.id;

    const logsRes = await apiRequest('/activity-logs?actionType=ADMIN_LOGIN&limit=5');
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.data.logs.length >= 1);
    assert.equal(logsRes.data.logs[0].actionType, 'ADMIN_LOGIN');
    assert.equal(logsRes.data.logs[0].userEmail, process.env.ADMIN_EMAIL.toLowerCase());
  });

  await t.test('3. Client & Document actions record logs and support filters/search/pagination', async () => {
    const cl = await apiRequest('/clients', {
      method: 'POST',
      body: {
        fullName: `Audit Client ${uniq}`,
        email: `audit.${uniq}@taxoratest.in`,
        phone: '+91 98200 44332',
        companyName: 'Audit Co',
        clientType: 'BUSINESS',
        address: '10, Audit St',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
      },
    });
    assert.equal(cl.status, 201);
    createdClientId = cl.data.client.id;

    const doc = await apiRequest('/documents', {
      method: 'POST',
      body: {
        clientId: createdClientId,
        title: `Audit Doc ${uniq}`,
        category: 'ITR',
        financialYear: '2026-27',
        assessmentYear: '2027-28',
      },
    });
    assert.equal(doc.status, 201);
    createdDocId = doc.data.document.id;

    // Filter by clientId
    const byClient = await apiRequest(`/activity-logs?clientId=${createdClientId}&page=1&limit=5`);
    assert.equal(byClient.status, 200);
    assert.ok(byClient.data.logs.length >= 2);
    assert.ok(byClient.data.summary.totalEvents >= 2);
    assert.ok(Array.isArray(byClient.data.actors));

    // Filter by documentId
    const byDoc = await apiRequest(`/activity-logs?documentId=${createdDocId}`);
    assert.equal(byDoc.status, 200);
    assert.equal(byDoc.data.logs.length, 1);
    assert.equal(byDoc.data.logs[0].actionType, 'CREATE_DOCUMENT');

    // Search + userId + date range
    const todayStr = new Date().toLocaleDateString('en-CA');
    const searchRes = await apiRequest(
      `/activity-logs?search=${encodeURIComponent(uniq)}&userId=${currentUserId}&startDate=${todayStr}&endDate=${todayStr}`
    );
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.logs.length >= 2);
  });

  await t.test('4. Enforce firm-level isolation on activity logs', async () => {
    const otherFirmLog = await ActivityLog.create({
      firmId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      userName: 'Other Firm User',
      userEmail: `other.${uniq}@firm.in`,
      userRole: 'ADMIN',
      action: 'Other firm secret event',
      actionType: 'ADMIN_LOGIN',
      details: `SECRET_${uniq}`,
    });
    otherFirmLogId = otherFirmLog._id.toString();

    const res = await apiRequest(`/activity-logs?search=${encodeURIComponent(`SECRET_${uniq}`)}`);
    assert.equal(res.status, 200);
    assert.equal(res.data.logs.length, 0);
  });

  await t.test('5. Logout records ADMIN_LOGOUT & cleanup test records', async () => {
    const logoutRes = await apiRequest('/auth/logout', { method: 'POST' });
    assert.equal(logoutRes.status, 200);

    const logoutLog = await ActivityLog.findOne({
      userId: currentUserId,
      actionType: 'ADMIN_LOGOUT',
    })
      .sort({ createdAt: -1 })
      .lean();
    assert.ok(logoutLog);

    await ActivityLog.deleteMany({
      $or: [
        { _id: otherFirmLogId },
        { clientId: createdClientId },
        { documentId: createdDocId },
      ],
    });
    await Document.deleteMany({ _id: createdDocId });
    await Client.deleteMany({ _id: createdClientId });
    await mongoose.disconnect();
  });
});
