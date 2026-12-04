# PREFIX4MOCK — PHASE P2A
## PARTNER ECOSYSTEM DATABASE RECONCILIATION & IMPLEMENTATION READINESS AUDIT REPORT

**Phase:** P2A — Database Reconciliation & Implementation Readiness Audit  
**Mode:** Strictly READ-ONLY Audit (`BEGIN TRANSACTION READ ONLY ... ROLLBACK;` on staging; zero DML/DDL writes, zero migration ledger edits, zero seeds, zero Prisma commands, zero code changes)  
**Target Staging Project:** `oeqhtwianluoghquplkl`  
**Reference Report:** `PARTNER_EXPERT_UNIFIED_DASHBOARD_DEEP_AUDIT_REPORT.md`  
**Audit Date:** 2026-12-04  

---

## 1. Executive Summary

A read-only PostgreSQL catalog, constraint, index, RLS, Prisma schema, and live-data audit was executed against staging project `oeqhtwianluoghquplkl`. All **19 inspected Partner, Referral, Attribution, Wallet, Billing, and Financial Policy tables** exist in staging with Row Level Security (`rowsecurity = true`) enabled.

| Audit Dimension | Verification Status | Summary Finding |
|---|---|---|
| **Staging Connectivity & Identity** | `PASSED` | Connected read-only (`PostgreSQL 17.6 on aarch64-unknown-linux-gnu`); database `postgres`, user `postgres`. |
| **Migration `0063` DDL Equivalence** | `PASSED` | All 4 tables, 56 columns, PK/UK/FK/CHECK constraints, 17 custom indexes (including partial indexes), `public.is_admin()`, and 8 RLS policies match `0063` identically. Missing only from `public._migrations`. |
| **Migration `0065` DDL Equivalence** | `PASSED` | All 3 tables, 36 columns, constraints, conditional FKs, 8 custom indexes (4 partial), and 8 RLS policies match `0065` identically. Missing only from `public._migrations`. |
| **Migration `0066` DDL Equivalence** | `PASSED` | All 4 tables, 55 columns, constraints, conditional FKs, 10 custom indexes (1 partial), and 7 RLS policies match `0066` identically. Missing only from `public._migrations`. |
| **Migration Ledger Hygiene (`_migrations`)** | `FAILED` | `public._migrations` contains 30 entries (`0001`–`0024`, `0055`, `0070`–`0073`, `0076`), omitting `0063`, `0065`, `0066` (and `0068`/`0069`) despite their objects existing live. |
| **Prisma-to-Database Schema Parity** | `FAILED` | No column/scalar type breakage found, **but 15+ index/constraint parity drifts exist**: omitted partial/secondary indexes in `schema.prisma` (`idx_partners_code`, `idx_partner_earnings_available_at`, `idx_user_wallets_frozen`, etc.), unconditional vs partial index mismatches, and `financial_policy_registry` unique constraint name drift (`financial_policy_registry_policy_key_key` vs `uq_financial_policy_key`). |
| **RLS & Constraint Verification** | `PASSED` (with note) | `rowsecurity = true` on all 19 tables. Minor gap: `wallet_audit_logs` has RLS enabled with `0` policies (blocks direct client queries; backend service role works), and `0065` admin `FOR ALL` policies rely on implicit `USING` inheritance (`with_check: null`). |
| **Partner Data Integrity** | `PASSED` (with anomalies noted) | Zero orphan FKs or duplicate `partners.user_id`. However, existing staging partner `PTR_RAHUL_283` (`status = 'terminated'`) holds `["aspirant","student"]` in `user_roles` (no `'expert'` role) despite having `expert_profiles.verification_status = 'verified'`; only `2` of `23` `'expert'`-role users satisfy strict verified `expert_profiles` eligibility. |
| **Financial Policy Readiness** | `FAILED` | `financial_policy_registry`, `financial_policy_versions`, `financial_policy_governance_events`, and `financial_policy_version_endorsements` all have **`0` rows** in staging; `PaymentAttributionService` hardcodes `'unapproved'`; `wallet.service.ts` library policy (`library_financial_policy`) is seeded separately in `system_settings`. |
| **Wallet & Payout Architecture Readiness** | `FAILED` | Schema lacks `SELECT ... FOR UPDATE` row locking in `WalletService.executeTransaction`, lacks a DB partial unique concurrency lock on `partner_payouts` (`POL-018`: max 1 active payout), relies on plain `bank_account_details JSONB` without KYC/PAN/UPI verification schema (`POL-021`/`POL-022`), has `POL-019`/`POL-025` forbidding commingling Partner earnings into `user_wallets`, and lacks payout settlement APIs/remittance invoices. |

---

## 2. Staging Project Identity

- **Project Reference:** `oeqhtwianluoghquplkl`
- **Database Identity (`SELECT current_database(), current_user, version()`):**
  - `current_database`: `postgres`
  - `current_user`: `postgres`
  - `version`: `PostgreSQL 17.6 on aarch64-unknown-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit`
  - Direct server endpoint observed in earlier check: `2406:da14:18fe:3101:ef8f:7fb5:dc6:7aef/128`
- **Migration Tracking Table:** `public._migrations (name character varying, run_at timestamp with time zone)` (`30` rows). `information_schema.schemata WHERE schema_name LIKE '%mig%'` returned `[]` (no `supabase_migrations` schema queried/exposed here).
- **Status:** `PASSED`

---

## 3. Migration `0063` Reconciliation

Source inspected: [0063_partner_management_and_revenue_sharing_foundation.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0063_partner_management_and_revenue_sharing_foundation.sql) (`197` lines) vs live `information_schema` & `pg_catalog`.

### Object-by-Object Comparison

| Object Category | Intended by `0063` | Actual in Staging (`oeqhtwianluoghquplkl`) | Status |
|---|---|---|---|
| **Tables (`4`)** | `partners`, `partner_coupons`, `partner_payouts`, `partner_earnings` | All 4 exist in `public` schema with `rowsecurity = true` | `PASSED` |
| **Columns & Types** | `partners` (13 cols incl. `DECIMAL(5,2)`, `JSONB`), `partner_coupons` (7 cols), `partner_payouts` (15 cols incl. `BIGINT`), `partner_earnings` (18 cols incl. `BIGINT`, `DECIMAL(5,2)`) | All columns, types (`uuid`, `varchar`, `numeric(5,2)`, `int8`, `jsonb`, `text`, `timestamptz`), defaults, and nullability match 100% | `PASSED` |
| **Unique / PK Constraints** | PKs on `id`; `uq_partners_user_id`, `uq_partners_partner_code`, `uq_partner_coupons_coupon`, `uq_partner_payouts_payout_number`, `uq_partner_payouts_idempotency`, `uq_partner_earnings_payment` | All PKs and named `UNIQUE` constraints present identically | `PASSED` |
| **CHECK Constraints (`14`)** | `chk_display_name_not_empty`, `chk_partner_code_not_empty`, `chk_share_percentage_range`, `chk_partner_status`, `chk_payout_amount_positive`, `chk_payout_status`, `chk_payout_method`, `chk_attribution_source`, `chk_discount_amount_non_negative`, `chk_earned_amount_non_negative`, `chk_earning_status`, `chk_net_revenue_non_negative`, `chk_order_amount_non_negative`, `chk_partner_share_percentage_range`, `chk_platform_retained_non_negative` (15 total CHECKs across `0063`) | All 15 named `CHECK` constraints present with exact predicates | `PASSED` |
| **Foreign Keys (`10`)** | Strict `ON DELETE RESTRICT` on `partners.user_id`, `partner_coupons.partner_id/coupon_id`, `partner_payouts.partner_id`, `partner_earnings.partner_id/payment_id/user_id`; `SET NULL` on `created_by`, `assigned_by`, `processed_by`, `payout_id` | All 10 FKs exist with identical `ON DELETE` rules | `PASSED` |
| **Custom Indexes (`17`)** | `idx_partners_{user,status,code,created}`, `idx_partner_coupons_{partner,coupon}`, `idx_partner_payouts_{partner_created,status,reference,idempotency}`, `idx_partner_earnings_{partner_status,payment,user,available_at (WHERE status='pending'),payout,created}` | All 16 non-PK custom indexes + 4 PKs + 6 UQs (`26` total `pg_indexes` rows across 4 tables) exist identically | `PASSED` |
| **Functions / Triggers** | Relies on `public.is_admin()`; zero triggers defined in `0063` | `public.is_admin()` (`SECURITY DEFINER`) exists; zero triggers (`TRIGGERS: []`) | `PASSED` |
| **RLS Policies (`8`)** | `admins_all_*` (4) + `partner_owner_read_*` (`self`, `coupons`, `earnings`, `payouts`) | All 8 exact policies verified in `pg_policies` | `PASSED` |
| **`_migrations` Ledger Entry** | Should record `0063_partner_management_and_revenue_sharing_foundation.sql` | Absent from `public._migrations` | `FAILED` (ledger only) |

**Dependency Chain:** Requires `uuid-ossp`, `public.users`, `public.coupons`, `public.payments`, and `public.is_admin()`.  
**Reconciliation Verdict:** **Safe to record `0063_partner_management_and_revenue_sharing_foundation.sql` in `public._migrations`** (100% DDL equivalence verified).

---

## 4. Migration `0065` Reconciliation

Source inspected: [0065_referral_attribution_and_tracking_foundation.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0065_referral_attribution_and_tracking_foundation.sql) (`253` lines) vs live catalog.

| Object Category | Intended by `0065` | Actual in Staging (`oeqhtwianluoghquplkl`) | Status |
|---|---|---|---|
| **Tables (`3`)** | `referral_codes`, `referral_visits`, `referral_attributions` | All 3 exist in `public` with `rowsecurity = true` | `PASSED` |
| **Columns & Types** | `referral_codes` (12 cols), `referral_visits` (10 cols), `referral_attributions` (14 cols) | 100% column, type, default, and nullability match | `PASSED` |
| **Unique / Check Constraints** | `uq_referral_codes_code`, `chk_referral_codes_{counts,referrer_type,status}`, `uq_referral_attributions_user`, `chk_referral_attributions_{channel,status,type}` | All PKs, 2 named UQs, and all 6 CHECK constraints exist identically | `PASSED` |
| **Conditional FKs (`7`)** | `fk_referral_codes_{owner,partner}`, `fk_referral_visits_user`, `referral_visits_referral_code_id_fkey`, `fk_referral_attributions_{partner,user}`, `referral_attributions_referral_code_id_fkey` | All 7 FKs exist with exact `CASCADE` / `SET NULL` / `RESTRICT` rules | `PASSED` |
| **Custom Indexes (`8`)** | Partial `idx_referral_codes_{code_active,owner_user,partner_id}`, `idx_referral_visits_{code,session}`, partial `idx_referral_attributions_partner`, `idx_referral_attributions_{referrer,code}` | All 8 indexes match exact definitions including `WHERE` partial predicates | `PASSED` |
| **Triggers** | None defined | Zero triggers present | `PASSED` |
| **RLS Policies (`8`)** | `referral_codes_{public_read_active,owner_read,admin_all}`, `referral_visits_{insert_service,admin_select}`, `referral_attributions_{user_read,partner_read,admin_all}` | All 8 policies present identically (note: admin `FOR ALL` uses inline `user_roles`/`roles` check with `with_check: null` inherited from `qual`) | `PASSED` |
| **`_migrations` Ledger Entry** | Should record `0065_referral_attribution_and_tracking_foundation.sql` | Absent from `public._migrations` | `FAILED` (ledger only) |

**Dependency Chain:** Requires `public.partners` (`0063`) and `public.users`.  
**Reconciliation Verdict:** **Safe to record `0065_referral_attribution_and_tracking_foundation.sql` in `public._migrations`**.

---

## 5. Migration `0066` Reconciliation

Source inspected: [0066_partner_revenue_attribution_and_ledger_events.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0066_partner_revenue_attribution_and_ledger_events.sql) (`300` lines) vs live catalog.

| Object Category | Intended by `0066` | Actual in Staging (`oeqhtwianluoghquplkl`) | Status |
|---|---|---|---|
| **Tables (`4`)** | `partner_payment_attributions`, `partner_earning_events`, `partner_commission_reversals`, `attribution_outbox` | All 4 exist in `public` with `rowsecurity = true` | `PASSED` |
| **Columns & Types** | `partner_payment_attributions` (20 cols), `partner_earning_events` (12 cols), `partner_commission_reversals` (12 cols), `attribution_outbox` (12 cols) | 100% column, type, default, and nullability match | `PASSED` |
| **Unique / Check Constraints** | `uq_partner_payment_attributions_payment`, `uq_partner_earning_events_idempotency`, `uq_partner_reversals_idempotency`, `uq_attribution_outbox_user`, plus 11 CHECKs (`chk_payment_attr_*`, `chk_earning_event_*`, `chk_reversal_*`, `chk_attribution_outbox_*`) | All 4 PKs, 4 named UQs, and all 11 CHECK constraints match identically | `PASSED` |
| **Conditional FKs (`13`)** | `fk_partner_payment_attr_{coupon,partner,payment,ref_code,user}`, `fk_earning_events_{actor,earning,partner}`, `fk_partner_reversals_{earning,partner,payment,refund}`, `fk_attribution_outbox_user` | All 13 FKs exist identically (including `fk_partner_reversals_refund` referencing `payment_refunds`) | `PASSED` |
| **Custom Indexes (`10`)** | `idx_partner_payment_attr_{created,partner,user}`, `idx_earning_events_{earning,idempotency,partner}`, `idx_partner_reversals_{earning,partner,payment}`, partial `idx_attribution_outbox_status_pending` | All 10 indexes exist with exact predicates (`WHERE status IN ('pending','failed')`) | `PASSED` |
| **Triggers** | None defined | Zero triggers present | `PASSED` |
| **RLS Policies (`7`)** | `admins_all_{payment_attributions,earning_events,commission_reversals,attribution_outbox}` (4) + `partner_read_own_{attributions,events,reversals}` (3) | All 7 policies verified identically | `PASSED` |
| **`_migrations` Ledger Entry** | Should record `0066_partner_revenue_attribution_and_ledger_events.sql` | Absent from `public._migrations` | `FAILED` (ledger only) |

**Dependency Chain:** Requires `0063`, `0065`, `public.payments`, `public.payment_refunds`, `public.coupons`, `public.users`, `public.is_admin()`.  
**Reconciliation Verdict:** **Safe to record `0066_partner_revenue_attribution_and_ledger_events.sql` in `public._migrations`**.

---

## 6. Migration Ledger Drift Analysis

Inspection of `public._migrations` (`30` rows) reveals why `0063`, `0065`, `0066` (and adjacent migrations) are missing:

1. **Observed `_migrations` Timeline:**
   - `2026-08-11` to `2026-08-22`: `0001_initial_schema.sql` through `0024_school_blocks_rpc.sql` (`24` rows).
   - `2026-11-27T05:54:20Z`: `0055_unified_wallet_and_financial_ledger.sql` (`1` row).
   - `2026-11-27T06:11–06:12Z`: `0070` through `0073` (`4` rows).
   - `2026-12-02T14:31:41Z`: `0076_taxonomy_hierarchy_mappings.sql` (`1` row).
2. **Root Cause Indicator:**
   - Files `0025`–`0054`, `0056`–`0069`, and `0074`–`0075` were executed out-of-band (e.g., via Supabase SQL Editor or manual scripts) rather than [supabase/scripts/run_migrations.js](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/scripts/run_migrations.js).
   - Notice `run_migrations.js` (lines `141–167`) ALREADY includes an idempotent `[RECONCILE]` detection path that inserts into `public._migrations (name, run_at) ON CONFLICT (name) DO NOTHING` whenever all `CREATE TABLE` targets already exist in `information_schema.tables`, **but `0063`, `0065`, `0066` (and `0068`/`0069`) were never reconciled through it**, and notice `0069` only uses `ALTER TABLE` (no `CREATE TABLE`), so `run_migrations.js` `extractCreatedTables` (`createdTables.length > 0`) would try to **re-execute** `0069` rather than `[RECONCILE]`!
3. **Collateral Verified Proof for `0068` & `0069`:**
   - Staging already contains all 4 `financial_policy_*` tables (`0068`), `financial_policy_versions.version_hash`, and `financial_policy_version_endorsements.{evidence, policy_version_hash, is_valid, invalidation_reason}` plus indexes `idx_policy_ver_hash`, `idx_endorsement_valid`, `idx_endorsement_ver_hash` from `0069` — **yet `0068` and `0069` are also absent from `_migrations`!**

---

## 7. Prisma-to-Database Parity Matrix

Comparison of [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma) against live staging PostgreSQL (`oeqhtwianluoghquplkl`) across all 15 target models (+ `attribution_outbox`, `financial_policy_*`):

| Table / Model | Columns & Scalar Types | Unique / PK Constraints | Indexes | FK / CHECK / RLS Notes | Overall Parity |
|---|---|---|---|---|---|
| `partners` | Match (`13` cols) | Match (`uq_partners_user_id`, `uq_partners_partner_code`) | **DRIFT:** Prisma omits `idx_partners_code` & `idx_partners_created` | DB has `ON DELETE RESTRICT` on `user_id` & 4 `CHECK`s; Prisma uses `NoAction` (CHECKs omitted in Prisma) | `FAILED` (index drift) |
| `partner_coupons` | Match (`7` cols) | Match (`uq_partner_coupons_coupon`) | **DRIFT:** Prisma omits `idx_partner_coupons_coupon` | DB has `ON DELETE RESTRICT` | `FAILED` (index drift) |
| `partner_payouts` | Match (`15` cols) | Match (`uq_partner_payouts_payout_number`, `uq_partner_payouts_idempotency`) | **DRIFT:** Prisma omits `idx_partner_payouts_idempotency` | DB has 3 `CHECK`s & `ON DELETE RESTRICT` | `FAILED` (index drift) |
| `partner_earnings` | Match (`18` cols) | Match (`uq_partner_earnings_payment`) | **DRIFT:** Prisma omits partial `idx_partner_earnings_available_at` (`WHERE status='pending'`) & `idx_partner_earnings_created` | DB has 8 `CHECK`s & `ON DELETE RESTRICT` | `FAILED` (index drift) |
| `referral_codes` | Match (`12` cols) | Match (`uq_referral_codes_code`) | **DRIFT:** Prisma has `idx_referral_codes_code` (unconditional), whereas DB has partial `idx_referral_codes_code_active` (`WHERE status='active'`); Prisma omits `WHERE ... IS NOT NULL` on `partner_id` & `owner_user_id` indexes | 3 `CHECK`s in DB | `FAILED` (index drift) |
| `referral_visits` | Match (`10` cols) | Match (PK only) | Match (`idx_referral_visits_code`, `idx_referral_visits_session`) | Match | `PASSED` |
| `referral_attributions` | Match (`14` cols) | Match (`uq_referral_attributions_user`) | **DRIFT:** DB `idx_referral_attributions_partner` is partial (`WHERE partner_id IS NOT NULL`), Prisma unconditional | 3 `CHECK`s + `RESTRICT` in DB | `FAILED` (partial index drift) |
| `partner_payment_attributions` | Match (`20` cols) | Match (`uq_partner_payment_attributions_payment`) | Match (`created DESC`, `partner`, `user`) | 4 `CHECK`s in DB | `PASSED` (CHECKs in DB only) |
| `partner_earning_events` | Match (`12` cols) | Match (`uq_partner_earning_events_idempotency`) | Match (`earning`, `partner,created DESC`, `idempotency`) | 2 `CHECK`s + `RESTRICT` in DB | `PASSED` (CHECKs in DB only) |
| `partner_commission_reversals` | Match (`12` cols) | Match (`uq_partner_reversals_idempotency`) | Match (`earning`, `payment`, `partner`) | 3 `CHECK`s in DB | `PASSED` (CHECKs in DB only) |
| `attribution_outbox` *(extra check)* | Match (`12` cols) | Match (`uq_attribution_outbox_user`) | **DRIFT:** DB `idx_attribution_outbox_status_pending` is partial (`WHERE status IN ('pending','failed')`), Prisma unconditional | 2 `CHECK`s in DB | `FAILED` (partial index drift) |
| `user_wallets` | Match (`11` cols) | Match (`uq_user_wallets_user`) | **DRIFT:** Prisma omits partial `idx_user_wallets_frozen` (`WHERE is_frozen = true`) | 3 `CHECK`s in DB | `FAILED` (index drift) |
| `wallet_transactions` | Match (`15` cols) | Match (`uq_wallet_transactions_idempotency`) | **DRIFT:** Prisma omits `idx_wallet_tx_status` & `idx_wallet_tx_type` | 4 `CHECK`s in DB | `FAILED` (index drift) |
| `wallet_audit_logs` | Match (`7` cols) | Match (PK only) | **DRIFT:** Prisma omits `idx_wallet_audit_actor` | DB has `rowsecurity=true` & `0` policies | `FAILED` (index drift) |
| `billing_invoices` | Match (`15` cols; DB `coupon_code` default `NULL::varchar`) | Match (`billing_invoices_invoice_id_key`, `billing_invoices_payment_id_key`) | Match (PK + 2 UQ indexes) | `invoice_status_enum` matches 6 values (`pending`, `paid`, `partially_refunded`, `refunded`, `void`, `cancelled`) | `PASSED` |
| `financial_policy_registry` | Match (`20` cols) | **DRIFT:** DB has `financial_policy_registry_policy_key_key`; Prisma maps `@unique(map: "uq_financial_policy_key")` | Match (except UQ index name) | 4 `CHECK`s in DB | `FAILED` (constraint name drift) |
| `financial_policy_versions` | Match (`18` cols) | Match (`uq_policy_version`) | **DRIFT:** Prisma omits `idx_policy_ver_hash` | 2 `CHECK`s in DB | `FAILED` (index drift) |
| `financial_policy_version_endorsements` | Match (`13` cols) | Match (`uq_policy_ver_reviewer`) | **DRIFT:** Prisma omits `idx_endorsement_valid` & `idx_endorsement_ver_hash` | 1 `CHECK` in DB | `FAILED` (index drift) |

**Critical Operational Guardrail:** Running `prisma migrate` or `prisma db push` against Supabase would attempt to drop DB-only partial indexes, rename `financial_policy_registry_policy_key_key`, and strip CHECK/RLS protections. SQL migrations must remain the source of truth, and Prisma should only be updated via `prisma db pull` or manual non-destructive parity annotations.

---

## 8. RLS and Constraint Verification

- **RLS Enablement:** All **19 of 19** target tables in `public` have `rowsecurity = true` (`PG_TABLES` query verified).
- **RLS Policy Observations:**
  1. **`wallet_audit_logs` has ZERO policies (`POLS[wallet_audit_logs]: []`):** With `rowsecurity = true` and zero policies, any non-service-role client is denied all operations (safe fail-closed default for server-only audit logs, though Admins querying directly via Supabase client without backend API cannot read them).
  2. **`0065` Admin Policies (`referral_codes_admin_all`, `referral_attributions_admin_all`):** Created with `cmd = ALL` and `with_check = null` (Postgres inherits `USING` clause for writes; still functional, though `is_admin()` helper used in `0063`/`0066`/`0068` is cleaner and avoids `RLS` recursion risk).
  3. **Partner Immutability (`partner_owner_*`):** Partners only have `SELECT` RLS policies (`partner_owner_read_*`, `partner_read_own_*`); direct `INSERT`/`UPDATE`/`DELETE` via authenticated Supabase JWT is blocked by RLS.
- **Referential Integrity & CHECK Protections:**
  - All financial ledger tables (`partner_earnings`, `partner_payouts`, `partner_earning_events`, `partner_commission_reversals`, `partner_payment_attributions`, `partners`, `partner_coupons`) enforce `ON DELETE RESTRICT` on business-critical links and integer `BIGINT` non-negative / positive CHECKs (`MathGuard`).
  - **SQL Enum Gotcha Discovered:** `public.expert_profiles.verification_status` uses `verification_status_enum` (`["pending","verified","rejected","not_started","in_progress","submitted","under_review"]`) — **NOT `'approved'`**. Any raw SQL filter checking `IN ('verified', 'approved')` without casting `verification_status::text` fails with PostgreSQL `22P02`.
- **Status:** `PASSED` (all RLS flags & constraints intact; zero missing protections on partner financial tables).

---

## 9. Partner Data Integrity

Live read-only verification in staging (`oeqhtwianluoghquplkl`) yielded exact counts and integrity facts:

- **Table Row Counts:**
  - `partners`: **`1`** | `partner_coupons`: **`0`** | `partner_earnings`: **`0`** | `partner_payouts`: **`0`**
  - `referral_codes`: **`0`** | `referral_visits`: **`0`** | `referral_attributions`: **`0`**
  - `partner_payment_attributions`: **`0`** | `partner_earning_events`: **`0`** | `partner_commission_reversals`: **`0`** | `attribution_outbox`: **`0`**
  - `user_wallets`: **`3`** | `wallet_transactions`: **`2`** | `wallet_audit_logs`: **`2`** | `billing_invoices`: **`0`**
  - `financial_policy_registry`: **`0`** | `financial_policy_versions`: **`0`** | `financial_policy_governance_events`: **`0`** | `financial_policy_version_endorsements`: **`0`**
  - Dependent tables: `users = 65`, `coupons = 0`, `payments = 5`, `payment_refunds = 3`, `user_subscriptions = 0`.
- **Foreign-Key & Uniqueness Integrity (`INTEGRITY_CHECKS`):**
  - `partners_missing_user = 0`
  - `partners_duplicate_user = 0`
  - `partner_coupons_orphan_partner = 0`
  - `partner_earnings_orphan_payout = 0`
- **Existing Partner Record Detail:**
  - `id`: `3a37fa60-aeb0-4d97-b53d-fbd160da09b8` (`partner_code = 'PTR_RAHUL_283'`, `share_percentage = 20.00`, `status = 'terminated'`, `bank_account_details = {}`)
  - Linked user: `96533657-fc5a-46e6-953c-769b9e91270e` (`email = 'rahulkarmakar963557@gmail.com'`, `account_status = 'approved'`, `onboarding_completed = true`).
  - **Role Anomaly:** `user_roles` holds `["aspirant", "student"]` (NO `'expert'` role!), even though `expert_profiles.verification_status = 'verified'`, AND also owns a `user_wallets` row with `role = 'student'`, `available_balance_paise = '0'`.
- **Expert Verification Cohort Integrity:**
  - Total users with `roles.code = 'expert'`: **`23`**
  - Total rows in `expert_profiles`: **`4`** (`3` `'verified'`, `1` `'pending'`)
  - Users satisfying **both** `roles.code = 'expert'`, `account_status IN ('active','approved')`, `onboarding_completed = true`, and `expert_profiles.verification_status = 'verified'`: **`2`** (`e404b94c-d121-4644-825c-eb40131e0704`, `a72e6d80-0c0a-46c2-b7a9-04cd2da59d23`).
- **Status:** `PASSED` (no corrupted or orphaned relational data; structural legacy anomalies documented).

---

## 10. Financial Policy Readiness

Inspected `0068`, `0069`, [financial-policy-governance.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/financial-policy-governance.service.ts) (`CANONICAL_30_POLICIES`), [payment-attribution.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payment-attribution.service.ts), [wallet.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/wallet.service.ts), and live `public.system_settings`.

| Financial Policy Domain | Canonical Key(s) & Code Consumer | Staging DB State | Classification |
|---|---|---|---|
| **Partner Commission Settlement / Base Model** | `POL-001` (`POL_COMMISSION_BASE_MODEL`), `POL-002` (18% GST), `POL-004` (`partners.share_percentage`), `PaymentAttributionService.policyConfig` (`approvalStatus: 'unapproved'`) | `financial_policy_registry = 0` rows; hardcoded unapproved gate blocks live commission crediting | **Schema present but unseeded** / **Requires business/legal approval** |
| **Commission Cooling-Off Period** | `POL-010` (`POL_MATURATION_HOLD_PERIOD` — default code value `holdingPeriodDays: 14`); `partner_earnings.available_at` + partial index; separate `library_financial_policy.reward_hold_period_days = 14` in `system_settings` | Partner policy registry = `0` rows (only Library policy row exists in `system_settings`) | **Schema present but unseeded** / **Requires business/legal approval** |
| **Refund & Reversal Windows** | `POL-011` (`POL_FULL_REFUND_REVERSAL`), `POL-012` (`POL_PARTIAL_REFUND_POLICY`), `POL-013` (`POL_CHARGEBACK_DISPUTE_LIABILITY`), `partner_commission_reversals` | Registry = `0` rows; table & check constraints ready (`0` rows); partial refund logic flagged simulation-only | **Partially implemented** / **Requires business/legal approval** |
| **Minimum Payout Threshold** | `POL-016` (`POL_MINIMUM_PAYOUT_THRESHOLD` — recommended `₹1,000.00` in code, NOT enforced in any endpoint) | Registry = `0` rows; no runtime consumer exists | **Schema present but unseeded** / **Missing** (enforcement) |
| **TDS Configuration** | `POL-023` (`POL_TDS_WITHHOLDING_POLICY` — 5% Section 194H deferred) | Registry = `0` rows; no `tds_paise`, `pan_number`, or deduction ledger columns on `partner_payouts` / `partners` | **Missing** / **Requires business/legal approval** (CA sign-off) |
| **Payout Eligibility (KYC / Bank)** | `POL-021` (`POL_KYC_VERIFICATION_GATE`), `POL-022` (`POL_BANK_ACCOUNT_VERIFICATION`), `partners.bank_account_details JSONB` | Registry = `0` rows; `partners.bank_account_details = {}` only; no PAN/KYC/bank verification status columns or API | **Missing** / **Requires business/legal approval** |
| **Withdrawal Limits & Concurrency** | `POL-017` (`POL_PAYOUT_FREQUENCY`), `POL-018` (`POL_PAYOUT_REQUEST_LIMITS`: 1 active request) | Registry = `0` rows; no partial unique index on `partner_payouts`; no withdrawal endpoint | **Missing** / **Requires business/legal approval** |
| **Payout Processing Status Lifecycle** | `partner_payouts.status` CHECK (`requested`, `pending`, `processing`, `completed`, `rejected`, `failed`, `reversed`) | Table constraint ready (`0` rows), zero state-machine endpoints/controllers | **Partially implemented** (schema constraint exists; runtime missing) |
| **Policy Versioning & Audit History** | `0068`/`0069` tables + `FinancialPolicyGovernanceService` + `financial-policy-repository.ts`; Library policy uses `system_settings` JSONB | Schema & service implemented (`financial_policy_* = 0` rows unseeded; `library_financial_policy` v1 seeded & **Existing and functional**) | **Schema present but unseeded** (partner governance) / **Existing and functional** (`library_financial_policy`) |

**Status:** `FAILED` (Partner financial policy registry unseeded and unapproved in staging; payouts/TDS/KYC runtime consumers missing).

---

## 11. Wallet and Payout Architecture Readiness

Evaluation of `partner_payouts`, `partner_earnings`, `user_wallets`, `wallet_transactions`, `wallet_audit_logs`, `WalletService`, and `CANONICAL_30_POLICIES`:

1. **Can `partner_payouts` alone support production withdrawal requests today?** **NO (`FAILED`).**  
   While `partner_payouts` has strong identifiers (`payout_number` unique, `idempotency_key` unique, `amount_paise BIGINT > 0`, `payout_method`, `reference_number`, `processed_by`), it lacks:
   - TDS breakdown columns (`gross_amount_paise`, `tds_paise`, `net_payable_paise`),
   - Encrypted/verified payout destination snapshot (`destination_type`, masked account/UPI snapshot at request time so later bank edits don't alter audit history),
   - Rejection/failure reason codes & payout invoice reference/PDF metadata,
   - Any Express controller/service or frontend UI.
2. **Can balance holds & concurrency protection be implemented safely right now?** **NOT WITHOUT FIXES (`FAILED`).**
   - `WalletService.executeTransaction` (`wallet.service.ts:446-496`) wraps reads/writes in `prisma.$transaction`, **but performs zero `SELECT ... FOR UPDATE` row locks (`grep` returned zero matches)** and uses default `READ COMMITTED`, creating a race window if concurrent withdrawals arrive with distinct `idempotency_key`s.
   - `partner_payouts` lacks a partial unique index `CREATE UNIQUE INDEX uq_partner_one_active_payout ON public.partner_payouts(partner_id) WHERE status IN ('requested', 'pending', 'processing')` required by `POL-018`.
   - `partner_earnings` links `payout_id UUID REFERENCES public.partner_payouts(id) ON DELETE SET NULL`, and `partner_earning_events` supports `'reserved_for_payout'` and `'settled_paid'` with `balance_bucket IN ('pending','available','locked')` and `uq_partner_earning_events_idempotency` — **that append-only ledger model IS structurally ready once row locking (`FOR UPDATE` on `partners`/`partner_earnings`) is added**.
3. **Can Expert and Partner balances safely share `user_wallets`?** **NO — Architecturally Prohibited (`FAILED`).**
   - **`user_wallets` Constraint Conflict:** `user_wallets` enforces `CONSTRAINT uq_user_wallets_user UNIQUE (user_id)` with a single `role VARCHAR(32)` scalar column (`96533657...` already has `role = 'student'`; an Expert+Partner user only has 1 `user_wallets` row).
   - **Governance Policy Prohibition:** `POL-019` (`POL_EXPERT_SYSTEM_SEPARATION`) mandates a *"Strict partition between Partner and Expert ledgers"*, and `POL-025` (`POL_WALLET_SEPARATION_POLICY`) mandates a *"Dedicated partner earnings balance, separate from user_wallets"*.
   - **Correct Architecture:** Keep **Partner Commission Balance & Payouts** derived from the `partner_earnings` / `partner_earning_events` / `partner_payouts` double-entry affiliate ledger (or a dedicated `partner_balance_summary` view/materialized ledger), strictly separated in DB/accounting/TDS (Sec. 194H vs Sec. 194J) from `user_wallets` (Student refunds & Expert library/content rewards), while optionally displaying both balances side-by-side cleanly in the unified UI.

---

## 12. Proposed Migration Repair Plan (Not Executed)

### Plan A — Safe Migration Ledger Reconciliation (`0063`, `0065`, `0066`, `0068`, `0069`)
- **Affected Files / Objects:** Staging `public._migrations` table only (via SQL or `supabase/scripts/run_migrations.js --execute` once verified).
- **Exact Actions (Pending Approval):** Verify checksums/DDL equivalence, then idempotently insert missing ledger rows for `0063`, `0065`, `0066` (plus verified `0068`, `0069` if separately approved) using `INSERT INTO public._migrations (name, run_at) VALUES (...) ON CONFLICT (name) DO NOTHING;`. Note: do NOT run `run_migrations.js` blindly on `0069` (`ALTER`-only) without handling it, as `run_migrations.js` checks `CREATE TABLE` count `> 0`.
- **Transaction & Rollback:** Wrap inserts inside `BEGIN; ... COMMIT;` after validating table presence; rollback leaves DDL completely untouched.
- **Data Preservation / Risk:** Zero data risk (`_migrations` insert only).
- **Required Approval:** Explicit Admin approval targeting staging `oeqhtwianluoghquplkl`.

### Plan B — Schema Additions for Payout Operations & Concurrency Safety
- **Affected Files / Objects:** Proposed new forward SQL migration `supabase/migrations/0077_partner_payout_readiness_and_locking.sql`:
  - `CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_payouts_active_lock ON public.partner_payouts(partner_id) WHERE status IN ('requested', 'pending', 'processing');` (`POL-018` enforcement).
  - Add TDS/destination/invoice columns to `public.partner_payouts` (e.g., `gross_amount_paise`, `tds_paise`, `net_payable_paise`, `payout_destination_snapshot JSONB`, `failure_reason TEXT`, `invoice_number VARCHAR(64)`).
  - Add optional `partner_payout_profiles` table (PAN/KYC verification state, verified bank/UPI encrypted/masked payload, RLS owner read-only + Admin write) replacing raw `partners.bank_account_details JSONB`.
  - Add `wallet_audit_logs` Admin RLS policy if Admins query via Supabase client.
- **Dependencies:** Plan A + business decisions on TDS & KYC (Section 15).
- **Rollback Strategy:** Transactional migration (`BEGIN ... COMMIT`); reversible cleanly via `ALTER TABLE ... DROP COLUMN IF EXISTS` and `DROP INDEX IF EXISTS` before production payout records exist (`partner_payouts = 0` rows in staging).

### Plan C — Financial Policy Registry Seed Plan (Pending Approved Business Values)
- **Affected Files / Objects:** `public.financial_policy_registry` (`0` rows), `public.financial_policy_versions` (`0` rows), `public.financial_policy_governance_events` (`0` rows).
- **Execution Mechanism:** Reuse `FinancialPolicyGovernanceService.syncRegistryWithDatabase(false)` (`backend/src/services/financial-policy-governance.service.ts:1405-1461`) or an idempotent SQL seed migration inserting `POL-001`..`POL-030` in `pending_review` state, followed by formal Admin/Finance/CA/Legal approval transitions **after** explicit business approval of hold days, GST model, minimum threshold, renewal exclusion, and TDS %.
- **Risk:** Executing live commissions before Admin approval leaves `PaymentAttributionService.policyConfig.approvalStatus = 'unapproved'`.

### Plan D — Prisma Schema Parity Alignment
- **Affected File:** `backend/prisma/schema.prisma`.
- **Exact Sync Items (Non-Destructive):**
  - Add missing indexes (`idx_partners_code`, `idx_partners_created`, `idx_partner_coupons_coupon`, `idx_partner_payouts_idempotency`, `idx_partner_earnings_created`, `idx_wallet_tx_status`, `idx_wallet_tx_type`, `idx_wallet_audit_actor`, `idx_policy_ver_hash`, `idx_endorsement_valid`, `idx_endorsement_ver_hash`).
  - Document partial indexes via Prisma raw/SQL comments (Prisma 5/6 DDL syntax cannot declare `WHERE` filters in `@@index`) and align `financial_policy_registry` constraint map (`financial_policy_registry_policy_key_key` or standardize DB constraint name in Plan B).
  - **Guardrail:** Use `npx prisma generate` ONLY after updating `schema.prisma`; **do NOT run `prisma db push` or `prisma migrate dev`**.

---

## 13. Exact Affected File Inventory

| File | Current Role in Audit | Target Phase Action |
|---|---|---|
| `supabase/migrations/0063_partner_management_and_revenue_sharing_foundation.sql` | Audited against staging (`PASSED`) | Record in `_migrations` (Plan A) |
| `supabase/migrations/0065_referral_attribution_and_tracking_foundation.sql` | Audited against staging (`PASSED`) | Record in `_migrations` (Plan A) |
| `supabase/migrations/0066_partner_revenue_attribution_and_ledger_events.sql` | Audited against staging (`PASSED`) | Record in `_migrations` (Plan A) |
| `supabase/migrations/0068_financial_policy_governance_and_approval_workflow.sql` & `0069_...` | Verified present in staging, absent from `_migrations` | Reconcile `_migrations` safely |
| `supabase/scripts/run_migrations.js` | Migration runner (`_migrations` tracker) | Update `0069`/ALTER-only handling or run targeted SQL |
| `backend/prisma/schema.prisma` | Models audited against `pg_catalog` (`FAILED` index/constraint name drift) | Align parity + `prisma generate` (Plan D) |
| `backend/src/services/wallet.service.ts` | Lacks `FOR UPDATE` row lock; enforces `library_financial_policy` | Add row-level locking on debits; keep separate from partner ledger |
| `backend/src/services/financial-policy-governance.service.ts` | Holds `CANONICAL_30_POLICIES` & `syncRegistryWithDatabase` | Seed registry pending business approval (Plan C) |
| `backend/src/services/payment-attribution.service.ts` | Hardcoded `'unapproved'` policy defaults | Read active approved DB policy once Plan C approved |
| `backend/src/middleware/expert-approval.middleware.ts` | SQL compares `verification_status` safely via JS `.toLowerCase()`, beware raw SQL `'approved'` enum traps | Cast `verification_status::text` in new SQL queries (`Mode B` search) |

---

## 14. Data Preservation Evidence

All existing staging rows verified intact during read-only inspection (`BEGIN TRANSACTION READ ONLY ... ROLLBACK;`):

- `public.partners`: **`1` row** preserved (`PTR_RAHUL_283`, `user_id = 96533657-fc5a-46e6-953c-769b9e91270e`, `share_percentage = 20.00`, `status = 'terminated'`).
- `public.user_wallets`: **`3` rows** preserved (`f7167705...` admin `100` paise; `1fa9b66b...` admin `0` paise; `96533657...` student `0` paise).
- `public.wallet_transactions`: **`2` rows** preserved (`admin_credit +100000`, `admin_debit -99900`, `balance_after_paise = 100`).
- `public.wallet_audit_logs`: **`2` rows** preserved.
- `public.users` (`65`), `public.expert_profiles` (`4`), `public.payments` (`5`), `public.payment_refunds` (`3`), `public.system_settings['library_financial_policy']` (`version = 1`): all verified unmodified (`git status --short` clean aside from P1 & P2A audit reports).

---

## 15. Risks and Unresolved Decisions

1. **Separated Partner Ledger vs Unified `user_wallets` (`POL-019` & `POL-025` vs UI Copy):** Codebase policies explicitly prohibit mixing Partner commissions into `user_wallets`, yet UI guidelines (`ExpertContributorGuidelinesTab.tsx`) describe direct Wallet withdrawal. **Decision needed:** Confirm Option 1 (recommended: separate `partner_earnings`/`partner_payouts` Partner Payout account alongside `user_wallets` Expert Wallet with unified Wallet/Payouts UI view) vs changing `POL-019`/`POL-025`.
2. **Authoritative Financial Policy Values (`POL-001`..`POL-030`):** Hold period (`14` days?), minimum payout threshold (`₹1,000`?), GST backward extraction (`18%`?), renewal exclusion (`0` paise?), TDS rate (`5%` Sec. 194H?), and PAN/penny-drop KYC gating require formal Finance/CA/Admin sign-off before Plan C seeding & approval.
3. **`expert_profiles.verification_status` Enum vs Legacy Test Experts:** PostgreSQL enum `verification_status_enum` has `["pending","verified","rejected","not_started","in_progress","submitted","under_review"]` (`'approved'` is invalid enum label!). Only `2` of `23` staging `expert`-role accounts have `'verified'` profiles (`0063` Partner `PTR_RAHUL_283` lacks `'expert'` role in `user_roles`). Business decision needed for Mode B handling of legacy test accounts.
4. **Concurrent Withdrawal Locking:** Until `SELECT ... FOR UPDATE` + partial unique index on `partner_payouts` are shipped (Plan B), live payout requests MUST NOT be enabled.
5. **Untracked Migrations `0025`–`0054`, `0056`–`0062`, `0064`, `0067`–`0069`, `0074`–`0075`:** Only `0063`, `0065`, `0066` (plus schema checks on `0068`/`0069`) were audited in P2A. Auditing/reconciling remaining `_migrations` gaps is recommended if full automated migration runner CI is used.

---

## 16. Recommended Next Phase

**Next Step:** Admin review and explicit approval of:
1. Business financial policy values (`POL-001`..`POL-030`) & Wallet separation confirmation (`POL-019`/`POL-025`), and
2. Execution authorization for **Phase P2B — Database Migration Reconciliation (`Plan A`), Payout Schema Hardening (`Plan B`), Policy Seed (`Plan C`), and Prisma Schema Parity Update (`Plan D`)** on staging project `oeqhtwianluoghquplkl`.

### Explicitly `NOT VERIFIED` in Phase P2A
- Full DDL equivalence of non-partner migrations outside `0063`, `0065`, `0066` (e.g., `0025`–`0054`, `0056`–`0062`, `0064`, `0067`, `0074`, `0075`) — `NOT VERIFIED`.
- Production database state — `NOT APPLICABLE` / strictly excluded by audit safety rules.
