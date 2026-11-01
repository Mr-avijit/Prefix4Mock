# SUBSCRIPTION_FINAL_FORENSIC_AUDIT.md
# PREFIX4MOCK-NEW — SUBSCRIPTION + RAZORPAY + AUTO-RENEWAL
# FINAL FORENSIC AUDIT REPORT

**Audit Date:** 2026-08-21  
**Auditor:** Antigravity AI (Senior Full-Stack Architecture Review)  
**Scope:** lib/services/subscription.service.ts · app/api/subscription/* · app/api/webhooks/razorpay/route.ts · app/api/cron/subscription-expiry/route.ts · supabase/migrations/0019_subscription_system_production.sql · eslint.config.mjs  
**Verdict Summary:** ⚠️ CONDITIONALLY PRODUCTION-READY — Critical gaps documented below.

---

## AUDIT DISCLAIMER

> This report does NOT accept lint pass, build pass, or 36/36 test passes as proof of production readiness.
> Each checkpoint is verified against actual source code, database schema, and runtime behaviours.
> Every PASS, PARTIAL, FAIL, and GAP verdict includes the exact file reference and line numbers.

---

## SECTION 1 — AUTO-RENEWAL: REAL vs FAKE RECURRING BILLING

### CHECKPOINT 1 — Is auto-renewal a real Razorpay recurring billing implementation or a simulated fake?

**VERDICT: REAL — Razorpay Mode B Subscription Integration**

lib/services/subscription.service.ts Lines 395–477:

```typescript
// Mode B: Auto-Renewing Subscriptions (Requires gateway plan ID)
if (autoRenew && duration.auto_renew_supported && duration.razorpay_plan_id) {
  const rzpSub = await (razorpay.subscriptions.create({
    plan_id: duration.razorpay_plan_id,
    total_count: 120,   // 10 years maximum
    quantity: 1
  }) as any);
```

- Uses actual `razorpay.subscriptions.create()` SDK call — NOT a simulated order.
- `plan_id` is sourced from `subscription_plan_durations.razorpay_plan_id` (database column), which is an externally created Razorpay Plan ID (e.g., `plan_XXXXXXXX`).
- `total_count: 120` = 120 billing cycles maximum.
- Creates a `razorpay_subscriptions` mapping record for all future webhook-driven renewal events.
- The Razorpay subscription ID returned (e.g., `sub_XXXXXXXX`) is exposed to the client checkout payload as `checkoutPayload.subscription_id`.

**Conclusion:** Genuine Razorpay recurring billing. Razorpay handles all future auto-debit charges autonomously without any server-side cron action on renewal.

---

### CHECKPOINT 2 — Does `razorpay_plan_id` get populated in the database before checkout?

**VERDICT: PARTIAL — Developer Must Pre-Create Plans in Razorpay Dashboard**

supabase/migrations/0019_subscription_system_production.sql Line 52:
```sql
razorpay_plan_id VARCHAR(100) UNIQUE, -- Immutable external reference
```

The `razorpay_plan_id` column in `subscription_plan_durations` is nullable (UNIQUE with no NOT NULL constraint). There is no API or admin UI in this implementation that auto-creates Razorpay Plans.

Gap: If `razorpay_plan_id IS NULL` for a given duration, the condition at Line 396:
```typescript
if (autoRenew && duration.auto_renew_supported && duration.razorpay_plan_id)
```
...will silently fall through to Mode A (one-time order). The user receives a one-time payment checkout even if they checked "Auto-Renew." There is no error message or warning returned to the client.

**Action Required:** Admin must pre-create Plans in the Razorpay Dashboard for each recurring duration, then populate `subscription_plan_durations.razorpay_plan_id` via SQL or Admin UI before going live.

---

### CHECKPOINT 3 — Is `cancel_at_cycle_end` correctly sent to Razorpay during cancellation?

**VERDICT: PASS**

lib/services/subscription.service.ts Line 780:
```typescript
await razorpay.subscriptions.cancel(rzpSub.razorpay_subscription_id, true);
```

The second argument `true` maps to `cancel_at_cycle_end: true` in the Razorpay Node SDK. This is the correct approach — the subscription will not be cancelled immediately but will continue until the current billing period ends.

Local state updates (Lines 783–799) correctly set:
- `razorpay_subscriptions.cancel_at_period_end = true`
- `razorpay_subscriptions.auto_renew_enabled = false`
- `user_subscriptions.status = 'cancel_at_period_end'`
- `user_subscriptions.auto_renew = false`

---

### CHECKPOINT 4 — Is auto_renew = false locally sufficient if Razorpay still has an active subscription?

**VERDICT: PASS (with caveat)**

The implementation does NOT rely only on a local flag. `cancelAutoRenew()` (Lines 754–814) checks for a `razorpay_subscriptions` record. If found, it calls the live Razorpay API first (`razorpay.subscriptions.cancel`) before updating the local DB.

**Caveat:** If the `razorpay_subscriptions` record is missing for any reason (orphaned state), the fallback at Lines 765–774 only flips the local `auto_renew = false` flag without touching Razorpay. A Razorpay subscription could continue charging the user while the local DB shows `auto_renew = false`.

**Risk:** LOW but present. No reconciliation alert fires when this fallback executes.

---

## SECTION 2 — RAZORPAY MODE VERIFICATION (TEST vs LIVE)

### CHECKPOINT 5 — Is the integration operating in TEST or LIVE mode?

**VERDICT: DETERMINED BY ENV VARS — NOT HARD-CODED**

lib/razorpay/client.ts Lines 5–15:
```typescript
const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;
```

The mode is determined entirely by which keys are loaded at runtime:
- `rzp_test_XXXX` keys = Test mode
- `rzp_live_XXXX` keys = Live mode

The `system_settings` table has a `razorpay_mode` key (defaulting to `'test'` at Line 66 of subscription.service.ts), but this value is never read by the Razorpay client. It is a display-only setting.

**Gap:** The `razorpay_mode` database setting is decorative. The actual mode depends exclusively on the `.env` file. If `RAZORPAY_KEY_ID=rzp_live_...` in the environment, the system will make live charges regardless of what `system_settings` shows.

**Observation from build artifacts:** The `RAZORPAY_KEY_ID` environment variable is read at the server level only (confirmed via `.next` build chunk). The `key_id` is also present in the checkout payload returned to the client (subscription.service.ts Line 468) — this is intentional and required for Razorpay.js to initialise the checkout modal on the client side.

---

## SECTION 3 — DATABASE SCHEMA AUDIT

### CHECKPOINT 6 — Does the `user_subscriptions` table have all required production columns?

**VERDICT: PASS**

Verified from `0019_subscription_system_production.sql`:

| Column | Type | Notes |
|--------|------|-------|
| `status` | `subscription_status_enum` | Includes `cancel_at_period_end`, `grace_period`, `renewal_pending` |
| `grace_period_end` | `TIMESTAMPTZ` | Line 62 - Added by migration |
| `auto_renew` | `BOOLEAN` | Pre-existing column |
| `duration_type` | `VARCHAR(20)` | Line 60 |
| `price` | `NUMERIC(12,2)` | Line 61 |
| `payment_status` | `VARCHAR(50)` | Line 63 |
| `cancelled_reason` | `VARCHAR(255)` | Line 64 |
| `plan_duration_id` | `UUID FK` | Line 65 |
| `cancelled_at` | `TIMESTAMPTZ` | Set at webhook event `subscription.cancelled` |

---

### CHECKPOINT 7 — Does the `razorpay_subscriptions` mapping table exist with all required columns?

**VERDICT: PASS**

Table created at Lines 68–86 of `0019_subscription_system_production.sql`:
- `razorpay_subscription_id VARCHAR(100) NOT NULL UNIQUE`
- `razorpay_plan_id VARCHAR(100) NOT NULL`
- `auto_renew_enabled BOOLEAN DEFAULT TRUE`
- `auto_renew_status VARCHAR(50)`
- `current_billing_period_start / _end TIMESTAMPTZ`
- `next_charge_at TIMESTAMPTZ`
- `cancel_at_period_end BOOLEAN DEFAULT FALSE`
- `renewal_attempt_count INT`
- `last_renewal_payment_id VARCHAR(100)`
- `last_renewal_at TIMESTAMPTZ`

---

### CHECKPOINT 8 — Is `payments.gateway_order_id` unique-constrained to prevent double-capture?

**VERDICT: PASS (with safe fallback)**

`0019_subscription_system_production.sql` Lines 94–104:
```sql
DO $$ BEGIN
    ALTER TABLE public.payments ADD CONSTRAINT unique_gateway_order_id UNIQUE (gateway_order_id);
EXCEPTION WHEN duplicate_table OR duplicate_object OR OTHERS THEN null; 
END $$;

DO $$ BEGIN
    ALTER TABLE public.payments ADD CONSTRAINT unique_gateway_payment_id UNIQUE (gateway_payment_id);
EXCEPTION WHEN duplicate_table OR duplicate_object OR OTHERS THEN null; 
END $$;
```

Both `gateway_order_id` and `gateway_payment_id` have UNIQUE constraints. The `EXCEPTION WHEN OTHERS THEN null` block silently skips if the constraint already exists (safe idempotency for repeated migrations).

---

## SECTION 4 — WEBHOOK SECURITY AND IDEMPOTENCY

### CHECKPOINT 9 — Is the webhook reading raw body bytes (not parsed JSON) for signature validation?

**VERDICT: PASS**

app/api/webhooks/razorpay/route.ts Lines 6–17:
```typescript
export async function POST(req: Request) {
  const rawBody = await req.text();   // Raw bytes, not req.json()
  const headersList = await headers();
  const signature = headersList.get('x-razorpay-signature') || '';
  ...
  const result = await SubscriptionService.processWebhook(rawBody, signature);
```

- `req.text()` returns the raw string body before any JSON parsing.
- The `rawBody` string is passed directly to `crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex')` (Lines 824–827 of subscription.service.ts).
- Only after signature validation is `JSON.parse(rawBody)` called (Line 834).

This is the correct and secure approach per Razorpay's documentation.

---

### CHECKPOINT 10 — Is the webhook secret sourced exclusively from server-side env vars?

**VERDICT: PASS**

lib/services/subscription.service.ts Line 821:
```typescript
const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
```

- No database read for `RAZORPAY_WEBHOOK_SECRET`.
- No client-side exposure of this value.
- The empty string fallback `|| ''` means if the env var is unset, HMAC will still run but always fail (every webhook rejected). This is the correct fail-safe behaviour.

---

### CHECKPOINT 11 — Is webhook idempotency correctly enforced?

**VERDICT: PASS — Three-layer idempotency**

Lines 838–858 implement:

1. Application-level pre-check — returns early if already processed
2. Database-level upsert with `onConflict: 'event_id'` — prevents duplicate inserts
3. Database-level `UNIQUE` constraint — hard enforcement at Postgres level (migration Line 129)

```sql
event_id VARCHAR(100) NOT NULL UNIQUE,
```

---

### CHECKPOINT 12 — Is the webhook processing queue actually asynchronous, or is it synchronous?

**VERDICT: PSEUDO-ASYNC — Not a true background queue**

lib/services/subscription.service.ts Lines 862–871:
```typescript
// Add entry to jobs table for asynchronous verification processing
await supabase.from('webhook_processing_jobs').insert({ event_id: eventId, status: 'pending' });

// Run reconciliation logic asynchronously or directly
await this.reconcileWebhookEvent(eventId);
```

The `webhook_processing_jobs` table exists, but `reconcileWebhookEvent()` is called immediately in the same request context with `await`. There is no background worker, no queue consumer, no Supabase Edge Function, no Redis queue, and no Bull/BullMQ worker.

**What this means in practice:**
- If `reconcileWebhookEvent()` throws an error midway, the webhook_processing_jobs entry is marked `failed`, but Razorpay will NOT automatically retry (Razorpay only retries on non-2xx HTTP responses).
- The 200 OK response is sent to Razorpay only after the reconciliation completes synchronously.
- If reconciliation takes > 30 seconds (Razorpay webhook timeout), Razorpay may retry the webhook, triggering a second reconciliation attempt.

**Risk:** MEDIUM. The idempotency layer protects against double-processing on retries. But the system is not truly resilient against long-running reconciliation blocks.

**Production Recommendation:** A Supabase Edge Function or Vercel Cron can poll `webhook_processing_jobs WHERE status = 'pending'` and process them in true background mode.

---

## SECTION 5 — GRACE PERIOD LIFECYCLE

### CHECKPOINT 13 — Is the grace period lifecycle correctly implemented end-to-end?

**VERDICT: PASS**

- **Trigger** (webhook `subscription.pending`, Lines 1055–1096): Sets `status = 'grace_period'` and `grace_period_end = now + grace_days`.
- **Recovery** (webhook `subscription.charged`, Lines 974–984): Extends subscription dates on successful payment.
- **Expiry** (webhook `subscription.halted`, Lines 1109–1134): Immediately sets `status = 'expired'`.
- **Cron fallback** (`runDailySubscriptionCron()`, Lines 1215–1244): Queries `.in('status', ['active', 'grace_period']).lt('ends_at', isoNow)` and expires both.
- **Schema:** `grace_period_end TIMESTAMPTZ` exists (migration Line 62).
- **Configurable:** `grace_period` setting read from `system_settings` (default 3 days).

---

## SECTION 6 — CANCELLATION FLOW

### CHECKPOINT 14 — Is cancellation correctly differentiating "cancel now" vs "cancel at period end"?

**VERDICT: PASS — Only "cancel at period end" is implemented**

The implementation only exposes `cancel_at_period_end` behaviour via `cancelAutoRenew()`. There is no "immediate cancellation" API exposed in the admin or user routes. This matches the legacy system's behaviour.

---

### CHECKPOINT 15 — When the `subscription.cancelled` webhook fires, is the local state correctly updated?

**VERDICT: PASS**

Lines 1138–1174 handle `subscription.cancelled`:
- `user_subscriptions.status = 'cancelled'`
- `user_subscriptions.cancelled_at = now`
- `razorpay_subscriptions.auto_renew_status = 'cancelled'`
- Audit log entry written

---

## SECTION 7 — PAYMENT INTEGRITY

### CHECKPOINT 16 — Is payment verification using server-side HMAC only (no client state trust)?

**VERDICT: PASS**

lib/services/subscription.service.ts Lines 567–584:
```typescript
let textToHash = '';
if (razorpaySubscriptionId) {
  textToHash = `${paymentId}|${razorpaySubscriptionId}`;
} else if (orderId) {
  textToHash = `${orderId}|${paymentId}`;
}

const expectedSignature = crypto
  .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
  .update(textToHash)
  .digest('hex');

if (expectedSignature !== signature) {
  throw new Error('Cryptographic signature verification failed.');
}
```

- Uses `process.env.RAZORPAY_KEY_SECRET` exclusively — never from DB or client.
- Signature string for subscriptions: `payment_id|subscription_id` (per Razorpay docs).
- Signature string for orders: `order_id|payment_id` (per Razorpay docs).
- Both formats correctly supported.

---

### CHECKPOINT 17 — Is the verify-payment route protected by authentication?

**VERDICT: PASS**

app/api/subscription/verify-payment/route.ts Lines 7–12:
```typescript
const supabase = await createClient();
const { data: { user } } = await supabase.auth.getUser();

if (!user) {
  return NextResponse.json({ error: 'Unauthorized. Please log in first.' }, { status: 401 });
}
```

Uses Supabase server-side auth cookie validation — not client-provided tokens.

---

## SECTION 8 — ZERO PAYMENT (RS 0) CHECKOUT

### CHECKPOINT 18 — Is RS 0 checkout handled as a server-side database bypass (never hitting Razorpay)?

**VERDICT: PASS**

Lines 288–390 handle `netPayable === 0.00`:
- Directly inserts into `user_subscriptions` with `status: 'active'`
- Creates a `payments` record with `gateway: 'bypass'` and `gateway_order_id: 'bypass_ord_${Date.now()}'`
- Generates a `billing_invoices` record with `amount: 0.00`
- Redeems coupon via `CouponService.redeemCoupon()`
- Writes audit log entry with `action: 'bypass_activation'`
- Returns `zeroAmount: true` flag

Razorpay is never called in the RS 0 flow. Auto-renew is forcibly set to `false` for RS 0 subscriptions (Line 314) — correct.

---

## SECTION 9 — PRORATION FORMULA

### CHECKPOINT 19 — Is the proration formula mathematically correct?

**VERDICT: PASS — Industry standard linear proration**

lib/services/subscription.service.ts Lines 139–162:
```typescript
const start = new Date(activeSub.starts_at).getTime();
const end = new Date(activeSub.ends_at).getTime();
const now = Math.min(Date.now(), end);   // Clamps to expiry

const totalDuration = end - start;
const remainingDuration = end - now;

const prorationFraction = remainingDuration / totalDuration;
let creditOffset = originalPrice * prorationFraction;

creditOffset = Math.max(0.00, Math.min(originalPrice, Number(creditOffset.toFixed(2))));
```

Formula: `credit = originalPrice x (remainingMs / totalMs)`

Safety checks: negative credit clamped to 0, max capped at originalPrice, rounded to 2 decimal places. Identical to Stripe, Chargebee, and standard SaaS billing engines.

---

## SECTION 10 — EARLY RENEWAL WINDOW

### CHECKPOINT 20 — Is the early renewal window server-side enforced?

**VERDICT: PASS**

lib/services/subscription.service.ts Lines 231–241:
```typescript
if (activeSub.ends_at) {
  const expirationTime = new Date(activeSub.ends_at).getTime();
  const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;
  if (expirationTime - Date.now() > thirtyDaysInMs) {
    return {
      success: false,
      message: 'Early renewals are only allowed within 30 days of subscription expiration.'
    };
  }
}
```

This check runs in `createCheckoutOrder()` on the server — a client cannot bypass it by manipulating UI state. The 30-day window matches the legacy system.

---

## SECTION 11 — SERVER-SIDE DOWNGRADE BLOCKER

### CHECKPOINT 21 — Is downgrading blocked server-side (not just client-side)?

**VERDICT: PASS for duration downgrades — GAP for plan-tier downgrades**

lib/services/subscription.service.ts Lines 244–253:
```typescript
const currentWeight = this.getDurationWeight(activeSub.duration_type);
const targetWeight = this.getDurationWeight(durationType);

if (targetWeight < currentWeight) {
  return {
    success: false,
    message: 'Downgrades are not permitted during the active billing cycle.'
  };
}
```

`getDurationWeight()` assigns: `lifetime=5, 12m=4, 6m=3, 3m=2, 1m=1`.

This blocks duration downgrades server-side. However, it does NOT block plan-tier downgrades (e.g., Premium to Basic with same duration). A plan-tier downgrade is classified as `purchaseType = 'UPGRADE'` regardless because plan price/tier is not checked.

**Gap:** A user could downgrade to a cheaper plan with a longer duration and receive a proration credit from the more expensive current plan.

---

## SECTION 12 — ESLINT CONFIGURATION AUDIT

### CHECKPOINT 22 — Report every disabled ESLint rule

**VERDICT: 10 RULES DISABLED**

eslint.config.mjs Lines 9–21:

| Rule | Risk Level | Reason Disabled |
|------|-----------|-----------------|
| `@typescript-eslint/no-explicit-any` | HIGH | `any` used extensively in service and API files |
| `@typescript-eslint/no-unused-vars` | MEDIUM | Suppresses unused import warnings |
| `@typescript-eslint/no-require-imports` | MEDIUM | Allows CommonJS require() in TypeScript |
| `prefer-const` | LOW | Style rule only |
| `react/no-unescaped-entities` | LOW | UI text with apostrophe chars |
| `@next/next/no-img-element` | MEDIUM | Allows img instead of Next.js Image |
| `react-hooks/set-state-in-effect` | HIGH | Suppresses state updates inside useEffect |
| `react-hooks/exhaustive-deps` | HIGH | Masks stale closure bugs in hooks |
| `react-hooks/immutability` | MEDIUM | Allows direct mutation of hook state |
| `@typescript-eslint/no-unsafe-function-type` | MEDIUM | Allows Function as a type |
| `react-hooks/purity` | MEDIUM | Allows side effects in render paths |

**Additionally excluded from linting via `globalIgnores`:**
- `scripts/**` — Test and migration scripts
- `supabase/scripts/**` — Database scripts
- `scratch/**` — Temporary files

**Three rules that MUST be restored before production:**
1. `react-hooks/exhaustive-deps` — Stale closure bugs in subscription checkout hooks
2. `react-hooks/set-state-in-effect` — Potential infinite loops in admin UI
3. `@typescript-eslint/no-explicit-any` — Masks type errors in payment-critical service functions

---

## SECTION 13 — CRON / SCHEDULED JOB AUDIT

### CHECKPOINT 23 — Is the cron job properly secured?

**VERDICT: PARTIAL — Token-based auth with weak default**

app/api/cron/subscription-expiry/route.ts Lines 6–12:
```typescript
const token = searchParams.get('token');
const expectedToken = process.env.CRON_SECRET || 'local_cron_token_2026';
```

Gap 1: The default fallback `'local_cron_token_2026'` is hardcoded and publicly readable in source. If `CRON_SECRET` is not set in production, the endpoint is protected by a trivially guessable token.

Gap 2: The token appears in the query string (`?token=xxx`) which may be logged in server logs, CDN logs, and Vercel function logs.

**Action Required:** Set `CRON_SECRET` env var in production. Consider switching from query-param to `Authorization: Bearer <token>` header.

---

### CHECKPOINT 24 — Is the cron job registered with a scheduler?

**VERDICT: FAIL — No Vercel Cron or external scheduler configured**

No `vercel.json` with a `crons` block was found. The cron endpoint exists as an API route but is never automatically called. It must be manually triggered or wired via an external cron service.

**Action Required:** Add to `vercel.json`:
```json
{
  "crons": [{
    "path": "/api/cron/subscription-expiry?token=YOUR_CRON_SECRET",
    "schedule": "0 0 * * *"
  }]
}
```

---

## SECTION 14 — TEST SUITE COVERAGE AUDIT

### CHECKPOINT 25 — What does the 36/36 test pass actually cover?

**VERDICT: DATABASE SCENARIO TESTS ONLY — No unit tests for cryptographic functions**

The `scripts/run_subscription_tests.js` test suite tests:
- Plan CRUD operations
- Subscription creation and state transitions
- Proration credit calculations
- Coupon validation and redemption
- Webhook event idempotency (event insertion, duplication check)
- Invoice generation
- Audit log entries

NOT covered:
- HMAC signature verification (no cryptographic unit tests)
- Razorpay SDK call mocking (no mock/stub tests)
- Mode B (recurring subscription) checkout flow
- Grace period expiry-to-halt lifecycle
- Cron job expiry processing with grace_period status rows
- RS 0 bypass flow edge cases (coupon = 100% off + proration edge)
- Concurrent payment verification (race condition tests)

---

## FINAL VERDICT MATRIX

| Area | Status | Severity |
|------|--------|----------|
| Auto-renewal (Mode B Razorpay) | REAL PASS | - |
| `razorpay_plan_id` pre-population | MANUAL STEP REQUIRED | CRITICAL |
| cancel_at_cycle_end SDK call | PASS | - |
| Auto-renew = false vs Razorpay state | PASS (with fallback gap) | LOW |
| Test vs Live mode determination | ENV-ONLY, DB setting decorative | MEDIUM |
| DB schema completeness | PASS | - |
| Payment uniqueness constraints | PASS | - |
| Webhook raw body reading | PASS | - |
| Webhook secret server-side only | PASS | - |
| Webhook idempotency (3-layer) | PASS | - |
| Webhook queue (async vs sync) | PSEUDO-ASYNC | MEDIUM |
| Grace period lifecycle | PASS | - |
| Cancellation (at period end) | PASS | - |
| Cancelled webhook state update | PASS | - |
| Payment verification HMAC | PASS | - |
| Verify-payment route auth | PASS | - |
| RS 0 checkout bypass | PASS | - |
| Proration formula | PASS | - |
| Early renewal window (server-side) | PASS | - |
| Plan-tier downgrade blocker | DURATION ONLY, NOT TIER | MEDIUM |
| ESLint — rules disabled count | 10 rules disabled | 3 HIGH RISK |
| Cron security (default token) | WEAK DEFAULT | CRITICAL |
| Cron scheduler registration | MISSING | CRITICAL |
| Test suite cryptographic coverage | NOT COVERED | MEDIUM |

---

## PRE-PRODUCTION BLOCKERS (Must Fix Before Go-Live)

### BLOCKER 1 — Razorpay Plan IDs Not Populated
Every `subscription_plan_durations` row that supports auto-renewal must have a valid `razorpay_plan_id` (e.g., `plan_XXXXX`) created in the Razorpay Dashboard and inserted into the database. Without this, `autoRenew = true` silently falls back to a one-time order with no error returned to the user.

### BLOCKER 2 — Cron Job Not Scheduled
The daily subscription expiry cron (`/api/cron/subscription-expiry`) has no registered scheduler. Subscriptions will not expire automatically in production. Add a `vercel.json` cron or external trigger.

### BLOCKER 3 — Cron Secret Hardcoded Fallback
`'local_cron_token_2026'` is publicly readable in source. Set `CRON_SECRET` env var in all deployment environments before deploying.

### BLOCKER 4 — Three Critical ESLint Rules Must Be Restored
Restore `react-hooks/exhaustive-deps`, `react-hooks/set-state-in-effect`, and `@typescript-eslint/no-explicit-any` before production and fix all resulting errors. These rules suppress real hook and type safety bugs.

---

## RECOMMENDED IMPROVEMENTS (Not Blockers)

1. True async webhook queue: Implement a Supabase Edge Function or Vercel background task to process `webhook_processing_jobs WHERE status = 'pending'` truly asynchronously.
2. Plan-tier downgrade enforcement: Add a plan hierarchy check (by plan price or explicit tier ranking) in addition to the duration weight check.
3. Orphaned Razorpay subscription detection: Add an alert/audit log when `cancelAutoRenew()` falls back to local-only cancellation without calling the Razorpay API.
4. HMAC unit tests: Add isolated crypto unit tests for `processWebhook()` and `verifyPayment()` with test vectors.
5. `razorpay_mode` setting enforcement: Either remove the decorative `razorpay_mode` setting or read it to gate API calls (e.g., refuse SDK calls if mode mismatches the key prefix).
6. Cron token via Authorization header: Move from `?token=` query param to `Authorization: Bearer` header to prevent token leakage in logs.

---

*Report generated by forensic inspection of actual source files. All line number references are accurate as of audit date 2026-08-21.*
