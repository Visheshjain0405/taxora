# Multi-Tenant Service-Layer Isolation & Hardening (`Phase 14.4.7`)

## 1. Service-Level Isolation Rules

- Every firm-owned read, update, delete, count, and aggregation uses `firmId` derived strictly from trusted authentication context (`req.user.firmId` / `req.firm.id`), never from request body, query, params, or headers.
- Nested lookups (`Document` -> `Client`, `DocumentRequest` -> `Client`, `DocumentRequestSubmission` -> `DocumentRequest`/`Client`, `ClientInvitation` -> `Client`/`User`) validate matching `firmId` server-side.
- `ActivityLog` firm queries enforce both `firmId` and `scope: { $ne: 'PLATFORM' }` so platform-level Super Admin logs never appear in firm histories.

## 2. Notification Deduplication Scoping

- Updated [Notification.js](file:///Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt/backend/src/models/Notification.js#L128-L134) unique partial index from `{ eventKey: 1 }` to `{ firmId: 1, eventKey: 1 }` (and synced indexes in MongoDB).
- Updated all `eventKey` lookups in [notificationService.js](file:///Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt/backend/src/services/notificationService.js) to filter by `{ firmId, eventKey }`. One firm's `eventKey` can no longer suppress another firm's notification.

## 3. Storage Isolation (`storageService.js`)

- Added `assertStorageKeyBelongsToFirm(storageKey, expectedFirmId)` in [storageService.js](file:///Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt/backend/src/services/storageService.js#L103-L114).
- `getFileMetadata`, `createDownloadUrl`, `getFileTextPreview`, and `deleteFile` validate `expectedFirmId` against the `firms/{firmId}/` object-key prefix before issuing signed URLs or deleting B2 objects.
- Callers in `documentService.js`, `clientPortalDocumentService.js`, and `documentRequestService.js` pass the verified `firmId`.

## 4. Background Job Isolation (`reminderService.js`)

- `runReminderCycle` in [reminderService.js](file:///Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt/backend/src/services/reminderService.js#L511-L529) filters `FirmSettings` against `Firm` records whose `status` is `ACTIVE` or `TRIAL`, skipping `SUSPENDED` and `DISABLED` firms.

## 5. Platform-Level Exceptions

- `SuperAdmin` and `/api/super-admin/*` routes remain platform-level (no `firmId` filter on `SuperAdmin` or cross-firm `Document` storage aggregation in `superAdminDashboardService.js`).

## 6. Cross-Firm & Regression Verification

- `testMultiTenantIsolation.js` (**7/7 passed**, covering 19 isolation scenarios) and all 14 regression suites passed with 0 failures.
- **Remaining Risks:** `User.email` remains globally unique across the platform (one email cannot belong to two separate firms simultaneously), and `Counter` sequences (`TXD-26-...`) remain global rather than per-firm.
