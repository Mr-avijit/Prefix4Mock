# PHASE P4 — PARTNER DASHBOARD & WORKSPACE IMPLEMENTATION REPORT

**Project:** Prefix4Mock — Partner & Expert Unified Ecosystem  
**Phase:** `P4` — Partner Workspace, Referral & Coupon Real-Data Integration, Shell/Navigation Completion & Verification  
**Verdict:** **PARTIAL** *(All P4 backend/frontend workspace changes, TypeScript compilation, ESLint (`0` errors), P4 backend security/service tests (`8/8`), P4 frontend UI tests (`6/6`), and P3/Partner/P2C regression suites passed cleanly; live staging Supabase runtime execution and live browser Playwright verification were not executed because staging network connectivity is blocked inside the sandbox, and 3 legacy Phase 5 static substring assertions in `partner-dashboard-phase5.test.ts` fail where later Phase 11 / P4 implementations intentionally introduced real referral URLs, Mode A/B dynamic routing, and removed hardcoded `₹0.00` wallet cards.)*

---

## 1. Current-State Audit & Critical Bugs Resolved

Inspecting the pre-P4 Partner Workspace and Referral APIs revealed the following gaps and live bugs:

1. **PostgreSQL Column Bug in Referral Attribution List (`42703` Runtime Crash):**
   - `ReferralService.listAttributionsForPartner` (`backend/src/services/referral.service.ts`) previously selected `u.display_name` from `public.users`. However, `public.users` has no `display_name` column (`display_name` resides on `public.user_profiles`).
   - **Fix:** Joined `LEFT JOIN public.user_profiles up ON up.user_id = ra.referred_user_id` and selected `up.display_name`, preserving privacy masking (`ab***@domain` / `An***`).
2. **Inactive Partner Referral Code Authorization Gap:**
   - `ReferralService.getReferralIdentityForUser` queried `public.partners WHERE user_id = $1` without filtering `AND status = 'active'`, allowing `paused`/`suspended`/`terminated` partners to look up or auto-provision Partner referral codes.
   - **Fix:** Enforced `AND status = 'active'` on the Partner lookup in `getReferralIdentityForUser`.
3. **Incomplete Read-Only Coupon Metadata & Missing Cache Headers:**
   - `PartnerService.getPartnerCoupons` omitted coupon validity dates (`starts_at`, `ends_at`), redemption count (`times_redeemed`), caps/thresholds (`max_discount`, `minimum_order_value`), and campaign metadata (`display_title`, `campaign_name`).
   - `PartnerController` (`getProfile`, `getCoupons`, `getDashboardContext`, `getPerformanceSummary`) and `ReferralController.getPartnerReferrals` lacked `Cache-Control: no-store, private` + `Pragma: no-cache` headers.
   - **Fix:** Extended `getPartnerCoupons` SQL `SELECT` and `PartnerCouponsSummary` / `PartnerCouponData` DTOs cleanly, and added `Cache-Control: no-store, private` + `Pragma: no-cache` across Partner read endpoints.
4. **Partner Shell, Mobile Parity & Navigation Gaps:**
   - `/partner` (`PartnerWorkspaceBridgeClient.tsx`) lacked `DashboardShell` chrome and lacked a client-side `useAuth()` fail-closed guard complementing SSR middleware; `"partner"` was not handled in `navigationConfig.ts`, `SidebarBrand.tsx`, `SidebarFooter.tsx`, `Help.tsx`, `HeaderActions.tsx`, or `UserProfileMenu.tsx`.
   - `DashboardShell.tsx` mobile drawer called static `getNavigationConfig(role)` instead of `resolveSidebarNavigationSections(...)`, causing Expert+Partner (`Partner Workspace` / `Expert Studio`) links to disappear on mobile viewports.
5. **Misleading Hardcoded `₹0.00` Metric Cards:**
   - `PartnerActivityMetrics.tsx` previously displayed hardcoded `₹0.00` balance cards even though no self-service Partner Earnings Ledger Read API exists (`attributionOperational = false` baseline). Replaced with genuine click/signup/conversion/redemption metrics plus a clear POL-019 / POL-025 ledger boundary notice.
6. **`partner-dashboard-phase5.test.ts` Investigation (No Silent Test Tampering):**
   - `partner-dashboard-phase5.test.ts` fails `3` legacy static substring assertions (`17 passed | 3 failed`): checking `!content.includes("?ref=")` on `PartnerReferralsTab.tsx` (written before Phase 11 added real `/join?ref=...` links backed by `/api/referrals/me`), static `mode="partner_only"` string in `PartnerWorkspaceBridgeClient.tsx` (upgraded to `mode={isExpert ? "expert_partner" : "partner_only"}`), and old banner wording in `PartnerActivityMetrics.tsx`. Documented transparently without reverting real functionality or altering Phase 5 assertions to force a pass.

---

## 2. Architecture Summary (Mode A Partner-Only & Mode B Expert + Partner)

| Dimension | Mode A (`Partner-Only`) | Mode B (`Expert + Partner`) |
|---|---|---|
| **Session & Role Contract** | `UserRole` unchanged (`student \| aspirant \| expert \| admin`); zero base `user_roles`; `isPartnerOnly = true`; `defaultDashboard = "/partner"` | Retains `expert` base role; `availableDashboards = ["expert", "partner"]`; `defaultDashboard = "/expert/dashboard"` |
| **Workspace Routes** | `/partner` (wrapped in `<DashboardShell role="partner">` via `PartnerWorkspaceBridgeClient.tsx`) | `/expert/partner` (`ExpertPartnerWorkspaceClient.tsx`) and `/partner` switcher inside unified shell |
| **Sidebar Navigation** | `Overview`, `Referrals`, `Coupons`, `Performance`, `Profile & Security`; **zero** Expert Studio or Admin links | Partner tabs + secondary `Expert Studio` (`/expert/dashboard`) switcher on both desktop & mobile drawer |
| **Header & Wallet Separation** | `DashboardWalletWidget` omitted for `role === "partner"` (`HeaderActions.tsx`); `UserProfileMenu` shows `Partner` badge & profile link `/partner?tab=profile` | `Expert • Partner` status badge in `UserProfileMenu`; Expert routes keep Expert wallet/tools strictly separate |
| **Restricted Status (`paused`/`suspended`/`terminated`)** | Renders fail-closed Partner Restricted screen with `Sign Out`; all backend `/api/partner/*` return `403` | Renders fail-closed Partner Restricted screen with `Return to Expert Studio`; Expert workspace remains unaffected |

---

## 3. Backend Enhancements & Security Invariants

- [referral.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/referral.service.ts): Enforced `status = 'active'` on `public.partners` lookup in `getReferralIdentityForUser`, and fixed `listAttributionsForPartner` SQL join to `LEFT JOIN public.user_profiles up ON up.user_id = ra.referred_user_id` (`up.display_name`) with privacy masking (`ab***@domain` / `An***`).
- [partner.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner.service.ts): Extended `PartnerCouponsSummary` and `getPartnerCoupons` read query with `starts_at`, `ends_at`, `times_redeemed`, `max_discount`, `minimum_order_value`, `display_title`, and `campaign_name`.
- [partner.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/partner.controller.ts) & [referral.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/referral.controller.ts): Added `Cache-Control: no-store, private` + `Pragma: no-cache` headers on Partner read endpoints (`getProfile`, `getCoupons`, `getDashboardContext`, `getPerformanceSummary`, `getPartnerReferrals`).
- **Tenant Isolation & Policy Separation:** Every `/api/partner/*` and `/api/referrals/partner` handler derives Partner scope solely from `req.partner.id` (`requirePartner`), ignoring any client-supplied `partnerId`. No `user_wallets` merging, no commission policy edits, and no payout mutation/KYC mutation endpoints were added.

---

## 4. Frontend Service, Shell, Navigation & Workspace Tabs

- [partner-workspace.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/services/partner-workspace.service.ts): Added `fetchPartnerWorkspaceSnapshot` (concurrent `GET`s to `/api/partner/profile`, `/api/partner/coupons`, `/api/partner/performance-summary`, `/api/referrals/me`, `/api/referrals/partner` using `credentials: "include"`, `cache: "no-store"`, `"Cache-Control": "no-store"`, `AbortSignal`), `fetchPartnerReferralsPage`, `PartnerWorkspaceApiError`, and clean `401` / `403` (`paused`/`suspended`/`terminated`) / `503` (Schema-Safe) / `referralsError` mapping.
- [referral.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/services/referral.service.ts): Added `credentials: "include"` + `Cache-Control: no-store` on authenticated referral GET helpers.
- [navigationConfig.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/navigationConfig.ts), [SidebarNavigation.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/sidebar/SidebarNavigation.tsx), [SidebarNavItem.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/sidebar/SidebarNavItem.tsx): Preserved `UserRole` union (`student | aspirant | expert | admin`), added `DashboardNavigationRole = UserRole | "partner"`, added query-aware `isDashboardNavItemActive(pathname, searchQueryString, href)`, wrapped `useSearchParams()` inside `<Suspense fallback={null}>`, and surfaced the Mode B `Expert Studio` secondary switcher.
- [DashboardShell.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/layout/DashboardShell.tsx), [SidebarBrand.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/sidebar/SidebarBrand.tsx), [SidebarFooter.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/sidebar/SidebarFooter.tsx), [Help.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/header/Help.tsx), [HeaderActions.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/header/HeaderActions.tsx), [UserProfileMenu.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/header/UserProfileMenu.tsx): Extended shared shell to `"partner"`, unified desktop/mobile drawer navigation via `resolveSidebarNavigationSections`, suppressed `TrialExpiryModal` and `DashboardWalletWidget` on `"partner"` role, and mapped Help/Profile links cleanly.
- [types.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/types.ts), [PartnerHeader.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerHeader.tsx), [PartnerActivityMetrics.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerActivityMetrics.tsx): Added `"performance"` tab type, Header Refresh action, and honest activity metrics removing fake `₹0.00` wallet cards.
- [PartnerCouponsTab.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerCouponsTab.tsx) & [CouponDetailsDialog.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/CouponDetailsDialog.tsx): Added campaign/title display, `starts_at`/`ends_at` validity period, `times_redeemed`/`usage_limit` usage summary, and checkout constraints (`minimum_order_value`, `max_discount`) in grid, table, and specification modal views.
- [PartnerReferralsTab.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerReferralsTab.tsx) & [PartnerProfileTab.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerProfileTab.tsx): Wired click/signup/conversion cards, privacy-masked attributed referral activity table, pagination, retry/error/empty states alongside link/template share tools; updated `/api/profile/sessions` calls to `credentials: "include"` + `cache: "no-store"` and labeled `"Partner Profile ID"` cleanly.
- [PartnerDashboardView.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/dashboard/PartnerDashboardView.tsx), [PartnerWorkspaceBridgeClient.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/partner/PartnerWorkspaceBridgeClient.tsx), [page.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/partner/page.tsx): Added URL-synced 5-tab navigation (`overview | referrals | coupons | performance | profile`) with `<Suspense>`, `AbortController` snapshot cancellation, Overview quick-action cards, dedicated Performance & Attribution Readiness view, `401`/`403` restricted boundary, and client-side `useAuth()` fail-closed redirect guard inside `<DashboardShell role="partner">`.

---

## 5. Earnings Ledger Honesty & Deferred Boundary

Per repository constraints and verified backend inspection:

- **No Self-Service Partner Earnings Ledger Endpoint Exists Yet:** `GET /api/partner/performance-summary` currently returns `{ attributionOperational: false, totalAttributedOrders: 0, lifetimeEarnedPaise: "0", pendingEarningsPaise: "0", paidEarningsPaise: "0" }`, and self-service `/api/partner/earnings` or `/api/partner/payouts` routes do not exist.
- **UI Handling:** Rather than inventing client-side commission formulas or rendering misleading `₹0.00` withdrawable wallet cards, the Workspace displays `PartnerActivityMetrics` + the `Performance` tab showing verified funnel counts (`totalClicks`, `totalSignups`, `conversionRatePercent`, coupon `times_redeemed`, `attributionOperational`), plus explicit notices documenting `POL-019` / `POL-025` wallet separation.

---

## 6. Verification Results (Latest Post-Edit Run)

| Check / Suite | Command | Result | Scope & Notes |
|---|---|---|---|
| **Backend TypeScript** | `cd backend && npx tsc --noEmit -p tsconfig.json` | **PASS (0 errors)** | Full backend typecheck after final edits |
| **Frontend TypeScript** | `cd frontend && ./node_modules/.bin/tsc --noEmit` | **PASS (0 errors)** | Full frontend typecheck after final edits |
| **Frontend ESLint (P4 Files)** | `cd frontend && npx eslint ...` (21 files) | **PASS (0 errors, 15 warnings)** | Pre-existing `set-state-in-effect` / `no-explicit-any` warnings only |
| **P4 Backend Workspace & Security** | `tsx src/tests/partner-workspace-p4.test.ts` | **8 PASSED, 0 FAILED** | Mocked `pg` Pool SQL & middleware/controller/auth unit suite |
| **P4 Frontend UI & Service** | `tsx tests/partner-workspace-ui-p4.test.tsx` | **6 PASSED, 0 FAILED** | `renderToStaticMarkup`, nav isolation, mocked `fetch` snapshot |
| **P3 Admin Partner Creation/Designation** | `tsx src/tests/admin-partner-creation-designation-p3.test.ts` | **14 PASSED, 0 FAILED** | Mocked DB/Prisma regression |
| **Partner Phase 2 Service** | `tsx src/tests/partner-service-phase2.test.ts` | **37 PASSED, 0 FAILED** | Mocked unit regression |
| **Partner Phase 3 Security** | `tsx src/tests/partner-security-phase3.test.ts` | **19 PASSED, 0 FAILED** | Mocked security regression |
| **Partner Phase 4 Routing** | `tsx src/tests/partner-ui-routing-phase4.test.ts` | **24 PASSED, 0 FAILED** | Mocked routing regression |
| **Partner Phase 5 Baseline Audit** | `tsx src/tests/partner-dashboard-phase5.test.ts` | **17 PASSED, 3 FAILED** | Documented stale static string assertions (`?ref=`, `PartnerActivityMetrics`, `PartnerWorkspaceBridgeClient`) |
| **P2C Payout & KYC Regressions** | `p2c4b2e`, `p2c4b2d`, `p2c4b2c`, `p2c4b2b`, `p2c4b1`, `p2c4a1`, `p2c4a2`, `p2c2b` | **ALL PASSED** (`11+8+14+7+8+13+15+8 = 84 PASSED, 0 FAILED`) | Mocked payout/KYC security regressions |
| **Frontend P3 & P2C UI Regressions** | `admin-partner-designation-ui-p3.test.tsx`, `admin-partner-kyc-ui-p2c4b3.test.tsx` | **3 PASSED + 5 PASSED (0 FAILED)** | Mocked SSR UI & DTO regressions |

---

## 7. Unverified Scope / Remaining Operational Checks

1. **Live Staging PostgreSQL Integration:** Live SQL queries for `ReferralService.listAttributionsForPartner` (`public.user_profiles`), `ReferralService.getReferralIdentityForUser` (`status = 'active'`), and `PartnerService.getPartnerCoupons` were verified against mocked PostgreSQL query assertions; staging database connectivity (`db.oeqhtwianluoghquplkl.supabase.co`) is unreachable from this offline sandbox (`ENOTFOUND`).
2. **Live Next.js Browser E2E Check:** Real browser rendering, cookie forwarding across Next.js `/api/partner/*` and `/api/referrals/*` proxy routes, responsive mobile drawer interactions, and client URL `?tab=` switching were not executed in a live browser server during this turn.
3. **Production Deployment / Database Writes:** Zero staging/production migrations, zero seed writes, zero financial policy or RBAC permission mutations performed.
