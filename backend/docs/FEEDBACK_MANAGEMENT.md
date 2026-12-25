# Taxora Feedback & Feature Request Management (Phase 14.8)

## 1. Overview

Phase 14.8 introduces a multi-tenant **Feedback & Feature Request Management** module allowing early-access CA firms to submit bug reports, feature requests, and product improvements, while enabling the Super Admin to triage, prioritize, respond, and track status centrally.

---

## 2. Feedback Schema (`Feedback`)

File: [`backend/src/models/Feedback.js`](../src/models/Feedback.js)

| Field | Type | Constraints / Values | Notes |
|---|---|---|---|
| `firmId` | ObjectId | Ref `Firm`, required | Derived from authenticated `req.user.firmId` |
| `submittedBy` | ObjectId | Ref `User`, required | Submitting CA firm user |
| `title` | String | Required, trimmed, 3–150 chars | Feedback summary |
| `description` | String | Required, trimmed, 10–4000 chars | Detailed description |
| `category` | String | `BUG_REPORT`, `FEATURE_REQUEST`, `IMPROVEMENT`, `GENERAL_FEEDBACK` | Required |
| `priority` | String | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` | Default `MEDIUM` |
| `status` | String | `NEW`, `UNDER_REVIEW`, `PLANNED`, `IN_PROGRESS`, `COMPLETED`, `DECLINED` | Default `NEW` |
| `adminResponse` | String | Optional, max 2000 chars | Visible to the submitting firm |
| `internalNotes` | String | Optional, max 2000 chars | Visible **only** to Super Admin |
| `respondedBy` | ObjectId | Ref `SuperAdmin`, default `null` | Last responding Super Admin |
| `respondedAt` | Date | Default `null` | Response timestamp |
| `createdAt` / `updatedAt` | Date | Mongoose `timestamps: true` | Automatic timestamps |

### Indexes
- `{ firmId: 1, createdAt: -1 }`
- `{ status: 1, createdAt: -1 }`
- `{ category: 1, createdAt: -1 }`

---

## 3. API Endpoints & Permissions

### CA Admin Endpoints (`/api/feedback`)
Protected by `authenticate`, `authorize('ADMIN', 'STAFF')`, and `csrfProtection`:
- `POST /api/feedback` — submit feedback (`firmId` taken strictly from `req.user.firmId`; ignores any client-supplied `status`, `adminResponse`, or `internalNotes`).
- `GET /api/feedback` — list firm's own feedback with `search`, `status`, `category`, and pagination.
- `GET /api/feedback/:id` — get feedback details scoped by `{ _id, firmId }` (`internalNotes` excluded).

### Super Admin Endpoints (`/api/super-admin/feedback`)
Protected by `requireSuperAdmin` and `csrfProtection`:
- `GET /api/super-admin/feedback/overview` — status counts (`total`, `new`, `underReview`, `planned`, `inProgress`, `completed`, `declined`).
- `GET /api/super-admin/feedback` — list all feedback with `search`, `status`, `category`, `priority`, `firmId`, sorting, and pagination.
- `GET /api/super-admin/feedback/:id` — view full feedback details including `internalNotes` and firm/submitter info.
- `PATCH /api/super-admin/feedback/:id` — update `status`, `priority`, `adminResponse`, and `internalNotes`.

---

## 4. Status Workflow & Tenant Isolation

- **Workflow:** `NEW` → `UNDER_REVIEW` → `PLANNED` → `IN_PROGRESS` → `COMPLETED` (plus `DECLINED` and reopening when needed).
- **Tenant Isolation:** CA firm queries strictly filter by authenticated `req.user.firmId`, and `internalNotes` is stripped via `.select('-internalNotes')` and `toFirmFeedbackDTO`.

---

## 5. Activity Logging

- `FEEDBACK_CREATED` (`scope: 'FIRM'`) — logged when a CA firm submits feedback (without logging full description).
- `FEEDBACK_STATUS_UPDATED` (`scope: 'PLATFORM'`) — logged when Super Admin changes feedback status.
- `FEEDBACK_RESPONSE_UPDATED` (`scope: 'PLATFORM'`) — logged when Super Admin updates `adminResponse` (without logging `internalNotes`).

---

## 6. Test Coverage

- [`backend/src/tests/testFeedback.js`](../src/tests/testFeedback.js): Covers CA Admin creation, validation, spoofed-field prevention, firm isolation, `internalNotes` redaction, Super Admin overview/filters/pagination/sorting, status/priority/response/notes updates, and activity logging.

