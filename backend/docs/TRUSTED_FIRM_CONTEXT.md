# Trusted Firm Context & Authentication Enforcement (`Phase 14.4.6`)

## 1. How Firm Identity Is Resolved

1. `authenticate` ([authenticate.js](file:///Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt/backend/src/middleware/authenticate.js)) verifies the HTTP-only `taxora_token` JWT and loads the `User` record from MongoDB.
2. `User.firmId` is required on the `User` schema ([User.js](file:///Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt/backend/src/models/User.js)) with no silent `this._id` fallback.
3. `requireActiveFirm` ([requireActiveFirm.js](file:///Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt/backend/src/middleware/requireActiveFirm.js)) reads `req.user.firmId` exclusively from the authenticated `User` record, validates it as a MongoDB `ObjectId`, and loads the `Firm` document.
4. On success, `req.firm = { id, firmCode, firmName, status }` is attached to the request. `firmId` from request body, query parameters, URL params, or custom headers is never trusted.

## 2. How Firm Status Affects Access

- **`ACTIVE` / `TRIAL`:** Allowed on login (`authenticateAdmin`, `authenticateClient`), invitation acceptance, and all protected CA Admin / Staff / Client Portal routes.
- **`SUSPENDED` / `DISABLED` / Missing `Firm`:** Rejected with **HTTP 403** on both login and subsequent authenticated requests (status changes take effect immediately on the next request).

## 3. Public-Route Exceptions

The following token-based/public routes do **not** require an authenticated firm session:
- `GET /api/auth/csrf-token`, `POST /api/auth/login`, `POST /api/auth/client/login`, `POST /api/auth/logout`
- `POST /api/auth/forgot-password`, `GET /api/auth/reset-password/:token/validate`, `POST /api/auth/reset-password`
- `GET /api/client-invitations/:token`, `POST /api/client-invitations/accept` — resolves `firmId` from the stored `ClientInvitation` record and verifies it matches `Client.firmId`, `User.firmId`, and an `ACTIVE`/`TRIAL` `Firm`.

## 4. Super Admin Separation

- `SuperAdmin` remains in its own collection without `firmId` and uses `requireSuperAdmin` exclusively.
- `requireActiveFirm` is never applied to `/api/super-admin/*` routes, so Super Admin retains platform access even when a CA firm is suspended or disabled.

## 5. Error Behavior

- Missing/invalid `firmId` on `User`: **403**
- Nonexistent `Firm`: **403**
- `SUSPENDED` or `DISABLED` `Firm`: **403**
- Missing/invalid/expired JWT or inactive `User`: **401 / 403** (preserving existing `authenticate` behavior)

## 6. Verification Results

All 13 backend test suites (`testFirmContext.js`, `testFirmModel.js`, `testClientAuth.js`, `testClientPortal.js`, `testFirmProfileAndSettings.js`, `testDocuments.js`, `testDocumentRequests.js`, `testReminders.js`, `testStorageAndFiles.js`, `testNotifications.js`, `testActivityLogs.js`, `testSuperAdminAuth.js`, `testSuperAdminDashboard.js`) and both frontend production builds (`admin` and `super-admin`) passed with 0 failures.
