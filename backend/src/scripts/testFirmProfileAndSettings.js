import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { FirmSettings } from '../models/FirmSettings.js';
import { getAdminFirmProfile, updateAdminFirmProfile } from '../services/firmSettingsService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

const BASE_URL = `http://localhost:${process.env.PORT || 5005}/api`;
const ORIGIN = 'http://localhost:5174';
const uniq = crypto.randomBytes(4).toString('hex');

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

test('Phase 11: Firm Profile, Settings & Client Portal Firm Info', async (t) => {
  await connectDatabase();

  const adminUser = await User.findOne({ role: 'ADMIN', isDeleted: { $ne: true } }).lean();
  assert.ok(adminUser, 'Seeded ADMIN user must exist');

  const firmId = adminUser.firmId;
  const otherFirmId = new mongoose.Types.ObjectId();
  const prevFirmProfile = await getAdminFirmProfile(firmId);

  const clientPass = `FirmPass!${uniq}`;
  const clientEmail = `firmclient.${uniq}@taxoratest.in`;
  let clientRecord;
  let clientPortalUser;

  t.after(async () => {
    await updateAdminFirmProfile({
      firmId,
      userId: adminUser._id,
      payload: prevFirmProfile,
    }).catch(() => {});
    await FirmSettings.deleteOne({ firmId: otherFirmId }).catch(() => {});
    if (clientPortalUser?._id) await User.deleteOne({ _id: clientPortalUser._id }).catch(() => {});
    if (clientRecord?._id) await Client.deleteOne({ _id: clientRecord._id }).catch(() => {});
    await mongoose.disconnect();
  });

  await t.test('1. Setup active client and second isolated firm settings', async () => {
    clientRecord = await Client.create({
      firmId,
      fullName: `Firm Test Client ${uniq}`,
      email: clientEmail,
      phone: '9876543210',
      clientType: 'INDIVIDUAL',
      pan: 'ABCDE1234F',
      address: '101 Marine Lines',
      city: 'Mumbai',
      state: 'Maharashtra',
      pinCode: '400020',
      status: 'ACTIVE',
      createdBy: adminUser._id,
    });

    clientPortalUser = await User.create({
      name: clientRecord.fullName,
      email: clientEmail,
      password: clientPass,
      role: 'CLIENT',
      firmId,
      clientId: clientRecord._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });

    await FirmSettings.create({
      firmId: otherFirmId,
      firmProfile: {
        firmName: 'Secret Other CA Firm',
        email: 'secret@otherfirm.in',
        phone: '1111111111',
        address: 'Other City',
        website: 'https://otherfirm.in',
      },
    });
  });

  await t.test('2. Unauthenticated requests are rejected (401)', async () => {
    const pub = createSession();
    const r1 = await pub.request('/settings/firm-profile');
    assert.equal(r1.status, 401);
    const r2 = await pub.request('/settings/storage-status');
    assert.equal(r2.status, 401);
    const r3 = await pub.request('/client-portal/firm-info');
    assert.equal(r3.status, 401);
  });

  await t.test('3. Admin can view and update Firm Profile, Account, and Storage status', async () => {
    const adminSession = createSession();
    await adminSession.request('/auth/csrf-token');
    const login = await adminSession.request('/auth/login', {
      method: 'POST',
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(login.status, 200);

    const getRes = await adminSession.request('/settings/firm-profile');
    assert.equal(getRes.status, 200);
    assert.ok(getRes.data.firmProfile.firmName);

    const updatedName = `Taxora Advisory ${uniq}`;
    const patchRes = await adminSession.request('/settings/firm-profile', {
      method: 'PATCH',
      body: {
        firmProfile: {
          firmName: updatedName,
          email: `office.${uniq}@taxoratest.in`,
          phone: '+91 98200 11223',
          address: '402 Nariman Point, Mumbai 400021',
          website: 'https://taxora-firm.example.com',
          logoUrl: 'https://taxora-firm.example.com/logo.png',
          frnNumber: '123456W',
          gstin: '27AABCT1234F1Z5',
        },
      },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.firmProfile.firmName, updatedName);

    const invalidUrl = await adminSession.request('/settings/firm-profile', {
      method: 'PATCH',
      body: { firmProfile: { website: 'javascript:alert(1)' } },
    });
    assert.equal(invalidUrl.status, 400);

    const acctRes = await adminSession.request('/settings/account');
    assert.equal(acctRes.status, 200);
    assert.equal(acctRes.data.account.role, 'ADMIN');

    const storageRes = await adminSession.request('/settings/storage-status');
    assert.equal(storageRes.status, 200);
    assert.equal(storageRes.data.storage.provider, 'GOOGLE_CLOUD_STORAGE');
    assert.equal(typeof storageRes.data.storage.totalBytes, 'number');
  });

  await t.test('4. Client can view own firm info (read-only) and cannot access admin settings', async () => {
    const clientSession = createSession();
    await clientSession.request('/auth/csrf-token');
    const login = await clientSession.request('/auth/client/login', {
      method: 'POST',
      body: { email: clientEmail, password: clientPass },
    });
    assert.equal(login.status, 200);

    // Client can view own firm's safe contact details
    const firmRes = await clientSession.request('/client-portal/firm-info');
    assert.equal(firmRes.status, 200);
    assert.equal(firmRes.data.firm.firmName, `Taxora Advisory ${uniq}`);
    assert.equal(firmRes.data.firm.email, `office.${uniq}@taxoratest.in`);
    assert.equal(firmRes.data.firm.phone, '+91 98200 11223');
    assert.equal(firmRes.data.firm.address, '402 Nariman Point, Mumbai 400021');
    assert.equal(firmRes.data.firm.website, 'https://taxora-firm.example.com');
    assert.equal(firmRes.data.firm.logoUrl, 'https://taxora-firm.example.com/logo.png');
    // Sensitive / admin-only fields must not be exposed
    assert.equal(firmRes.data.firm.frnNumber, undefined);
    assert.equal(firmRes.data.firm.gstin, undefined);

    // Spoofed firmId query parameter must be ignored (firm isolation)
    const spoofedRes = await clientSession.request(
      `/client-portal/firm-info?firmId=${otherFirmId.toString()}`
    );
    assert.equal(spoofedRes.status, 200);
    assert.equal(spoofedRes.data.firm.firmName, `Taxora Advisory ${uniq}`);
    assert.notEqual(spoofedRes.data.firm.firmName, 'Secret Other CA Firm');

    // Client cannot view or update firm profile, SMTP, storage, or account settings
    const cFirmGet = await clientSession.request('/settings/firm-profile');
    assert.equal(cFirmGet.status, 403);

    const cFirmPatch = await clientSession.request('/settings/firm-profile', {
      method: 'PATCH',
      body: { firmProfile: { firmName: 'Hacked Firm' } },
    });
    assert.equal(cFirmPatch.status, 403);

    const cEmail = await clientSession.request('/settings/email-status');
    assert.equal(cEmail.status, 403);

    const cStorage = await clientSession.request('/settings/storage-status');
    assert.equal(cStorage.status, 403);

    const cAccount = await clientSession.request('/settings/account');
    assert.equal(cAccount.status, 403);
  });
});
