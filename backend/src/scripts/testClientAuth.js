import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { ClientInvitation } from '../models/ClientInvitation.js';
import { ActivityLog } from '../models/ActivityLog.js';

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

test('Taxora Phase 7.1: Client Authentication & Portal Account Management', async (t) => {
  await connectDatabase();

  const adminSession = createSession();
  const clientSession = createSession();
  const staffSession = createSession();
  const publicSession = createSession();

  let clientRecordId = '';
  let otherClientRecordId = '';
  let invitedClientRecordId = '';
  let staffUserId = '';
  let rawInviteToken = '';
  let secondRawInviteToken = '';
  const clientEmail = `portal.client.${uniq}@taxoratest.in`;
  const invitedEmail = `invited.only.${uniq}@taxoratest.in`;
  const staffEmail = `staff.test.${uniq}@taxoratest.in`;
  const clientPassword = `TaxoraClient!${uniq}`;

  await t.test('1. Admin login & create test client + staff user', async () => {
    await adminSession.request('/auth/csrf-token');
    const loginRes = await adminSession.request('/auth/login', {
      method: 'POST',
      body: {
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      },
    });
    assert.equal(loginRes.status, 200);
    const firmId = loginRes.data.user.firmId;

    const clRes = await adminSession.request('/clients', {
      method: 'POST',
      body: {
        fullName: `Portal Client ${uniq}`,
        email: clientEmail,
        phone: '+91 98200 12345',
        companyName: 'Portal Test Co',
        clientType: 'BUSINESS',
        address: '10, Portal Ave',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
      },
    });
    assert.equal(clRes.status, 201);
    clientRecordId = clRes.data.client.id;

    const cl2Res = await adminSession.request('/clients', {
      method: 'POST',
      body: {
        fullName: `Invited Only ${uniq}`,
        email: invitedEmail,
        phone: '+91 98200 54321',
        companyName: 'Invited Co',
        clientType: 'INDIVIDUAL',
        address: '11, Portal Ave',
        city: 'Pune',
        state: 'Maharashtra',
        pinCode: '411001',
      },
    });
    assert.equal(cl2Res.status, 201);
    invitedClientRecordId = cl2Res.data.client.id;

    const otherClient = await Client.create({
      firmId: new mongoose.Types.ObjectId(),
      createdBy: new mongoose.Types.ObjectId(),
      fullName: 'Other Firm Client',
      email: `other.${uniq}@taxoratest.in`,
      phone: '+91 99999 11111',
      companyName: 'Other Co',
      clientType: 'BUSINESS',
      address: '99, Other Rd',
      city: 'Delhi',
      state: 'Delhi',
      pinCode: '110001',
    });
    otherClientRecordId = otherClient._id.toString();

    const staffUser = await User.create({
      name: 'Staff Member',
      email: staffEmail,
      password: clientPassword,
      role: 'STAFF',
      firmId,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
    staffUserId = staffUser._id.toString();
  });

  await t.test('2. Unauthorized STAFF cannot create invitations', async () => {
    await staffSession.request('/auth/csrf-token');
    const staffLogin = await staffSession.request('/auth/login', {
      method: 'POST',
      body: { email: staffEmail, password: clientPassword },
    });
    assert.equal(staffLogin.status, 200);

    const inviteRes = await staffSession.request(`/clients/${clientRecordId}/invite`, {
      method: 'POST',
    });
    assert.equal(inviteRes.status, 403);
  });

  await t.test('3. Admin creates invitation & stores hashed token only', async () => {
    const res = await adminSession.request(`/clients/${clientRecordId}/invite`, {
      method: 'POST',
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.portalStatus.accountStatus, 'INVITED');
    assert.ok(res.data.devInvitationUrl);
    rawInviteToken = res.data.devInvitationUrl.split('/').pop();

    const storedInvite = await ClientInvitation.findOne({ clientId: clientRecordId }).lean();
    assert.ok(storedInvite);
    assert.notEqual(storedInvite.hashedToken, rawInviteToken);
    assert.equal(storedInvite.usedAt, null);

    // Also invite second client (remains INVITED to test INVITED login rejection)
    const inv2 = await adminSession.request(`/clients/${invitedClientRecordId}/invite`, {
      method: 'POST',
    });
    assert.equal(inv2.status, 201);
    secondRawInviteToken = inv2.data.devInvitationUrl.split('/').pop();
  });

  await t.test('4. INVITED client cannot log in before activation', async () => {
    await clientSession.request('/auth/csrf-token');
    const res = await clientSession.request('/auth/client/login', {
      method: 'POST',
      body: { email: invitedEmail, password: clientPassword },
    });
    assert.equal(res.status, 403);
  });

  await t.test('5. Invalid & expired invitations are rejected', async () => {
    const badRes = await publicSession.request('/client-invitations/invalidshorttoken');
    assert.equal(badRes.status, 400);

    const notFoundRes = await publicSession.request(`/client-invitations/${'a'.repeat(64)}`);
    assert.equal(notFoundRes.status, 404);

    // Expire second invitation in DB and verify rejection
    await ClientInvitation.updateOne(
      { clientId: invitedClientRecordId },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );
    const expRes = await publicSession.request(`/client-invitations/${secondRawInviteToken}`);
    assert.equal(expRes.status, 410);
  });

  await t.test('6. Valid invitation can be validated & accepted, and cannot be reused', async () => {
    const valRes = await publicSession.request(`/client-invitations/${rawInviteToken}`);
    assert.equal(valRes.status, 200);
    assert.equal(valRes.data.valid, true);
    assert.equal(valRes.data.email, clientEmail);

    const accRes = await publicSession.request('/client-invitations/accept', {
      method: 'POST',
      body: {
        token: rawInviteToken,
        password: clientPassword,
        confirmPassword: clientPassword,
      },
    });
    assert.equal(accRes.status, 200);

    // Reuse attempt rejected
    const reuseRes = await publicSession.request('/client-invitations/accept', {
      method: 'POST',
      body: {
        token: rawInviteToken,
        password: clientPassword,
        confirmPassword: clientPassword,
      },
    });
    assert.equal(reuseRes.status, 410);
  });

  await t.test('7. Duplicate portal account creation is prevented (409)', async () => {
    const dupRes = await adminSession.request(`/clients/${clientRecordId}/invite`, {
      method: 'POST',
    });
    assert.equal(dupRes.status, 409);
  });

  await t.test('8. Activated client can log in & cannot access admin APIs or other clients', async () => {
    await clientSession.request('/auth/csrf-token');
    const loginRes = await clientSession.request('/auth/client/login', {
      method: 'POST',
      body: { email: clientEmail, password: clientPassword },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.role, 'CLIENT');
    assert.equal(loginRes.data.user.clientId, clientRecordId);

    // Cannot access admin endpoints
    const clientsApi = await clientSession.request('/clients');
    assert.equal(clientsApi.status, 403);

    const docsApi = await clientSession.request('/documents');
    assert.equal(docsApi.status, 403);

    const logsApi = await clientSession.request('/activity-logs');
    assert.equal(logsApi.status, 403);

    const otherClientApi = await clientSession.request(`/clients/${otherClientRecordId}`);
    assert.equal(otherClientApi.status, 403);

    const inviteApi = await clientSession.request(`/clients/${otherClientRecordId}/invite`, {
      method: 'POST',
    });
    assert.equal(inviteApi.status, 403);
  });

  await t.test('9. DISABLED client cannot log in; re-enabling restores login', async () => {
    const disRes = await adminSession.request(`/clients/${clientRecordId}/disable-portal`, {
      method: 'POST',
    });
    assert.equal(disRes.status, 200);
    assert.equal(disRes.data.accountStatus, 'DISABLED');

    const blockedLogin = await clientSession.request('/auth/client/login', {
      method: 'POST',
      body: { email: clientEmail, password: clientPassword },
    });
    assert.equal(blockedLogin.status, 403);

    const enRes = await adminSession.request(`/clients/${clientRecordId}/enable-portal`, {
      method: 'POST',
    });
    assert.equal(enRes.status, 200);
    assert.equal(enRes.data.accountStatus, 'ACTIVE');

    const restoredLogin = await clientSession.request('/auth/client/login', {
      method: 'POST',
      body: { email: clientEmail, password: clientPassword },
    });
    assert.equal(restoredLogin.status, 200);
  });

  await t.test('10. Existing ADMIN login still works & cleanup test records', async () => {
    const adminCheck = await adminSession.request('/auth/login', {
      method: 'POST',
      body: {
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      },
    });
    assert.equal(adminCheck.status, 200);
    assert.equal(adminCheck.data.user.role, 'ADMIN');

    await ActivityLog.deleteMany({
      $or: [
        { clientId: { $in: [clientRecordId, invitedClientRecordId, otherClientRecordId] } },
        { userId: staffUserId },
      ],
    });
    await ClientInvitation.deleteMany({
      clientId: { $in: [clientRecordId, invitedClientRecordId] },
    });
    await User.deleteMany({
      $or: [
        { email: { $in: [clientEmail, invitedEmail, staffEmail] } },
        { _id: staffUserId },
      ],
    });
    await Client.deleteMany({
      _id: { $in: [clientRecordId, invitedClientRecordId, otherClientRecordId] },
    });
    await mongoose.disconnect();
  });
});
