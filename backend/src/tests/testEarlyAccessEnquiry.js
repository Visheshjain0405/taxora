import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import dotenv from 'dotenv';
import express from 'express';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { EarlyAccessEnquiry } from '../models/EarlyAccessEnquiry.js';
import { Firm } from '../models/Firm.js';
import { User } from '../models/User.js';
import publicRoutes from '../routes/publicRoutes.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/public', publicRoutes);
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });
  return app;
}

test('Phase 15: Public Early Access Enquiry API', async (t) => {
  await connectDatabase();

  const suffix = crypto.randomBytes(4).toString('hex').toLowerCase();
  const createdIds = [];
  const testEmail = `early.${suffix}@taxoratest.in`;

  const app = createTestApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await t.test('1. Validates inputs, rejects invalid Indian phone & honeypot, and blocks public GET', async () => {
      const getRes = await fetch(`${baseUrl}/api/public/early-access`);
      assert.equal(getRes.status, 404);

      const honeypotRes = await fetch(`${baseUrl}/api/public/early-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firmName: 'Spam Firm',
          contactPerson: 'Bot',
          email: testEmail,
          phone: '9876543210',
          city: 'Mumbai',
          website: 'https://spam.example.com',
        }),
      });
      assert.equal(honeypotRes.status, 400);

      const badPhoneRes = await fetch(`${baseUrl}/api/public/early-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firmName: 'Valid Firm',
          contactPerson: 'Valid Person',
          email: testEmail,
          phone: '12345',
          city: 'Mumbai',
        }),
      });
      assert.equal(badPhoneRes.status, 400);
    });

    await t.test('2. Submits enquiry, normalizes email & phone, prevents mass-assignment, and never creates Firm/User', async () => {
      const res = await fetch(`${baseUrl}/api/public/early-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firmName: 'Mehta & Co Chartered Accountants',
          contactPerson: 'Rohan Mehta',
          email: `  EARLY.${suffix}@TAXORATEST.IN `,
          phone: '+91 98765-43210',
          city: 'Ahmedabad',
          teamSize: 12,
          message: 'Interested in early access for our GST and ITR team.',
          status: 'APPROVED',
        }),
      });
      const data = await res.json();
      assert.equal(res.status, 201);
      assert.equal(data.success, true);
      assert.equal(data.enquiry.status, 'NEW');
      createdIds.push(data.enquiry.id);

      const saved = await EarlyAccessEnquiry.findById(data.enquiry.id).lean();
      assert.equal(saved.email, testEmail);
      assert.equal(saved.phone, '+919876543210');
      assert.equal(saved.status, 'NEW');
      assert.equal(saved.teamSize, 12);

      // Must NOT auto-create Firm or User
      const [firmExists, userExists] = await Promise.all([
        Firm.exists({ email: testEmail }),
        User.exists({ email: testEmail }),
      ]);
      assert.equal(firmExists, null);
      assert.equal(userExists, null);

      // Duplicate submission within 10 minutes is rate-blocked (429)
      const dupRes = await fetch(`${baseUrl}/api/public/early-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firmName: 'Mehta & Co Chartered Accountants',
          contactPerson: 'Rohan Mehta',
          email: testEmail,
          phone: '9876543210',
          city: 'Ahmedabad',
        }),
      });
      assert.equal(dupRes.status, 429);
    });
  } finally {
    if (createdIds.length) {
      await EarlyAccessEnquiry.deleteMany({ _id: { $in: createdIds } });
    }
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
