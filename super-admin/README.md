# Taxora Super Admin (`super-admin/`)

Central SaaS control panel for the Taxora platform owner/operator.

## 1. Environment Variables

### Backend (`backend/.env`)
Configure the following variables before seeding or running Super Admin authentication:

- `MONGODB_URI` — MongoDB connection string
- `JWT_SECRET` — Secure signing secret (at least 16 characters)
- `JWT_EXPIRES_IN` — Token lifetime (e.g. `1d`)
- `SUPER_ADMIN_URL` — Allowed origin for the Super Admin frontend (e.g. `http://localhost:5175` locally, or `https://control.taxora.com` in production)
- `SUPER_ADMIN_NAME` — Initial Super Admin full name (for seeding only)
- `SUPER_ADMIN_EMAIL` — Initial Super Admin email (for seeding only)
- `SUPER_ADMIN_PASSWORD` — Initial Super Admin password, minimum 8 characters (for seeding only)

### Frontend (`super-admin/.env`)
Copy `.env.example` to `.env`:

```bash
cp super-admin/.env.example super-admin/.env
```

Set:
```env
VITE_API_BASE_URL=http://localhost:5005/api
```

## 2. Create the Initial Super Admin Account

Run the idempotent seed script from `backend/`:

```bash
node src/scripts/seedSuperAdmin.js
```

- Reads `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, and `SUPER_ADMIN_PASSWORD` from `backend/.env`.
- Hashes the password with `bcrypt` (cost factor 12).
- Refuses to overwrite an existing `SUPER_ADMIN` account on re-runs.
- Never logs plaintext passwords.

## 3. Start the Super Admin Frontend

```bash
cd super-admin
npm install
npm run dev -- --port 5175
```

Ensure `SUPER_ADMIN_URL=http://localhost:5175` is included in `backend/.env` so CORS allows credentialed requests from the Super Admin origin.

## 4. Authentication Cookies & CSRF

- **Auth Cookie:** `taxora_super_admin_token` (`HttpOnly`, `SameSite=Lax` in development, `SameSite=None; Secure` in production). JWTs are never returned in JSON or stored in `localStorage`/`sessionStorage`.
- **CSRF Protection:** `GET /api/super-admin/auth/csrf` issues `taxora_csrf` + token; all mutating requests (`POST /login`, `POST /logout`) require matching cookie and `X-CSRF-Token` header.

## 5. Testing Super Admin Authentication

Run the dedicated Super Admin security and auth test suite from `backend/`:

```bash
node src/scripts/testSuperAdminAuth.js
```

## 6. Changing the Initial Password Securely

After seeding, remove `SUPER_ADMIN_PASSWORD` from `backend/.env` (or rotate it securely via a database update using `SuperAdmin.findOne(...); doc.password = newPassword; doc.passwordChangedAt = new Date(); await doc.save();`, which automatically hashes the new password and invalidates older JWTs).
