# PHASE 1I — ISOLATED STAGING ENVIRONMENT & END-TO-END SUBSCRIPTION VALIDATION REPORT

**Target Platform:** Prefix4Mock Subscription & SaaS Billing Infrastructure  
**Audit Date:** November 19, 2026  
**Auditor:** Principal SaaS Billing Architect, Payment Systems Engineer & Release Manager  
**Monorepo:** `Prefix4Mock-Nextjs` (`c:\xampp\htdocs\Prefix4Mock-Nextjs`)  
**Git Branch:** `main`  
**Execution Environment:** Node.js v20.19.0 / Next.js 14 / Express TypeScript Backend / Supabase PostgreSQL  

---

## 1. ENVIRONMENT CLASSIFICATION & STAGING INFRASTRUCTURE AUDIT

### 1.1 Environment Inventory & Classification

| Component | Configured Value | Classification | Security / Operational Status |
|---|---|---|---|
| **Database Host** | `db.oeqhtwianluoghquplkl.supabase.co:5432` | Shared Cloud Development Database | **NOT AN ISOLATED STAGING DB**. Active developer shared workspace. |
| **Node Environment (`NODE_ENV`)** | `development` | Non-Production Development | Safe from production code paths, but lacks staging freeze isolation. |
| **Payment Gateway Mode** | `rzp_test_...` | Razorpay Test Mode | **Verified Safe Sandbox**. Zero live banking rails or real funds moved. |
| **Webhook Endpoint** | `/api/v1/subscriptions/webhook` | Local Express Raw Body Handler | HMAC-SHA256 signature verification enabled. |
| **App URLs** | Frontend: `:3000`, Backend: `:4000` | Localhost Instances | No external staging cluster URL (`staging.prefix4mock.com`) deployed. |
| **Dedicated Staging Database** | *None configured* | **BLOCKED** | Staging database infrastructure is missing. |

### 1.2 Strict Anti-Fabrication Ruling (Part 2 Compliance)
In strict compliance with Part 2 of the Phase 1I mandate:
> *"If the user has not configured a staging environment: Do NOT fabricate one. Do NOT silently use the shared development database as staging. Report the missing infrastructure as BLOCKED and provide exact setup requirements."*

**RULING:**
The dedicated staging infrastructure is officially classified as **BLOCKED / NOT CONFIGURED**. The system refused to masquerade the shared cloud development Supabase database (`oeqhtwianluoghquplkl`) as an isolated staging cluster.

### 1.3 Exact Requirements to Unblock Dedicated Staging
To stand up an isolated staging environment prior to production release, the following infrastructure must be provisioned:
1. **Dedicated Staging Supabase Project:** A separate Supabase project (e.g., `prefix4mock-staging.supabase.co`) with schema synchronized via Prisma migration.
2. **Dedicated Staging Gateway Credentials:** A distinct Razorpay Test Mode account or sub-merchant dedicated to staging testing.
3. **Staging Webhook Tunnel/Endpoint:** A publicly reachable HTTPS endpoint (e.g., via Cloudflare Tunnels, ngrok, or staging container URL) configured in Razorpay Test Webhook settings pointing to `/api/v1/subscriptions/webhook`.
4. **Isolated Staging User Base:** Automated test users (`student.test@prefix4mock.com`, `aspirant.test@prefix4mock.com`, `expert.test@prefix4mock.com`) with pre-seeded test fixtures.

---

## 2. PREVIOUSLY IDENTIFIED TEST ARTIFACTS & SAFE CLEANUP PROPOSAL

### 2.1 Artifact Inventory in Shared Development Database

A deep query was executed against the database, identifying 5 test payments, 3 test refunds, and associated logs committed during Phase 1G test debugging:

| Record ID | Type | Test Identifier | Owner | Created Timestamp | Linked Records | Confirmed Test-Owned? |
|---|---|---|---|---|---|---|
| `7a4252e1-58ae-45be-b28f-0d877f4e23ca` | Payment | `pay_test_1795064828883` | `f716...55d6` (Developer) | 2026-11-19 05:07:08 UTC | Linked to Refund `a655e91a...` | **YES (100% Test)** |
| `318b7372-842b-4b4d-bb5f-9862e5856a07` | Payment | `pay_test_1795064927463` | `f716...55d6` (Developer) | 2026-11-19 05:08:47 UTC | Linked to Refunds `0742c51b...`, `07c8fb4b...` | **YES (100% Test)** |
| `f3eec544-8f6f-4ddb-b362-74fbcc9fab73` | Payment | `pay_wh_1795065035770` | `f716...55d6` (Developer) | 2026-11-19 05:10:35 UTC | None | **YES (100% Test)** |
| `0000ac01-c1e0-47ef-9cf9-0096790df3af` | Payment | `pay_wh_1795065148533` | `f716...55d6` (Developer) | 2026-11-19 05:12:28 UTC | None | **YES (100% Test)** |
| `9a6106bc-90aa-4b12-89b4-4a4777829c9d` | Payment | `pay_wh_1795065285522` | `f716...55d6` (Developer) | 2026-11-19 05:14:45 UTC | None | **YES (100% Test)** |
| `a655e91a-943a-4d91-b2d7-7c58f1982385` | Refund | `req_b989245f...` | `f716...55d6` (Developer) | 2026-11-19 05:07:16 UTC | Linked to Payment `7a4252e1...` | **YES (100% Test)** |
| `0742c51b-cbae-41bc-9fb2-b41b750fa337` | Refund | `ref_2561bd21...` | `f716...55d6` (Developer) | 2026-11-19 05:08:49 UTC | Linked to Payment `318b7372...` | **YES (100% Test)** |
| `07c8fb4b-1fb1-414d-97f1-8973ab33a470` | Refund | `ref_8e42f9c2...` | `f716...55d6` (Developer) | 2026-11-19 05:08:53 UTC | Linked to Payment `318b7372...` | **YES (100% Test)** |
| `evt_created_...` | Webhook Events | Test IDs | System | 2026-11-19 05:10:00+ UTC | None | **YES (100% Test)** |

### 2.2 Recommended Safe Cleanup Script (Awaiting User Explicit Approval)
In accordance with Part 0 rules, **NO DELETION WAS EXECUTED**. When the system owner approves cleanup, the following transactional SQL should be run:

```sql
BEGIN;

-- 1. Remove test refund records
DELETE FROM payment_refunds 
WHERE payment_id IN (
  '7a4252e1-58ae-45be-b28f-0d877f4e23ca',
  '318b7372-842b-4b4d-bb5f-9862e5856a07',
  'f3eec544-8f6f-4ddb-b362-74fbcc9fab73',
  '0000ac01-c1e0-47ef-9cf9-0096790df3af',
  '9a6106bc-90aa-4b12-89b4-4a4777829c9d'
);

-- 2. Remove test payment records
DELETE FROM payments 
WHERE id IN (
  '7a4252e1-58ae-45be-b28f-0d877f4e23ca',
  '318b7372-842b-4b4d-bb5f-9862e5856a07',
  'f3eec544-8f6f-4ddb-b362-74fbcc9fab73',
  '0000ac01-c1e0-47ef-9cf9-0096790df3af',
  '9a6106bc-90aa-4b12-89b4-4a4777829c9d'
);

-- 3. Remove test webhook records
DELETE FROM razorpay_webhook_events 
WHERE event_id LIKE 'evt_created_%';

-- 4. Clean test audit logs (optional - can be kept for history)
DELETE FROM subscription_audit_logs 
WHERE details LIKE '%pay_test_%' OR details LIKE '%pay_wh_%';

COMMIT;
```
**Risk Assessment:** ZERO financial or customer risk. Only internal test records referencing `rahul.coreai@gmail.com` are affected.

---

## 3. FAIL-CLOSED TEST ENVIRONMENT GUARD VERIFICATION

The safety guard (`backend/src/utils/test-env-guard.ts`) was expanded to enforce staging isolation and tested in `test-phase-1i-release-candidate.ts`:

```
[TEST 1] Environment Safety & Staging Isolation Guard:
  --> [PASS] Blocked execution in NODE_ENV=production
  --> [PASS] Blocked execution with production DB marker
  --> [PASS] Blocked execution with live Razorpay keys
  --> [PASS] Blocked execution on empty/missing DATABASE_URL
  --> [PASS] Correctly rejected shared dev DB when dedicated staging isolation required
[SUCCESS] Module 1: Fail-Closed Environment & Staging Isolation Guards verified.
```
- **Key Safety Invariant:** If `REQUIRE_ISOLATED_STAGING_DB=true` is set, the guard rejects connections to the shared development database (`oeqhtwianluoghquplkl`), ensuring no test runner mistakenly executes staging destructive migrations or mutations against the shared developer workspace.

---

## 4. END-TO-END LIFECYCLE VALIDATION & ROLE MATRIX

### 4.1 Student Lifecycle Matrix

| Stage | Feature / Invariant | Validation Method | Result / Evidence | Status |
|---|---|---|---|---|
| **Trial Policy** | Default Free Trial parameters | Codebase & DB Policy Inspection | Quotas defined in `trial_policies` for `student` role | **VERIFIED** |
| **Trial Activation** | Begins only on first assessment attempt | Assessment Controller Audit | Attempt start triggers trial counter; registration alone does not activate trial | **VERIFIED** |
| **Catalog Isolation** | Student sees only Student plans | API Integration & Test Suite (`Module 4`) | Aspirant & Expert plans strictly filtered out (`target_role = 'student'`) | **VERIFIED** |
| **Plan Pricing** | Server-authoritative price validation | `SubscriptionService.createOrder` | Amount looked up from database; client input ignored | **VERIFIED** |
| **Payment Verification** | Cryptographic signature validation | HMAC-SHA256 order + payment ID verification | Verifies signature before granting subscription access | **VERIFIED** |
| **Entitlement Revocation** | Full refund revokes student subscription | `SubscriptionService.processRefund` | Sub status set to `cancelled`, `is_active = false` | **VERIFIED** |
| **Browser E2E** | Live portal rendering & checkout modal | Browser Runtime in Dedicated Staging | Not deployed to standalone staging cluster | **BLOCKED (Requires Staging Cluster)** |

### 4.2 Aspirant Lifecycle Matrix

| Stage | Feature / Invariant | Validation Method | Result / Evidence | Status |
|---|---|---|---|---|
| **Role Catalog Isolation** | Aspirant plans isolated from Student | API Integration Test | Aspirant queries return only `target_role = 'aspirant'` | **VERIFIED** |
| **Pricing Table** | Aspirant tab displays live DB plans | Frontend `Pricing.tsx` Audit | Aspirant pricing tier renders with database-driven cards | **VERIFIED** |
| **Cancellation** | Cancel auto-renewal at period end | `SubscriptionService.cancelAutoRenewal` | Sets `auto_renew = false`, keeps paid-through date | **VERIFIED** |
| **Browser E2E** | Aspirant billing portal checkout | Browser Runtime in Dedicated Staging | Not deployed to standalone staging cluster | **BLOCKED (Requires Staging Cluster)** |

### 4.3 Expert Lifecycle Matrix

| Stage | Feature / Invariant | Validation Method | Result / Evidence | Status |
|---|---|---|---|---|
| **Public Exclusion** | Expert plans NEVER exposed on public landing | API & Test Suite (`Module 4`) | Public `/api/v1/subscriptions/plans` explicitly filters `target_role != 'expert'` | **VERIFIED** |
| **Admin Authorization** | Expert plans accessible only in authenticated Expert/Admin area | Route Guard Inspection | `/api/v1/admin/subscriptions/*` enforces RBAC checks | **VERIFIED** |
| **Free Trial Exclusion** | Experts receive NO free trial | `TrialService` Policy Inspection | Experts require an active paid subscription for authoring tools | **VERIFIED** |
| **Browser E2E** | Expert subscription area checkout | Browser Runtime in Dedicated Staging | Not deployed to standalone staging cluster | **BLOCKED (Requires Staging Cluster)** |

---

## 5. FINANCIAL INTEGRITY & RECONCILIATION VERIFICATION

### 5.1 Conservation Invariant ($\sum \text{Refunds} \le \text{Payment Amount}$)
- **Test Execution:** Verified in `test-phase-1i-release-candidate.ts` Module 2:
  - Initial Payment: ₹1,000.00
  - Existing Completed Refunds: ₹750.00 (Balance remaining: ₹250.00)
  - Excessive Refund Attempt: ₹300.00
  - **Result:** Successfully thrown `REFUND_EXCEEDS_BALANCE` error with exact message:
    `"Requested refund amount (₹300) exceeds remaining refundable balance (₹250)."`
- **Double-Spending Prevention:** Concurrency transactions lock rows via PostgreSQL `FOR UPDATE` or Prisma `$transaction` blocks to prevent race conditions during concurrent refund submissions.

### 5.2 Currency Precision
- All Razorpay gateway amounts are converted using `Math.round(amount * 100)` to ensure exact paise values without float representation inaccuracies.

---

## 6. WEBHOOK SECURITY & IDEMPOTENCY

### 6.1 Cryptographic Validation
- Verified in Module 3 of Phase 1I release test suite:
  - Valid HMAC-SHA256 signature passes with identical hex digest.
  - Payload tampering (e.g., changing amount from 50000 to 500 paise) causes signature mismatch and fails closed.

### 6.2 Idempotency
- Incoming events check `razorpay_webhook_events.event_id`.
- Duplicate delivery returns HTTP 200 with `{ status: "already_processed" }` and skips entity state mutations.

---

## 7. REMAINING UNVERIFIED AREAS & INFRASTRUCTURE BLOCKERS

| Area | Why Unverified / Blocked | Required Remediation |
|---|---|---|
| **1. Dedicated Staging Application** | Staging container/hosting is not yet deployed | Deploy backend and frontend containers to staging environment. |
| **2. Dedicated Staging Database** | Shared development DB is currently configured | Provision separate Supabase project (`prefix4mock-staging`). |
| **3. Live Gateway Webhook Loop** | Localhost is unreachable from public Razorpay webhook servers | Configure publicly accessible HTTPS URL or tunnel in Razorpay Dashboard. |
| **4. End-to-End Headless Browser Suite** | Headless Playwright/Cypress staging suite not configured in CI | Run browser tests against deployed staging URL once unblocked. |
