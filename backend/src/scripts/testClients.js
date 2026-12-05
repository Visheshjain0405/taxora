import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Client } from '../models/Client.js';
import { ActivityLog } from '../models/ActivityLog.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

const BASE_URL = `http://localhost:${process.env.PORT || 5005}/api`;
const ORIGIN = 'http://localhost:5174';

let authCookie = '';
let csrfCookie = '';
let csrfToken = '';
let createdClientId = '';
let createdClientRefId = '';
let otherFirmClientId = '';
const uniq = crypto.randomBytes(4).toString('hex');
const testEmail = `test.client.${uniq}@taxoratest.in`;
const otherFirmEmail = `other.firm.${uniq}@taxoratest.in`;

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
    if (method !== 'GET') {
      headers['X-CSRF-Token'] = csrfToken;
    }
  } else if (csrfCookie) {
    headers.Cookie = csrfCookie;
    if (method !== 'GET') {
      headers['X-CSRF-Token'] = csrfToken;
    }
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

test('Taxora Phase 3: Client Management API Verification', async (t) => {
  await connectDatabase();

  await t.test('1. Reject unauthorized API access without session cookie', async () => {
    const res = await apiRequest('/clients', { withAuth: false });
    assert.equal(res.status, 401);
    assert.equal(res.data.success, false);
  });

  await t.test('2. Authenticate admin session', async () => {
    const csrfRes = await apiRequest('/auth/csrf-token', { withAuth: false });
    assert.equal(csrfRes.status, 200);

    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    assert.ok(email && password, 'ADMIN_EMAIL and ADMIN_PASSWORD must be set in backend/.env');

    const loginRes = await apiRequest('/auth/login', {
      method: 'POST',
      withAuth: false,
      body: { email, password },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.success, true);
    assert.ok(loginRes.data.user.firmId);
  });

  await t.test('3. Create client (ignores spoofed firmId, auto-generates clientId)', async () => {
    const fakeFirmId = new mongoose.Types.ObjectId().toString();
    const res = await apiRequest('/clients', {
      method: 'POST',
      body: {
        firmId: fakeFirmId,
        fullName: 'Test Integration Client',
        email: testEmail,
        phone: '+91 98200 99887',
        companyName: 'Test Integration Pvt Ltd',
        clientType: 'BUSINESS',
        panNumber: 'AABCT1234K',
        address: '101, Test Tower',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
        notes: 'Automated phase 3 test client',
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.success, true);
    assert.ok(res.data.client.clientId.startsWith('TXC-'));
    createdClientId = res.data.client.id;
    createdClientRefId = res.data.client.clientId;
  });

  await t.test('4. Prevent duplicate client email within same firm', async () => {
    const res = await apiRequest('/clients', {
      method: 'POST',
      body: {
        fullName: 'Duplicate Client',
        email: testEmail,
        phone: '+91 98200 11111',
        companyName: 'Dup Co',
        clientType: 'INDIVIDUAL',
        address: '102, Test Tower',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
      },
    });
    assert.equal(res.status, 409);
  });

  await t.test('5. Update client & verify PAN masking in list endpoint', async () => {
    const updateRes = await apiRequest(`/clients/${createdClientId}`, {
      method: 'PUT',
      body: {
        city: 'Pune',
        notes: 'Updated city to Pune',
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.client.city, 'Pune');

    const listRes = await apiRequest(`/clients?search=${encodeURIComponent(testEmail)}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.clients.length, 1);
    assert.equal(listRes.data.clients[0].panNumber, undefined);
    assert.equal(listRes.data.clients[0].panMasked, 'XXXXXX234K');
  });

  await t.test('6. Search by name, email, phone, company, clientId (case-insensitive) + filters + empty state', async () => {
    const byName = await apiRequest('/clients?search=test%20integration%20client');
    assert.equal(byName.status, 200);
    assert.ok(byName.data.clients.some((c) => c.id === createdClientId));

    const byPhone = await apiRequest('/clients?search=99887');
    assert.equal(byPhone.status, 200);
    assert.ok(byPhone.data.clients.some((c) => c.id === createdClientId));

    const byCompany = await apiRequest('/clients?search=TEST%20INTEGRATION%20PVT');
    assert.equal(byCompany.status, 200);
    assert.ok(byCompany.data.clients.some((c) => c.id === createdClientId));

    const byClientId = await apiRequest(
      `/clients?search=${encodeURIComponent(createdClientRefId.toLowerCase())}`
    );
    assert.equal(byClientId.status, 200);
    assert.equal(byClientId.data.clients.length, 1);
    assert.equal(byClientId.data.clients[0].id, createdClientId);

    const combined = await apiRequest(
      `/clients?search=${encodeURIComponent(testEmail)}&status=ACTIVE&clientType=BUSINESS&page=1&limit=1`
    );
    assert.equal(combined.status, 200);
    assert.equal(combined.data.pagination.page, 1);
    assert.equal(combined.data.pagination.limit, 1);
    assert.equal(combined.data.pagination.total, 1);
    assert.equal(combined.data.clients.length, 1);

    const noResults = await apiRequest('/clients?search=nonexistent_client_xyz_99999');
    assert.equal(noResults.status, 200);
    assert.equal(noResults.data.clients.length, 0);
    assert.equal(noResults.data.pagination.total, 0);
  });

  await t.test('7. Client details includes recentActivity and documentStats', async () => {
    const res = await apiRequest(`/clients/${createdClientId}`);
    assert.equal(res.status, 200);
    assert.equal(res.data.client.id, createdClientId);
    assert.ok(Array.isArray(res.data.recentActivity));
    assert.ok(res.data.recentActivity.length >= 2);
    assert.equal(res.data.documentStats.totalDocuments, 0);
  });

  await t.test('8. Activate / Deactivate client status', async () => {
    const deactivate = await apiRequest(`/clients/${createdClientId}/status`, {
      method: 'PATCH',
      body: { status: 'INACTIVE' },
    });
    assert.equal(deactivate.status, 200);
    assert.equal(deactivate.data.client.status, 'INACTIVE');

    const activate = await apiRequest(`/clients/${createdClientId}/status`, {
      method: 'PATCH',
      body: { status: 'ACTIVE' },
    });
    assert.equal(activate.status, 200);
    assert.equal(activate.data.client.status, 'ACTIVE');
  });

  await t.test('9. Reject cross-firm access', async () => {
    const otherFirmId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();
    const otherClient = await Client.create({
      firmId: otherFirmId,
      createdBy: otherUserId,
      fullName: 'Other Firm Client',
      email: otherFirmEmail,
      phone: '+91 99999 00000',
      companyName: 'Other Firm Co',
      clientType: 'BUSINESS',
      address: '99, Other St',
      city: 'Delhi',
      state: 'Delhi',
      pinCode: '110001',
    });
    otherFirmClientId = otherClient._id.toString();

    const getRes = await apiRequest(`/clients/${otherFirmClientId}`);
    assert.equal(getRes.status, 404);

    const putRes = await apiRequest(`/clients/${otherFirmClientId}`, {
      method: 'PUT',
      body: { city: 'Hacked' },
    });
    assert.equal(putRes.status, 404);
  });

  await t.test('10. Soft delete / archive client & cleanup test records', async () => {
    const delRes = await apiRequest(`/clients/${createdClientId}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.archived, true);

    const afterDel = await apiRequest(`/clients/${createdClientId}`);
    assert.equal(afterDel.status, 404);

    await ActivityLog.deleteMany({ clientId: { $in: [createdClientId, otherFirmClientId] } });
    await Client.deleteMany({ _id: { $in: [createdClientId, otherFirmClientId] } });
    await mongoose.disconnect();
  });
});
