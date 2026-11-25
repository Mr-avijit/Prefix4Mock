# PREFIX4MOCK — PHASE 4: BILLING GRACE PERIOD, PAYMENT RETRIES & SUBSCRIPTION LIFECYCLE HARDENING REPORT

**Audit & Implementation Date:** November 25, 2026  
**System Under Test:** Prefix4Mock Monorepo (Next.js 14 Frontend / Node.js & TypeScript Backend)  
**Execution Context:** Production Hardening & Security Audit  
**Author:** Senior Software Architect, Backend Engineer, Security Engineer & QA Lead  
**Overall Status:** **PASSED (100% — 26/26 Phase 4 Tests Passed; Zero Regressions in Phase 3 & 3.1 Suites)**  

---

## 1. EXECUTIVE SUMMARY

Phase 4 of the Prefix4Mock hardening roadmap focuses strictly on **Subscription Billing Lifecycle Hardening**, including:
1. **Payment Failure Handling with Deterministic 24-Hour Billing Grace Period:** Anchored strictly to the failure timestamp (`BILLING_GRACE_PERIOD_HOURS = 24`, `BILLING_GRACE_PERIOD_MS = 86,400,000 ms`). Subsequent retries, duplicate webhook events, or user refreshes NEVER reset or extend the grace deadline.
2. **Access Preservation During Grace:** Active subscription access to mock exams and practice quizzes is preserved seamlessly during the 24-hour window, accompanied by user-facing warning notices and countdown metadata.
3. **Grace Period Expiration & Entitlement Locking:** If the 24-hour window elapses without successful payment, `EntitlementService.resolveEntitlement` authoritatively locks access with `rejectionReasonCode: "GRACE_PERIOD_EXPIRED"` and `lockedReason: "grace_period_expired"`.
4. **Payment Retry Lifecycle & Loop Prevention:** Gateway retry events increment `retry_count` in payment metadata without creating duplicate subscriptions or resetting the grace period.
5. **Payment Recovery & Immutable Audit Trail:** Successful payment confirmation (`confirmPaymentAndActivate`) resets `grace_period_end: null`, restores `status: "active"`, and re-authorizes full entitlements while preserving historical failure audit logs permanently.
6. **Payment Webhook Processing & Idempotency:** Implemented HMAC-SHA256 signature verification, deduplication against `razorpay_webhook_events`, and out-of-order delivery protection to prevent late failure events from downgrading paid/captured subscriptions.
7. **Daily Subscription Expiry Cron Hardening:** Refactored `runDailySubscriptionCron` so that Step 1 excludes `grace_period` subscriptions from premature expiry before their 24-hour deadline; Step 1b authoritatively expires grace subscriptions only when `grace_period_end <= NOW()`.
8. **Role Isolation & Compatibility:** Verified strict entitlement isolation for both Student and Aspirant subscriptions.
9. **Admin Visibility & Lifecycle Observability:** Exposed a read-only diagnostic endpoint (`GET /api/admin/subscriptions/users/:userId/lifecycle`) guarded by `requireAdmin` to inspect grace period status, payment history, retry metrics, and audit logs with zero manual mutation controls.
10. **UI Warning & Lock States:** Integrated grace period warning banners and post-grace locking notices into `AccessRestrictionBanner.tsx` and `UserSubscriptionPortal.tsx`.

---

## 2. PRE-IMPLEMENTATION AUDIT & ROOT CAUSE ANALYSIS

### 2.1 Database Schema State
Prisma schema inspection (`backend/prisma/schema.prisma`) verified that the required columns and enum types were already present in the schema:
- `user_subscriptions.status`: `subscription_status_enum` already includes `grace_period`, `active`, `expired`, `cancelled`, and `pending`.
- `user_subscriptions.grace_period_end`: `DateTime? @db.Timestamptz(6)` exists.
- `user_subscriptions.payment_status`: `String?` exists.
- `payments.status`: `payment_status_enum` includes `created`, `pending`, `paid`, `failed`, `refunded`, etc.
- `payments.metadata`: `Json?` exists.
- `subscription_audit_logs`, `razorpay_webhook_events`, and `webhook_processing_jobs` exist for auditing and deduplication.

> [!NOTE]
> **Zero Database Migrations Required:** Because all necessary columns and enums existed, Phase 4 required zero Prisma schema migrations or Supabase DDL alterations, preserving database stability.

### 2.2 Root Causes Identified Prior to Phase 4
| Defect ID | Component | Defect Description | Impact | Remediation in Phase 4 |
| :--- | :--- | :--- | :--- | :--- |
| **P4-BUG-1** | `SubscriptionService.processWebhookEventById` | On `payment.failed`, the service assigned `status: 'failed'` (an invalid enum value in PostgreSQL) and immediately killed the subscription. | Users lost access instantly upon card decline without any grace period; DB enum errors occurred. | Implemented `handlePaymentFailure` with 24-hour grace window and valid enum `grace_period`. |
| **P4-BUG-2** | `SubscriptionService.runDailySubscriptionCron` | Step 1 queried `.in('status', ['active', 'grace_period', 'renewal_pending']).lt('ends_at', isoNow)`. | Subscriptions entering grace after `ends_at` were prematurely killed within minutes by the cron job. | Excluded `grace_period` from Step 1; introduced Step 1b that checks `grace_period_end <= NOW()`. |
| **P4-BUG-3** | `SubscriptionService.processWebhookEventById` | On `subscription.pending`, computed `Date.now() + graceDays * ...`, resetting the grace period on every event. | Retried webhooks extended the grace period indefinitely. | Anchored grace period strictly to original `grace_period_end`; duplicate events retain existing deadline. |
| **P4-BUG-4** | `EntitlementService.resolveEntitlement` | Only evaluated `ends_at: { gt: now }`, ignoring subscriptions in `grace_period` whose original `ends_at` had elapsed. | Users in active grace were blocked by the entitlement engine. | Extended query to evaluate `grace_period` subscriptions and verify `grace_period_end > now`. |
| **P4-BUG-5** | `EntitlementService` | Lacked explicit rejection reason code for expired grace periods. | Generic `NO_ACTIVE_ENTITLEMENT` was returned instead of informative grace expiration context. | Added `GRACE_PERIOD_EXPIRED` rejection code and user guidance. |
| **P4-BUG-6** | `AccessRestrictionBanner.tsx` | Did not recognize `paid_grace_period` or `GRACE_PERIOD_EXPIRED`. | Users received generic lock banners without grace warnings or retry actions. | Added amber grace period warning banner and rose payment required banner. |

---

## 3. ARCHITECTURE & IMPLEMENTATION DETAILS

```mermaid
flowchart TD
    A[Payment Failure / Gateway Webhook] --> B{Existing Status?}
    B -->|Already Paid / Captured| C[Ignore Event / Prevent Downgrade]
    B -->|Active or Pending| D[Check grace_period_end]
    D -->|Already set| E[Retain Existing Deadline - No Reset]
    D -->|Not set| F[Set grace_period_end = failureTime + 24 Hours]
    F --> G[Update user_subscriptions status = 'grace_period']
    E --> G
    G --> H[Log Audit: billing_grace_period_started]
    
    H --> I[User Requests Assessment]
    I --> J{EntitlementService.resolveEntitlement}
    J -->|NOW < grace_period_end| K[Grant Access: isAuthorized = true, isGracePeriod = true]
    J -->|NOW >= grace_period_end| L[Deny Access: isAuthorized = false, code = 'GRACE_PERIOD_EXPIRED']
    
    K --> M[User Retries Payment]
    M -->|Payment Succeeded| N[confirmPaymentAndActivate]
    N --> O[status = 'active', payment_status = 'paid', grace_period_end = null]
    O --> P[Log Audit: subscription_recovered]
    P --> Q[Restore Full Unlimited Access]
```

### 3.1 Deterministic 24-Hour Grace Period Engine
In `backend/src/services/subscription.service.ts`:
- Defined constants:
  ```typescript
  public static readonly BILLING_GRACE_PERIOD_HOURS = 24;
  public static readonly BILLING_GRACE_PERIOD_MS = 24 * 60 * 60 * 1000;
  ```
- Implemented `handlePaymentFailure(params)`:
  - Verifies payment record and checks for out-of-order event delivery (if payment is already `paid` or `captured`, the event is ignored to prevent race-condition downgrading).
  - Determines failure timestamp (`params.eventTimestamp || now`).
  - Strict Timestamp Invariant: If subscription is already in `grace_period` with an existing `grace_period_end`, the deadline is preserved without resetting or extending the timer.
  - Updates `user_subscriptions`: sets `status: 'grace_period'`, `payment_status: 'failed'`, and `grace_period_end`.
  - Increments `retry_count` in payment metadata.
  - Inserts immutable record in `subscription_audit_logs`.

### 3.2 Subscription Access During Grace Window
In `backend/src/services/entitlement.service.ts`:
- `resolveEntitlement` queries candidate subscriptions with `status: { in: ["active", "grace_period", "cancel_at_period_end"] }`.
- When `graceSub.status === "grace_period"`:
  - If `grace_period_end > now`: evaluates `isGraceActive = true`.
  - Sets `isAuthorized: true`, `accessType: "PAID_SUBSCRIPTION"`, `canAttemptMock: true`, `canAttemptQuiz: true`.
  - Appends `activeSubscriptionDetails`:
    ```typescript
    isGracePeriod: true,
    gracePeriodEnd: graceEnd.toISOString(),
    graceRemainingMs,
    warningMessage: `Payment failure recorded. Access will remain active under the 24-hour billing grace period until ${graceEnd.toISOString()}. Please complete payment to avoid service interruption.`
    ```
- `getAuthoritativeSubscriptionEntitlement` returns `state: "GRACE_PERIOD"` with remaining minutes and warning details.

### 3.3 Grace Period Expiration & Entitlement Locking
- When `graceSub.status === "grace_period"` and `grace_period_end <= now`:
  - `resolveEntitlement` authoritatively rejects access:
    ```typescript
    return {
      isAuthorized: false,
      accessType: "NONE",
      role,
      userId,
      canAttemptMock: false,
      canAttemptQuiz: false,
      canAttemptAssessment: false,
      isLocked: true,
      lockedReason: "grace_period_expired",
      rejectionReasonCode: "GRACE_PERIOD_EXPIRED",
      rejectionMessage: "Your 24-hour billing grace period has expired following payment failure. Access to assessments is locked until payment is completed.",
    };
    ```
  - `getAuthoritativeSubscriptionEntitlement` returns `state: "PAYMENT_FAILED"`.

### 3.4 Payment Recovery Lifecycle
In `SubscriptionService.confirmPaymentAndActivate`:
- Optimistically locks payment record to prevent double activation.
- Updates `user_subscriptions`:
  ```typescript
  status: 'active',
  payment_status: 'paid',
  grace_period_end: null,
  ```
- Creates immutable audit log: `subscription_recovered` ("Payment confirmed. Grace period cleared and subscription restored to active status.").
- All previous failure logs and payment retry records remain intact for accounting and dispute resolution.

### 3.5 Payment Webhook Processing & Idempotency
- **Signature Verification:** Computes HMAC-SHA256 of raw request body using `RAZORPAY_WEBHOOK_SECRET` and performs constant-time comparison against `x-razorpay-signature`.
- **Deduplication:** Queries `razorpay_webhook_events` by `event_id`. If record exists with `status: "processed"` or `status: "ignored"`, immediately returns 200 OK without re-executing logic.
- **Out-of-Order Delivery Protection:** If `payment.failed` arrives after a payment has already been marked `paid` or `captured`, `handlePaymentFailure` detects `status === 'paid'` and ignores the failure event (`status: 'ignored_already_paid'`).

### 3.6 Daily Subscription Expiry Cron Job Logic
In `SubscriptionService.runDailySubscriptionCron`:
- **Step 1:** Queries `status: { in: ['active', 'renewal_pending'] }` and `ends_at < NOW()`. (Explicitly excludes `grace_period` to prevent premature expiration during the 24h grace window).
- **Step 1b:** Queries `status: 'grace_period'` and `grace_period_end <= NOW()`. Subscriptions are only transitioned to `expired` after their full 24-hour grace window has elapsed.

### 3.7 Admin Subscription Lifecycle Observability
- Added `AdminSubscriptionService.getUserSubscriptionLifecycle(userId)`:
  - Fetches user identity, role, account status, and entitlement status.
  - Formats active/grace subscription details including `gracePeriodEnd`, `isGraceActive`, and `isGraceExpired`.
  - Formats payment failure diagnostics: `reason`, `failedAt`, and `retryCount`.
  - Formats recovery state: `isRecovered` and `lastPaidAt`.
  - Returns recent payments and immutable audit logs.
- Added controller `AdminSubscriptionController.getUserSubscriptionLifecycle`.
- Mounted route `GET /api/admin/subscriptions/users/:userId/lifecycle` in `adminSubscriptionRouter` under centralized `requireAdmin` guard.
- Strict Invariant: **Read-only endpoint with zero manual mutation controls.**

### 3.8 Frontend UI Updates
1. `frontend/types/user-subscription.ts`:
   - Added `grace` metadata to `UserSubscriptionDetailsResponse`:
     ```typescript
     grace?: {
       isActive: boolean;
       gracePeriodEnd: string | null;
       remainingHours: number;
       warningMessage: string | null;
     } | null;
     ```
2. `frontend/components/subscription/AccessRestrictionBanner.tsx`:
   - **Active Grace Warning:**
     - Title: *"Payment Failed — Your Access Is Temporarily Active"*
     - Description: Explains that access remains active for 24 hours under the billing grace period.
     - Badge: *"Grace Period Active (24h Window)"* (Amber: `bg-amber-500/10 border-amber-500/20 text-amber-600`)
     - Button: *"Complete Payment / Retry"*
   - **Expired Grace Lock:**
     - Title: *"Subscription Payment Required"*
     - Description: Explains that the 24-hour grace period has ended and payment is required.
     - Badge: *"Payment Required"* (Rose: `bg-rose-500/10 border-rose-500/20 text-rose-600`)
     - Button: *"Renew Subscription"*
3. `frontend/components/subscription/UserSubscriptionPortal.tsx`:
   - Embedded grace warning alert banner within the active subscription card displaying remaining hours and warning copy when `details?.grace?.isActive` is true.

---

## 4. TEST EXECUTION & VERIFICATION RESULTS

### 4.1 Phase 4 Scoped Test Suite (`backend/src/tests/test-phase4-billing-grace-period.ts`)
Executed with TypeScript tsx runner:
```bash
./backend/node_modules/.bin/tsx backend/src/tests/test-phase4-billing-grace-period.ts
```

| Case # | Category | Test Description | Result |
| :---: | :--- | :--- | :---: |
| **01** | Grace Calculation | SubscriptionService defines exact 24-hour constant (86,400,000 ms) | **PASS** |
| **02** | Grace Calculation | Initial payment failure anchors grace period to failure time + 24h | **PASS** |
| **03** | Grace Calculation | Subsequent failure events do not extend or reset existing grace_period_end | **PASS** |
| **04** | Access During Grace | Subscription with future grace_period_end is active during grace window | **PASS** |
| **05** | Access During Grace | Active grace period retains full mock & quiz access with warning notice | **PASS** |
| **06** | Access During Grace | Authoritative subscription entitlement engine classifies state as 'GRACE_PERIOD' | **PASS** |
| **07** | Grace Expiration Lock | Expired grace period strictly locks access with GRACE_PERIOD_EXPIRED code | **PASS** |
| **08** | Grace Expiration Lock | Authoritative subscription entitlement engine classifies expired grace as 'PAYMENT_FAILED' | **PASS** |
| **09** | Retry Tracking | Payment failure increments retry_count counter in metadata | **PASS** |
| **10** | Retry Tracking | Payment retry preserves original grace period deadline without extension | **PASS** |
| **11** | Payment Recovery | Successful payment restores active status and clears grace_period_end to null | **PASS** |
| **12** | Payment Recovery | Entitlement resolution reflects full recovered status with no grace warnings | **PASS** |
| **13** | Payment Recovery | Historical failure and recovery audit logs remain immutable and fully auditable | **PASS** |
| **14** | Webhook & Idempotency | Webhook HMAC-SHA256 signature verification validates authentic payloads | **PASS** |
| **15** | Webhook & Idempotency | Webhook signature verification rejects tampered or mismatched payloads | **PASS** |
| **16** | Webhook & Idempotency | Duplicate webhook events are idempotently detected and rejected | **PASS** |
| **17** | Webhook & Idempotency | Out-of-order failure event is safely ignored when payment was already captured | **PASS** |
| **18** | Daily Cron Logic | Step 1 of daily cron excludes 'grace_period' subscriptions from premature expiry | **PASS** |
| **19** | Daily Cron Logic | Step 1b of daily cron expires grace subscriptions only when grace_period_end <= now | **PASS** |
| **20** | Role Isolation | Student subscription preserves student access during billing grace period | **PASS** |
| **21** | Role Isolation | Aspirant subscription preserves aspirant access during billing grace period | **PASS** |
| **22** | Role Isolation | Cross-role subscription plan boundary strictly blocks unauthorized plan application | **PASS** |
| **23** | Admin Visibility | verifyAdminAuthorization middleware rejects non-admin users with 403 Forbidden | **PASS** |
| **24** | Admin Visibility | verifyAdminAuthorization middleware permits verified admin users to proceed | **PASS** |
| **25** | Admin Visibility | Admin lifecycle diagnostic payload adheres to structured read-only contract | **PASS** |
| **26** | Financial Safety | Financial invariants strictly verified: liability ₹0.00, zero approved policies, payouts disabled | **PASS** |

**Summary: 26 / 26 PASSED (100% Execution Success)**

---

### 4.2 TypeScript Type Compilation Verification
Executed TypeScript checks across both backend and frontend:
```bash
./backend/node_modules/.bin/tsc --noEmit -p backend/tsconfig.json && ./frontend/node_modules/.bin/tsc --noEmit -p frontend/tsconfig.json
```
**Result: Code 0 (Zero Errors / Clean Type Compilation)**

---

### 4.3 Regression Test Suites Execution

#### Phase 3: Unified Entitlement Engine & Trial Expiry Lock (`test-phase3-unified-entitlement.ts`)
```bash
./backend/node_modules/.bin/tsx backend/src/tests/test-phase3-unified-entitlement.ts
```
- Cases 01–03: Active Trial & Trial Ready access: **PASS**
- Cases 04–06: Trial Expiry, Paid Override & Expired Sub: **PASS**
- Cases 07–09: Account Status, Role Compatibility & Admin Exemption: **PASS**
- Cases 10–11: Dual-Lock Invariant (Mock & Quiz parity): **PASS**
- Cases 12–15: Bypass Prevention across public & open session APIs: **PASS**
- Cases 16–17: In-Flight Exam Integrity & User Isolation: **PASS**
- Cases 18–20: SubscriptionService delegation & Middleware Guard: **PASS**  
**Summary: 20 / 20 PASSED (Zero Regressions)**

#### Phase 3.1: Device & Login History Repair (`test-phase3-1-device-login-history.ts`)
```bash
./backend/node_modules/.bin/tsx backend/src/tests/test-phase3-1-device-login-history.ts
```
- Cases 01–05: Device User-Agent Parser: **PASS**
- Cases 06–10: All 5 roles (Student, Aspirant, Expert, Partner, Admin): **PASS**
- Cases 11–16: Security, Credential Safety & IDOR Protection: **PASS**
- Cases 17–22: Dual Contract, Status Evaluation, Single & Bulk Revocation: **PASS**  
**Summary: 22 / 22 PASSED (Zero Regressions)**

---

## 5. FINANCIAL & PLATFORM SAFETY INVARIANTS

During and following Phase 4 implementation, all financial and platform safety invariants were verified:
- **Zero Liability Invariant:** Total platform liability remains strictly ₹0.00 (`0n` paise).
- **Commission Policy Governance:** Policies `POL-001` through `POL-030` remain unapproved (`masterPolicyApproved = false`, `commissionActivation = false`, `activationAllowed = false`, `payoutEnabled = false`).
- **No Manual Mutation Controls:** Admin subscription lifecycle endpoint provides read-only inspection; no manual entitlement bypass or wallet balance adjustment routes were created.
- **Audit Immutability:** All grace transitions, failure events, retry counts, and recovery events are recorded in `subscription_audit_logs`.

---

## 6. ARTIFACTS & FILES MODIFIED IN PHASE 4

### Backend Files
- `backend/src/services/subscription.service.ts`: Implemented `BILLING_GRACE_PERIOD_HOURS`, `BILLING_GRACE_PERIOD_MS`, `handlePaymentFailure`, out-of-order check, retry counting, recovery in `confirmPaymentAndActivate`, webhook routing, and cron job Step 1/Step 1b refactoring.
- `backend/src/services/entitlement.service.ts`: Added `GRACE_PERIOD_EXPIRED` rejection code, grace period fields to `ActiveSubscriptionDetails`, grace validation in `resolveEntitlement`, and `GRACE_PERIOD` / `PAYMENT_FAILED` state evaluation in `getAuthoritativeSubscriptionEntitlement`.
- `backend/src/controllers/subscription.controller.ts`: Added `paid_grace_period` status handling and `grace` metadata payload to `getSubscriptionDetails`.
- `backend/src/services/admin-subscription.service.ts`: Added `getUserSubscriptionLifecycle(userId)` diagnostic query method.
- `backend/src/controllers/admin-subscription.controller.ts`: Added `getUserSubscriptionLifecycle` controller handler.
- `backend/src/routes/admin-subscription.routes.ts`: Mounted `GET /users/:userId/lifecycle` under Module J with `requireAdmin` guard.
- `backend/src/tests/test-phase4-billing-grace-period.ts`: Created 26-test verification suite.

### Frontend Files
- `frontend/types/user-subscription.ts`: Extended `UserSubscriptionDetailsResponse` with `grace` metadata.
- `frontend/components/subscription/AccessRestrictionBanner.tsx`: Implemented amber warning banner for active grace period and rose locked banner for expired grace period.
- `frontend/components/subscription/UserSubscriptionPortal.tsx`: Integrated billing grace period warning notice into active subscription card.

---

## 7. STRICT STOP BOUNDARY & NEXT PHASE READINESS

In accordance with project governance instructions:
- **Phase 4 is completely implemented, verified, and reported as PASSED.**
- **Strict Stop Boundary:** We have NOT proceeded into Phase 5 (Minor Detection & Date of Birth Collection) or Phase 6 (Guardian Verification & Consent Lifecycle).
- **Zero Git Destructive Operations:** Working copy is preserved cleanly without destructive checkouts or resets.
- Ready for user review and approval before proceeding to Phase 5.
