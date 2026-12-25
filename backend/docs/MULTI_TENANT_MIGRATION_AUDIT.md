# Taxora – Multi-Tenant Migration Audit (`Phase 14.4.3`)

**Audit Date:** 2026-12-16  
**Mode:** Strictly Read-Only (zero database, schema, code, or Backblaze B2 mutations performed).

---

## 1. Collection Counts & `firmId` Coverage

| Collection | Total | Missing `firmId` | `null` `firmId` | Distinct `firmId`s | Matches `Firm._id` | Status Breakdown |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `users` | 11 | 0 | 0 | 2 | 0 / 2 | `ACTIVE`: 5, `INACTIVE`: 6 |
| `clients` | 19 | 0 | 0 | 5 | 0 / 5 | `ACTIVE`: 12, `INACTIVE`: 7 |
| `documents` | 10 | 0 | 0 | 4 | 0 / 4 | `ACTIVE`: 9, `ARCHIVED`: 1 |
| `documentrequests` | 5 | 0 | 0 | 2 | 0 / 2 | `PENDING`: 5 |
| `documentrequestsubmissions` | 0 | 0 | 0 | 0 | 0 / 0 | — |
| `documentrequestreminders` | 2 | 0 | 0 | 1 | 0 / 1 | — |
| `notifications` | 8 | 0 | 0 | 2 | 0 / 2 | — |
| `activitylogs` | 302 | 0 | 5 (`PLATFORM`) | 3 | 0 / 3 | `FIRM`: 297, `PLATFORM`: 5 |
| `firmsettings` | 1 | 0 | 0 | 1 | 0 / 1 | — |
| `clientinvitations` | 15 | 0 | 0 | 2 | 0 / 2 | — |
| `passwordresettokens` | 0 | 0 | 0 | 0 | N/A | — |
| `counters` | 2 | N/A | N/A | N/A | N/A | `document_26`: 221, `document_request_2026`: 48 |
| `firms` | 0 | N/A | N/A | N/A | N/A | — |
| `superadmins` | 1 | 1 (intended) | 1 (intended) | 0 | N/A | Platform-level |

---

## 2. Firm Identity Map

7 distinct `firmId` values were found across business collections:

1. **`6b1417740b37af1e1b5051b6`** — Active CA Firm #1
   - **ADMIN:** `Taxora Administrator` (`visheshj865@gmail.com`, `ACTIVE`)
   - **Counts:** 6 `CLIENT` users, 13 clients, 6 documents, 3 document requests, 2 reminders, 11 invitations, 5 notifications, 257 activity logs
   - **`FirmSettings`:** Present (`firmName: "Taxora CA Associates"`, other profile fields empty)
2. **`6b1552f29556dbde223ecbb9`** — Active CA Firm #2
   - **ADMIN:** `Dixit Jain` (`dixitjain6609@gmail.com`, `ACTIVE`)
   - **Counts:** 3 `CLIENT` users, 3 clients, 2 documents, 2 document requests, 4 invitations, 3 notifications, 39 activity logs
   - **`FirmSettings`:** Missing (`null`)
3. **`6b14334271bfada24b76d1e3`** — 1 client, 0 users, 0 docs, 0 settings (no ADMIN)
4. **`6b199ce6b756153735e4b1ea`** — 1 client, 0 users, 0 docs, 0 settings (no ADMIN)
5. **`6b199ce6eac733352a2a4b29`** — 1 client, 1 document, 0 users, 0 settings (no ADMIN)
6. **`6b1421b3e8df89852d5e7bf2`** — 0 clients, 1 document (`6b1421b7e8df89852d5e7c07`), 0 users, 0 settings (no ADMIN)
7. **`6b199ce63574c9b1c9cababc`** — 0 clients, 0 docs, 1 activity log, 0 users, 0 settings (no ADMIN)

---

## 3. Cross-Collection Relationship Validation

- **Documents with missing/cross-firm `clientId`:** **1** (`6b1421b7e8df89852d5e7c07` under orphaned `firmId: 6b1421b3e8df89852d5e7bf2`, referencing missing `clientId: 6b1421b3e8df89852d5e7bf4`).
- **DocumentRequests with mismatched `clientId`:** **0**
- **CLIENT portal users with mismatched `clientId`:** **0**
- **ClientInvitations with mismatched `clientId`/`userId`:** **0**
- **DocumentRequestSubmissions with mismatched `requestId`:** **0**
- **Notifications with mismatched `recipientUserId`/`clientId`:** **0**
- **FirmSettings without ADMIN:** **0**
- **ADMIN users without FirmSettings:** **1** (`6b1552f29556dbde223ecbb9` / `dixitjain6609@gmail.com`)
- **Multiple ADMIN users sharing one `firmId`:** **0**

---

## 4. Special Handling & Backblaze B2 Prefix Audit

- **`ActivityLog`:** 297 `FIRM`-scoped logs and 5 `PLATFORM`-scoped logs (`firmId: null`). `PLATFORM` logs must never be assigned a `Firm`.
- **`SuperAdmin`:** 1 platform-level account (`visheshj865@gmail.com`), no `firmId` (remains platform-level).
- **`PasswordResetToken` & `Counter`:** `passwordresettokens` (0 records) is user-scoped; `counters` (`document_26`: 221, `document_request_2026`: 48) are global sequence counters. Neither requires data migration for Phase 14.4.4.
- **Backblaze B2 Storage Keys:** All 7 `UPLOADED` documents have `storageKey`s matching `{keyPrefix}/firms/{firmId}/...` (5 under `6b1417740b37af1e1b5051b6`, 2 under `6b1552f29556dbde223ecbb9`).
  - **Key Insight:** Creating `Firm` documents with `_id` equal to each active legacy `firmId` (`6b1417740b37af1e1b5051b6` and `6b1552f29556dbde223ecbb9`) preserves every B2 object key and all foreign `firmId` references without moving a single B2 file!

---

## 5. Proposed Firm Migration Mapping

| Existing `firmId` | Evidence | ADMIN Users | Clients | Docs | `FirmSettings` | Proposed Action |
| --- | --- | ---: | ---: | ---: | --- | --- |
| `6b1417740b37af1e1b5051b6` | Active ADMIN `visheshj865@gmail.com`, B2 files, `FirmSettings` | 1 | 13 | 6 | Yes | **`CREATE_NEW_FIRM`** |
| `6b1552f29556dbde223ecbb9` | Active ADMIN `dixitjain6609@gmail.com`, B2 files | 1 | 3 | 2 | No | **`CREATE_NEW_FIRM`** |
| `6b14334271bfada24b76d1e3` | Leftover test client, no ADMIN/settings | 0 | 1 | 0 | No | **`ORPHANED_RECORD_REVIEW`** |
| `6b199ce6b756153735e4b1ea` | Leftover test client, no ADMIN/settings | 0 | 1 | 0 | No | **`ORPHANED_RECORD_REVIEW`** |
| `6b199ce6eac733352a2a4b29` | Leftover test client + doc, no ADMIN | 0 | 1 | 1 | No | **`ORPHANED_RECORD_REVIEW`** |
| `6b1421b3e8df89852d5e7bf2` | Orphaned doc (`clientId` missing), no ADMIN | 0 | 0 | 1 | No | **`ORPHANED_RECORD_REVIEW`** |
| `6b199ce63574c9b1c9cababc` | 1 orphaned activity log, no ADMIN | 0 | 0 | 0 | No | **`ORPHANED_RECORD_REVIEW`** |

### Safe Field Population for Proposed `Firm` Documents
- **`6b1417740b37af1e1b5051b6`**:
  - `_id`: `ObjectId('6b1417740b37af1e1b5051b6')`, `firmName`: `'Taxora CA Associates'` (from `FirmSettings`), `email`: `'visheshj865@gmail.com'` (from ADMIN user), `status`: `'ACTIVE'`, `firmCode`: *needs operator confirmation (e.g. `TXF-001`)*, `phone`/`address`/`frnNumber`/`gstin`/`storageQuotaBytes`: *unknown/empty*, `createdBy`: *SuperAdmin `_id`*.
- **`6b1552f29556dbde223ecbb9`**:
  - `_id`: `ObjectId('6b1552f29556dbde223ecbb9')`, `firmName`: *unknown (`FirmSettings` absent; confirm with operator before using `'Dixit Jain'`) *, `email`: `'dixitjain6609@gmail.com'`, `status`: `'ACTIVE'`, `firmCode`: *needs operator confirmation (e.g. `TXF-002`)*, `phone`/`address`/`frnNumber`/`gstin`/`storageQuotaBytes`: *unknown/empty*, `createdBy`: *SuperAdmin `_id`*.

---

## 6. Recommended Migration Strategy & Rollback

1. **Backup:** Take a full `mongodump` snapshot of the database before any write.
2. **Orphan Cleanup / Review:** Confirm with the operator whether the 5 orphaned `firmId`s (test remnants with 0 ADMINs) should be archived/deleted or left quarantined before migration.
3. **Idempotent Firm Backfill:** Insert `Firm` documents using `_id = existing firmId` (`upsert` on `_id` / `firmCode`) for `6b1417740b37af1e1b5051b6` and `6b1552f29556dbde223ecbb9`, and optionally create missing `FirmSettings` for `6b1552f29556dbde223ecbb9`.
4. **Preserve `PLATFORM` Logs & B2 Keys:** Do not modify `ActivityLog` rows with `scope: 'PLATFORM'` or any `storageKey`s.
5. **Post-Migration Validation:** Verify every active `User`, `Client`, `Document`, `DocumentRequest`, `Notification`, `FirmSettings`, and `FIRM`-scoped `ActivityLog` resolves to an existing `Firm._id`.
6. **Enable Auth Enforcement Last:** Only turn on `Firm` existence/status checks in `authenticate.js` after validation passes 100%.
7. **Rollback:** Delete the newly inserted `Firm` documents (and any backfilled `FirmSettings`) or restore from `mongodump`; because legacy `firmId`s are preserved as `Firm._id`, rollback is instant and zero-risk.

---

## 7. Unresolved Questions & GO / NO-GO Recommendation

- **Unresolved Questions:**
  1. Confirm `firmCode` values (e.g. `TXF-001`, `TXF-002`) and `firmName` for `dixitjain6609@gmail.com`.
  2. Confirm whether the 5 orphaned test `firmId`s (3 clients, 2 docs, 1 activity log) should be deleted or quarantined.
- **Recommendation:** **CONDITIONAL GO** — The two active firms (`6b1417740b37af1e1b5051b6` and `6b1552f29556dbde223ecbb9`) have 100% consistent internal relationships and B2 prefixes, making migration straightforward once the two operator questions above are confirmed.
