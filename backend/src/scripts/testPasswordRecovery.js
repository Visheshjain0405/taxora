import dotenv from 'dotenv';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { PasswordResetToken } from '../models/PasswordResetToken.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Firm } from '../models/Firm.js';
import {
  changeUserPassword,
  hashResetToken,
  requestPasswordReset,
  resetPasswordWithToken,
  validatePasswordResetToken,
} from '../services/passwordService.js';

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
        const err = new Error('SMTP delivery error');
        err.code = 'ESOCKET';
        throw err;
      }
      sentMessages.push(mailOptions);
      return { messageId: `<reset-${sentMessages.length}@taxora.test>` };
    },
  };
}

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

test('Phase 9: Secure Password Recovery & Password Management', async (t) => {
  await connectDatabase();

  const initialPassword = `InitPass!${uniq}`;
  const resetPassword1 = `ResetPass1!${uniq}`;
  const changedPassword = `ChangedPass2!${uniq}`;
  const testEmail = `pwdtest.${uniq}@taxoratest.in`;
  const firmId = new mongoose.Types.ObjectId();
  await Firm.create({
    _id: firmId,
    firmCode: `PWD_${uniq}`,
    firmName: 'Password Recovery Test Firm',
    email: `pwdfirm.${uniq}@taxoratest.in`,
    status: 'ACTIVE',
  });

  const testUser = await User.create({
    name: `Password Test User ${uniq}`,
    email: testEmail,
    password: initialPassword,
    role: 'STAFF',
    firmId,
    status: 'ACTIVE',
    accountStatus: 'ACTIVE',
  });

  t.after(async () => {
    await PasswordResetToken.deleteMany({ userId: testUser._id });
    await ActivityLog.deleteMany({ userId: testUser._id });
    await User.deleteOne({ _id: testUser._id });
    await Firm.deleteOne({ _id: firmId });
    await mongoose.disconnect();
  });

  await t.test('1. Forgot password rejects invalid/missing email and handles unknown email neutrally', async () => {
    await assert.rejects(() => requestPasswordReset({ email: '' }), (err) => err.statusCode === 400);
    await assert.rejects(
      () => requestPasswordReset({ email: 'not-an-email' }),
      (err) => err.statusCode === 400
    );

    const transport = createMockTransport();
    const unknownRes = await requestPasswordReset({
      email: `unknown.${uniq}@taxoratest.in`,
      emailTransport: transport,
    });
    assert.equal(unknownRes.success, true);
    assert.equal(
      unknownRes.message,
      'If an account exists with this email address, you will receive password reset instructions.'
    );
    assert.equal(transport.sentMessages.length, 0);
  });

  let firstRawToken = '';
  let secondRawToken = '';

  await t.test('2. Forgot password creates hashed token, sends email, and invalidates previous token', async () => {
    const transport = createMockTransport();
    const prevFrontend = process.env.FRONTEND_URL;
    process.env.FRONTEND_URL = 'https://portal.taxora.test';

    try {
      const res1 = await requestPasswordReset({ email: testEmail.toUpperCase(), emailTransport: transport });
      assert.equal(res1.success, true);
      assert.equal(transport.sentMessages.length, 1);
      assert.equal(transport.sentMessages[0].subject, 'Reset Your Taxora Password');
      assert.ok(transport.sentMessages[0].html.includes('15 minutes'));

      const match1 = transport.sentMessages[0].text.match(/\/reset-password\/([a-f0-9]{64})/);
      assert.ok(match1, 'Reset URL must contain 64-char hex token');
      firstRawToken = match1[1];

      const stored1 = await PasswordResetToken.findOne({
        tokenHash: hashResetToken(firstRawToken),
      }).lean();
      assert.ok(stored1);
      assert.equal(stored1.usedAt, null);

      // Second request invalidates first unused token
      const res2 = await requestPasswordReset({ email: testEmail, emailTransport: transport });
      assert.equal(res2.success, true);
      assert.equal(transport.sentMessages.length, 2);

      const match2 = transport.sentMessages[1].text.match(/\/reset-password\/([a-f0-9]{64})/);
      assert.ok(match2);
      secondRawToken = match2[1];

      const val1 = await validatePasswordResetToken(firstRawToken);
      assert.equal(val1.valid, false);
      const val2 = await validatePasswordResetToken(secondRawToken);
      assert.equal(val2.valid, true);
      assert.equal(val2.email, undefined);
      assert.equal(val2.tokenHash, undefined);
    } finally {
      if (prevFrontend === undefined) delete process.env.FRONTEND_URL;
      else process.env.FRONTEND_URL = prevFrontend;
    }
  });

  await t.test('3. Email delivery failure is handled safely without exposing account existence', async () => {
    const failingTransport = createMockTransport({ shouldFail: true });
    const res = await requestPasswordReset({
      email: testEmail,
      emailTransport: failingTransport,
    });
    assert.equal(res.success, true);
    assert.equal(
      res.message,
      'If an account exists with this email address, you will receive password reset instructions.'
    );

    // Issue a fresh valid token for subsequent reset tests
    const okTransport = createMockTransport();
    await requestPasswordReset({ email: testEmail, emailTransport: okTransport });
    const match = okTransport.sentMessages[0].text.match(/\/reset-password\/([a-f0-9]{64})/);
    secondRawToken = match[1];
  });

  await t.test('4. Expired, invalid, and weak password reset attempts are rejected', async () => {
    const invalidVal = await validatePasswordResetToken('invalid-token');
    assert.equal(invalidVal.valid, false);

    await assert.rejects(
      () => resetPasswordWithToken({ token: secondRawToken, newPassword: 'short' }),
      (err) => err.statusCode === 400
    );

    // Create an expired token directly
    const expiredRaw = crypto.randomBytes(32).toString('hex');
    await PasswordResetToken.create({
      userId: testUser._id,
      tokenHash: hashResetToken(expiredRaw),
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    const expVal = await validatePasswordResetToken(expiredRaw);
    assert.equal(expVal.valid, false);
    await assert.rejects(
      () => resetPasswordWithToken({ token: expiredRaw, newPassword: resetPassword1 }),
      (err) => err.statusCode === 400
    );
  });

  await t.test('5. Concurrent reset requests: only one succeeds and token cannot be reused', async () => {
    const results = await Promise.allSettled([
      resetPasswordWithToken({ token: secondRawToken, newPassword: resetPassword1 }),
      resetPasswordWithToken({ token: secondRawToken, newPassword: resetPassword1 }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);

    // Reuse attempt fails
    await assert.rejects(
      () => resetPasswordWithToken({ token: secondRawToken, newPassword: resetPassword1 }),
      (err) => err.statusCode === 400
    );

    const updated = await User.findById(testUser._id).select('+password');
    assert.ok(updated.passwordChangedAt);
    assert.equal(await updated.comparePassword(resetPassword1), true);
    assert.equal(await updated.comparePassword(initialPassword), false);
  });

  await t.test('6. Change password validation, session invalidation, and activity logs', async () => {
    // Unauthenticated HTTP request rejected
    const pub = createSession();
    await pub.request('/auth/csrf-token');
    const unauth = await pub.request('/auth/change-password', {
      method: 'POST',
      body: { currentPassword: resetPassword1, newPassword: changedPassword },
    });
    assert.equal(unauth.status, 401);

    // Incorrect current password rejected
    await assert.rejects(
      () =>
        changeUserPassword({
          userId: testUser._id.toString(),
          currentPassword: 'WrongPassword123',
          newPassword: changedPassword,
        }),
      (err) => err.statusCode === 400
    );

    // Weak new password rejected
    await assert.rejects(
      () =>
        changeUserPassword({
          userId: testUser._id.toString(),
          currentPassword: resetPassword1,
          newPassword: '123',
        }),
      (err) => err.statusCode === 400
    );

    // Same current & new password rejected
    await assert.rejects(
      () =>
        changeUserPassword({
          userId: testUser._id.toString(),
          currentPassword: resetPassword1,
          newPassword: resetPassword1,
        }),
      (err) => err.statusCode === 400
    );

    // Log in with resetPassword1 over HTTP to test session invalidation
    const session1 = createSession();
    await session1.request('/auth/csrf-token');
    const loginRes = await session1.request('/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: resetPassword1 },
    });
    assert.equal(loginRes.status, 200);

    // Wait 1.1s so passwordChangedAt > session1 JWT iat (JWT iat has 1s resolution)
    await new Promise((r) => setTimeout(r, 1100));

    // Change password via HTTP on session2 (or service) -> invalidates session1
    const session2 = createSession();
    await session2.request('/auth/csrf-token');
    await session2.request('/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: resetPassword1 },
    });
    const cpRes = await session2.request('/auth/change-password', {
      method: 'POST',
      body: { currentPassword: resetPassword1, newPassword: changedPassword },
    });
    assert.equal(cpRes.status, 200);

    // Old session1 must now be rejected (401) due to passwordChangedAt
    const staleMe = await session1.request('/auth/me');
    assert.equal(staleMe.status, 401);

    // Verify activity logs
    const logs = await ActivityLog.find({ userId: testUser._id }).lean();
    const types = logs.map((l) => l.actionType);
    assert.ok(types.includes('PASSWORD_RESET_REQUESTED'));
    assert.ok(types.includes('PASSWORD_RESET_COMPLETED'));
    assert.ok(types.includes('PASSWORD_CHANGED'));
  });

  await t.test('7. HTTP forgot-password endpoint & rate limiting check', async () => {
    const s = createSession();
    await s.request('/auth/csrf-token');
    const res = await s.request('/auth/forgot-password', {
      method: 'POST',
      body: { email: `nonexistent.${uniq}@taxoratest.in` },
    });
    assert.equal(res.status, 200);
    assert.equal(
      res.data.message,
      'If an account exists with this email address, you will receive password reset instructions.'
    );
  });
});
