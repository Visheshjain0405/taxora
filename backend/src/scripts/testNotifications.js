import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Document } from '../models/Document.js';
import { Notification } from '../models/Notification.js';
import { FirmSettings } from '../models/FirmSettings.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  archiveDocumentById,
  createDocument,
  restoreDocumentById,
  updateDocumentById,
  uploadDocumentFile,
} from '../services/documentService.js';
import {
  getFirmNotificationPreferences,
  notifyDocumentUploaded,
  updateFirmNotificationPreferences,
} from '../services/notificationService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

const BASE_URL = `http://localhost:${process.env.PORT || 5005}/api`;
const ORIGIN = 'http://localhost:5174';
const uniq = crypto.randomBytes(4).toString('hex');

function createMockTransport({ shouldFail = false } = {}) {
  const sentMessages = [];
  return {
    sentMessages,
    async sendMail(mailOptions) {
      if (shouldFail) {
        const err = new Error('SMTP connection failed');
        err.code = 'ECONNREFUSED';
        throw err;
      }
      sentMessages.push(mailOptions);
      return { messageId: `<notif-${sentMessages.length}@taxora.test>` };
    },
  };
}

function createMockStorage({ shouldFail = false } = {}) {
  return {
    async uploadFile({ clientId, documentId, extension }) {
      if (shouldFail) {
        const err = new Error('B2 upload failed');
        err.statusCode = 502;
        throw err;
      }
      return {
        storageProvider: 'GOOGLE_CLOUD_STORAGE',
        storageKey: `mock/${clientId}/${documentId}.${extension}`,
      };
    },
    async deleteFile() {},
  };
}

function createSession() {
  let authCookie = '';
  let csrfCookie = '';
  let csrfToken = '';

  return {
    async request(urlPath, { method = 'GET', body } = {}) {
      const headers = {
        Origin: ORIGIN,
        'Content-Type': 'application/json',
      };
      const cookieParts = [];
      if (authCookie) cookieParts.push(authCookie);
      if (csrfCookie) cookieParts.push(csrfCookie);
      if (cookieParts.length) headers.Cookie = cookieParts.join('; ');
      if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

      const res = await fetch(`${BASE_URL}${urlPath}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      for (const header of res.headers.getSetCookie?.() || []) {
        const pair = header.split(';')[0];
        if (pair.startsWith('taxora_token=')) {
          authCookie = pair.split('=')[1] ? pair : '';
        }
        if (pair.startsWith('taxora_csrf=')) {
          csrfCookie = pair;
          csrfToken = decodeURIComponent(pair.split('=')[1]);
        }
      }

      const data = await res.json().catch(() => ({}));
      if (data.csrfToken) csrfToken = data.csrfToken;
      return { status: res.status, data };
    },
  };
}

test('Phase 10: Client Notifications & Notification Centre', async (t) => {
  await connectDatabase();

  const adminUser = await User.findOne({ role: 'ADMIN', isDeleted: { $ne: true } }).lean();
  assert.ok(adminUser, 'Seeded ADMIN user must exist');

  const firmId = adminUser.firmId;
  const adminActor = {
    id: adminUser._id.toString(),
    firmId: firmId.toString(),
    name: adminUser.name,
    email: adminUser.email,
    role: 'ADMIN',
  };

  const clientPass = `NotifPass!${uniq}`;
  const clientAEmail = `notifa.${uniq}@taxoratest.in`;
  const clientBEmail = `notifb.${uniq}@taxoratest.in`;

  let clientA;
  let clientB;
  let userA;
  let userB;
  let docA;
  let docPending;
  const tmpPdfPath = path.join(os.tmpdir(), `taxora-notif-${uniq}.pdf`);
  await fs.writeFile(tmpPdfPath, '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');

  const prevPrefs = await getFirmNotificationPreferences(firmId);

  t.after(async () => {
    await fs.unlink(tmpPdfPath).catch(() => {});
    await updateFirmNotificationPreferences({
      firmId,
      userId: adminUser._id,
      preferences: prevPrefs,
    }).catch(() => {});
    const cIds = [clientA?._id, clientB?._id].filter(Boolean);
    const uIds = [userA?._id, userB?._id].filter(Boolean);
    if (cIds.length) {
      await Notification.deleteMany({ clientId: { $in: cIds } });
      await Document.deleteMany({ clientId: { $in: cIds } });
      await ActivityLog.deleteMany({ clientId: { $in: cIds } });
      await Client.deleteMany({ _id: { $in: cIds } });
    }
    if (uIds.length) {
      await User.deleteMany({ _id: { $in: uIds } });
    }
    await mongoose.disconnect();
  });

  await t.test('1. Setup two active portal clients', async () => {
    clientA = await Client.create({
      firmId,
      createdBy: adminUser._id,
      fullName: `Notif Client A ${uniq}`,
      email: clientAEmail,
      phone: '+91 98200 11111',
      companyName: 'Alpha Fin',
      clientType: 'BUSINESS',
      address: '1 A St',
      city: 'Mumbai',
      state: 'Maharashtra',
      pinCode: '400001',
      status: 'ACTIVE',
    });

    clientB = await Client.create({
      firmId,
      createdBy: adminUser._id,
      fullName: `Notif Client B ${uniq}`,
      email: clientBEmail,
      phone: '+91 98200 22222',
      companyName: 'Beta Fin',
      clientType: 'INDIVIDUAL',
      address: '2 B St',
      city: 'Pune',
      state: 'Maharashtra',
      pinCode: '411001',
      status: 'ACTIVE',
    });

    userA = await User.create({
      name: clientA.fullName,
      email: clientAEmail,
      password: clientPass,
      role: 'CLIENT',
      firmId,
      clientId: clientA._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });

    userB = await User.create({
      name: clientB.fullName,
      email: clientBEmail,
      password: clientPass,
      role: 'CLIENT',
      firmId,
      clientId: clientB._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
  });

  await t.test('2. Creating doc without upload & failed upload do NOT create notifications; successful upload DOES', async () => {
    docPending = await createDocument({
      user: adminActor,
      payload: {
        clientId: clientA._id.toString(),
        title: `Pending ITR ${uniq}`,
        category: 'ITR',
        financialYear: '2025-26',
      },
    });

    let count = await Notification.countDocuments({ clientId: clientA._id });
    assert.equal(count, 0, 'Pending document creation must not create notification');

    // Failed upload must not create notification
    await assert.rejects(() =>
      uploadDocumentFile({
        user: adminActor,
        id: docPending.id,
        file: { path: tmpPdfPath, originalname: 'itr.pdf', size: 64 },
        storage: createMockStorage({ shouldFail: true }),
      })
    );
    count = await Notification.countDocuments({ clientId: clientA._id });
    assert.equal(count, 0, 'Failed upload must not create notification');

    // Successful upload creates notification
    docA = await createDocument({
      user: adminActor,
      payload: {
        clientId: clientA._id.toString(),
        title: `ITR Return ${uniq}`,
        category: 'ITR',
        financialYear: '2025-26',
      },
    });
    const uploaded = await uploadDocumentFile({
      user: adminActor,
      id: docA.id,
      file: { path: tmpPdfPath, originalname: 'itr-2025.pdf', size: 64 },
      storage: createMockStorage({ shouldFail: false }),
    });
    assert.equal(uploaded.uploadStatus, 'UPLOADED');

    const notifs = await Notification.find({ clientId: clientA._id }).lean();
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0].type, 'DOCUMENT_UPLOADED');
    assert.equal(notifs[0].relatedDocumentId.toString(), docA.id);
    assert.equal(notifs[0].isRead, false);
  });

  await t.test('3. Duplicate eventKey prevents duplicate notifications', async () => {
    const docObj = await Document.findById(docA.id).lean();
    const eventKey = `dedup:${docA.id}:${uniq}`;
    const transport = createMockTransport();

    const n1 = await notifyDocumentUploaded({
      firmId,
      clientId: clientA._id,
      document: docObj,
      eventKey,
      emailTransport: transport,
    });
    const n2 = await notifyDocumentUploaded({
      firmId,
      clientId: clientA._id,
      document: docObj,
      eventKey,
      emailTransport: transport,
    });

    assert.equal(n1.id, n2.id);
    assert.equal(transport.sentMessages.length, 1, 'Email should only be sent once for same eventKey');
  });

  await t.test('4. Metadata update (meaningful change), archive, and restore create notifications', async () => {
    // No-op update without changes should NOT create notification
    const beforeCount = await Notification.countDocuments({ clientId: clientA._id });
    await updateDocumentById({
      user: adminActor,
      id: docA.id,
      payload: { title: `ITR Return ${uniq}` },
    });
    assert.equal(
      await Notification.countDocuments({ clientId: clientA._id }),
      beforeCount,
      'Unchanged metadata save must not notify'
    );

    // Meaningful update creates DOCUMENT_UPDATED
    await updateDocumentById({
      user: adminActor,
      id: docA.id,
      payload: { title: `ITR Revised ${uniq}` },
    });
    // Archive creates DOCUMENT_ARCHIVED
    await archiveDocumentById({ user: adminActor, id: docA.id });
    // Restore creates DOCUMENT_RESTORED
    await restoreDocumentById({ user: adminActor, id: docA.id });

    const types = (
      await Notification.find({ clientId: clientA._id }).sort({ createdAt: 1 }).lean()
    ).map((n) => n.type);
    assert.ok(types.includes('DOCUMENT_UPDATED'));
    assert.ok(types.includes('DOCUMENT_ARCHIVED'));
    assert.ok(types.includes('DOCUMENT_RESTORED'));
  });

  await t.test('5. Email preferences & email failure handling keep in-app notifications intact', async () => {
    const docObj = await Document.findById(docA.id).lean();
    const transport = createMockTransport();

    // Disable emailOnDocumentUploaded
    await updateFirmNotificationPreferences({
      firmId,
      userId: adminUser._id,
      preferences: { emailOnDocumentUploaded: false },
    });

    const disabledNotif = await notifyDocumentUploaded({
      firmId,
      clientId: clientA._id,
      document: docObj,
      eventKey: `pref-off:${uniq}`,
      emailTransport: transport,
    });
    assert.ok(disabledNotif);
    assert.equal(transport.sentMessages.length, 0, 'Email must not be sent when preference is disabled');

    const storedDisabled = await Notification.findById(disabledNotif.id).lean();
    assert.equal(storedDisabled.emailStatus, 'DISABLED');

    // Re-enable & test email failure
    await updateFirmNotificationPreferences({
      firmId,
      userId: adminUser._id,
      preferences: { emailOnDocumentUploaded: true },
    });

    const failTransport = createMockTransport({ shouldFail: true });
    const failedNotif = await notifyDocumentUploaded({
      firmId,
      clientId: clientA._id,
      document: docObj,
      eventKey: `fail-email:${uniq}`,
      emailTransport: failTransport,
    });
    assert.ok(failedNotif, 'In-app notification must still be created when email fails');

    const storedFailed = await Notification.findById(failedNotif.id).lean();
    assert.equal(storedFailed.emailStatus, 'FAILED');
    assert.ok(storedFailed.emailError.includes('SMTP_CONNECTION_FAILED'));
  });

  await t.test('6. Client notification APIs, unread count, filters, pagination & strict isolation', async () => {
    const sessionA = createSession();
    const sessionB = createSession();

    await sessionA.request('/auth/csrf-token');
    const loginA = await sessionA.request('/auth/client/login', {
      method: 'POST',
      body: { email: clientAEmail, password: clientPass },
    });
    assert.equal(loginA.status, 200);

    await sessionB.request('/auth/csrf-token');
    const loginB = await sessionB.request('/auth/client/login', {
      method: 'POST',
      body: { email: clientBEmail, password: clientPass },
    });
    assert.equal(loginB.status, 200);

    // Client A unread count & list
    const unreadRes = await sessionA.request('/client-portal/notifications/unread-count');
    assert.equal(unreadRes.status, 200);
    assert.ok(unreadRes.data.data.unreadCount >= 4);

    const listRes = await sessionA.request('/client-portal/notifications?page=1&limit=2&status=unread');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.notifications.length, 2);
    assert.equal(listRes.data.pagination.limit, 2);

    const targetNotifId = listRes.data.notifications[0].id;

    // Client B sees 0 notifications and CANNOT mark Client A's notification as read
    const listB = await sessionB.request('/client-portal/notifications');
    assert.equal(listB.status, 200);
    assert.equal(listB.data.notifications.length, 0);

    const crossMark = await sessionB.request(`/client-portal/notifications/${targetNotifId}/read`, {
      method: 'PATCH',
    });
    assert.equal(crossMark.status, 404);

    // Client A marks single notification read
    const markOne = await sessionA.request(`/client-portal/notifications/${targetNotifId}/read`, {
      method: 'PATCH',
    });
    assert.equal(markOne.status, 200);
    assert.equal(markOne.data.notification.isRead, true);

    // Client A marks all read
    const markAll = await sessionA.request('/client-portal/notifications/read-all', {
      method: 'PATCH',
    });
    assert.equal(markAll.status, 200);

    const afterUnread = await sessionA.request('/client-portal/notifications/unread-count');
    assert.equal(afterUnread.data.data.unreadCount, 0);

    // Client cannot access admin notification preferences
    const clientPrefRes = await sessionA.request('/settings/notifications');
    assert.equal(clientPrefRes.status, 403);
  });

  await t.test('7. Admin notification preferences & delivery logs APIs', async () => {
    const pub = createSession();
    const unauth = await pub.request('/settings/notifications');
    assert.equal(unauth.status, 401);

    const adminSession = createSession();
    await adminSession.request('/auth/csrf-token');
    const login = await adminSession.request('/auth/login', {
      method: 'POST',
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(login.status, 200);

    const getPrefs = await adminSession.request('/settings/notifications');
    assert.equal(getPrefs.status, 200);
    assert.equal(typeof getPrefs.data.preferences.emailOnDocumentUploaded, 'boolean');

    const patchPrefs = await adminSession.request('/settings/notifications', {
      method: 'PATCH',
      body: { preferences: { emailOnDocumentArchived: false } },
    });
    assert.equal(patchPrefs.status, 200);
    assert.equal(patchPrefs.data.preferences.emailOnDocumentArchived, false);

    const deliveries = await adminSession.request('/settings/notification-deliveries?limit=10');
    assert.equal(deliveries.status, 200);
    assert.ok(Array.isArray(deliveries.data.deliveries));
  });
});
