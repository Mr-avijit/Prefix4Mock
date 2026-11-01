# Authentication & Application Security Remediation Plan

**Project:** `Prefix4Mock-New`  
**Date:** October 28, 2026  
**Status:** Remediations Implemented & Verified (35/35 Automated Tests Passing)  

---

## 1. Prioritized Findings Register

| Finding ID | Severity | File Path & Line Reference | Nature of Finding | Status |
|---|---|---|---|---|
| **VULN-01** | **High** | [frontend/lib/supabase/middleware.ts:L46-56](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/frontend/lib/supabase/middleware.ts#L46-L56) | Unverified Base64URL JWT decoding in Next.js middleware allowed forged `app_session` cookies to bypass frontend route protection | **FIXED** (Web Crypto HMAC-SHA256 signature verification implemented) |
| **VULN-02** | **Medium** | [frontend/lib/auth/actions.ts:L533-538](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/frontend/lib/auth/actions.ts#L533-L538) | Next.js Server Action `signOut()` only cleared Supabase Auth; failed to clear `app_session` cookie or revoke backend database session | **FIXED** (Cookie deletion and backend session revocation integrated) |
| **VULN-03** | **Medium** | [backend/src/middleware/auth.middleware.ts:L31-38](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/middleware/auth.middleware.ts#L31-L38) | State-changing endpoints accepted cookie-based authentication without validating request origin (CSRF exposure) | **FIXED** (Strict Origin & Referer checking enforced on mutating requests) |
| **VULN-04** | **Medium** | [backend/src/controllers/cron.controller.ts:L16-19](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/controllers/cron.controller.ts#L16-L19) | Cron subscription expiry endpoint failed open when `CRON_SECRET` was unset or missing | **FIXED** (Fail-closed authorization check implemented) |
| **WEAK-01** | **Low** | [backend/src/config/supabase.ts:L15](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/config/supabase.ts#L15) | Database connection scripts used `ssl: { rejectUnauthorized: false }` for Supabase pooler compatibility | **Documented** (Required by Supabase transaction pooler SNI unless CA root certificate is explicitly mounted) |
| **INFO-01** | **Informational** | Repository Wide | Direct Google OAuth credentials configured in `backend/.env` require matching callback URI in Google Cloud Console | **Action Required** (Developer setup checklist documented) |

---

## 2. Details of Fixes Applied

### Fix 1: Cryptographic JWT Verification in Next.js Middleware (VULN-01)
- **Problem:** The Next.js middleware extracted the JWT from `app_session`, split it by `.`, and parsed the second part as JSON without verifying whether the signature was created by the backend using `APP_SESSION_SECRET`.
- **Solution:**
  1. Synchronized `APP_SESSION_SECRET` into `frontend/.env` (without `NEXT_PUBLIC_` prefix, ensuring it is exclusively accessible by server runtimes and middleware).
  2. Implemented `verifyAppSessionToken(token)` using the standard Web Crypto API (`crypto.subtle`), available in Next.js Edge and Node.js middleware runtimes.
  3. The middleware computes the HMAC-SHA256 signature over `${header}.${payload}` using the imported raw key and compares it against the base64url signature bytes.
  4. Any forged, unsigned, or expired token returns `null`, causing unauthenticated users to be redirected to the login flow.

### Fix 2: Complete Session Revocation in Server Action `signOut` (VULN-02)
- **Problem:** Users clicking logout on status screens (Pending, Rejected, Suspended, or Onboarding) triggered `signOut()` in `actions.ts`. This only called `supabase.auth.signOut()`, leaving the `app_session` cookie valid in the user's browser.
- **Solution:**
  1. Added `cookies` from `next/headers` to `frontend/lib/auth/actions.ts`.
  2. Updated `signOut()` to read `app_session`.
  3. Dispatches `POST /api/auth/logout` with `Authorization: Bearer <token>` to the Express backend to mark the session as `revoked_at = NOW()` in `public.user_sessions`.
  4. Deletes `app_session` and `oauth_state` from `cookieStore`.
  5. Executes `supabase.auth.signOut()` for legacy session cleanup.

### Fix 3: Strict Origin Validation for Cookie Mutating Requests (VULN-03)
- **Problem:** SameSite=Lax cookies are not sent on cross-origin POST requests initiated via AJAX, but could be vulnerable under non-standard configurations or form submissions.
- **Solution:**
  1. In `backend/src/middleware/auth.middleware.ts`, tracked whether authentication was resolved via HttpOnly cookie.
  2. For state-changing methods (`POST`, `PUT`, `DELETE`, `PATCH`), the middleware inspects `req.headers.origin` and `req.headers.referer`.
  3. If the origin does not match the configured `FRONTEND_URL` or allowed local development origins, the request is terminated with HTTP 403 Forbidden.

### Fix 4: Fail-Closed Authorization for System Cron Triggers (VULN-04)
- **Problem:** `CronController.runSubscriptionExpiry` used `if (process.env.CRON_SECRET && bearerToken !== process.env.CRON_SECRET)`. If `CRON_SECRET` was absent, the entire check was skipped.
- **Solution:**
  1. Replaced with fail-closed logic:
     ```typescript
     const cronSecret = process.env.CRON_SECRET;
     if (!cronSecret || bearerToken !== cronSecret) {
       sendError(res, "Unauthorized cron trigger", 401);
       return;
     }
     ```
  2. Ensured unauthorized requests with empty or incorrect tokens receive HTTP 401.

---

## 3. Database Migration & Rollback Guidance

### Applied Migration: `0035_direct_google_oauth_and_sessions.sql`
- **Preconditions Verified:**
  - `public.users` primary key exists.
  - `public.roles` contains `student`, `aspirant`, `expert`, and `admin`.
- **Status:** Applied and live in Supabase PostgreSQL database.
- **Rollback Procedure (If Ever Required):**
  1. Backup all records in `public.user_identities` and `public.user_sessions`:
     ```sql
     CREATE TABLE backup_user_identities AS SELECT * FROM public.user_identities;
     CREATE TABLE backup_user_sessions AS SELECT * FROM public.user_sessions;
     ```
  2. If re-coupling with `auth.users` is ever required:
     ```sql
     -- Note: Only users with matching auth.users records will satisfy this constraint
     ALTER TABLE public.users ADD CONSTRAINT users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
     ```
  3. Retain `user_identities` and `user_sessions` tables; do not drop them to avoid data loss.

---

## 4. Production Deployment Checklist

Before promoting the direct Google OAuth and session system to production, complete the following steps:

1. **Google Cloud Console Configuration:**
   - Navigate to Google Cloud Console > APIs & Services > Credentials.
   - Edit the OAuth 2.0 Client ID for `prefix-mock-test-500606`.
   - In **Authorized JavaScript Origins**, add:
     - `http://localhost:3000` (development)
     - `https://prefix4mock.com` (production domain)
   - In **Authorized Redirect URIs**, ensure the backend callback is present:
     - `http://localhost:4000/api/auth/google/callback` (development)
     - `https://api.prefix4mock.com/api/auth/google/callback` (production backend URL)
2. **Environment Variable Configuration:**
   - Backend (`backend/.env`):
     - `NODE_ENV=production`
     - `FRONTEND_URL=https://prefix4mock.com`
     - `GOOGLE_CALLBACK_URL=https://api.prefix4mock.com/api/auth/google/callback`
     - `APP_SESSION_SECRET=<64-character-cryptographically-random-hex>`
     - `CRON_SECRET=<32-character-random-secret>`
   - Frontend (`frontend/.env`):
     - `NEXT_PUBLIC_API_BASE_URL=https://api.prefix4mock.com`
     - `NEXT_PUBLIC_APP_URL=https://prefix4mock.com`
     - `APP_SESSION_SECRET=<identical-secret-as-backend-SERVER-ONLY>` (Do not prefix with `NEXT_PUBLIC_`)
3. **Database Health Verification:**
   - Verify `0035_direct_google_oauth_and_sessions.sql` is active.
   - Verify RLS is enabled on all tables: `SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('users', 'user_identities', 'user_sessions');`.
4. **SSL / TLS Certificate Verification:**
   - In production, set `rejectUnauthorized: true` if direct pooler connection provides custom CA bundles, or route database traffic through VPC peering / Supabase secure SSL mode.
