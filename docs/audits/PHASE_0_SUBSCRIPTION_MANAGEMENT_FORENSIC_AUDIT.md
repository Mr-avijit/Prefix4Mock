# PREFIX4MOCK — PHASE 0
# COMPLETE SUBSCRIPTION MANAGEMENT FORENSIC AUDIT
## Student, Aspirant & Expert Subscription Architecture

**Audit Report Version:** 1.0.0  
**Audit Execution Date:** November 17, 2026 (18:45 IST)  
**Execution Mode:** Strictly Read-Only Forensic Pre-Implementation Audit  
**Author:** Principal Full-Stack Engineer, Security Auditor & Database Architect  
**Scope:** Student, Aspirant & Expert Subscription, Trial, Quota, Razorpay, Admin Management, Landing Page Pricing, and Entitlement Infrastructure

---

## 1. EXECUTIVE SUMMARY

This forensic audit evaluates the existing Prefix4Mock Subscription Management ecosystem against the newly defined business requirements for Student, Aspirant, and Expert subscriptions.

### Core Audit Verdict: PARTIALLY IMPLEMENTED WITH MAJOR ARCHITECTURAL GAPS

| Subsystem | Audit Status | Key Forensic Finding |
| :--- | :---: | :--- |
| **Razorpay Payment Pipeline** | **PASS** (Core) / **PARTIAL** (Recurring) | Server-side order creation, HMAC signature verification, raw-body webhook handling, idempotency queues, GST calculations, and PDF invoice generation are solidly built. However, recurring billing mandates are not wired to frontend checkout. |
| **Database Schema** | **FAIL** (Business Layer) | Models for plans, plan durations, user subscriptions, payments, invoices, refunds, and audit logs exist in Prisma/Postgres. However, **ZERO** tables exist for Trial Policies, User Trial tracking, Attempt Quotas, Trial Migrations, or Expert Plan limits. Only **1** plan (`PREMIUM_MOCK_PACK`) currently exists in the database. |
| **Student & Aspirant Trial** | **FAIL** | Free Trial is **NOT database-backed**. It is currently calculated via hardcoded logic (`const trialDaysTotal = 14`) in `subscription.service.ts` based on account registration timestamp (`users.created_at`). There is **zero quota tracking** (no mock quota, no quiz quota), trial starts at registration rather than at first attempt, and Student and Aspirant share identical hardcoded logic. |
| **Quota Consumption & Lock Rule** | **FAIL** | Starting an assessment attempt does **NOT** consume or deduct quota. Quotas are not tracked. The critical access rule (*if either Mock or Quiz quota reaches zero, the entire Trial access locks*) is completely unbuilt. |
| **Mid-Exam Trial Expiry** | **FAIL** | Active assessment endpoints (`saveAnswer`, `heartbeat`, `submitMock`) and the execution client (`MockExecuteClient.tsx`) only check the exam duration timer (`session.expires_at`). They **never** verify subscription or trial status. If a subscription or trial expires during an active exam, the attempt continues unrestricted. |
| **Expert Subscription** | **FAIL** (100% Missing) | Experts currently have **no subscription requirements**. `ExpertController` has zero entitlement checks. No Expert plans exist in the DB, the Admin UI has no Expert plan options (`visibility_type` only supports `student`, `aspirant`, `both`), and Expert Dashboard has no subscription or billing page. |
| **Admin Plan & Subscriber Management** | **FAIL** (Create/Assign) / **PASS** (Actions) | Admin UI (`SubscriptionManagementClient.tsx`, 4,718 lines) successfully reads overview KPIs, subscribers, billing invoices, and payments, and can suspend/cancel/extend/refund existing subscriptions. However, clicking "Publish Plan" (`POST /api/admin/subscription/plans`) and "Assign Subscriber" (`POST /api/admin/subscription/subscribers`) fail with **HTTP 405 Method Not Allowed** because the backend routers only export `GET` handlers. |
| **Landing Page Pricing** | **FAIL** | The landing page pricing cards (`frontend/components/landing/Pricing.tsx`) are **100% hardcoded in React** (`PRICING_TENURE_DATA`). Zero API calls are made to fetch plans from the database. |
| **Role Plan Isolation** | **FAIL** | In `subscription.controller.ts:36`, the backend attempts to filter plans by `p.visible_roles`, which is undefined (the actual database column is `visibility_type`). As a result, all plans are returned to all users without role isolation. |

---

## 2. EXISTING SUBSCRIPTION ARCHITECTURE

The current subscription infrastructure spans five logical tiers:

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. CLIENT LAYER                                                         │
│  - Landing Page: frontend/components/landing/Pricing.tsx (Hardcoded)    │
│  - Student & Aspirant Billing: BillingClient.tsx (Single-plan viewer)   │
│  - Admin Subscription Hub: SubscriptionManagementClient.tsx (4,718 L)   │
│  - Exam Execution: ExecuteSessionModal.tsx & MockExecuteClient.tsx      │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ HTTP Fetch
┌────────────────────────────────────▼────────────────────────────────────┐
│ 2. NEXT.JS API PROXY LAYER                                              │
│  - frontend/app/api/subscription/* -> forwardToBackend()                │
│  - frontend/app/api/admin/subscription/* -> forwardToBackend()          │
│  - frontend/app/api/webhooks/razorpay -> forwardToBackend()             │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Reverse Proxy (Port 4000)
┌────────────────────────────────────▼────────────────────────────────────┐
│ 3. EXPRESS BACKEND LAYER                                                │
│  - subscriptionRouter: backend/src/routes/subscription.routes.ts        │
│  - adminRouter (Subscription section): backend/src/routes/admin.routes.ts│
│  - webhookRouter: backend/src/routes/webhook.routes.ts                  │
│  - Controllers: SubscriptionController, AdminController, WebhookController│
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Service Logic
┌────────────────────────────────────▼────────────────────────────────────┐
│ 4. SERVICE & GATEWAY LAYER                                              │
│  - SubscriptionService: backend/src/services/subscription.service.ts    │
│  - Razorpay SDK Instance: backend/src/config/razorpay.ts                │
│  - Webhook Worker Queue: claim_next_webhook_job RPC & processWebhookQueue│
│  - Email Notifications: EmailService (templates/subscription-emails.ts) │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Prisma ORM 6.19.3
┌────────────────────────────────────▼────────────────────────────────────┐
│ 5. DATABASE LAYER (Supabase PostgreSQL)                                 │
│  - subscription_plans, subscription_plan_durations                      │
│  - user_subscriptions, razorpay_subscriptions                           │
│  - payments, payment_refunds, billing_invoices                          │
│  - razorpay_webhook_events, webhook_processing_jobs                     │
│  - subscription_audit_logs, system_settings                             │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. ACTUAL DATABASE SCHEMA AND RELATIONSHIPS

Forensic inspection of `backend/prisma/schema.prisma` and Supabase migrations (`0017`–`0032`) reveals the actual database structures.

### 3.1 Existing Tables & Relationships

#### `public.subscription_plans`
- **Primary Key:** `id` (UUID, default `gen_random_uuid()`)
- **Fields:**
  - `name` VARCHAR(100), NOT NULL
  - `code` VARCHAR(50), UNIQUE, NOT NULL
  - `description` TEXT, NULLABLE
  - `price` NUMERIC(12,2), DEFAULT 0.00
  - `currency` VARCHAR(10), DEFAULT 'INR'
  - `duration_days` INT, NOT NULL
  - `status` `taxonomy_status_enum`, DEFAULT 'active'
  - `visibility` VARCHAR(20), DEFAULT 'public'
  - `accent_color` VARCHAR(10), DEFAULT '#8b5cf6'
  - `is_popular` BOOLEAN, DEFAULT false
  - `is_recommended` BOOLEAN, DEFAULT false
  - `visibility_type` VARCHAR(20), DEFAULT 'both' (Values: `'student'`, `'aspirant'`, `'both'`)
  - `education_type` VARCHAR(50), NULLABLE
  - `school_class` VARCHAR(50), NULLABLE
  - `permissions` JSONB, DEFAULT '{}'
  - `allowed_coupons` JSONB, DEFAULT '[]'
  - `is_archived` BOOLEAN, DEFAULT false
  - `display_order` INT, DEFAULT 0
  - `tier_rank` INT, DEFAULT 0
  - `badge` VARCHAR(100), NULLABLE
- **Relationships:** Has many `subscription_plan_durations`, `user_subscriptions`, `plan_entitlements`, `coupon_plans`.

#### `public.subscription_plan_durations`
- **Primary Key:** `id` (UUID, default `gen_random_uuid()`)
- **Foreign Key:** `plan_id` -> `subscription_plans(id)` ON DELETE CASCADE
- **Fields:**
  - `duration_type` VARCHAR(20), NOT NULL (`'1m'`, `'3m'`, `'6m'`, `'12m'`, `'lifetime'`)
  - `original_price` NUMERIC(12,2), NOT NULL
  - `discount_price` NUMERIC(12,2), NOT NULL
  - `discount_percent` INT, DEFAULT 0
  - `offer_label` VARCHAR(255), NULLABLE
  - `is_best_value` BOOLEAN, DEFAULT false
  - `is_popular` BOOLEAN, DEFAULT false
  - `auto_renew_supported` BOOLEAN, DEFAULT false
  - `auto_renew_default` BOOLEAN, DEFAULT false
  - `razorpay_plan_id` VARCHAR(100), UNIQUE, NULLABLE
  - `recurring_period` INT, DEFAULT 1
  - `recurring_interval` VARCHAR(20), DEFAULT 'month'
- **Constraints:** `CONSTRAINT unique_plan_duration UNIQUE (plan_id, duration_type)`

#### `public.user_subscriptions`
- **Primary Key:** `id` (UUID, default `gen_random_uuid()`)
- **Foreign Keys:**
  - `user_id` -> `public.users(id)` ON DELETE CASCADE
  - `plan_id` -> `public.subscription_plans(id)` ON DELETE RESTRICT
  - `plan_duration_id` -> `public.subscription_plan_durations(id)` ON DELETE SET NULL
- **Fields:**
  - `status` `subscription_status_enum` (Values: `'active'`, `'grace_period'`, `'expired'`, `'cancelled'`, `'pending'`, `'paused'`, `'renewal_pending'`, `'cancel_at_period_end'`, `'suspended'`)
  - `starts_at` TIMESTAMPTZ, NOT NULL
  - `ends_at` TIMESTAMPTZ, NOT NULL
  - `auto_renew` BOOLEAN, DEFAULT false
  - `cancelled_at` TIMESTAMPTZ, NULLABLE
  - `duration_type` VARCHAR(20), DEFAULT '1m'
  - `price` NUMERIC(12,2), DEFAULT 0.00
  - `grace_period_end` TIMESTAMPTZ, NULLABLE
  - `payment_status` VARCHAR(50), DEFAULT 'pending'
  - `cancelled_reason` VARCHAR(255), NULLABLE
  - `suspended_at` TIMESTAMPTZ, NULLABLE
- **Indexes:** `idx_user_subscriptions_user_status (user_id, status)`

#### `public.payments`
- **Primary Key:** `id` (UUID, default `gen_random_uuid()`)
- **Foreign Keys:**
  - `user_id` -> `public.users(id)` ON DELETE CASCADE
  - `subscription_id` -> `public.user_subscriptions(id)` ON DELETE SET NULL
  - `razorpay_subscription_id` -> `public.razorpay_subscriptions(razorpay_subscription_id)` ON DELETE SET NULL
- **Fields:**
  - `gateway` VARCHAR(50), DEFAULT 'razorpay'
  - `gateway_order_id` VARCHAR(100), UNIQUE
  - `gateway_payment_id` VARCHAR(100), UNIQUE
  - `payment_method` VARCHAR(50)
  - `amount` NUMERIC(12,2), NOT NULL
  - `currency` VARCHAR(10), DEFAULT 'INR'
  - `status` `payment_status_enum` (`'pending'`, `'authorized'`, `'paid'`, `'captured'`, `'failed'`, `'refunded'`, `'cancelled'`)
  - `billing_cycle` INT, DEFAULT 1
  - `renewal_number` INT, DEFAULT 0

#### `public.billing_invoices`
- **Primary Key:** `id` (UUID, default `gen_random_uuid()`)
- **Fields:** `invoice_id` (VARCHAR UNIQUE), `user_id` (FK), `subscription_id` (FK), `payment_id` (FK, UNIQUE enforcing 1:1), `plan_name`, `amount`, `gst`, `discount`, `final_amount`, `status` (`invoice_status_enum`), `invoice_date`, `billing_address`, `coupon_code`.

#### `public.system_settings`
- Key-value configuration table storing: `enable_subscription_system`, `allow_trial_plans`, `auto_renewal`, `grace_period` (3 days), `gst` (18%), `currency` ('INR'), `invoice_prefix` ('PRFX'), `upgrade_policy` ('prorated'), `razorpay_enabled` (true), `razorpay_mode` ('test').

### 3.2 Real Database Record Count Evidence

A live query against Supabase PostgreSQL confirmed:

```json
{
  "totalPlansInDb": 1,
  "existingPlan": {
    "id": "88888888-8888-8888-8888-888888888888",
    "code": "PREMIUM_MOCK_PACK",
    "name": "Premium Test Pack",
    "status": "active",
    "visibility_type": "both",
    "durations": [
      { "type": "12m", "orig": 1999, "disc": 1499, "rzp_plan": "plan_PRMX12M" },
      { "type": "1m", "orig": 199, "disc": 199, "rzp_plan": "plan_PRMX1M" }
    ]
  },
  "userSubscriptionsCount": 0,
  "paymentsCount": 0,
  "billingInvoicesCount": 0,
  "razorpaySubscriptionsCount": 0,
  "planEntitlementsCount": 0
}
```

### 3.3 Missing Database Objects

The database is completely missing:
1. **`trial_policies`**: Table for role-based trial configuration (duration, mock quota, quiz quota, enabled status).
2. **`user_trials`**: Table to persist per-user trial lifecycles (started_at, expires_at, policy_version, status).
3. **`trial_usage_logs`**: Table tracking attempt starts, quota deductions, and remaining capacities.
4. **`trial_migrations`**: Table tracking batch user migration records, comparisons, and audit states.
5. **`expert_plans` / Expert Plan Fields**: No table or column exists for Expert-specific limits (e.g., max mocks, max questions, max active sessions).

---

## 4. EXISTING ADMIN SUBSCRIPTION MANAGEMENT AUDIT

### 4.1 Component Architecture
- **Source File:** `frontend/components/admin/subscriptions/SubscriptionManagementClient.tsx` (4,718 lines).
- **Navigation Tabs:** `Overview`, `Manage Plans`, `Subscribers`, `Billing`, `Payment History`, `Subscription Settings`.

### 4.2 API Contract Audit

| Endpoint | Method | Backend Handler | Database Action | Audit Status | Forensic Notes |
| :--- | :---: | :--- | :--- | :---: | :--- |
| `/api/admin/subscription/overview` | GET | `AdminController.getSubscriptionOverview` | Reads counts from `subscription_plans`, `user_subscriptions`, `payments`, `subscription_audit_logs` | **PASS** | Real database metrics; zero hardcoded KPIs. |
| `/api/admin/subscription/settings` | GET | `AdminController.getSubscriptionSettings` | Reads `system_settings` | **PASS** | Functional. |
| `/api/admin/subscription/settings` | PUT | `AdminController.updateSubscriptionSettings` | Updates `system_settings` | **PASS** | Functional. |
| `/api/admin/subscription/plans` | GET | `AdminController.getSubscriptionPlans` | Reads `subscription_plans` | **PASS** | Functional. |
| `/api/admin/subscription/plans` | POST | **MISSING** | **NONE** | **FAIL** | Frontend wizard attempts `POST /api/admin/subscription/plans` (line 853). Neither `frontend/app/api/admin/subscription/plans/route.ts` nor `backend/src/routes/admin.routes.ts` export a `POST` handler. Returns **HTTP 405 Method Not Allowed**. Plan creation/editing is broken. |
| `/api/admin/subscription/subscribers` | GET | `AdminController.getSubscribers` | Paginated query on `user_subscriptions` | **PASS** | Functional. |
| `/api/admin/subscription/subscribers` | POST | **MISSING** | **NONE** | **FAIL** | Frontend modal attempts `POST /api/admin/subscription/subscribers` (line 1116) to manually assign or gift a subscription. Both frontend route and backend router lack `POST`. Returns **HTTP 405 Method Not Allowed**. |
| `/api/admin/subscription/subscribers/suspend` | POST | `AdminController.suspendSubscriber` | Updates `status='suspended'` & audit log | **PASS** | Functional. |
| `/api/admin/subscription/subscribers/cancel` | POST | `AdminController.cancelSubscriber` | Updates `status='cancelled'` or `'cancel_at_period_end'` & audit log | **PASS** | Functional. |
| `/api/admin/subscription/subscribers/extend` | POST | `AdminController.extendSubscriber` | Extends `ends_at` by 1m, 3m, 6m, 12m & audit log | **PASS** | Functional. |
| `/api/admin/subscription/subscribers/reactivate` | POST | `AdminController.reactivateSubscriber` | Updates `status='active'` & audit log | **PASS** | Functional. |
| `/api/admin/subscription/billing` | GET | `AdminController.getBilling` | Reads `billing_invoices` | **PASS** | Functional. |
| `/api/admin/subscription/billing/refund` | POST | `AdminController.refundBillingInvoice` | Inserts `payment_refunds`, updates invoice & subscription | **PASS** | Functional. |
| `/api/admin/subscription/payments` | GET | `AdminController.getPayments` | Reads `payments` | **PASS** | Functional. |

### 4.3 Deficiencies in Admin Management
1. **No Plan Creation / Editing:** The admin cannot create or edit plans via the UI because the POST handler is completely absent.
2. **No User Subscription Gifting:** Manual subscription assignment fails due to missing POST endpoint.
3. **No Trial Policy Configuration:** No UI or backend exists to configure trial duration, mock quota, or quiz quota for Student or Aspirant.
4. **No Expert Subscription Management:** The Admin UI has no view, tab, or toggle for Expert plans or Expert subscribers.

---

## 5. STUDENT TRIAL IMPLEMENTATION AUDIT

### 5.1 Current Implementation Forensic
In `backend/src/services/subscription.service.ts` (lines 128–133 and 228–235):

```typescript
// 3. Define trial metadata
const trialDaysTotal = 14;
const trialEnd = new Date(userCreatedAt.getTime() + trialDaysTotal * 24 * 60 * 60 * 1000);
const trialDaysRemaining = Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
const isTrialActive = trialDaysRemaining > 0;
...
// Fallback to Free Trial if eligible
if (isTrialActive) {
  state = 'FREE_TRIAL';
  hasPremiumAccess = true;
  canPurchase = true;
  remainingDays = trialDaysRemaining;
  endsAt = trialEnd.toISOString();
  startsAt = userCreatedAt.toISOString();
}
```

### 5.2 Evaluation Against Business Requirements

| Requirement | Expected Behavior | Actual Behavior | Status |
| :--- | :--- | :--- | :---: |
| **Configurable Trial Policy** | Admin sets duration, mock quota, quiz quota, enabled/disabled | Hardcoded 14 days; zero admin configuration | **FAIL** |
| **Start Condition** | Starts on first qualifying Mock/Quiz attempt | Starts at `users.created_at` account registration | **FAIL** |
| **Persistence** | Persists start, expiry, policy version, usage, remaining quota | Ephemeral calculation in memory; zero DB persistence | **FAIL** |
| **Attempt Quotas** | Separate Mock and Quiz quota deduction | Zero quota tracking; unlimited attempts during 14 days | **FAIL** |
| **Access Lock Rule** | If Mock OR Quiz quota reaches zero, entire Trial locks | No locking mechanism; attempts never blocked | **FAIL** |
| **Student vs Aspirant Isolation** | Separate policies and quotas | Shared identical hardcoded 14-day calculation | **FAIL** |

---

## 6. ASPIRANT TRIAL IMPLEMENTATION AUDIT

### 6.1 Current Implementation Forensic
- In `backend/src/controllers/aspirant.controller.ts:getDashboardSummary`, entitlement is queried strictly from `user_subscriptions` where `status IN ('active', 'grace_period')`. If none exists, it sets `hasPremiumAccess: false`.
- However, when an Aspirant attempts an assessment, `backend/src/routes/aspirant.routes.ts` routes `/mocks/start` directly to `StudentController.startMock`.
- `StudentController.startMock` calls `SubscriptionService.getSubscriptionEntitlement(userId)`, which runs the same hardcoded 14-day `users.created_at` calculation.
- **Audit Verdict:** Identical failure profile to Student Trial. **FAIL**.

---

## 7. EXPERT SUBSCRIPTION IMPLEMENTATION AUDIT

### 7.1 Current Implementation Forensic
- **Requirement:** Experts have **no free trial**. Experts must purchase a valid subscription before creating Mock Tests or Quizzes. Admin must support multiple configurable Expert plans.
- **Actual Implementation in Codebase:**
  1. `backend/src/controllers/expert.controller.ts`: **ZERO** entitlement checks exist across all mock creation and draft endpoints (`saveDraft`, `submitMock`, `createMock`, `reorderQuestions`, `reserveQuestions`).
  2. `backend/prisma/schema.prisma`: `subscription_plans.visibility_type` only permits `'both'`, `'student'`, `'aspirant'`. No `'expert'` value is supported.
  3. `frontend/app/expert/`: **No billing or subscription page exists** anywhere in the Expert dashboard navigation or route tree.
  4. `frontend/components/admin/subscriptions/SubscriptionManagementClient.tsx`: **No Expert plans tab, toggle, or filter exists**.
- **Audit Verdict:** **FAIL (100% Missing)**.

---

## 8. EXISTING ENTITLEMENT AND ACCESS CONTROL AUDIT

### 8.1 Entitlement Resolution Logic
`SubscriptionService.getSubscriptionEntitlement(userId)` evaluates the following precedence:
1. `ACTIVE`: Active paid subscription (`active`, `grace_period`, `renewal_pending`, `cancel_at_period_end`).
2. `EXPIRED`: Active sub has `ends_at < NOW()`, or trial has expired.
3. `SUSPENDED`: Admin-suspended subscription.
4. `CANCELLED`: User/Admin-cancelled subscription.
5. `PENDING`: Awaiting payment confirmation.
6. `FREE_TRIAL`: No subscription record exists, but `NOW() < userCreatedAt + 14 days`.
7. `FREE`: No subscription record and `NOW() >= userCreatedAt + 14 days`.

### 8.2 Security Loopholes & Access Bypasses

```typescript
// backend/src/controllers/student.controller.ts:984
if (mock.visibility === "private") {
  let entitlement = await SubscriptionService.getSubscriptionEntitlement(req.user.id);
  if (!entitlement || !entitlement.hasPremiumAccess) {
    sendError(res, "You must have an active subscription or free trial...", 402);
    return;
  }
}
```

1. **Public Mock Bypass:** If `mock.visibility === "public"` (the default for most live mocks), the entitlement check is **completely skipped**. Any registered user can take unlimited public mocks indefinitely without any trial quota or subscription.
2. **Quiz Session Bypass:** If `mock.session_type === "quiz"`, only the Quiz Entry Key is verified. Subscription and trial entitlement are **completely ignored**.
3. **14-Day Free-For-All:** Any newly registered account receives `hasPremiumAccess = true` for 14 calendar days regardless of activity, allowing unlimited private mock attempts without quota deductions.

---

## 9. ASSESSMENT ATTEMPT INTEGRATION AUDIT

### 9.1 Attempt Start (`startMock` & `createOpenMockSession`)
- **Quota Consumption:** **NONE**. Does not increment or decrement any usage counter.
- **Lock Check:** **NONE**. Does not verify whether mock or quiz quota has reached zero.
- **Concurrency & Retries:** `startMock` checks `test_sessions` for existing active sessions (`status IN ('created', 'active', 'paused')`) and returns HTTP 409 with `sessionId` to prevent duplicate concurrent sessions.

### 9.2 Mid-Exam Expiry Handling (`saveAnswer`, `heartbeat`, `submitMock`)
- **`saveAnswer` (line 1098):** Verifies only `now < session.expires_at` (the exam time limit, e.g., 60 minutes). Does **NOT** check user subscription or trial status.
- **`heartbeat` (line 1184):** Verifies only `now < session.expires_at`. Does **NOT** check user subscription or trial status.
- **`submitMock` (line 1237):** Verifies only `session.status IN ('active', 'created')`. Does **NOT** check user subscription or trial status.
- **`MockExecuteClient.tsx`:** Operates purely on local timer countdown. Has no WebSocket or polling listener for subscription termination.
- **Audit Verdict:** The backend **CANNOT** detect entitlement expiry mid-exam, cannot invalidate active attempts, cannot stop answer writes, and cannot force-terminate in-flight exams upon trial expiry.

---

## 10. RAZORPAY AND FINANCIAL INTEGRATION AUDIT

### 10.1 Gateway Integration Evaluation

| Security / Financial Feature | Implementation Location | Audit Status | Forensic Evidence |
| :--- | :--- | :---: | :--- |
| **Secret Isolation** | `backend/src/config/razorpay.ts` | **PASS** | `RAZORPAY_KEY_SECRET` never leaves the backend environment. Only `RAZORPAY_KEY_ID` and order details are returned to the client. |
| **HMAC Signature Verification** | `SubscriptionService.verifyPayment` (line 890) | **PASS** | Computes `crypto.createHmac('sha256', secret).update(textToHash).digest('hex')` and validates against client signature. |
| **Raw Request Body Webhook Verification** | `backend/src/app.ts` (line 26) & `WebhookController.handleRazorpay` | **PASS** | Express mounts `express.raw({ type: "application/json" })` for `/api/webhooks/razorpay` before JSON body parsing. Validates `x-razorpay-signature` against raw Buffer. |
| **Webhook Idempotency** | `SubscriptionService.persistWebhookEvent` (line 1396) | **PASS** | Checks `razorpay_webhook_events` by `event_id`, uses `upsert` with conflict handling, and queues in `webhook_processing_jobs`. |
| **Atomic Webhook Job Processing** | Postgres RPC `claim_next_webhook_job` | **PASS** | Atomic row lock (`FOR UPDATE SKIP LOCKED`) ensures single-worker event execution. |
| **Zero-Value Payment Bypass** | `SubscriptionService.createCheckoutOrder` (line 507) | **PASS** | If coupons or proration reduce payable to ₹0.00, gateway is bypassed; subscription and invoice are created directly in the database. |
| **GST Calculation** | `SubscriptionService.createCheckoutOrder` (line 500) | **PASS** | Authoritative calculation based on `system_settings.gst` (18% default). Generates compliant tax breakdown. |
| **Downgrade & Tier Protection** | `SubscriptionService.createCheckoutOrder` (line 438) | **PASS** | Duration downgrade and plan tier downgrade (`tier_rank`) are blocked during active billing cycles. |
| **Invoice PDF Generation** | `SubscriptionController.generateInvoicePdf` | **PASS** | Uses `pdf-lib` to render downloadable invoices with GST breakdown, addresses, and transaction IDs. |
| **Recurring Billing** | `SubscriptionService.processWebhookEventById` | **PARTIAL** | Webhook handlers for `subscription.activated` and `subscription.charged` exist, but client checkout only creates standard one-time orders (`razorpay.orders.create`). Recurring subscription mandates are not integrated in checkout. |

---

## 11. LANDING PAGE PRICING INTEGRATION AUDIT

### 11.1 Component: `frontend/components/landing/Pricing.tsx`
- **Audit Verdict:** **FAIL (100% Hardcoded)**.
- **Evidence:**
  - Lines 7–58 define `PRICING_TENURE_DATA` as a static constant:
    - 1 Month: ₹199
    - 3 Months: ₹299
    - 6 Months: ₹399
    - 12 Months: ₹499
  - Lines 150–172 hardcode the three School cards: "Foundation", "Class 5-10", "Class 11-12".
  - Lines 360–380 hardcode the Aspirant card: "Competitive Exams" (WBCS, WB Police, SSC, Rail).
  - The component performs **zero `fetch()` requests** to `/api/subscription/plans` or any backend endpoint.
  - The database only has 1 plan (`PREMIUM_MOCK_PACK`), which does not match any of the four landing page cards.

---

## 12. DASHBOARD SUBSCRIPTION INTEGRATION AUDIT

### 12.1 Student & Aspirant Billing Pages
- **Routes:** `frontend/app/student/billing/page.tsx` & `frontend/app/aspirant/billing/page.tsx`.
- **Component:** `frontend/components/dashboard/billing/BillingClient.tsx` (2,034 lines).
- **Audit Findings:**
  1. **Single-Plan Hardcoding:** Line 141 sets `const activePlan = useMemo(() => plans[0] || null, [plans]);`. If multiple plans exist, `BillingClient` only renders the first one.
  2. **Broken Role Isolation:** `BillingClient` calls `/api/subscription/details` without passing the `role` prop. On the backend, `subscription.controller.ts:36` checks `p.visible_roles` which does not exist in Prisma, so all plans are returned to both Student and Aspirant.
  3. **Payment State Machine:** `BillingClient` contains a robust client-side state machine (`idle` -> `creating_order` -> `opening_gateway` -> `payment_in_progress` -> `verifying_payment` -> `success`), handling Razorpay modal dismissal and payment retries gracefully.
  4. **Expert Dashboard:** Has **no billing page** (`frontend/app/expert/billing/page.tsx` does not exist).

---

## 13. EXISTING BUGS AND ROOT CAUSES

| Bug # | Component & File Path | Observed Defect | Root Cause |
| :---: | :--- | :--- | :--- |
| **BUG-01** | `frontend/app/api/admin/subscription/plans/route.ts` & `backend/src/routes/admin.routes.ts` | Admin cannot create or edit plans (HTTP 405). | Next.js API route and Express router only define `GET` handlers. No `POST` or `PUT` handlers exist. |
| **BUG-02** | `frontend/app/api/admin/subscription/subscribers/route.ts` & `backend/src/routes/admin.routes.ts` | Admin cannot manually assign or gift a subscription (HTTP 405). | Neither Next.js route nor Express router define a `POST` handler for manual subscription assignment. |
| **BUG-03** | `backend/src/controllers/subscription.controller.ts:36` | Plan role filtering fails; all plans visible to all roles. | Controller checks `p.visible_roles` (non-existent property). The actual database column is `visibility_type`. |
| **BUG-04** | `backend/src/services/subscription.service.ts:128` | Free Trial starts on account registration instead of first attempt. | Hardcoded formula: `userCreatedAt.getTime() + 14 * 24 * 60 * 60 * 1000`. No attempt trigger check exists. |
| **BUG-05** | `backend/src/controllers/student.controller.ts:984` | Public mocks and quizzes can be taken infinitely for free without subscription. | Controller only executes entitlement check `if (mock.visibility === "private")`. Public mocks and quizzes bypass entitlement completely. |
| **BUG-06** | `backend/src/controllers/expert.controller.ts` | Experts can create mocks and questions without a subscription. | Zero entitlement checks exist in `ExpertController`. |
| **BUG-07** | `frontend/components/landing/Pricing.tsx:7` | Landing page pricing is decoupled from the database. | `PRICING_TENURE_DATA` and plan cards are hardcoded constants in React; no database API is called. |
| **BUG-08** | `backend/src/controllers/student.controller.ts:1098` | Active exam continues even if subscription expires mid-session. | `saveAnswer`, `heartbeat`, and `submitMock` only check exam timer (`session.expires_at`), never subscription entitlement. |

---

## 14. SECURITY AND DATA INTEGRITY RISKS

1. **Revenue Leakage via Public Mocks:** Any mock authored with `visibility='public'` is callable by any student/aspirant with zero subscription, bypassing monetization entirely.
2. **Quota Exhaustion Bypass:** Because trial quotas (mocks and quizzes) are never recorded or deducted, malicious or heavy users can execute hundreds of assessments during their initial 14-day window.
3. **Privilege Escalation in Expert Mock Creation:** Unsubscribed users with the `expert` role can consume backend database and Cloudflare R2 storage without purchasing an Expert subscription.
4. **Uncontrolled Concurrent Attempts:** While `startMock` checks for ongoing sessions for the *same* mock, a user can start multiple *different* mocks concurrently on separate devices, as there is no global active trial session mutex.

---

## 15. MISSING BUSINESS LOGIC

The following business requirements are completely absent from the codebase:

1. **Independent Student vs. Aspirant Trial Policies:** Ability for Admin to separately configure duration, mock attempt quota, quiz attempt quota, and enabled/disabled status.
2. **First-Attempt Trigger:** Logic to detect the first qualifying attempt and stamp `started_at` and `expires_at` in a `user_trials` table.
3. **Separate Mock vs. Quiz Quota Tracking:** Dedicated counters for Mock attempts used and Quiz attempts used.
4. **Dual-Lock Rule:** Automatic locking of Trial access when `mock_quota_remaining === 0 OR quiz_quota_remaining === 0`.
5. **In-Flight Assessment Termination:** Mid-exam entitlement validation in `saveAnswer` / `heartbeat` that invalidates active attempts, halts answer writes, and marks sessions as `trial_expired`.
6. **Expert Subscription Gate:** Mandatory active subscription verification before allowing Experts to create mocks or submit questions.
7. **Existing User Trial Migration Engine:** Admin interface and backend service to preview, reconcile, batch-migrate, and rollback user trial policies.
8. **Dynamic Pricing Feed for Landing Page:** API endpoint serving active Student and Aspirant plans to `Pricing.tsx` while preserving the approved card design.

---

## 16. EXISTING VS. REQUIRED FEATURE MATRIX

| Feature Requirement | Required Specification | Existing Implementation | Status |
| :--- | :--- | :--- | :---: |
| **Student Trial Policy Config** | Admin configurable duration, mock quota, quiz quota, enable/disable | Hardcoded 14 days; no quotas; no config UI | **FAIL** |
| **Aspirant Trial Policy Config** | Independent configurable duration, mock quota, quiz quota | Shared 14-day student formula; no config UI | **FAIL** |
| **Trial Start Trigger** | Starts on first qualifying Mock/Quiz attempt | Starts at `users.created_at` account creation | **FAIL** |
| **Trial Quota Deduction** | Deducted on attempt start (not registration/listing) | No quota deduction at any point | **FAIL** |
| **Separate Mock/Quiz Quotas** | Independent tracking of mock and quiz attempts | No tracking of either quota | **FAIL** |
| **Trial Dual-Lock Rule** | Locked if Mock quota = 0 OR Quiz quota = 0 | No lock rule; access remains open | **FAIL** |
| **In-Flight Trial Expiry** | Halts active exam, rejects answers, notifies client | Continues until local exam timer expires | **FAIL** |
| **Expert Subscription Requirement**| Mandatory subscription; zero free trial | Zero subscription check; unlimited creation | **FAIL** |
| **Expert Plan Management** | Admin manages multiple Expert plans with limits | No Expert plans exist; UI has no Expert filter | **FAIL** |
| **User Trial Migration** | Preview, batch migrate, reconcile quotas, rollback | Zero migration tools or schemas exist | **FAIL** |
| **Landing Page Dynamic Pricing**| Database-fed plans preserving approved card design | 100% hardcoded in React (`Pricing.tsx`) | **FAIL** |
| **Dashboard Plan Separation** | Student sees student plans; Aspirant sees aspirant plans | Broken filter returns all plans to all roles | **FAIL** |
| **Admin Plan Creation / Edit** | Admin can publish, update, and archive plans | Fails with HTTP 405 (missing POST routes) | **FAIL** |
| **Admin Subscriber Assignment** | Admin can manually assign or gift subscriptions | Fails with HTTP 405 (missing POST routes) | **FAIL** |
| **Admin Subscription Actions** | Suspend, cancel, extend, reactivate, refund | Fully functional with audit logs | **PASS** |
| **Razorpay Checkout & Verify** | Orders API, HMAC verification, ₹0 bypass | Robust server-side implementation | **PASS** |
| **Razorpay Webhooks & Queue** | Raw body verification, idempotency queue, RPC worker | Robust atomic queue implementation | **PASS** |
| **Tax Invoices** | GST calculation, invoice generation, PDF download | Fully functional via `pdf-lib` | **PASS** |

---

## 17. RECOMMENDED TARGET ARCHITECTURE

```
┌────────────────────────────────────────────────────────────────────────┐
│                        CENTRAL ENTITLEMENT GATE                        │
│                 (backend/src/services/entitlement.service.ts)           │
├────────────────────────────────────────────────────────────────────────┤
│ 1. Check Active Paid Subscription (user_subscriptions)                 │
│    - If role === 'expert', paid sub is MANDATORY. No trial fallback.   │
│    - If active paid sub exists, GRANT ACCESS (unlimited / plan limits) │
│                                                                        │
│ 2. Role-Based Trial Resolution (Student / Aspirant)                    │
│    - Query user_trials for user_id                                     │
│    - If no trial record exists:                                        │
│      -> Check trial_policies for role. If disabled, DENY ACCESS.       │
│      -> State: NOT_STARTED (Eligible, but trial has not begun)         │
│    - If trial record exists:                                           │
│      -> If NOW() > expires_at: DENY ACCESS (Status: EXPIRED)           │
│      -> If mock_quota_remaining <= 0 OR quiz_quota_remaining <= 0:     │
│         DENY ACCESS (Status: LOCKED_QUOTA_EXHAUSTED)                   │
│      -> Else: GRANT ACCESS (Status: ACTIVE_TRIAL)                      │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 18. RECOMMENDED DATABASE CHANGES

The following schema extensions are recommended for Phase 1 implementation:

```sql
-- 1. Trial Policies Table (Configurable per role)
CREATE TABLE public.trial_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role VARCHAR(30) UNIQUE NOT NULL, -- 'student', 'aspirant'
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    duration_days INT NOT NULL DEFAULT 7,
    mock_quota INT NOT NULL DEFAULT 2,
    quiz_quota INT NOT NULL DEFAULT 5,
    policy_version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User Trials Lifecycle Table
CREATE TABLE public.user_trials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    role VARCHAR(30) NOT NULL,
    policy_version INT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'active', -- 'active', 'expired', 'locked', 'converted'
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    mock_quota_total INT NOT NULL,
    mock_quota_used INT NOT NULL DEFAULT 0,
    quiz_quota_total INT NOT NULL,
    quiz_quota_used INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_role_trial UNIQUE (user_id, role)
);

-- 3. Trial Usage Logs Table
CREATE TABLE public.trial_usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_trial_id UUID NOT NULL REFERENCES public.user_trials(id) ON DELETE CASCADE,
    session_id UUID NOT NULL REFERENCES public.test_sessions(id) ON DELETE CASCADE,
    session_type VARCHAR(20) NOT NULL, -- 'mock', 'quiz'
    deducted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    remaining_mock_quota INT NOT NULL,
    remaining_quiz_quota INT NOT NULL
);

-- 4. Extend subscription_plans visibility_type for Expert plans
ALTER TABLE public.subscription_plans 
    DROP CONSTRAINT IF EXISTS check_visibility_type;
-- Allow 'student', 'aspirant', 'both', 'expert'
```

---

## 19. IMPLEMENTATION DEPENDENCIES

To prevent race conditions, broken routes, or authorization bypasses, implementation must follow this strict sequence:

1. **Prerequisite 1: Database Migration**: Deploy `trial_policies`, `user_trials`, and `trial_usage_logs` before writing controller code.
2. **Prerequisite 2: Centralized Entitlement Engine**: Create a unified `EntitlementService` that both `StudentController`, `AspirantController`, and `ExpertController` invoke.
3. **Prerequisite 3: Admin Plan Management API**: Fix missing `POST /api/admin/subscription/plans` and `POST /api/admin/subscription/subscribers` routes.
4. **Prerequisite 4: Assessment Quota Interceptor**: Wire quota deduction and lock checks directly into `StudentController.startMock`.
5. **Prerequisite 5: Mid-Exam Guard**: Add entitlement verification into `saveAnswer` and `heartbeat`.
6. **Prerequisite 6: Dynamic Landing Page Pricing**: Connect `Pricing.tsx` to database-backed plans without altering approved card design tokens.

---

## 20. PHASE-WISE IMPLEMENTATION ROADMAP

- **Phase 1: Database Architecture & Entitlement Core**
  - Execute schema migration for trial policies, user trials, and quota logs.
  - Implement centralized `EntitlementService` with dual-lock rule.
- **Phase 2: Assessment Quota Deduction & Mid-Exam Guard**
  - Integrate attempt start quota deduction (atomic Postgres transactions).
  - Add in-flight subscription/trial expiration check in `saveAnswer` and `heartbeat`.
  - Implement frontend lock modal for zero-quota and trial-expired states.
- **Phase 3: Expert Subscription Management**
  - Support `expert` visibility in plans.
  - Gate `ExpertController` mock and question creation behind active subscriptions.
  - Build Expert Subscription Dashboard page (`/expert/billing`).
- **Phase 4: Admin Subscription & Trial Configuration**
  - Implement `POST /api/admin/subscription/plans` (create/update plans).
  - Implement `POST /api/admin/subscription/subscribers` (manual grant/gift).
  - Add Trial Policy configuration panel in Admin Subscription settings.
  - Implement User Trial Migration tool (preview, batch reconciliation, audit log).
- **Phase 5: Dynamic Landing Page Pricing & Verification**
  - Populate `Pricing.tsx` dynamically from database while preserving card design.
  - Ensure Student Dashboard only sees Student plans; Aspirant Dashboard only sees Aspirant plans.
  - Execute end-to-end automated Playwright and backend integration verification.

---

## 21. EXACT FILES INSPECTED

The following files were forensically inspected during this audit:

### Backend
- `backend/prisma/schema.prisma`
- `backend/src/server.ts`
- `backend/src/app.ts`
- `backend/src/routes/index.ts`
- `backend/src/routes/subscription.routes.ts`
- `backend/src/routes/admin.routes.ts`
- `backend/src/routes/student.routes.ts`
- `backend/src/routes/aspirant.routes.ts`
- `backend/src/routes/expert.routes.ts`
- `backend/src/routes/webhook.routes.ts`
- `backend/src/routes/cron.routes.ts`
- `backend/src/controllers/subscription.controller.ts`
- `backend/src/controllers/admin.controller.ts`
- `backend/src/controllers/student.controller.ts`
- `backend/src/controllers/aspirant.controller.ts`
- `backend/src/controllers/expert.controller.ts`
- `backend/src/controllers/webhook.controller.ts`
- `backend/src/controllers/cron.controller.ts`
- `backend/src/services/subscription.service.ts`
- `backend/src/config/razorpay.ts`
- `backend/src/config/prisma.ts`
- `backend/src/config/env.ts`
- `backend/src/tests/verify-phase-5-4a-12-analytics-countdown-profile-subscription.ts`

### Database Migrations
- `supabase/migrations/0001_initial_schema.sql`
- `supabase/migrations/0017_subscription_system_native_razorpay.sql`
- `supabase/migrations/0019_subscription_system_production.sql`
- `supabase/migrations/0020_production_hardening.sql`
- `supabase/migrations/0021_pg_cron_subscription_expiry.sql`
- `supabase/migrations/0027_subscription_idempotency_and_audit.sql`
- `supabase/migrations/0031_subscription_hardening_hierarchy_rate_limits.sql`
- `supabase/migrations/0032_billing_addresses_and_subscription_hardening.sql`

### Frontend
- `frontend/components/landing/Pricing.tsx`
- `frontend/components/admin/subscriptions/SubscriptionManagementClient.tsx`
- `frontend/components/dashboard/billing/BillingClient.tsx`
- `frontend/components/dashboard/student/mock/ExecuteSessionModal.tsx`
- `frontend/components/dashboard/student/mock/MockExecuteClient.tsx`
- `frontend/app/student/billing/page.tsx`
- `frontend/app/aspirant/billing/page.tsx`
- `frontend/app/admin/subscriptions/page.tsx`
- `frontend/app/api/admin/subscription/plans/route.ts`
- `frontend/app/api/admin/subscription/subscribers/route.ts`
- `frontend/app/api/admin/subscription/settings/route.ts`
- `frontend/app/api/admin/subscription/overview/route.ts`
- `frontend/app/api/admin/subscription/billing/route.ts`
- `frontend/app/api/admin/subscription/payments/route.ts`
- `frontend/app/api/subscription/details/route.ts`
- `frontend/app/api/subscription/create-checkout/route.ts`
- `frontend/app/api/subscription/create-order/route.ts`
- `frontend/app/api/subscription/verify-payment/route.ts`
- `frontend/app/api/subscription/eligibility/route.ts`
- `frontend/app/api/subscription/calculate-proration/route.ts`
- `frontend/app/api/subscription/billing-address/route.ts`
- `frontend/app/api/subscription/invoices/[id]/pdf/route.ts`
- `frontend/app/api/webhooks/razorpay/route.ts`
- `frontend/app/api/cron/subscription-expiry/route.ts`
- `frontend/lib/services/subscription.service.ts`

---

## 22. GIT STATUS & WORKING TREE RECONCILIATION

Prior to and throughout Phase 0, Git status was forensically verified. **Zero application source code, database schemas, migrations, configuration files, or API contracts were modified during Phase 0.**

The working tree was **NOT** in a blank/empty clean state; rather, it contained pre-existing user modifications and untracked artifacts preserved from the preceding Phase 5.4A.14:

- **21 Modified Files (Preserved):** Frontend and backend controller, client, and skeleton files updated during Phase 5.4A.14 for theme tokens and 7-day journey integration.
- **Untracked Artifacts (Preserved):** Screenshots and test scripts generated during Phase 5.4A.14 verification.
- **Phase 0 Artifacts (Newly Generated):** Only the read-only audit report `docs/audits/PHASE_0_SUBSCRIPTION_MANAGEMENT_FORENSIC_AUDIT.md` was created.

```
On branch main
Your branch is up to date with 'origin/main'.

Changes not staged for commit:
	modified:   backend/src/controllers/aspirant.controller.ts
	modified:   backend/src/controllers/student.controller.ts
	modified:   frontend/app/aspirant/performance/page.tsx
	modified:   frontend/app/student/performance/page.tsx
	modified:   frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx
	modified:   frontend/components/dashboard/aspirant/AspirantPerformanceClient.tsx
	modified:   frontend/components/dashboard/aspirant/AspirantProfileClient.tsx
	modified:   frontend/components/dashboard/leaderboard/LeaderboardClient.tsx
	modified:   frontend/components/dashboard/leaderboard/LeaderboardSkeleton.tsx
	modified:   frontend/components/dashboard/performance/PerformanceCalendarSkeleton.tsx
	modified:   frontend/components/dashboard/performance/PerformanceChartSkeleton.tsx
	modified:   frontend/components/dashboard/performance/PerformanceCompareSkeleton.tsx
	modified:   frontend/components/dashboard/performance/PerformanceHeaderSkeleton.tsx
	modified:   frontend/components/dashboard/performance/PerformanceHistorySkeleton.tsx
	modified:   frontend/components/dashboard/performance/PerformanceKpiSkeleton.tsx
	modified:   frontend/components/dashboard/performance/PerformancePageSkeleton.tsx
	modified:   frontend/components/dashboard/performance/PerformanceSubjectTableSkeleton.tsx
	modified:   frontend/components/dashboard/student/StudentDashboardClient.tsx
	modified:   frontend/components/dashboard/student/StudentPerformanceClient.tsx
	modified:   frontend/components/dashboard/student/StudentProfileClient.tsx
	modified:   package.json

Untracked files:
	backend/src/tests/verify-phase-5-4a-14-theme-visual-calendar.ts
	docs/audits/PHASE_5_4A_14_DASHBOARD_VISUAL_THEME_ROOT_FIX.md
	docs/audits/screenshots/...
	frontend/components/dashboard/shared/ProfileSkeleton.tsx
	frontend/components/dashboard/shared/SevenDayJourneyCard.tsx
	package-lock.json

no changes added to commit (use "git add" and/or "git commit -a")
```

---

## 23. TESTS/CHECKS EXECUTED AND ACTUAL EXIT CODES

| Command Executed | Purpose | Exit Code | Result |
| :--- | :--- | :---: | :--- |
| `git status` | Verify working tree status before audit | `0` | Working tree verified with 21 pre-existing modified files and untracked Phase 5.4A.14 artifacts preserved; zero source files modified in Phase 0. |
| `find backend/src -iname "*subscription*"...` | Locate backend subscription files | `0` | Located 6 files |
| `find frontend -iname "*subscription*"...` | Locate frontend subscription files | `0` | Located 4 core files |
| `grep -n -E "model .*(subscription|plan...)" backend/prisma/schema.prisma` | Locate Prisma subscription models | `0` | Identified 17 models |
| `grep -i "trial" backend/prisma/schema.prisma` | Check for trial models in Prisma | `1` | Proved 0 trial models exist in schema |
| `grep -i "quota" backend/prisma/schema.prisma` | Check for quota models in Prisma | `1` | Proved 0 quota models exist in schema |
| `ls -la supabase/migrations` | Inspect migration files | `0` | 53 migrations cataloged |
| `NODE_PATH=backend/node_modules node -e "..."` | Inspect live `subscription_plans` in DB | `0` | Proved exactly 1 plan exists in DB |
| `NODE_PATH=backend/node_modules node -e "..."` | Check counts of `user_subscriptions`, `payments` | `0` | Proved 0 active subscriptions & 0 payments |
| `grep -rn "getSubscriptionEntitlement" ...` | Trace all entitlement consumers | `0` | Identified 5 caller locations |
| `grep -i "expert" frontend/.../SubscriptionManagementClient.tsx` | Check expert support in Admin UI | `1` | Proved 0 expert references in Admin UI |
| `find frontend/app/expert -iname "*billing*"` | Check for Expert billing page | `0` | Proved 0 billing pages in Expert area |

---

## 24. UNVERIFIED AREAS AND BLOCKERS

1. **Live Razorpay Gateway Execution:** No actual monetary transactions, card charges, UPI intents, or automated webhooks were triggered during this audit, as real transactions are explicitly prohibited in audit-only phases.
2. **Third-Party Razorpay Webhook Ingestion:** Inbound webhooks from Razorpay production servers were not simulated live over the public internet. However, the cryptographic verification logic and database queue processing were inspected and verified statically.
3. **No Database Migration Execution:** No proposed DDL or migrations were executed against PostgreSQL. Schema changes remain strictly recommendations pending approval.

---

## 25. FINAL AUDIT CONCLUSION

The Prefix4Mock platform possesses a robust, secure **Razorpay checkout, HMAC verification, and webhook processing infrastructure**. However, the **business logic governing free trials, quotas, assessment locks, expert subscriptions, dynamic pricing, and admin plan creation is either hardcoded or missing entirely**.

The platform is **NOT READY** for production subscription enforcement until Phase 1 through Phase 5 of the recommended roadmap are systematically implemented.

**Awaiting user approval before proceeding to Phase 1.**

