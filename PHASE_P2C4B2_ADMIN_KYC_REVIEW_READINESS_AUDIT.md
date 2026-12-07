# PHASE P2C.4B.2 — ADMIN PARTNER PAYOUT KYC REVIEW READINESS AUDIT
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Audit Mode:** Strictly **READ-ONLY** *(Zero Admin KYC APIs, reveal routes, RBAC seeds, SQL migrations, Prisma edits, RLS edits, or staging/production DB writes performed)*  
**Target Staging Project:** `oeqhtwianluoghquplkl` (`oeqhtwianluoghquplkl.supabase.co`)  
**Audit Timestamp:** `2026-12-05T12:20:00+05:30` (local IST)  
**Classification Legend:** `PASSED` | `FAILED` | `BLOCKED` | `NOT VERIFIED`  
**Final Audit Verdict:** **`BLOCKED`** *(Implementation of P2C.4B.2 Admin KYC Review/Verify/Reveal APIs has critical RBAC/audit-immutability/BDR-07 & review-model readiness gaps requiring resolution or explicit scoping before implementation)*

---

## 1. Executive Summary

A read-only source-code, cryptographic, RBAC, PostgreSQL schema, audit-compliance, and business-dependency audit was performed for **Phase P2C.4B.2 (Admin Partner Payout KYC Review, Verification, Rejection & Sensitive PII Reveal APIs)** following completion of P2C.4B.1.

### Key Conclusions
1. **P2C.4B.1 & Security Baseline (`PASSED`):** Partner self-service endpoints (`POST`/`GET`/`PUT /api/partner/payout-profile`, `GET /api/partner/payout-profile/verification-status`), AES-256-GCM + AAD encryption (`PayoutPiiCryptoService.fromEnv()`, `v1` provisioned in local staging `backend/.env`), domain-separated HMAC hashing, `requireFinancialCsrf`, `PostgresApiRateLimitStore`, explicit-select masked DTOs, and fail-closed `public.audit_logs` transactional writes are implemented and unit-verified (`8/8` P2C.4B.1 tests + `90/90` regressions).
2. **Admin RBAC Engine Implemented (`PASSED`), But Staging Permission Assignments Insufficient (`BLOCKED` for Multi-Operator Separation):** All `9` `PAYOUT_*` capabilities and `requirePayoutCapability` fail-closed middleware exist in code; generic Admins (`20` staging `roles.code = 'admin'` users) receive `0` capabilities. However, staging `public.permissions = 0`, `role_permissions = 0`, `user_permissions = 0`, and `admin_profiles` contains only `1` `super_admin` (`0` dedicated `financial_reviewer` or `financial_approver` users), plus `PayoutRbacService` currently enforces reviewer-vs-settlement dual control but lacks a reviewer-vs-approver helper for KYC/payout two-stage review.
3. **Database Schema & Audit Limitations (`NOT VERIFIED` live DML / Schema Gaps Identified):** `partner_payout_profiles` supports single-step `verified_by` / `verified_at` and separate `kyc_status` vs `bank_verification_status` CHECKs, **but lacks dedicated `reviewed_by`, `reviewed_at`, `bank_verified_by`, `bank_verified_at`, `submitted_at`, and `rejected_at` columns**, and `public.audit_logs` has **zero append-only immutability triggers** in staging (`auditTriggers = []`).
4. **Live Staging Concurrency & BDR Dependencies (`NOT VERIFIED` / `BLOCKED`):** Live multi-connection staging PostgreSQL concurrency testing was not run in P2C.4B.1 (`NOT VERIFIED`), and `financial_policy_registry = 0` (`BDR-07` KYC/retention rules & `BDR-01`–`BDR-10` all unapproved).

---

## 2. Actual Source-Code Inspection Findings

| Component | Inspected File | Finding | Classification |
|---|---|---|---|
| Partner Profile Service | [partner-payout-profile.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner-payout-profile.service.ts) | Uses `PayoutPiiCryptoService.fromEnv()`, `L1 partners FOR UPDATE -> profile FOR UPDATE -> active payouts check`, resets `bank_verification_status = 'pending'` and `kyc_status = 'pending_review'` on sensitive edits, atomically re-encrypts sibling ciphertexts on version bump, writes `public.audit_logs` inside `prisma.$transaction` fail-closed | **`PASSED`** |
| Partner Profile Controller & Routes | [partner-payout-profile.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/partner-payout-profile.controller.ts), [partner.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/partner.routes.ts) | Mounts strictly 4 endpoints under `requirePartner` (inactive `paused`/`suspended`/`terminated` -> `403`), `requireFinancialCsrf` on POST/PUT, `PostgresApiRateLimitStore` (`5/15m` create, `10/1h` update, `60/1m` read); `.strict()` schemas in [partner-payout.schema.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/validators/partner-payout.schema.ts) reject extra fields and never echo raw PII | **`PASSED`** |
| Payout PII Crypto Service | [payout-pii-crypto.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts) | `fromEnv()` loads `PAYOUT_PII_KEY_VERSION`, `_V1..Vn`, `PAYOUT_PII_HMAC_KEY`, enforces `timingSafeEqual` separation against HMAC/peer/version reuse, AES-256-GCM + `partnerId:v${ver}:${fieldName}` AAD | **`PASSED`** |
| Payout RBAC & Guard Middleware | [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts), [payout-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/payout-auth.middleware.ts) | Resolves `admin_profiles` + `user_roles.roles.role_permissions` + `user_permissions` (`deny` precedence); `assertNotSelfPayoutAction` blocks self-action (`403`); lacks explicit reviewer!=approver check for two-step review and has zero controller callers yet (`0` Admin KYC routes exist) | **`PASSED`** *(for base capabilities)* / **`FAILED`** *(no reviewer!=approver guard)* |
| Admin Base Auth | [admin-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/admin-auth.middleware.ts#L77-L98) | Allows `req.user.role === 'admin'` fallback in non-production without DB row, whereas `PayoutRbacService` **always** queries DB even in non-production (`requirePayoutCapability` overrides generic permissiveness cleanly) | **`PASSED`** *(with `requirePayoutCapability`)* |
| Legacy Partner Bank Field | [admin-partner.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin-partner.controller.ts#L79), [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L3838) | `public.partners.bank_account_details` (`Json`) still exists from Migration `0063`; P2C.4B Admin KYC endpoints must ignore/never surface unencrypted `partners.bank_account_details` | **`PASSED`** *(awareness check)* |
| Error & Log Sanitization | [error.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/error.middleware.ts), [response.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts), [redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts) | Preserves `PartnerPayoutDomainError.code`, scrubs ciphertexts, PAN, GSTIN, inline PII keys, Bearer/JWT/DB strings from `4xx`/`5xx` responses and logs | **`PASSED`** |
| Live Staging Rate Limiter (`PostgresApiRateLimitStore`) | [rate-limit.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/rate-limit.middleware.ts) | Mocked SQL check verified; real multi-connection concurrency against staging `public.api_rate_limits` has not been run | **`NOT VERIFIED`** |

---

## 3. Existing RBAC Capability Matrix ([payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts#L6-L74))

All `9` capabilities below are implemented in `PAYOUT_CAPABILITIES` (`assertHasCapabilities` checks logical AND across required capabilities):

| Capability | Implemented | `Generic Admin` | `Partner / Expert` | `financial_reviewer` | `financial_approver` | `settlement_operator` | `super_admin` | Explicit `user_permissions (effect='deny')` |
|---|---|---|---|---|---|---|---|---|
| `PAYOUT_READ` | **`PASSED`** | DENY (`403`) | DENY (`403`) | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** | **DENY (Precedence)** |
| `PAYOUT_RECONCILE` | **`PASSED`** | DENY (`403`) | DENY (`403`) | **ALLOW** | **ALLOW** | DENY (`403`) | **ALLOW** | **DENY (Precedence)** |
| `PAYOUT_KYC_VIEW` | **`PASSED`** | DENY (`403`) | DENY (`403`) | **ALLOW** | **ALLOW** | DENY (`403`) | **ALLOW** | **DENY (Precedence)** |
| `PAYOUT_KYC_REVEAL` | **`PASSED`** | DENY (`403`) | DENY (`403`) | DENY (`403`) | **ALLOW** | DENY (`403`) | **ALLOW** | **DENY (Precedence)** |
| `PAYOUT_KYC_VERIFY` | **`PASSED`** | DENY (`403`) | DENY (`403`) | **ALLOW** | **ALLOW** | DENY (`403`) | **ALLOW** | **DENY (Precedence)** |
| `PAYOUT_REVIEW` | **`PASSED`** | DENY (`403`) | DENY (`403`) | **ALLOW** | **ALLOW** | DENY (`403`) | **ALLOW** | **DENY (Precedence)** |
| `PAYOUT_APPROVE` | **`PASSED`** | DENY (`403`) | DENY (`403`) | DENY (`403`) | **ALLOW** | DENY (`403`) | **ALLOW** | **DENY (Precedence)** |
| `PAYOUT_SETTLE` | **`PASSED`** | DENY (`403`) | DENY (`403`) | DENY (`403`) | DENY (`403`) | **ALLOW** | **ALLOW** | **DENY (Precedence)** |
| `PAYOUT_REVERSE` | **`PASSED`** | DENY (`403`) | DENY (`403`) | DENY (`403`) | **ALLOW** | DENY (`403`) | **ALLOW** | **DENY (Precedence)** |

### Separation-of-Duties Rules Verification
- **Self-Review / Self-Verify Prevention:** `PayoutRbacService.assertNotSelfPayoutAction(actorUserId, partnerUserId)` rejects self-action or missing ownership IDs (`403 SELF_ACTION_FORBIDDEN`) — **`PASSED`** *(must be called explicitly inside every Admin KYC verify/reject/reveal handler after fetching `partners.user_id`)*.
- **Reviewer vs Approver Separation:** **`FAILED`** *(Code Gap)* — `PayoutRbacService` enforces `reviewedBy !== settler` and `approvedBy !== settler` (`assertSeparationOfDutiesForSettlement`) plus two-actor reversal (`assertDualControlApproval`), **but** does NOT block the same `financial_approver` or `super_admin` from acting as both reviewer (`PAYOUT_KYC_VIEW`/`PAYOUT_REVIEW`) and final verifier/approver (`PAYOUT_KYC_VERIFY`/`PAYOUT_APPROVE`).
- **SuperAdmin Behavior:** **`PASSED`** for self-action ban and dual-control checks; **`BLOCKED` / Governance Note:** `super_admin` holds all `9` capabilities simultaneously (can view, reveal, and verify distinct Partners single-handedly unless explicit separation rules restrict single-actor verify+reveal or permissions are scoped).

---

## 4. Current Staging Permission & Role Readiness (`oeqhtwianluoghquplkl`)

Verified strictly via read-only PostgreSQL queries against staging (`2026-12-05T12:18 IST`):

| Check Item | Observed Staging State | Classification |
|---|---|---|
| Schema Tables (`admin_profiles`, `roles`, `user_roles`, `permissions`, `role_permissions`, `user_permissions`) | All 6 tables present with exact column parity | **`PASSED`** |
| Base `public.roles` Rows | `admin` (`20` users), `aspirant` (`3`), `expert` (`23`), `student` (`19`) — **0 rows** for `financial_reviewer`, `financial_approver`, `settlement_operator`, `super_admin` | **`FAILED`** *(role rows absent; relies on `admin_profiles` fallback)* |
| `public.permissions` Row Count | `0` rows (`role_permissions = 0`, `user_permissions = 0`) | **`FAILED`** *(unseeded)* |
| `public.admin_profiles` Row Count | `1` row (`admin_level = 'super_admin'`, `department = 'Administration'`, `designation = 'System Administrator'`) — **0** `financial_reviewer` or `financial_approver` rows | **`BLOCKED`** *(single `super_admin` only; multi-operator separation-of-duties UAT cannot run without operator assignments)* |
| Generic Admin Default Denial | `20` `roles.code = 'admin'` users without `admin_profiles` finance role or `user_permissions` resolve `[]` | **`PASSED`** |
| Staging Data Counts | `partners = 1`, `partner_payout_profiles = 0`, `financial_policy_registry = 0`, `audit_logs (partner_payout_profile) = 0` | **`PASSED`** *(baseline clean)* |

---

## 5. Proposed Admin API Contracts (Design Blueprint Only)

All Admin routes mount under `/api/admin/payout-profiles` (guarded by `requireAdmin` + `requirePayoutCapability(...)`, `requireFinancialCsrf` on `POST` mutations, `PostgresApiRateLimitStore`, and `serializePayoutDto`). **None of these routes are implemented yet.**

### 5.1 `GET /api/admin/payout-profiles` (KYC Review Queue)
- **Capability:** `PAYOUT_KYC_VIEW` (`requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW)`)
- **Validation (Query):** Strict Zod schema: `kycStatus` optional (`unverified | pending_review | verified | rejected`), `bankVerificationStatus` optional (`unverified | pending | verified | failed`), `preferredMethod` optional (`bank_transfer | upi`), `page` (`int >= 1`, default `1`), `limit` (`int 1..100`, default `20`).
- **Transaction / Locking:** Read-only snapshot (`SELECT`, no row lock). Explicit column projection joining `partner_payout_profiles` + `partners` (`id, partner_code, display_name, contact_email, status`). **NEVER** select `*_encrypted`, `*_hash`, `encryption_key_version`, or `partners.bank_account_details`.
- **Safe Response DTO:** `{ items: [{ profileId, partnerId, partnerCode, displayName, partnerStatus, preferredMethod, accountHolderName, bankName, ifscCode, accountNumberLast4, accountNumberMasked, upiIdMasked, panLast4, panMasked, gstin, kycStatus, bankVerificationStatus, verifiedAt, verifiedBy, rejectionReason, createdAt, updatedAt }], pagination: { page, limit, total } }`.
- **Errors:** `400 VALIDATION_ERROR`, `401`, `403 INSUFFICIENT_PAYOUT_PERMISSION`, `429 RATE_LIMIT_EXCEEDED`.

### 5.2 `GET /api/admin/payout-profiles/:partnerId` (Profile Review Detail)
- **Capability:** `PAYOUT_KYC_VIEW`
- **Validation:** `:partnerId` validated strictly by `PayoutUuidSchema`; ignore client body/query ownership params.
- **Behavior:** Reads masked profile + `partners` metadata (`user_id` compared to `req.user.id` for `isSelfPartner: boolean` indicator), plus non-disclosing boolean/count duplicate-instrument collision flags (`SELECT COUNT(*)::int FROM partner_payout_profiles WHERE pan_hash = $1 AND partner_id <> $2`, and same for `account_fingerprint_hash`) **without revealing peer Partner IDs or hashes**. Optionally emits `PAYOUT_KYC_REVIEW_OPENED` audit log (`public.audit_logs`) on explicit review-open action.
- **Errors:** `400 VALIDATION_ERROR`, `403 INSUFFICIENT_PAYOUT_PERMISSION`, `404 PAYOUT_PROFILE_NOT_FOUND`.

### 5.3 `POST /api/admin/payout-profiles/:partnerId/verify` (KYC / Bank Verification)
- **Capability:** `PAYOUT_KYC_VERIFY`
- **Security Guards:** `requireFinancialCsrf` + `PostgresApiRateLimitStore` (`admin_payout_kyc_verify`, e.g. `20 req / 15m` per user+IP) + mandatory `PayoutRbacService.assertNotSelfPayoutAction(req.user.id, partner.user_id)`.
- **Validation (Body `.strict()`):** `{ verificationScope: "kyc" | "bank_destination", verificationProviderRef?: string (<=128), notes?: BoundedNotesSchema }` *(MUST NOT auto-mark `bank_verification_status = 'verified'` when `verificationScope === "kyc"`!)*.
- **Transaction & Lock Order:**
  1. `L1`: `SELECT id, user_id, status FROM public.partners WHERE id = $1::uuid FOR UPDATE` (`404` if missing; assert `!self`; reject `403 PARTNER_INACTIVE` if `terminated` / configurable status policy).
  2. `Profile`: `SELECT id, partner_id, preferred_method, pan_encrypted, account_number_encrypted, upi_id_encrypted, kyc_status, bank_verification_status, verified_at, verified_by FROM public.partner_payout_profiles WHERE partner_id = $1::uuid FOR UPDATE` (`404 PAYOUT_PROFILE_NOT_FOUND` if missing).
- **State Rules:**
  - If `verificationScope === "kyc"`: requires `kyc_status === 'pending_review'` (`409 INVALID_PAYOUT_TRANSITION` if already `'verified'`, `'unverified'`, or `'rejected'`) AND `pan_encrypted !== null` (`422 KYC_NOT_VERIFIED` if no encrypted PAN present). Sets `kyc_status = 'verified'`, `verified_at = NOW()`, `verified_by = req.user.id`, `rejection_reason = null`, `updated_at = NOW()`. **Leaves `bank_verification_status` unchanged.**
  - If `verificationScope === "bank_destination"`: requires `bank_verification_status === 'pending'` (`409 INVALID_PAYOUT_TRANSITION` otherwise) AND non-null active destination ciphertext. Sets `bank_verification_status = 'verified'`, optional `verification_provider_ref`, `updated_at = NOW()` *(see Section 9 schema gap on separate `bank_verified_by`/`bank_verified_at`)*.
- **Audit Event:** Atomic `tx.audit_logs.create` (`action: "PAYOUT_KYC_VERIFIED"`, `resource_type: "partner_payout_profile"`, `resource_id: profile.id`, masked `before_data`/`after_data`, `reason`/scope, IP, UA) — fail closed on error.
- **Idempotency:** Concurrent duplicate POSTs serialize via `FOR UPDATE`; first transitions out of `'pending_review'`/`'pending'`, second sees post-lock non-pending status and rejects cleanly with `409 INVALID_PAYOUT_TRANSITION` (zero double-verify).

### 5.4 `POST /api/admin/payout-profiles/:partnerId/reject` (KYC / Destination Rejection)
- **Capability:** `PAYOUT_KYC_VERIFY`
- **Security Guards:** `requireFinancialCsrf` + `PostgresApiRateLimitStore` + `assertNotSelfPayoutAction(req.user.id, partner.user_id)`.
- **Validation (Body `.strict()`):** `{ rejectionScope: "kyc" | "bank_destination" | "both", reason: AuditReasonSchema }` (`5..500` chars mandatory; never echoes PII).
- **Transaction & Lock Order:** `L1 partners FOR UPDATE` -> `partner_payout_profiles FOR UPDATE` -> optionally check active payouts in `requested | pending | processing` (`409 PAYOUT_IN_FLIGHT_PROFILE_LOCKED` if modifying a previously verified profile during an active payout, or force payout rejection per settlement workflow).
- **State Rules:**
  - Allowed strictly from `'pending_review'` (for KYC) / `'pending'` (for bank) (or `'verified'` only if re-rejection during fraud hold is explicitly authorized).
  - Sets `kyc_status = 'rejected'` (when scope includes KYC), `bank_verification_status = 'failed'` (when scope includes bank_destination — NEVER `'rejected'`, respecting `chk_payout_profile_bank_status`), clears `verified_at = null`, `verified_by = null`, sets `rejection_reason = reason`, `updated_at = NOW()`.
- **Audit Event:** Atomic `tx.audit_logs.create` (`action: "PAYOUT_KYC_REJECTED"`, masked `before_data`/`after_data`, `reason`, IP, UA) fail closed.

---

## 6. KYC State-Transition Matrix (Strictly Existing `0077` Statuses)

### 6.1 `kyc_status` (`unverified | pending_review | verified | rejected`)

| Current `kyc_status` | Trigger / Actor | Next `kyc_status` | Side Effects / Constraints | Allowed? |
|---|---|---|---|---|
| `NULL` | Partner `POST /payout-profile` (no PAN) | `unverified` | Created in P2C.4B.1 | **ALLOW** (`PASSED` in P2C.4B.1) |
| `NULL` | Partner `POST /payout-profile` (with PAN) | `pending_review` | Encrypted PAN + `pan_hash` stored | **ALLOW** (`PASSED` in P2C.4B.1) |
| `unverified` | Partner `PUT /payout-profile` adds PAN | `pending_review` | Clears old rejection | **ALLOW** (`PASSED` in P2C.4B.1) |
| `unverified` | Admin `POST /verify` (`kyc`) | *(blocked)* | Missing PAN / not submitted (`422` / `409`) | **DENY** |
| `pending_review` | Admin `POST /verify` (`kyc`) | `verified` | Requires non-null `pan_encrypted`, `!self`, sets `verified_at` & `verified_by` (`chk_payout_profile_verified_ts`); **does NOT set `bank_verification_status`** | **ALLOW** (`PROPOSED P2C.4B.2`) |
| `pending_review` | Admin `POST /reject` (`kyc`/`both`) | `rejected` | Requires `reason` (`5..500` chars), `!self`, clears `verified_at`/`verified_by` | **ALLOW** (`PROPOSED P2C.4B.2`) |
| `rejected` | Partner `PUT /payout-profile` updates PAN/KYC | `pending_review` | Resets review state (`PASSED` in P2C.4B.1) | **ALLOW** |
| `rejected` | Admin `POST /verify` directly | *(blocked)* | Partner must resubmit corrected info (`409`) | **DENY** |
| `verified` | Partner `PUT /payout-profile` edits PAN/dest | `pending_review` | Blocked if active payout exists (`409`); clears `verified_at`/`verified_by` | **ALLOW** (`PASSED` in P2C.4B.1) |
| `verified` | Admin `POST /verify` again | *(blocked)* | Duplicate verification returns `409 INVALID_PAYOUT_TRANSITION` | **DENY** |

### 6.2 `bank_verification_status` (`unverified | pending | verified | failed`)
- **Independent Lifecycle:** Partner destination write sets `bank_verification_status = 'pending'`; Admin/provider destination verification transitions `'pending' -> 'verified'` or `'pending' -> 'failed'` (NEVER `'pending_review'` or `'rejected'`). Destination edit by Partner resets `'verified'`/`'failed'` -> `'pending'`.

---

## 7. Sensitive PII Reveal Security Blueprint (`POST /api/admin/payout-profiles/:partnerId/reveal`)

1. **Dedicated Capability (`PASSED` in RBAC):** Guarded strictly by `requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_REVEAL)` (only `financial_approver` or `super_admin`; `financial_reviewer` & `settlement_operator` & generic `admin` get `403`).
2. **Self-Action & Ownership Isolation:** Validates `:partnerId` (`PayoutUuidSchema`); loads `partners` + `partner_payout_profiles`; enforces `assertNotSelfPayoutAction(req.user.id, partner.user_id)` (`403 SELF_ACTION_FORBIDDEN`) **before** any decryption.
3. **Request Validation & Purpose Capture:** Strict body `{ fields: z.array(z.enum(["pan", "account_number", "upi_id"])).min(1).max(3), reason: AuditReasonSchema }` (policy requirement governed by `BDR-07`).
4. **CSRF & Strict Rate Limiting:** Enforces `requireFinancialCsrf` + dedicated `PostgresApiRateLimitStore` limiter (`namespace: "admin_payout_kyc_reveal"`, e.g. `10 req / 15m` per admin+IP, fail closed `429 RATE_LIMIT_EXCEEDED`).
5. **Audit-Before-Decrypt Transaction Rule (Fail-Closed):** Inside `prisma.$transaction`:
   - Lock `partners` (`L1`) and `partner_payout_profiles` (`FOR UPDATE`).
   - Initialize `PayoutPiiCryptoService.fromEnv()` (`503 PII_CRYPTO_NOT_CONFIGURED` if invalid).
   - **Step A:** Execute `await tx.audit_logs.create({ action: "PAYOUT_PII_REVEALED", resource_type: "partner_payout_profile", resource_id: profile.id, reason: parsed.reason, after_data: { partnerId, fieldsRequested }, actor_user_id: req.user.id, actor_role: primaryRole, ip_address, user_agent })`. **If audit insert fails, abort and roll back before decrypting or returning anything.**
   - **Step B:** Decrypt ONLY requested non-null fields with canonical AAD (`${partnerId}:v${profile.encryption_key_version}:${fieldName}`). Any GCM auth-tag error aborts transaction (no partial reveal).
6. **Cache, Logging & Error Hygiene:**
   - Set response headers: `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, `Expires: 0`.
   - Never pass reveal payloads through `logger.*`; error paths pass through sanitized [error.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/error.middleware.ts) and [response.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts) (`redactor.ts` strips PAN, ciphertext, account/UPI patterns).

---

## 8. Audit Logging Requirements & Findings

Inspecting staging `public.audit_logs` ([schema.prisma:757-775](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L757-L775)):
- **Supported Fields (`PASSED`):** `actor_user_id`, `actor_role`, `action` (`varchar(100)`), `resource_type` (`varchar(50)`), `resource_id` (`uuid`), `before_data` (`jsonb`), `after_data` (`jsonb`), `reason` (`text`), `ip_address` (`inet`), `user_agent` (`text`), `created_at` (`timestamptz(6)`).
- **Mandatory Event Names for P2C.4B.2:** `PAYOUT_KYC_REVIEW_OPENED`, `PAYOUT_KYC_VERIFIED`, `PAYOUT_KYC_REJECTED`, `PAYOUT_PII_REVEALED`.
- **Schema Limitation — Lack of Immutability Trigger (`FAILED` / Security Gap):**
  - Read-only staging query confirmed `auditTriggers = []` on `public.audit_logs` (`pg_trigger` returned `0` triggers) and RLS has only `policy_audit_logs_select` (`SELECT` for `is_admin()`). Unlike `public.partner_payout_audit_logs` (protected by `trg_guard_partner_payout_audit_append_only`), a privileged `postgres`/`service_role` session is NOT blocked by a database trigger from executing `UPDATE` or `DELETE` on `public.audit_logs`.
  - **Rule:** Do NOT use `partner_payout_audit_logs` (requires `payout_id NOT NULL`). Until an approved future migration adds `BEFORE UPDATE OR DELETE` immutability triggers onto `public.audit_logs` (or a dedicated `partner_kyc_audit_logs` append-only table), fail-closed transactional inserts in `public.audit_logs` provide application integrity, **but database-level audit immutability is `FAILED` / absent**.

---

## 9. Database & Schema Gaps Identified (`0077` Inspection — Read-Only)

| # | Schema / Infra Observation | Severity | Impact on P2C.4B.2 | Classification |
|---|---|---|---|---|
| 1 | `public.audit_logs` has **0 triggers** (`UPDATE`/`DELETE` not blocked at PostgreSQL level) | **High** | Legal/compliance audit immutability for `PAYOUT_PII_REVEALED` & `PAYOUT_KYC_VERIFIED` relies solely on backend discipline + DB backups | **`FAILED`** *(immutability absent)* |
| 2 | `partner_payout_profiles` has only single `verified_at` & `verified_by` (no `reviewed_by`, `reviewed_at`, `bank_verified_by`, `bank_verified_at`, `submitted_at`, `rejected_at`) | **Medium** | Single-step KYC verify uses `verified_by`/`verified_at`; bank vs KYC timestamps & two-step reviewer identity must rely on `public.audit_logs` unless a migration adds columns | **`NOT VERIFIED`** *(design tradeoff)* |
| 3 | `partner_payout_profiles` RLS `admins_all_payout_profiles` uses generic `public.is_admin()` (`FOR ALL TO authenticated`) | **Medium** | Direct Supabase client with any generic admin JWT bypasses fine-grained `PayoutRbacService` if not restricted to backend-only access | **`FAILED`** *(defense-in-depth gap)* |
| 4 | No `BEFORE UPDATE` `updated_at` trigger on `partner_payout_profiles` | **Low** | Every P2C.4B.2 `UPDATE` must explicitly set `updated_at: new Date()` | **`PASSED`** *(mitigable in code)* |
| 5 | `public.partners.bank_account_details` legacy JSONB column exists (`0063`) | **Low** | Must remain ignored/unexposed in P2C.4B.2 Admin KYC DTOs | **`PASSED`** |

---

## 10. Business Decision Register (`BDR-01` – `BDR-10`) Dependencies

Verified live staging count: `public.financial_policy_registry = 0` (`policy_approved_cnt = 0`). **All 10 BDR decisions remain unapproved.**

| Decision | Category | Blocks P2C.4B.2 Admin KYC Code / Staging? | Blocks Production / Compliance Rollout? | Notes |
|---|---|---|---|---|
| **`BDR-07`** *(Mandatory PAN/bank/UPI criteria, threshold exemption vs full KYC, verification SLA/proof rules, statutory PII retention/erasure)* | **CA / Legal / Business Approval** | **Partial Gate:** Code can implement fail-closed `pending_review -> verified / rejected` state transitions and `/reveal`, **BUT** automated PAN-exempt thresholds, proof-document upload policy, purpose-code allowlists, and PII deletion/retention timelines **MUST NOT be invented** | **YES (`BLOCKED`)** | Do NOT hardcode PAN exemptions or auto-verify rules |
| **`BDR-09`** *(Manual Admin NEFT/UPI + `/reveal` vs RazorpayX Fund Account / penny-drop verification)* | **Business / Ops Approval** | **Partial Gate:** Manual bank review works cleanly while automated penny-drop verification remains disabled (`verification_provider_ref` nullable) | **YES (`BLOCKED`)** for automated bank check / settlement | Never invoke RazorpayX APIs in P2C.4B.2 |
| **`BDR-06`** *(Sec. 194H TDS & Sec. 206AA missing-PAN 20% withholding)* | **CA / Legal Approval** | **No** *(for manual KYC verify requiring PAN)* | **YES (`BLOCKED`)** | No TDS calculation allowed in P2C.4B.2 |
| **`BDR-03`**, **`BDR-05`**, **`BDR-10`**, **`BDR-01`**, **`BDR-02`**, **`BDR-04`**, **`BDR-08`** | **Business / CA / Legal** | **No** | **YES (`BLOCKED` for P2C.4C)** | All payout calculations, holds, clawbacks, and PDFs stay excluded |

---

## 11. Focused Test Matrix for Future P2C.4B.2 Implementation

*(Requires explicit separation between mocked unit/controller tests and live staging PostgreSQL integration checks.)*

| # | Test Scenario | Execution Type | Verification Assertion |
|---|---|---|---|
| 1 | Generic Admin denied | Mocked Controller/RBAC + Live Read-Only DB Check | User with `roles.code = 'admin'` only gets `403 INSUFFICIENT_PAYOUT_PERMISSION` on all `/api/admin/payout-profiles*` |
| 2 | Missing financial capability denied | Mocked Unit | `settlement_operator` gets `403` on `/payout-profiles`, `/verify`, `/reject`; `financial_reviewer` gets `403` on `/reveal` |
| 3 | Explicit `deny` precedence | Mocked Unit | Non-expired `user_permissions (effect='deny')` overrides role & `allow`; expired `deny` does not block |
| 4 | Reviewer / approver separation of duties | Mocked Unit | Same actor cannot act as both reviewer and final approver when two-step review guard is configured (`409 DUAL_CONTROL_VIOLATION`) |
| 5 | Self-review prevention | Mocked Controller + Service | Admin verifying/rejecting/revealing own Partner account gets `403 SELF_ACTION_FORBIDDEN` (`req.user.id === partner.user_id`) |
| 6 | Partner ownership isolation | Mocked Controller | `partnerA` profile update/verify never affects `partnerB`; invalid/foreign `partnerId` returns `404`; collision count omits peer PII |
| 7 | KYC queue pagination & filters | Mocked Controller + Live DB | Safe pagination (`limit <= 100`), status/method filters, sorted deterministic order |
| 8 | Masked PII responses | Mocked Controller & Service | Queue/detail/verify/reject JSON contains zero `*_encrypted`, zero `*_hash`, zero plaintext PAN/acct/UPI |
| 9 | Invalid state transitions | Mocked Service + Live DB | Verifying `'unverified'` / `'rejected'` / `'verified'`, or rejecting `'unverified'` fails closed (`409` / `422`) |
| 10 | Duplicate verification attempts | Live PostgreSQL Concurrent Connections | Two concurrent `POST /verify` calls serialize under `FOR UPDATE`; 1 succeeds (`200`), 1 fails cleanly (`409`) |
| 11 | Rejection reason validation | Mocked Controller | Missing/whitespace/`<5` or `>500` char reason fails `400 VALIDATION_ERROR` without echoing PII |
| 12 | Audit failure rollback | Mocked ACID + **Live PostgreSQL Rollback Test** | Simulated `audit_logs` insert error on `/verify` & `/reject` rolls back `kyc_status`/`verified_at` intact |
| 13 | PII reveal authorization | Mocked Controller | Only `financial_approver` / `super_admin` allowed; missing/weak reason returns `400`; `financial_reviewer` gets `403` |
| 14 | PII reveal audit-before-decrypt | Mocked Service + Live DB | Audit insert failure aborts `/reveal` BEFORE decryption (`0` plaintext returned); valid `/reveal` creates `PAYOUT_PII_REVEALED` row |
| 15 | No-store headers | Mocked Controller / HTTP | `/reveal` response includes `Cache-Control: no-store...`, `Pragma: no-cache`, `Expires: 0` |
| 16 | Rate limiting | Mocked Unit + **Live Staging `PostgresApiRateLimitStore`** | Exceeding threshold returns `429 RATE_LIMIT_EXCEEDED` + `Retry-After` atomically across concurrent connections |
| 17 | Concurrent KYC review vs Partner edit | **Live Staging PostgreSQL Connections** | Concurrent Admin `/verify` vs Partner `PUT /payout-profile` serializes on `L1 partners FOR UPDATE -> profile FOR UPDATE` without lost updates |

---

## 12. Proposed Implementation Sequence (Post-Audit, Only After Approval)

1. **Pre-P2C.4B.2 Security & Ops Prerequisites:**
   - Decide audit immutability posture (optional approved migration adding `BEFORE UPDATE OR DELETE` trigger on `public.audit_logs` or `partner_kyc_audit_logs`, and tightening `partner_payout_profiles` RLS `is_admin()`).
   - Seed or assign non-super-admin staging finance reviewer/approver identities if multi-operator separation-of-duties testing is desired.
   - Obtain formal scope/policy decision on `BDR-07` (`verify` scope & `/reveal` reason rules) and add `assertReviewerNotSameAsApprover` if two-step KYC approval is chosen.
   - Authorize and execute live staging concurrency test for `PostgresApiRateLimitStore` (`P2C.4B.1` remaining staging verification).
2. **Phase P2C.4B.2 Implementation (Only Once Unblocked & Explicitly Authorized):**
   - Implement `AdminPayoutProfileService`, `AdminPayoutProfileController`, and `/api/admin/payout-profiles*` routes (`requirePayoutCapability`, `requireFinancialCsrf`, `PostgresApiRateLimitStore`, `assertNotSelfPayoutAction`, audit-before-decrypt `/reveal`, `no-store` headers).
   - Execute full 17-item mocked + authorized staging PostgreSQL test suite.

---

## 13. Exact Blockers & Recommendations

| Blocker | Status | Required Action |
|---|---|---|
| **Staging RBAC Assignments Missing** (`public.permissions = 0`, only `1` `super_admin`) | **`BLOCKED`** | Provision/assign dedicated `financial_reviewer` & `financial_approver` test operators (or approve permission seeding step) before dual-control UAT |
| **`BDR-07` KYC Compliance Policy Unapproved** (`financial_policy_registry = 0`) | **`BLOCKED`** | Finance/CA/Legal sign-off on KYC verification rules, proof requirements, and data retention policy before production activation |
| **`public.audit_logs` Append-Only Trigger Absent** (`auditTriggers = []`) | **`FAILED`** *(Defense-in-Depth Gap)* | Add `BEFORE UPDATE OR DELETE` immutability trigger on `public.audit_logs` (or dedicated immutable KYC audit table) in next approved migration prior to production go-live |
| **Live Staging PostgreSQL Concurrency Verification** (`PostgresApiRateLimitStore` & locks) | **`NOT VERIFIED`** | Grant explicit staging test-write authorization to run real concurrent PostgreSQL tests |
| **Reviewer vs Approver Separation Helper** | **`FAILED`** *(Code Gap if 2-step KYC review required)* | Add explicit `reviewer !== approver` enforcement in `PayoutRbacService` before P2C.4B.2 if dual-step KYC verification is adopted |

---

## 14. Final Verdict

**Verdict: `BLOCKED`** *(for Production KYC & Unscoped Admin KYC Activation)*  
*(Baseline Code Readiness for Design/Architecture: `PASSED`; Staging Operator Assignments: `BLOCKED`; Audit-Log Immutability Trigger: `FAILED`; Live Staging DB Concurrency Verification: `NOT VERIFIED`; `BDR-07` Compliance Approval: `BLOCKED`)*

Zero source files, migrations, Prisma models, RBAC rows, or staging database rows were modified during this read-only audit.
