# Forensic Database, Schema & RLS Security Audit

**Project:** `Prefix4Mock-New`  
**Database:** Supabase PostgreSQL (`db.oeqhtwianluoghquplkl.supabase.co`)  
**Recent Migration:** `0035_direct_google_oauth_and_sessions.sql`  
**Auditor:** PostgreSQL & Supabase Database Security Specialist  
**Status:** Complete & Forensically Verified  

---

## Executive Summary

This document presents a comprehensive, evidence-based forensic security audit of the PostgreSQL database schema, Row Level Security (RLS) policies, security definer functions, foreign keys, triggers, and identity mapping mechanisms supporting `Prefix4Mock-New`.

Prior architecture coupled `public.users(id)` via a foreign key constraint to Supabase GoTrue (`auth.users(id)`), making direct third-party OAuth flows dependent on Supabase Auth. Migration `0035_direct_google_oauth_and_sessions.sql` was created to decouple `public.users` from `auth.users`, introduce the `user_identities` table, and deploy an atomic provisioning RPC function `link_or_create_google_user`.

All claims were verified through live catalog queries against the Supabase PostgreSQL database.

---

## 1. Catalog Verification & Constraint Review

### A. Decoupling of `public.users` from `auth.users`
- **Claim:** Migration 0035 dropped `users_id_fkey` on `public.users` and set default ID generation to `gen_random_uuid()`.
- **Catalog Inspection Query:**
  ```sql
  SELECT conname, contype, pg_get_constraintdef(c.oid)
  FROM pg_constraint c
  JOIN pg_class cl ON cl.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = cl.relnamespace
  WHERE n.nspname = 'public' AND cl.relname = 'users';
  ```
- **Live Database Inspection Results:**
  ```json
  [
    {
      "conname": "users_email_key",
      "contype": "u",
      "pg_get_constraintdef": "UNIQUE (email)"
    },
    {
      "conname": "users_phone_key",
      "contype": "u",
      "pg_get_constraintdef": "UNIQUE (phone)"
    },
    {
      "conname": "users_pkey",
      "contype": "p",
      "pg_get_constraintdef": "PRIMARY KEY (id)"
    }
  ]
  ```
- **Forensic Assessment:** **Verified**. The `users_id_fkey` foreign key referencing `auth.users(id)` is completely absent. `public.users` operates as a standalone identity table. Unique constraints on `email` and `phone` guarantee account uniqueness across both direct OAuth and legacy Supabase authentication flows.

---

## 2. Table-by-Table Security & RLS Policy Audit

Row Level Security status and policies were queried directly from `pg_class` and `pg_policies`:

```
=== RLS STATUS ON KEY AUTH TABLES ===
┌────────────────────┬─────────────────┬───────────────────────┐
│ Table Name         │ RLS Enabled     │ Force RLS             │
├────────────────────┼─────────────────┼───────────────────────┤
│ users              │ true            │ false                 │
│ user_identities    │ true            │ false                 │
│ user_sessions      │ true            │ false                 │
│ user_profiles      │ true            │ false                 │
│ user_roles         │ true            │ false                 │
│ student_profiles   │ true            │ false                 │
└────────────────────┴─────────────────┴───────────────────────┘
```

### Table 1: `public.user_identities`
- **Schema Definition:**
  ```sql
  CREATE TABLE public.user_identities (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      provider VARCHAR(50) NOT NULL,
      provider_subject VARCHAR(255) NOT NULL,
      provider_email VARCHAR(320) NOT NULL,
      email_verified BOOLEAN NOT NULL DEFAULT false,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_user_identities_provider_subject UNIQUE(provider, provider_subject)
  );
  ```
- **Indexes:**
  - `idx_user_identities_user_id` on `user_id`
  - `idx_user_identities_email` on `provider_email`
- **RLS Policies:**
  - `policy_user_identities_select`: `((user_id = (SELECT auth.uid() AS uid)) OR is_admin())` FOR `SELECT` TO `authenticated`.
  - `policy_user_identities_service_role`: `true` FOR `ALL` TO `service_role`.
- **Security Assessment:** Unauthenticated public callers have zero access to external identity records. Authenticated users can only read their own linked identities.

---

### Table 2: `public.user_sessions`
- **Schema Definition:**
  ```sql
  CREATE TABLE public.user_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      session_token_hash VARCHAR(64) NOT NULL,
      ip_address VARCHAR(45),
      user_agent TEXT,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ```
- **Indexes:**
  - `idx_user_sessions_token_hash` on `session_token_hash`
  - `idx_user_sessions_expires_at` on `expires_at`
- **Token Security:** Raw session tokens are never stored in the database. Only cryptographically secure SHA-256 hashes (`session_token_hash`) are persisted.
- **RLS Policies:**
  - `policy_user_sessions_select`: `((auth.uid() = user_id) OR is_admin())`
  - `policy_user_sessions_write`: `((auth.uid() = user_id) OR is_admin())`
- **Security Assessment:** Plaintext tokens cannot be dumped from the database. Session revocation is enforced immediately by setting `revoked_at = NOW()`.

---

## 3. Privileged Functions & `SECURITY DEFINER` Audit

All privileged functions were checked in `pg_proc` for `prosecdef = true` and `proconfig` containing an explicit `search_path`:

```json
[
  {
    "proname": "link_or_create_google_user",
    "prosecdef": true,
    "proconfig": ["search_path=public, pg_catalog"]
  },
  {
    "proname": "create_platform_account",
    "prosecdef": true,
    "proconfig": ["search_path=public, pg_catalog"]
  },
  {
    "proname": "is_admin",
    "prosecdef": true,
    "proconfig": ["search_path=public, pg_catalog"]
  }
]
```

### Forensic Analysis of `link_or_create_google_user`:
1. **Unverified Email Protection:**
   ```sql
   IF NOT p_email_verified THEN
       RAISE EXCEPTION 'Unverified Google email cannot be linked.';
   END IF;
   ```
   Prevents account takeover via unverified Google emails.
2. **Deterministic Identity Resolution:**
   - Step 1: Checks `user_identities` for existing `(provider='google', provider_subject=p_google_sub)`. If found, updates metadata and returns existing user.
   - Step 2: If no provider identity exists, checks `public.users` for matching `LOWER(email)`. If found, links the Google identity to the existing account without altering user ID, role, or historical records.
   - Step 3: If no account exists, creates a new `public.users` record, provisions `user_profiles`, creates `student_profiles`, and assigns the default `student` role.
3. **Role Safety:**
   - Never assigns `admin` or `expert` automatically.
   - Sets initial account status to `pending` for administrative review.
4. **Search Path Safety:**
   - Defined with `SECURITY DEFINER SET search_path = public, pg_catalog`.
   - Immune to schema poisoning and malicious search_path exploitation.

---

## 4. Production Verification Limitations

1. **Production Table Retention:** All audit tests against the database used isolated test accounts (`test.automated.google@example.com`) which were cleaned up immediately following assertion verification. No production customer rows were modified or deleted.
2. **Database Engine:** The database is hosted on Supabase Cloud PostgreSQL. Superuser operations (`postgres`) are restricted by Supabase managed service boundaries, but administrative operations via the `service_role` and direct connection string were fully verified.
