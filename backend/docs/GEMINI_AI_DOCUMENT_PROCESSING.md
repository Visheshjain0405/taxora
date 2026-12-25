# Taxora – Gemini AI Document Processing (Phase 20)

## 1. Environment Variables (Backend Only)

- `GEMINI_API_KEY`: Google Gemini API key (stored only in `backend/.env`; never exposed to frontends).
- `GEMINI_MODEL`: Default `gemini-2.5-flash`.
- `GEMINI_MAX_CONCURRENCY`: Max parallel Gemini requests per job (default `2`, capped at `5`).
- `GEMINI_MAX_OUTPUT_TOKENS`: Max output tokens per request (default `1024`).
- `GEMINI_MAX_JOB_DOCUMENTS`: Max documents per AI processing job (default `500`).
- `GEMINI_USD_TO_INR_RATE`: Exchange rate used for INR cost estimates (default `85`).
- `GEMINI_MAX_ESTIMATED_COST_INR`: Optional preflight cost ceiling.

---

## 2. Model Selection & Pricing Rate Card

- **Default Model**: `gemini-2.5-flash` (supports multimodal PDF & image analysis with structured JSON output).
- **Configured Rate Card** (`backend/src/config/gemini.js`, `2026-Q4`, effective `2026-01-01`, source: `https://ai.google.dev/gemini-api/docs/pricing`):
  - `gemini-2.5-flash`: `$0.30 / 1M` input tokens, `$2.50 / 1M` output tokens, `$0.03 / 1M` cached read tokens.
  - `gemini-2.5-flash-lite`: `$0.10 / 1M` input tokens, `$0.40 / 1M` output tokens, `$0.01 / 1M` cached read tokens.
- **Estimated Cost Formula**: `(nonCachedInputTokens * inputRate + cachedTokens * cachedRate + outputTokens * outputRate) / 1,000,000`, converted to INR using `GEMINI_USD_TO_INR_RATE`.
- Figures are labeled **Estimated Gemini API Cost** and are rate-card estimates, not live Google billing invoices.

---

## 3. Processing Workflow & Job States

1. CA Admin completes a Bulk Document Upload (`BulkUploadBatch`).
2. CA Admin clicks **Run AI Processing** and confirms eligible document count & rate-card notice.
3. `POST /api/ai-processing/batches/:batchId/start` creates an `AiProcessingJob` (`202 Accepted`) and processes uploaded documents in a controlled background queue.
4. **Job States**: `PENDING`, `RUNNING`, `COMPLETED`, `COMPLETED_WITH_ERRORS`, `FAILED`, `CANCELLED`.
5. **Document Item States**: `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `APPROVED`, `REJECTED`.
6. CA Admin reviews suggestions, adjusts client/category/FY/AY if needed, and explicitly approves (`POST /api/ai-processing/batches/:batchId/approve`). Approval updates `Document` metadata without auto-publishing or sharing with clients.

---

## 4. API Endpoints

### CA Admin Processing Endpoints (`authenticate`, `authorize('ADMIN', 'STAFF')`, `csrfProtection`, `firmId` isolated)
- `POST /api/ai-processing/analyze-file` (pre-upload temporary AI analysis for bulk file selection; validates file, analyzes via Gemini, matches firm clients, records `AiUsageRecord`, cleans up temp file without uploading to GCS)
- `GET /api/ai-processing/batches/:batchId`
- `POST /api/ai-processing/batches/:batchId/start`
- `GET /api/ai-processing/jobs/:jobId`
- `POST /api/ai-processing/jobs/:jobId/cancel`
- `POST /api/ai-processing/documents/:documentId/retry`
- `POST /api/ai-processing/documents/:documentId/reprocess`
- `PATCH /api/ai-processing/documents/:documentId/review`
- `POST /api/ai-processing/batches/:batchId/approve`

*(CA Admin endpoints do not expose platform-wide API costs, pricing rate cards, or other firms' usage.)*

### Super Admin Usage & Cost Endpoints (`requireSuperAdmin`, `csrfProtection`)
- `GET /api/super-admin/ai-usage/overview`
- `GET /api/super-admin/ai-usage/records`
- `GET /api/super-admin/ai-usage/config`
- `PATCH /api/super-admin/ai-usage/config`

---

## 5. Cost Estimation Limitations, Privacy & Security

- **Preflight Cost Estimation**: Multimodal PDF/image token counts depend on page density and image resolution, so exact token counts are only known after Gemini processes each document. Missing usage metadata is marked `usageAvailable: false` rather than fabricated.
- **Private GCS Retrieval**: Documents are fetched server-side from private GCS (`downloadFileBuffer`) with `assertStorageKeyBelongsToFirm`; public URLs are never used.
- **Data Minimization & Masking**: Full PAN and full Aadhaar numbers are masked (`XXXXXX1234` / `XXXX-XXXX-1234`) if encountered, and document contents are never logged.
- **Third-Party Processing**: Uploaded documents analyzed through this feature are transmitted to Google's Gemini API under your configured API key's Google Cloud / Gemini API data-processing terms.

---

## 6. Running Tests

```bash
node --test --test-reporter=spec backend/src/tests/testGeminiAiProcessing.js
```
