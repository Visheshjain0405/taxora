# Taxora Firm Usage Analytics (Phase 14.7)

## 1. Overview

Phase 14.7 introduces a read-only **Firm Usage Analytics** module for the Taxora Super Admin panel. It enables the platform owner to monitor CA firm adoption, client counts, document uploads, recorded document storage, document request workflows, client submissions, and recent firm activity under Taxora's free early-access model.

No subscription plans, billing, usage-based pricing, or automated usage-based suspension/limits are included.

---

## 2. Backend API Endpoints (`/api/super-admin/analytics`)

All endpoints are read-only (`GET`) and protected by `requireSuperAdmin`.

- `GET /api/super-admin/analytics/overview?preset=&startDate=&endDate=`
  - Returns **all-time totals** (`totalFirms`, `activeFirms`, `trialFirms`, `suspendedFirms`, `disabledFirms`, `inactiveFirms`, `totalClients`, `totalDocuments`, `totalDocumentRequests`, `totalSubmissions`, `totalStoredBytes`) separately from **selected-period totals** (`clientsCreated`, `documentsUploaded`, `uploadedBytes`, `requestsCreated`, `submissionsCreated`). Note: `trialFirms` is strictly an informational count of `Firm` records with `status: 'TRIAL'` under the free early-access model; no trial expiry or access restrictions exist.
- `GET /api/super-admin/analytics/firms?page=&limit=&search=&status=&sortBy=&sortOrder=`
  - Paginated firm-wise aggregation across `Firm`, `Client`, `Document`, `DocumentRequest`, `DocumentRequestSubmission`, and `ActivityLog`. Supports search, status filtering, and sorting by `storageBytes`, `documentCount`, `clientCount`, `requestCount`, `submissionCount`, `lastActivityAt`, `firmName`, or `createdAt`.
- `GET /api/super-admin/analytics/firms/:firmId?preset=&startDate=&endDate=`
  - Read-only firm usage summary (`clientCount`, `documentCount`, `storageBytes`, `requestCount`, `submissionCount`), 6-month upload trend, and last 15 sanitized `FIRM`-scoped activity entries. Never exposes private documents or download URLs.
- `GET /api/super-admin/analytics/storage?limit=`
  - Total recorded stored bytes, uploaded document count, and top firms ranked by recorded storage with percentage share.
- `GET /api/super-admin/analytics/documents?preset=&startDate=&endDate=`
  - All-time and period document upload counts, 6-month UTC upload trend, category distribution, and firm-wise comparison.
- `GET /api/super-admin/analytics/requests?preset=&startDate=&endDate=`
  - Status breakdown for `DocumentRequest` (`pending`, `submitted`, `underReview`, `revisionRequested`, `completed`, `cancelled`, `overdue`, `awaitingClientAction`) and `DocumentRequestSubmission` (`submitted`, `underReview`, `approved`, `rejected`, `superseded`).
- `GET /api/super-admin/analytics/activity?page=&limit=&preset=&startDate=&endDate=`
  - Paginated sanitized `FIRM`-scoped `ActivityLog` entries plus period counts for `UPLOAD_DOCUMENT_FILE`, `CREATE_CLIENT`, `DOCUMENT_REQUEST_CREATED`, and `DOCUMENT_REQUEST_SUBMITTED`.

---

## 3. Aggregation & Storage Methodology

- **MongoDB Aggregation Pipelines:** Firm-wise metrics are computed directly in MongoDB using `Firm.aggregate` with `$lookup` sub-pipelines grouped by `firmId`, avoiding N+1 queries and avoiding loading collections into Node.js memory. Orphaned records referencing nonexistent `firmId`s are excluded from firm-wise rows without breaking queries.
- **Storage Calculation:** Storage is aggregated strictly from `Document` records with `uploadStatus: 'UPLOADED'` using `$sum: { $ifNull: ['$fileSize', 0] }`. Failed/pending uploads are excluded, and missing `fileSize` values are treated safely as `0`. All responses label this as `DATABASE_METADATA` (`BACKBLAZE_B2`) rather than a live Backblaze B2 bucket inventory.
- **No Double-Counting:** Approved client submissions that are also published into `Document` are tracked separately (`Document` counts vs. `DocumentRequestSubmission` counts).

---

## 4. Date Filter Behavior

- Supported `preset` values: `7d`, `30d` (default), `90d`, `year` (current UTC year), `all`, and `custom` (`startDate` + `endDate`).
- All dates are normalized to UTC day boundaries (`00:00:00.000Z` to `23:59:59.999Z`). Invalid dates, missing custom bounds, or `startDate > endDate` return `400 Bad Request`.
- All-time totals remain independent of the selected period filter.

---

## 5. Existing Indexes Verified

- `Client`: `{ firmId: 1 }`
- `Document`: `{ firmId: 1, status: 1, createdAt: -1 }`, `{ uploadStatus: 1, createdAt: -1 }`
- `DocumentRequest`: `{ firmId: 1, status: 1, createdAt: -1 }`, `{ firmId: 1, dueDate: 1, status: 1 }`
- `DocumentRequestSubmission`: `{ firmId: 1 }`, `{ status: 1 }`
- `ActivityLog`: `{ firmId: 1, scope: 1, createdAt: -1 }`

---

## 6. Known Limitations

- Storage figures reflect MongoDB `Document.fileSize` metadata for `UPLOADED` documents and do not query Backblaze B2 bucket objects directly.
- Historical documents created without `fileSize` metadata contribute `0` bytes to recorded storage.

---

## 7. Test Coverage

- [`backend/src/tests/testFirmUsageAnalytics.js`](../src/tests/testFirmUsageAnalytics.js): **6/6 passed, 0 failed** (auth isolation, overview all-time vs. period totals, firm-wise aggregation/search/filter/empty/orphaned data, date filter validation, storage/request/submission/activity analytics, and sanitized firm usage details).
