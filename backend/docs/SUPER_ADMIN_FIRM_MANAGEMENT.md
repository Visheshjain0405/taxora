# Super Admin Firm Management Backend (`Phase 14.5.1`)

## 1. API Endpoints (`/api/super-admin/firms`)

All endpoints require `requireSuperAdmin` and `csrfProtection` (state-changing routes).

- **`GET /api/super-admin/firms`** — Paginated firm list with `search` (firmName, firmCode, email), `status` filter (`ACTIVE` | `TRIAL` | `SUSPENDED` | `DISABLED`), and `sort` (`asc` | `desc` on `createdAt`).
- **`POST /api/super-admin/firms`** — Rate-limited (`firmCreateLimiter`). Atomically provisions a new `Firm`, initial `ADMIN` `User` (`accountStatus: 'INVITED'`), and `AdminInvitation` inside a MongoDB transaction. Ignores user-supplied `firmId`, `firmCode`, `status`, or `createdBy`.
- **`GET /api/super-admin/firms/:firmId`** — Returns firm profile, status, initial `ADMIN` safe info, client/document counts, uploaded storage usage (`DATABASE_METADATA`), and latest `FIRM`-scoped activity.
- **`PATCH /api/super-admin/firms/:firmId`** — Updates whitelisted profile fields (`firmName`, `email`, `phone`, `address`, `frnNumber`, `gstin`, `storageQuotaBytes`) only; blocks mass assignment of `_id`, `firmCode`, `createdBy`, `status`, and timestamps.
- **`PATCH /api/super-admin/firms/:firmId/status`** — Transitions firm status (`ACTIVE`, `TRIAL`, `SUSPENDED`, `DISABLED`) and logs `SUPER_ADMIN_FIRM_STATUS_CHANGED` in `ActivityLog` (`scope: 'PLATFORM'`).
- **`GET /api/super-admin/firms/:firmId/usage`** — Aggregates firm clients, uploaded documents, storage bytes/GB (`DATABASE_METADATA`), document requests, and active client portal accounts.
- **`POST /api/super-admin/firms/:firmId/resend-invite`** — Invalidates unused prior `AdminInvitation`s for the firm's `INVITED` admin and sends a fresh activation email.

## 2. Public Admin Activation Endpoints (`/api/auth`)

- **`GET /api/auth/admin-invitations/:token`** — Validates an admin invitation token and returns safe firm/admin metadata.
- **`POST /api/auth/admin-invitations/accept`** — Rate-limited + CSRF-protected. Sets password (bcrypt cost 12), marks `AdminInvitation.usedAt`, activates `User.accountStatus = 'ACTIVE'`, and logs `ADMIN_PORTAL_ACTIVATED`.
- **`POST /api/auth/setup`** — Disabled (returns `403`); new CA firms and `ADMIN` accounts are provisioned exclusively via Super Admin.

## 3. Firm Code Generation

- `generateUniqueFirmCode()` initializes `Counter` (`_id: 'firm_code'`) from the highest existing `TXF-NNN` code if absent, then atomically increments via `getNextSequence('firm_code')` to issue `TXF-003`, `TXF-004`, etc., safely under concurrent requests.

## 4. Verification

- `testSuperAdminFirms.js`: **6/6 passed** (covering 18 scenarios: listing, non-SuperAdmin rejection, atomic provisioning, spoofed `firmId` ignore, duplicate email 409, metrics isolation, mass-assignment protection, email failure recovery, activation, suspension/reactivation/disablement, concurrent code generation, `/auth/setup` disabled, and `TXF-001`/`TXF-002` preservation).
