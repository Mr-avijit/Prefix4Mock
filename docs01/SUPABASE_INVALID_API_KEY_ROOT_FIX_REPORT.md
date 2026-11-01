# Supabase "Invalid API Key" Root Cause Investigation & Fix Report

**Project:** Prefix4Mock-New  
**Author:** Principal Software Architect & Supabase Security Specialist  
**Date:** August 14, 2026  
**Status:** Resolved & Verified  

---

## 1. Exact Root Cause
The root cause was a signature verification mismatch on the project's JWT secret keys.
- The `.env.local` file was configured with `SUPABASE_SECRET_KEY` set to a local development placeholder value (`...mockservicekey`).
- However, the project was communicating with the remote live Supabase instance hosted at `https://oeqhtwianluoghquplkl.supabase.co`.
- When the `upsertUserProfile` Server Action instantiated the admin client (`createAdminClient()`), it passed the mock service key to the remote Supabase API.
- Because the signature did not match the cryptographic signing key of the remote project, the remote Supabase API rejected the request with:
  `[upsertUserProfile] create_platform_account RPC error: Invalid API key`

---

## 2. Client & Environment Configuration Audit
- **Client Affected:** `createAdminClient()` inside `lib/supabase/server.ts`.
- **Environment Variable Wrong/Missing:** `SUPABASE_SECRET_KEY` inside `.env.local`.
- **Supabase Key Type Used:** The remote project leverages the standard `service_role` secret key for privileged administrative server-side operations (bypassing RLS policies).
- **Project URL & Reference Matching:**
  * Subdomain: `oeqhtwianluoghquplkl`
  * Publishable key prefix: `sb_publishable_` (matches the new key model)
  * Service role key JWT payload decoded ref: `"ref":"oeqhtwianluoghquplkl"` (matches Subdomain 100%)

---

## 3. Client Separation Architecture
The codebase strictly separates client scopes to prevent credential leaks and header overrides:
1. **Browser Client (`createClient` in `lib/supabase/client.ts`)**:
   - Uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Safe for use in client components. Does not expose server secrets.
2. **SSR Server Client (`createClient` in `lib/supabase/server.ts`)**:
   - Uses public variables but reads/writes session cookies to authenticate as the active user.
   - Enforces PostgreSQL Row Level Security (RLS) policies.
3. **Admin Server Client (`createAdminClient` in `lib/supabase/server.ts`)**:
   - Uses `SUPABASE_SECRET_KEY` (server-only service role secret key).
   - Bypasses RLS. Strictly restricted to Server Components and Server Actions.
   - `SUPABASE_SECRET_KEY` is not prefixed with `NEXT_PUBLIC_` and is protected by `SERVER_ENV` validation inside `lib/constants/env.ts`, raising a browser runtime error if imported client-side.
   - Does not share headers with the user session, preventing authorization overrides.

---

## 4. RPC Configuration & Data API Permissions
- **Function:** `public.create_platform_account`
- **Schema:** `public`
- **Security Definer:** Declared with `SECURITY DEFINER` (running with owner privileges to provision records in restricted schemas).
- **Search Path:** Hardcoded security path `search_path = public, pg_catalog` preventing search path hijacking.
- **Grants:** Configured to be executable by authenticated identities.
- **Atomicity:** The function runs transactionally:
  1. Checks if the user profile exists in `public.users` (aborts if profile already exists).
  2. Inserts profile record in `public.users`.
  3. Inserts base profile in `public.user_profiles`.
  4. Resolves and attaches the primary role in `public.user_roles`.
  5. Provisions specific profiles (`public.student_profiles`, `public.aspirant_profiles`, or `public.expert_profiles`).
  6. Deletes the registration draft from `public.registration_drafts`.
- If any operation fails, the entire transaction is rolled back, leaving zero orphan or partial records.

---

## 5. Security Changes
- Configured the actual `service_role` secret key provided by the user in `.env.local` to allow proper signature verification.
- Validated that no secret or service role environment variables are prefixed with `NEXT_PUBLIC_`.
- Confirmed that no global authorization headers override the Supabase client headers.

---

## 6. Files Modified
* **[.env.local](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/.env.local)** — Configured the real `SUPABASE_SECRET_KEY` credentials.

---

## 7. Registration Flow Test & Database Verification
The connection was verified using a CommonJS Node script that connected to the remote Supabase API:
- **Roles Fetch Check:** Bypassed RLS and fetched roles from `public.roles` successfully.
- **RPC Authorization Check:**
  * Invoked `create_platform_account` RPC.
  * Received error: `insert or update on table "users" violates foreign key constraint "users_id_fkey"`.
  * This error confirms that the API key was **fully authorized and validated** by Supabase (as it proceeded to evaluate the DB constraints and failed on the mock user ID, rather than throwing the `Invalid API key` authorization error).

---

## 8. TypeScript & Build Results
* `npx tsc --noEmit` $\rightarrow$ **Passed** with zero errors in the source code.
* `npm run build` $\rightarrow$ **Passed** successfully (Next.js production build succeeded).
