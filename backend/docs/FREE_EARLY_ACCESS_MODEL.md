# Taxora Free Early-Access Model

Taxora is currently provided **free of charge** to Chartered Accountancy (CA) firms for early access, real-world usage, and product feedback.

## Access & Onboarding Policy

- **No Subscriptions or Paid Plans:** Subscription plans, billing cycles, manual payment verification, and expiry enforcement have been permanently removed.
- **Unrestricted Core Usage:** Every `ACTIVE` or `TRIAL` CA firm has full access to client management, document storage, document requests, client portal invitations, notifications, reminders, and activity logs with no plan-based client, document, or storage caps.
- **Free Firm Onboarding Flow:**
  1. Super Admin creates a CA firm via `POST /api/super-admin/firms`.
  2. The backend atomically provisions the `Firm` (`ACTIVE`) and initial `ADMIN` user (`INVITED`), and sends an activation email via `AdminInvitation`.
  3. The CA Admin activates their account at `/admin/activate/:token`.
  4. The CA Admin logs in and begins using Taxora immediately.
- **Firm Access Controls:** `SUSPENDED` and `DISABLED` firm statuses remain enforced by `requireActiveFirm` and login checks, independent of any billing or subscription state.
