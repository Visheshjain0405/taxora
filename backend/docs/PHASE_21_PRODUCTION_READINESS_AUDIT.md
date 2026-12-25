# Taxora – Phase 21: Production Readiness Audit for Gemini Vertex AI

**Audit Date:** December 23, 2026  
**Project:** `/Users/visheshjain/Library/CloudStorage/OneDrive-Personal/Vishesh/CA-Projectt`  
**Scope:** Backend, CA Admin, Super Admin, Landing Page, GCS, and Vertex AI Gemini Document Processing  
**Mode:** Audit-Only (No production deployment, no Git push, no credential creation, no auth code changes)

---

## 1. Executive Summary & Readiness Status

| Status | Count | Summary |
|---|---|---|
| **PASS** | 10 | `.gitignore` & Git hygiene, GCS/Vertex SA separation, tenant isolation, global queue/retries/idempotency, usage & cost tracking, PII masking & logging, mandatory CA review/approval, RBAC/CSRF/CORS/cookies, 28/28 backend test suites (206/206), 3/3 frontend builds |
| **WARNING** | 2 | Service-account-bound `VERTEX_AI_API_KEY` is discouraged for long-term production; Render/Vercel production env vars must be verified before deploy |
| **BLOCKED** | 1 | Live Vertex AI verification is blocked locally because `VERTEX_AI_API_KEY` is currently unset in `backend/.env` |

---

## 2. Detailed Audit Findings (12 Areas)

### 2.1 Vertex AI Authentication & Production Suitability — **WARNING / BLOCKED (Live Key Unset)**
- **Current implementation:** `backend/src/services/geminiService.js` initializes `new GoogleGenAI({ vertexai: true, apiKey: cfg.apiKey })` using `VERTEX_AI_API_KEY`, targeting `https://aiplatform.googleapis.com` (`global`) with `GOOGLE_CLOUD_PROJECT=taxora-518306` and `VERTEX_AI_MODEL=gemini-3.1-flash-lite`.
- **Finding:**
  - Google Cloud cautions against using long-lived service-account-bound authorization API keys in production because a leaked key carries the bound service account's permissions without short-lived token rotation.
  - Additionally, `VERTEX_AI_API_KEY` is currently empty in local `backend/.env`, so `testVertexAiConnection.js` reports `NOT_CONFIGURED` and live Vertex AI calls have not yet been executed.

### 2.2 Environment Variables & `.gitignore` — **PASS**
- **Verified `.gitignore`:** Ignores `.env`, `.env.*` (except `!.env.example`), `*service-account*.json`, `*gcp-key*.json`, `*gcs-key*.json`, `*.pem`, `*.key`, and `credentials/`.
- **Verified Git-tracked files:** `git ls-files` confirms zero `.env`, JSON key, `.pem`, or `.key` files are tracked in Git.
- **Verified frontend bundles:** `grep` across `admin/dist`, `super-admin/dist`, and `landing-page/dist` confirms zero occurrences of `VERTEX_AI_API_KEY`, `GEMINI_API_KEY`, `GCS_PRIVATE_KEY`, `JWT_SECRET`, or `MONGODB_URI`.

### 2.3 GCS & Vertex AI Service Account Separation — **PASS**
- **Storage SA:** `taxora-storage-service@taxora-518306.iam.gserviceaccount.com` (used exclusively by `backend/src/config/storage.js` for private bucket `taxora-documents-prod`).
- **Vertex AI SA:** `taxora-vertex-ai@taxora-518306.iam.gserviceaccount.com` (`roles/aiplatform.user`), cleanly separated from storage credentials.
- Existing GCS upload, signed URL generation, metadata checks, and firm-scoped buffer downloads remain unchanged.

### 2.4 Firm-Level Tenant Isolation — **PASS**
- `aiProcessingRoutes.js` enforces `authenticate` + `authorize('ADMIN', 'STAFF')` + `csrfProtection`.
- Every `Document`, `BulkUploadBatch`, `AiProcessingJob`, `Client`, and `storageService.downloadFileBuffer(doc.storageKey, firmId)` query is scoped to `user.firmId`.
- `assertStorageKeyBelongsToFirm()` rejects cross-firm storage keys with `403`.

### 2.5 Concurrency, Retries, Cancellation & Idempotency — **PASS**
- **Shared global queue:** `vertexAiQueueService.js` coordinates concurrency (`VERTEX_AI_MAX_CONCURRENCY=1`) and RPM (`VERTEX_AI_REQUESTS_PER_MINUTE=10`) globally across all firms, batches, pre-upload analyses, and workers via MongoDB `AiRateLimitState`.
- **Retries:** Exponential backoff with jitter up to `VERTEX_AI_MAX_RETRIES=3` for `429`, `500/502/503/504`, and timeouts/network errors. `400`, `401/403`, `404`, and `MALFORMED_OUTPUT` fail fast without retry.
- **Lifecycle & Idempotency:** Supports persistent `AiProcessingJob` state, pause/resume (`/jobs/:jobId/pause`, `/resume`), cancel (`/jobs/:jobId/cancel`), startup recovery (`recoverInterruptedAiJobs()`), and idempotency guards preventing duplicate processing of `COMPLETED` or `APPROVED` items.

### 2.6 Usage-Record Accuracy & Duplicate Prevention — **PASS**
- `AiUsageRecord` captures `provider`, `projectId`, `location`, `modelId`, `firmId`, `userId`, `batchId`, `jobId`, `documentId`, `requestedAt`, `inputTokens`, `outputTokens`, `totalTokens`, `cachedTokens`, `thinkingTokens`, `status`, `retryCount`, and `errorCategory`.
- Failed calls set `usageAvailable: false` and never fabricate token counts.

### 2.7 Cost Estimation & Historical Rate-Card Accuracy — **PASS**
- `AiUsageRecord` persists `estimatedCostUsd`, `estimatedCostInr`, `exchangeRateUsdToInr`, `pricingVersion`, and `pricingEffectiveDate` at request time, preserving historical accuracy.
- `gemini-3.1-flash-lite` rate card (`2026-Q4-VERTEX`): `$0.25` input / `$1.50` output / `$0.025` cached per 1M tokens (global).
- Super Admin responses explicitly label costs as `Estimated Vertex AI Model Usage Cost (Not Actual GCP Billing)`.

### 2.8 Sensitive Document Data Handling & Logging — **PASS**
- `validateAndSanitizeGeminiOutput()` masks full PAN (`XXXXXX1234`) and Aadhaar (`XXXX-XXXX-9012`) patterns before saving extracted metadata.
- Inline AI payload size is capped at 20 MB (`MAX_INLINE_DOCUMENT_BYTES`).
- Error handlers and connection diagnostics redact API keys and never log authorization headers.

### 2.9 AI Review & Approval Safeguards — **PASS**
- AI suggestions are stored in `AiProcessingJob.items[].extracted` and `clientMatch`.
- `Document` records are never auto-assigned or published; explicit CA Admin review (`reviewAiDocumentResult`) and approval (`approveBatchAiResults`) remain mandatory.

### 2.10 API Security, CSRF, RBAC & Error Handling — **PASS**
- Super Admin AI usage & config endpoints (`/api/super-admin/ai-usage/*`) enforce `requireSuperAdmin` and `csrfProtection`.
- CA Admin cannot access platform-wide AI cost, rate cards, or other firms' usage records.
- Central error handler in `server.js` masks `500` internal errors in production (`NODE_ENV=production`).

### 2.11 Production CORS, Cookie Settings & API URLs — **PASS (Requires Production Env Verification)**
- `origins.js` dynamically builds allowed origins from `CLIENT_URL`, `FRONTEND_URL`, and `SUPER_ADMIN_URL` (trailing slashes stripped).
- `cookies.js` sets `httpOnly: true`, `secure: true`, and `sameSite: 'none'` when `NODE_ENV === 'production'` or `RENDER` is truthy — compatible with cross-origin Vercel frontends + Render backend.

### 2.12 Backend & Frontend Deployment Compatibility — **PASS**
- `backend` (`Express`), `admin` (`Vite`), `super-admin` (`Vite`), and `landing-page` (`Vite`) all build cleanly with no shared secret leakage.

---

## 3. Critical Issues & Recommendations

### Critical / High-Priority Items
1. **Live Verification Blocked Until `VERTEX_AI_API_KEY` Is Provided:** Populate `VERTEX_AI_API_KEY` locally in `backend/.env` and run `node backend/src/scripts/testVertexAiConnection.js` + one live synthetic document test before production rollout.
2. **Production Authentication Recommendation (Migration Plan):**
   - **Short-term (Render):** If deploying on Render before migrating compute to GCP, keep `VERTEX_AI_API_KEY` strictly in Render's secret environment variables with IP/API restrictions (`aiplatform.googleapis.com` only) and rotate periodically.
   - **Recommended Production Target (GCP Cloud Run / Workload Identity or OIDC Workload Identity Federation):**
     1. Deploy backend to **Google Cloud Run** (or configure Render OIDC Workload Identity Federation with GCP).
     2. Attach `taxora-vertex-ai@taxora-518306.iam.gserviceaccount.com` (`roles/aiplatform.user`) directly to the runtime identity (zero long-lived API keys or JSON files).
     3. Update `getVertexAiClient()` in `geminiService.js` to support `AUTH_MODE=ADC` (`new GoogleGenAI({ vertexai: true, project, location })`) alongside `VERTEX_AI_API_KEY` behind an explicit config flag, verify in staging, then retire the API key.

---

## 4. Required Production Environment Variables (Backend / Render)

- `NODE_ENV=production`
- `PORT=5005` (or Render-assigned `PORT`)
- `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`
- `CLIENT_URL`, `FRONTEND_URL`, `SUPER_ADMIN_URL` (exact Vercel HTTPS origins)
- `GCS_PROJECT_ID=taxora-518306`, `GCS_BUCKET_NAME=taxora-documents-prod`, `GCS_CLIENT_EMAIL`, `GCS_PRIVATE_KEY`, `GCS_SIGNED_URL_EXPIRY=60`
- `VERTEX_AI_API_KEY=<secret>` (until ADC/Workload Identity migration)
- `GOOGLE_CLOUD_PROJECT=taxora-518306`
- `GOOGLE_CLOUD_LOCATION=global`
- `VERTEX_AI_MODEL=gemini-3.1-flash-lite`
- `VERTEX_AI_MAX_CONCURRENCY=1`, `VERTEX_AI_REQUESTS_PER_MINUTE=10`, `VERTEX_AI_MAX_RETRIES=3`, `VERTEX_AI_MAX_OUTPUT_TOKENS=1024`, `VERTEX_AI_MAX_JOB_DOCUMENTS=500`, `VERTEX_AI_USD_TO_INR_RATE=85`

---

## 5. Recommended Deployment Sequence

1. Populate `VERTEX_AI_API_KEY` in local `backend/.env` and run `node backend/src/scripts/testVertexAiConnection.js` + one live synthetic PDF test.
2. Verify `GLOBAL_GEMINI_CONFIG` in production MongoDB (`aiplatformconfigs`) has `modelId: 'gemini-3.1-flash-lite'`, `projectId: 'taxora-518306'`, `location: 'global'`.
3. Configure all production environment variables on Render (backend) and Vercel (`admin`, `super-admin`, `landing-page` `VITE_API_BASE_URL`).
4. Deploy backend first, verify `/api/health` and Super Admin `/api/super-admin/ai-usage/config`.
5. Deploy frontends, test end-to-end bulk upload → AI analysis → CA Admin review/approval → Super Admin usage analytics.

---

## 6. Verification & Test Results

### Backend Regression Suite (Sequential Run — All 28 Suites)
- **Total Suites:** 28
- **Total Tests:** 206 passed, 0 failed, 0 skipped
  - `testVertexAiIntegration.js`: 11/11 passed
  - `testVertexAiSyntheticDocs.js`: 3/3 passed
  - `testGeminiAiProcessing.js`: 7/7 passed
  - `testSuperAdminAiUsage.js`: 5/5 passed
  - `testBulkDocumentUpload.js`: 6/6 passed
  - `testEarlyAccessEnquiry.js`: 3/3 passed
  - `testFeedback.js`: 5/5 passed
  - `testFirmContext.js`: 8/8 passed
  - `testFirmModel.js`: 9/9 passed
  - `testFirmUsageAnalytics.js`: 7/7 passed
  - `testGcsStorage.js`: 8/8 passed
  - `testMultiTenantIsolation.js`: 7/7 passed
  - `testSuperAdminEarlyAccess.js`: 5/5 passed
  - `testSuperAdminFirms.js`: 6/6 passed
  - `testActivityLogs.js`: 6/6 passed
  - `testClientAuth.js`: 11/11 passed
  - `testClientPortal.js`: 8/8 passed
  - `testClients.js`: 11/11 passed
  - `testDocumentRequests.js`: 6/6 passed
  - `testDocuments.js`: 12/12 passed
  - `testEmailService.js`: 13/13 passed
  - `testFirmProfileAndSettings.js`: 5/5 passed
  - `testNotifications.js`: 8/8 passed
  - `testPasswordRecovery.js`: 8/8 passed
  - `testReminders.js`: 8/8 passed
  - `testStorageAndFiles.js`: 6/6 passed
  - `testSuperAdminAuth.js`: 8/8 passed
  - `testSuperAdminDashboard.js`: 6/6 passed

### Frontend Production Builds
- `admin`: Passed (`1720 modules`, `1.27s`)
- `super-admin`: Passed (`2111 modules`, `1.52s`)
- `landing-page`: Passed (`2687 modules`, `3.04s`)

---

## 7. Remaining Risks

1. **Live API Key Not Yet Tested:** Real `aiplatform.googleapis.com` responses, quota behavior, and token counts remain unverified until `VERTEX_AI_API_KEY` is supplied.
2. **Stale DB Config Override:** If a previous `GLOBAL_GEMINI_CONFIG` document in production MongoDB has `modelId: 'gemini-2.5-flash'` or `'gemini-3.5-flash-lite'`, it will override `VERTEX_AI_MODEL` until updated via Super Admin AI Configuration.
3. **Long-Lived Key Exposure Risk:** Service-account-bound API keys should be migrated to Cloud Run / Workload Identity Federation ADC for long-term production hardening.
