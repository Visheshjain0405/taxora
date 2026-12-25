import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Client } from '../models/Client.js';
import { User } from '../models/User.js';
import { ClientInvitation } from '../models/ClientInvitation.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  buildInvitationEmailTemplate,
  isSmtpConfigured,
  mapSmtpError,
  sendClientInvitationEmail,
  sendNewDocumentNotificationEmail,
  sendPasswordResetEmail,
  verifySmtpConnection,
} from '../services/emailService.js';
import { inviteClientToPortal } from '../services/clientPortalService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

const uniq = crypto.randomBytes(4).toString('hex');

function createMockTransport({ shouldFail = false } = {}) {
  const sentMessages = [];
  return {
    sentMessages,
    async verify() {
      if (shouldFail) {
        const err = new Error('SMTP connection refused');
        err.code = 'ECONNREFUSED';
        throw err;
      }
      return true;
    },
    async sendMail(mailOptions) {
      if (shouldFail) {
        const err = new Error('SMTP send failed');
        err.code = 'ESOCKET';
        throw err;
      }
      sentMessages.push(mailOptions);
      return { messageId: `<mock-${sentMessages.length}@taxora.test>` };
    },
  };
}

test('Phase 8: Email Service & Automated Client Invitations', async (t) => {
  await connectDatabase();

  const adminUser = await User.findOne({ role: 'ADMIN', isDeleted: { $ne: true } }).lean();
  assert.ok(adminUser, 'Seeded ADMIN user must exist');

  const actor = {
    id: adminUser._id.toString(),
    firmId: adminUser.firmId.toString(),
    name: adminUser.name,
    email: adminUser.email,
    role: 'ADMIN',
  };

  const createdClientIds = [];

  async function makeClient(suffix) {
    const client = await Client.create({
      firmId: adminUser.firmId,
      createdBy: adminUser._id,
      fullName: `Email Test Client ${suffix}`,
      email: `emailtest.${uniq}.${suffix}@taxoratest.in`,
      phone: '+91 98200 77777',
      companyName: `Email Test Co ${suffix}`,
      clientType: 'INDIVIDUAL',
      address: '10 Test Street',
      city: 'Mumbai',
      state: 'Maharashtra',
      pinCode: '400001',
      status: 'ACTIVE',
    });
    createdClientIds.push(client._id);
    return client;
  }

  t.after(async () => {
    if (createdClientIds.length > 0) {
      await ClientInvitation.deleteMany({ clientId: { $in: createdClientIds } });
      await User.deleteMany({ clientId: { $in: createdClientIds } });
      await ActivityLog.deleteMany({ clientId: { $in: createdClientIds } });
      await Client.deleteMany({ _id: { $in: createdClientIds } });
    }
    await mongoose.disconnect();
  });

  await t.test('1. buildInvitationEmailTemplate generates branded HTML & plain-text', () => {
    const tpl = buildInvitationEmailTemplate({
      clientName: 'Rohan <Sharma>',
      activationUrl: 'https://portal.taxora.in/client/activate/abc123',
      expiresInHours: 24,
      firmName: 'Taxora',
    });

    assert.equal(tpl.subject, "You're Invited to Taxora – Activate Your Client Account");
    assert.ok(tpl.html.includes('Activate Client Account'));
    assert.ok(tpl.html.includes('Rohan &lt;Sharma&gt;'));
    assert.ok(tpl.html.includes('24 hours'));
    assert.ok(tpl.html.includes('https://portal.taxora.in/client/activate/abc123'));
    assert.ok(tpl.text.includes('https://portal.taxora.in/client/activate/abc123'));
  });

  await t.test('2. Email header injection is prevented', async () => {
    const transport = createMockTransport();
    await assert.rejects(
      () =>
        sendClientInvitationEmail(
          {
            to: 'victim@example.com\r\nBcc: attacker@evil.com',
            clientName: 'Test',
            activationUrl: 'http://localhost:5174/client/activate/tok',
          },
          { transporter: transport }
        ),
      /Invalid recipient email/
    );

    await assert.rejects(
      () =>
        sendClientInvitationEmail(
          {
            to: 'valid@example.com',
            clientName: 'Test',
            activationUrl: 'http://localhost:5174/client/activate/tok\nBcc:evil',
          },
          { transporter: transport }
        ),
      /Invalid activation URL/
    );

    await sendClientInvitationEmail(
      {
        to: 'valid@example.com',
        clientName: 'Rohan\r\nBcc: evil@test.com',
        activationUrl: 'http://localhost:5174/client/activate/tok123',
      },
      { transporter: transport }
    );
    assert.equal(transport.sentMessages.length, 1);
    assert.ok(!/[\r\n]/.test(transport.sentMessages[0].subject));
  });

  await t.test('3. isSmtpConfigured reflects env state accurately', () => {
    const prev = {
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
      SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL,
    };
    try {
      delete process.env.RESEND_API_KEY;
      delete process.env.RESEND_FROM_EMAIL;
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_PORT;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;
      delete process.env.SMTP_FROM_EMAIL;
      assert.equal(isSmtpConfigured(), false);

      process.env.SMTP_HOST = 'smtp.gmail.com';
      process.env.SMTP_PORT = '587';
      process.env.SMTP_USER = 'firm@gmail.com';
      process.env.SMTP_FROM_EMAIL = 'firm@gmail.com';
      assert.equal(isSmtpConfigured(), false, 'Missing SMTP_PASS must report false');

      process.env.SMTP_PASS = 'test-app-password';
      assert.equal(isSmtpConfigured(), true);
    } finally {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  await t.test('4. verifySmtpConnection succeeds and propagates errors', async () => {
    const okTransport = createMockTransport();
    const res = await verifySmtpConnection(okTransport);
    assert.equal(res.ok, true);

    const failTransport = createMockTransport({ shouldFail: true });
    await assert.rejects(() => verifySmtpConnection(failTransport), /SMTP connection refused/);
  });

  await t.test('5. inviteClientToPortal sends email via mocked transport and logs success', async () => {
    const client = await makeClient('send-ok');
    const transport = createMockTransport();
    const prevFrontend = process.env.FRONTEND_URL;
    process.env.FRONTEND_URL = 'https://app.taxora.test';

    try {
      const result = await inviteClientToPortal({
        user: actor,
        clientId: client._id.toString(),
        emailTransport: transport,
      });

      assert.equal(result.success, true);
      assert.equal(result.emailSent, true);
      assert.equal(result.emailConfigured, true);
      assert.equal(result.portalStatus.emailStatus, 'SENT');

      assert.equal(transport.sentMessages.length, 1);
      assert.equal(transport.sentMessages[0].to, client.email);
      assert.ok(transport.sentMessages[0].html.includes('https://app.taxora.test/client/activate/'));

      const logs = await ActivityLog.find({ clientId: client._id }).lean();
      const actionTypes = logs.map((l) => l.actionType);
      assert.ok(actionTypes.includes('CLIENT_PORTAL_INVITED'));
      assert.ok(actionTypes.includes('CLIENT_PORTAL_INVITATION_EMAIL_SENT'));
    } finally {
      if (prevFrontend === undefined) delete process.env.FRONTEND_URL;
      else process.env.FRONTEND_URL = prevFrontend;
    }
  });

  await t.test('6. Resend cooldown prevents rapid duplicate invitation emails', async () => {
    const client = await makeClient('cooldown');
    const transport = createMockTransport();

    await inviteClientToPortal({
      user: actor,
      clientId: client._id.toString(),
      emailTransport: transport,
    });

    await assert.rejects(
      () =>
        inviteClientToPortal({
          user: actor,
          clientId: client._id.toString(),
          emailTransport: transport,
        }),
      (err) => err.statusCode === 429
    );

    assert.equal(transport.sentMessages.length, 1);
  });

  await t.test('7. Resend after cooldown invalidates old invite and sends fresh email', async () => {
    const client = await makeClient('resend-ok');
    const transport = createMockTransport();

    await inviteClientToPortal({
      user: actor,
      clientId: client._id.toString(),
      emailTransport: transport,
    });

    // Backdate createdAt by 65 seconds to simulate cooldown elapsed
    await ClientInvitation.collection.updateOne(
      { clientId: client._id },
      { $set: { createdAt: new Date(Date.now() - 65000) } }
    );

    const resendRes = await inviteClientToPortal({
      user: actor,
      clientId: client._id.toString(),
      emailTransport: transport,
    });

    assert.equal(resendRes.emailSent, true);
    assert.equal(transport.sentMessages.length, 2);

    const invites = await ClientInvitation.find({ clientId: client._id }).sort({ createdAt: 1 }).lean();
    assert.equal(invites.length, 2);
    assert.ok(invites[0].usedAt !== null, 'Previous unused invitation must be invalidated');
    assert.equal(invites[1].usedAt, null, 'New invitation must remain active');

    const logs = await ActivityLog.find({ clientId: client._id }).lean();
    assert.ok(logs.some((l) => l.actionType === 'CLIENT_PORTAL_INVITATION_RESENT'));
  });

  await t.test('8. Email failure keeps consistent state, logs failure, and allows immediate retry', async () => {
    const client = await makeClient('fail-retry');
    const failingTransport = createMockTransport({ shouldFail: true });

    const failRes = await inviteClientToPortal({
      user: actor,
      clientId: client._id.toString(),
      emailTransport: failingTransport,
    });

    assert.equal(failRes.success, true);
    assert.equal(failRes.emailSent, false);
    assert.equal(failRes.emailConfigured, true);
    assert.ok(failRes.emailError);
    assert.equal(failRes.portalStatus.emailStatus, 'FAILED');

    const failLogs = await ActivityLog.find({
      clientId: client._id,
      actionType: 'CLIENT_PORTAL_INVITATION_EMAIL_FAILED',
    }).lean();
    assert.equal(failLogs.length, 1);

    // Retry immediately with working transport (must NOT be blocked by 60s cooldown)
    const okTransport = createMockTransport();
    const retryRes = await inviteClientToPortal({
      user: actor,
      clientId: client._id.toString(),
      emailTransport: okTransport,
    });

    assert.equal(retryRes.emailSent, true);
    assert.equal(retryRes.portalStatus.emailStatus, 'SENT');
    assert.equal(okTransport.sentMessages.length, 1);
  });

  await t.test('9. Unconfigured SMTP returns devInvitationUrl in dev, never in production', async () => {
    const clientDev = await makeClient('no-smtp-dev');
    const prevEnv = {
      NODE_ENV: process.env.NODE_ENV,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
      SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL,
    };

    try {
      delete process.env.RESEND_API_KEY;
      delete process.env.RESEND_FROM_EMAIL;
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_PORT;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;
      delete process.env.SMTP_FROM_EMAIL;
      process.env.NODE_ENV = 'development';

      const devRes = await inviteClientToPortal({
        user: actor,
        clientId: clientDev._id.toString(),
      });
      assert.equal(devRes.emailConfigured, false);
      assert.equal(devRes.emailSent, false);
      assert.ok(devRes.devInvitationUrl);

      const clientProd = await makeClient('no-smtp-prod');
      process.env.NODE_ENV = 'production';
      const prodRes = await inviteClientToPortal({
        user: actor,
        clientId: clientProd._id.toString(),
      });
      assert.equal(prodRes.emailConfigured, false);
      assert.equal(prodRes.emailSent, false);
      assert.equal(prodRes.devInvitationUrl, undefined);
    } finally {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  await t.test('10. Prepared password reset & new document notification helpers work', async () => {
    const transport = createMockTransport();

    const resetRes = await sendPasswordResetEmail(
      {
        to: 'client@example.com',
        userName: 'Ananya',
        resetUrl: 'https://portal.taxora.in/reset/xyz',
      },
      { transporter: transport }
    );
    assert.equal(resetRes.sent, true);

    const docRes = await sendNewDocumentNotificationEmail(
      {
        to: 'client@example.com',
        clientName: 'Ananya',
        documentTitle: 'ITR FY 2025-26',
        portalUrl: 'https://portal.taxora.in/client/portal',
      },
      { transporter: transport }
    );
    assert.equal(docRes.sent, true);
    assert.equal(transport.sentMessages.length, 2);
  });

  await t.test('11. mapSmtpError classifies Gmail auth, timeout, and connection errors safely', () => {
    const authErr = mapSmtpError({ code: 'EAUTH', responseCode: 535, message: 'Invalid login secret123' });
    assert.equal(authErr.code, 'SMTP_AUTH_FAILED');
    assert.ok(!authErr.message.includes('secret123'));

    const timeoutErr = mapSmtpError({ code: 'ETIMEDOUT', message: 'Connection timeout' });
    assert.equal(timeoutErr.code, 'SMTP_TIMEOUT');

    const connErr = mapSmtpError({ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' });
    assert.equal(connErr.code, 'SMTP_CONNECTION_FAILED');

    const missingErr = mapSmtpError({ code: 'SMTP_NOT_CONFIGURED', message: 'not configured' });
    assert.equal(missingErr.code, 'SMTP_NOT_CONFIGURED');
  });

  await t.test('12. GET /api/settings/email-status requires ADMIN and never exposes credentials', async () => {
    const baseUrl = `http://localhost:${process.env.PORT || 5005}/api`;
    const unauthRes = await fetch(`${baseUrl}/settings/email-status`);
    assert.equal(unauthRes.status, 401);

    const csrfRes = await fetch(`${baseUrl}/auth/csrf-token`, {
      headers: { Origin: 'http://localhost:5174' },
    });
    const csrfCookies = csrfRes.headers.getSetCookie?.() || [];
    const csrfCookie = csrfCookies.map((c) => c.split(';')[0]).find((p) => p.startsWith('taxora_csrf='));
    const csrfData = await csrfRes.json();

    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5174',
        'Content-Type': 'application/json',
        ...(csrfCookie ? { Cookie: csrfCookie } : {}),
        'X-CSRF-Token': csrfData.csrfToken,
      },
      body: JSON.stringify({
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      }),
    });
    assert.equal(loginRes.status, 200);
    const authCookie = (loginRes.headers.getSetCookie?.() || [])
      .map((c) => c.split(';')[0])
      .find((p) => p.startsWith('taxora_token='));

    const statusRes = await fetch(`${baseUrl}/settings/email-status`, {
      headers: {
        Origin: 'http://localhost:5174',
        Cookie: [authCookie, csrfCookie].filter(Boolean).join('; '),
      },
    });
    assert.equal(statusRes.status, 200);
    const body = await statusRes.json();
    assert.equal(typeof body.configured, 'boolean');
    assert.equal(typeof body.connected, 'boolean');
    assert.equal(typeof body.message, 'string');
    assert.equal(body.user, undefined);
    assert.equal(body.pass, undefined);
    assert.equal(body.SMTP_PASS, undefined);
  });
});
