# Firm Model (`backend/src/models/Firm.js`)

Introduced in **Phase 14.4.2** as the database foundation for Taxora's multi-tenant SaaS architecture.

## Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `firmCode` | `String` | Yes | Trimmed, uppercased, 2–30 chars (`^[A-Z0-9_-]+$`), unique index |
| `firmName` | `String` | Yes | Trimmed, 2–150 chars |
| `email` | `String` | Yes | Trimmed, lowercased, validated email format (not unique) |
| `phone` | `String` | No | Trimmed, max 30 chars, defaults to `''` |
| `address` | `String` | No | Trimmed, max 500 chars, defaults to `''` |
| `frnNumber` | `String` | No | Trimmed, max 50 chars, defaults to `''` |
| `gstin` | `String` | No | Trimmed, uppercased, max 20 chars, defaults to `''` |
| `status` | `String` | Yes | Enum: `ACTIVE`, `TRIAL`, `SUSPENDED`, `DISABLED` (default: `ACTIVE`) |
| `planId` | `Mixed` (`String` \| `ObjectId`) | No | Optional future reference to a subscription plan (default: `null`) |
| `storageQuotaBytes` | `Number` | No | Non-negative finite number (default: `null`) |
| `createdBy` | `ObjectId` | No | Reference to `SuperAdmin` (default: `null`) |
| `createdAt` / `updatedAt` | `Date` | Auto | Managed by Mongoose `timestamps: true` |

## Status Meanings

- **`ACTIVE`** — Firm is active and permitted to operate normally.
- **`TRIAL`** — Firm is operating under a trial period.
- **`SUSPENDED`** — Firm is temporarily suspended (e.g., pending billing/compliance).
- **`DISABLED`** — Firm is administratively disabled.

## Indexes & Uniqueness Decisions

- `{ firmCode: 1 }` (`unique: true`): Enforces unique tenant codes without duplicate schema-level index declarations.
- `{ status: 1, createdAt: -1 }`: Supports operational queries filtering and sorting firms by status and creation time.
- **`email` is intentionally NOT unique**: Multiple CA firms may legitimately share an administrative contact email.

## Relationship to Existing `firmId` Fields

- Existing models (`User`, `Client`, `Document`, `DocumentRequest`, `DocumentRequestSubmission`, `DocumentRequestReminder`, `Notification`, `ActivityLog`, `FirmSettings`, `ClientInvitation`) already store a `firmId` `ObjectId`.
- **Important:** Existing single-firm data migration and authentication enforcement (`Firm` existence/status checks during login and `authenticate`) are **intentionally deferred** to subsequent phases. Full multi-tenant isolation is not yet complete.
