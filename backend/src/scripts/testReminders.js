import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { FirmSettings } from '../models/FirmSettings.js';
import { Firm } from '../models/Firm.js';
import { DocumentRequest } from '../models/DocumentRequest.js';
import { DocumentRequestReminder } from '../models/DocumentRequestReminder.js';
import { Notification } from '../models/Notification.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  computeIstDayDiff,
  getFirmReminderPreferences,
  getRequestReminderHistory,
  runReminderCycle,
  sendManualReminder,
  updateFirmReminderPreferences,
} from '../services/reminderService.js';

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
        const err = new Error('Simulated SMTP outage');
        err.code = 'ECONNREFUSED';
        throw err;
      }
      sentMessages.push(mailOptions);
      return { messageId: `<rem-${sentMessages.length}@taxora.test>` };
    },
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

test('Phase 13: Admin-Controlled Automated Document Request Reminders', async (t) => {
  await connectDatabase();

  const adminUser = await User.findOne({ role: 'ADMIN', isDeleted: { $ne: true } }).lean();
  assert.ok(adminUser, 'Seeded ADMIN user must exist');

  // Use an isolated test firmId for deterministic scheduler tests
  const testFirmId = new mongoose.Types.ObjectId();
  const otherFirmId = new mongoose.Types.ObjectId();
  const testAdminActor = {
    id: adminUser._id.toString(),
    firmId: testFirmId.toString(),
    name: adminUser.name,
    email: adminUser.email,
    role: 'ADMIN',
  };

  const clientPass = `RemPass!${uniq}`;
  const clientEmail = `remclient.${uniq}@taxoratest.in`;
  let client;
  let portalUser;
  const createdReqIds = [];

  await Firm.create({
    _id: testFirmId,
    firmCode: `REM_${Date.now()}`,
    firmName: 'Reminder Test Firm',
    email: `remfirm.${Date.now()}@taxoratest.in`,
    status: 'ACTIVE',
  });

  t.after(async () => {
    await Firm.deleteOne({ _id: testFirmId });
    if (createdReqIds.length) {
      await DocumentRequestReminder.deleteMany({ documentRequestId: { $in: createdReqIds } });
      await DocumentRequest.deleteMany({ _id: { $in: createdReqIds } });
    }
    await FirmSettings.deleteMany({ firmId: { $in: [testFirmId, otherFirmId] } });
    if (client?._id) {
      await Notification.deleteMany({ clientId: client._id });
      await ActivityLog.deleteMany({ clientId: client._id });
      await Client.deleteOne({ _id: client._id });
    }
    await ActivityLog.deleteMany({ firmId: testFirmId });
    if (portalUser?._id) await User.deleteOne({ _id: portalUser._id });
    await mongoose.disconnect();
  });

  await t.test('1. Setup isolated firm, client, and portal user', async () => {
    client = await Client.create({
      firmId: testFirmId,
      fullName: `Reminder Client ${uniq}`,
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

    portalUser = await User.create({
      name: client.fullName,
      email: clientEmail,
      password: clientPass,
      role: 'CLIENT',
      firmId: testFirmId,
      clientId: client._id,
      status: 'ACTIVE',
      accountStatus: 'ACTIVE',
    });
  });

  await t.test('2. Reminder settings default to OFF & validation works', async () => {
    const defaults = await getFirmReminderPreferences(testFirmId);
    assert.equal(defaults.enabled, false);
    assert.equal(defaults.preDueDays, 3);
    assert.equal(defaults.overdueIntervalDays, 3);
    assert.equal(defaults.maxOverdueReminders, 3);

    await assert.rejects(
      () =>
        updateFirmReminderPreferences({
          firmId: testFirmId,
          user: testAdminActor,
          payload: { preDueDays: 0 },
        }),
      /between 1 and 30/i
    );
    await assert.rejects(
      () =>
        updateFirmReminderPreferences({
          firmId: testFirmId,
          user: testAdminActor,
          payload: { maxOverdueReminders: 15 },
        }),
      /between 1 and 10/i
    );

    const updated = await updateFirmReminderPreferences({
      firmId: testFirmId,
      user: testAdminActor,
      payload: {
        enabled: true,
        preDueDays: 3,
        dueDateReminderEnabled: true,
        overdueRemindersEnabled: true,
        overdueIntervalDays: 3,
        maxOverdueReminders: 2,
        emailEnabled: true,
        inAppEnabled: true,
      },
    });
    assert.equal(updated.enabled, true);
    assert.equal(updated.maxOverdueReminders, 2);
  });

  await t.test('3. IST date boundary calculation around midnight', async () => {
    // 2026-12-15T18:45:00Z is 2026-12-16 00:15 IST
    // 2026-12-15T18:15:00Z is 2026-12-15 23:45 IST
    const dueUtc = new Date('2026-12-16T10:00:00.000Z'); // 16 Dec IST
    const lateNight15Ist = new Date('2026-12-15T18:15:00.000Z'); // 15 Dec 23:45 IST
    const earlyMorning16Ist = new Date('2026-12-15T18:45:00.000Z'); // 16 Dec 00:15 IST

    assert.equal(computeIstDayDiff(dueUtc, lateNight15Ist), 1);
    assert.equal(computeIstDayDiff(dueUtc, earlyMorning16Ist), 0);
  });

  await t.test('4. Scheduler eligibility: upcoming, due-today, overdue intervals, max count, and excluded statuses', async () => {
    const refNow = new Date('2026-12-15T06:00:00.000Z'); // 15 Dec 2026 11:30 IST
    const in3Days = new Date('2026-12-18T06:00:00.000Z');
    const today = new Date('2026-12-15T06:00:00.000Z');
    const overdue3Days = new Date('2026-12-12T06:00:00.000Z');
    const overdue9Days = new Date('2026-12-06T06:00:00.000Z'); // seq 3 > maxOverdueReminders (2)

    const [rUpcoming, rDueToday, rOverdue1, rOverdueMaxExceeded, rSubmitted, rApproved, rCancelled] =
      await DocumentRequest.create([
        {
          firmId: testFirmId,
          clientId: client._id,
          requestedBy: adminUser._id,
          title: 'Upcoming Form 16',
          category: 'FORM_16',
          dueDate: in3Days,
          status: 'PENDING',
        },
        {
          firmId: testFirmId,
          clientId: client._id,
          requestedBy: adminUser._id,
          title: 'Due Today AIS',
          category: 'ITR',
          dueDate: today,
          status: 'REVISION_REQUESTED',
        },
        {
          firmId: testFirmId,
          clientId: client._id,
          requestedBy: adminUser._id,
          title: 'Overdue Bank Statement',
          category: 'FINANCIAL_STATEMENT',
          dueDate: overdue3Days,
          status: 'PENDING',
        },
        {
          firmId: testFirmId,
          clientId: client._id,
          requestedBy: adminUser._id,
          title: 'Overdue Beyond Max',
          category: 'ITR',
          dueDate: overdue9Days,
          status: 'OVERDUE',
        },
        {
          firmId: testFirmId,
          clientId: client._id,
          requestedBy: adminUser._id,
          title: 'Submitted Request',
          category: 'ITR',
          dueDate: today,
          status: 'SUBMITTED',
        },
        {
          firmId: testFirmId,
          clientId: client._id,
          requestedBy: adminUser._id,
          title: 'Approved Request',
          category: 'ITR',
          dueDate: today,
          status: 'APPROVED',
        },
        {
          firmId: testFirmId,
          clientId: client._id,
          requestedBy: adminUser._id,
          title: 'Cancelled Request',
          category: 'ITR',
          dueDate: today,
          status: 'CANCELLED',
        },
      ]);

    createdReqIds.push(
      rUpcoming._id,
      rDueToday._id,
      rOverdue1._id,
      rOverdueMaxExceeded._id,
      rSubmitted._id,
      rApproved._id,
      rCancelled._id
    );

    const transport = createMockTransport();

    // Concurrent scheduler execution (simulates 2 backend instances)
    const [run1, run2] = await Promise.all([
      runReminderCycle({ firmId: testFirmId, referenceDate: refNow, emailTransport: transport }),
      runReminderCycle({ firmId: testFirmId, referenceDate: refNow, emailTransport: transport }),
    ]);

    // Exactly 3 eligible reminders: rUpcoming, rDueToday, rOverdue1
    assert.equal(run1.sent + run2.sent, 3);
    assert.equal(transport.sentMessages.length, 3);

    // Excluded statuses must have 0 reminders
    const excludedCount = await DocumentRequestReminder.countDocuments({
      documentRequestId: {
        $in: [rOverdueMaxExceeded._id, rSubmitted._id, rApproved._id, rCancelled._id],
      },
    });
    assert.equal(excludedCount, 0);
  });

  await t.test('5. Failed email delivery is recorded & retry sends email without duplicating in-app notification', async () => {
    const refFail = new Date('2026-12-20T06:00:00.000Z');
    const dueIn3 = new Date('2026-12-23T06:00:00.000Z');

    const reqRetry = await DocumentRequest.create({
      firmId: testFirmId,
      clientId: client._id,
      requestedBy: adminUser._id,
      title: 'Retry Test GST',
      category: 'GST_RETURN',
      dueDate: dueIn3,
      status: 'PENDING',
    });
    createdReqIds.push(reqRetry._id);

    const failTransport = createMockTransport({ shouldFail: true });
    const cycleFail = await runReminderCycle({
      firmId: testFirmId,
      referenceDate: refFail,
      emailTransport: failTransport,
    });
    assert.equal(cycleFail.partial, 1);

    const remAfterFail = await DocumentRequestReminder.findOne({ documentRequestId: reqRetry._id }).lean();
    assert.equal(remAfterFail.deliveryStatus, 'PARTIAL');
    assert.equal(remAfterFail.inAppStatus, 'SENT');
    assert.equal(remAfterFail.emailStatus, 'FAILED');
    assert.ok(remAfterFail.errorDetails.includes('SMTP_CONNECTION_FAILED'));

    // Retry with working transport
    const okTransport = createMockTransport();
    const cycleOk = await runReminderCycle({
      firmId: testFirmId,
      referenceDate: refFail,
      emailTransport: okTransport,
    });
    assert.equal(cycleOk.sent, 1);
    assert.equal(okTransport.sentMessages.length, 1);

    const notifCount = await Notification.countDocuments({
      relatedRequestId: reqRetry._id,
      type: 'DOCUMENT_REQUEST_DUE_SOON',
    });
    assert.equal(notifCount, 1, 'Retry must NOT duplicate already-sent in-app notification');
  });

  await t.test('6. Manual reminder works when automation is OFF & double-click is prevented', async () => {
    await updateFirmReminderPreferences({
      firmId: testFirmId,
      user: testAdminActor,
      payload: { enabled: false, emailEnabled: true, inAppEnabled: true },
    });

    // Scheduler sends nothing when automation is OFF
    const disabledCycle = await runReminderCycle({
      firmId: testFirmId,
      referenceDate: new Date('2026-12-25T06:00:00.000Z'),
      emailTransport: createMockTransport(),
    });
    assert.equal(disabledCycle.firmsChecked, 0);

    const reqManual = await DocumentRequest.create({
      firmId: testFirmId,
      clientId: client._id,
      requestedBy: adminUser._id,
      title: 'Manual Reminder PAN',
      category: 'OTHER',
      dueDate: new Date('2026-12-30T06:00:00.000Z'),
      status: 'PENDING',
    });
    createdReqIds.push(reqManual._id);

    const transport = createMockTransport();
    const rem = await sendManualReminder({
      user: testAdminActor,
      requestId: reqManual._id.toString(),
      emailTransport: transport,
    });
    assert.equal(rem.reminderType, 'MANUAL');
    assert.equal(rem.deliveryStatus, 'SENT');
    assert.equal(transport.sentMessages.length, 1);

    // Double-click within 60s is prevented
    await assert.rejects(
      () =>
        sendManualReminder({
          user: testAdminActor,
          requestId: reqManual._id.toString(),
          emailTransport: transport,
        }),
      /wait a minute/i
    );

    const history = await getRequestReminderHistory({
      firmId: testFirmId,
      requestId: reqManual._id.toString(),
    });
    assert.equal(history.length, 1);
  });

  await t.test('7. HTTP endpoints enforce ADMIN authorization & firm isolation', async () => {
    const pub = createSession();
    assert.equal((await pub.request('/settings/reminders')).status, 401);

    // Client login using seeded firm's client? Use admin login to check seeded firm + client check
    const adminSession = createSession();
    await adminSession.request('/auth/csrf-token');
    const login = await adminSession.request('/auth/login', {
      method: 'POST',
      body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
    });
    assert.equal(login.status, 200);

    const getPrefs = await adminSession.request('/settings/reminders');
    assert.equal(getPrefs.status, 200);
    assert.equal(typeof getPrefs.data.reminderPreferences.enabled, 'boolean');

    // Cross-firm request reminder returns 404
    const crossRemind = await adminSession.request(`/document-requests/${createdReqIds[0]}/remind`, {
      method: 'POST',
    });
    assert.equal(crossRemind.status, 404);
  });
});
