import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Firm } from '../models/Firm.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

export const TARGET_FIRMS = [
  {
    firmId: '6b1417740b37af1e1b5051b6',
    firmCode: 'TXF-001',
    firmName: 'Taxora CA Associates',
    email: 'visheshj865@gmail.com',
    status: 'ACTIVE',
  },
  {
    firmId: '6b1552f29556dbde223ecbb9',
    firmCode: 'TXF-002',
    firmName: 'Dixit Jain',
    email: 'dixitjain6609@gmail.com',
    status: 'ACTIVE',
  },
];

export const ORPHANED_FIRM_IDS = [
  '6b14334271bfada24b76d1e3',
  '6b199ce6b756153735e4b1ea',
  '6b199ce6eac733352a2a4b29',
  '6b1421b3e8df89852d5e7bf2',
  '6b199ce63574c9b1c9cababc',
];

const BUSINESS_COLLECTIONS = [
  'users',
  'clients',
  'documents',
  'documentrequests',
  'documentrequestsubmissions',
  'documentrequestreminders',
  'notifications',
  'firmsettings',
  'clientinvitations',
];

async function collectCountsAndValidate(db) {
  const allowedFirmSet = new Set(TARGET_FIRMS.map((f) => f.firmId));
  const orphanFirmSet = new Set(ORPHANED_FIRM_IDS);

  const counts = {};
  const unexpectedFirmIds = new Set();
  const orphanedFound = new Set();
  const missingFirmRecords = {};

  for (const colName of [...BUSINESS_COLLECTIONS, 'activitylogs']) {
    const col = db.collection(colName);
    const total = await col.countDocuments();
    const filter =
      colName === 'activitylogs'
        ? { scope: { $ne: 'PLATFORM' } }
        : {};

    const distinctIds = (await col.distinct('firmId', filter))
      .filter(Boolean)
      .map((id) => id.toString());

    for (const id of distinctIds) {
      if (orphanFirmSet.has(id)) orphanedFound.add(id);
      else if (!allowedFirmSet.has(id)) unexpectedFirmIds.add(id);
    }

    const missingCount = await col.countDocuments({
      ...filter,
      $or: [{ firmId: { $exists: false } }, { firmId: null }],
    });
    if (missingCount > 0) missingFirmRecords[colName] = missingCount;

    counts[colName] = total;
  }

  counts.passwordresettokens = await db.collection('passwordresettokens').countDocuments();
  counts.counters = await db.collection('counters').countDocuments();
  counts.superadmins = await db.collection('superadmins').countDocuments();
  counts.firms = await db.collection('firms').countDocuments();
  counts.activitylogs_platform = await db
    .collection('activitylogs')
    .countDocuments({ scope: 'PLATFORM' });

  // Relationship integrity checks
  const clients = await db.collection('clients').find({}, { projection: { firmId: 1, portalUserId: 1 } }).toArray();
  const clientFirmMap = new Map(clients.map((c) => [c._id.toString(), c.firmId?.toString()]));

  const users = await db.collection('users').find({}, { projection: { firmId: 1, role: 1, clientId: 1 } }).toArray();
  const userFirmMap = new Map(users.map((u) => [u._id.toString(), u.firmId?.toString()]));

  const requests = await db.collection('documentrequests').find({}, { projection: { firmId: 1, clientId: 1 } }).toArray();
  const reqFirmMap = new Map(requests.map((r) => [r._id.toString(), r.firmId?.toString()]));

  const documents = await db
    .collection('documents')
    .find({}, { projection: { firmId: 1, clientId: 1, uploadStatus: 1, storageKey: 1 } })
    .toArray();

  const docClientMismatches = documents.filter(
    (d) => !d.clientId || clientFirmMap.get(d.clientId.toString()) !== d.firmId?.toString()
  ).length;

  const reqClientMismatches = requests.filter(
    (r) => !r.clientId || clientFirmMap.get(r.clientId.toString()) !== r.firmId?.toString()
  ).length;

  const portalUserMismatches = users
    .filter((u) => u.role === 'CLIENT')
    .filter((u) => !u.clientId || clientFirmMap.get(u.clientId.toString()) !== u.firmId?.toString())
    .length;

  const invitations = await db
    .collection('clientinvitations')
    .find({}, { projection: { firmId: 1, clientId: 1, userId: 1 } })
    .toArray();
  const inviteMismatches = invitations.filter(
    (i) =>
      clientFirmMap.get(i.clientId?.toString()) !== i.firmId?.toString() ||
      userFirmMap.get(i.userId?.toString()) !== i.firmId?.toString()
  ).length;

  const submissions = await db
    .collection('documentrequestsubmissions')
    .find({}, { projection: { firmId: 1, requestId: 1, clientId: 1 } })
    .toArray();
  const submissionMismatches = submissions.filter(
    (s) =>
      reqFirmMap.get(s.requestId?.toString()) !== s.firmId?.toString() ||
      clientFirmMap.get(s.clientId?.toString()) !== s.firmId?.toString()
  ).length;

  const reminders = await db
    .collection('documentrequestreminders')
    .find({}, { projection: { firmId: 1, documentRequestId: 1 } })
    .toArray();
  const reminderMismatches = reminders.filter(
    (r) => reqFirmMap.get(r.documentRequestId?.toString()) !== r.firmId?.toString()
  ).length;

  const notifications = await db
    .collection('notifications')
    .find({}, { projection: { firmId: 1, recipientUserId: 1, clientId: 1 } })
    .toArray();
  const notificationMismatches = notifications.filter(
    (n) =>
      userFirmMap.get(n.recipientUserId?.toString()) !== n.firmId?.toString() ||
      clientFirmMap.get(n.clientId?.toString()) !== n.firmId?.toString()
  ).length;

  const uploadedDocs = documents.filter((d) => d.uploadStatus === 'UPLOADED' && d.storageKey);
  const b2PrefixInvalid = uploadedDocs.filter(
    (d) => !String(d.storageKey).includes(`/firms/${d.firmId?.toString()}/`)
  ).length;

  return {
    counts,
    orphanedFound: Array.from(orphanedFound),
    unexpectedFirmIds: Array.from(unexpectedFirmIds),
    missingFirmRecords,
    relationships: {
      docClientMismatches,
      reqClientMismatches,
      portalUserMismatches,
      inviteMismatches,
      submissionMismatches,
      reminderMismatches,
      notificationMismatches,
    },
    b2: {
      uploadedDocsChecked: uploadedDocs.length,
      b2PrefixInvalid,
    },
  };
}

async function main() {
  const isExecute = process.argv.includes('--execute');
  const mode = isExecute ? 'EXECUTE' : 'DRY_RUN';

  await connectDatabase();
  await Firm.init();
  const db = mongoose.connection.db;
  const dbName = mongoose.connection.name;

  try {
    const preCheck = await collectCountsAndValidate(db);

    if (preCheck.orphanedFound.length > 0) {
      throw new Error(`Orphaned firmIds reappeared: ${preCheck.orphanedFound.join(', ')}`);
    }
    if (preCheck.unexpectedFirmIds.length > 0) {
      throw new Error(`Unexpected firmIds found: ${preCheck.unexpectedFirmIds.join(', ')}`);
    }
    if (Object.keys(preCheck.missingFirmRecords).length > 0) {
      throw new Error(`Records missing firmId: ${JSON.stringify(preCheck.missingFirmRecords)}`);
    }
    const relFailures = Object.entries(preCheck.relationships).filter(([, v]) => v > 0);
    if (relFailures.length > 0) {
      throw new Error(`Relationship mismatches detected: ${JSON.stringify(Object.fromEntries(relFailures))}`);
    }
    if (preCheck.b2.b2PrefixInvalid > 0) {
      throw new Error(`Invalid B2 prefix count: ${preCheck.b2.b2PrefixInvalid}`);
    }

    // Check existing Firm conflicts
    const firmActions = [];
    for (const spec of TARGET_FIRMS) {
      const objId = new mongoose.Types.ObjectId(spec.firmId);
      const existingById = await Firm.findById(objId).lean();
      const existingByCode = await Firm.findOne({ firmCode: spec.firmCode }).lean();

      if (existingByCode && existingByCode._id.toString() !== spec.firmId) {
        throw new Error(`firmCode ${spec.firmCode} is already assigned to another Firm (${existingByCode._id}).`);
      }

      if (existingById) {
        if (
          existingById.firmCode !== spec.firmCode ||
          existingById.firmName !== spec.firmName ||
          existingById.email !== spec.email.toLowerCase() ||
          existingById.status !== spec.status
        ) {
          throw new Error(`Existing Firm ${spec.firmId} has conflicting metadata.`);
        }
        firmActions.push({ firmId: spec.firmId, firmCode: spec.firmCode, action: 'ALREADY_PRESENT' });
      } else {
        firmActions.push({ firmId: spec.firmId, firmCode: spec.firmCode, action: isExecute ? 'CREATE' : 'WOULD_CREATE' });
      }
    }

    let backupInfo = null;
    if (isExecute) {
      const backupDir =
        process.env.MIGRATION_BACKUP_DIR ||
        '/Users/visheshjain/.gemini/antigravity/brain/50bedf60-1eff-43ce-99d0-979f93bb8c75/scratch';
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const backupPath = path.join(backupDir, `firm_migration_backup_${ts}.json`);

      const snapshot = {
        timestamp: new Date().toISOString(),
        databaseName: dbName,
        preCheck,
        collections: {},
      };
      for (const colName of [...BUSINESS_COLLECTIONS, 'activitylogs', 'firms', 'superadmins', 'counters']) {
        snapshot.collections[colName] = await db.collection(colName).find({}).toArray();
      }
      fs.mkdirSync(backupDir, { recursive: true });
      fs.writeFileSync(backupPath, JSON.stringify(snapshot, null, 2), 'utf8');
      const stat = fs.statSync(backupPath);
      if (!stat.isFile() || stat.size === 0) {
        throw new Error('Pre-migration backup verification failed.');
      }
      backupInfo = { backupPath, bytes: stat.size };

      // Create missing Firm records idempotently
      for (const spec of TARGET_FIRMS) {
        const objId = new mongoose.Types.ObjectId(spec.firmId);
        const exists = await Firm.exists({ _id: objId });
        if (!exists) {
          await Firm.create({
            _id: objId,
            firmCode: spec.firmCode,
            firmName: spec.firmName,
            email: spec.email,
            status: spec.status,
            storageQuotaBytes: null,
            createdBy: null,
          });
        }
      }
    }

    const postCheck = await collectCountsAndValidate(db);
    const firmsInDb = await Firm.find({}).sort({ firmCode: 1 }).lean();

    console.log(
      JSON.stringify(
        {
          mode,
          databaseName: dbName,
          backupInfo,
          firmActions,
          preCounts: preCheck.counts,
          postCounts: postCheck.counts,
          relationships: postCheck.relationships,
          b2: postCheck.b2,
          firmsInDb: firmsInDb.map((f) => ({
            _id: f._id.toString(),
            firmCode: f.firmCode,
            firmName: f.firmName,
            email: f.email,
            status: f.status,
            createdBy: f.createdBy,
            storageQuotaBytes: f.storageQuotaBytes,
          })),
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
