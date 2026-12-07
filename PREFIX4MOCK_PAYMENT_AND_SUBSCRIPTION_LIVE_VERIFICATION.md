# PREFIX4MOCK — PAYMENT AND SUBSCRIPTION LIVE VERIFICATION

**Verification Date:** 2026-12-07

---

## 1. Environment & Credential Inspection

- `backend/.env` contains Test Mode Razorpay keys (`RAZORPAY_KEY_ID=rzp_test_TSu...`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `CRON_SECRET`), targeting staging Supabase `oeqhtwianluoghquplkl`.
- Staging DB counts (read-only): `subscription_plans = 1`, `coupons = 0`, `partner_payouts = 0`, plus `5` legacy synthetic `2026-11-19` payments missing invoices (`invoices = 0`).

---

## 2. Verification Matrix

| Check / Flow | Status | Evidence |
|---|---|---|
| Raw-body HMAC verification (`express.raw()`) & tampered signature rejection | **PASS** | Inspected `WebhookController.handleRazorpay` (`webhook.controller.ts:20-82`) and verified in `cross-system-integration-p11.test.ts` (Express `createApp()` pipeline rejects invalid `x-razorpay-signature` cleanly with `WEBHOOK_SIGNATURE_INVALID`). |
| Webhook duplicate event idempotency & JSON parse hardening | **PASS** | `SubscriptionService.persistWebhookEvent` & `P11` Express pipeline test confirm duplicate replay returns `{ received: true, duplicated: true }` without double activation; malformed non-JSON payload returns `400`. |
| Mock payment order creation, signature check, state transitions (`CREATED->CAPTURED`), out-of-order rejection, reconciliation | **PASS (Offline)** | Verified `test-phase8-payment-integration-readiness.ts`: **30/30 PASS** (`exit 0`). |
| Subscription lifecycle transitions (active, immediate cancel, `cancel_at_period_end`, expired, suspended, grace period, reactivation, daily expiry cron logic, download policy, role isolation) | **PASS (Offline)** | Verified `test-subscription-lifecycle-revocation.ts`: **25/25 PASS** (`exit 0`). |
| Coupon checkout validation, `portal_role` filtering, redemption & invoice creation | **PASS (Code/Unit)** | Audited `SubscriptionService.confirmPaymentAndActivate` (`subscription.service.ts:1325-1460`) and `deep-internal-integration-audit.test.ts` Test 10 (`portal_role`). |
| Cron endpoint constant-time auth guard (`CRON_SECRET`) | **PASS** | Verified `CronController` (`cron.controller.ts:13-38`, `timingSafeEqual`) and `staging-remediation-migration-readiness-p15.test.ts` Case 8. |
| Public Subscription Catalog & Public Coupons over Live Local -> Staging Proxy | **PASS (Read-Only Live)** | Verified via Playwright Chromium against `:3110` -> `:4110` -> staging: `GET /api/subscription/catalog` = `200` (`plansCount: 1`), `GET /api/subscription/coupons/public` = `200`. |
| Live Razorpay Test Mode Checkout & Cloud Webhook Delivery (`APP-09`) | **NOT EXECUTED** | Deliberately not executed to respect zero staging financial mutations and missing `APP-09` owner approval. |
| Live Subscription Expiry Cron Execution Against Staging (`APP-10`) | **NOT EXECUTED** | Deliberately not executed without `APP-10` isolated test authorization. |

---

## 3. Prerequisites to Run Live Razorpay Test Mode E2E (`APP-09` / `APP-10`)

1. Explicit owner sign-off for **APP-09** (controlled Razorpay Test Mode webhook transaction) and **APP-10** (expiry cron execution on isolated test fixture rows).
2. Staging migrations `0080` and `0081` applied so billing invoice / webhook job integrity constraints are active on Postgres.
3. Public staging HTTPS webhook endpoint registered in Razorpay Test Dashboard pointing to `/api/webhooks/razorpay` with matching `RAZORPAY_WEBHOOK_SECRET`, using a dedicated test student/aspirant account without touching production credentials.
