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
import { Document } from '../models/Document.js';
import { DocumentRequest } from '../models/DocumentRequest.js';
import { DocumentRequestSubmission } from '../models/DocumentRequestSubmission.js';
import { DocumentRequestReminder } from '../models/DocumentRequestReminder.js';
import { Notification } from '../models/Notification.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { FirmSettings } from '../models/FirmSettings.js';
import { ClientInvitation } from '../models/ClientInvitation.js';
import { SuperAdmin } from '../models/SuperAdmin.js';
import clientRoutes from '../routes/clientRoutes.js';
import documentRoutes from '../routes/documentRoutes.js';
import documentRequestRoutes from '../routes/documentRequestRoutes.js';
import clientPortalRoutes from '../routes/clientPortalRoutes.js';
import activityRoutes from '../routes/activityRoutes.js';
import settingsRoutes from '../routes/settingsRoutes.js';
import superAdminDashboardRoutes from '../routes/superAdminDashboardRoutes.js';
import { createDocument } from '../services/documentService.js';
import { createDocumentRequest } from '../services/documentRequestService.js';
import { acceptClientInvitation } from '../services/clientPortalService.js';
import { notifyDocumentUploaded } from '../services/notificationService.js';
import { runReminderCycle } from '../services/reminderService.js';
import {
  assertStorageKeyBelongsToFirm,
  createDownloadUrl,
  deleteFile,
} from '../services/storageService.js';
import { signAuthToken } from '../utils/jwt.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/clients', clientRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/document-requests', documentRequestRoutes);
  app.use('/api/client-portal', clientPortalRoutes);
  app.use('/api/activity-logs', activityRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/super-admin/dashboard', superAdminDashboardRoutes);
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

test('Phase 14.4.7: Multi-Tenant Service-Layer Isolation & Hardening', async (t) => {
  await connectDatabase();
  await Notification.init();

  const app = createTestApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const ts = Date.now();
  const createdFirmIds = [];
  const createdUserIds = [];
  const createdClientIds = [];
  const createdDocIds = [];
  const createdReqIds = [];
  const createdSubIds = [];
  const createdInviteIds = [];
  let superAdmin = null;

  try {
    const firmA = await Firm.create({
      firmCode: `ISO_A_${ts}`,
      firmName: 'Isolation Firm A',
      email: `iso.a.${ts}@taxora.test`,
      status: 'ACTIVE',
    });
    const firmB = await Firm.create({
      firmCode: `ISO_B_${ts}`,
      firmName: 'Isolation Firm B',
      email: `iso.b.${ts}@taxora.test`,
      status: 'ACTIVE',
    });
    createdFirmIds.push(firmA._id, firmB._id);

    const adminA = await User.create({
      name: 'Admin A',
      email: `admin.a.iso.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: firmA._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    const adminB = await User.create({
      name: 'Admin B',
      email: `admin.b.iso.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'ADMIN',
      firmId: firmB._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });

    const clientA = await Client.create({
      firmId: firmA._id,
      fullName: 'Client Firm A',
      email: `client.a.iso.${ts}@taxora.test`,
      phone: '9876500001',
      clientType: 'INDIVIDUAL',
      address: '101 A',
      city: 'Mumbai',
      state: 'MH',
      pinCode: '400001',
      status: 'ACTIVE',
      createdBy: adminA._id,
    });
    const clientB = await Client.create({
      firmId: firmB._id,
      fullName: 'Client Firm B',
      email: `client.b.iso.${ts}@taxora.test`,
      phone: '9876500002',
      clientType: 'INDIVIDUAL',
      address: '202 B',
      city: 'Pune',
      state: 'MH',
      pinCode: '411001',
      status: 'ACTIVE',
      createdBy: adminB._id,
    });
    createdClientIds.push(clientA._id, clientB._id);

    const portalA = await User.create({
      name: 'Client Firm A',
      email: `client.a.iso.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'CLIENT',
      firmId: firmA._id,
      clientId: clientA._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    const portalB = await User.create({
      name: 'Client Firm B',
      email: `client.b.iso.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'CLIENT',
      firmId: firmB._id,
      clientId: clientB._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    createdUserIds.push(adminA._id, adminB._id, portalA._id, portalB._id);

    await Client.findByIdAndUpdate(clientA._id, { portalUserId: portalA._id });
    await Client.findByIdAndUpdate(clientB._id, { portalUserId: portalB._id });

    const docA = await Document.create({
      firmId: firmA._id,
      clientId: clientA._id,
      title: 'Firm A ITR',
      category: 'ITR',
      storageProvider: 'GOOGLE_CLOUD_STORAGE',
      storageKey: `our-circle/taxora/firms/${firmA._id}/clients/${clientA._id}/documents/a/file.pdf`,
      fileName: 'a.pdf',
      fileType: 'pdf',
      contentType: 'application/pdf',
      fileSize: 1024,
      uploadStatus: 'UPLOADED',
      uploadedBy: adminA._id,
    });
    const docB = await Document.create({
      firmId: firmB._id,
      clientId: clientB._id,
      title: 'Firm B ITR',
      category: 'ITR',
      storageProvider: 'GOOGLE_CLOUD_STORAGE',
      storageKey: `our-circle/taxora/firms/${firmB._id}/clients/${clientB._id}/documents/b/file.pdf`,
      fileName: 'b.pdf',
      fileType: 'pdf',
      contentType: 'application/pdf',
      fileSize: 2048,
      uploadStatus: 'UPLOADED',
      uploadedBy: adminB._id,
    });
    createdDocIds.push(docA._id, docB._id);

    const reqB = await DocumentRequest.create({
      firmId: firmB._id,
      clientId: clientB._id,
      requestedBy: adminB._id,
      title: 'Firm B Request',
      category: 'ITR',
      dueDate: new Date(Date.now() + 86400000),
      status: 'PENDING',
    });
    createdReqIds.push(reqB._id);

    const subB = await DocumentRequestSubmission.create({
      requestId: reqB._id,
      firmId: firmB._id,
      clientId: clientB._id,
      submittedBy: portalB._id,
      originalFileName: 'sub.pdf',
      sanitizedFileName: 'sub.pdf',
      fileType: 'pdf',
      contentType: 'application/pdf',
      fileSize: 512,
      checksum: 'abc123',
      storageKey: `our-circle/taxora/firms/${firmB._id}/clients/${clientB._id}/documents/sub/sub.pdf`,
      status: 'SUBMITTED',
    });
    createdSubIds.push(subB._id);

    await FirmSettings.create({
      firmId: firmB._id,
      firmProfile: { firmName: 'Secret Firm B Profile' },
      reminderPreferences: { enabled: true, preDueDays: 3, emailEnabled: false, inAppEnabled: true },
    });

    await ActivityLog.create({
      scope: 'FIRM',
      firmId: firmB._id,
      userId: adminB._id,
      userName: 'Admin B',
      userEmail: adminB.email,
      userRole: 'ADMIN',
      action: 'Firm B Confidential Action',
      actionType: 'CREATE_CLIENT',
    });

    await ActivityLog.create({
      scope: 'PLATFORM',
      firmId: null,
      userId: null,
      userName: 'Platform',
      userEmail: 'platform@taxora.test',
      userRole: 'SUPER_ADMIN',
      action: 'Platform Secret Event',
      actionType: 'SUPER_ADMIN_LOGIN',
    });

    superAdmin = await SuperAdmin.create({
      name: 'Iso Super Admin',
      email: `super.iso.${ts}@taxora.test`,
      password: 'Password123!',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });

    const cookieAdminA = `taxora_token=${signAuthToken({ userId: adminA._id.toString(), role: 'ADMIN' })}`;
    const cookieClientA = `taxora_token=${signAuthToken({ userId: portalA._id.toString(), role: 'CLIENT' })}`;
    const cookieSuper = `taxora_super_admin_token=${signAuthToken({
      superAdminId: superAdmin._id.toString(),
      role: 'SUPER_ADMIN',
      scope: 'SUPER_ADMIN',
    })}`;

    await t.test('1-4. Firm A cannot list Firm B clients or read/update/delete Firm B documents', async () => {
      const listClients = await apiRequest(baseUrl, '/clients', { cookie: cookieAdminA });
      assert.equal(listClients.status, 200);
      assert.equal(listClients.data.clients.some((c) => c._id === clientB._id.toString()), false);

      const getDoc = await apiRequest(baseUrl, `/documents/${docB._id}`, { cookie: cookieAdminA });
      assert.equal(getDoc.status, 404);

      const updDoc = await apiRequest(baseUrl, `/documents/${docB._id}`, {
        method: 'PUT',
        cookie: cookieAdminA,
        body: { title: 'Hacked Title' },
      });
      assert.equal(updDoc.status, 404);

      const delDoc = await apiRequest(baseUrl, `/documents/${docB._id}/file`, {
        method: 'DELETE',
        cookie: cookieAdminA,
      });
      assert.equal(delDoc.status, 404);
    });

    await t.test('5-10. Firm A cannot access Firm B requests, submissions, reminders, activity logs, or FirmSettings', async () => {
      const getReq = await apiRequest(baseUrl, `/document-requests/${reqB._id}`, { cookie: cookieAdminA });
      assert.equal(getReq.status, 404);

      const approveSub = await apiRequest(
        baseUrl,
        `/document-requests/${reqB._id}/submissions/${subB._id}/approve`,
        { method: 'POST', cookie: cookieAdminA }
      );
      assert.equal(approveSub.status, 404);

      const remHist = await apiRequest(baseUrl, `/document-requests/${reqB._id}/reminders`, {
        cookie: cookieAdminA,
      });
      assert.equal(remHist.status, 404);

      const logs = await apiRequest(baseUrl, '/activity-logs', { cookie: cookieAdminA });
      assert.equal(logs.status, 200);
      assert.equal(
        logs.data.logs.some((l) => l.action === 'Firm B Confidential Action' || l.action === 'Platform Secret Event'),
        false
      );

      const settings = await apiRequest(baseUrl, '/settings/firm-profile', { cookie: cookieAdminA });
      assert.equal(settings.status, 200);
      assert.notEqual(settings.data.firmProfile.firmName, 'Secret Firm B Profile');
    });

    await t.test('11-12. Client A cannot access Client B documents, requests, or submissions', async () => {
      const cDoc = await apiRequest(baseUrl, `/client-portal/documents/${docB._id}`, {
        cookie: cookieClientA,
      });
      assert.equal(cDoc.status, 404);

      const cReq = await apiRequest(baseUrl, `/client-portal/document-requests/${reqB._id}`, {
        cookie: cookieClientA,
      });
      assert.equal(cReq.status, 404);

      const cSub = await apiRequest(
        baseUrl,
        `/client-portal/document-requests/${reqB._id}/submissions/${subB._id}/download`,
        { cookie: cookieClientA }
      );
      assert.equal(cSub.status, 404);
    });

    await t.test('13-15. Cross-firm document, request, invitation, and notification deduplication are isolated', async () => {
      await assert.rejects(
        () =>
          createDocument({
            user: { id: adminA._id.toString(), firmId: firmA._id.toString(), name: 'Admin A', email: adminA.email, role: 'ADMIN' },
            payload: { clientId: clientB._id.toString(), title: 'Cross Firm Doc', category: 'ITR' },
          }),
        (err) => err.statusCode === 404
      );

      await assert.rejects(
        () =>
          createDocumentRequest({
            user: { id: adminA._id.toString(), firmId: firmA._id.toString(), name: 'Admin A', email: adminA.email, role: 'ADMIN' },
            payload: {
              clientId: clientB._id.toString(),
              title: 'Cross Firm Req',
              category: 'ITR',
              dueDate: new Date(Date.now() + 86400000).toISOString(),
            },
          }),
        (err) => err.statusCode === 404
      );

      // Cross-firm invitation mismatch rejected
      const rawToken = crypto.randomBytes(16).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
      const badInv = await ClientInvitation.create({
        firmId: firmA._id,
        userId: portalB._id,
        clientId: clientB._id,
        hashedToken,
        expiresAt: new Date(Date.now() + 3600000),
        createdBy: adminA._id,
      });
      createdInviteIds.push(badInv._id);
      await User.findByIdAndUpdate(portalB._id, { accountStatus: 'INVITED' });

      await assert.rejects(
        () =>
          acceptClientInvitation({
            token: rawToken,
            password: 'NewPassword123!',
            confirmPassword: 'NewPassword123!',
          }),
        (err) => err.statusCode === 400
      );
      await User.findByIdAndUpdate(portalB._id, { accountStatus: 'ACTIVE' });

      // Same eventKey in Firm A does not suppress Firm B's notification
      const sharedEventKey = `shared-event-${ts}`;
      const nA = await notifyDocumentUploaded({
        firmId: firmA._id,
        clientId: clientA._id,
        document: docA,
        eventKey: sharedEventKey,
      });
      const nB = await notifyDocumentUploaded({
        firmId: firmB._id,
        clientId: clientB._id,
        document: docB,
        eventKey: sharedEventKey,
      });
      assert.ok(nA);
      assert.ok(nB);
      assert.notEqual(nA.id, nB.id);
    });

    await t.test('16. Cross-firm storage keys cannot be signed or deleted', async () => {
      assert.throws(
        () => assertStorageKeyBelongsToFirm(docB.storageKey, firmA._id.toString()),
        (err) => err.statusCode === 403
      );
      await assert.rejects(
        () =>
          createDownloadUrl({
            storageKey: docB.storageKey,
            fileName: 'b.pdf',
            expectedFirmId: firmA._id.toString(),
          }),
        (err) => err.statusCode === 403
      );
      await assert.rejects(
        () => deleteFile(docB.storageKey, firmA._id.toString()),
        (err) => err.statusCode === 403
      );
    });

    await t.test('17-19. Suspended firm skipped by reminder scheduler, blocked on firm APIs, while Super Admin overview works', async () => {
      await Firm.findByIdAndUpdate(firmB._id, { status: 'SUSPENDED' });

      const cycleStats = await runReminderCycle({ firmId: firmB._id });
      assert.equal(cycleStats.firmsChecked, 0);
      assert.equal(cycleStats.processed, 0);

      const cookieAdminB = `taxora_token=${signAuthToken({ userId: adminB._id.toString(), role: 'ADMIN' })}`;
      const blockedB = await apiRequest(baseUrl, '/clients', { cookie: cookieAdminB });
      assert.equal(blockedB.status, 403);

      const superRes = await apiRequest(baseUrl, '/super-admin/dashboard/overview', {
        cookie: cookieSuper,
      });
      assert.equal(superRes.status, 200);
      assert.equal(superRes.data.metrics.storage.available, true);
    });
  } finally {
    if (createdInviteIds.length) await ClientInvitation.deleteMany({ _id: { $in: createdInviteIds } });
    if (createdSubIds.length) await DocumentRequestSubmission.deleteMany({ _id: { $in: createdSubIds } });
    if (createdReqIds.length) await DocumentRequest.deleteMany({ _id: { $in: createdReqIds } });
    if (createdDocIds.length) await Document.deleteMany({ _id: { $in: createdDocIds } });
    if (createdClientIds.length) await Client.deleteMany({ _id: { $in: createdClientIds } });
    if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
    if (createdFirmIds.length) {
      await FirmSettings.deleteMany({ firmId: { $in: createdFirmIds } });
      await Notification.deleteMany({ firmId: { $in: createdFirmIds } });
      await DocumentRequestReminder.deleteMany({ firmId: { $in: createdFirmIds } });
      await ActivityLog.deleteMany({ firmId: { $in: createdFirmIds } });
      await Firm.deleteMany({ _id: { $in: createdFirmIds } });
    }
    await ActivityLog.deleteMany({ scope: 'PLATFORM', action: 'Platform Secret Event' });
    if (superAdmin) await SuperAdmin.deleteOne({ _id: superAdmin._id });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
