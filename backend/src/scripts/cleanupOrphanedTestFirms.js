import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { getGcsBucket, isStorageConfigured } from '../config/storage.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

export const ORPHANED_FIRM_IDS = [
  '6b14334271bfada24b76d1e3',
  '6b199ce6b756153735e4b1ea',
  '6b199ce6eac733352a2a4b29',
  '6b1421b3e8df89852d5e7bf2',
  '6b199ce63574c9b1c9cababc',
];

export const PROTECTED_FIRM_IDS = [
  '6b1417740b37af1e1b5051b6',
  '6b1552f29556dbde223ecbb9',
];

function toObjectIds(ids) {
  return ids.map((id) => new mongoose.Types.ObjectId(id));
}

async function listObjectsForPrefix(bucket, prefix) {
  const [files] = await bucket.getFiles({ prefix });
  return files.map((file) => file.name).filter(Boolean);
}

async function runCleanup() {
  const backupDir =
    process.env.CLEANUP_BACKUP_DIR ||
    '/Users/visheshjain/.gemini/antigravity/brain/50bedf60-1eff-43ce-99d0-979f93bb8c75/scratch';
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `orphaned_firm_backup_${timestamp}.json`);

  await connectDatabase();
  const db = mongoose.connection.db;

  try {
    const orphanObjIds = toObjectIds(ORPHANED_FIRM_IDS);
    const protectedObjIds = toObjectIds(PROTECTED_FIRM_IDS);

    // 1. Verify protected active firms exist
    const protectedCountsBefore = {};
    for (const pid of PROTECTED_FIRM_IDS) {
      const pObj = new mongoose.Types.ObjectId(pid);
      const [users, clients, documents, requests] = await Promise.all([
        db.collection('users').countDocuments({ firmId: pObj }),
        db.collection('clients').countDocuments({ firmId: pObj }),
        db.collection('documents').countDocuments({ firmId: pObj }),
        db.collection('documentrequests').countDocuments({ firmId: pObj }),
      ]);
      protectedCountsBefore[pid] = { users, clients, documents, requests };
      if (users === 0) {
        throw new Error(`Safety check failed: protected firm ${pid} has 0 users.`);
      }
    }

    const platformLogsBefore = await db
      .collection('activitylogs')
      .countDocuments({ scope: 'PLATFORM' });
    const superAdminsBefore = await db.collection('superadmins').countDocuments();

    // 2. Inventory MongoDB records to delete
    const affectedCollections = [
      'users',
      'clients',
      'documents',
      'documentrequests',
      'documentrequestsubmissions',
      'documentrequestreminders',
      'notifications',
      'firmsettings',
      'clientinvitations',
      'firms',
    ];

    const backupData = {
      timestamp: new Date().toISOString(),
      orphanedFirmIds: ORPHANED_FIRM_IDS,
      protectedFirmIds: PROTECTED_FIRM_IDS,
      protectedCountsBefore,
      collections: {},
    };

    const inventory = {};

    for (const colName of affectedCollections) {
      const filter =
        colName === 'firms'
          ? { _id: { $in: orphanObjIds } }
          : { firmId: { $in: orphanObjIds } };
      const docs = await db.collection(colName).find(filter).toArray();
      backupData.collections[colName] = docs;
      inventory[colName] = docs.length;
    }

    // ActivityLogs (exclude PLATFORM scope explicitly)
    const orphanLogs = await db
      .collection('activitylogs')
      .find({ firmId: { $in: orphanObjIds }, scope: { $ne: 'PLATFORM' } })
      .toArray();
    backupData.collections.activitylogs = orphanLogs;
    inventory.activitylogs = orphanLogs.length;

    // Dependent records without firmId (e.g. passwordresettokens for orphaned users)
    const orphanUserIds = (backupData.collections.users || []).map((u) => u._id);
    const orphanResetTokens = orphanUserIds.length
      ? await db.collection('passwordresettokens').find({ userId: { $in: orphanUserIds } }).toArray()
      : [];
    backupData.collections.passwordresettokens = orphanResetTokens;
    inventory.passwordresettokens = orphanResetTokens.length;

    // 3. Safety check: ensure none of the orphaned clients/docs are referenced by protected firms
    const orphanClientIds = (backupData.collections.clients || []).map((c) => c._id);
    if (orphanClientIds.length > 0) {
      const crossRefDocs = await db.collection('documents').countDocuments({
        firmId: { $in: protectedObjIds },
        clientId: { $in: orphanClientIds },
      });
      if (crossRefDocs > 0) {
        throw new Error(`Safety check failed: ${crossRefDocs} protected docs reference orphaned clients.`);
      }
    }

    // 4. Enumerate Backblaze B2 objects under exact 5 prefixes
    const b2Inventory = {};
    const protectedStorageKeys = new Set(
      (
        await db
          .collection('documents')
          .find(
            { firmId: { $in: protectedObjIds }, storageKey: { $ne: null } },
            { projection: { storageKey: 1 } }
          )
          .toArray()
      ).map((d) => d.storageKey)
    );

    const storageReady = isStorageConfigured();
    const bucket = storageReady ? getGcsBucket() : null;

    if (storageReady && bucket) {
      for (const fid of ORPHANED_FIRM_IDS) {
        const prefix = `firms/${fid}/`;
        const keys = await listObjectsForPrefix(bucket, prefix);
        for (const key of keys) {
          if (!key.startsWith(prefix)) {
            throw new Error(`Safety check failed: key ${key} does not match prefix ${prefix}`);
          }
          if (protectedStorageKeys.has(key)) {
            throw new Error(`Safety check failed: key ${key} is referenced by a protected firm.`);
          }
        }
        b2Inventory[fid] = keys;
      }
    }

    backupData.b2Inventory = b2Inventory;

    // 5. Write and verify mandatory pre-deletion backup
    fs.mkdirSync(backupDir, { recursive: true });
    fs.writeFileSync(backupPath, JSON.stringify(backupData, null, 2), 'utf8');
    const stat = fs.statSync(backupPath);
    if (!stat.isFile() || stat.size === 0) {
      throw new Error('Backup verification failed: backup file is missing or empty.');
    }

    // 6. Execute B2 deletions
    const b2Deleted = {};
    const b2Failed = [];
    if (storageReady && bucket) {
      for (const fid of ORPHANED_FIRM_IDS) {
        b2Deleted[fid] = [];
        for (const key of b2Inventory[fid] || []) {
          try {
            await bucket.file(key).delete({ ignoreNotFound: true });
            b2Deleted[fid].push(key);
          } catch (err) {
            b2Failed.push({ firmId: fid, key, error: err.message });
          }
        }
      }
    }

    if (b2Failed.length > 0) {
      throw new Error(`B2 deletion had ${b2Failed.length} failure(s); aborting DB deletion.`);
    }

    // 7. Execute MongoDB deletions in controlled order
    const deletedCounts = {};
    if (orphanUserIds.length > 0) {
      const r = await db
        .collection('passwordresettokens')
        .deleteMany({ userId: { $in: orphanUserIds } });
      deletedCounts.passwordresettokens = r.deletedCount;
    } else {
      deletedCounts.passwordresettokens = 0;
    }

    const deletionOrder = [
      'activitylogs',
      'notifications',
      'documentrequestreminders',
      'documentrequestsubmissions',
      'clientinvitations',
      'documentrequests',
      'documents',
      'clients',
      'users',
      'firmsettings',
      'firms',
    ];

    for (const colName of deletionOrder) {
      const filter =
        colName === 'firms'
          ? { _id: { $in: orphanObjIds } }
          : colName === 'activitylogs'
            ? { firmId: { $in: orphanObjIds }, scope: { $ne: 'PLATFORM' } }
            : { firmId: { $in: orphanObjIds } };
      const r = await db.collection(colName).deleteMany(filter);
      deletedCounts[colName] = r.deletedCount;
    }

    // 8. Post-deletion verification
    const remainingCounts = {};
    for (const colName of deletionOrder) {
      const filter =
        colName === 'firms'
          ? { _id: { $in: orphanObjIds } }
          : colName === 'activitylogs'
            ? { firmId: { $in: orphanObjIds }, scope: { $ne: 'PLATFORM' } }
            : { firmId: { $in: orphanObjIds } };
      remainingCounts[colName] = await db.collection(colName).countDocuments(filter);
    }

    const b2Remaining = {};
    if (storageReady && bucket) {
      for (const fid of ORPHANED_FIRM_IDS) {
        const prefix = `firms/${fid}/`;
        const keys = await listObjectsForPrefix(bucket, prefix);
        b2Remaining[fid] = keys.length;
      }
    }

    const protectedCountsAfter = {};
    for (const pid of PROTECTED_FIRM_IDS) {
      const pObj = new mongoose.Types.ObjectId(pid);
      const [users, clients, documents, requests] = await Promise.all([
        db.collection('users').countDocuments({ firmId: pObj }),
        db.collection('clients').countDocuments({ firmId: pObj }),
        db.collection('documents').countDocuments({ firmId: pObj }),
        db.collection('documentrequests').countDocuments({ firmId: pObj }),
      ]);
      protectedCountsAfter[pid] = { users, clients, documents, requests };
    }

    const platformLogsAfter = await db
      .collection('activitylogs')
      .countDocuments({ scope: 'PLATFORM' });
    const superAdminsAfter = await db.collection('superadmins').countDocuments();

    console.log(
      JSON.stringify(
        {
          backupPath,
          backupBytes: stat.size,
          inventory,
          b2InventoryCounts: Object.fromEntries(
            Object.entries(b2Inventory).map(([k, v]) => [k, v.length])
          ),
          deletedCounts,
          b2DeletedCounts: Object.fromEntries(
            Object.entries(b2Deleted).map(([k, v]) => [k, v.length])
          ),
          remainingCounts,
          b2Remaining,
          protectedCountsBefore,
          protectedCountsAfter,
          platformLogsBefore,
          platformLogsAfter,
          superAdminsBefore,
          superAdminsAfter,
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.disconnect();
  }
}

runCleanup().catch((err) => {
  console.error('Cleanup failed:', err.message);
  process.exit(1);
});
