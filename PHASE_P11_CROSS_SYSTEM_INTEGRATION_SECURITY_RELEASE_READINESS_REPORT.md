# PHASE P11 — CROSS-SYSTEM INTEGRATION, SECURITY VALIDATION & RELEASE READINESS REPORT

**Project:** Prefix4Mock — Partner & Expert Unified Ecosystem  
**Phase Type:** Integration Verification, Security Hardening, Regression & Release Readiness  
**Generated At:** 2026-12-07T06:51:00Z  
**Overall Phase P11 Verdict:** **PARTIAL** *(All 22 backend suites [260/260 checks], all 10 frontend suites [44/44 checks], TypeScript builds, and ESLint pass cleanly after cross-system fixes; **live staging DB, live Supabase Auth/RLS, live Razorpay sandbox webhooks, and live browser UAT are `NOT VERIFIED`** due to offline DNS isolation [`ENOTFOUND` on `db.oeqhtwianluoghquplkl.supabase.co` and `oeqhtwianluoghquplkl.supabase.co`], unapplied blueprint migrations `0079`/`0080`/`0081`, and unapproved financial policies `POL-001..POL-030` & `BDR-01..BDR-10`.)*

---

## 1. Executive Cross-System Readiness Verdict

| Area | Verification Scope Completed | Live Staging / Gateway Status | Status |
|---|---|---|---|
| **Express + Next.js Routing & Proxies** | Audited `app.ts`, `next.config.ts`, `backend-proxy.ts`, `/api/webhooks/razorpay/route.ts`; fixed missing forwarded headers, binary PDF headers, sanitized `502` errors, `cookies()` fallback | Direct HTTP calls to live Next/Express containers in staging **NOT VERIFIED** | **PASS (In-Process / Hardened)** |
| **Webhook Middleware & Gateway Integrity** | Real `createApp()` pipeline (`express.raw` + `WebhookController`) tested for invalid HMAC (`401`), raw-byte replay idempotency (`duplicated: true`), malformed JSON (`400`), standard JSON routes (`404`) | Live Razorpay staging webhook delivery **NOT VERIFIED** | **PASS (In-Process Express)** |
| **Auth, RBAC & Tenant Isolation (9 Roles)** | Verified Mode A (`isPartnerOnly`, `user_roles = []`), Mode B (`verified` Expert), suspended/terminated partner mid-session `403`, generic Admin `403` on `PAYOUT_*`, PDF IDOR `403`, Two-Actor separation `409` | Live staging Postgres RBAC tables & RLS policies **NOT VERIFIED** | **PASS (Unit / Mocked DB)** |
| **Database & Migration Readiness (`0077`–`0081`)** | Verified `0077` & `0078` DDL, indexes, triggers (`fn_guard_partner_payout_immutability`, `fn_guard_partner_kyc_audit_append_only`), and Prisma `schema.prisma`; confirmed blueprint migrations `0079`, `0080`, `0081` remain **unapplied** | Live `schema_migrations` / `pg_constraint` / `pg_indexes` introspection **NOT VERIFIED** | **PARTIAL (`0079`–`0081` Pending)** |
| **Concurrency & Lock Order (`L1 -> L5`)** | Verified monotonic `L1 -> L2 -> L3 -> L4a -> L4b -> L5` lock trace, single active payout `409`, rejection/clawback release, idempotency replay | Multi-worker PostgreSQL row-lock contention **NOT VERIFIED** | **PASS (Sandbox State)** |
| **Admin Subscription UI <-> Backend Contracts** | Fixed real runtime envelope crash in `SubscriptionManagementClient.tsx` (`[...billingInvoices]`, `[...payments]`), `PUT` settings mismatch, bounded `AdminController.getBilling`/`getPayments` (`take <= 500`) | Live browser UI click-through **NOT VERIFIED** | **PASS (Source + SSR + Unit)** |
| **Financial Policies & Live Payout Settlement** | `POL-001..POL-030` remain `pending_review`; `BDR-01..BDR-10` remain unapproved; `UnapprovedSettlementAdapter` fails closed (`403`) | Intentionally gated off for UAT safety | **LOCKED (Fail-Closed)** |

---

## 2. Cross-System Architecture & Dependency Matrix

| Subsystem | Upstream Entry Point | Backend Guard / Middleware | Authoritative Service / State Machine | Primary DB Tables / Constraints | Downstream Consumer |
|---|---|---|---|---|---|
| **Auth & Mode A/B Identity** | `/api/auth/*`, `/api/partner/*` | `requireAuth`, `SessionService.verifySessionToken`, `verifyPartnerAuthorization` | `SessionService`, `PartnerService`, `AdminPartnerController` | `public.users`, `user_sessions`, `user_roles`, `partners` (`unique(user_id)`) | `AuthProvider.tsx`, `dashboardRoute.ts`, `PartnerDashboardView.tsx` |
| **Referral & Coupon Attribution** | `/api/referrals/*`, `/api/coupons/*`, `/api/subscription/verify-payment` | `requireAuth`, coupon/referral validation | `ReferralService`, `PaymentAttributionService` (`parseSharePercentageToBps`) | `coupons`, `referral_attributions`, `partner_payment_attributions`, `partner_earnings` (`uq_partner_earnings_payment`) | `PartnerReferralsTab.tsx`, `PartnerCouponsTab.tsx`, `PartnerPerformanceTab.tsx` |
| **Subscription & Webhooks** | `/api/subscription/*`, `/api/webhooks/razorpay`, `/api/webhooks/payment` | `express.raw({ type: "application/json" })` on `/api/webhooks`, HMAC timing-safe verify | `SubscriptionService`, `SubscriptionLifecycleStateMachine`, `SubscriptionPaymentRecoveryService` | `user_subscriptions` (`idx_user_subscriptions_user_status`), `payments`, `razorpay_webhook_events`, `webhook_processing_jobs`, `payment_state_transitions` | Student billing UI, `AdminSubscriptionPaymentOpsSection.tsx` |
| **Billing, Invoices & PDFs** | `/api/subscription/invoices/:id/pdf`, `/api/admin/financial-operations/billing-integrity*`, `/api/admin/subscription/billing` | `requireAuth`, `requireAdmin`, `requirePayoutCapability(PAYOUT_READ)`, `Cache-Control: no-store` | `BillingInvoiceIntegrityService`, `AdminController`, `SubscriptionController` | `billing_invoices` (`unique(invoice_id)`, `unique(payment_id)`), `payment_refunds` | `SubscriptionManagementClient.tsx`, Admin Billing Integrity tab |
| **Partner KYC & Payout Security** | `/api/partner/payout-profile*`, `/api/admin/partners/kyc*` | `requireAuth`, `verifyPartnerAuthorization`, `createFinancialCsrfGuard`, `PostgresApiRateLimitStore`, Two-Actor guard | `PartnerPayoutProfileService`, `PayoutPiiCryptoService` (`AES-256-GCM + AAD`), `PayoutRbacService` | `partner_payout_profiles`, `partner_kyc_audit_logs` (`trg_guard_partner_kyc_audit_append_only`) | Partner Payout Settings, Admin Partner KYC Console |
| **Payout Workflow, Reversals & Recon** | `/api/partner/payouts`, `/api/partner/earnings`, `/api/admin/financial-operations/*` | Fail-closed policy & adapter gate (`POL-019`, `POL-025`, `MIGRATION_0079_REQUIRED`, `UnapprovedSettlementAdapter`) | `PartnerPayoutEligibilityService`, `PartnerPayoutWorkflowService`, `RefundReversalService`, `PartnerLedgerReconciliationService` | `partner_payouts` (`uq_partner_payouts_active_lock`, `trg_guard_partner_payout_immutability`), `partner_payout_clawback_allocations`, `partner_payout_audit_logs` | `PartnerEarningsTab.tsx`, `AdminFinancialOperationsWorkspace` |

---

## 3. Webhook & Payment Gateway Integration Audit

1. **Middleware Ordering (`backend/src/app.ts`):**
   - `app.use("/api/webhooks", express.raw({ type: "application/json" }))` is mounted strictly **before** `app.use(express.json({ limit: "15mb" }))`.
   - Verified in-process via `createApp()` in `cross-system-integration-p11.test.ts`:
     - Tampered `x-razorpay-signature` returns `401` (`WEBHOOK_SIGNATURE_INVALID`) using `req.body` Buffer.
     - Valid HMAC returns `200 { received: true }`; duplicate replay with same `x-razorpay-event-id` returns `200 { received: true, duplicated: true }`.
     - Malformed raw JSON returns `400` (`Malformed JSON webhook payload`) without leaking stack traces or DB details.
     - Standard non-webhook JSON routes (`/api/nonexistent-p11-probe`) continue parsing JSON cleanly via `express.json`.
2. **Next.js Webhook Route (`frontend/app/api/webhooks/razorpay/route.ts`) Audit & Fix:**
   - **Finding Fixed:** Previously read `await req.text()`, returned `500` on catch, and leaked raw `err.message`.
   - **Remediation:** Updated to preserve exact wire bytes (`new Uint8Array(await req.arrayBuffer())`), forward tracing headers (`x-request-id`, `x-correlation-id`) + `cache: "no-store"`, and sanitize upstream failure to `502 { error: "Webhook proxy failed" }`.
3. **Next.js Universal Proxy (`frontend/lib/backend-proxy.ts`) Audit & Fix:**
   - **Findings Fixed:**
     1. Omitted security/reliability headers (`idempotency-key`, `origin`, `referer`, `x-request-id`, `x-correlation-id`, gateway signature headers) on forwarded requests — breaking CSRF `Origin`/`Referer` checks and idempotent checkout forwarding if requests hit Next route handlers instead of `beforeFiles` rewrite.
     2. Non-JSON binary streams (invoice PDFs) stripped `Content-Disposition`, `Cache-Control`, `Pragma`, `Expires`, and `X-Content-Type-Options`.
     3. Upstream `502` catch returned raw `err?.message`, risking internal backend host/socket leakage.
     4. Unwrapped `cookies()` threw outside Next request AsyncLocalStorage context (unlike `http-client.ts`).
   - **Remediation:** All 4 issues fixed and verified in `frontend/tests/cross-system-integration-p11.test.tsx`.

---

## 4. Authentication, RBAC & Tenant Isolation Matrix (All 9 Roles)

Verified via middleware inspection (`auth.middleware.ts`, `admin-auth.middleware.ts`, `partner-auth.middleware.ts`, `payout-auth.middleware.ts`, `financial-csrf.middleware.ts`, `session.service.ts`) and tested across `P2C`–`P11`:

| Role / State | Partner Workspace | Financial Ops Read (`PAYOUT_READ`) | Financial KYC View (`PAYOUT_KYC_VIEW`) | Two-Actor Review / Approve | Admin Sub Billing (`requireAdmin`) | Invoice PDF (`:id/pdf`) |
|---|---|---|---|---|---|---|
| **Mode A Partner** (`isPartnerOnly: true`, `user_roles: []`) | **200 Allow** (own scope) | **403 Deny** | **403 Deny** | **403 Deny** | **403 Deny** | Own `200`, Other `403` |
| **Mode B Expert + Partner** (`verified`) | **200 Allow** (own scope) | **403 Deny** | **403 Deny** | **403 Deny** | **403 Deny** | Own `200`, Other `403` |
| **Paused / Suspended / Terminated Partner** | **403 Fail-Closed** immediately (`public.partners` live lookup) | **403 Deny** | **403 Deny** | **403 Deny** | **403 Deny** | Own billing only if session active |
| **Student / Aspirant** | **403 Deny** | **403 Deny** | **403 Deny** | **403 Deny** | **403 Deny** | Own `200`, Other `403` |
| **Expert (non-partner)** | **403 Deny** | **403 Deny** | **403 Deny** | **403 Deny** | **403 Deny** | Own `200`, Other `403` |
| **Generic Admin** (`admin` without `PAYOUT_*`) | **403 Deny** | **403 Deny** (`PayoutRbacService`) | **403 Deny** (redacted in overview) | **403 Deny** | **200 Allow** | Own / Admin scoped |
| **Financial Viewer** (`PAYOUT_READ`) | **403 Deny** | **200 Allow** | **403 Deny** | **403 Deny** | **200 Allow** (if admin) | **200 Allow** (`PAYOUT_READ` admin PDF) |
| **Financial Reviewer** (`PAYOUT_KYC_REVIEW`, `PAYOUT_REVIEW`) | **403 Deny** | **200 Allow** | **200 Allow** | Stage-1 **ONLY**; Stage-2 blocked (`409`) if same actor | Depends on `admin` role | **200 Allow** |
| **Financial Approver / Super Admin** | **403 Deny** | **200 Allow** | **200 Allow** | Stage-2 (`!= reviewer`, `!= owner`); self-action blocked | **200 Allow** | **200 Allow** |

**Important Session vs Capability Check:**
- `PayoutRbacService.getUserAuthorizationContext` queries DB directly per request (no stale capability cache); `verifyPartnerAuthorization` queries `public.partners` directly per request (immediately blocking mid-session suspended/terminated Partners, verified in `P11` test).
- `SessionService.verifySessionToken` caches verified user sessions for up to 30 seconds (`VERIFIED_CACHE_TTL_MS = 30_000`), invalidated synchronously on `revokeSession` / `revokeAllUserSessions`. Live Postgres revocation latency outside mocked store is **NOT VERIFIED**.

---

## 5. Database, Schema & Migration Readiness Audit

| Migration / Blueprint | Disk Status | Staging Status | Key Objects & Findings |
|---|---|---|---|
| `0077_partner_payout_readiness_and_locking.sql` | **Present on disk** | Previously reported applied in P2C.2B; **LIVE NOT VERIFIED in P11** | `partner_payout_profiles`, `partner_payouts` alters + `uq_partner_payouts_active_lock` + `trg_guard_partner_payout_immutability`, `partner_payout_clawback_allocations` + `uq_clawback_alloc_active_reversal`, `partner_payout_audit_logs` + append-only trigger |
| `0078_partner_kyc_security_prerequisites.sql` | **Present on disk** | Previously reported applied in P2C.4B.2B; **LIVE NOT VERIFIED in P11** | `partner_payout_profiles` review columns, `partner_kyc_audit_logs` + append-only trigger, RLS enabled |
| **`0079` Blueprint (Composite Payout FK)** | **NOT on disk** (report-only) | **UNAPPLIED** (`MIGRATION_0079_REQUIRED` active blocker in `PartnerPayoutEligibilityService`) | Adds composite FK `fk_partner_earnings_payout_partner` (`partner_earnings.(payout_id, partner_id) -> partner_payouts.(id, partner_id)`); Prisma `schema.prisma` already carries `@@unique([id, partner_id])` on `partner_payouts` & `partner_earnings` |
| **`0080` Blueprint (Billing/Refund Integrity)** | **NOT on disk** (report-only) | **UNAPPLIED** | Enforces non-negative monetary checks and refund sum ceilings at DB level (P9 report) |
| **`0081` Blueprint (Single Active Subscription)** | **NOT on disk** (report-only) | **UNAPPLIED** | Partial unique index preventing duplicate active subscriptions per `user_id` (`uq_user_subscriptions_single_active`) and webhook idempotency hardening (P10 report) |

---

## 6. Concurrency, Locking & Transaction Integrity Audit

1. **Payout & Reversal Lock Hierarchy:**
   - Both `PartnerPayoutWorkflowService` (`L1 partners -> L2 payouts -> L3 earnings -> L4a reversals -> L4b clawback_allocations -> L5 audit`) and `RefundReversalService` adhere strictly to monotonic locking order, preventing AB-BA deadlocks across concurrent payout initiation and refund clawbacks.
   - Verified deterministically in `cross-system-integration-p11.test.ts` (observed exact `["L1", "L2", "L3", "L4a", "L4b", "L5"]` trace + `409 ACTIVE_PAYOUT_IN_FLIGHT` on concurrent second initiation + earning restoration on `rejectPayoutInSandbox`).
2. **Webhook Idempotency & Subscription Transitions:**
   - `SubscriptionLifecycleStateMachine.assertTransitionAllowed` enforces strict canonical transition validation (e.g., `suspended -> active` allowed for `admin_reactivate`, `expired -> active` rejected `409`, `cancelled -> pending` rejected `409`).
   - Live PostgreSQL transactional rollback and advisory/row lock contention remain **NOT VERIFIED** due to offline database host.

---

## 7. API Contract & Frontend Integration Findings Resolved in P11

During cross-system inspection of `frontend/` and `backend/`, the following **real cross-system bugs** were found and resolved cleanly (without duplicate routes or API redesign):

1. **`frontend/components/admin/subscriptions/SubscriptionManagementClient.tsx` — Billing & Payments Envelope Crash + HTTP Method Mismatch:**
   - `AdminController.getBilling` & `AdminController.getPayments` return `{ success: true, data: [...] }` (`sendSuccess(res, array)`). Neither `next.config.ts` (`beforeFiles` rewrite) nor `backend-proxy.ts` (`!Array.isArray(data.data)`) unwraps array payloads.
   - `SubscriptionManagementClient.tsx` passed the raw response object directly to `setBillingInvoices(billingData)` and `setPayments(payData)`, causing `[...billingInvoices]` / `[...payments]` to throw `TypeError: ... is not iterable` at runtime. Also `overview`, `plans`, `subscribers`, and `settings` expected proxy-flattened shapes that broke under direct `beforeFiles` rewrites.
   - Additionally, `handleSaveSettings` called `POST /api/admin/subscription/settings`, whereas both `admin.routes.ts` and `frontend/app/api/admin/subscription/settings/route.ts` implement **`PUT`** only.
   - **Fix Applied:** Added safe envelope unwrapping (`Array.isArray(...)` + `data?.data ?? data`) across all 6 fetches and corrected `handleSaveSettings` to `method: 'PUT'`.
2. **`backend/src/controllers/admin.controller.ts` — Unbounded Billing & Payments Queries:**
   - `getBilling` and `getPayments` executed unbounded `findMany()` queries without `take`.
   - **Fix Applied:** Added bounded `take` (`Math.min(500, Math.max(1, parseInt(String(req.query.limit || "250"), 10) || 250))`), verified in `cross-system-integration-p11.test.ts`.
3. **`frontend/lib/backend-proxy.ts` & `frontend/app/api/webhooks/razorpay/route.ts`:**
   - Added missing security/tracing header forwarding, binary PDF `Content-Disposition` & `Cache-Control: no-store` header preservation, `cookies()` fallback outside request scope, raw webhook byte preservation, and sanitized `502` error responses.

---

## 8. Performance, Connection Pool & Resource Bounds Audit

- **Connection Pool (`backend/src/config/db.ts`):** `max: 20`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 10000`.
- **Pagination Bounds:** P5–P10 financial services clamp limits (`limit <= 100` / `LIMIT 500`); `AdminController.getBilling` & `getPayments` now clamped to `<= 500`.
- **Background Webhook Queue Observation:** Importing webhook modules logs `[processWebhookQueue] claim_next_webhook_job RPC failed: TypeError: fetch failed` in offline environments when Supabase HTTPS is unreachable; does not crash Express request handling.
- **Unverified Under Load:** Live query plans (`EXPLAIN ANALYZE`) and p95 latency under concurrent load remain **NOT VERIFIED** offline.

---

## 9. Staging Environment Connectivity & Configuration Report

Safe read-only preflight check (zero secrets logged):
- **Present `.env` keys:** `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CRON_SECRET`.
- **Absent `.env` keys (dev/process fallbacks apply where configured):** `DIRECT_URL: false`, `JWT_SECRET: false`, `PII_ENCRYPTION_KEY: false`. *(Must verify staging host environment variables before UAT, especially `PAYOUT_PII_KEY_VERSION`, `PAYOUT_PII_ENCRYPTION_KEY_V1`, `PAYOUT_PII_HMAC_KEY`, `JWT_ACCESS_SECRET`.)*
- **Parsed Endpoint Shapes & Live DNS Probe:**
  - `DATABASE_URL`: `postgresql://db.oeqhtwianluoghquplkl.supabase.co:5432` (`sslmode=unset`, `pgbouncer=unset`) -> DNS lookup returned **`ENOTFOUND`**.
  - `SUPABASE_URL`: `https://oeqhtwianluoghquplkl.supabase.co:443` -> DNS lookup returned **`ENOTFOUND`**.

---

## 10. Test Suites Added & Verification Evidence (Run After Final Code Edits)

### New Phase P11 Test Suites
- [cross-system-integration-p11.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/cross-system-integration-p11.test.ts) — **10 passed, 0 failed** (In-process `createApp()` Express + `express.raw()` webhook tests, Mode A & mid-session partner suspension, PDF IDOR `403`, AES-256-GCM AAD, Two-Actor separation, `UnapprovedSettlementAdapter` block, monotonic `L1->L5` locks, concurrent payout `409` + rejection release, subscription transition matrix + recovery report, CSRF `403`, bounded `take <= 500`, redactor/sanitizer, disk migration check).
- [cross-system-integration-p11.test.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/tests/cross-system-integration-p11.test.tsx) — **6 passed, 0 failed** (`forwardToBackend` headers/PDF/`502` sanitization, `/api/webhooks/razorpay` raw-byte & `502` sanitization, `SubscriptionManagementClient.tsx` envelope & `PUT` contract check, `AdminFinancialOperationsWorkspace` fail-closed SSR, `PartnerHeader`/`PartnerEarningsTab` Mode A SSR).

### Full Post-Edit Regression Verification

| Suite / Command | Scope | Result | Mode / Caveat |
|---|---|---|---|
| `cd backend && ./node_modules/.bin/tsc --noEmit` | Full backend TypeScript | **PASS (0 errors)** | Static typecheck (`eslint` binary not installed in `backend`) |
| `cd frontend && ./node_modules/.bin/tsc --noEmit` | Full frontend TypeScript | **PASS (0 errors)** | Static typecheck |
| `cd frontend && ./node_modules/.bin/eslint ...` | Modified P11 frontend files | **PASS (0 errors, 38 warnings)** | Warnings pre-existing in `SubscriptionManagementClient.tsx` & test types |
| 17 Backend P2C–P11 Suites (`p2c2b` .. `cross-system-integration-p11`) | Partner, KYC, RBAC, P3–P11 | **149 PASSED, 0 FAILED** | Unit / Mocked DB / In-process Express (`EXIT 0` across all 17) |
| 5 Core Financial & Lifecycle Suites (`phase15..17`, `phase8`, `lifecycle-revocation`) | Maturation, Recon, Governance, Gateway, Revocation | **111 PASSED, 0 FAILED** | Unit / Mocked DB (`EXIT 0` across all 5) |
| 10 Frontend UI Suites (`p2c4b3` .. `cross-system-integration-p11`) | KYC UI, Designation, Workspace, Analytics, Earnings, FinOps, Payouts, Billing, SubOps, P11 | **44 PASSED, 0 FAILED** | SSR + Mocked Fetch (`EXIT 0` across all 10) |
| Live Staging DB / Supabase / Gateway / Browser Playwright | End-to-end live infrastructure | **NOT VERIFIED** | Blocked by offline sandbox DNS + unapplied `0079..0081` + unapproved `POL/BDR` |

---

## 11. Staging UAT Go / No-Go Checklist & Preconditions

**Decision:** **NO-GO for Automated Financial Settlement / Production**; **CONDITIONAL STAGING UAT ONLY** (Read-Only Financial Ops, Subscription Checkout/Webhooks, Mode A/B Partner & Analytics) once these prerequisites execute on a network-connected staging host:

1. **Apply Authorized Database Migrations (`0079`, `0080`, `0081`):** Verify `0077`/`0078` are active in `schema_migrations`, then apply authorized composite FK (`0079`), billing constraint (`0080`), and single-active subscription index (`0081`) migrations.
2. **Verify Runtime Secrets & SSL:** Set `DATABASE_URL` with explicit `sslmode=require`, `JWT_ACCESS_SECRET` (or `JWT_SECRET`), and payout PII encryption keys (`PAYOUT_PII_KEY_VERSION`, `PAYOUT_PII_ENCRYPTION_KEY_V1`, `PAYOUT_PII_HMAC_KEY`).
3. **Seed & Audit Staging Operators Separately:** Assign at least two distinct Admin users with `financial_reviewer` vs `financial_approver` capabilities in staging DB before testing Two-Actor KYC/Payout staging flows.
4. **Live Smoke Run:** Execute webhook sandbox delivery, invoice PDF download in browser (`Chrome`), `Admin -> Subscriptions -> Billing/Payments/Settings (PUT)`, and read-only `/admin/financial-operations` tabs against connected staging DB.
5. **Keep Real Payouts & Policies Locked Until Sign-Off:** Do NOT approve `POL-001..POL-030`, `BDR-01..BDR-10`, or swap `UnapprovedSettlementAdapter` until staging UAT passes 100% and business/legal sign-off completes.
