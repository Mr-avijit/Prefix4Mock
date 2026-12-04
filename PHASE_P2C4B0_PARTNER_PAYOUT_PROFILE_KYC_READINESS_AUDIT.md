# PHASE P2C.4B.0 — PARTNER PAYOUT PROFILE & KYC API READINESS AUDIT
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Audit Mode:** Strictly **READ-ONLY** *(Zero source, migration, Prisma, RBAC, `.env`, or staging/production database mutations)*  
**Target Staging Project:** `oeqhtwianluoghquplkl` (`PostgreSQL` via `db.oeqhtwianluoghquplkl.supabase.co:5432`)  
**Audit Timestamp:** `2026-12-04T20:16:00+05:30` (local IST)  
**Final Verdict:** **`READY WITH BLOCKING DEPENDENCIES`**

---

## 1. Executive Summary

A comprehensive, strictly read-only architectural, cryptographic, RBAC, database-contract, compliance, and threat audit was performed before implementing **Phase P2C.4B (Encrypted Partner Payout Profile & KYC APIs)**.

The core structural database table (`public.partner_payout_profiles` from Migration [0077_partner_payout_readiness_and_locking.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0077_partner_payout_readiness_and_locking.sql)), Prisma model ([schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L3888-L3920)), and P2C.4A.1 security primitives ([payout-pii-crypto.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts), [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts), [payout-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/payout-auth.middleware.ts), [partner-payout.schema.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/validators/partner-payout.schema.ts), [payout-serializer.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/payout-serializer.ts), [redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts)) provide a strong security foundation **without requiring another SQL migration** for encrypted profile CRUD, masking, and Admin KYC verification.

However, live PII storage and API activation are currently **`BLOCKED`** by hard external and pre-implementation dependencies:
1. **Unprovisioned Encryption & HMAC Secrets (`BLOCKER`):** Neither `PAYOUT_PII_ENCRYPTION_KEY` nor `PAYOUT_PII_HMAC_KEY` is provisioned (`validatePayoutPiiCryptoConfig()` fails closed with `503 PII_CRYPTO_NOT_CONFIGURED`).
2. **Pre-Activation Code Hardening Gaps Found (`DESIGN/SECURITY FIXES NEEDED IN P2C.4B PREP`):**
   - `validatePayoutPiiCryptoConfig()` default env loader does not read `PAYOUT_PII_ENCRYPTION_KEY_V<n>` rotation keys into `encryptionKeyRing` and does not compare ring keys against `peerSecrets`.
   - `partner_payout_profiles` stores a single row-level `encryption_key_version`; updating one encrypted column after a key version bump must atomically re-encrypt sibling encrypted columns on the row.
   - `auth.middleware.ts:50-70` skips CSRF Origin/Referer validation whenever both headers are omitted (`if (origin)`), and `backend/package.json` has zero HTTP rate-limiting middleware installed for sensitive mutations and break-glass `/reveal`.
   - `public.partner_payout_audit_logs` requires `payout_id NOT NULL` (`FK partner_payouts`), so KYC/profile/reveal audits must target `public.audit_logs` fail-closed (not swallowed), and `public.audit_logs` currently has `0` append-only triggers in staging.
3. **RBAC Ops & BDR Compliance Gates:** Staging `public.permissions` has `0` rows and `public.admin_profiles` has only `1` `super_admin` (zero dedicated `financial_reviewer` / `financial_approver` / `settlement_operator` accounts), while `financial_policy_registry` has `0` approved/active policies (`BDR-01`–`BDR-10` all unapproved, `BDR-07` KYC rules pending).

---

## 2. Verified Existing Architecture

| Component | Verified Source File | Current Role & Verified Behavior |
|---|---|---|
| Express App & Middleware | [app.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/app.ts#L10-L44) | `helmet()`, `corsMiddleware`, `requestLogger`, `cookieParser()`, raw parser strictly on `/api/webhooks/razorpay`, `express.json({ limit: "15mb" })`, `errorHandler` |
| API Route Registry | [routes/index.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/index.ts#L32-L65) | Mounts `/api/partner` (`partnerRouter`), `/api/admin/partners` (`adminPartnerRouter`), `/api/admin/financial-controls` (`adminFinancialControlRouter`) |
| Partner Auth Guard | [partner-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/partner-auth.middleware.ts#L22-L140) | Hybrid auth + DB `partners WHERE user_id = $1`; enforces `status === 'active'` (`paused`, `suspended`, `terminated`, non-partner -> `403`); attaches `req.partner` |
| Hybrid JWT/Cookie & CSRF | [auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/auth.middleware.ts#L20-L136) | Bearer JWT or `app_session`/`app_refresh_token` (`SameSite: lax` in [session.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/session.service.ts#L684-L769)); checks `Origin`/`Referer` only when present |
| Admin Base Auth Guard | [admin-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/admin-auth.middleware.ts#L15-L103) | Requires `req.user.role === 'admin'`; checks `admin_profiles` / `user_roles` (`production` strict fail-closed; non-prod falls back to session claim if DB row missing) |
| Payout Capability Guard | [payout-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/payout-auth.middleware.ts#L22-L52) | Chains `[...requireAdmin, guard]` enforcing `PayoutRbacService.assertHasCapabilities(req.user.id, required)` |
| Payout RBAC & Dual Control | [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts#L6-L412) | `9` capabilities (`PAYOUT_*`), `4` roles, fail-closed DB lookup (even in staging/dev), explicit `deny` precedence, `assertNotSelfPayoutAction`, dual-control guards |
| PII Crypto Service | [payout-pii-crypto.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts#L30-L285) | Dependency-injected `AES-256-GCM` (`12B` random IV, `16B` auth tag), `partnerId:v${keyVersion}:${fieldName}` AAD, keyring map, independent `HMAC-SHA-256` |
| Validation & Error Codes | [partner-payout.schema.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/validators/partner-payout.schema.ts#L10-L123) | `PAYOUT_ERROR_CODES` (`16` codes), `PartnerPayoutDomainError`, `sendPayoutErrorResponse`, Zod schemas (`PAN`, `IFSC`, `BankAccount`, `UPI`, `GSTIN`, `UUID`, `IdempotencyKey`, `AuditReason`) |
| Safe Serialization & Logging | [payout-serializer.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/payout-serializer.ts#L10-L89), [redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts), [logger.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/logger.ts) | String-only paise serializer leaving [response.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts#L4-L9) untouched; `logger.*` runs `redactSensitiveData`/`sanitizeString`; `sendError` and `NotificationService` (`console.error` line 88) bypass `redactor.ts` |
| Audit & Notifications | [partner.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner.service.ts#L323-L361), [notification.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/notification.service.ts#L1-L120) | `PartnerService.recordAuditLog` inserts `public.audit_logs` (catches/logs warning on failure); `NotificationService` writes `public.notifications` + SMTP via `EmailService` |
| Structural DB Foundation | [0077_partner_payout_readiness_and_locking.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0077_partner_payout_readiness_and_locking.sql) | Applied once (`public._migrations = 36` rows); staging currently has `partners = 1` (`PTR_RAHUL_283`), `partner_payout_profiles = 0`, `partner_payouts = 0`, `financial_policy_registry = 0` |

---

## 3. Encryption & Environment Readiness (`BLOCKED`)

Read-only boolean/status check run directly against workspace `.env` / `backend/.env` and `validatePayoutPiiCryptoConfig()`:

| Check Item | Verified Status | Evidence |
|---|---|---|
| `PAYOUT_PII_ENCRYPTION_KEY` presence & validity | **`BLOCKED` (Missing)** | `present: false`, `len: 0` -> throws `503 PII_CRYPTO_NOT_CONFIGURED` (`"PAYOUT_PII_ENCRYPTION_KEY is not provisioned."`) |
| `PAYOUT_PII_HMAC_KEY` presence & validity | **`BLOCKED` (Missing)** | `present: false`, `len: 0` |
| Encryption vs HMAC key distinctness enforcement | **`PASSED` in code / `BLOCKED` in env** | [payout-pii-crypto.service.ts:101-123](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts#L101-L123) enforces `crypto.timingSafeEqual(primaryEncBuf, hmacBuf)` & each ring key != `hmacBuf` |
| Peer application secret reuse check | **`PASSED` for primary+HMAC / `PARTIAL` for ring** | [payout-pii-crypto.service.ts:129-145](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts#L129-L145) verifies `primaryEncBuf` and `hmacBuf` against `JWT_ACCESS_SECRET`, `JWT_REFRESH_PEPPER`, `APP_SESSION_SECRET`, `OTP_HMAC_SECRET`, `QUIZ_KEY_HMAC_SECRET`, `QUIZ_KEY_ENCRYPTION_SECRET`; **gap:** ring keys `V1..Vn` are not looped in that peer-secret check yet |
| Version & keyring consistency (`PAYOUT_PII_KEY_VERSION`) | **`PARTIAL` (`CODE GAP`)** | `PAYOUT_PII_KEY_VERSION = (unset)`, `PAYOUT_PII_VERSIONED_KEYS_COUNT = 0`; default parameter of `validatePayoutPiiCryptoConfig()` only reads `PAYOUT_PII_ENCRYPTION_KEY`, NOT `PAYOUT_PII_ENCRYPTION_KEY_V<n>` env vars into `encryptionKeyRing` — P2C.4B must construct keyring explicitly from `PAYOUT_PII_ENCRYPTION_KEY_V*` |
| Staging vs Production environment distinction | **`PARTIAL` (`NODE_ENV = development`)** | Staging `.env` connects to `oeqhtwianluoghquplkl.supabase.co` with `NODE_ENV=development`; [env.ts:104-154](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/config/env.ts#L104-L154) does not yet check `PAYOUT_PII_*` variables (`process.exit(1)` in prod) or verify distinct staging vs production key sets |

**Status:** Live KYC storage and decryption endpoints **MUST NOT** be enabled until out-of-band secrets provisioning completes cleanly in staging and production secrets managers. Zero placeholder secrets were created.

---

## 4. Financial RBAC Readiness

Inspected live staging PostgreSQL (`oeqhtwianluoghquplkl`) catalog & data via read-only SQL queries and live `PayoutRbacService.getUserAuthorizationContext(...)` execution:

### 4.1 Four-Dimensional RBAC Audit

| Readiness Dimension | Status | Verified Staging Facts |
|---|---|---|
| **1. Schema Readiness** | **`PASSED`** | Exact column parity confirmed: `admin_profiles` (`id, user_id, admin_level, department, designation, created_at, updated_at`), `roles` (`id, code, name, description, created_at, updated_at`), `user_roles` (`id, user_id, role_id, is_primary, created_at`), `permissions` (`id, code, name, resource, action, description, created_at`), `role_permissions` (`id, role_id, permission_id, created_at`), `user_permissions` (`id, user_id, permission_id, effect [USER-DEFINED effect_enum], expires_at, granted_by, created_at`). Matches [payout-rbac.service.ts:195-271](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts#L195-L271) 1:1. |
| **2. Role Readiness** | **`PARTIAL` (Code-only fallback; DB role rows absent)** | `public.roles` currently contains only `4` base rows: `admin` (`20` assignments), `aspirant` (`3`), `expert` (`23`), `student` (`19`). Dedicated `financial_reviewer`, `financial_approver`, `settlement_operator`, and `super_admin` rows do **NOT** exist in `public.roles` (`0` rows). `PayoutRbacService` still functions via `admin_profiles` (`admin_level`, `department`, `designation`). |
| **3. Permission Mapping Readiness** | **`NOT SEEDED IN DB` / `PASSED IN CODE`** | `public.permissions = 0`, `public.role_permissions = 0`, `public.user_permissions = 0`. In-code `ROLE_CAPABILITY_MATRIX` cleanly separates all `9` capabilities (`PAYOUT_READ`, `PAYOUT_RECONCILE`, `PAYOUT_KYC_VIEW`, `PAYOUT_KYC_REVEAL`, `PAYOUT_KYC_VERIFY`, `PAYOUT_REVIEW`, `PAYOUT_APPROVE`, `PAYOUT_SETTLE`, `PAYOUT_REVERSE`); `deny` precedence + `expires_at > now` logic is implemented and unit-tested. |
| **4. Staging Assignment Readiness** | **`PARTIAL` (`SuperAdmin` only)** | Staging `public.admin_profiles` has `1` row (`admin_level = 'super_admin'`, `department = 'Administration'`, `designation = 'System Administrator'`), which resolves `[super_admin]` -> all `9/9` capabilities on live staging DB. `PTR_RAHUL_283` Partner user (`user_roles = expert` + Partner) resolves `[]`; unknown UUID resolves `[]`; generic `admin` users (`20` `user_roles.code = 'admin'` without `admin_profiles` financial metadata or `user_permissions`) fail closed with `[]` (`403 INSUFFICIENT_PAYOUT_PERMISSION`). **Gap:** Zero staging users currently hold `financial_reviewer`, `financial_approver`, or `settlement_operator` mappings for realistic multi-operator UAT. |

### 4.2 Guard Detail Note
- In [admin-auth.middleware.ts:77-98](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/admin-auth.middleware.ts#L77-L98), generic `requireAdmin` allows `req.user.role === 'admin'` in non-production without a DB row, **whereas** `PayoutRbacService.getUserAuthorizationContext()` ALWAYS checks PostgreSQL (unless explicit unit-test mock override is enabled). Thus `requirePayoutCapability(...)` remains fail-closed even in staging/dev.
- Notice `requirePayoutCapability(...required)` ([payout-auth.middleware.ts:22](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/payout-auth.middleware.ts#L22)) enforces **logical AND** across `required`; pass single endpoint capabilities cleanly rather than combining mutually exclusive roles (`financial_approver` vs `settlement_operator`).

---

## 5. Payout Profile Schema Readiness (`partner_payout_profiles`)

Inspected directly in PostgreSQL (`pg_constraint`, `pg_indexes`, `pg_class`, `pg_policies`, `information_schema.role_table_grants`, `pg_trigger`) and [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L3888-L3920):

### 5.1 Complete Table Inventory (`24` Columns)

| Column Group | Verified Columns & Types | Constraints / Indexes |
|---|---|---|
| Identity & Relation | `id uuid PK DEFAULT gen_random_uuid()`, `partner_id uuid NOT NULL` | `uq_partner_payout_profiles_partner UNIQUE (partner_id)`, `uq_partner_payout_profiles_id_partner UNIQUE (id, partner_id)`, FK `partners(id) ON DELETE RESTRICT`, Composite parent to `partner_payouts(payout_profile_id, partner_id)` |
| Method & Common Header | `preferred_method varchar(32) DEFAULT 'bank_transfer'`, `account_holder_name varchar(150) NOT NULL`, `gstin varchar(15) NULL` | `chk_payout_profile_method CHECK (preferred_method IN ('bank_transfer', 'upi'))` |
| Bank Transfer Fields | `bank_name varchar(120) NULL`, `ifsc_code varchar(11) NULL`, `account_number_encrypted text NULL`, `account_number_last4 varchar(4) NULL`, `account_fingerprint_hash varchar(64) NULL` | `chk_payout_profile_ifsc_fmt CHECK (ifsc_code IS NULL OR ifsc_code ~ '^[A-Z]{4}0[A-Z0-9]{6}$')`, Partial `idx_payout_profiles_acct_hash WHERE account_fingerprint_hash IS NOT NULL` |
| UPI Fields | `upi_id_encrypted text NULL`, `upi_id_masked varchar(120) NULL` | *(No dedicated `upi_id_hash` column — see Nuance 1 below)* |
| PAN & Crypto Metadata | `pan_encrypted text NULL`, `pan_last4 varchar(4) NULL`, `pan_hash varchar(64) NULL`, `encryption_key_version int DEFAULT 1` | `idx_payout_profiles_pan_hash WHERE pan_hash IS NOT NULL`, `chk_payout_profile_key_ver CHECK (encryption_key_version >= 1)` |
| Verification & Lifecycle | `kyc_status varchar(32) DEFAULT 'unverified'`, `bank_verification_status varchar(32) DEFAULT 'unverified'`, `verification_provider_ref varchar(128) NULL`, `verified_at timestamptz(6) NULL`, `verified_by uuid NULL` (`FK users(id) ON DELETE SET NULL`), `rejection_reason text NULL`, `created_at timestamptz(6) DEFAULT now()`, `updated_at timestamptz(6) DEFAULT now()` | `chk_payout_profile_kyc_status IN ('unverified','pending_review','verified','rejected')`, `chk_payout_profile_bank_status IN ('unverified','pending','verified','failed')`, `chk_payout_profile_verified_ts (kyc_status <> 'verified' OR verified_at IS NOT NULL)`, Indexes `idx_payout_profiles_kyc_status`, `idx_payout_profiles_verified_by WHERE verified_by IS NOT NULL` |

### 5.2 RLS, Grants & Triggers

| Object | RLS | Policies Verified | Grants Verified | Triggers Verified |
|---|---|---|---|---|
| `public.partner_payout_profiles` | `true` (`relforcerowsecurity=false`) | `admins_all_payout_profiles` (`ALL` to `authenticated` via `is_admin()`) — **no Partner SELECT policy** | `authenticated`: `SELECT, INSERT, UPDATE`; `postgres` & `service_role`: `ALL`; `anon`/`PUBLIC`: none | **`0` triggers** (no `updated_at` auto-touch trigger) |
| `public.partner_payout_audit_logs` | `true` | `admins_all_payout_audit_logs` (`ALL` to `authenticated` via `is_admin()`) | `authenticated`: `SELECT, INSERT`; `postgres` & `service_role`: `ALL` | `trg_guard_partner_payout_audit_append_only` (`BEFORE DELETE OR UPDATE`) |
| `public.audit_logs` | `true` | `policy_audit_logs_select` (`SELECT` to `authenticated` via `is_admin()`) | `anon` & `authenticated` retain table grants (RLS blocks non-admin SELECT & all anon/auth writes); `postgres` & `service_role`: `ALL` | **`0` triggers** (not append-only guarded at DB level) |

### 5.3 Schema Contract Verdict & Critical Application Invariants (`NO MIGRATION REQUIRED`)
The current `0077` schema supports secure profile creation, update, masked retrieval, PAN/bank/UPI storage, and Admin verification **without a SQL migration**, provided P2C.4B enforces these exact invariants in transactional service code:
1. **Enum Value Alignment (`CHECK` safety):** `kyc_status` uses `'pending_review' | 'rejected'`, whereas `bank_verification_status` uses `'pending' | 'failed'` (never write `'pending_review'` or `'rejected'` into `bank_verification_status`, or PostgreSQL throws `23514`).
2. **Row-Level Key Version Consistency During Rotation:** Because `encryption_key_version` is a single column shared across `account_number_encrypted`, `upi_id_encrypted`, and `pan_encrypted`, any partial profile update while `currentKeyVersion > existingRow.encryption_key_version` MUST atomically decrypt unchanged sibling encrypted columns under the old key version and re-encrypt them under `currentKeyVersion` (updating their AAD `partnerId:v${keyVersion}:${fieldName}`) before updating `encryption_key_version`.
3. **Cross-Method Column Scrubbing:** Switching `preferred_method` between `'bank_transfer'` and `'upi'` MUST explicitly nullify inactive columns (`upi_id_encrypted`, `upi_id_masked` vs `bank_name`, `ifsc_code`, `account_number_encrypted`, `account_number_last4`). Because no `upi_id_hash` column exists, store domain-separated HMAC (`"BANK:" + ifsc + ":" + acct` vs `"UPI:" + vpa`) inside `account_fingerprint_hash` (`VARCHAR(64)`).
4. **Concurrency & Explicit Timestamp Updates:** `partner_payout_profiles` has `0` `BEFORE UPDATE` triggers and no `version` integer. All profile writes must acquire `L1` (`SELECT ... FROM public.partners WHERE id = $1 FOR UPDATE`) -> profile row `FOR UPDATE`, verify zero active rows in `partner_payouts WHERE partner_id = $1 AND status IN ('requested','pending','processing')`, and explicitly set `updated_at: new Date()`.
5. **Audit Trail Routing (`public.audit_logs`):** Because `partner_payout_audit_logs.payout_id` is `NOT NULL`, all P2C.4B profile/KYC/reveal audits MUST write inside the database transaction to `public.audit_logs` (`resource_type = 'partner_payout_profile'`, `resource_id = profile.id`) and **fail closed** (do NOT swallow errors as `PartnerService.recordAuditLog` does).
6. **Zero Raw Exposure:** Prisma queries MUST select explicit column lists for ordinary Partner/Admin GETs (never fetch `*_encrypted` or `*_hash` except inside write paths, collision-count checks, and `/reveal`), never return `account_number_encrypted`, `upi_id_encrypted`, `pan_encrypted`, `pan_hash`, or `account_fingerprint_hash` in JSON, and never echo raw user PII strings back in validation/DB error responses.

---

## 6. Proposed API Contract Matrix (P2C.4B Endpoints)

All DTO monetary amounts (if summary fields or thresholds are ever included) use [serializePayoutDto](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/payout-serializer.ts#L53-L89) (decimal strings, never global `BigInt.prototype.toJSON`). Rate limiting must be added prior to mounting (no global HTTP rate limiter exists in `backend/package.json`).

| # | Operation | Method & Route | Auth Middleware | Required Capability / Ownership | Self-Action Restriction | Audit Logging (`public.audit_logs`, fail-closed) | Zod Validation & Domain Guards | Rate Limit Target | Response Masking & Serialization |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Create payout profile** | `POST /api/partner/payout-profile` | `requirePartner` + CSRF check + RateLimit | Partner-only; `partnerId = req.partner.id` strictly (`req.body.partnerId` rejected/ignored); fails `409` if profile exists | N/A (self-service) | `PAYOUT_PROFILE_CREATED` (masked `after_data`, redacted PAN/acct/UPI) | `preferredMethod`, `accountHolderName`, `PanNumberSchema` (if supplied), `IfscCodeSchema` + `BankAccountNumberSchema` OR `UpiVpaSchema`, `GstinSchema` | Strict (e.g. `5 req / 15m / partner`) | Masked (`panMasked`, `accountNumberMasked`, `upiIdMasked`); zero `*_encrypted`/`*_hash` |
| 2 | **Retrieve masked payout profile** | `GET /api/partner/payout-profile` | `requirePartner` | Partner-only; `WHERE partner_id = req.partner.id` (`404 PAYOUT_PROFILE_NOT_FOUND` if absent) | N/A | Read-only (no PII decrypted) | Explicit Prisma `select` excluding `*_encrypted` & `*_hash` | Standard authenticated API limit | Masked only (`"XXXXXX" + pan_last4`, `"XXXX" + account_number_last4`, `upi_id_masked`) |
| 3 | **Update payout destination** | `PUT /api/partner/payout-profile` *(plus `PUT /bank-account`, `PUT /upi` per P2C.3)* | `requirePartner` + CSRF check + RateLimit | Partner-only; `partnerId = req.partner.id`; `L1` lock + reject `409 PAYOUT_IN_FLIGHT_PROFILE_LOCKED` if active payout exists | N/A | `PAYOUT_DESTINATION_UPDATED` (`before_data` & `after_data` strictly masked/redacted) | Method-matched validation; clears stale alternate method columns; resets `bank_verification_status='pending'` (and `kyc_status='pending_review'`), clears `verified_at`/`verified_by`, atomic key-version sync | Strict (e.g. `10 req / hour / partner`) | Masked response + `kycStatus`/`bankVerificationStatus` |
| 4 | **Submit KYC information** | `POST /api/partner/payout-profile/kyc` | `requirePartner` + CSRF check + RateLimit | Partner-only; `partnerId = req.partner.id`; blocks `409 PAYOUT_IN_FLIGHT_PROFILE_LOCKED` on active payout if PAN/KYC changes | N/A | `PAYOUT_KYC_SUBMITTED` (with `pan_last4` + masked `gstin`, zero raw PAN) | `PanNumberSchema`, `GstinSchema`; verifies PAN present when moving `kyc_status -> 'pending_review'`; atomic key-version sync | Strict (e.g. `5 req / 15m / partner`) | Returns masked PAN & `kycStatus = 'pending_review'` |
| 5 | **Retrieve KYC verification status** | `GET /api/partner/payout-profile/verification-status` | `requirePartner` | Partner-only; `WHERE partner_id = req.partner.id` | N/A | Read-only | Explicit non-PII `select` (`kyc_status`, `bank_verification_status`, `verified_at`, `rejection_reason`, `preferred_method`) | Standard authenticated API limit | Zero ciphertext/hashes; includes `rejectionReason` & readiness booleans |
| 6 | **Admin KYC review queue & detail** | `GET /api/admin/payout-profiles` & `GET /api/admin/payout-profiles/:partnerId` | `requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW)` | Capability `PAYOUT_KYC_VIEW`; `:partnerId` validated by `PayoutUuidSchema`; computes boolean duplicate-hash collision flag without exposing peer Partner PII | Queue/view allowed; self-ownership flagged (`isSelfPartner: true`) | Read-only (`detail` query excludes `*_encrypted` columns completely) | Query enum filters (`kycStatus`, `bankVerificationStatus`, bounded pagination `limit <= 100`) | Standard admin read limit | Masked destination + `panLast4`/`panMasked` + boolean `hasPanCollision`/`hasAccountCollision` |
| 7 | **Admin KYC verification / rejection** | `POST /api/admin/payout-profiles/:partnerId/verify` & `POST /api/admin/payout-profiles/:partnerId/reject` | `requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY)` + CSRF check + RateLimit | Capability `PAYOUT_KYC_VERIFY`; rejects generic admins (`403 INSUFFICIENT_PAYOUT_PERMISSION`) | **`MANDATORY`**: `PayoutRbacService.assertNotSelfPayoutAction(req.user.id, partner.user_id)` -> `403 SELF_ACTION_FORBIDDEN` | Mandatory atomic `PAYOUT_KYC_VERIFIED` or `PAYOUT_KYC_REJECTED` (with `reason`) | `/verify`: requires non-empty PAN & active destination ciphertext, updates `verified_at = NOW()`, `verified_by = req.user.id`, `kyc_status = 'verified'`, `bank_verification_status = 'verified'`. `/reject`: requires `AuditReasonSchema` (`5..500` chars), sets `kyc_status = 'rejected'`, `bank_verification_status = 'failed'`, `verified_at = null` | Strict admin mutation limit | Masked DTO only |
| 8 | **Authorized sensitive-data reveal** | `POST /api/admin/payout-profiles/:partnerId/reveal` | `requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_REVEAL)` + CSRF check + **Strict RateLimit** | Only `financial_approver` / `super_admin` (NEVER `financial_reviewer` or `settlement_operator` by default, NEVER generic `admin`) | **`MANDATORY`**: `assertNotSelfPayoutAction(req.user.id, partner.user_id)` | **Fail-closed BEFORE decryption**: inserts `PII_REVEALED` into `public.audit_logs` with `actor_user_id`, `reason`, requested fields, `ip_address`, `user_agent`; aborts if audit insert fails | `AuditReasonSchema` (`5..500` non-whitespace), bounded `fields` allowlist (`['pan', 'account_number', 'upi_id']`), `Cache-Control: no-store`, `Pragma: no-cache`, AAD decryption | Very strict (e.g. `10 req / 15m / admin`) | Returns decrypted plaintext ONLY in explicit `/reveal` response (`no-store`); zero request/response body logging |

---

## 7. Partner / Admin Authorization Matrix

| Operation | Guest / Anon | Non-Partner User | `paused` / `suspended` / `terminated` Partner *(Current Default)* | `active` Partner (Own Profile) | `active` Partner (Other Partner) | Generic `admin` | `financial_reviewer` | `financial_approver` | `settlement_operator` | `super_admin` | Admin Acting on Own Partner Account |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `POST / GET / PUT /api/partner/payout-profile*` & `/kyc` & `/verification-status` | `401` | `403` | **`403`** *(Fail-closed)* | **`ALLOW`** *(when crypto & RL active)* | **`403/404`** *(ignored `req.partner.id` override)* | `403` *(unless also active Partner)* | `403` | `403` | `403` | `403` | Partner self-service uses `/api/partner/*` only |
| `GET /api/admin/payout-profiles` & `/:partnerId` | `401` | `403` | `403` | `403` | `403` | **`403`** | **`ALLOW`** *(masked)* | **`ALLOW`** *(masked)* | **`403`** *(denied KYC view)* | **`ALLOW`** *(masked)* | Masked read allowed (`isSelfPartner` noted) |
| `POST /api/admin/payout-profiles/:partnerId/verify` & `/reject` | `401` | `403` | `403` | `403` | `403` | **`403`** | **`ALLOW`** | **`ALLOW`** | **`403`** | **`ALLOW`** | **`403 SELF_ACTION_FORBIDDEN`** |
| `POST /api/admin/payout-profiles/:partnerId/reveal` | `401` | `403` | `403` | `403` | `403` | **`403`** | **`403`** *(denied reveal)* | **`ALLOW`** *(audited)* | **`403`** | **`ALLOW`** *(audited)* | **`403 SELF_ACTION_FORBIDDEN`** |
| Any row via explicit `user_permissions (effect='deny')` | `401` | `403` | `403` | N/A | N/A | **`403`** | **`403`** | **`403`** | **`403`** | **`403`** | **`403`** |

---

## 8. KYC & Compliance Decision Dependencies (`BDR-01` – `BDR-10` & Paused Partner Policy)

Verified live staging count: `public.financial_policy_registry = 0` (`approved/active = 0`). **No BDR decision is approved.**

| Dependency | Approval Status | Blocks Profile Creation / Masked Read? | Blocks KYC Verification Workflow? | Blocks Payout Execution (`P2C.4C`)? | Concrete Impact on P2C.4B |
|---|---|---|---|---|---|
| **`PAYOUT_PII_*` Env Secrets** *(Technical Prereq)* | **Unprovisioned (`BLOCKED`)** | **YES** *(encrypt/HMAC cannot run)* | **YES** *(no encrypted profile to verify)* | **YES** | P2C.4B cannot activate live endpoints until provisioned |
| **`BDR-07`** *(PAN/Bank/UPI/GSTIN rules, threshold exemption vs mandatory KYC, penny-drop vs manual proof, tax/DPDP data retention period)* | **Unapproved** (`REQUIRES_LEGAL_REVIEW` / CA) | **Partial** *(encrypted storage + syntax validation can launch for staging once env secrets are set; **NO hard-delete/purge route** may be added pre-retention approval)* | **Partial** *(staging Admin manual review/verify can operate, but production compliance policy — mandatory PAN for all vs threshold exemption, name-match threshold, automated penny-drop API — cannot finalize)* | **YES** | Do not invent PAN exemption thresholds, verification SLAs, or retention/purge rules |
| **`BDR-09`** *(Manual Admin NEFT/UPI vs RazorpayX penny-drop & payout APIs)* | **Unapproved** (`PENDING_USER_DECISION`) | **NO** *(table stores encrypted destination & `verification_provider_ref NULL`)* | **Partial** *(manual verify works; penny-drop / fund-account validation gated by `BDR-09`)* | **YES** | Leave `verification_provider_ref` nullable until disbursement/penny-drop provider is chosen |
| **`BDR-06`** *(Sec. 194H TDS rates & 20% missing-PAN withholding)* | **Unapproved** (`REQUIRES_CA_REVIEW`) | **NO** | **Indirect** *(determines whether `pan_encrypted` is strictly mandatory on `/verify`)* | **YES** | P2C.4B `POST /kyc` requires valid PAN cleanly without assuming TDS rate math |
| **`BDR-10`** *(Remittance Advice vs GST Tax Invoice / RCM; optional `gstin` rules)* | **Unapproved** (`REQUIRES_CA_REVIEW`) | **NO** *(`gstin` column already nullable + validated via `GstinSchema`)* | **NO** *(unless GST registration certificate verification is later required)* | **YES** | Keep `gstin` optional in P2C.4B |
| **`BDR-01`–`BDR-05`, `BDR-08`** *(Ledger separation, GST base, hold days, min withdrawal, clawbacks, batch granularity)* | **Unapproved** | **NO** | **NO** | **YES** | Entire `POST /api/partner/payouts` flow stays deferred to `P2C.4C` |
| **Paused Partner Read-Only Policy** | **Unapproved** (`Option A` active: fail-closed `403`) | Keep `403` per [partner-auth.middleware.ts:108-112](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/partner-auth.middleware.ts#L108-L112) | N/A | Yes (`403`) | Do NOT weaken `verifyPartnerAuthorization`; any future `paused` historical `GET` access needs explicit approval + separate read-only middleware |

---

## 9. Security Threat Assessment (`13` Mandatory Vectors)

| # | Threat | Severity | Concrete Repository / DB Evidence | Recommended Mitigation |
|---|---|---|---|---|
| 1 | **IDOR & Partner Ownership Bypass** | **High** *(if unchecked)* | [partner-auth.middleware.ts:121](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/partner-auth.middleware.ts#L121) binds `req.partner.id`; P2C.4B routes have not been written yet | Always derive `partnerId` strictly from `req.partner.id`; reject/ignore client `partnerId`/`verified_by`/`kyc_status`; use strict `.zod()` `.strict()` schemas |
| 2 | **Unauthorized KYC Reveal** | **Critical** | `PayoutRbacService` restricts `PAYOUT_KYC_REVEAL` to `financial_approver` / `super_admin`; staging `admin_profiles` currently has only `super_admin` | Guard `POST /reveal` with `requirePayoutCapability(PAYOUT_KYC_REVEAL)`, assert `!self`, mandate `AuditReasonSchema`, write fail-closed `public.audit_logs` BEFORE decrypt, add `Cache-Control: no-store` |
| 3 | **Generic Admin Privilege Escalation** | **Critical** | Staging has `20` `user_roles.code = 'admin'` rows; [admin-auth.middleware.ts:77-98](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/admin-auth.middleware.ts#L77-L98) accepts session claims in non-prod; `partner_payout_profiles` RLS `admins_all_payout_profiles` uses broad `public.is_admin()` | Use `requirePayoutCapability(...)` on all admin payout routes (`PayoutRbacService` denies generic admins with `[]` even in dev/staging); revoke direct client reliance on `is_admin()` and tighten `partner_payout_profiles` grants/RLS later if frontend uses Supabase Auth |
| 4 | **Self-Approval & Self-Verification** | **High** | Partner can hold `admin` role in dual-role model; enforced in code via `PayoutRbacService.assertNotSelfPayoutAction` | Every `/verify`, `/reject`, `/reveal` controller MUST fetch `partners.user_id` and call `assertNotSelfPayoutAction(req.user.id, partner.user_id)` inside transaction |
| 5 | **Sensitive Data in Logs & Exceptions** | **High** | `logger.*` wraps `redactor.ts`, **HOWEVER**: [response.ts:33-64](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts#L33-L64) (`sendError`), [error.middleware.ts:13-20](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/error.middleware.ts#L13-L20) (drops `.code` & passes client 4xx messages unredacted), and [notification.service.ts:88](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/notification.service.ts#L88) (`console.error`) bypass `redactor.ts`; Zod errors could echo submitted inputs if custom messages are careless | Never reflect raw request fields (`pan`, `accountNumber`, `upiId`) in Zod/Error messages; preserve `PartnerPayoutDomainError` via `sendPayoutErrorResponse` (or update `errorHandler` safely); never log `req.body` or decrypted DTOs; verify no `console.log`/`console.error` in payout services |
| 6 | **Encryption Key Rotation Breakage** | **High** | **(a)** `validatePayoutPiiCryptoConfig()` default env loader omits `PAYOUT_PII_ENCRYPTION_KEY_V<n>` keyring env vars and skips `peerSecrets` checks on ring keys; **(b)** `partner_payout_profiles.encryption_key_version` is single-row while multiple encrypted fields exist (`account_number_encrypted`, `upi_id_encrypted`, `pan_encrypted`) | Build a singleton env keyring loader reading `PAYOUT_PII_ENCRYPTION_KEY_V*`, extend `peerSecrets` loop to all ring keys, and on partial profile writes under a bumped `keyVersion`, atomically re-encrypt unchanged sibling fields to the new `keyVersion` |
| 7 | **AAD Field / Partner Binding** | **High** | [payout-pii-crypto.service.ts:171-180](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts#L171-L180) binds `${partnerId}:v${keyVersion}:${fieldName}` | Always pass server-verified `partner.id`, row `encryption_key_version`, and canonical field literal (`"account_number"`, `"upi_id"`, `"pan"`); add integration tests for cross-partner and cross-field GCM tag rejection |
| 8 | **HMAC Lookup Integrity** | **Medium** | `partner_payout_profiles` has `pan_hash` and `account_fingerprint_hash`, no `upi_id_hash`; `computeLookupHmac` normalizes `.trim().toUpperCase()` | Require domain prefixes (`BANK:${ifsc}:${acct}` vs `UPI:${vpa}`) in `account_fingerprint_hash` so Bank and UPI values can never cross-collide; enforce `encryptionKey !== hmacKey` |
| 9 | **Duplicate Profile & Instrument Collision** | **Medium** | `uq_partner_payout_profiles_partner` prevents >1 profile per partner; `idx_payout_profiles_pan_hash` & `idx_payout_profiles_acct_hash` are non-unique btree indexes | Enforce `409` if `POST /payout-profile` hits `uq_partner_payout_profiles_partner`; surface non-disclosing fraud collision counts (`COUNT WHERE pan_hash = $1 AND partner_id <> $2`) only to Admin `PAYOUT_KYC_VIEW` queue (never expose Partner B details to Partner A) |
| 10 | **Concurrent Destination Updates** | **High** | `partner_payout_profiles` has no `version` column and `0` `updated_at` triggers; `POST /payouts` later snapshots destination | Wrap all profile writes in `prisma.$transaction`: `L1 partners FOR UPDATE` -> profile `FOR UPDATE` -> check `EXISTS active partner_payouts` (`409 PAYOUT_IN_FLIGHT_PROFILE_LOCKED`) -> set `updated_at = NOW()` explicitly |
| 11 | **Audit-Log Tampering & Omission** | **High** | `partner_payout_audit_logs` has `trg_guard_partner_payout_audit_append_only` **but** `payout_id NOT NULL` prevents logging KYC events there; `public.audit_logs` has **0 triggers**, and [partner.service.ts:358-360](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner.service.ts#L358-L360) swallows audit errors! | Write KYC/profile/reveal audits inside the same transaction to `public.audit_logs` **fail-closed** (`throw` if insert fails; never decrypt before audit insert succeeds). Plan an append-only `BEFORE UPDATE OR DELETE` trigger for `public.audit_logs` (or dedicated `partner_kyc_audit_logs`) in the next approved migration cycle |
| 12 | **Rate-Limit Bypass / Missing Middleware** | **High** | `backend/package.json` contains **zero** HTTP rate-limiter dependencies; global `app.ts` applies zero throttling | Implement fail-closed sliding-window rate limiting middleware before mounting `/payout-profile*` & `/admin/payout-profiles/*/reveal` (keyed by authenticated `userId` + IP cleanly) |
| 13 | **CSRF on Cookie-Authenticated Mutations** | **High** | [auth.middleware.ts:50-70](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/auth.middleware.ts#L50-L70) only validates `origin` inside `if (origin)` — if `Origin` and `Referer` are both absent on a cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE`, CSRF check passes silently! `corsMiddleware` also omits custom headers unless explicitly listed in `allowedHeaders` (`cors.middleware.ts:22`) and allows any origin when `NODE_ENV !== 'production'` | Harden cookie-authenticated mutating payout/KYC routes to **require** either a trusted `Origin` (`ORIGIN !== "null"`, fail closed if missing whenever Bearer auth wasn't used) or an anti-CSRF custom header (`X-Requested-With` / CSRF token) + update `corsMiddleware.allowedHeaders` before deployment |

---

## 10. Focused Test Plan for Phase P2C.4B

### 10.1 Baseline Check Status Verified Immediately Prior to This Audit

| Suite / Command | Classification | Latest Verified Result |
|---|---|---|
| `cd backend && npx tsc --noEmit -p tsconfig.json` | **`PASSED`** | Exited `0`, zero TypeScript errors *(verifies P2C.4A.1 foundation compiles)* |
| `npx tsx src/tests/partner-payout-security-foundation-p2c4a1.test.ts` | **`PASSED`** | `13 PASSED, 0 FAILED` (hermetic RBAC + real AES-256-GCM/HMAC using ephemeral test keys) |
| Read-only staging RBAC & env crypto check (`oeqhtwianluoghquplkl`) | **`PASSED`** | Live `SELECT` confirms `super_admin` -> `9/9`, Partner -> `0`, unknown -> `0`, `permissions = 0`, `PAYOUT_PII_* = false` (`503 PII_CRYPTO_NOT_CONFIGURED`) |
| `npx tsx src/tests/partner-payout-foundation-p2c2b.test.ts` | **`PASSED`** | `8 PASSED, 0 FAILED` (hermetic mocked ledger suite) |
| `npx tsx src/tests/payment-attribution-commission-phase14.test.ts` | **`PASSED`** | `15 PASSED, 0 FAILED` (hermetic mocked attribution suite) |
| `npx tsx src/tests/financial-maturation-refund-phase15.test.ts` | **`PASSED`** | `20 PASSED, 0 FAILED` (hermetic mocked maturation/refund suite) |
| Live KYC / Payout Profile HTTP Suites | **`NOT RUN`** | Endpoints do not exist yet (`P2C.4B` scope, currently `BLOCKED` by missing secrets) |

### 10.2 Minimum Required Test Matrix for P2C.4B Implementation

1. **Partner Ownership Isolation (IDOR):** Partner A creating/updating/reading with `partnerId: PartnerB.id` in body/query cannot touch or view Partner B's profile (`partner_id` derived exclusively from `req.partner.id`; Admin `404` behavior consistent for invalid/missing partner UUID).
2. **RBAC Allow / Deny Matrix:** Generic admin (`403`), Partner/Expert (`403`), `settlement_operator` (`403` on `/payout-profiles*`), `financial_reviewer` (`200` on list/verify/reject, `403` on `/reveal`), `financial_approver` (`200` on list/verify/reject/reveal), explicit expired vs active `user_permissions (effect='deny')` overrides role grants (`403`), and self-verify/self-reveal (`403 SELF_ACTION_FORBIDDEN`).
3. **Sensitive-Data Masking & Zero Secret/PII Logging:** Verify all Partner & Admin non-reveal DTOs exclude `*_encrypted`, `*_hash`, and raw PAN/account/UPI; intercept `logger` & error responses during negative tests to assert zero raw PII leaks.
4. **Encryption / Decryption & AAD Mismatch:** Verify roundtrip AES-256-GCM with ephemeral keys, cross-partner ciphertext swap fails GCM authentication, cross-field ciphertext swap (`pan` ciphertext placed in `account_number_encrypted`) fails GCM authentication, tampered auth tag fails.
5. **HMAC Lookup Integrity:** Verify normalized PAN (`lowercase` with spaces) produces identical `pan_hash`, distinct PANs produce distinct hashes, `"BANK:IFSC:ACCT"` vs `"UPI:VPA"` prefixes prevent cross-method hash collision, and `panHash`/`acctFingerprintHash` match duplicate-collision alerts without leaking Partner B PII.
6. **Key Rotation Compatibility:** Encrypt profile at `v1`, configure `v2` primary + `v1` in `encryptionKeyRing`, verify existing `v1` decrypts, and verify partial update re-encrypts unchanged sibling columns atomically under `v2` so zero mixed-version row corruption occurs.
7. **Profile Update & Re-Verification Concurrency:** Concurrent `PUT /bank-account` vs `PUT /upi` serializes via `L1` + row lock with clean final method state (`inactive` columns nullified); `PUT` while an active payout exists (`requested`/`pending`/`processing`) returns `409 PAYOUT_IN_FLIGHT_PROFILE_LOCKED`; verified edit resets `kyc_status = 'pending_review'` & `bank_verification_status = 'pending'`.
8. **Fail-Closed Audit Event Creation:** Verify `PROFILE_CREATED`, `DESTINATION_UPDATED`, `KYC_SUBMITTED`, `KYC_VERIFIED`, `KYC_REJECTED`, and `PII_REVEALED` write synchronously to `public.audit_logs` with `reason`, redacted payloads, IP/UA; simulate DB failure on audit insert during `/reveal` and prove decryption is aborted (`zero` plaintext returned).
9. **Unauthorized Admin Reveal & Rate Limiting:** Verify non-approver or generic admin gets `403`, missing/short `reason` gets `400`, missing `Cache-Control: no-store` is prevented, and exceeding reveal rate threshold returns `429 RATE_LIMIT_EXCEEDED`.
10. **Paused / Suspended / Terminated Partner Behavior:** Confirm `paused`, `suspended`, and `terminated` Partners receive `403` across all `/api/partner/payout-profile*` routes under unchanged `verifyPartnerAuthorization`.
11. **CSRF Protection Verification:** Verify cookie-authenticated `POST`/`PUT` KYC/profile requests with `Origin: https://evil.example` OR omitted `Origin` + `Referer` are rejected (`403`).

---

## 11. Blockers and Required External Actions

1. **`[ENV BLOCKER]` Provision `PAYOUT_PII_ENCRYPTION_KEY` & `PAYOUT_PII_HMAC_KEY`:** Generate cryptographically strong, distinct 32-byte (64-hex) secrets out-of-band separately for staging and production (`PAYOUT_PII_ENCRYPTION_KEY`, `PAYOUT_PII_HMAC_KEY`, `PAYOUT_PII_KEY_VERSION=1`); never commit `.env` placeholders.
2. **`[RBAC OPS PREREQUISITE]` Provision Financial Operator Roles / Staging Test Accounts:** Keep `public.permissions` fail-closed in production and seed/assign explicit `financial_reviewer`, `financial_approver`, and `settlement_operator` mappings (or `roles`/`permissions` rows) only via an approved administrative seeding step before multi-operator staging UAT.
3. **`[COMPLIANCE PREREQUISITE]` CA / Legal Sign-Off on `BDR-07`:** Approve KYC scope, threshold vs mandatory PAN rules, automated penny-drop vs manual proof rules, and statutory retention/deletion policy before activating production KYC or implementing any PII deletion/purge workflow.
4. **`[SECURITY PREREQUISITE — PRE-P2C.4B CODE HARDENING]` Address 5 Security Findings First:**
   - Wire `PAYOUT_PII_ENCRYPTION_KEY_V<n>` keyring env loader + check ring keys against `peerSecrets` in `payout-pii-crypto.service.ts`.
   - Fix `auth.middleware.ts` fail-closed missing-`Origin`/`Referer` CSRF gap for cookie-authenticated mutations (especially on payout/KYC routers) + verify `corsMiddleware` `allowedHeaders`.
   - Implement reusable server-side rate-limiting middleware for `/payout-profile*`, `/kyc`, `/verify`, `/reject`, `/reveal`.
   - Harden `sendError` / `errorHandler` / validation errors so `PartnerPayoutDomainError.code` isn't stripped by `errorHandler` and PII cannot leak in error/log paths.

---

## 12. Exact Recommended Implementation Sequence

1. **Gate 1 — Secret Provisioning & Decisions (External):** Provision distinct `PAYOUT_PII_ENCRYPTION_KEY` & `PAYOUT_PII_HMAC_KEY` in staging; confirm whether paused Partners remain blocked (`Option A`) and obtain `BDR-07` compliance sign-off (or explicitly restrict initial P2C.4B rollout to staging manual KYC only).
2. **Gate 2 — Pre-P2C.4B Security Hardening (P2C.4A.2 / Prep PR):** Add env keyring loader + ring peer-secret check to `PayoutPiiCryptoService`, add fail-closed rate limiter + CSRF missing-origin hardening on mutating financial routes, and preserve error codes cleanly in `errorHandler`. *(Optional separate migration: add append-only trigger to `public.audit_logs` or create immutable `partner_kyc_audit_logs` if audit immutability is mandated before go-live.)*
3. **Gate 3 — Phase P2C.4B (Partner Payout Profile & KYC APIs):** Implement `PartnerPayoutProfileService`, `PartnerPayoutProfileController`, `AdminPayoutProfileController`, routes mounted onto `partnerRouter` (`/payout-profile*`) and `adminPayoutRouter` (`/api/admin/payout-profiles*`), fail-closed `public.audit_logs` writes, atomic sibling re-encryption on version bumps, and the 11-category automated test suite.
4. **Gate 4 — Phase P2C.4C (Policy-Gated Withdrawal & Settlement):** Strictly blocked until `BDR-01`–`BDR-10` approvals and `financial_policy_registry` activation (`POST /api/partner/payouts`, `/admin/payouts/*`, `IPayoutProvider`, `express.raw` webhook route, notifications, and `pdf-lib` Remittance Advice).

---

## 13. Final Verdict

**Verdict: `READY WITH BLOCKING DEPENDENCIES`**

The database foundation (`0077_partner_payout_readiness_and_locking.sql`), Prisma parity, Zod validation layer, fail-closed `PayoutRbacService`, separation-of-duties guards, DTO paise serializer, hardened redactor, and AES-256-GCM + AAD + HMAC crypto module are verified and ready to support P2C.4B **without further structural profile schema changes**. Live implementation and activation of Phase P2C.4B **MUST NOT proceed** until `PAYOUT_PII_ENCRYPTION_KEY` and `PAYOUT_PII_HMAC_KEY` are provisioned out-of-band, the identified pre-P2C.4B security hardening items (keyring env loading, rate limiting, fail-closed cookie CSRF missing-origin guard) are queued first, and the P2C.4B authorization/audit scope is explicitly approved.
