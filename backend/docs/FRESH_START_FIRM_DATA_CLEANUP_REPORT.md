# Taxora — Fresh Start Firm Data Cleanup Report

**Execution Date:** 2026-12-18  
**Mode:** Permanent deletion authorized without backup.

---

## 1. Target Firms Deleted

1. **`TXF-001` — Taxora CA Associates** (`6b1417740b37af1e1b5051b6`)
2. **`TXF-002` — Dixit Jain** (`6b1552f29556dbde223ecbb9`)

---

## 2. MongoDB Records Deleted (Grouped by Collection)a

| Collection | Deleted | Remaining |
| --- | ---: | ---: |
| `firms` | 2 | 0 |
| `users` (ADMIN / STAFF / CLIENT) | 12 | 0 |
| `clients` | 17 | 0 |
| `documents` | 9 | 0 |
| `documentrequests` | 6 | 0 |
| `documentrequestsubmissions` | 0 | 0 |
| `documentrequestreminders` | 2 | 0 |
| `clientinvitations` | 16 | 0 |
| `admininvitations` | 0 | 0 |
| `notifications` | 10 | 0 |
| `firmsettings` | 1 | 0 |
| `activitylogs` (`scope !== 'PLATFORM'`) | 356 | 0 |
| `passwordresettokens` (linked to target users) | 0 | 0 |
| **Total MongoDB Records Deleted** | **431** | **0** |

---

## 3. Backblaze B2 Objects Deleted Per Firm

| Firm | Exact Prefix | Objects Deleted | Remaining |
| --- | --- | ---: | ---: |
| `TXF-001` | `our-circle/taxora/firms/6b1417740b37af1e1b5051b6/` | 5 | 0 |
| `TXF-002` | `our-circle/taxora/firms/6b1552f29556dbde223ecbb9/` | 3 | 0 |
| **Total B2 Objects Deleted** | — | **8** | **0** |

---

## 4. Preserved Records

- **`SuperAdmin` accounts:** `1` before → `1` after (`visheshj865@gmail.com`).
- **`ActivityLog` (`scope: 'PLATFORM'`):** `12` before → `12` after.
- **Database collections, indexes, B2 bucket, `.env` configuration, and source code:** Unchanged.

---

## 5. Verification Checklist

| # | Verification Item | Status |
| --- | --- | --- |
| 1 | Both `Firm` records no longer exist (`0` remaining) | **PASS** |
| 2 | No ADMIN, STAFF, or CLIENT users remain for either firm (`0` remaining) | **PASS** |
| 3 | No tenant-specific database records remain (`0` remaining across all collections) | **PASS** |
| 4 | No documents or submissions remain (`0` remaining) | **PASS** |
| 5 | No associated invitations, notifications, or reminders remain (`0` remaining) | **PASS** |
| 6 | Both B2 prefixes contain zero objects (`0` remaining) | **PASS** |
| 7 | `SuperAdmin` account remains active (`1` record) | **PASS** |
| 8 | Platform activity logs (`scope: 'PLATFORM'`) remain intact (`12` records) | **PASS** |
| 9 | Super Admin auth (`testSuperAdminAuth.js` **8/8**) & dashboard (`testSuperAdminDashboard.js` **6/6**) functional | **PASS** |
| 10 | Application source code and configuration remain unchanged | **PASS** |

- **Failures / Remaining Orphaned Data:** None (`0` failures, `0` remaining records or B2 objects for either target firm).
