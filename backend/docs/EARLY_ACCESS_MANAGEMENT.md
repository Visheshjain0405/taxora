# Taxora Early Access Enquiry Management (Phase 16)

## 1. Overview

Phase 16 adds a Super Admin **Early Access Enquiries** management module on top of the public enquiry collection implemented in Phase 15 (`POST /api/public/early-access`).

Approved enquiries are marked `APPROVED` for **manual onboarding**—no `Firm` or `User` records are created automatically.

---

## 2. Backend API Endpoints (`/api/super-admin/early-access`)

All endpoints require `requireSuperAdmin` and `csrfProtection` (for state-changing requests). Public, CA Admin, and Client credentials are rejected (`401`).

- `GET /api/super-admin/early-access/overview`
  - Returns `overview`: `{ total, new, contacted, approved, declined, currentMonth }`.
- `GET /api/super-admin/early-access`
  - Supports `search` (`firmName`, `contactPerson`, `email`, `phone`, `city`), `status`, `startDate`, `endDate`, `sortOrder` (`asc` | `desc`), `page`, and `limit`.
- `GET /api/super-admin/early-access/:id`
  - Returns full enquiry details including `internalNotes`.
- `PATCH /api/super-admin/early-access/:id`
  - Allows updating only `status` (`NEW`, `CONTACTED`, `APPROVED`, `DECLINED`) and `internalNotes`.
  - Rejects attempts to modify original enquiry fields (`firmName`, `contactPerson`, `email`, `phone`, `city`, `teamSize`, `message`).
  - Supports optimistic concurrency via optional `expectedUpdatedAt` (`409 Conflict` on stale write).

---

## 3. Status Definitions & Update Behavior

- `NEW` — Newly submitted enquiry from the public landing page.
- `CONTACTED` — Super Admin has contacted the CA firm.
- `APPROVED` — Accepted for manual CA firm onboarding via the Firms page.
- `DECLINED` — Enquiry declined.

---

## 4. Activity Logging

Platform-scoped (`scope: 'PLATFORM'`, `firmId: null`) events in `ActivityLog`:
- `EARLY_ACCESS_STATUS_UPDATED` (records `enquiryId`, `previousStatus`, `newStatus`).
- `EARLY_ACCESS_NOTE_UPDATED` (records `enquiryId` without logging `internalNotes` content).

---

## 5. Testing Results

- `backend/src/tests/testSuperAdminEarlyAccess.js`: Covers auth isolation, public GET block, search/filter/pagination/overview, detail retrieval & invalid IDs, status & internalNotes updates, protection of original fields, verification that `APPROVED` does not auto-create firms/users, and activity logging.
