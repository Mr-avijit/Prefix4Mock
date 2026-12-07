# PHASE P5 — PARTNER REFERRAL, COUPON & PERFORMANCE ANALYTICS ENGINE REPORT

**Project:** Prefix4Mock — Partner & Expert Unified Ecosystem  
**Phase:** `P5` — Partner Referral, Coupon & Performance Analytics Engine  
**Verdict:** **PARTIAL** *(All P5 backend analytics SQL aggregation, referral data-integrity hardening, UI Performance dashboard integration, legacy Phase 5 test reconciliation, TypeScript compilation (`0` errors), ESLint (`0` errors), P5 backend/frontend tests, and P3/P4/Phase 2-5/Phase 8/Phase 11/Phase 14/P2C regression suites passed cleanly under mocked/simulated DB execution; live staging PostgreSQL execution and live browser Playwright E2E checks were not executed because staging Supabase connectivity is unreachable from this offline sandbox, and financial/qualified conversion commission metrics remain intentionally locked pending business policy approvals.)*

---

## 1. Pre-Implementation Audit (Current-State Matrix)

| Stage / Source | Pre-P5 Source State | Post-P5 State & Data Rules |
|---|---|---|
| **Referral Code Identity (`public.referral_codes`)** | `getOrCreatePartnerReferralCode` issues canonical `REF-[PARTNER_CODE]`; `getPartnerReferralSummary` queried `WHERE partner_id = $1 AND status = 'active' LIMIT 1` raw counters only | `getPartnerReferralSummary` aggregates across partner-owned codes/visits/attributions directly; `validateReferralCode`, `recordReferralVisit`, and `recordSignupAttribution` now enforce `p.status = 'active'` when Partner-owned |
| **Landing Visit / Click (`public.referral_visits`)** | Captured per click with `visitor_session_id` + salted `ip_hash` + `user_agent_category`; repeat clicks increment `click_count` | Distinct visitor sessions measured via `COUNT(DISTINCT visitor_session_id)`; repeated session clicks preserved in `totalClicks` and explicitly separated as `duplicateClicks = totalClicks - uniqueVisitors` |
| **Signup Attribution (`public.referral_attributions`)** | Enforces `UNIQUE (referred_user_id)` single attribution invariant; stores `attributed`, `pending_verification`, `invalid`, `revoked` | Separately aggregated via SQL `FILTER` per status so `invalid` / `revoked` / `pending_verification` never inflate `attributedSignups` |
| **Coupon Portfolio & Usages (`public.partner_coupons`, `coupons`, `coupon_usages`)** | `PartnerService.getPartnerCoupons` returned metadata & lifetime `times_redeemed`, without date-window or refund status separation | `PartnerAnalyticsService` aggregates period redemptions from `coupon_usages`, joins `payments` + pre-aggregated `payment_refunds` CTE cleanly, separating confirmed paid vs refunded/cancelled uses |
| **Order & Payment Attribution (`public.partner_payment_attributions`, `payments`, `payment_refunds`)** | Written non-blockingly at `SubscriptionService.confirmPaymentAndActivate` -> `PaymentAttributionService.processPaymentAttribution`, defaulting `policy_approval_status = 'unapproved'` | Queried strictly per `partner_id` for factual `paidOrders`, `refundedOrCancelledOrders`, `pendingOrFailedOrders`, and `bySource` split (no commission calculation performed) |
| **Performance Summary API (`GET /api/partner/performance-summary`)** | Stub returning hardcoded `{ totalAttributedOrders: 0, lifetimeEarnedPaise: "0", pendingEarningsPaise: "0", paidEarningsPaise: "0", attributionOperational: false }` | Wired to `PartnerAnalyticsService.getPartnerPerformanceSummary` with UTC range filtering, readiness gating, referral funnel, coupon analytics, order telemetry, and trend buckets |
| **Commission & Qualified Conversion Policy (`POL-001`..`POL-030`)** | All 30 canonical policies in `FinancialPolicyGovernanceService` remain `pending_review`; `PaymentAttributionService` defaults `approvalStatus = 'unapproved'` | Preserved strictly unapproved; `earningsOperational = false`, `qualifiedConversions = null`, `lifetimeEarnedPaise = null` (unless approved or legacy `MockStoreOverride`) |

---

## 2. Attribution Lifecycle Findings

Tracing the full lifecycle from link click -> refund:

1. **Click / Visit Capture (`POST /api/referrals/capture`):** Sets an HTTP-only `prefix4mock_referral_session` cookie (30-day maxAge) and a client-readable `prefix4mock_referral` cookie (30 days), hashes IP via salted SHA-256 (`hashIpAddress`), classifies user agent (`mobile`, `tablet`, `bot`, `desktop`), increments `referral_codes.click_count`, and inserts into `public.referral_visits`. Repeated clicks by the same `visitor_session_id` create multiple rows in `referral_visits`.
   - **Audit Finding Resolved:** `validateReferralCode`, `recordReferralVisit`, and `recordSignupAttribution` joined `referral_codes` without verifying `public.partners.status = 'active'`. Added partner status verification so paused/suspended/terminated partners cannot accrue new visits or new signup attributions.
2. **Registration Attribution (`completeRegistration` -> `ReferralService.recordSignupAttribution`):** Enforces `UNIQUE (referred_user_id)`, prevents self-referral (`owner_user_id === userId || partner_user_id === userId`), links `referral_visits.converted_to_signup = TRUE`, and writes `public.referral_attributions`.
3. **Checkout & Coupon Redemption (`confirmPaymentAndActivate` -> `CouponService.redeemCoupon` -> `redeem_coupon_atomic`):** Records 1:1 row per payment in `public.coupon_usages` and increments `coupons.times_redeemed` inside a row lock (`FOR UPDATE`).
4. **Payment Attribution Snapshot (`PaymentAttributionService.processPaymentAttribution`):** Resolves priority (`partner_coupon` last-touch > prior `referral_attribution` > `organic`), checks active Partner status & renewal exclusion, computes BigInt paise backward GST (`net = gross * 100n / (100n + 18n)`), records `partner_payment_attributions` (`UNIQUE (payment_id)`), and **skips `partner_earnings` creation while `policy.approvalStatus !== 'approved'`**.
5. **Refund & Cancellation Handling (`RefundReversalService` + `payments` + `payment_refunds`):** `payments.status` tracks `paid`, `refunded`, `partially_refunded`, `cancelled`, `created`, `pending`, `authorized`, `failed`. Multiple partial refund rows can exist in `payment_refunds` per `payment_id`; therefore P5 analytics pre-aggregates `SELECT DISTINCT payment_id FROM public.payment_refunds WHERE status IN ('processed', 'completed', 'succeeded')` inside a CTE to prevent double-counting.

---

## 3. Root Cause of `attributionOperational = false` & Policy Gate Separation

- **Root Cause:** Previously `PartnerService.getSelfPerformanceSummary` (`backend/src/services/partner.service.ts`) did not query any referral, coupon usage, or payment attribution table; it returned static zeros with `attributionOperational: false`.
- **Two-Layer Truthful Operational Contract in P5:**
  - `attributionOperational`: Set to `true` **only** when running outside `PartnerService.mockStoreOverride` AND `information_schema.tables` verifies presence of all required live tables (`partners`, `partner_coupons`, `coupons`, `coupon_usages`, `payments`, `payment_refunds`, `referral_codes`, `referral_visits`, `referral_attributions`, `partner_payment_attributions`). Remains `false` when `mockStoreOverride` is active or any required table is missing.
  - `earningsOperational`: Independently gated on `attributionOperational && earningsTableReady && PaymentAttributionService.getPolicyConfig().approvalStatus === "approved"`. Because `POL-001`..`POL-030` remain `pending_review` (`approvalStatus = 'unapproved'`), real DB queries return `earningsOperational: false` with `lifetimeEarnedPaise: null`, `pendingEarningsPaise: null`, `paidEarningsPaise: null`, and `qualifiedConversions: null`.

---

## 4. Database Tables & Relationships Audited (No Migration Required)

| Table | Primary Relationship & Scoping Key | Key Indexes Verified |
|---|---|---|
| `public.partners` | Tenant root (`id`), 1:1 with `users.id` | `idx_partners_user`, `idx_partners_status` |
| `public.referral_codes` | `partner_id -> partners.id` | `idx_referral_codes_partner_id`, `idx_referral_codes_code_active` |
| `public.referral_visits` | `referral_code_id -> referral_codes.id` | `idx_referral_visits_code (referral_code_id, created_at)`, `idx_referral_visits_session` |
| `public.referral_attributions` | `partner_id -> partners.id`, `UNIQUE (referred_user_id)` | `idx_referral_attributions_partner`, `idx_referral_attributions_code` |
| `public.partner_coupons` | `partner_id -> partners.id`, `UNIQUE (coupon_id)` | `idx_partner_coupons_partner`, `idx_partner_coupons_coupon` |
| `public.coupons` | `id -> partner_coupons.coupon_id` | PK `(id)`, unique `(code)` |
| `public.coupon_usages` | `coupon_id -> coupons.id`, `payment_id -> payments.id` | `idx_coupon_usages_coupon`, `idx_coupon_usages_payment` |
| `public.payments` | `id <- coupon_usages.payment_id / partner_payment_attributions.payment_id` | PK `(id)`, `idx_payments_status` |
| `public.payment_refunds` | `payment_id -> payments.id` | `razorpay_refund_id` unique, `idempotency_key` unique |
| `public.partner_payment_attributions` | `partner_id -> partners.id`, `UNIQUE (payment_id)` | `idx_partner_payment_attr_partner`, `idx_partner_payment_attr_created` |
| `public.partner_earnings` | `partner_id -> partners.id`, `UNIQUE (payment_id)` | `idx_partner_earnings_partner_status` |

**Migration Decision:** No schema migration was created because existing migrations `0015`, `0016`, `0063`, `0064`, `0065`, `0066`, `0073` already provide all required foreign keys, constraints, and selective B-tree indexes. Optional composite indexes such as `(partner_id, attributed_at)` on `referral_attributions` or `(coupon_id, used_at)` on `coupon_usages` are non-blocking future optimizations at high volume.

---

## 5. Exact API Contracts

### `GET /api/partner/performance-summary`
- **Auth & Rate Limit:** `requirePartner` (`req.partner.id`, active-only) + `partnerAnalyticsReadLimiter` (60 req/60s `user_and_ip` on `PostgresApiRateLimitStore`).
- **Headers:** `Cache-Control: no-store, private`, `Pragma: no-cache`.
- **Query Params:**
  - `range`: `"7d" | "30d" | "90d" | "all"` (default `"30d"`)
  - `from`, `to`: strict UTC `YYYY-MM-DD` pair (`<= 366` days; both required together; `from <= to`)
  - `groupBy`: `"day" | "month"` (default `"day"` for `7d`/`30d`/`90d`/custom `<= 90d`, `"month"` for `"all"`/`> 90d`)
  - `timezone`: `"UTC"` only (rejects invalid timezone with HTTP `400`)
- **Response `data`:** Returns `partnerId`, `assignedCouponsCount`, `totalAttributedOrders` (paid non-refunded count), `lifetimeEarnedPaise` (`null` unless `earningsOperational`), `pendingEarningsPaise`, `paidEarningsPaise`, `attributionOperational`, `earningsOperational`, `dateRange` (`{ preset, startAt, endAt, timezone: "UTC", groupBy }`), `readiness` (`referralTrackingReady`, `couponUsageReady`, `paymentAttributionReady`, `commissionPolicyApproved`, `qualifiedConversionRuleApproved`, `missingElements`, `policyBlockers`, `statusReason`), `referralFunnel`, `couponPerformance`, `orderActivity`, and `trends[]`.

### `GET /api/referrals/partner`
- Auth-guarded via `requirePartner`, returns `Cache-Control: no-store, private` + `Pragma: no-cache`, upgraded `summary` (`referralCode`, `totalClicks`, `uniqueVisitors`, `totalSignups`, `pendingAttributions`, `invalidOrRevokedAttributions`, `conversionRatePercent`) + paginated privacy-masked `attributions[]`.

---

## 6. Analytics Definitions & Formulas

- **`totalClicks`:** Count of recorded visit rows in `public.referral_visits` for codes where `referral_codes.partner_id = $partnerId` within UTC `[startAt, endAt)`.
- **`uniqueVisitors`:** `COUNT(DISTINCT visitor_session_id)` on `public.referral_visits` in the same Partner & UTC window.
- **`duplicateClicks`:** `MAX(0, totalClicks - uniqueVisitors)`.
- **`attributedSignups`:** `COUNT(*) FILTER (WHERE attribution_status = 'attributed')` in `public.referral_attributions` where `partner_id = $partnerId` and `attributed_at` in `[startAt, endAt)`.
- **`clickToSignupRatePercent`:** `totalClicks > 0 ? Math.round((attributedSignups / totalClicks) * 10000) / 100 : 0` (numerator: `attributedSignups`, denominator: `totalClicks`).
- **`uniqueVisitorToSignupRatePercent`:** `uniqueVisitors > 0 ? Math.round((attributedSignups / uniqueVisitors) * 10000) / 100 : 0`.
- **`utilizationPercent` (Coupon):** `usageLimit > 0 ? Math.round((timesRedeemedLifetime / usageLimit) * 10000) / 100 : null`.
- **`paidOrders` / Confirmed Paid Redemptions:** Count where `payments.status = 'paid'` AND `payment_id` is absent from `refunded_payments` CTE (`payment_refunds.status IN ('processed', 'completed', 'succeeded')`).
- **Monetary Precision:** When `earningsOperational === true`, `partner_earnings` sums run in PostgreSQL using `SUM(earned_amount_paise)::text` (BigInt integer paise strings, zero JS float arithmetic).

---

## 7. Business Decisions Still Required

1. **`POL-006` / `POL-007` (Multi-Promotion Attribution Priority):** Formal governance sign-off needed before `qualifiedConversions` is enabled.
2. **`POL-008` (Attribution Lookback Window):** Formal approval of lookback duration (90-day configured proposal vs landing cookie 30-day capture) required to define payment conversion qualification.
3. **`POL-009` (Renewal Commission Exclusion):** Approval required before paid renewals vs first-time orders can be classified into `qualifiedConversions`.
4. **`POL-001` / `POL-010` / `POL-011` / `POL-012` (Net Revenue Base, Hold Period, Full/Partial Refund Reversal):** Approval required before `earningsOperational` or Partner balance totals can activate.

---

## 8. Tenant Isolation Evidence

- `PartnerAnalyticsService.getPartnerPerformanceSummary` is invoked solely with `req.partner.id` resolved by `requirePartner` (`verifyPartnerAuthorization`), which enforces `401` (unauthenticated), `403` (non-partner, `paused`, `suspended`, `terminated`), and `500`/`503` fail-closed DB checks.
- Client-supplied `req.query.partnerId`, `req.body.partnerId`, or foreign `partnerId` params are ignored in `PartnerController.getPerformanceSummary` and `ReferralController.getPartnerReferrals`.
- Every SQL CTE (`referral_visits JOIN referral_codes`, `referral_attributions`, `partner_coupons`, `coupon_usages JOIN partner_coupon_rows`, `partner_payment_attributions`, `partner_earnings`) filters strictly with parameterized `$1 = partnerId`.
- Zero raw emails, full names, phone numbers, internal user UUIDs, or payment gateway secrets are returned (`ReferralService.listAttributionsForPartner` masks emails/names via `ab***@domain` / `An***`).

---

## 9. Query Performance Analysis

- Zero N+1 queries: `PartnerAnalyticsService` runs bounded parallel parameterized CTE queries (`visits`, `signups`, `coupons + usages`, `orders`, `trends`, and conditional `earnings`).
- Duplicate join protection: `payment_refunds` (`1 payment : N refunds`) is reduced first into `refunded_payments AS (SELECT DISTINCT payment_id ...)` before joining `coupon_usages` or `partner_payment_attributions`.
- Time-series trends (`DATE_TRUNC('day'|'month', ts AT TIME ZONE 'UTC')`) aggregate each table in independent CTEs (`visits_trend`, `signups_trend`, `coupons_trend`, `orders_trend`) merged via `FULL OUTER JOIN`, preventing cross-table Cartesian multiplication.

---

## 10. UI Changes (`Performance` Tab & Overview Cards)

- Created [PartnerPerformanceTab.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerPerformanceTab.tsx): Responsive Analytics tab featuring UTC range switcher (`7d`, `30d`, `90d`, `all`), `Day`/`Month` trend granularity selector, UTC range display, Referral Funnel cards (`Total Clicks` + repeat clicks context, `Unique Visitors`, `Attributed Signups` + formula + `Pending`/`Invalid` counts, `Qualified Conversions` policy-lock notice), `Recorded Payment Attribution Telemetry`, `Coupon Portfolio Summary` + per-coupon utilization/refund breakdown table, accessible CSS-bar trend table (zero `<svg>` charts), loading/empty/error/retry states, and `POL-019 / POL-025` governance boundary card.
- Updated [PartnerActivityMetrics.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerActivityMetrics.tsx): Displays live `clicks`, `uniqueVisitors`, `attributedSignups`, `clickToSignupRatePercent`, separates `attributionOperational` vs `earningsOperational` badges, and strictly prevents INR ledger cards from displaying when `earningsOperational` is `false`.
- Updated [types.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/types.ts), [partner-workspace.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/services/partner-workspace.service.ts), and [PartnerDashboardView.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerDashboardView.tsx): Wired `fetchPartnerAnalytics` with dedicated `AbortController` (`analyticsAbortRef`) for independent date-window & granularity updates without resetting workspace state.

---

## 11. Legacy Test Reconciliation (`partner-dashboard-phase5.test.ts`)

3 stale Phase 5 static substring assertions in [partner-dashboard-phase5.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/partner-dashboard-phase5.test.ts) were replaced with accurate behavioral/architecture assertions while preserving all Suites 1–3 contracts and disclaimer/security assertions:

1. `PartnerActivityMetrics.tsx`: Replaced `"Attribution Engine"` / `"Awaiting live migration"` substring checks with `!content.includes("<svg")`, `!content.includes("Withdrawable Balance")`, `Separate Partner Earnings Policy (POL-019 / POL-025)`, and `earningsOperational` gating verification.
2. `PartnerReferralsTab.tsx`: Replaced stale `!content.includes("?ref=")` with verification of real canonical `/join?ref=` link support, `"Copy Template"` action, and `"Referral &amp; Revenue Attribution Policy"` transparency notice.
3. `PartnerWorkspaceBridgeClient.tsx`: Replaced static `mode="partner_only"` string check with dynamic `mode={isExpert ? "expert_partner" : "partner_only"}`, `<DashboardShell`, and `hasPartnerAccess` route guard verification.

*(In [partner-workspace-ui-p4.test.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/tests/partner-workspace-ui-p4.test.tsx), Test 6 was also updated cleanly to inspect `PartnerPerformanceTab.tsx` after the Performance tab UI moved into that component.)*

---

## 12. Exact Files Created / Modified in Phase P5

**Created:**
- [partner-analytics.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner-analytics.service.ts)
- [PartnerPerformanceTab.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerPerformanceTab.tsx)
- [partner-analytics-p5.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/partner-analytics-p5.test.ts)
- [partner-analytics-ui-p5.test.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/tests/partner-analytics-ui-p5.test.tsx)
- [PHASE_P5_PARTNER_ANALYTICS_AND_ATTRIBUTION_REPORT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P5_PARTNER_ANALYTICS_AND_ATTRIBUTION_REPORT.md)

**Modified:**
- [referral.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/referral.service.ts)
- [partner.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner.service.ts)
- [partner.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/partner.controller.ts)
- [partner.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/partner.routes.ts)
- [partner-dashboard-phase5.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/partner-dashboard-phase5.test.ts)
- [partner-workspace.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/services/partner-workspace.service.ts)
- [types.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/types.ts)
- [PartnerActivityMetrics.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerActivityMetrics.tsx)
- [PartnerDashboardView.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerDashboardView.tsx)
- [partner-workspace-ui-p4.test.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/tests/partner-workspace-ui-p4.test.tsx)

---

## 13. Exact Test Commands & Results (Post-Final Edit)

| Command | Classification | Result |
|---|---|---|
| `cd backend && npx tsc --noEmit -p tsconfig.json` | Static Typecheck | **PASS (0 errors)** |
| `cd frontend && ./node_modules/.bin/tsc --noEmit` | Static Typecheck | **PASS (0 errors)** |
| `cd frontend && npx eslint ...` (P5 modified/created UI & test files) | Static Lint | **PASS (0 errors)** |
| `cd backend && ./node_modules/.bin/tsx src/tests/partner-analytics-p5.test.ts` | Mocked / Simulated Pool SQL | **6 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/partner-dashboard-phase5.test.ts` | Mocked + Static Audit | **20 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/partner-workspace-p4.test.ts` | Mocked DB | **8 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/admin-partner-creation-designation-p3.test.ts` | Mocked / Simulated TX | **14 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/partner-service-phase2.test.ts` | Mocked | **37 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/partner-security-phase3.test.ts` | Mocked | **19 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/partner-ui-routing-phase4.test.ts` | Mocked | **24 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/referral-attribution-foundation-phase11.test.ts` | Mocked | **18 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/payment-attribution-commission-phase14.test.ts` | Mocked | **15 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx src/tests/coupon-backend-phase8.test.ts` | Mocked | **40 passed, 0 failed** |
| `cd backend && ./node_modules/.bin/tsx` P2C suites (`p2c4b2e`, `p2c4b2d`, `p2c4b2c`, `p2c4b2b`, `p2c4b1`, `p2c4a1`, `p2c4a2`, `p2c2b`) | Mocked / Simulated | **84 passed, 0 failed** (`11+8+14+7+8+13+15+8`) |
| `cd frontend && ../backend/node_modules/.bin/tsx tests/partner-analytics-ui-p5.test.tsx` | Mocked SSR / Fetch | **5 passed, 0 failed** |
| `cd frontend && ../backend/node_modules/.bin/tsx tests/partner-workspace-ui-p4.test.tsx` | Mocked SSR / Fetch | **6 passed, 0 failed** |
| `cd frontend && ../backend/node_modules/.bin/tsx tests/admin-partner-designation-ui-p3.test.tsx` | Mocked SSR | **3 passed, 0 failed** |
| `cd frontend && ../backend/node_modules/.bin/tsx tests/admin-partner-kyc-ui-p2c4b3.test.tsx` | Mocked SSR | **5 passed, 0 failed** |

---

## 14. Mocked vs Real Integration Evidence

- **Mocked / Simulated Transaction (`PASSED`):** All TypeScript checks, ESLint checks, SQL aggregation & CTE structure tests, BigInt precision checks, controller security/cache header tests, SSR React component tests, and `partnerAnalyticsReadLimiter` route wiring verified locally against mocked/simulated pools and stores.
- **Database-Backed / Live Staging (`NOT EXECUTED`):** Live PostgreSQL query execution against Supabase staging (`db.oeqhtwianluoghquplkl.supabase.co`) did not run because outbound DB network access is unavailable inside the execution sandbox.
- **Browser E2E (`NOT EXECUTED`):** Live Next.js + Express round-trip rendering, cookie propagation, and interactive date-filter switching in a headless browser were not run.

---

## 15. Remaining Limitations

1. Analytics CTE queries require live verification against staging Supabase after network access is available (to validate planner behavior on live populated rows and ensure optional composite indexes aren't needed at current volume).
2. `qualifiedConversions` and `lifetimeEarnedPaise` / `pendingEarningsPaise` / `paidEarningsPaise` remain unavailable (`null`, `earningsOperational = false`) until governance sign-off on `POL-001`, `POL-006`, `POL-007`, `POL-008`, and `POL-009`.

---

## 16. Final Verdict

**PARTIAL** *(All P5 backend/frontend code, SQL analytics queries, security/tenant-isolation controls, legacy Phase 5 test reconciliation, TypeScript checks, ESLint checks, and mocked/simulated regression suites pass with 0 failures; live staging PostgreSQL execution and browser E2E checks remain unexecuted because staging network access is unavailable inside the offline sandbox.)*
