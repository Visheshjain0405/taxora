# Taxora – Orphaned Test Firm Cleanup Report (`Phase 14.4.4`)

**Execution Date:** 2026-12-16  
**Script:** [cleanupOrphanedTestFirms.js](file:///Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt/backend/src/scripts/cleanupOrphanedTestFirms.js)

---

## 1. Authorized Orphaned `firmId`s Deleted

1. `6b14334271bfada24b76d1e3`
2. `6b199ce6b756153735e4b1ea`
3. `6b199ce6eac733352a2a4b29`
4. `6b1421b3e8df89852d5e7bf2`
5. `6b199ce63574c9b1c9cababc`

---

## 2. Pre-Deletion Backup Details

- **Backup File:** `/Users/visheshjain/.gemini/antigravity/brain/50bedf60-1eff-43ce-99d0-979f93bb8c75/scratch/orphaned_firm_backup_2026-12-15T18-51-28-369Z.json`
- **Timestamp:** `2026-12-15T18:51:28.369Z` (`2026-12-16T00:21:28+05:30`)
- **Verified Size:** `5,846` bytes (verified on disk before any deletion).

---

## 3. MongoDB Records Deleted Per Collection

| Collection | Inventoried | Deleted | Remaining |
| --- | ---: | ---: | ---: |
| `clients` | 3 | 3 | 0 |
| `documents` | 2 | 2 | 0 |
| `activitylogs` (`scope !== 'PLATFORM'`) | 1 | 1 | 0 |
| `users` | 0 | 0 | 0 |
| `documentrequests` | 0 | 0 | 0 |
| `documentrequestsubmissions` | 0 | 0 | 0 |
| `documentrequestreminders` | 0 | 0 | 0 |
| `notifications` | 0 | 0 | 0 |
| `firmsettings` | 0 | 0 | 0 |
| `clientinvitations` | 0 | 0 | 0 |
| `passwordresettokens` | 0 | 0 | 0 |
| `firms` | 0 | 0 | 0 |
| **Total Deleted** | **6** | **6** | **0** |

---

## 4. Backblaze B2 Objects Deleted Per Firm

| Orphaned `firmId` | Exact Prefix Checked | Objects Found | Deleted | Remaining |
| --- | --- | ---: | ---: | ---: |
| `6b14334271bfada24b76d1e3` | `our-circle/taxora/firms/6b14334271bfada24b76d1e3/` | 0 | 0 | 0 |
| `6b199ce6b756153735e4b1ea` | `our-circle/taxora/firms/6b199ce6b756153735e4b1ea/` | 0 | 0 | 0 |
| `6b199ce6eac733352a2a4b29` | `our-circle/taxora/firms/6b199ce6eac733352a2a4b29/` | 0 | 0 | 0 |
| `6b1421b3e8df89852d5e7bf2` | `our-circle/taxora/firms/6b1421b3e8df89852d5e7bf2/` | 0 | 0 | 0 |
| `6b199ce63574c9b1c9cababc` | `our-circle/taxora/firms/6b199ce63574c9b1c9cababc/` | 0 | 0 | 0 |

- **Failed or Skipped Deletions:** `0`

---

## 5. Protected Active Firms & Platform Data Preservation

| Protected Entity | Before Cleanup | After Cleanup |
| --- | --- | --- |
| Firm `6b1417740b37af1e1b5051b6` | 7 users, 13 clients, 6 documents, 3 requests | 7 users, 13 clients, 6 documents, 3 requests |
| Firm `6b1552f29556dbde223ecbb9` | 4 users, 3 clients, 2 documents, 2 requests | 4 users, 3 clients, 2 documents, 2 requests |
| `ActivityLog` (`scope: 'PLATFORM'`) | 5 records | 5 records |
| `SuperAdmin` accounts | 1 record | 1 record |

---

## 6. Post-Cleanup Verification Results

- **Orphaned MongoDB records remaining:** `0` across all collections.
- **Orphaned B2 objects remaining:** `0` across all 5 prefixes.
- **Authentication & Portal Regression Checks:**
  - `node backend/src/scripts/testClientAuth.js` — **11/11 passed (0 failed)** (CA Admin login, Client Portal login/invitations/activation).
  - `node backend/src/scripts/testSuperAdminAuth.js` — **8/8 passed (0 failed)** (Super Admin login, CSRF, `/me`, `/overview`, isolation).
- **Remaining Cleanup Issues:** None. Both active firms are clean and ready for Phase 14.4.5 (`Firm` backfill migration).
