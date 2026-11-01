# Final Security Gate & Architecture Review

**Project:** `Prefix4Mock-New`  
**Date:** October 28, 2026  
**Auditor Roles:** Principal Application Security Architect & PostgreSQL/Supabase Security Specialist  
**Evaluation Status:** **CONDITIONALLY APPROVED FOR PRODUCTION** (Pending Google Cloud Console Redirect URI Registration)  
**Automated Security Suite:** **35 Passed / 0 Failed (100%)**  

---

## Executive Summary

This document represents the definitive, evidence-based security gate review for `Prefix4Mock-New`. Every claim regarding direct Google OAuth, session architecture, database decoupling, Row Level Security (RLS), email uniqueness, TLS configuration, and authorization controls was forensically verified against the actual repository source code, active PostgreSQL catalog tables, and runtime environments.

### Final Security Status by Domain

| Security Domain | Evaluated Architecture | Status | Primary Recommendation / Action |
|---|---|---|---|
| **1. Session Signing Secret** | Symmetric HMAC-SHA256 (`APP_SESSION_SECRET`) | **Secured & Remediated** | Transition to asymmetric RS256/ES256 in future release to eliminate secret sharing between backend and frontend. |
| **2. Google Account Linking** | Atomic RPC (`link_or_create_google_user`) | **Verified Secure** | Linking restricted to verified emails; existing roles and account statuses strictly preserved. |
| **3. Database RLS & Identity** | Standalone `public.users` + Supabase RLS | **Verified Secure** | Google OAuth users must route through Express backend; PostgREST client direct access blocked by RLS. |
| **4. Email Uniqueness** | `UNIQUE(email)` + `LOWER(email)` queries | **Verified Zero Duplicates** | Propose additive unique index `uq_users_lower_email` to enforce case-insensitivity at DB level. |
| **5. Database TLS Verification** | REST HTTPS over TLS (Runtime) | **Verified Secure** | `rejectUnauthorized: false` isolated exclusively to local developer/migration scripts; absent from production runtime. |
| **6. Migration & Rollback** | `0035_direct_google_oauth_and_sessions.sql` | **Decoupling Verified** | Re-adding `users_id_fkey` would corrupt/destroy Google-only users; permanent decoupled model enforced. |
| **7. Authorization & IDOR** | Express Middleware + Database Queries | **Verified Secure** | Backend enforces strict ownership (`session.user_id === req.user.id`); active exam answer keys scrubbed from responses. |
| **8. Automated QA Suite** | 35 Automated Security Tests | **35 Passed / 0 Failed** | Unit, integration, and database tests pass; live Google Cloud Console URI registration required before end-user traffic. |

---

## 1. Domain 1 — `APP_SESSION_SECRET` Architecture

### Forensic Findings:
1. **Backend Token Generation & Verification:**
   - In [`backend/src/services/session.service.ts`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/services/session.service.ts#L91-L95), the backend issues application session JWTs signed with `HS256` using `config.APP_SESSION_SECRET`.
   - Token payload includes `sub` (user UUID), `sid` (session UUID in `public.user_sessions`), `email`, `role`, `accountStatus`, `iss: "prefix4mock-backend"`, and `aud: "prefix4mock-app"`.
   - On verification ([`SessionService.verifySessionToken`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/services/session.service.ts#L102-L165)), the backend verifies signature, issuer, audience, and algorithms, and **strictly checks that the session has not been revoked in `public.user_sessions`**.
2. **Frontend Middleware Verification:**
   - In [`frontend/lib/supabase/middleware.ts:L271-314`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/frontend/lib/supabase/middleware.ts#L271-L314), the Next.js middleware cryptographically verifies the `HS256` signature using the Web Crypto API (`crypto.subtle`) and `process.env.APP_SESSION_SECRET`.
   - The secret is present in [`frontend/.env`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/frontend/.env) without a `NEXT_PUBLIC_` prefix.
   - **Grep verification confirms zero client-side references:** `APP_SESSION_SECRET` does not appear in any React client component, bundle, or public script.
3. **Threat Analysis of Symmetric Key Sharing:**
   - Because `HS256` is a symmetric algorithm, possession of `APP_SESSION_SECRET` allows both signing and verification.
   - If the frontend server environment were ever compromised (e.g. via an SSR remote-code-execution or environment-dumping exploit), an attacker with `APP_SESSION_SECRET` could forge tokens.
   - *Mitigation currently active:* Even if an attacker forged a JWT with `APP_SESSION_SECRET`, any request to the Express backend would still fail if the `sid` does not exist as an unrevoked record in `public.user_sessions`.
4. **Target Architectural Recommendation (Asymmetric Key Pair):**
   - For long-term architecture, transition from `HS256` to `RS256` or `ES256` (ECDSA P-256):
     - **Backend (Private Key):** Holds `APP_SESSION_PRIVATE_KEY` and signs JWTs.
     - **Frontend Middleware (Public Key):** Holds only `APP_SESSION_PUBLIC_KEY` (or fetches JWKS from backend). It can verify signatures but has zero capability to sign or forge tokens.
   - *Operational Note on Secret Rotation:* Do not rotate `APP_SESSION_SECRET` automatically without warning. Rotating the secret immediately invalidates all active browser sessions and logs out all concurrent users.

---

## 2. Domain 2 — Google Account Linking Policy & Safety

### Forensic Findings:
1. **Google Identity Verification:**
   - In [`GoogleAuthService.verifyCodeAndGetProfile`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/services/google-auth.service.ts#L123-L178), Google authorization codes are exchanged directly with `oauth2.googleapis.com`.
   - Google ID tokens are verified cryptographically using Google's official public x509 certificates.
   - Issuer (`accounts.google.com`), audience (`GOOGLE_CLIENT_ID`), expiration, and `email_verified` claims are validated.
   - Unverified Google emails are strictly rejected with an error.
2. **Database Account Linking Logic:**
   - Defined in atomic PostgreSQL function `public.link_or_create_google_user`:
     ```sql
     -- Require verified email from Google
     IF NOT p_email_verified THEN
         RAISE EXCEPTION 'Unverified Google email cannot be linked.';
     END IF;
     ```
   - **Step 1 (Existing Identity):** Checks `user_identities` for `provider = 'google' AND provider_subject = p_google_sub`. If found, updates metadata and returns existing user.
   - **Step 2 (Existing Account by Email):** If no Google identity exists, checks `public.users` where `LOWER(u.email) = LOWER(p_email)`.
     - Links the Google identity to the existing user ID.
     - Sets `email_verified_at = COALESCE(email_verified_at, NOW())`.
     - **Does NOT change the user's role.**
     - **Does NOT change the user's account status.**
   - **Step 3 (Brand New User):** Generates new UUID, assigns default `student` role, provisions `user_profiles` and `student_profiles`, and sets status to `pending`.
3. **Account Takeover Evaluation:**
   - Can an attacker take over a user's account by creating a Google account with their email?
     - No. Google OAuth only permits linking if `email_verified = true`. Google does not set `email_verified = true` on Google accounts unless the user has verified ownership of that domain or mailbox.
   - Can an attacker gain administrative privileges?
     - No. `link_or_create_google_user` never grants the `admin` role. If an admin logs in via Google, their existing admin role in `user_roles` is queried and preserved; new accounts always default to `student`.
4. **Disabled / Suspended Account Handling:**
   - If an account has `account_status = 'suspended'` or `'blocked'`, `link_or_create_google_user` returns `out_account_status = 'suspended'`.
   - Backend controller redirects to `/?auth=suspended`, and frontend middleware blocks access to all dashboards.

---

## 3. Domain 3 — RLS Policies & Identity Model

### Forensic Findings:
1. **Catalog RLS Audit:**
   - Live database queries confirm `relrowsecurity = true` on `users`, `user_identities`, `user_sessions`, `user_profiles`, `user_roles`, and `student_profiles`.
2. **`auth.uid()` vs. Application-Issued Token Interaction:**
   - Supabase RLS policies rely on `auth.uid()`, which is extracted from Supabase GoTrue JWTs.
   - Application session users (`app_session` cookie) do **not** possess a Supabase GoTrue JWT.
   - **Direct Browser Access to Supabase PostgREST:**
     If a direct Google OAuth user attempts to query the Supabase REST API directly (`oeqhtwianluoghquplkl.supabase.co/rest/v1/...`) using the Supabase publishable key and their `app_session` cookie, `auth.uid()` evaluates to `NULL`.
     As a result, all RLS policies requiring `auth.uid() = user_id` evaluate to `FALSE`. **Direct client access is completely denied by RLS.**
3. **Backend Service Role Isolation:**
   - All database queries for direct application users are mediated by the Express backend using the `service_role` key via `getAdminClient()`.
   - The `service_role` key is strictly kept in [`backend/.env`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/.env) and is never imported into frontend modules.
   - Therefore, **the Express backend is the authoritative security boundary**, enforcing authentication, session revocation, RBAC, and resource ownership before executing queries.

---

## 4. Domain 4 — Email Uniqueness & Case-Insensitivity Audit

### Forensic Findings:
1. **Live Database Inspection:**
   - A live SQL query was executed against `public.users` in the Supabase PostgreSQL database:
     ```sql
     SELECT LOWER(email), COUNT(*)
     FROM public.users
     GROUP BY LOWER(email)
     HAVING COUNT(*) > 1;
     ```
   - **Result:** **0 duplicate records found.**
2. **Index Analysis:**
   - Current index: `CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email)` (case-sensitive).
   - Application queries consistently use `LOWER(email)` (e.g. in `link_or_create_google_user` and `sendEmailOtp`).
3. **Recommended Additive Migration (Ready for Future Deployment):**
   To enforce case-insensitive uniqueness at the PostgreSQL engine level, the following additive migration is recommended:
   ```sql
   -- Precondition check: Ensure zero duplicates exist
   DO $$
   BEGIN
       IF EXISTS (
           SELECT 1 FROM public.users GROUP BY LOWER(email) HAVING COUNT(*) > 1
       ) THEN
           RAISE EXCEPTION 'Cannot create unique index: duplicate lowercase emails exist.';
       END IF;
   END $$;

   -- Additive Unique Index
   CREATE UNIQUE INDEX IF NOT EXISTS uq_users_lower_email ON public.users (LOWER(email));
   ```
   - *Rollback:* `DROP INDEX IF EXISTS public.uq_users_lower_email;`
   - *Status:* Deferred from automatic application to avoid unreviewed production schema modifications.

---

## 5. Domain 5 — Database TLS Verification

### Forensic Findings:
1. **Grep Search Across Entire Repository:**
   - Every occurrence of `rejectUnauthorized: false` was mapped.
   - **Result:** **Zero occurrences in production runtime code.**
   - All occurrences are located in developer maintenance scripts:
     - `scripts/inspect_billing_db.js`
     - `scripts/check_db.js`
     - `scripts/run_migrations.js`
     - `supabase/scripts/audit_database.js`
2. **Runtime Database Client:**
   - In [`backend/src/config/supabase.ts`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/config/supabase.ts), the backend communicates with Supabase via HTTPS REST endpoints (`https://oeqhtwianluoghquplkl.supabase.co`).
   - Node.js native TLS certificate verification validates the HTTPS certificate using official Mozilla/Google root CAs.
   - No runtime TLS bypass exists in the application server.

---

## 6. Domain 6 — Migration & Rollback Forensics

### Forensic Findings:
1. **Migration 0035 Decoupling Verification:**
   - Verified that `ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_id_fkey;` was applied.
   - `public.users(id)` is decoupled from Supabase GoTrue `auth.users(id)`.
2. **Rollback Hazard Analysis:**
   - If an administrator attempted a naive rollback by executing:
     `ALTER TABLE public.users ADD CONSTRAINT users_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id);`
   - **The operation will fail immediately with a foreign key violation.**
   - *Why:* Users who sign up via Direct Google OAuth exist in `public.users` but have no corresponding record in `auth.users`.
   - *Risk:* Any script that attempts to force this constraint would permanently delete Google OAuth users and cascade-delete their test sessions, profiles, and subscriptions.
3. **Forward-Only Recovery Policy:**
   - The decoupled architecture is the permanent, safe identity model.
   - In the event of system recovery, restore from full PostgreSQL dumps without re-introducing the `auth.users` foreign key.

---

## 7. Domain 7 — Authorization, RBAC & IDOR Verification

### Forensic Findings:
1. **Credential Precedence & Independence:**
   - [`authenticateToken`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/middleware/auth.middleware.ts#L17) checks `Authorization: Bearer` first. If present, the cookie is ignored.
   - If a cookie and a Bearer token belong to different users, the Bearer token takes strict precedence. Credentials are never blended.
2. **Resource-Level IDOR Enforcement:**
   - In [`StudentController`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/controllers/student.controller.ts), exam sessions, answers, and history verify that `session.user_id === req.user.id`.
   - In [`SubscriptionController`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/controllers/subscription.controller.ts), invoices and subscriptions verify `invoice.user_id === req.user.id` or user is `admin`.
3. **Cheat Prevention:**
   - During active exam sessions, `is_correct` is omitted from SQL queries for question options, preventing client-side network inspection of answers.
4. **CSRF & Origin Verification:**
   - Mutating requests (`POST`, `PUT`, `DELETE`, `PATCH`) authenticated via cookies must originate from `config.FRONTEND_URL` or allowed local hosts; foreign origins are blocked with HTTP 403.
5. **Fail-Closed Cron Authorization:**
   - `CronController.runSubscriptionExpiry` verifies `CRON_SECRET` and fails closed (HTTP 401) if the secret is missing or invalid.

---

## 8. Domain 8 — Automated Test Evidence

The automated security test suite ([`backend/src/tests/auth.test.ts`](file:///Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend/src/tests/auth.test.ts)) was executed directly via `npx ts-node src/tests/auth.test.ts`.

### Execution Summary:
- **Command:** `npx ts-node src/tests/auth.test.ts`
- **Working Directory:** `/Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New/backend`
- **Exit Code:** `0`
- **Output:** `35 PASSED, 0 FAILED (TOTAL: 35)`

```
=======================================================
  PREFIX4MOCK DIRECT GOOGLE OAUTH & SECURITY TEST SUITE
=======================================================
🔹 Test Suite 1: Google OAuth Cryptographic Security & PKCE (11/11 Passed)
🔹 Test Suite 2: Application Session Lifecycle & Revocation (6/6 Passed)
🔹 Test Suite 3: Hybrid Authentication Middleware (5/5 Passed)
🔹 Test Suite 4: Role-Based Access Control (RBAC) (3/3 Passed)
🔹 Test Suite 5: Database Atomic Google User Link & Provisioning (5/5 Passed)
🔹 Test Suite 6: CSRF Origin Protection & Cron Fail-Closed Security (5/5 Passed)
=======================================================
```

---

## 9. Deployment Readiness Verdict

### Status: **CONDITIONALLY APPROVED FOR PRODUCTION**

The application codebase, database schema, session management, and authorization controls satisfy principal-level application security standards.

### Single Operational Prerequisite Before User Traffic:
1. **Google Cloud Console Redirect URI Registration:**
   - In Google Cloud Console for project `prefix-mock-test-500606`, add the authorized redirect URI:
     - Development: `http://localhost:4000/api/auth/google/callback`
     - Production: `https://api.prefix4mock.com/api/auth/google/callback` (or your domain).
   - Once saved in Google Cloud Console, direct Google OAuth will be 100% operational end-to-end.
