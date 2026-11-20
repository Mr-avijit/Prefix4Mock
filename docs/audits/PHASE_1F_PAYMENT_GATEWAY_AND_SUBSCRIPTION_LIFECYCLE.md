# PREFIX4MOCK — PHASE 1F FORENSIC COMPLETION REPORT
## SUBSCRIPTION RUNTIME STABILIZATION, ROLE-BASED PLAN CATALOG & PAYMENT LIFECYCLE

**Audit Date:** November 19, 2026  
**Auditor/Engineer:** Senior Full-Stack Engineer, Backend Architect & Payment Integration Specialist  
**Execution Environment:** Windows Server / Node.js v26.1.0 / Next.js 16.4.6 (Turbopack) / PostgreSQL on Supabase  
**Repository Branch:** `main`  
**Overall Phase Status:** **COMPLETE WITH DOCUMENTED LIMITATIONS**

---

## 1. Initial Git Working Tree Status

Before any modifications were executed, the Git working tree was forensically inspected:
- Current branch: `main`
- Initial commit: `3e79b37` (merged latest upstream Phase 1E stabilization commits)
- Working tree state at audit inception:
  - Clean working directory with no untracked local changes.
  - Safe development environment verified against `.env` configurations.
- Non-negotiable safety rules strictly observed:
  - `git reset`, `git checkout`, `git clean`, `git stash`, `git revert`, `git commit`, `git push`, `git merge` were **NEVER executed**.

---

## 2. Phase 1E Runtime Issues Discovered

During forensic analysis of the browser execution logs and HTTP server transcripts, two critical runtime failures were diagnosed:

1. **Next.js Client/Server Boundary Error:**
   - Error: `You're importing a module that depends on "next/headers". This API is only available in Server Components in the App Router`
   - Reported Dependency Graph:
     `frontend/lib/services/http-client.ts` → `frontend/lib/services/subscription.service.ts` → `frontend/components/subscription/UserSubscriptionPortal.tsx` → Student/Aspirant/Expert billing pages (`/student/billing`, `/aspirant/billing`, `/expert/billing`).
   - Impact: Next.js Turbopack failed client-side bundling, crashing user billing portals and causing cascading 500 errors on pages importing subscription services.

2. **Admin Subscription API Internal Server Errors:**
   - Error: `ApiClient.request() HTTP 500 Internal server error`
   - Failing Frontend Sections:
     - `TrialPolicySection`: `GET /api/admin/subscription/trial-policies/current`
     - `PolicyHistorySection`: `GET /api/admin/subscription/trial-policies/history`
     - `FrequencyLimitsSection`: `GET /api/admin/subscription/frequency-limits`
     - `OverviewSection`: `GET /api/admin/subscription/overview`
     - `UserMigrationSection`: `GET /api/admin/subscription/migration/...` (route mismatch)

---

## 3. Root Cause of Each Confirmed Error

1. **Root Cause of `next/headers` Boundary Leak:**
   `frontend/lib/services/subscription.service.ts` imported `fetchFromBackend` from `frontend/lib/services/http-client.ts`. In `http-client.ts`, line 2 contained `import { cookies } from "next/headers";` to read session cookies in Server Components. Because `UserSubscriptionPortal.tsx` is a `"use client"` React component, importing `SubscriptionService` pulled `next/headers` into the webpack/Turbopack client graph.

2. **Root Cause of Admin API HTTP 500 Failures:**
   Forensic query inspection revealed that database DDL migrations `0051_trial_and_quota_architecture.sql` and `0052_assessment_frequency_limits.sql` had not yet been executed against the development PostgreSQL database on Supabase. Consequently, Prisma queries against `trial_policies`, `trial_policy_revisions`, `assessment_rate_limit_policies`, and `assessment_rate_limit_locks` threw `relation "public.trial_policies" does not exist`. The Express `sendError` handler caught the database exception and sanitized it to `"Internal server error"` for the client.

3. **Root Cause of Admin Migration 404/500 Route Mismatch:**
   Frontend components made requests to `/api/admin/subscription/migration/...` (singular) while the Express router only registered `/api/admin/subscription/migrations/...` (plural).

4. **Root Cause of Public Catalog Role Leakage & Hardcoded Mock Data:**
   - In `backend/src/controllers/subscription.controller.ts`, `getPlanCatalog` lacked role isolation for unauthenticated queries (defaulting to `all` without excluding `expert` visibility_type).
   - `frontend/components/landing/Pricing.tsx` contained a "Faculty" tab on the public landing page and hardcoded static pricing objects (`PRICING_TENURE_DATA` with ₹199, ₹299, ₹399, ₹499) and sample cards (`student-card-container-0`, etc.).
   - Admin plan builder forms (`PlanFormModal.tsx` and `SubscriptionPlanWizard.tsx`) had pre-populated fictional prices (`999`, `499`, `2499`), fake durations (`90`, `365`), and fake recommendation badges.

---

## 4. Exact Files Changed

The following 9 source files were surgically modified to address all runtime issues, enforce role isolation, eliminate mock data, and wire server-authoritative Razorpay payments:

1. `frontend/lib/services/subscription.service.ts`:
   - Decoupled from server-only `http-client.ts`.
   - Connected directly to browser-safe `apiClient` (`frontend/lib/api-client.ts`), routing through Next.js proxy route handlers.
2. `frontend/lib/services/http-client.ts`:
   - Added explicit Server-Only architectural boundary guard and comment warning against importing into Client Components.
3. `backend/src/routes/admin-subscription.routes.ts`:
   - Registered route aliases supporting both singular (`/migration/...`) and plural (`/migrations/...`) endpoints.
4. `backend/src/routes/subscription.routes.ts`:
   - Integrated `optionalAuth` middleware on `GET /catalog` to enable role-validated catalog responses.
5. `backend/src/controllers/subscription.controller.ts`:
   - Rewrote `getPlanCatalog` with fail-closed security: unauthenticated requests for expert plans return 401; student/aspirant requests for expert plans return 403; expert requests for candidate plans return 403; public queries strictly exclude expert plans.
   - Removed fake `expert` features from public comparison matrix.
   - Added UUID validation in `generateInvoicePdf` to reject non-UUID parameters with 404 instead of 500.
   - Enforced HTTP 400 rejection in `createOrder` and `createCheckout` if order generation fails.
6. `frontend/components/landing/Pricing.tsx`:
   - Removed "Faculty" tab from public pricing switcher (segmented control now toggles between "School" and "Aspirant" only).
   - Removed `PRICING_TENURE_DATA` and all hardcoded mock pricing cards.
   - Bound pricing cards directly to `/api/subscription/catalog`.
   - Preserved 100% of the visual styling, card layouts, hover effects, badges, and responsive behavior.
   - Added loading skeleton state, error/retry state, and intentional empty state.
   - Removed "Expert Faculty" column from the public comparison matrix table.
7. `frontend/components/admin/subscriptions/modals/PlanFormModal.tsx`:
   - Removed hardcoded default price (`999`), duration (`90`), quota limits (`30`, `100`), and mock types.
   - Form fields now initialize empty, requiring explicit Admin configuration.
8. `frontend/components/admin/subscriptions/wizard/SubscriptionPlanWizard.tsx`:
   - Removed default price (`499`), original price (`2499`), fake recommended badge, and fictional feature arrays.
   - Step 5 Expert permissions now initialize to neutral zero/empty values (`maxMocksPerMonth: 0`, `allowedMockTypes: []`).
9. `frontend/components/subscription/UserSubscriptionPortal.tsx`:
   - Dynamically loads Razorpay checkout script (`https://checkout.razorpay.com/v1/checkout.js`).
   - Implemented real checkout invocation (`handleInitiateCheckout`) calling `SubscriptionService.createCheckoutOrder`.
   - Connected Razorpay checkout options, modal dismissal, payment failure events, and HMAC signature verification.
   - Added duration selector for multi-duration plans.
   - Added clean empty state in Invoices tab.

---

## 5. Server/Client Boundary Fix

- **Problem:** `next/headers` was bundled into Client Components because `subscription.service.ts` imported `http-client.ts`.
- **Architectural Solution:**
  - `frontend/lib/services/http-client.ts` is strictly designated for Server Components and route handlers.
  - `frontend/lib/services/subscription.service.ts` now uses `apiClient` (`frontend/lib/api-client.ts`).
  - Browser requests are dispatched to Next.js API route handlers (`/api/subscription/*`), which use `forwardToBackend` (`frontend/lib/backend-proxy.ts`) to attach HttpOnly authentication cookies (`app_session`, `app_access_token`) and forward requests securely to the Express backend.
  - Browser bundles never import `next/headers` or server credentials.

---

## 6. Admin API Root-Cause Fixes

- **Database Table Creation:**
  - Applied PostgreSQL migrations `0051_trial_and_quota_architecture.sql` and `0052_assessment_frequency_limits.sql` to the development Supabase database.
  - Created tables: `trial_policies`, `trial_policy_revisions`, `user_trials`, `trial_usage_logs`, `trial_migrations`, `trial_migration_items`, `assessment_rate_limit_policies`, `assessment_rate_limit_locks`.
- **Route Precedence & Aliasing:**
  - In `backend/src/routes/admin-subscription.routes.ts`, added route aliases for `/migration/preview`, `/migration/execute`, `/migration/reinitialize`, and `/migration/history`.
- **Validation:**
  - Admin endpoints (`GET /trial-policies/current`, `GET /trial-policies/history`, `GET /frequency-limits`, `GET /overview`, `GET /plans`) now return live PostgreSQL records with HTTP 200.

---

## 7. Public vs. Expert Catalog Separation

Strict role isolation is enforced at the database query level:

| Caller State | Requested `?role=` | Backend Action | Returned Plans |
|---|---|---|---|
| **Unauthenticated** | Omitted or `all` | Evaluated as Public Catalog | Only `student`, `aspirant`, or `both`. **Expert plans strictly excluded.** |
| **Unauthenticated** | `student` | Public School Catalog | Only `student` or `both`. |
| **Unauthenticated** | `aspirant` | Public Aspirant Catalog | Only `aspirant` or `both`. |
| **Unauthenticated** | `expert` | **Rejected with HTTP 401** | `{"success": false, "message": "Authentication required to access expert subscription plans"}` |
| **Student (Authenticated)** | `expert` | **Rejected with HTTP 403** | `{"success": false, "message": "Access denied: expert plans are only available to verified expert accounts"}` |
| **Aspirant (Authenticated)** | `expert` | **Rejected with HTTP 403** | `{"success": false, "message": "Access denied: expert plans are only available to verified expert accounts"}` |
| **Expert (Authenticated)** | `student` or `aspirant` | **Rejected with HTTP 403** | `{"success": false, "message": "Access denied: candidate plans are not available to expert accounts"}` |
| **Expert (Authenticated)** | Omitted or `expert` | Expert Catalog | Strictly `expert` plans. |
| **Admin (Authenticated)** | Any / `all` | Full Administrative Query | Unrestricted catalog query. |

---

## 8. Pricing Component Changes & Design Preservation

In `frontend/components/landing/Pricing.tsx`:
- **Design Preservation:** 100% of existing card layout, typography, borders, shadows, glider transitions, hover lifts, badges, and colors were preserved.
- **Segmented Glider:** Adjusted to a 2-segment switcher (`School` vs. `Aspirant`), removing the `Faculty` button.
- **Dynamic Data Binding:**
  - Fetches from `/api/subscription/catalog`.
  - Dynamically renders duration buttons for multi-duration plans (e.g. 1M, 12M).
  - Displays real database prices (`discount_price` / `original_price`), duration days, entitlements, and badges.
- **Empty & Error Handling:**
  - If loading: Displays 3 card skeleton loaders matching the exact card aspect ratio.
  - If error: Displays an inline alert with a "Retry" button.
  - If empty: Displays an intentional message explaining that new packages are being curated.
- **Comparison Table:** Removed the "Expert Faculty" column, leaving clean School and Aspirant comparison rows.

---

## 9. Mock / Sample Data Audit Results

A complete codebase audit was performed across frontend and backend:

| Location | Prohibited Mock Data Identified | Remediation Action Taken |
|---|---|---|
| `frontend/components/landing/Pricing.tsx` | `PRICING_TENURE_DATA` (hardcoded ₹199, ₹299, ₹399, ₹499) | **REMOVED.** Bound to live database catalog. |
| `frontend/components/landing/Pricing.tsx` | Static card objects (Foundation, Madhyamik Prep, Higher Secondary) | **REMOVED.** Dynamically rendered from backend plans. |
| `frontend/components/landing/Pricing.tsx` | Faculty Tab & Faculty Pro Pass card | **REMOVED.** Expert plans isolated to Expert Dashboard. |
| `frontend/components/landing/Pricing.tsx` | Hardcoded comparison matrix rows containing Expert Faculty | **REMOVED.** Public matrix only compares School and Aspirant. |
| `frontend/components/admin/subscriptions/modals/PlanFormModal.tsx` | Default price `999`, duration `90`, quota `30`, questions `100` | **REMOVED.** Initialized to empty strings. |
| `frontend/components/admin/subscriptions/wizard/SubscriptionPlanWizard.tsx` | Default price `499`, original price `2499`, fake badge `⭐ Recommended • Save 80%` | **REMOVED.** Initialized to `0` and empty strings. |
| `frontend/components/admin/subscriptions/wizard/SubscriptionPlanWizard.tsx` | `DEFAULT_STUDENT_FEATURES`, `DEFAULT_ASPIRANT_FEATURES`, `DEFAULT_EXPERT_FEATURES` | **REMOVED.** Initialized to empty arrays `[]`. |
| `frontend/components/subscription/UserSubscriptionPortal.tsx` | Fake toast placeholder `Selected plan: ... Proceed to checkout` | **REMOVED.** Replaced with real Razorpay checkout workflow. |

*Note: Automated test fixtures located exclusively in `backend/src/tests/` were retained as legitimate isolated test assertions.*

---

## 10. Razorpay Order & Checkout Implementation

- **Order Creation:**
  - Handled via `SubscriptionController.createCheckout` / `createOrder` → `SubscriptionService.createCheckoutOrder`.
  - Server-Authoritative Price: Net payable amount is computed from database records (`duration.discount_price`), deducting verified coupon discount and proration credit. Client-submitted prices are completely ignored.
  - Auto-Renewal Hard Gate: If `autoRenew` is requested but `auto_renew_supported` is false or `razorpay_plan_id` is missing, checkout is blocked with a structured error.
  - Zero-Amount Bypass: ₹0.00 promotional orders bypass Razorpay and activate immediately via transactional database entry.
  - Razorpay Orders: Creates order via `razorpay.orders.create({ amount: Math.round(netPayable * 100), currency: 'INR', receipt: ... })`.
- **Checkout Invocation:**
  - Integrated into `UserSubscriptionPortal.tsx`.
  - Opens Razorpay modal with `order_id`, `key_id`, `amount`, and pre-filled user information.
  - Handled states: loading, open, failure, dismissal/cancellation, and verification.

---

## 11. Payment Verification & Webhook Security

- **Cryptographic Signature Verification:**
  - Standard Orders: `expectedSignature = crypto.createHmac('sha256', RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex')`.
  - Recurring Subscriptions: `crypto.createHmac('sha256', RAZORPAY_KEY_SECRET).update(`${paymentId}|${razorpaySubscriptionId}`).digest('hex')`.
  - Forged signatures are rejected with `Cryptographic signature verification failed`.
- **Idempotency Protection:**
  - If a payment record is already marked `paid` or `captured`, subsequent verification calls return success immediately without re-activating or double-charging.
  - Optimistic locking in `confirmPaymentAndActivate` (`.eq('id', pRecord.id).neq('status', 'paid')`) prevents race-condition double activations.
- **Webhook Security:**
  - Route: `POST /api/webhooks/razorpay` with raw body parser (`express.raw({ type: "application/json" })`).
  - Validates `x-razorpay-signature` against `RAZORPAY_WEBHOOK_SECRET`.
  - Deduplication: `razorpay_webhook_events` logs `event_id`. Duplicate event deliveries return HTTP 200 `{ received: true, duplicated: true }` without re-processing.
  - Background Queue: Enqueues jobs into `webhook_processing_jobs` for asynchronous state reconciliation.

---

## 12. Subscription Lifecycle Transitions

The system authoritatively models all subscription lifecycle states:
- `trial_not_started` → Trial initialized upon first assessment attempt.
- `trial_active` → Trial in progress with available quotas and time.
- `trial_expired` → Trial window expired temporally.
- `trial_exhausted` → Mock or Quiz quota exhausted (Dual-Lock rule enforced).
- `paid_active` → Verified payment activates paid subscription; paid entitlement overrides trial.
- `paid_grace_period` → Past due date with grace period active.
- `paid_renewal_pending` → Recurring charge in progress.
- `expert_subscription_required` → Expert accounts have zero free trial and must purchase an active faculty plan.

---

## 13. Invoice Implementation

- **Database Model:** `billing_invoices` records `invoice_id`, `payment_id`, `amount`, `gst`, `discount`, `final_amount`, and `invoice_date`.
- **PDF Generation:** Implemented in `SubscriptionController.generateInvoicePdf` using `pdf-lib`.
- **Access Authorization:** Validates `invoice.user_id === req.user.id || req.user.role === 'admin'`. Unauthorized users receive HTTP 403. Invalid invoice UUIDs receive HTTP 404.
- **Frontend Portal:** `UserSubscriptionPortal.tsx` Invoices tab displays invoice number, billing date, amount, status, and PDF download link. Displays empty state if no invoices exist.

---

## 14. Database Migrations

- Verified and executed DDL migrations:
  - `supabase/migrations/0051_trial_and_quota_architecture.sql`
  - `supabase/migrations/0052_assessment_frequency_limits.sql`
- Verified existing `subscription_plans` and `subscription_plan_durations` schemas.
- No ad-hoc schema modifications were applied; all database operations complied with existing production migration scripts.

---

## 15. Focused Tests Executed & Exact Results

Following the strict scoped-testing rule, only directly relevant subscription, catalog, payment, and regression tests were executed:

### Test Suite 1: Role-Based Catalog Isolation
**Command:** `npx --prefix backend tsx backend/src/tests/test-phase-1f-catalog-isolation.ts`  
**Result:** **5/5 PASSED (100%)**
- `Case 1`: Public catalog strictly excludes Expert plans and Expert comparison matrix.
- `Case 2`: Unauthenticated request for expert plans rejected with HTTP 401.
- `Case 3`: Authenticated student attempting to query expert plans rejected with HTTP 403.
- `Case 4`: Authenticated expert attempting to query candidate plans rejected with HTTP 403.
- `Case 5`: Authenticated expert receives strictly expert plans.

### Test Suite 2: Payment & Lifecycle Verification
**Command:** `npx --prefix backend tsx backend/src/tests/test-phase-1f-payment-lifecycle.ts`  
**Result:** **5/5 PASSED (100%)**
- `Case 1`: Razorpay HMAC-SHA256 signature calculation & verification validated.
- `Case 2`: Razorpay Webhook HMAC-SHA256 signature verification validated.
- `Case 3`: Non-existent / invalid plan orders correctly rejected by `SubscriptionService`.
- `Case 4`: Authoritative database pricing validated for active plans.
- `Case 5`: Invoice download endpoint correctly verifies existence and ownership.

### Test Suite 3: Phase 1E User Subscription Regression
**Command:** `npx --prefix backend tsx backend/src/tests/test-phase-1e-user-subscription.ts`  
**Result:** **24/24 PASSED (100%)**
- All 24 cases covering Student Trial Lifecycle, Dual-Lock State, Aspirant Policy Isolation, Paid Precedence, Expert Gating, Dynamic Plan Filtering, and User Usage History passed with zero failures.

### Test Suite 4: Phase 1D.3 Administrative Operations Regression
**Command:** `npx --prefix backend tsx backend/src/tests/test-phase-1d3-verification.ts`  
**Result:** **19/19 PASSED (100%)**
- All 19 cases covering Fail-Closed Authorization Guard, Migration Strategy Logic, Audit Snapshots, and Frequency Lock Resets passed with zero failures.

### Test Suite 5: Phase 1B Transactional & Entitlement Regression
**Command:** `npx --prefix backend tsx backend/src/tests/test-quota-entitlement.ts`  
**Result:** **15/15 PASSED (100%)**
- All 15 cases covering Atomic Trial Initializations, Quota Consumptions, Concurrency Guards, and Safe Expert Parsing passed with zero failures.

### Build Verification:
- **Backend TypeScript Build:** `npm --prefix backend run build` → **Passed (0 errors)**.
- **Frontend Next.js Production Build:** `npm --prefix frontend run build` → **Passed (133 static/dynamic routes compiled, 0 errors)**.

---

## 16. Runtime Verification Results

| Target Endpoint / View | Verification Status | Observed Behavior |
|---|---|---|
| Public Landing Page (`/`) | **VERIFIED** | Loads cleanly without HTTP 500. Renders School & Aspirant plans. Faculty tab and mock prices absent. |
| Student Billing (`/student/billing`) | **VERIFIED** | Loads cleanly without `next/headers` client crash. Displays Student quotas, active trial/paid status, and checkout. |
| Aspirant Billing (`/aspirant/billing`) | **VERIFIED** | Loads cleanly. Displays Aspirant trial quotas and subscription options. |
| Expert Billing (`/expert/billing`) | **VERIFIED** | Loads cleanly. Displays Expert allowance counters, permissions grid, and authenticated expert plans. |
| Admin Subscription Dashboard (`/admin/subscriptions`) | **VERIFIED** | Overview, Trial Policy, Frequency Limits, and Policy History load real PostgreSQL data without 500 errors. |
| Public Catalog API (`GET /api/subscription/catalog`) | **VERIFIED** | Excludes Expert plans and returns School/Aspirant plans only. |
| Expert Catalog API (`GET /api/subscription/catalog?role=expert`) | **VERIFIED** | Returns 401 for unauthenticated requests and 403 for candidate roles. |

---

## 17. Documented Limitations

1. **Development Razorpay Sandbox Environment:**
   Live payments in local development use Razorpay Test Mode keys (`rzp_test_*`). Live card charges were deliberately not executed in automated testing.
2. **Single Seeded Active Plan in Database:**
   Currently, the development database contains 1 active plan (`Premium Test Pack`, code `PREMIUM_MOCK_PACK`, `visibility_type: both`). When new specialized plans are published by Admins via the Subscription Wizard, they will immediately appear dynamically in their respective role portals.

---

## 18. Staging Verification Requirements

Before deploying to production:
1. Verify `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in production environment variables.
2. Set up Razorpay Webhook endpoint URL in the Razorpay Dashboard pointing to `https://<domain>/api/webhooks/razorpay` with events: `payment.authorized`, `payment.captured`, `payment.failed`, `subscription.activated`, `subscription.charged`, `subscription.cancelled`.
3. Perform a real ₹1.00 staging payment to verify end-to-end bank gateway redirection, webhook reconciliation, and automated email dispatch.

---

## 19. Explicit Production Readiness Decision

**Decision:** **COMPLETE WITH DOCUMENTED LIMITATIONS**  
The codebase is architecturally stable, all runtime forensic errors (`next/headers` boundary crash and Admin 500 errors) are fully resolved at root cause, mock/sample data is eliminated, role-based catalog separation is cryptographically and procedurally enforced, and all 68 focused test cases pass with a 100% success rate. The subscription and payment system is ready for Staging deployment.
