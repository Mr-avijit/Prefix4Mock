# PHASE P2C.4B.2A — ADMIN KYC SECURITY PREREQUISITE REMEDIATION BLUEPRINT
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Document Type:** Read-Only Architecture & Security Remediation Blueprint *(NO code, Prisma, SQL migration, RBAC, `.env`, or staging database changes executed in this phase)*  
**Target Environment Audited:** Staging (`oeqhtwianluoghquplkl`) + Local Repository Baseline  
**Predecessor Audit:** [PHASE_P2C4B2_ADMIN_KYC_REVIEW_READINESS_AUDIT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C4B2_ADMIN_KYC_REVIEW_READINESS_AUDIT.md) (`BLOCKED`)  
**Classification Legend:** `PASSED` | `FAILED` | `BLOCKED` | `NOT VERIFIED` | `NOT APPLICABLE`

---

## 1. Executive Summary

This blueprint defines the prerequisite security, database, RBAC, separation-of-duties, and staging verification remediations required to safely unblock **Phase P2C.4B.2 (Admin Partner Payout KYC Review, Verification, Rejection & Sensitive PII Reveal APIs)**.

In strict accordance with Phase P2C.4B.2A read-only rules, **zero** application files, Prisma models, SQL migrations, `.env` files, or staging PostgreSQL rows/permissions were modified while producing this plan.

### Verified Baseline Summary
1. **Partner Self-Service Profile & Crypto Layer (`PASSED`):** P2C.4B.1 4-endpoint Partner API, `PayoutPiiCryptoService.fromEnv()` (`v1` AES-256-GCM + AAD & HMAC separation), `requireFinancialCsrf`, fail-closed `PostgresApiRateLimitStore` code, explicit-select masked DTOs, and `8/8` P2C.4B.1 tests + `90/90` baseline tests passed.
2. **Audit Immutability (`FAILED` — Gap Confirmed):** Live staging inspection confirms `public.audit_logs` has **zero database triggers**, grants broad privileges (`DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE`) to `anon`, `authenticated`, `postgres`, and `service_role` (with RLS `SELECT` only for `is_admin()`), and lacks composite foreign keys to `partners` / `partner_payout_profiles`. Meanwhile, two existing integration tests (`admin-users.test.ts:194` and `admin-user-actions.test.ts:333`) execute `DELETE FROM public.audit_logs WHERE resource_id = $1`, making an unconditional trigger on `public.audit_logs` disruptive without coordination.
3. **Database RLS Over-Permissiveness (`FAILED` — Defense-in-Depth Gap Confirmed):** Live staging inspection of `public.is_admin()` confirms it returns `TRUE` for **any** row in `user_roles` joined to `roles.code = 'admin'` (`20` users in staging). Table `public.partner_payout_profiles` (`relrowsecurity = true`, `relforcerowsecurity = false`, owner `postgres`) grants `INSERT, SELECT, UPDATE` to `authenticated` under RLS policy `admins_all_payout_profiles (FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin()))`. Any generic Admin with a Supabase JWT could bypass `PayoutRbacService` and financial CSRF/audit rules via PostgREST if not locked down, whereas frontend grep confirms `frontend/app/`, `frontend/lib/`, and `frontend/components/` have **0 references** to `partner_payout_profiles`, `audit_logs`, or `partner_payout_audit_logs`.
4. **Separation of Duties & Schema Granularity (`FAILED` / Design Tradeoff):** `PayoutRbacService` blocks self-action (`assertNotSelfPayoutAction`) and reviewer-vs-settlement dual control (`assertSeparationOfDutiesForSettlement`), but does **not** enforce reviewer-vs-approver separation (`assertReviewerNotSameAsApprover`), and `partner_payout_profiles` lacks dedicated `reviewed_by`/`reviewed_at` and `bank_verified_by`/`bank_verified_at` columns.
5. **Staging RBAC & Live Concurrency (`BLOCKED` / `NOT VERIFIED`):** Staging has `permissions = 0`, `role_permissions = 0`, `user_permissions = 0`, only `1` `super_admin` in `admin_profiles` (`0` dedicated `financial_reviewer`/`financial_approver` operators), `financial_policy_registry = 0` (`BDR-07` & `BDR-01..10` unapproved), and live multi-connection PostgreSQL concurrency remains `NOT VERIFIED`.

---

## 2. Current Security Baseline & Gap Inventory

| Security / Readiness Domain | Authoritative Evidence Inspected | Current Classification | Concrete Finding |
|---|---|---|---|
| Partner Self-Service API (`P2C.4B.1`) | [partner-payout-profile.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner-payout-profile.service.ts), [PHASE_P2C4B1_PARTNER_PAYOUT_PROFILE_API_REPORT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C4B1_PARTNER_PAYOUT_PROFILE_API_REPORT.md) | **`PASSED`** | `4` routes active; fail-closed `L1 partners FOR UPDATE -> profile FOR UPDATE -> active payouts check`; `8/8` unit tests + `90/90` regressions verified prior to P2C.4B.2 audit |
| PII Encryption & Key Separation | [payout-pii-crypto.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts) | **`PASSED`** | AES-256-GCM + AAD (`partnerId:v{ver}:field`), `timingSafeEqual` key checks; local staging `backend/.env` (`chmod 600`, `v1`) ready |
| Application Financial RBAC Engine | [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts), [payout-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/payout-auth.middleware.ts) | **`PASSED`** | `9` `PAYOUT_*` capabilities, explicit `deny` precedence, DB-backed lookup overriding generic admin JWTs (`0` caps for generic admin) |
| Audit Log Database Immutability | Live staging PG `information_schema.triggers`, `pg_constraint`, `role_table_grants` + [admin-users.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-users.test.ts#L194), [admin-user-actions.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-user-actions.test.ts#L333) | **`FAILED`** | `public.audit_logs` has `0` triggers; `UPDATE`/`DELETE` unrestricted at DB layer for privileged roles; existing tests delete from `public.audit_logs` |
| `partner_payout_profiles` Direct DB / RLS Isolation | Live staging PG `pg_get_functiondef('public.is_admin')`, `pg_policies`, `pg_class`, `role_table_grants` + frontend `grep` | **`FAILED`** | `public.is_admin()` matches all `20` generic `admin` users; `admins_all_payout_profiles` allows `ALL` to `authenticated` when `is_admin()` is `true`; frontend never queries table directly |
| Reviewer-vs-Approver Separation (`PayoutRbacService`) | [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts#L338-L411) | **`FAILED`** *(if 2-step KYC review required)* | `assertNotSelfPayoutAction` & `assertSeparationOfDutiesForSettlement` exist; no `assertReviewerNotSameAsApprover` guard exists |
| KYC & Bank Review Timestamp Granularity | [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L3888-L3920) | **`NOT VERIFIED`** *(design tradeoff)* | Single `verified_at`/`verified_by` exists; no `reviewed_by`, `reviewed_at`, `bank_verified_by`, `bank_verified_at`, `submitted_at`, or `rejected_at` |
| Staging Financial Operator Assignments | Live staging PG counts (`permissions=0`, `role_permissions=0`, `user_permissions=0`, `admin_profiles=1 super_admin`) | **`BLOCKED`** | Only `1` `super_admin` exists; `0` dedicated `financial_reviewer` or `financial_approver` users; `0` specialized role rows in `public.roles` |
| Live Staging PostgreSQL Concurrency & Rate Limiter | [rate-limit.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/rate-limit.middleware.ts), `L1 -> profile -> active payouts` locks | **`NOT VERIFIED`** | Verified under mocks only; zero live multi-connection staging PostgreSQL concurrency tests executed yet |
| Business & Legal Policy (`BDR-07` & `BDR-01..10`) | Live staging PG `financial_policy_registry = 0` | **`BLOCKED`** *(for production / policy rules)* | All BDR items unapproved; automated PAN exemptions, retention/erasure SLA, TDS rates, and RazorpayX bank checks cannot be invented |
| Legacy `partners.bank_account_details` Exposure | [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L3838), [admin-partner.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin-partner.controller.ts#L79) | **`NOT APPLICABLE`** *(to KYC DTOs; exclusion guard required)* | Legacy JSON column must remain excluded from all P2C.4B Admin KYC queries and responses |

---

## 3. Audit Log Immutability Design (Approach A vs Approach B)

### 3.1 Observed Evidence
1. **`public.audit_logs` Current State:**
   - Constraints: `audit_logs_pkey` and `audit_logs_actor_user_id_fkey` (`ON DELETE SET NULL`). **Zero** foreign keys to `partners` or `partner_payout_profiles`.
   - Triggers: `0` triggers (`UPDATE` and `DELETE` succeed at PostgreSQL level for table owner/bypass roles).
   - Grants: `anon` and `authenticated` currently possess table privileges `DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE` (constrained at PostgREST by RLS policy `policy_audit_logs_select` `SELECT` only, while backend `postgres`/`service_role` bypasses RLS).
   - Consumer Check: `grep` across `backend/src/` confirms **zero** application/service/controller code updates or deletes `public.audit_logs`. However, **two existing integration test files explicitly delete test rows from `public.audit_logs`**:
     - [admin-users.test.ts#L194](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-users.test.ts#L194): `DELETE FROM public.audit_logs WHERE resource_id = $1`
     - [admin-user-actions.test.ts#L333](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-user-actions.test.ts#L333): `DELETE FROM public.audit_logs WHERE resource_id = $1`
2. **Authoritative Repo Pattern (`0077`):**
   - `public.partner_payout_audit_logs` in [0077_partner_payout_readiness_and_locking.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0077_partner_payout_readiness_and_locking.sql#L459-L499) establishes the exact pattern for financial audit immutability:
     - `BEFORE UPDATE OR DELETE` trigger (`fn_guard_partner_payout_audit_append_only`) raising `SQLSTATE 'restrict_violation'` (`23001`).
     - Composite foreign key (`fk_payout_audit_payout_partner`) guaranteeing parent row/partner integrity (`ON DELETE RESTRICT`).
     - Explicit least-privilege grants: `REVOKE ALL ON TABLE ... FROM PUBLIC, anon, authenticated; GRANT SELECT, INSERT ON TABLE ... TO authenticated; GRANT ALL ... TO postgres, service_role;` (or even tighter: omit `authenticated` `INSERT` if backend-only writes are chosen).
   - `partner_payout_audit_logs` itself cannot be reused directly for KYC events because its schema enforces `payout_id UUID NOT NULL` referencing `partner_payouts(id, partner_id)`, whereas KYC submission/review/reveal events occur *before* any payout exists.

### 3.2 Tradeoff Comparison

| Dimension | **Approach A — Guard `public.audit_logs`** | **Approach B — Dedicated `public.partner_kyc_audit_logs` Table** *(Recommended)* |
|---|---|---|
| **Compatibility with Existing Tests (`admin-users.test.ts`, `admin-user-actions.test.ts`)** | **Unconditional trigger BREAKS both tests.** Conditional trigger (`IF OLD.resource_type = 'partner_payout_profile'`) avoids breaking unrelated tests, **but** creates a partial/inconsistent audit boundary if future `resource_type` values are added or misspelled. | **100% Non-Breaking.** Existing `public.audit_logs` consumers and test cleanups remain completely untouched. |
| **Integrity & Referential Guarantees** | `resource_id` is an untyped nullable `uuid` with **no FK constraint** to `partners` or `partner_payout_profiles`. | Strong relational integrity via `partner_id UUID NOT NULL` + composite FK `fk_kyc_audit_profile_partner (payout_profile_id, partner_id) REFERENCES public.partner_payout_profiles(id, partner_id) ON DELETE RESTRICT`, preventing cross-partner log mismatch or silent parent deletion. |
| **Privilege Minimization** | Must keep legacy `admin` broad grants unless carefully audited across all admin modules. | Clean least-privilege grants from day one (`REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT SELECT, INSERT` or backend-only `service_role`/`postgres`). |
| **Implementation Overhead** | Requires migration `0078` + auditing/updating existing test cleanups (if unconditional) + cleanup of broad `anon`/`authenticated` `UPDATE`/`DELETE`/`TRUNCATE` grants on `audit_logs`. | Requires additive migration `0078` + `prisma db pull`/model definition + updating [partner-payout-profile.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner-payout-profile.service.ts) (P2C.4B.1) to write KYC/profile events to `partner_kyc_audit_logs` (or transactional dual-write during transition, though single canonical KYC table is cleaner). |
| **Migration / Audit Pattern Parity** | Diverges from `0077`'s domain-scoped financial audit table architecture. | Matches `0077`'s `partner_payout_audit_logs` pattern 1-for-1. |

### 3.3 Recommended Design (**Approach B** + Safe Hygiene on `public.audit_logs`)
1. **Create `public.partner_kyc_audit_logs` in future approved Migration `0078`:**
   - Columns (`PROPOSED — NOT APPLIED`):
     - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
     - `payout_profile_id UUID NOT NULL`
     - `partner_id UUID NOT NULL`
     - `actor_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL`
     - `actor_role VARCHAR(32) NOT NULL` *(CHECK constraining allowed actor roles including `'partner'`, `'financial_reviewer'`, `'financial_approver'`, `'super_admin'`, `'system'`)*
     - `action VARCHAR(64) NOT NULL` *(non-empty CHECK: e.g. `'PAYOUT_PROFILE_CREATED'`, `'PAYOUT_PROFILE_UPDATED'`, `'PAYOUT_KYC_REVIEW_OPENED'`, `'PAYOUT_KYC_VERIFIED'`, `'PAYOUT_KYC_REJECTED'`, `'PAYOUT_PII_REVEALED'`)*
     - `scope VARCHAR(32) NULL` *(`'kyc' | 'bank_destination' | 'both' | null`)*
     - `from_kyc_status VARCHAR(32) NULL`, `to_kyc_status VARCHAR(32) NULL`
     - `from_bank_status VARCHAR(32) NULL`, `to_bank_status VARCHAR(32) NULL`
     - `reason TEXT NULL`
     - `metadata JSONB NOT NULL DEFAULT '{}'::jsonb` *(explicitly storing masked diffs, `fieldsRequested` for reveals, `ip_address`, `user_agent` — NEVER ciphertexts or plaintext PII)*
     - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - Composite FK: `CONSTRAINT fk_kyc_audit_profile_partner FOREIGN KEY (payout_profile_id, partner_id) REFERENCES public.partner_payout_profiles(id, partner_id) ON DELETE RESTRICT`.
   - Append-only trigger (`fn_guard_partner_kyc_audit_append_only` raising `ERRCODE = 'restrict_violation'` on `BEFORE UPDATE OR DELETE`).
   - Indexes: `(payout_profile_id, created_at DESC)`, `(partner_id, created_at DESC)`, `(actor_id, created_at DESC) WHERE actor_id IS NOT NULL`.
   - RLS & Grants: `ENABLE ROW LEVEL SECURITY` + backend-only access (or strictly `SELECT` for authorized DB role if ever exposed; see Section 4).
2. **P2C.4B.1 Alignment Note:** Update P2C.4B.1's `tx.audit_logs.create` calls in [partner-payout-profile.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner-payout-profile.service.ts) to write canonically to `tx.partner_kyc_audit_logs` inside the same `L1` lock transaction (fail-closed) once `0078` is applied. *(Optionally, keep `public.audit_logs` write removed once canonical table is live to avoid split audit trails.)*
3. **Additional Hygiene for Shared `public.audit_logs`:** Even under Approach B, revoke unused `TRUNCATE, UPDATE, DELETE` table privileges from `anon` and `authenticated` on `public.audit_logs` so SQL defense-in-depth matches its `SELECT`-only RLS policy.
4. **Honest PostgreSQL Privilege Limitation (Security Accuracy Note):** No database trigger provides *absolute* tamper-proof protection against a superuser or table owner (`postgres`, `supabase_admin`, or `service_role` if executing DDL) executing `ALTER TABLE ... DISABLE TRIGGER` or dropping the trigger, nor against physical storage/backup tampering. Append-only triggers protect normal runtime transactions, ORM/API paths, and accidental DML mutations; high-assurance tamper evidence additionally requires off-host log shipping / restricted `postgres` DBA access controls.

---

## 4. Database RLS & Privilege Hardening Design

### 4.1 Live PostgreSQL & Frontend Findings
1. **Definition of `public.is_admin()` (Inspected Verbatim from Staging `pg_proc`):**
   ```sql
   SELECT EXISTS (
       SELECT 1 FROM public.user_roles ur
       JOIN public.roles r ON ur.role_id = r.id
       WHERE ur.user_id = auth.uid() AND r.code = 'admin'
   );
   ```
   **Implication:** Any of the `20` generic staging `roles.code = 'admin'` accounts automatically satisfies `is_admin() = true`. It has **no awareness** of `admin_profiles.admin_level`, `permissions`, `role_permissions`, `user_permissions`, or `deny` overrides.
2. **Current `partner_payout_profiles` Access Surface:**
   - `relrowsecurity = true`, `relforcerowsecurity = false`, owner = `postgres`.
   - Backend Prisma / `pg` connections run as `postgres` / database owner (which inherently bypasses RLS unless `FORCE ROW LEVEL SECURITY` is set and an explicit backend policy applies).
   - **Dangerous Direct Exposure:** Role `authenticated` currently has PostgreSQL grants `INSERT, SELECT, UPDATE` AND RLS policy `admins_all_payout_profiles` (`FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin())`).
   - Thus, any user holding a `roles.code = 'admin'` JWT can call Supabase PostgREST directly to read encrypted PII columns (`pan_encrypted`, `account_number_encrypted`, `upi_id_encrypted`, `*_hash`) or tamper with `kyc_status = 'verified'`, `verified_by`, `verified_at` while bypassing:
     - `PayoutRbacService` (`PAYOUT_KYC_VIEW` / `PAYOUT_KYC_VERIFY` / `deny` overrides)
     - `assertNotSelfPayoutAction`
     - `requireFinancialCsrf` & `PostgresApiRateLimitStore`
     - Transactional `L1 -> profile -> active payouts` locks and fail-closed audit logging.
3. **Frontend Coupling Check (`PASSED` — Zero Impact):** `grep` across `frontend/app/`, `frontend/lib/`, and `frontend/components/` returned **0 occurrences** of `partner_payout_profiles`, `partner_payout_audit_logs`, or `audit_logs`. All authenticated profile/admin calls are designed to traverse the Express backend API.

### 4.2 RLS Hardening Options Compared

| Option | Design | Compatibility with Backend Express/Prisma | Protection Against Generic Admin PostgREST Bypass | Operational Complexity |
|---|---|---|---|---|
| **Option A — Backend-Only Table Boundary** *(Recommended)* | On `partner_payout_profiles`, `partner_payout_audit_logs`, and proposed `partner_kyc_audit_logs`: `REVOKE ALL FROM PUBLIC, anon, authenticated;` + `DROP POLICY admins_all_payout_profiles;` (and `admins_all_payout_audit_logs`) leaving RLS enabled (`relrowsecurity = true`) with **zero** `anon`/`authenticated` policies, while `postgres` / `service_role` remain authorized solely for the backend server. | **100% Compatible.** Backend connects via `DATABASE_URL` / `DIRECT_URL` (`postgres`), bypassing `anon`/`authenticated` PostgREST path; every read/write must traverse Express middleware (`requireAdmin` + `requirePayoutCapability` + `requireFinancialCsrf` + `assertNotSelfPayoutAction` + fail-closed audit transaction). | **Maximum.** Generic admins (and partners) get `permission denied` at PostgreSQL level if they attempt direct PostgREST access with a Supabase JWT. | **Lowest / Safest.** Zero chance of `auth.uid() = NULL` breaking backend jobs, and zero duplication of complex `deny`-precedence RBAC SQL inside RLS. |
| **Option B — Fine-Grained PostgreSQL RLS** | Rewrite RLS policy using `SECURITY DEFINER` SQL helper mirroring `admin_profiles`, `role_permissions`, `user_permissions` (including non-expired `effect = 'deny'`) while keeping `authenticated` grants. | Requires Supabase JWT context (`request.jwt.claims`) per query or `FORCE ROW LEVEL SECURITY`, complicating Prisma connection pooling (`pgbouncer`) and transaction-scoped locks. | Strong *only* if column-level security also strips `*_encrypted` from `SELECT` (RLS alone hides rows, **not sensitive columns** like `pan_encrypted`!). | **High / Fragile.** Splits authorization logic across SQL and TypeScript (`PayoutRbacService`), creating drift risk (especially for field-level reveal vs view). |
| **Option C — Hybrid** | Keep `authenticated` writes revoked; allow RLS `SELECT` on a restricted masked view only if frontend PostgREST ever reads KYC metadata directly. | Adds unnecessary database surface since frontend has 0 direct Supabase queries on these tables. | Moderate; masked view needed to avoid exposing `*_encrypted` columns. | Unnecessary until a concrete direct-Supabase-client UI requirement exists. |

### 4.3 Recommendation (**Option A**)
- Revoke all `anon` and `authenticated` privileges on `public.partner_payout_profiles`, `public.partner_payout_audit_logs`, and `public.partner_kyc_audit_logs` (`REVOKE ALL ... FROM PUBLIC, anon, authenticated`), and drop `admins_all_payout_profiles` and `admins_all_payout_audit_logs`.
- Keep RLS **enabled** (`ENABLE ROW LEVEL SECURITY`) with default-deny for `anon`/`authenticated` (so Supabase PostgREST exposes **zero rows and zero columns** even if a future grant is accidentally added), while the Node/Express backend remains the single enforced policy Decision & Enforcement Point (PDP/PEP).
- Also note for awareness (no changes in P2C.4B.2A): `financial_policy_registry` shares the same `is_admin()` pattern and should likewise be locked down under Option A before storing sensitive policy metadata.

---

## 5. Separation of Duties & `assertReviewerNotSameAsApprover` Design

### 5.1 Current Code Capabilities ([payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts#L51-L74))
- `financial_reviewer`: `PAYOUT_READ`, `PAYOUT_RECONCILE`, `PAYOUT_KYC_VIEW`, `PAYOUT_KYC_VERIFY`, `PAYOUT_REVIEW`. *(Cannot `PAYOUT_KYC_REVEAL`, `PAYOUT_APPROVE`, `PAYOUT_SETTLE`, `PAYOUT_REVERSE`.)*
- `financial_approver`: adds `PAYOUT_KYC_REVEAL`, `PAYOUT_APPROVE`, `PAYOUT_REVERSE`. *(Cannot `PAYOUT_SETTLE`.)*
- `settlement_operator`: `PAYOUT_READ`, `PAYOUT_SETTLE` only.
- `super_admin`: all `9` capabilities.
- Implemented SoD guards (`L338-L411`): `assertNotSelfPayoutAction`, `assertSeparationOfDutiesForSettlement` (`reviewedBy !== actor && approvedBy !== actor`), `assertDualControlApproval` (`primary !== secondary`).

### 5.2 Workflow Comparison: Single-Step Verification vs Two-Actor Separation

| Model | Operational Flow | Required RBAC & Columns | Risk Profile & Auditability |
|---|---|---|---|
| **Option A — Single-Step Admin KYC Verify (`1` Authorized Operator after Partner Submit)** | Partner submits PII/bank (`pending_review` / `pending`). One authorized non-self operator (`financial_reviewer`, `financial_approver`, or `super_admin` holding `PAYOUT_KYC_VERIFY`) verifies or rejects (`verified` / `rejected`). Optional second person holds `PAYOUT_KYC_REVEAL` if raw unmasked inspection is required by policy. | Uses existing `PAYOUT_KYC_VERIFY` + `assertNotSelfPayoutAction`. Only `verified_by`/`verified_at` needed for KYC (though `bank_verified_by`/`bank_verified_at` helps separate bank verify). | **Simpler for early staging / single-approver ops.** Risk: a single compromised reviewer/approver account (or a `super_admin` holding both `PAYOUT_KYC_REVEAL` and `PAYOUT_KYC_VERIFY`) can unilaterally approve fraudulent KYC on an arbitrary partner without a peer check. |
| **Option B — Two-Actor KYC Dual Control (`Reviewer !== Approver`)** | **Stage 1 (Preliminary Review):** Operator A (`PAYOUT_KYC_VIEW` / `PAYOUT_REVIEW`) opens/completes review (`reviewed_by = A`, `reviewed_at = NOW()`).<br>**Stage 2 (Final Verify / Approve):** Distinct Operator B (`PAYOUT_KYC_VERIFY` or `PAYOUT_APPROVE`) finalizes KYC verification (`verified_by = B`, `verified_at = NOW()`), guarded by `assertReviewerNotSameAsApprover(B, A, partnerUserId)` (`409 DUAL_CONTROL_VIOLATION` if `A === B`). *(Rejection allowed cleanly by Stage 1 or Stage 2, never self-action.)* | Requires `assertReviewerNotSameAsApprover` in `PayoutRbacService` + Stage-1 review tracking (`reviewed_by`, `reviewed_at` on `partner_payout_profiles` or explicit intermediate KYC status/timestamp) + at least `2` non-self staging operators for UAT. | **High assurance for financial compliance.** Mirrors `assertSeparationOfDutiesForSettlement`; prevents single-admin KYC fraud. Requires explicit business/ops sign-off (relates to `BDR-07`) because Stage 1 adds an operational handoff before a Partner becomes payout-eligible. |

### 5.3 Proposed `assertReviewerNotSameAsApprover` Helper Design (`PROPOSED — NOT IMPLEMENTED`)
Regardless of whether KYC defaults to Option A or Option B immediately, **payout settlement reviews (`P2C.4C`) and optional two-step KYC both benefit** from adding this fail-closed helper to `PayoutRbacService`:
```ts
// PROPOSED SIGNATURE ONLY — NOT IMPLEMENTED
public static assertReviewerNotSameAsApprover(
  approverUserId: string | null | undefined,
  reviewerUserId: string | null | undefined,
  partnerUserId: string | null | undefined,
  entityDescription = "KYC or payout approval"
): void
```
- **Fail-Closed Rules:**
  1. Calls `this.assertNotSelfPayoutAction(approverUserId, partnerUserId, entityDescription)` (`403 SELF_ACTION_FORBIDDEN`).
  2. If `reviewerUserId` is present (and under strict two-step mode, if `reviewerUserId` is missing -> reject `409 DUAL_CONTROL_VIOLATION` so Stage 2 cannot bypass Stage 1): normalize UUIDs (`trim().toLowerCase()`) and throw `PartnerPayoutDomainError(..., 409, PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION)` whenever `approverUserId === reviewerUserId`.

### 5.4 `SuperAdmin` Dual-Control Governance Consideration
- Because `ROLE_CAPABILITY_MATRIX.super_admin` grants all `9` capabilities, **a single `super_admin` user technically bypasses role-level separation unless enforced at actor-ID level**:
  1. **`assertNotSelfPayoutAction`** still applies strictly to `super_admin` (they cannot verify or reveal their own Partner profile).
  2. **`assertReviewerNotSameAsApprover`**, `assertSeparationOfDutiesForSettlement`, and `assertDualControlApproval` compare **`actorUserId` UUIDs**, NOT role names — so even a `super_admin` cannot approve what that same `super_admin` reviewed, nor settle what they approved, **when two-actor checkpoints are active**.
  3. **Production Policy Recommendation:** Do NOT use `super_admin` for routine daily KYC approvals in production; assign distinct `financial_reviewer`, `financial_approver`, and `settlement_operator` accounts, and optionally restrict `PAYOUT_KYC_REVEAL` or `PAYOUT_KYC_VERIFY` overrides if organizational policy mandates strict segregation.

---

## 6. Minimal Data-Model & Timestamp Gap Analysis

Inspected [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L3888-L3920) (`partner_payout_profiles`):
- **Already Present (`PASSED`):** `kyc_status`, `bank_verification_status`, `verification_provider_ref`, `verified_at`, `verified_by`, `rejection_reason`, `encryption_key_version`, `created_at`, `updated_at`, plus partial index `idx_payout_profiles_verified_by` and CHECK `chk_payout_profile_verified_ts`.
- **Do NOT Invent Unneeded Columns:** Keep schema changes minimal and strictly justified by verified requirements:

| Candidate Addition | Needed Under Option A (Single-Step Verify)? | Needed Under Option B (Two-Actor Verify)? | Alternative Without Schema Column | Recommendation |
|---|---|---|---|---|
| `partner_kyc_audit_logs` table (Section 3) | **YES** *(strongly recommended)* | **YES** *(strongly recommended)* | Conditional trigger on `audit_logs` (high compatibility risk) | **ADD in `0078`** — cleanest immutable compliance trail |
| `bank_verified_by` (`UUID NULL`), `bank_verified_at` (`TIMESTAMPTZ NULL`) | **Recommended** *(small, clear win)* | **Recommended** | Overload audit logs only, leaving `partner_payout_profiles` silent on *who* verified bank when `kyc_status` already verified or vice versa | **ADD in `0078`** — prevents `verified_by` / `verified_at` collision between independent `kyc_status` and `bank_verification_status` |
| `reviewed_by` (`UUID NULL`), `reviewed_at` (`TIMESTAMPTZ NULL`) | **NOT NEEDED** *(avoid bloat)* | **YES** *(required for `assertReviewerNotSameAsApprover` lock-step check without parsing JSON logs)* | Query latest `PAYOUT_KYC_REVIEW_OPENED` row from `partner_kyc_audit_logs` | **Conditional on Option B decision** (Gate #3) |
| `submitted_at`, `rejected_at` | **Optional / Deferrable** | **Optional / Deferrable** | Derive from `partner_kyc_audit_logs.created_at` (`PAYOUT_PROFILE_CREATED` / `PAYOUT_PROFILE_UPDATED` / `PAYOUT_KYC_REJECTED`) or use existing `updated_at` | **DEFER** unless SLA reporting queries demand indexed timestamp columns (`BDR-07`) |
| `BEFORE UPDATE` `updated_at` trigger on `partner_payout_profiles` | **Optional hygiene** | **Optional hygiene** | Code explicitly sets `updated_at = NOW()` (already done in P2C.4B.1) | **OPTIONAL** (nice safety net in `0078`, no behavioral change) |

---

## 7. Staging RBAC Operator & Test-Identity Provisioning Plan

### 7.1 Current Staging Reality (`oeqhtwianluoghquplkl`)
- Existing real staging data inspected read-only:
  - `public.roles`: `admin` (`20` assigned users), `aspirant` (`3`), `expert` (`23`), `student` (`19`). Zero rows for `financial_reviewer`, `financial_approver`, `settlement_operator`, or `super_admin`.
  - `public.permissions = 0`, `public.role_permissions = 0`, `public.user_permissions = 0`.
  - `public.admin_profiles`: `1` existing row (`admin_level = 'super_admin'`, `department = 'Administration'`, `designation = 'System Administrator'`).
- **Rule:** Do **NOT** invent fake production emails/UUIDs or touch the `20` existing `admin` users outside an explicitly approved test plan. Every role below uses an abstract placeholder alias mapped strictly to `PayoutRbacService` tables (`roles`, `permissions`, `role_permissions`, `user_permissions`, `admin_profiles`).

### 7.2 Required Staging Test Identity Placeholders (For Authorized Provisioning Step Only)

| Test Placeholder Alias | `roles.code` / `admin_profiles.admin_level` | Seeded `permissions` / `user_permissions` Scope | Effective `PAYOUT_*` Capabilities (Verified Target) | Required Clean-State Partner Linkage | Cleanup / Rollback Rule |
|---|---|---|---|---|---|
| `<STAGING_TEST_FIN_REVIEWER>` | `financial_reviewer` (synthetic test user + `user_roles` / `admin_profiles`) | Role grants via `role_permissions` (`PAYOUT_READ`, `PAYOUT_RECONCILE`, `PAYOUT_KYC_VIEW`, `PAYOUT_KYC_VERIFY`, `PAYOUT_REVIEW`) | **ONLY** those `5` (`PAYOUT_KYC_REVEAL`, `PAYOUT_APPROVE`, `PAYOUT_SETTLE`, `PAYOUT_REVERSE` -> `403`) | Distinct `auth.users` ID != `<STAGING_TEST_PARTNER>` | Delete synthetic test user/role/admin_profile & revoke grants post-UAT |
| `<STAGING_TEST_FIN_APPROVER>` | `financial_approver` (synthetic test user + `user_roles` / `admin_profiles`) | Role grants via `role_permissions` (all except `PAYOUT_SETTLE`) | All `8` non-settlement caps (including `PAYOUT_KYC_REVEAL`, `PAYOUT_KYC_VERIFY`, `PAYOUT_APPROVE`) | Distinct `auth.users` ID != Reviewer & Partner | Delete synthetic test user/role/admin_profile post-UAT |
| `<STAGING_TEST_SETTLEMENT_OP>` | `settlement_operator` | `PAYOUT_READ`, `PAYOUT_SETTLE` | `403` on **all** `/api/admin/payout-profiles*` KYC/reveal endpoints | Distinct `auth.users` ID | Delete synthetic test rows post-UAT |
| `<STAGING_TEST_GENERIC_ADMIN>` | Existing/synthetic `admin` (`roles.code = 'admin'` only) | **NONE** (`0` financial `admin_profiles`, `0` `role_permissions`, `0` `user_permissions`) | **`[]` (`0` capabilities — `403` everywhere)** | Distinct `auth.users` ID | Restore / remove synthetic user (never alter existing `20` admins) |
| `<STAGING_TEST_DENY_OVERRIDE>` | `financial_approver` + non-expired `user_permissions (effect='deny', permission='PAYOUT_KYC_REVEAL')` | Role + explicit non-expired `deny` | `PAYOUT_KYC_REVEAL` denied (`403`) despite role membership; verify expired `deny` restores access | Distinct `auth.users` ID | Delete synthetic `user_permissions` row post-UAT |
| `<STAGING_TEST_SELF_PARTNER_ADMIN>` | `financial_approver` whose `user_id` also owns a test `partners` record | Normal `financial_approver` role | Can verify peer Partner, **MUST get `403 SELF_ACTION_FORBIDDEN`** on own `partner_id` across `/verify`, `/reject`, `/reveal` | `partners.user_id === actor.user_id` | Remove synthetic Partner/profile & role post-UAT |

*(Note: All `9` capability codes from `PAYOUT_CAPABILITIES` — `PAYOUT_READ`, `PAYOUT_RECONCILE`, `PAYOUT_KYC_VIEW`, `PAYOUT_KYC_REVEAL`, `PAYOUT_KYC_VERIFY`, `PAYOUT_REVIEW`, `PAYOUT_APPROVE`, `PAYOUT_SETTLE`, `PAYOUT_REVERSE` — must also be seeded idempotently into `public.permissions` + `public.role_permissions` before relying on DB-backed RBAC outside `admin_profiles` fallback.)*

---

## 8. Staging Live PostgreSQL Concurrency Verification Plan

Because PostgreSQL row locks (`FOR UPDATE`), `SERIALIZABLE`/atomic `INSERT ... ON CONFLICT` rate-limit updates, and rollback behavior across independent sessions cannot be proven by single-process Jest/Vitest mocks, an explicitly authorized staging test script must execute against `oeqhtwianluoghquplkl` (using two+ distinct `pg` connections):

| # | Live Staging Test Scenario | Multi-Connection / Tx Strategy | Rollback vs Disposable Cleanup | Pass Assertion |
|---|---|---|---|---|
| **C1** | **`PostgresApiRateLimitStore` Atomic Window & `429`** (`P2C.4B.1` deferred check + P2C.4B.2 reveal limit) | Fire `N + 5` parallel HTTP/store increments across concurrent connections against a synthetic namespace (`test_ratelimit_<runId>`) | **Disposable records** *(committed across parallel connections so MVCC concurrency is real; `DELETE FROM public.api_rate_limits WHERE key_prefix LIKE 'test_ratelimit_<runId>%'` in `finally`)* | Exactly `N` requests allowed, remaining `5` atomically hit limit (`429 RATE_LIMIT_EXCEEDED`) with valid `Retry-After`; `0` lost increments or negative remaining count |
| **C2** | **Duplicate Concurrent `POST /verify` Serialization** | Launch 2 parallel transactions (`Conn A`, `Conn B`) executing `L1 partners FOR UPDATE -> partner_payout_profiles FOR UPDATE` for the same synthetic `pending_review` Partner | **Disposable synthetic Partner + profile** *(cannot observe cross-connection post-commit status `verified` inside uncommitted rollback; clean up test rows in `finally`)* | First commits `pending_review -> verified`; second blocks on `L1`, wakes up after first commits, reads `kyc_status = 'verified'`, and rejects cleanly with `409 INVALID_PAYOUT_TRANSITION` (only `1` audit row created) |
| **C3** | **Concurrent Admin `/verify` vs Partner `PUT /payout-profile` Race** | Launch `Conn A` (`Admin verify` holding `L1` pause/update) overlapping with `Conn B` (`Partner PUT` editing PAN/account) | **Disposable synthetic Partner + profile** *(tests committed state serialization; clean up in `finally`)* | `L1 partners FOR UPDATE` strictly serializes execution: no lost update, no stale `verified` badge remaining over newly edited PII (if Admin wins first, Partner `PUT` resets `kyc_status` back to `pending_review`; if Partner wins first, Admin verifies committed state or sees updated payload atomically) |
| **C4** | **Audit Failure Rollback on `/verify` & `/reject`** | Within real staging DB transaction on synthetic `pending_review` profile: execute status `UPDATE` -> trigger deliberate error (e.g., invalid constraint / mocked throw inside DB callback) on `partner_kyc_audit_logs` insert -> `ROLLBACK` | **Transaction `ROLLBACK` verified** *(plus disposable synthetic profile created pre-test & deleted in `finally`)* | Transaction rolls back cleanly; re-query shows `kyc_status` still `'pending_review'`, `verified_by = NULL`, `verified_at = NULL` |
| **C5** | **Audit-Before-Decrypt Failure on `/reveal`** | Within real staging DB transaction: attempt `partner_kyc_audit_logs` insert designed to fail before `PayoutPiiCryptoService.decrypt` step | **Transaction `ROLLBACK` verified** | Transaction aborts prior to decryption invocation; zero plaintext PII returned and zero orphaned audit rows exist |
| **C6** | **Audit Append-Only Trigger Verification (`partner_kyc_audit_logs` / `0078`)** | Attempt `UPDATE` and `DELETE` against a disposable row in `public.partner_kyc_audit_logs` as backend `postgres`/`service_role` session | **`ROLLBACK` / error assertion** *(note: `partner_kyc_audit_logs` row itself may remain or require pre-decided staging cleanup namespace handling; wait — if `DELETE` is blocked by trigger, creating an irreversible staging audit row during automated CI requires either a dedicated `test_` partner left intact for staging QA OR rolling back the initial `INSERT` transaction if tested within a savepoint! Use **`SAVEPOINT` -> `INSERT` -> `SAVEPOINT` -> `UPDATE`/`DELETE` (fails with SQLSTATE `23001`) -> `ROLLBACK TO SAVEPOINT` -> `ROLLBACK`** so zero permanent rows remain in staging!)* | Both `UPDATE` and `DELETE` fail with PostgreSQL `restrict_violation` (`SQLSTATE 23001`), while `ROLLBACK` inside enclosing transaction leaves `0` synthetic staging rows behind |

*(Notice the critical distinction in **C6**: testing an append-only `DELETE`-blocking trigger using `SAVEPOINT` + `ROLLBACK` avoids stranding undeletable synthetic rows inside staging tables guarded by `ON DELETE RESTRICT`!)*

---

## 9. Business Decision Register (`BDR-01` – `BDR-10`) Dependency Matrix

Live staging `public.financial_policy_registry = 0` (`policy_approved_cnt = 0`). Zero business rules are assumed or hardcoded in this blueprint.

| BDR ID | Policy Subject *(Per Existing Architecture Blueprint)* | Blocks Prerequisite Remediation (`0078` / RLS / RBAC / Staging Concurrency)? | Blocks P2C.4B.2 Code / Staging Test? | Blocks Production Activation? | Guardrail Until Approved |
|---|---|---|---|---|---|
| **`BDR-07`** | KYC mandatory PAN / exemption rules, proof requirements, review SLA, dual-step KYC policy, `/reveal` reason allowlist, PII retention/erasure timeline | **NO** for `0078` triggers & RLS lockdown; **DECISION NEEDED** for Option A vs Option B two-actor KYC review (`Gate #3`) | **Partial Gate:** State machine `pending_review -> verified/rejected` & `/reveal` with bounded audit reason can be coded **ONLY IF** Option A vs Option B is chosen; **MUST NOT invent** PAN-exempt thresholds, auto-approval, SLA hours, or retention/erasure jobs | **YES (`BLOCKED`)** | Require `pan_encrypted !== null` for KYC verify; treat `reason` as mandatory `AuditReasonSchema` without hardcoding statutory rules |
| **`BDR-09`** | Settlement & verification rail (Manual NEFT/IMPS + `/reveal` vs RazorpayX Fund Account / penny-drop) | **NO** | **No** *(for manual `bank_destination` verify using nullable `verification_provider_ref`; DO NOT integrate RazorpayX APIs)* | **YES (`BLOCKED`)** for automated bank check & settlement | Keep automated penny-drop disabled |
| **`BDR-06`** | TDS withholding (`Sec. 194H`, `Sec. 206AA` missing-PAN withholding) | **NO** | **NO** | **YES (`BLOCKED`)** for P2C.4C payouts | No TDS calculations in P2C.4B |
| **`BDR-01`–`BDR-05`, `BDR-08`, `BDR-10`** | Minimum payout thresholds, hold window, clawbacks, settlement frequency, tax invoices | **NO** | **NO** | **YES (`BLOCKED`)** for P2C.4C settlement | Completely out of P2C.4B.2 scope |

---

## 10. Safe Implementation Sequence & Gate Checklist

1. **Gate Approval Step (User Review — Current Point):** Review this blueprint (`P2C.4B.2A`) and grant explicit decisions on Authorization Gates #1–#5 (Section 12).
2. **PR / Step 1 — Additive Security Migration `0078` + `schema.prisma` Sync (Only After Approval):**
   - Create `supabase/migrations/0078_admin_kyc_audit_and_rls_hardening.sql`:
     - Add `public.partner_kyc_audit_logs` + `fn_guard_partner_kyc_audit_append_only` (`BEFORE UPDATE OR DELETE` trigger raising `restrict_violation`) + composite FK `fk_kyc_audit_profile_partner`.
     - Revoke `anon`/`authenticated` DML & drop `admins_all_payout_profiles` and `admins_all_payout_audit_logs` (Option A backend-only boundary) + clean up `anon`/`authenticated` `UPDATE`/`DELETE`/`TRUNCATE` on `public.audit_logs`.
     - Add `bank_verified_by` / `bank_verified_at` (and `reviewed_by` / `reviewed_at` if Option B approved) to `partner_payout_profiles` + CHECK constraints matching `0077` pattern.
   - Sync `backend/prisma/schema.prisma` cleanly (`prisma db pull` verification / strict diff) and migrate P2C.4B.1 `PartnerPayoutProfileService` audit inserts to `partner_kyc_audit_logs` + re-run P2C.4B.1 tests (`8/8` + `90/90`).
3. **PR / Step 2 — `PayoutRbacService` Enhancement & Staging RBAC/Concurrency Verification (Only After Approval):**
   - Add `PayoutRbacService.assertReviewerNotSameAsApprover` + unit tests.
   - Seed `public.permissions` (the `9` `PAYOUT_*` codes) & `public.roles`/`role_permissions`, provision synthetic staging operator test identities (Section 7), and execute the 6-scenario staging live PostgreSQL concurrency suite (`C1`–`C6`), followed by staging synthetic cleanup.
4. **PR / Step 3 — Phase P2C.4B.2 Implementation (Only After Steps 1–2 Green & Final Re-Authorization):**
   - Implement `AdminPayoutProfileService`, `AdminPayoutProfileController`, `/api/admin/payout-profiles*` routes, `/reveal` (`no-store`, `PAYOUT_KYC_REVEAL`, audit-before-decrypt), and execute the full 17-item mocked + live staging verification suite.

---

## 11. Rollback & Recovery Considerations

| Target Layer | Rollback Strategy | Constraints / Precautions |
|---|---|---|
| **Migration `0078` DDL (`partner_kyc_audit_logs`, columns, RLS)** | Provide an explicit pre-tested down/rollback script: restore `admins_all_payout_profiles` ONLY if an external dependency unexpectedly required PostgREST access (unlikely since frontend has 0 usages), drop added nullable columns, and **archive** rather than destructively dropping `partner_kyc_audit_logs` if real KYC records were written. | Never blindly `DROP TABLE partner_kyc_audit_logs` once real staging/prod audit events exist; `ON DELETE RESTRICT` + append-only triggers protect committed audit evidence intentionally. |
| **Staging Synthetic RBAC Operators & Roles** | Remove synthetic `user_permissions`, `role_permissions`, `user_roles`, `admin_profiles`, and test users tracked by explicit `<STAGING_TEST_*>` IDs. | Leave the `20` pre-existing `admin` users, `1` pre-existing `super_admin` (`admin_profiles`), `1` pre-existing `partners` row, and `public.financial_policy_registry = 0` untouched. |
| **Disposable Staging Concurrency Test Rows** | Execute `C1`–`C5` cleanups in `try { ... } finally { ... }` blocks scoped strictly to synthetic `<runId>` records; use **`SAVEPOINT` + `ROLLBACK`** for `C6` append-only trigger tests so committed audit tables stay clean. | If a `C2`/`C3` test inserts into `partner_kyc_audit_logs` with `ON DELETE RESTRICT`, test `C6` via `ROLLBACK` and clean up `C2`/`C3` test profiles only via dedicated staging cleanup protocol or savepoint rollback tests before inserting persistent staging audit rows. |
| **Backend Code (`PayoutRbacService`, `PartnerPayoutProfileService`)** | Standard Git revert restores P2C.4B.1 prior state cleanly without altering DB schemas or `.env`. | Re-run P2C.4B.1 regression tests (`partner-payout-profile-p2c4b1.test.ts`) after any rollback. |

---

## 12. Explicit User Authorization Gates Required Next

Nothing in this blueprint will be executed until you explicitly approve the following gates:

1. **Gate #1 — Migration `0078` DDL Authorization:** Authorize creating and applying additive SQL migration `0078` (`public.partner_kyc_audit_logs` per **Approach B**, **Option A** backend-only RLS revocation on `partner_payout_profiles` / `partner_payout_audit_logs` / `partner_kyc_audit_logs`, `audit_logs` grant tightening, and `bank_verified_by`/`bank_verified_at`), plus updating P2C.4B.1 `PartnerPayoutProfileService` audit writes and `schema.prisma`.
2. **Gate #2 — `PayoutRbacService` Guard Addition:** Authorize adding `assertReviewerNotSameAsApprover` + unit tests to [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts).
3. **Gate #3 — KYC Review Model (`BDR-07` Scope Decision):** Confirm **Option A (single-step non-self Admin `verify`)** vs **Option B (two-actor `reviewed_by !== verified_by` + adding `reviewed_by`/`reviewed_at` columns in `0078`)** for P2C.4B.2 staging/initial behavior, recognizing full production `BDR-07` policy compliance remains blocked on Legal/CA/Business sign-off.
4. **Gate #4 — Staging Permission Seeding & Test-Operator Authorization:** Authorize seeding the `9` `PAYOUT_*` rows in `public.permissions`/`public.role_permissions` and creating isolated staging test operators (`financial_reviewer`, `financial_approver`, `settlement_operator`, deny-override test user) on staging `oeqhtwianluoghquplkl`.
5. **Gate #5 — Live Staging PostgreSQL Concurrency Execution:** Authorize running the non-destructive / self-cleaning concurrent PostgreSQL test suite (`C1`–`C6`) against staging `oeqhtwianluoghquplkl` (`PostgresApiRateLimitStore`, `FOR UPDATE` races, audit-rollback verification, append-only trigger check).

---

## 13. Final Readiness Verdict

| Readiness Pillar | Current Status | Rationale |
|---|---|---|
| **P2C.4B.2A Blueprint & Architecture Design** | **`PASSED`** | Complete, evidence-verified remediation design covering audit immutability, RLS hardening, SoD, minimal schema deltas, RBAC UAT plan, and staging concurrency plan |
| **Security Prerequisites Before P2C.4B.2 Code** | **`BLOCKED`** | Audit-log immutability (`FAILED`), generic `is_admin()` PostgREST RLS exposure (`FAILED`), reviewer-vs-approver helper absence (`FAILED` for 2-step), staging RBAC seeding (`BLOCKED`), and live staging concurrency (`NOT VERIFIED`) remain open pending user authorization |
| **Staging Multi-Operator UAT Readiness** | **`BLOCKED`** | Only `1` `super_admin` exists; `permissions = 0`, `role_permissions = 0`, `user_permissions = 0` |
| **Production Compliance & Legal Go-Live** | **`BLOCKED`** | `BDR-07` and `BDR-01..10` (`financial_policy_registry = 0`) remain unapproved |
| **Direct Frontend Client Impact** | **`NOT APPLICABLE`** | Verified `0` frontend direct queries to `partner_payout_profiles`, `partner_payout_audit_logs`, or `audit_logs` |

**Overall Verdict:** **`BLOCKED` (Ready for Prerequisite Remediation Execution Upon Explicit User Authorization of Gates #1–#5)** — Zero application files, Prisma schemas, SQL migrations, `.env` values, or staging database objects/rows were modified during Phase P2C.4B.2A.
