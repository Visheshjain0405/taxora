import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { ActivityLog } from '../models/ActivityLog.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

const BASE_URL = `http://localhost:${process.env.PORT || 5005}/api`;
const ORIGIN = 'http://localhost:5174';

let authCookie = '';
let csrfCookie = '';
let csrfToken = '';
let testClientId = '';
let otherFirmClientId = '';
let createdDocId = '';
let createdDocRefId = '';
let otherFirmDocId = '';

const clientEmail = `doc.test.client.${Date.now()}@taxoratest.in`;
const otherFirmEmail = `doc.other.firm.${Date.now()}@taxoratest.in`;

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

test('Taxora Phase 4: Document Management API Verification', async (t) => {
  await connectDatabase();

  await t.test('1. Reject unauthenticated document creation', async () => {
    const res = await apiRequest('/documents', {
      method: 'POST',
      withAuth: false,
      body: { title: 'Unauthorized Doc' },
    });
    assert.equal(res.status, 401);
  });

  await t.test('2. Authenticate admin & create test client', async () => {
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

    const clientRes = await apiRequest('/clients', {
      method: 'POST',
      body: {
        fullName: 'Document Test Client',
        email: clientEmail,
        phone: '+91 98200 77665',
        companyName: 'DocTest Enterprises',
        clientType: 'BUSINESS',
        address: '201, Test Plaza',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
      },
    });
    assert.equal(clientRes.status, 201);
    testClientId = clientRes.data.client.id;
  });

  await t.test('3. Create document metadata (auto-generated TXD ID, ignores spoofed firmId)', async () => {
    const fakeFirmId = new mongoose.Types.ObjectId().toString();
    const fakeUploadedBy = new mongoose.Types.ObjectId().toString();
    const res = await apiRequest('/documents', {
      method: 'POST',
      body: {
        firmId: fakeFirmId,
        uploadedBy: fakeUploadedBy,
        clientId: testClientId,
        title: 'ITR-6 Filing AY 2026-27',
        category: 'ITR',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        description: 'Corporate income tax return metadata',
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.success, true);
    assert.match(res.data.document.documentId, /^TXD-\d{2}-\d{6}$/);
    createdDocId = res.data.document.id;
    createdDocRefId = res.data.document.documentId;
  });

  await t.test('4. Reject invalid category and invalid financial year', async () => {
    const badCat = await apiRequest('/documents', {
      method: 'POST',
      body: {
        clientId: testClientId,
        title: 'Bad Category Doc',
        category: 'INVALID_CAT',
      },
    });
    assert.equal(badCat.status, 400);

    const badFY = await apiRequest('/documents', {
      method: 'POST',
      body: {
        clientId: testClientId,
        title: 'Bad FY Doc',
        category: 'ITR',
        financialYear: '2025',
      },
    });
    assert.equal(badFY.status, 400);
  });

  await t.test('5. Reject client from another firm', async () => {
    const otherFirmId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();
    const otherClient = await Client.create({
      firmId: otherFirmId,
      createdBy: otherUserId,
      fullName: 'Other Firm Doc Client',
      email: otherFirmEmail,
      phone: '+91 99999 88888',
      companyName: 'Other Firm Co',
      clientType: 'BUSINESS',
      address: '10, Other Rd',
      city: 'Delhi',
      state: 'Delhi',
      pinCode: '110001',
    });
    otherFirmClientId = otherClient._id.toString();

    const otherDoc = await Document.create({
      firmId: otherFirmId,
      clientId: otherClient._id,
      title: 'Other Firm Secret Doc',
      category: 'AUDIT_REPORT',
      uploadedBy: otherUserId,
    });
    otherFirmDocId = otherDoc._id.toString();

    const res = await apiRequest('/documents', {
      method: 'POST',
      body: {
        clientId: otherFirmClientId,
        title: 'Cross Firm Attempt',
        category: 'ITR',
      },
    });
    assert.equal(res.status, 404);
  });

  await t.test('6. List documents with pagination, search (title & documentId), and filters', async () => {
    const listRes = await apiRequest('/documents?page=1&limit=5');
    assert.equal(listRes.status, 200);
    assert.ok(listRes.data.pagination.total >= 1);

    const byTitle = await apiRequest('/documents?search=ITR-6');
    assert.equal(byTitle.status, 200);
    assert.ok(byTitle.data.documents.some((d) => d.id === createdDocId));

    const byRefId = await apiRequest(`/documents?search=${encodeURIComponent(createdDocRefId)}`);
    assert.equal(byRefId.status, 200);
    assert.equal(byRefId.data.documents.length, 1);

    const byFilter = await apiRequest('/documents?category=ITR&financialYear=2025-26');
    assert.equal(byFilter.status, 200);
    assert.ok(byFilter.data.documents.some((d) => d.id === createdDocId));
  });

  await t.test('7. Client-specific document listing', async () => {
    const res = await apiRequest(`/clients/${testClientId}/documents?page=1&limit=5`);
    assert.equal(res.status, 200);
    assert.equal(res.data.documents.length, 1);
    assert.equal(res.data.documents[0].id, createdDocId);
  });

  await t.test('8. Get document details & update metadata (ignores clientId/firmId change)', async () => {
    const detailRes = await apiRequest(`/documents/${createdDocId}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.data.document.documentId, createdDocRefId);

    const updateRes = await apiRequest(`/documents/${createdDocId}`, {
      method: 'PUT',
      body: {
        title: 'ITR-6 Revised Filing AY 2026-27',
        category: 'FINANCIAL_STATEMENT',
        description: 'Updated metadata description',
        clientId: otherFirmClientId,
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.document.title, 'ITR-6 Revised Filing AY 2026-27');
    assert.equal(updateRes.data.document.category, 'FINANCIAL_STATEMENT');
    assert.equal(updateRes.data.document.clientId, testClientId);
  });

  await t.test('9. Archive and restore document', async () => {
    const archRes = await apiRequest(`/documents/${createdDocId}/archive`, { method: 'PATCH' });
    assert.equal(archRes.status, 200);
    assert.equal(archRes.data.document.status, 'ARCHIVED');

    const activeList = await apiRequest(`/clients/${testClientId}/documents`);
    assert.equal(activeList.data.documents.length, 0);

    const archivedList = await apiRequest(`/clients/${testClientId}/documents?status=ARCHIVED`);
    assert.equal(archivedList.data.documents.length, 1);

    const restRes = await apiRequest(`/documents/${createdDocId}/restore`, { method: 'PATCH' });
    assert.equal(restRes.status, 200);
    assert.equal(restRes.data.document.status, 'ACTIVE');
  });

  await t.test('10. Reject cross-firm document access', async () => {
    const getRes = await apiRequest(`/documents/${otherFirmDocId}`);
    assert.equal(getRes.status, 404);

    const putRes = await apiRequest(`/documents/${otherFirmDocId}`, {
      method: 'PUT',
      body: { title: 'Hacked' },
    });
    assert.equal(putRes.status, 404);

    const archRes = await apiRequest(`/documents/${otherFirmDocId}/archive`, { method: 'PATCH' });
    assert.equal(archRes.status, 404);
  });

  await t.test('11. Verify activity logs created & cleanup test records', async () => {
    const logs = await ActivityLog.find({ documentId: createdDocId }).lean();
    const types = logs.map((l) => l.actionType);
    assert.ok(types.includes('CREATE_DOCUMENT'));
    assert.ok(types.includes('UPDATE_DOCUMENT'));
    assert.ok(types.includes('ARCHIVE_DOCUMENT'));
    assert.ok(types.includes('RESTORE_DOCUMENT'));

    await ActivityLog.deleteMany({
      $or: [
        { documentId: { $in: [createdDocId, otherFirmDocId] } },
        { clientId: { $in: [testClientId, otherFirmClientId] } },
      ],
    });
    await Document.deleteMany({ _id: { $in: [createdDocId, otherFirmDocId] } });
    await Client.deleteMany({ _id: { $in: [testClientId, otherFirmClientId] } });
    await mongoose.disconnect();
  });
});
