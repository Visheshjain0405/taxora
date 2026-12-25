import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { ClientInvitation } from '../models/ClientInvitation.js';
import { Document } from '../models/Document.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  getMyDocumentDownload,
  getMyDocumentPreview,
} from '../services/clientPortalDocumentService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

const BASE_URL = `http://localhost:${process.env.PORT || 5005}/api`;
const ORIGIN = 'http://localhost:5174';
const uniq = crypto.randomBytes(4).toString('hex');

function createSession() {
  let authCookie = '';
  let csrfCookie = '';
  let csrfToken = '';

  return {
    async request(path, { method = 'GET', body } = {}) {
      const headers = {
        Origin: ORIGIN,
        'Content-Type': 'application/json',
      };
      const cookieParts = [];
      if (authCookie) cookieParts.push(authCookie);
      if (csrfCookie) cookieParts.push(csrfCookie);
      if (cookieParts.length) headers.Cookie = cookieParts.join('; ');
      if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

      const res = await fetch(`${BASE_URL}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      for (const header of res.headers.getSetCookie?.() || []) {
        const pair = header.split(';')[0];
        if (pair.startsWith('taxora_token=')) authCookie = pair;
        if (pair.startsWith('taxora_csrf=')) {
          csrfCookie = pair;
          csrfToken = pair.split('=')[1];
        }
      }

      const data = await res.json();
      return { status: res.status, data };
    },
  };
}

test('Taxora Phase 7.2: Client Dashboard, My Documents & Isolation', async (t) => {
  await connectDatabase();

  const adminSession = createSession();
  const clientASession = createSession();
  const unauthSession = createSession();

  const emailA = `p72.clientA.${uniq}@taxoratest.in`;
  const emailB = `p72.clientB.${uniq}@taxoratest.in`;
  const password = `PortalPass!${uniq}`;

  let firmId = '';
  let clientAId = '';
  let clientBId = '';
  let clientAUser = null;
  let docA1Id = '';
  let docA2Id = '';
  let docAPendingId = '';
  let docADocxId = '';
  let docBId = '';

  await t.test('1. Setup: Admin creates two clients + documents & activates Client A', async () => {
    await adminSession.request('/auth/csrf-token');
    const login = await adminSession.request('/auth/login', {
      method: 'POST',
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(login.status, 200);
    firmId = login.data.user.firmId;

    const clA = await adminSession.request('/clients', {
      method: 'POST',
      body: {
        fullName: `Client Alpha ${uniq}`,
        email: emailA,
        phone: '+91 98200 10001',
        companyName: 'Alpha Co',
        clientType: 'BUSINESS',
        panNumber: 'AABCA1234F',
        address: '1 Alpha St',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
        notes: 'INTERNAL_SECRET_NOTE',
      },
    });
    assert.equal(clA.status, 201);
    clientAId = clA.data.client.id;

    const clB = await adminSession.request('/clients', {
      method: 'POST',
      body: {
        fullName: `Client Beta ${uniq}`,
        email: emailB,
        phone: '+91 98200 20002',
        companyName: 'Beta Co',
        clientType: 'INDIVIDUAL',
        address: '2 Beta St',
        city: 'Pune',
        state: 'Maharashtra',
        pinCode: '411001',
      },
    });
    assert.equal(clB.status, 201);
    clientBId = clB.data.client.id;

    // Invite & activate Client A
    const inv = await adminSession.request(`/clients/${clientAId}/invite`, { method: 'POST' });
    assert.equal(inv.status, 201);
    const token = inv.data.devInvitationUrl.split('/').pop();
    const pub = createSession();
    await pub.request(`/client-invitations/${token}`);
    const acc = await pub.request('/client-invitations/accept', {
      method: 'POST',
      body: { token, password, confirmPassword: password },
    });
    assert.equal(acc.status, 200);

    // Create documents for Client A and Client B
    const d1 = await adminSession.request('/documents', {
      method: 'POST',
      body: {
        clientId: clientAId,
        title: `ITR Return ${uniq}`,
        category: 'ITR',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
      },
    });
    docA1Id = d1.data.document.id;

    const d2 = await adminSession.request('/documents', {
      method: 'POST',
      body: {
        clientId: clientAId,
        title: `GST Filing ${uniq}`,
        category: 'GST_RETURN',
        financialYear: '2024-25',
        assessmentYear: '2025-26',
      },
    });
    docA2Id = d2.data.document.id;

    const dPending = await adminSession.request('/documents', {
      method: 'POST',
      body: {
        clientId: clientAId,
        title: `Pending Doc ${uniq}`,
        category: 'OTHER',
        financialYear: '2025-26',
      },
    });
    docAPendingId = dPending.data.document.id;

    const dDocx = await adminSession.request('/documents', {
      method: 'POST',
      body: {
        clientId: clientAId,
        title: `Word Doc ${uniq}`,
        category: 'TAX_NOTICE',
        financialYear: '2025-26',
      },
    });
    docADocxId = dDocx.data.document.id;

    // Mark d1 (PDF) and dDocx (DOCX) as uploaded with synthetic keys in DB (no live B2 needed)
    await Document.updateOne(
      { _id: docA1Id },
      {
        $set: {
          storageProvider: 'GOOGLE_CLOUD_STORAGE',
          storageKey: `firms/${firmId}/clients/${clientAId}/documents/${docA1Id}/mock.pdf`,
          fileName: 'itr-2026.pdf',
          fileType: 'pdf',
          contentType: 'application/pdf',
          fileSize: 1024,
          uploadedAt: new Date(),
          uploadStatus: 'UPLOADED',
        },
      }
    );
    await Document.updateOne(
      { _id: docADocxId },
      {
        $set: {
          storageProvider: 'GOOGLE_CLOUD_STORAGE',
          storageKey: `firms/${firmId}/clients/${clientAId}/documents/${docADocxId}/mock.docx`,
          fileName: 'notice.docx',
          fileType: 'docx',
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          fileSize: 2048,
          uploadedAt: new Date(),
          uploadStatus: 'UPLOADED',
        },
      }
    );

    const dB = await adminSession.request('/documents', {
      method: 'POST',
      body: {
        clientId: clientBId,
        title: `Client B Secret Doc ${uniq}`,
        category: 'AUDIT_REPORT',
        financialYear: '2025-26',
      },
    });
    docBId = dB.data.document.id;
  });

  await t.test('2. Reject unauthenticated & ADMIN/STAFF access on /api/client-portal/*', async () => {
    const unauthDash = await unauthSession.request('/client-portal/dashboard');
    assert.equal(unauthDash.status, 401);

    const adminDash = await adminSession.request('/client-portal/dashboard');
    assert.equal(adminDash.status, 403);
  });

  await t.test('3. Client A dashboard returns accurate summary & only Client A documents', async () => {
    await clientASession.request('/auth/csrf-token');
    const loginRes = await clientASession.request('/auth/client/login', {
      method: 'POST',
      body: { email: emailA, password },
    });
    assert.equal(loginRes.status, 200);
    clientAUser = loginRes.data.user;

    const dash = await clientASession.request('/client-portal/dashboard');
    assert.equal(dash.status, 200);
    assert.equal(dash.data.summary.totalDocuments, 4);
    assert.equal(dash.data.summary.availableDocuments, 2);
    assert.equal(dash.data.summary.financialYearsCount, 2);
    assert.ok(dash.data.recentDocuments.every((d) => d.id !== docBId));
    assert.equal(dash.data.recentDocuments[0].storageKey, undefined);
  });

  await t.test('4. Search, category filter, FY filter, and pagination work', async () => {
    const searchRes = await clientASession.request('/client-portal/documents?search=ITR%20Return');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.data.documents.length, 1);
    assert.equal(searchRes.data.documents[0].id, docA1Id);

    const catRes = await clientASession.request('/client-portal/documents?category=GST_RETURN');
    assert.equal(catRes.status, 200);
    assert.equal(catRes.data.documents.length, 1);
    assert.equal(catRes.data.documents[0].id, docA2Id);

    const fyRes = await clientASession.request('/client-portal/documents?financialYear=2024-25');
    assert.equal(fyRes.status, 200);
    assert.equal(fyRes.data.documents.length, 1);

    const pageRes = await clientASession.request('/client-portal/documents?page=1&limit=2');
    assert.equal(pageRes.status, 200);
    assert.equal(pageRes.data.documents.length, 2);
    assert.equal(pageRes.data.pagination.total, 4);
    assert.equal(pageRes.data.pagination.totalPages, 2);

    // Spoofed clientId query param is ignored
    const spoofRes = await clientASession.request(`/client-portal/documents?clientId=${clientBId}`);
    assert.equal(spoofRes.status, 200);
    assert.ok(spoofRes.data.documents.every((d) => d.id !== docBId));
  });

  await t.test('5. Cross-client document details, preview, and download return 404', async () => {
    const detailB = await clientASession.request(`/client-portal/documents/${docBId}`);
    assert.equal(detailB.status, 404);

    const prevB = await clientASession.request(`/client-portal/documents/${docBId}/preview`);
    assert.equal(prevB.status, 404);

    const dlB = await clientASession.request(`/client-portal/documents/${docBId}/download`);
    assert.equal(dlB.status, 404);

    // Missing file on pending document returns 404
    const prevPending = await clientASession.request(
      `/client-portal/documents/${docAPendingId}/preview`
    );
    assert.equal(prevPending.status, 404);
  });

  await t.test('6. Preview & download services (mocked B2) + unsupported DOCX + activity logs', async () => {
    const mockStorage = {
      async createDownloadUrl({ storageKey, expiresInSeconds, disposition }) {
        return {
          downloadUrl: `https://mock-b2.invalid/${encodeURIComponent(storageKey)}?disp=${disposition}&exp=${expiresInSeconds}`,
          expiresIn: expiresInSeconds,
        };
      },
    };

    const prevPdf = await getMyDocumentPreview({
      user: clientAUser,
      documentId: docA1Id,
      storage: mockStorage,
    });
    assert.equal(prevPdf.previewSupported, true);
    assert.ok(prevPdf.previewUrl.includes('disp=inline'));

    const prevDocx = await getMyDocumentPreview({
      user: clientAUser,
      documentId: docADocxId,
      storage: mockStorage,
    });
    assert.equal(prevDocx.previewSupported, false);
    assert.equal(prevDocx.previewUrl, null);

    const dlPdf = await getMyDocumentDownload({
      user: clientAUser,
      documentId: docA1Id,
      storage: mockStorage,
    });
    assert.ok(dlPdf.downloadUrl.includes('disp=attachment'));

    // View details & profile endpoints
    const detRes = await clientASession.request(`/client-portal/documents/${docA1Id}`);
    assert.equal(detRes.status, 200);
    assert.equal(detRes.data.document.storageKey, undefined);

    const profRes = await clientASession.request('/client-portal/profile');
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.profile.panMasked, 'XXXXXX234F');
    assert.equal(profRes.data.profile.panNumber, undefined);
    assert.equal(profRes.data.profile.notes, undefined);

    const logs = await ActivityLog.find({ clientId: clientAId }).lean();
    const types = logs.map((l) => l.actionType);
    assert.ok(types.includes('CLIENT_PORTAL_DOCUMENT_VIEWED'));
    assert.ok(types.includes('CLIENT_PORTAL_DOCUMENT_PREVIEWED'));
    assert.ok(types.includes('CLIENT_PORTAL_DOCUMENT_DOWNLOADED'));
    assert.ok(types.includes('CLIENT_PORTAL_PROFILE_VIEWED'));
  });

  await t.test('7. Inactive/disabled client account is rejected & cleanup', async () => {
    await adminSession.request(`/clients/${clientAId}/status`, {
      method: 'PATCH',
      body: { status: 'INACTIVE' },
    });

    const blockedDash = await clientASession.request('/client-portal/dashboard');
    assert.equal(blockedDash.status, 403);

    await ActivityLog.deleteMany({ clientId: { $in: [clientAId, clientBId] } });
    await ClientInvitation.deleteMany({ clientId: { $in: [clientAId, clientBId] } });
    await Document.deleteMany({ clientId: { $in: [clientAId, clientBId] } });
    await User.deleteMany({ email: { $in: [emailA, emailB] } });
    await Client.deleteMany({ _id: { $in: [clientAId, clientBId] } });
    await mongoose.disconnect();
  });
});
