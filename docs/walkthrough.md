# Codebase Walkthrough: Email OTP Hardening & Second-Level Security Fixes

This document details the secondary codebase changes made to secure and harden the Email OTP authentication flow in the **Prefix4Mock-New** workspace.

## Summary of Hardening Actions

### 1. Database Schema & Concurrency Hardening
- **[0010_atomic_rate_limits.sql](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/supabase/migrations/0010_atomic_rate_limits.sql)**:
  - Created PL/pgSQL database functions `public.check_and_log_otp_send` and `public.check_and_log_otp_verify`.
  - Integrated transaction-level advisory locking via `PERFORM pg_advisory_xact_lock(hashtext(p_email));` to serialize concurrent requests for the same email and prevent **TOCTOU (Time of Check to Time of Use) race conditions**.
  - Combined email-based rate limits with a global IP-based rate limiter (maximum 10 OTP sends per 15 minutes per IP hash) inside the database.
  - Implemented the atomic `public.consume_otp_request` helper function to mark OTP send and verify logs as consumed upon successful login.

### 2. Email Enumeration Safety & Server Actions Hardening
- **[actions.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/auth/actions.ts)**:
  - **Email Enumeration Defense**: Updated `sendEmailOtp` to always return `{ success: true, requiresOtp: true }` to the client, even if the email does not exist in `public.users`.
  - If the email is unregistered, the server skips the GoTrue OTP call entirely and logs a simulated event on the server, avoiding any error leaks to the client.
  - **OTP Validation constraints**: Added strict regex checks (`/^\d{6}$/`) on the server side to reject any malformed or non-6-digit tokens before querying databases or GoTrue.
  - Replaced the TypeScript check-then-act rate limiter with the new atomic PostgreSQL RPCs (`check_and_log_otp_send` and `check_and_log_otp_verify`).

### 3. Frontend Component Cleaning & UI Redesign
- **[AuthModal.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/AuthModal.tsx)**:
  - Redesigned the OTP entry screen to display a secure, helpful prompt:
    `Didn't receive the code? Make sure your email is registered or [ Apply for Sign Up ].`
  - Clicking `[ Apply for Sign Up ]` redirects the user to the Sign Up registration wizard flow, providing a functional path for unregistered users.
  - Removed all `accountNotFound` state variables, setters, and conditional error components from the component to clean up dead code and prevent any leakage of account existence.

---

## Verification & Build Results

All checks have successfully compiled and built:
- **TypeScript Verification**: `npx tsc --noEmit` compiled successfully with zero type errors.
- **ESLint Compliance**: All unused imports, unused state variables, and temporary scripts were resolved. The modified code complies with the project's linter configuration.
- **Production Build**: `npm run build` executed successfully, generating the production bundle with no issues.
3. **UI/UX Revision Report**: Created [ADMIN_DASHBOARD_UI_REVISION_REPORT.md](file:///c:/xampp/htdocs/PREFIX%2520MAIN/Prefix4Mock-New/ADMIN_DASHBOARD_UI_REVISION_REPORT.md) detailing sidebar, header, global search, KPI cards, and chart layout revisions.

---

## Subscription Hardening Revisions

### 1. Root Cause Resolution (409 Duplicate Order)
- **Flattened API Payload**: Restructured `/api/subscription/create-order` to return direct keys (`order_id`, `key_id`, `amount`) instead of wrapping them inside a nested `checkoutPayload` object. This matches the expectations in `BillingClient.tsx` and prevents Razorpay widget crashes.
- **Stale Lock Recovery**: Implemented a 60-second recovery timeout in the idempotency logic. If a request is stuck in `processing` for too long, the backend automatically clears it (marking it as failed/expired) or recovers the completed subscription if a payment was already captured.
- **Button Debounce**: Hardened `BillingClient.tsx` to immediately disable the subscribe button during checkouts to prevent race condition clicks.

### 2. verifyPayment & Invoice Idempotency
- **Double Payments Gated**: Enhanced `verifyPayment` to return a cached success state immediately if the payment record is already marked as `paid` or `captured`.
- **Double Invoices Blocked**: Added check to prevent duplicate invoice inserts for the same `payment_id`.
- **Invoice ID Collision Safety**: Enhanced `generateUniqueInvoiceId` to check for candidate ID existence and fall back to appending random alphanumeric suffixes, ensuring unique serial numbering.

### 3. Razorpay "No key passed" & Response Contract Fixes
- **Non-2xx Failures**: Modified `/api/subscription/create-order` to return status 500 or 400 when order creation fails (`success: false`). It no longer returns HTTP 200 for failures.
- **Diagnostics and Verification**: Added pre-initialization checks in `BillingClient.tsx` to validate key configuration variables before calling `new Razorpay()`, displaying user-friendly error dialogs on mismatch.
- **Safe Env Logs**: Configured server-side environment checks that print masked diagnostic status (e.g. prefix and flag presence) without disclosing sensitive secrets.
- **Database Plans Source of Truth**: Audited plans and pricing parameters to confirm that all data fields (GST, pricing, details) are loaded dynamically from Supabase database tables with no hardcoded plans or fallbacks.
