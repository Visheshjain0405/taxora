import assert from 'node:assert/strict';
import test from 'node:test';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Firm, FIRM_STATUSES } from '../models/Firm.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

test('Phase 14.4.2: Firm Mongoose Model', async (t) => {
  await connectDatabase();
  await Firm.init();

  const ts = Date.now();
  const createdIds = [];

  try {
    await t.test('1. Valid Firm can be created with full fields and timestamps', async () => {
      const superAdminId = new mongoose.Types.ObjectId();
      const firm = await Firm.create({
        firmCode: `FIRM-${ts}-1`,
        firmName: 'Mehta & Associates LLP',
        email: 'Admin@MehtaCA.test',
        phone: '+91 98200 12345',
        address: '402 Nariman Point, Mumbai',
        frnNumber: '123456W',
        gstin: '27aabcm1234a1z5',
        status: 'TRIAL',
        storageQuotaBytes: 5 * 1024 * 1024 * 1024,
        createdBy: superAdminId,
      });
      createdIds.push(firm._id);

      assert.ok(firm._id);
      assert.equal(firm.firmCode, `FIRM-${ts}-1`);
      assert.equal(firm.firmName, 'Mehta & Associates LLP');
      assert.equal(firm.email, 'admin@mehtaca.test');
      assert.equal(firm.gstin, '27AABCM1234A1Z5');
      assert.equal(firm.status, 'TRIAL');
      assert.equal(firm.storageQuotaBytes, 5 * 1024 * 1024 * 1024);
      assert.equal(firm.createdBy.toString(), superAdminId.toString());
      assert.ok(firm.createdAt instanceof Date);
      assert.ok(firm.updatedAt instanceof Date);
    });

    await t.test('2. Required fields and empty strings are validated', async () => {
      await assert.rejects(
        () => Firm.create({ firmName: 'Missing Code', email: 'a@b.com' }),
        /Firm code is required/i
      );

      await assert.rejects(
        () => Firm.create({ firmCode: `   `, firmName: 'Empty Code', email: 'a@b.com' }),
        /Firm code/i
      );

      await assert.rejects(
        () => Firm.create({ firmCode: `CODE-${ts}`, email: 'a@b.com' }),
        /Firm name is required/i
      );

      await assert.rejects(
        () => Firm.create({ firmCode: `CODE-${ts}-2`, firmName: '   ', email: 'a@b.com' }),
        /Firm name/i
      );

      await assert.rejects(
        () => Firm.create({ firmCode: `CODE-${ts}-3`, firmName: 'Missing Email' }),
        /Firm email is required/i
      );

      await assert.rejects(
        () =>
          Firm.create({
            firmCode: `CODE-${ts}-4`,
            firmName: 'Bad Email',
            email: 'not-an-email',
          }),
        /valid email/i
      );
    });

    await t.test('3. Firm code is unique (case-insensitive via normalization)', async () => {
      const code = `UNIQ-${ts}`;
      const first = await Firm.create({
        firmCode: code,
        firmName: 'First Firm',
        email: `first.${ts}@taxora.test`,
      });
      createdIds.push(first._id);

      await assert.rejects(
        () =>
          Firm.create({
            firmCode: code.toLowerCase(),
            firmName: 'Duplicate Code Firm',
            email: `second.${ts}@taxora.test`,
          }),
        /duplicate key/i
      );
    });

    await t.test('4. Firm code is trimmed and uppercased; email is trimmed and lowercased', async () => {
      const firm = await Firm.create({
        firmCode: `  norm_${ts}  `,
        firmName: '  Normalized Firm  ',
        email: `  Mixed.Case.${ts}@Taxora.Test  `,
      });
      createdIds.push(firm._id);

      assert.equal(firm.firmCode, `NORM_${ts}`);
      assert.equal(firm.firmName, 'Normalized Firm');
      assert.equal(firm.email, `mixed.case.${ts}@taxora.test`);
    });

    await t.test('5. Invalid status is rejected and default status is ACTIVE', async () => {
      assert.deepEqual(FIRM_STATUSES, ['ACTIVE', 'TRIAL', 'SUSPENDED', 'DISABLED']);

      await assert.rejects(
        () =>
          Firm.create({
            firmCode: `BADSTAT-${ts}`,
            firmName: 'Bad Status Firm',
            email: `badstat.${ts}@taxora.test`,
            status: 'ARCHIVED',
          }),
        /ACTIVE, TRIAL, SUSPENDED, or DISABLED/i
      );

      const defaultFirm = await Firm.create({
        firmCode: `DEFSTAT-${ts}`,
        firmName: 'Default Status Firm',
        email: `defstat.${ts}@taxora.test`,
      });
      createdIds.push(defaultFirm._id);
      assert.equal(defaultFirm.status, 'ACTIVE');
    });

    await t.test('6. Negative storage quota is rejected and zero quota is allowed', async () => {
      await assert.rejects(
        () =>
          Firm.create({
            firmCode: `NEGQ-${ts}`,
            firmName: 'Negative Quota Firm',
            email: `negq.${ts}@taxora.test`,
            storageQuotaBytes: -1024,
          }),
        /cannot be negative/i
      );

      const zeroQuotaFirm = await Firm.create({
        firmCode: `ZEROQ-${ts}`,
        firmName: 'Zero Quota Firm',
        email: `zeroq.${ts}@taxora.test`,
        storageQuotaBytes: 0,
      });
      createdIds.push(zeroQuotaFirm._id);
      assert.equal(zeroQuotaFirm.storageQuotaBytes, 0);
    });

    await t.test('7. Optional fields can be omitted', async () => {
      const minimal = await Firm.create({
        firmCode: `MIN-${ts}`,
        firmName: 'Minimal Firm',
        email: `min.${ts}@taxora.test`,
      });
      createdIds.push(minimal._id);

      assert.equal(minimal.phone, '');
      assert.equal(minimal.address, '');
      assert.equal(minimal.frnNumber, '');
      assert.equal(minimal.gstin, '');
      assert.equal(minimal.storageQuotaBytes, null);
      assert.equal(minimal.createdBy, null);
    });

    await t.test('8. Multiple firms can share the same email address', async () => {
      const sharedEmail = `shared.admin.${ts}@taxora.test`;
      const f1 = await Firm.create({
        firmCode: `SHARE1-${ts}`,
        firmName: 'Shared Email Firm One',
        email: sharedEmail,
      });
      const f2 = await Firm.create({
        firmCode: `SHARE2-${ts}`,
        firmName: 'Shared Email Firm Two',
        email: sharedEmail.toUpperCase(),
      });
      createdIds.push(f1._id, f2._id);

      assert.equal(f1.email, sharedEmail);
      assert.equal(f2.email, sharedEmail);
      assert.notEqual(f1._id.toString(), f2._id.toString());
    });
  } finally {
    if (createdIds.length > 0) {
      await Firm.deleteMany({ _id: { $in: createdIds } });
    }
    await mongoose.disconnect();
  }
});
