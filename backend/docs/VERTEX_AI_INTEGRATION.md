# Taxora – Phase 21: Google Vertex AI Gemini Backend Integration

## 1. Overview

Taxora uses **Google Cloud Vertex AI** via the official `@google/genai` Node.js SDK (`vertexai: true`) for AI-powered document classification, metadata extraction, and client matching.

- **Provider:** `VERTEX_AI`
- **Default Project:** `vishesh-project79` (configurable via `VERTEX_AI_PROJECT_ID` and Super Admin AI config)
- **Default Location:** `global` (configurable via `VERTEX_AI_LOCATION`)
- **Default Model:** `gemini-3.1-flash-lite` (configurable via `VERTEX_AI_MODEL` and Super Admin AI config)
- **Storage Isolation:** Documents remain private in Google Cloud Storage (`storageService.js`). The backend validates firm ownership (`assertStorageKeyBelongsToFirm`), downloads the buffer server-side, and sends inline document bytes to Vertex AI without ever creating public URLs.

---

## 2. Google Cloud Project & API Setup

1. Select the existing Google Cloud project (`vishesh-project79`). Do not create a separate project for Vertex AI.
2. Enable the **Vertex AI API** (`aiplatform.googleapis.com`):
   ```bash
   gcloud services enable aiplatform.googleapis.com --project=vishesh-project79
   ```
3. Confirm billing is linked to the project in Google Cloud Console so promotional credits apply to Vertex AI API usage.

---

## 3. IAM Roles & Authentication (Least Privilege)

### Recommended Service Account Role
Grant the backend service account only the least-privilege role required for Vertex AI inference:
- `roles/aiplatform.user` (**Vertex AI User**) on project `vishesh-project79`

Do **not** grant `roles/owner`, `roles/editor`, or `roles/aiplatform.admin` to the runtime inference service account.

### Authentication Modes (ADC)
`@google/genai` with `vertexai: true` authenticates via **Application Default Credentials (ADC)**:
1. **Google Cloud Run / GKE / GCE (Recommended in GCP):** Attach the service account to the compute workload (Workload Identity). Leave `GOOGLE_APPLICATION_CREDENTIALS` unset.
2. **Local Development:** Run `gcloud auth application-default login` or set `GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/service-account.json`.
3. **External Hosts (e.g., Render):** Mount the service-account JSON as a secret file (never commit to Git) and set `GOOGLE_APPLICATION_CREDENTIALS` to that file path.

---

## 4. Environment Variables

Configure in `backend/.env` (never commit secrets or JSON credentials to Git):

```env
VERTEX_AI_PROJECT_ID=vishesh-project79
VERTEX_AI_LOCATION=global
VERTEX_AI_MODEL=gemini-3.1-flash-lite
GOOGLE_APPLICATION_CREDENTIALS=
VERTEX_AI_MAX_CONCURRENCY=1
VERTEX_AI_REQUESTS_PER_MINUTE=10
VERTEX_AI_MAX_RETRIES=3
VERTEX_AI_MAX_OUTPUT_TOKENS=1024
VERTEX_AI_MAX_JOB_DOCUMENTS=500
VERTEX_AI_USD_TO_INR_RATE=85
VERTEX_AI_MAX_ESTIMATED_COST_INR=
```

---

## 5. Model & Location Configuration

- **Default Candidate:** `gemini-3.1-flash-lite` on `global` (supports PDF, PNG, JPEG, and structured JSON output via `responseMimeType: 'application/json'` and `responseSchema`).
- **No Silent Fallback:** If the configured model or location returns `404 MODEL_UNAVAILABLE`, Taxora returns an explicit `404` configuration error without silently switching models.
- **Super Admin Controls:** Super Admin can update `projectId`, `location`, `activeModel`, `maxConcurrency`, `requestsPerMinute`, `maxRetries`, `maxOutputTokens`, `maxJobDocuments`, `usdToInrRate`, and `rateCards` via `PATCH /api/super-admin/ai-usage/config`.

---

## 6. Global Rate Limiting, Queue & Error Handling

- **Shared Global Queue (`vertexAiQueueService.js`):** All CA firms, batches, pre-upload analyses, and backend workers share a single global concurrency & RPM limiter backed by MongoDB (`AiRateLimitState`) for cross-instance coordination.
- **Job Lifecycle:** Supports persistent job state (`AiProcessingJob`), `POST /api/ai-processing/jobs/:jobId/pause`, `POST /api/ai-processing/jobs/:jobId/resume`, `POST /api/ai-processing/jobs/:jobId/cancel`, retry of failed items, startup recovery (`recoverInterruptedAiJobs`), and idempotency guards.
- **Error Handling & Retries:**
  - `400` (`INVALID_REQUEST`): Non-retryable.
  - `401`/`403` (`AUTH_ERROR`): Non-retryable.
  - `404` (`MODEL_UNAVAILABLE`): Non-retryable.
  - `429` (`RATE_LIMIT`): Exponential backoff with jitter, respecting `retry-after` / `retryDelay` metadata.
  - `500`/`502`/`503`/`504` (`SERVICE_UNAVAILABLE`) & `TIMEOUT`: Exponential backoff with jitter up to `VERTEX_AI_MAX_RETRIES`.

---

## 7. Pricing & Cost Tracking

- Default rate card for `gemini-3.1-flash-lite` (`2026-Q4-VERTEX`):
  - **Global:** `$0.25` / 1M input tokens, `$1.50` / 1M output tokens, `$0.025` / 1M cached input tokens.
  - **Regional:** `$0.275` / 1M input tokens, `$1.65` / 1M output tokens, `$0.0275` / 1M cached input tokens.
- All dashboard costs are explicitly labeled **Estimated Vertex AI Model Usage Cost (Not Actual GCP Billing)**. Actual credit consumption must be verified in Google Cloud Billing reports.

---

## 8. Troubleshooting

- **`503 NOT_CONFIGURED`:** Verify `VERTEX_AI_PROJECT_ID`, `VERTEX_AI_LOCATION`, and `VERTEX_AI_MODEL` are set.
- **`401`/`403 AUTH_ERROR`:** Check `GOOGLE_APPLICATION_CREDENTIALS` file path or Workload Identity ADC, and confirm `roles/aiplatform.user` is granted on the project.
- **`404 MODEL_UNAVAILABLE`:** Verify `aiplatform.googleapis.com` is enabled and the selected `VERTEX_AI_MODEL` is available in `VERTEX_AI_LOCATION` (recommended: `global`).
- **`429 RATE_LIMIT`:** Lower `VERTEX_AI_MAX_CONCURRENCY` (e.g., `1`) or `VERTEX_AI_REQUESTS_PER_MINUTE` (e.g., `10`) in Super Admin AI Configuration or `.env`.
