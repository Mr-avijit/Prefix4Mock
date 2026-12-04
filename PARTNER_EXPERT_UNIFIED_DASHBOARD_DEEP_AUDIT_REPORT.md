# PREFIX4MOCK — PARTNER & EXPERT UNIFIED ECOSYSTEM DEEP ARCHITECTURE AUDIT REPORT

**Phase:** P1 — Deep Architecture Audit & Partner Dashboard Requirements  
**Mode:** Strictly READ-ONLY Audit (zero source modifications, zero database writes, zero UI/package installations)  
**Target Environment Inspected:** Repository workspace (`/Users/apple/Desktop/Prefix4Mock-New`) + Live Staging Supabase (`oeqhtwianluoghquplkl`) + Live `boardui` MCP Server  
**Report Date:** 2026-12-04  

---

## 1. Executive Summary

Prefix4Mock already contains a substantial **foundational Partner, Referral, Wallet, Attribution, and Subscription Billing codebase** across database migrations (`0063`, `0065`, `0066`), backend Express services/routes/middleware, and Next.js App Router pages. However, the system is currently **architecturally split and partially disconnected**: critical attribution KPIs are hardcoded/stubbed in the API and UI, SSR route guards contradict each other and lock genuine Partners out of `/partner`, Admin Partner Creation lacks Expert-only filtering and new-user onboarding (Mode A), and Wallet payouts/invoices exist only as dormant schema tables and UI copy without operational backend/frontend endpoints.

### Key Architectural Takeaways

1. **Partner is an overlay designation (`1:1` row in `public.partners`), NOT a standalone `public.roles` entry:**  
   Backend multi-role auth (`backend/src/controllers/auth.controller.ts`) recognizes `"student" | "aspirant" | "expert" | "admin"` in `public.roles` / `user_roles`, and separately checks `public.partners` to attach `isPartner`, `partnerId`, `partnerStatus`, `partnerCode`, `defaultDashboard`, and `availableDashboards`.
2. **Broken Partner & Expert + Partner Routing / Security Guards:**
   - `frontend/lib/supabase/middleware.ts` omits `/partner` from `protectedPrefixes` (`["/student", "/aspirant", "/expert", "/admin", "/onboarding"]`) AND fails to pass `isPartner` into `resolveAccountAccess(...)` (`frontend/lib/auth/accessDecision.ts`). Consequently, unauthenticated `/partner` hits bypass middleware protection, while authenticated active Partners are **always redirected away from `/partner`** because `!isPartner` evaluates to `true`.
   - `frontend/app/partner/page.tsx` renders `PartnerWorkspaceBridgeClient` **without** `DashboardShell`, `DashboardSidebar`, `DashboardHeader`, or `RoleGuard`.
   - `frontend/components/dashboard/DashboardShell.tsx` builds the mobile navigation drawer from `getNavigationConfig(role)` directly instead of sharing the conditional Partner Workspace link injection in `SidebarNavigation.tsx`, hiding `/expert/partner` on mobile for `Expert + Partner` users.
   - `frontend/lib/auth/dashboardRoute.ts` handles `admin`, `expert`, `student`, `aspirant` and returns `null` for `"partner"`.
3. **Critical Gap in Admin Partner Creation (`DesignatePartnerModal` & `PartnerService`):**
   - `PartnerService.searchEligibleUsers` (`backend/src/services/partner.service.ts`) does not restrict searches to Expert users unless `role=expert` is passed—and `frontend/components/admin/partners/DesignatePartnerModal.tsx` does **not** pass `role=expert`. It also ignores `users.account_status`, `users.onboarding_completed`, and `expert_profiles.verification_status`, and can yield duplicate user rows when a user holds multiple `user_roles`.
   - `PartnerService.designatePartner` only checks that the target UUID exists in `public.users` and is not already in `public.partners`; it performs zero role/status/verification enforcement and lacks a **Mode A** flow to create a new passwordless Partner user + `public.partners` record in one transaction.
4. **Live Partner Metrics & Referrals Disconnected (`MOCKED` / `PARTIALLY IMPLEMENTED`):**
   - `PartnerService.getSelfPerformanceSummary` returns hardcoded zeros (`totalAttributedOrders: 0`, `lifetimeEarnedPaise: "0"`, `attributionOperational: false`) even though `0065` / `0066` tables, `PaymentAttributionService`, `ReferralService`, and `AdminFinancialControlService` already exist.
   - `PartnerDashboardView.tsx` never calls `/api/partner/performance-summary` or `/api/referrals/partner`; `PartnerActivityMetrics.tsx` hardcodes `₹0.00` balances.
5. **Payouts & Subscription Invoice Bugs:**
   - **Payout requests, Admin payout approvals, and Payout PDF invoices** are completely **MISSING** despite `public.partner_payouts` existing in the schema.
   - **Subscription PDF download bug:** `BillingClient.tsx` passes `inv.invoice_id || inv.id` to `GET /api/subscription/invoices/:id/pdf`, whereas `SubscriptionController.generateInvoicePdf` rejects non-UUID values with HTTP `404` when `invoice_id` (`PRFX-...`) is passed instead of UUID `id`.
6. **Staging Database Migration Ledger Drift (`oeqhtwianluoghquplkl`):**
   - All Partner/Referral/Wallet/Invoice tables (`partners`, `partner_coupons`, `partner_earnings`, `partner_payouts`, `partner_payment_attributions`, `partner_earning_events`, `partner_commission_reversals`, `referral_codes`, `referral_visits`, `referral_attributions`, `attribution_outbox`, `user_wallets`, `wallet_transactions`, `wallet_audit_logs`, `billing_invoices`) exist in staging with `rowsecurity = true` and active RLS policies.
   - However, `_migrations` skips recording `0063`, `0065`, and `0066` (while listing `0055`, `0070`–`0073`), `financial_policy_registry` has `0` rows, and out of `23` staging users holding the `"expert"` role, only `4` have `expert_profiles` rows (of whom only `2` satisfy both `user_roles.code = 'expert'` and `expert_profiles.verification_status IN ('verified','approved')`).
7. **Board UI MCP Connected, Zero Frontend Install, No Pro License:**
   - `boardui` MCP server is active and reachable (`get_started`, `list_components`, `license_status` verified). No Pro license is active on this machine, and `frontend/package.json` uses Next `^16.4.6`, React `19.2.8`, Tailwind v4, `shadcn` (`@base-ui/react` / `@radix-ui/*`), `lucide-react`, and `react-hot-toast`, with zero BoardUI files installed yet.

---

## 2. Inventory of Existing Capabilities

### 2.1 Backend API Endpoints & Middleware

| Domain | Mount / Route | Auth / Guards | Backing Controller / Service | Current Behavior |
|---|---|---|---|---|
| **Partner Self** | `GET /api/partner/profile`<br>`GET /api/partner/coupons`<br>`GET /api/partner/dashboard-context`<br>`GET /api/partner/performance-summary` | `requirePartner` (`requireAuth` + `verifyPartnerAuthorization`) | `partner.routes.ts` → `PartnerController` → `PartnerService` | Fail-closed middleware (`401`/`403`/`503`). `/profile`, `/coupons`, `/dashboard-context` work against `partners` & `partner_coupons`. `/performance-summary` returns hardcoded zeros (`attributionOperational: false`). |
| **Admin Partner** | `GET /api/admin/partners/schema-status`<br>`GET /api/admin/partners/eligible-users`<br>`GET /api/admin/partners/available-coupons`<br>`GET /api/admin/partners`<br>`POST /api/admin/partners`<br>`GET/PUT /api/admin/partners/:id`<br>`PATCH /api/admin/partners/:id/status`<br>`PATCH /api/admin/partners/:id/share-percentage`<br>`GET/POST /api/admin/partners/:id/coupons`<br>`DELETE /api/admin/partners/:id/coupons/:couponId` | `requireAdmin` (`requireAuth` + `verifyAdminAuthorization`) | `admin-partner.routes.ts` → `AdminPartnerController` → `PartnerService` | Full CRUD + coupon assignment + share % + terminal status lifecycle (`active` / `paused` / `suspended` / `terminated`). Lacks Mode A new-user creation, Expert-only validation, and payout endpoints. |
| **Referrals** | `GET /api/referrals/me`<br>`POST /api/referrals/visit`<br>`GET /api/referrals/partner` | `requireAuth` (`me`); `requirePartner` (`partner`); public (`visit`) | `referral.routes.ts` → `ReferralController` → `ReferralService` | Generates/reads `referral_codes`, records visits, and queries `referral_attributions` & visits for partners; unused by `PartnerDashboardView`. |
| **Wallet** | `GET /api/wallet/me`<br>`GET /api/wallet/me/transactions`<br>`GET /api/wallet/me/summary` | `requireAuth` | `wallet.routes.ts` → `WalletController` → `WalletService` | Reads `user_wallets`, `wallet_transactions`, and summary aggregates. **Zero** withdrawal/payout request endpoints. |
| **Admin Wallet & Financial Control** | `GET /api/admin/wallets/*`<br>`POST /api/admin/wallets/adjust` (via `admin-wallet.routes.ts`)<br>`/api/admin/financial-controls/*` (`admin-financial-control.routes.ts`) | `requireAdmin` | `AdminWalletView` / `AdminFinancialControlService` / `PaymentAttributionService` | Inspects wallets, ledger adjustments, attribution orders, earning events, reversals, policies. **Zero** `partner_payouts` settlement workflow. |
| **Expert** | `/api/expert/*` | `requireAuth` + `requireOnboardingComplete` + `requireRole(["expert","admin"])` + `requireExpertApproved` (on mutations) | `expert.routes.ts` | Dual-table check (`users.account_status` IN `['active','approved']` + `expert_profiles.verification_status` IN `['approved','verified']`). |
| **Auth Context** | `GET /api/auth/me` (session resolution) | Authenticated cookie session | `auth.controller.ts` | Resolves `roles` from `user_roles`, checks `partners` table; assigns `isPartner`, `partnerId`, `partnerStatus`, `partnerCode`, `defaultDashboard`, `availableDashboards`. |
| **Subscriptions & Invoices** | `POST /api/subscription/calculate-proration`<br>`GET /api/subscription/invoices/:id/pdf` | `requireAuth` | `subscription.routes.ts` → `SubscriptionController` → `SubscriptionService` | Proration calculation works via linear time offset (`upgrade_policy: 'prorated'`). Invoice PDF generates plain `pdf-lib` summary requiring strict UUID `:id`. |

### 2.2 Frontend Pages & Components

- **Routes:**
  - `/partner` (`frontend/app/partner/page.tsx`) → `PartnerWorkspaceBridgeClient` → `PartnerDashboardView` (no shell/sidebar/header/`RoleGuard`).
  - `/expert/partner` (`frontend/app/expert/partner/page.tsx`) → `ExpertPartnerWorkspaceClient` → `PartnerDashboardView` inside `/expert/layout.tsx`.
  - `/admin/partners` (`frontend/app/admin/partners/page.tsx`) → `PartnerManagementClient` inside `/admin/layout.tsx`.
  - `/expert/wallet`, `/expert/billing`, `/expert/profile`, `/admin/wallet`, `/admin/financial-controls`, `/admin/more`.
- **Admin Partner Components (`frontend/components/admin/partners/`):**
  - `PartnerManagementClient.tsx`, `DesignatePartnerModal.tsx`, `PartnerDetailsModal.tsx`, `EditPartnerProfileModal.tsx`, `ChangePartnerStatusModal.tsx`, `UpdateSharePercentageModal.tsx`, `AssignCouponModal.tsx`.
- **Partner Dashboard Components (`frontend/components/partner/dashboard/`):**
  - `PartnerDashboardView.tsx`, `PartnerHeader.tsx`, `PartnerActivityMetrics.tsx`, `PartnerCouponsTab.tsx`, `PartnerReferralsTab.tsx`, `PartnerProfileTab.tsx`, `PartnerProfileCard.tsx`, `CouponDetailsDialog.tsx`, `types.ts`.

---

## 3. Unified Capability Classification Matrix

Legend: `IMPLEMENTED` | `PARTIALLY IMPLEMENTED` | `UI ONLY` | `BACKEND ONLY` | `MOCKED` | `MISSING` | `BLOCKED` | `NOT VERIFIED`

| # | Capability | Status | Evidence & Exact Gap |
|---|---|---|---|
| 1 | **Partner Data Model & RLS (`0063`)** | `IMPLEMENTED` | `supabase/migrations/0063_partner_management_and_revenue_sharing_foundation.sql`; staging tables `partners`, `partner_coupons`, `partner_earnings`, `partner_payouts` exist with `rowsecurity = true`. Migration record missing from `_migrations` metadata table in staging. |
| 2 | **Referral Attribution & Commission Ledger (`0065`/`0066`)** | `PARTIALLY IMPLEMENTED` | Tables (`referral_codes`, `referral_visits`, `referral_attributions`, `partner_payment_attributions`, `partner_earning_events`, `partner_commission_reversals`) & `ReferralService`/`PaymentAttributionService` exist (`BACKEND ONLY` in practice); `_migrations` lacks `0065`/`0066`; `PartnerDashboardView` does not consume `ReferralController.getPartnerReferrals`. |
| 3 | **Admin Partner List & Management UI (`/admin/partners`)** | `IMPLEMENTED` | `frontend/components/admin/partners/PartnerManagementClient.tsx` + `PartnerDetailsModal.tsx` + `EditPartnerProfileModal.tsx` + `ChangePartnerStatusModal.tsx` + `UpdateSharePercentageModal.tsx` + `AssignCouponModal.tsx` wired to `/api/admin/partners/*`. |
| 4 | **Admin Partner Creation — Search Existing Expert (Mode B)** | `PARTIALLY IMPLEMENTED` | `DesignatePartnerModal.tsx` searches `/api/admin/partners/eligible-users` without `role=expert`; `PartnerService.searchEligibleUsers` does not default to Experts, ignores `account_status` / `onboarding_completed` / `expert_profiles.verification_status`, and can duplicate multi-role rows. |
| 5 | **Admin Partner Creation — New User + Partner (Mode A)** | `MISSING` | No UI mode toggle or backend transactional flow in `PartnerService.designatePartner` to create a new passwordless user + `user_profiles` + `partners` without pre-existing user search. (`AdminUsersService.createUser` pattern exists separately for users.) |
| 6 | **Auto-Fill & Validation on Partner Creation** | `PARTIALLY IMPLEMENTED` | `DesignatePartnerModal.tsx` auto-fills `displayName`/`contactEmail`/`contactPhone` on user click, but `PartnerService.designatePartner` only checks `public.users` existence and `partners` uniqueness; no Expert role or verification validation. |
| 7 | **Partner Status Lifecycle (`active`/`paused`/`suspended`/`terminated`)** | `IMPLEMENTED` | `PartnerService.updatePartnerStatus` + `ChangePartnerStatusModal.tsx` + `verifyPartnerAuthorization` enforce terminal `terminated` state and block non-`active` partner access (`403`). |
| 8 | **Share Percentage Governance & Audit** | `IMPLEMENTED` | `PartnerService.updatePartnerSharePercentage` + `UpdateSharePercentageModal.tsx` (`0–100%`) with bounds validation. |
| 9 | **Coupon Assignment / Unassignment to Partner** | `IMPLEMENTED` | `AssignCouponModal.tsx` + `/api/admin/partners/:id/coupons` (`assignCouponToPartner`, `unassignCouponFromPartner`, `getAvailableCoupons`). |
| 10 | **Multi-Role Auth Context Resolution (`/api/auth/me`)** | `IMPLEMENTED` | `backend/src/controllers/auth.controller.ts` computes `isPartner`, `partnerId`, `partnerStatus`, `partnerCode`, `defaultDashboard`, `availableDashboards` cleanly alongside `roles`. |
| 11 | **SSR Middleware & Route Access Control (`/partner`)** | `BLOCKED` | `frontend/lib/supabase/middleware.ts` omits `/partner` from `protectedPrefixes` and never passes `isPartner` into `resolveAccountAccess` (`accessDecision.ts`), redirecting even active Partners away from `/partner`. |
| 12 | **Partner-Only Dashboard Shell (`/partner`)** | `PARTIALLY IMPLEMENTED` | `frontend/app/partner/page.tsx` renders `PartnerWorkspaceBridgeClient` with no `DashboardShell`, no `DashboardSidebar`, no `DashboardHeader`, and no `RoleGuard`. `dashboardRoute.ts` returns `null` for `"partner"`. |
| 13 | **Unified Expert + Partner Shell & Mobile Navigation** | `PARTIALLY IMPLEMENTED` | Desktop `SidebarNavigation.tsx` injects `Partner Workspace` (`/expert/partner`) for active Partners in Expert view, but `DashboardShell.tsx` mobile drawer uses `getNavigationConfig(role)` directly and drops `/expert/partner`. |
| 14 | **Partner Performance Summary & Balance Metrics** | `MOCKED` | `PartnerService.getSelfPerformanceSummary` returns hardcoded zeros (`attributionOperational: false`). `PartnerActivityMetrics.tsx` displays hardcoded `₹0.00` KPI cards. |
| 15 | **Partner Referral Link & Attribution History UI** | `UI ONLY` / `DISCONNECTED` | `PartnerReferralsTab.tsx` exists in frontend and `GET /api/referrals/partner` exists in backend, but `PartnerDashboardView.tsx` does not fetch `/api/referrals/partner` to populate the tab. |
| 16 | **Partner Coupon Discovery & Share Tools** | `IMPLEMENTED` | `PartnerCouponsTab.tsx` + `CouponDetailsDialog.tsx` wired to `GET /api/partner/coupons` with search, status filter, grid/table toggle, copy, and share helpers. |
| 17 | **Partner Self-Profile View (`/api/partner/profile`)** | `IMPLEMENTED` | `PartnerProfileTab.tsx` + `PartnerProfileCard.tsx` wired to `GET /api/partner/profile`; read-only details shown accurately. |
| 18 | **Wallet Balance & Transaction Ledger Viewing** | `IMPLEMENTED` | `WalletService` + `GET /api/wallet/me*` + `DashboardWalletWidget.tsx` + `ExpertWalletView.tsx` + `AdminWalletView.tsx`. Missing `/partner/wallet` route for Partner-only users. |
| 19 | **Wallet Withdrawal Requests & Partner Payouts (`partner_payouts`)** | `MISSING` | `public.partner_payouts` schema table exists (`0` rows in staging) and `ExpertContributorGuidelinesTab.tsx` mentions direct wallet withdrawal (`UI ONLY` copy), but zero user payout request API, zero Admin settlement API, zero payout invoice generation, and zero UI exist. |
| 20 | **Subscription Invoices & Proration** | `PARTIALLY IMPLEMENTED` | `SubscriptionService.calculateProration` works (`POST /api/subscription/calculate-proration`). `GET /api/subscription/invoices/:id/pdf` returns minimal `pdf-lib` PDF, but `BillingClient.tsx` passes `inv.invoice_id || inv.id` causing HTTP `404` when `invoice_id` (`PRFX-...`) is non-UUID. |

---

## 4. Architecture Decision: Partner Role vs Overlay Designation Model

### 4.1 Observed Current Design

Across `backend/prisma/schema.prisma`, `backend/src/controllers/auth.controller.ts`, and `backend/src/middleware/partner-auth.middleware.ts`:

- `public.roles` stores `student`, `aspirant`, `expert`, `admin` — **NOT** `partner`.
- `public.partners` is an overlay entity linked `1:1` via `user_id UUID UNIQUE REFERENCES public.users(id)`.
- In `auth.controller.ts`:
  - If a user holds `roles` including `"expert"` AND an `"active"` row in `public.partners`, `defaultDashboard = "expert"` and `availableDashboards = ["expert", "partner"]`.
  - If a user has an `"active"` row in `public.partners` and does NOT hold `"expert"` (e.g., Partner-only or another base role if permitted), `defaultDashboard = "partner"` and `availableDashboards = ["partner"]`.
- Note on `frontend/types`: `UserRole` (`"student" | "aspirant" | "expert" | "admin"`) stays cleanly scoped to base educational/admin roles, while Partner status is conveyed via boolean/object flags (`isPartner`, `partnerStatus`, `partnerCode`, `partnerId`).

### 4.2 Decision & Enforcement Rules

**Keep Partner as an Overlay Designation (`public.partners`), NOT a mutually exclusive `public.roles` row**, with one strict invariant for business alignment:

1. **Conversion / Linking (Mode B):** Only **approved/verified active Experts** (`roles.code = 'expert'`, `users.account_status IN ('active','approved')`, `users.onboarding_completed = true`, `expert_profiles.verification_status IN ('verified','approved')`) may be linked as Partners via existing-user conversion. Students, Aspirants, Admins, unverified/pending Experts, and suspended/rejected accounts MUST be blocked cleanly (`400`/`403`/`409`).
2. **Partner-Only Users (Mode A):** When Admin creates a brand-new Partner via Mode A without making them an Expert, how should `public.user_roles` be handled?
   - **Recommended:** Allow `public.users` + `public.user_profiles` + `public.partners` **with optional/zero `user_roles` row** (since `auth.controller.ts` already falls back cleanly to `defaultDashboard = "partner"` when `isPartner` is true and `expert` is absent!), OR define a lightweight non-authoring `"partner"` role code strictly as a sidebar/route key (`role="partner"`) only inside frontend shell layout configs while keeping `public.partners` as the sole authority in `requirePartner`. Keeping `public.user_roles` unpolluted (no `student`/`aspirant`/`expert` granted to Mode A Partners) prevents accidental access to student tests or expert authoring APIs (`requireRole(["expert","admin"])`).
3. **Zero Privilege Leakage:** Becoming a Partner never unlocks Expert question authoring, Admin panels, or Student exams. Conversely, holding `"expert"` never grants Partner coupons, attribution analytics, or commission payouts unless `public.partners.status = 'active'` (`verifyPartnerAuthorization`).

---

## 5. Unified Role & Permission Matrix

| Capability / Area | Student / Aspirant | Expert Only | Partner Only (Mode A / Non-Expert Partner) | Expert + Partner (Mode B) | Admin |
|---|---|---|---|---|---|
| **Landing & Default Dashboard** | `/student/dashboard` or `/aspirant/dashboard` | `/expert/dashboard` | `/partner` | `/expert/dashboard` (with `Partner Workspace` switcher & `/expert/partner` + `/partner`) | `/admin/dashboard` |
| **Question Authoring / Bank / Studio (`/expert/*`)** | Denied (`403`) | Allowed if `checkExpertApprovalStatus` passes | **Denied (`403`)** (unless also approved Expert) | Allowed (requires approved Expert status; unaffected by Partner `paused`/`suspended`) | Allowed |
| **Partner Dashboard & Coupons (`/partner`, `/expert/partner`, `/api/partner/*`)** | **Denied (`403`)** | **Denied (`403`)** | Allowed when `partners.status = 'active'` (`403` if paused/suspended/terminated) | Allowed when `partners.status = 'active'` (`403` if paused/suspended/terminated; Expert workspace stays accessible) | Not a Partner unless designated (`403` on `/api/partner/*`; manages all via `/admin/partners`) |
| **Referral Attribution Summary (`/api/referrals/partner`)** | Denied (`403`) | Denied (`403`) | Allowed (`requirePartner`) | Allowed (`requirePartner`) | Admin views via Financial Control |
| **Wallet Balance & Transactions (`/api/wallet/me*`)** | Allowed (personal wallet) | Allowed (`/expert/wallet`) | Allowed (needs `/partner/wallet` route) | Allowed (unified personal wallet view; ledger distinguishes source types if supported) | `/admin/wallet` (view/adjust all) |
| **Payout / Withdrawal Request *(Target Design — Currently MISSING)*** | Disabled / Role-gated per policy | Eligible for expert royalty wallet balance | Eligible for partner commission balance | Eligible across earned wallet buckets | Approves / rejects / marks paid in Admin Payouts |
| **Admin Partner Designation, Share %, Coupons (`/admin/partners`, `/api/admin/partners/*`)** | Denied (`403`) | Denied (`403`) | Denied (`403`) | Denied (`403`) | **Full Control (`requireAdmin`)** |
| **Self Profile & Billing (`/profile`, `/billing`)** | Allowed | `/expert/profile`, `/expert/billing` | Needs `/partner/profile` (or shared wrapper) | `/expert/profile`, `/expert/billing` | `/admin/profile` (or `/admin/more`) |

---

## 6. Expert-Only Search, Auto-Fill & Validation Architecture for Partner Creation

### 6.1 Current Vulnerabilities Verified in Code & Staging Data

1. **`DesignatePartnerModal.tsx` (`frontend/components/admin/partners/DesignatePartnerModal.tsx`):**
   Calls `GET /api/admin/partners/eligible-users?limit=15&search=...` **without** `role=expert`.
2. **`PartnerService.searchEligibleUsers` (`backend/src/services/partner.service.ts`):**
   - Joins `user_roles` and `roles`, filters `p.id IS NULL` (not already a Partner), optionally applies `AND r.code = $param` ONLY if `role` query param is non-empty.
   - **No filter on `users.account_status`**, **no filter on `users.onboarding_completed`**, **no join/check on `public.expert_profiles`**, and **no `DISTINCT` / `GROUP BY`** when a user has multiple `user_roles` rows!
3. **`PartnerService.designatePartner`:**
   Validates `sharePercentage` (`0..100`), `partnerCode`, `displayName`, `contactEmail`, `SELECT id, email FROM public.users WHERE id = $1`, and `SELECT id FROM public.partners WHERE user_id = $1`. Does **NOT** validate Expert role, account status, or expert profile verification!
4. **Live Staging Anomaly (`oeqhtwianluoghquplkl`):**
   - Querying staging revealed **23 users** with `roles.code = 'expert'`, yet **only 4 rows** in `public.expert_profiles`:
     - `96533657-fc5a-46e6-953c-769b9e91270e`: `verification_status = 'verified'`, existing Partner `PTR_RAHUL_283` (`status = 'terminated'`), holds `["student", "aspirant"]` in `user_roles` (**missing `'expert'` role!**).
     - `ab5708e7-2b51-4c98-ba22-7bb2dbf24cc4`: `expert` role + `expert_profiles.verification_status = 'pending'`.
     - `e404b94c-d121-4644-825c-eb40131e0704` & `a72e6d80-0c0a-46c2-b7a9-04cd2da59d23`: `expert` role + `expert_profiles.verification_status = 'verified'`.
     - Remaining `20` `expert`-role test accounts in staging lack `expert_profiles` rows altogether.
   - **Implication:** Enforcing strict dual-table eligibility (`roles.code = 'expert'` AND `users.account_status IN ('active','approved')` AND `users.onboarding_completed = true` AND `expert_profiles.verification_status IN ('verified','approved')`) mirrors `expert-approval.middleware.ts` cleanly, AND Admin Partner search should optionally display ineligible Expert records as disabled rows with explicit badge reasons (`Pending Verification`, `Profile Incomplete`, `Already Partner`, `Terminated Partner`) or strictly exclude non-Experts (`Student`, `Aspirant`, `Admin`).

### 6.2 Auto-Fill Behavior Specification (Mode B)

When an eligible Expert is selected in `DesignatePartnerModal`:
- `displayName` ← `user.displayName` (fallback `firstName + lastName`, editable override allowed).
- `contactEmail` ← `user.email` (locked/read-only by default for Mode B integrity, or validated match).
- `contactPhone` ← `user.phone` (auto-filled if present; editable optional field).
- `partnerCode` ← suggested auto-generated code (e.g., sanitized `PTR_<NAME>_<HASH/NUM>`), editable before submit (`[A-Z0-9_-]{3,32}`).
- **Note on Existing Terminated Partner:** `partners.user_id` is `UNIQUE`. A terminated partner cannot simply receive a second `partners` row, and `updatePartnerStatus` enforces `terminated` as terminal (`Cannot change status of terminated partner`). Search must clearly flag existing `partners` rows (any status, including `terminated`) as **Blocked / Already Designated**.

### 6.3 Complete 15-Scenario Partner Creation Validation Matrix

| # | Scenario | Expected UI Behavior (Admin Modal) | Expected Backend API Behavior (`designate` / `create`) | HTTP Status |
|---|---|---|---|---|
| 1 | Search empty / broad term in Mode B | Returns only eligible `Expert` users (plus optionally disabled status badges for pending Experts); zero Students/Aspirants/Admins | `searchEligibleUsers` enforces `r.code = 'expert'`, `u.account_status IN ('active','approved')`, `ep.verification_status IN ('verified','approved')`, `p.id IS NULL` | `200` |
| 2 | Select valid verified active Expert + valid details | Auto-fills Name/Email/Phone + suggests Partner Code; submits cleanly | Dual-table check passes, inserts `partners` row + audit log atomically | `201` |
| 3 | Attempt Mode B with Student-only user UUID | Not returned in search; direct API POST rejected | Rejects non-Expert role (`Student`/`Aspirant` cannot be converted) | `400` / `403` |
| 4 | Attempt Mode B with Aspirant-only user UUID | Not returned in search; direct API POST rejected | Rejects non-Expert role | `400` / `403` |
| 5 | Attempt Mode B with Admin user UUID | Not returned in search; direct API POST rejected | Rejects Admin role conversion unless business policy explicitly overrides | `403` |
| 6 | Attempt Mode B with Expert where `expert_profiles.verification_status = 'pending'` or missing profile | Shown disabled as `Pending Expert Verification` (or excluded); submit blocked | Rejects unverified Expert (`checkExpertApprovalStatus` fails) | `400` / `409` |
| 7 | Attempt Mode B with Expert where `verification_status = 'rejected'` | Excluded / blocked with `Rejected Expert` reason | Rejects rejected Expert | `403` |
| 8 | Attempt Mode B with user where `account_status` is `suspended`/`blocked`/`deleted` | Excluded / blocked | Rejects inactive/suspended user | `403` |
| 9 | Attempt Mode B with `onboarding_completed = false` | Excluded / blocked (`Onboarding Incomplete`) | Rejects un-onboarded user | `400` |
| 10 | Attempt Mode B with Expert who is already an `active`/`paused`/`suspended` Partner | Excluded or tagged `Already Partner` (`userId` unselectable) | Duplicate `user_id` check rejects | `409` |
| 11 | Attempt Mode B with user whose previous Partner status is `terminated` | Tagged `Terminated Partner — Permanent`; blocked unless formal re-designation policy is defined | Rejects duplicate `user_id` (`UNIQUE`) / terminal policy violation | `409` |
| 12 | Duplicate `partnerCode` (case-insensitive collision in `partners.partner_code`) | Inline field validation error on `partnerCode` | `UNIQUE (partner_code)` check returns clean conflict message | `409` |
| 13 | Invalid `sharePercentage` (`< 0`, `> 100`, `NaN`, `>2` decimals) | Inline numeric input bounds validation | Backend validates finite range `[0, 100]` | `400` |
| 14 | Mode A — Create New Partner with email already registered in `public.users` | Inline email conflict prompt: offer link to Mode B if verified Expert, or block if Student/Aspirant/Admin | Transaction aborts on existing normalized `LOWER(email)` (or phone match) | `409` |
| 15 | Mode A — Create New Partner with valid new Email + Name + Phone + Share % | Submits once with loading state; new Partner appears immediately in table without Student/Expert privileges | Single DB transaction creates `users` (`active`, `onboarding_completed=true`, `registration_method='admin_created'`) + `user_profiles` + `partners` + `audit_logs` | `201` |

---

## 7. Dual Partner Creation Flow Design (Mode A vs Mode B)

### Mode A: Create New Partner User + Partner Profile (`POST /api/admin/partners` with `mode: "create_user"`)

- **Use Case:** External agencies, coaching institutes, influencers, or campus ambassadors who should have **Partner-only dashboard access (`/partner`)** without needing Expert content-authoring permissions or self-signup first.
- **Required Fields:** Full Name / Display Name, Email Address, optional Phone, Partner Code (auto-generated editable), Revenue Share %, Initial Status (`active` default), internal notes.
- **Recommended Backend Execution (Transitional Reuse of `AdminUsersService.createUser` pattern):**
  - Inside a single `BEGIN ... COMMIT` transaction:
    1. Validate normalized email & optional phone uniqueness in `public.users` + `partnerCode` uniqueness in `public.partners`.
    2. Insert passwordless user row (`account_status = 'active'`, `email_verified_at = NOW()`, `onboarding_completed = true`, `onboarding_step = 'completed'`, `registration_method = 'admin_created'`).
    3. Insert `public.user_profiles` (`first_name`, `last_name`, `display_name`, `onboarding_completed = true`).
    4. **Do NOT assign `student`, `aspirant`, `expert`, or `admin` in `public.user_roles`** (unless a dedicated `partner` role entry is later introduced; leaving `user_roles` empty already causes `auth.controller.ts` to compute `defaultDashboard = "partner"`, `availableDashboards = ["partner"]`, while denying `/api/expert/*`, `/api/student/*`, `/api/admin/*`).
    5. Insert `public.partners` (`user_id`, `partner_code`, `display_name`, `contact_email`, `contact_phone`, `share_percentage`, `status`, `created_by`).
    6. Optional: pre-create initial referral link code in `public.referral_codes` and log in `public.audit_logs`.

### Mode B: Convert / Link Existing Verified Expert (`POST /api/admin/partners` with `mode: "link_expert"`)

- **Use Case:** Promote an existing verified subject Expert into a Revenue-Sharing Partner.
- **Steps:**
  1. Search `GET /api/admin/partners/eligible-users?role=expert&strictExpert=true&search=...` (returns only verified, active, onboarded Experts not already in `public.partners`).
  2. Auto-fill Display Name, Email, Phone, and suggested Partner Code; Admin sets `sharePercentage` and notes.
  3. Backend verifies dual-table Expert approval (`checkExpertApprovalStatus`) + non-existence in `public.partners`, inserts `public.partners` record, preserves all `expert` roles & authoring access, and immediately unlocks `Partner Workspace` inside `/expert/partner` and `/partner`.

---

## 8. Unified Expert + Partner Dashboard & Sidebar Architecture

### 8.1 Observed Implementation Gaps

- `frontend/components/dashboard/navigationConfig.ts` defines Expert navigation (`Dashboard`, `Question Bank`, `Studio`, `Wallet`, `Billing`, `Settings`, `Profile`), while `SidebarNavigation.tsx` dynamically appends a `"Partner Workspace"` link (`/expert/partner`) when `role === "expert" && isPartner && partnerStatus === "active"`.
- **Gap 1 (Mobile Parity Bug):** `frontend/components/dashboard/DashboardShell.tsx` renders mobile drawer links straight from `getNavigationConfig(role)` instead of running the same conditional Partner Workspace injection used in `SidebarNavigation.tsx`. Active `Expert + Partner` users lose `/expert/partner` on mobile viewports!
- **Gap 2 (Header Badge & Mode Switcher):** `DashboardHeader.tsx` + `HeaderActions.tsx` + `UserProfileMenu.tsx` display `activeRole` (`Expert`), wallet widget, and theme toggle, but provide no visual `"Expert • Partner"` badge or quick toggle between `/expert/dashboard` and `/expert/partner` / `/partner`.
- **Gap 3 (`UserProfileMenu.tsx` role bug):** `UserProfileMenu.tsx` reads `roles[0]?.role_code` instead of `activeRole`, which mismatches multi-role users or Partner-only users (constructing invalid URLs or falling back to `/student/profile`).

### 8.2 Target Unified Shell Design

1. Extract a shared hook/helper `getEffectiveNavSections(role, authContext)` used identically by **both** `SidebarNavigation.tsx` (desktop) and `DashboardShell.tsx` (mobile drawer).
2. For `Expert + Partner`: Keep `defaultDashboard = "/expert/dashboard"`. Show a dedicated **Partner Ecosystem** group (with items such as `Partner Overview`, `My Coupons`, `Referrals & Commissions`, or single `Partner Workspace` entry `/expert/partner` containing sub-tabs) inside the Expert sidebar whenever `isPartner && partnerStatus === "active"`.
3. Update `UserProfileMenu.tsx` to resolve Profile & Billing destinations from `activeRole` / `defaultDashboard` (`isPartner && !isExpert` → `/partner/profile` / `/partner/wallet`).

---

## 9. Partner-Only Dashboard Architecture (`/partner`)

### 9.1 Observed Gaps

- `frontend/app/partner/page.tsx` renders `<PartnerWorkspaceBridgeClient />` -> `<PartnerDashboardView />` **bare without `DashboardShell`, `DashboardSidebar`, `DashboardHeader`, or `RoleGuard`**.
- `frontend/lib/auth/dashboardRoute.ts` omits `case "partner": return "/partner";`.
- `PartnerDashboardView.tsx` fetches `/api/partner/dashboard-context` and `/api/partner/coupons`, completely **omitting**:
  - `GET /api/partner/performance-summary` (and backend summary itself returns mocked zeros!),
  - `GET /api/referrals/partner` (`ReferralController.getPartnerReferrals`),
  - Wallet / payout summary (`GET /api/wallet/me/summary` or partner payout history).

### 9.2 Target Partner-Only Architecture

- Wrap `/partner` (and sub-routes `/partner/coupons`, `/partner/referrals`, `/partner/wallet`, `/partner/profile` or unified shell layout `frontend/app/partner/layout.tsx`) in `RoleGuard` (`allowedRoles={["partner"]}` / `requirePartnerStatus="active"`) + `DashboardShell role="partner"`.
- Add `getPartnerNavConfig()` in `navigationConfig.ts`:
  - `Partner Overview` (`/partner`)
  - `Assigned Coupons` (`/partner/coupons` or `?tab=coupons`)
  - `Referral Tracking` (`/partner/referrals` or `?tab=referrals`)
  - `Wallet & Payouts` (`/partner/wallet`)
  - `Partner Profile` (`/partner/profile`)
  - `Help & Support` (`/partner/help` in `SidebarFooter.tsx` or mapped support path)
- Wire `PartnerDashboardView` to live backend queries for attribution orders, cleared vs pending commissions, reversed commissions (`partner_commission_reversals`), referral clicks/conversions (`ReferralService.getPartnerReferrals`), and payout requests.
- Graceful fail-closed UX for `paused`, `suspended`, and `terminated` Partners: render explicit locked-state banner explaining status and support contact rather than generic errors or silent redirect loops.

---

## 10. Admin Partner Management Architecture (`/admin/partners`)

### 10.1 Currently Implemented (`frontend/components/admin/partners/`)

- `PartnerManagementClient.tsx`: Stats strip, search bar, status filter, Partner table, quick actions (`View Details`, `Edit Profile`, `Change Status`, `Update Share %`, `Assign Coupons`, `Designate Partner`).
- `PartnerDetailsModal.tsx`, `EditPartnerProfileModal.tsx`, `ChangePartnerStatusModal.tsx`, `UpdateSharePercentageModal.tsx`, `AssignCouponModal.tsx`.

### 10.2 Required Architectural Additions

1. **Dual-Mode Creation Modal (`DesignatePartnerModal.tsx`):**
   - **Tab A: Create New Partner Account (Mode A):** Name, Email, Phone, Partner Code, Share %, Status (`active`), optional Coupon pre-assignment.
   - **Tab B: Convert Existing Verified Expert (Mode B):** Strict Expert-only live search (`role=expert&eligibleOnly=true`), visual badges showing `"Expert (Verified)"`, auto-fill Preview Card (`Name`, `Email`, `Phone`, `Specialization`), read-only/verified email binding, blocked indicator if Expert is pending verification or already a Partner.
2. **Partner Financial & Attribution Drill-Down:** Link Admin Partner detail drawer directly to Admin Financial Control records (`/api/admin/financial-controls/...`) showing attributed orders, earning events, reversals, and payout history per Partner.
3. **Partner Payout Approval Queue:** Dedicated Payouts tab/view (or Admin Wallet Payouts section) to review pending withdrawal requests, attach transaction reference/UTR, approve/reject/mark settled (`partner_payouts`), and trigger payout invoice generation.

---

## 11. Auth, Session, SSR Middleware & Security Audit

Audit across `frontend/proxy.ts`, `frontend/lib/supabase/middleware.ts`, `frontend/lib/auth/accessDecision.ts`, `frontend/lib/auth/dashboardRoute.ts`, `backend/src/middleware/partner-auth.middleware.ts`, `backend/src/middleware/admin-auth.middleware.ts`, and `backend/src/middleware/expert-approval.middleware.ts`:

| Area | Finding | Severity | Exact Location & Behavior |
|---|---|---|---|
| **SSR `/partner` Unauthenticated Bypass** | `protectedPrefixes` lacks `"/partner"` | **HIGH** | `frontend/lib/supabase/middleware.ts` checks `["/student", "/aspirant", "/expert", "/admin", "/onboarding"]`; unauthenticated requests to `/partner` reach Next.js page rendering instead of immediate `/` redirect. |
| **SSR `/partner` Authenticated Lockout** | `isPartner` is never passed to `resolveAccountAccess(...)` | **CRITICAL** | `frontend/lib/supabase/middleware.ts` omits `isPartner` when calling `resolveAccountAccess` (`frontend/lib/auth/accessDecision.ts`). Since `if (pathname.startsWith("/partner") && !isPartner)` evaluates `!undefined === true`, **every active Partner is redirected away from `/partner`**. |
| **Post-Login Route Helper** | `getDashboardRoute("partner")` returns `null` | **MEDIUM** | `frontend/lib/auth/dashboardRoute.ts` only switches on `admin`, `expert`, `student`, `aspirant`; Landing `Hero.tsx` & `Navbar.tsx` also read `roles[0].role_code` instead of `defaultDashboard` from `AuthProvider`. |
| **Backend `verifyPartnerAuthorization`** | Solid fail-closed guard | **PASS** | `backend/src/middleware/partner-auth.middleware.ts` returns `401` (unauth), `503` (missing `partners` table), `403` (not partner or status !== `'active'`). |
| **Backend `verifyAdminAuthorization`** | Safe in prod, permissive in dev | **LOW / INFO** | `backend/src/middleware/admin-auth.middleware.ts` strictly enforces DB `admin_profiles` / `user_roles` in production (`fail-closed`), while trusting token `req.user.role === 'admin'` in non-production dev/test mode. |
| **Backend Expert Search & Designation Security** | Missing server-side role/verification gates | **HIGH** | `PartnerService.searchEligibleUsers` & `designatePartner` trust arbitrary `userId` without verifying Expert role or approval status (`admin-partner.routes.ts` protects caller via `requireAdmin`, but lacks target validation). |

---

## 12. Wallet, Ledger, Withdrawal & Payout Architecture

- **Existing Capabilities:**
  - `public.user_wallets`, `public.wallet_transactions`, `public.wallet_audit_logs` (created in `0055`, present in staging with `user_wallets = 3` rows, RLS enabled).
  - `WalletService` + `GET /api/wallet/me`, `/transactions`, `/summary` (`BACKEND` + `FRONTEND` `DashboardWalletWidget.tsx`, `ExpertWalletView.tsx`, `AdminWalletView.tsx`).
  - `0066_partner_revenue_attribution_and_ledger_events.sql` adds `partner_payment_attributions`, `partner_earning_events`, and `partner_commission_reversals`, plus `PartnerActivityMetrics` / `PaymentAttributionService` / `AdminFinancialControlService` ledger hooks.
- **Missing / Disconnected Capabilities:**
  1. **Live Partner Summary Aggregation (`MOCKED`):** `PartnerService.getSelfPerformanceSummary` returns static zeros (`attributionOperational: false`) instead of aggregating `partner_payment_attributions`, `partner_earning_events`, `partner_commission_reversals`, and `partner_payouts`.
  2. **Withdrawal & Payout Workflow (`MISSING`):** `public.partner_payouts` exists in `0063` (`0` rows in staging), and `ExpertContributorGuidelinesTab.tsx` copy promises wallet withdrawals, **but there is**:
     - Zero user-facing payout request API (`POST /api/partner/payouts` or `POST /api/wallet/withdrawals`),
     - Zero minimum threshold / KYC / bank-UPI payout destination storage or validation,
     - Zero idempotency lock / ledger debit hold (`pending_payout` → `paid` / `rejected` reversal) preventing double-withdrawal race conditions,
     - Zero Admin settlement workflow (`GET/PATCH /api/admin/payouts/*`) or payout status notifications,
     - Zero Partner/Expert **Payout Invoice / Remittance Advice** table or PDF generator.

---

## 13. Subscription Invoice, Proration & Financial Billing Audit

### 13.1 Subscription Invoices

- **Observed:** `public.billing_invoices` exists in `0055` / staging (`0` rows currently). `SubscriptionController.generateInvoicePdf` (`GET /api/subscription/invoices/:id/pdf`) queries `billing_invoices` where `id = $1 AND user_id = $2` and streams an unthemed `pdf-lib` summary document.
- **Confirmed Defect:** `BillingClient.tsx` passes `inv.invoice_id || inv.id` to the download endpoint, whereas `generateInvoicePdf` validates strict UUID format on `:id` and returns **`404 Invoice not found`** whenever `invoice_id` (e.g., `PRFX-2026-...` human invoice code) takes precedence over row UUID `id`.
- **Visual & Compliance Gap:** Generated PDF renders plain unstyled text lines without Prefix4Mock brand header/logo, invoice line-item table, GST tax breakdown (CGST/SGST vs IGST), SAC/HSN codes, or place-of-supply billing details.

### 13.2 Plan Proration

- **Observed:** `POST /api/subscription/calculate-proration` → `SubscriptionService.calculateProration` calculates unused remaining duration credit linearly from active subscription timestamps and applies `upgrade_policy` (default `'prorated'`), deducting residual credit from the target plan price cleanly (`IMPLEMENTED`).

### 13.3 Policy Registry Check

- Staging query showed `public.financial_policy_registry` currently contains **`0` rows** (`financial_policy_versions` empty/unseeded), meaning dynamic policy versioning (hold windows, minimum payout thresholds, cooling-off reversal periods, default commission splits) is schema-present but unseeded in staging.

---

## 14. Database Schema, Migrations & RLS Audit

### 14.1 Live Staging Verification Summary (`oeqhtwianluoghquplkl`)

Live read-only queries verified all Partner, Referral, Wallet, and Billing tables exist with **`rowsecurity = true`** and RLS policies active:
- `partners` (`1` row: `PTR_RAHUL_283`, `status = 'terminated'`, `share_percentage = 20.00`)
- `partner_coupons` (`0`), `partner_earnings` (`0`), `partner_payouts` (`0`)
- `partner_payment_attributions` (`0`), `partner_earning_events` (`0`), `partner_commission_reversals` (`0`)
- `referral_codes` (`0`), `referral_visits`, `referral_attributions`, `attribution_outbox`
- `user_wallets` (`3`), `wallet_transactions`, `wallet_audit_logs`, `billing_invoices` (`0`)
- `users` (`65` total; distinct `account_status`: `['active', 'approved']`)
- `expert_profiles` (`4` rows: `3` `'verified'`, `1` `'pending'`), vs `23` `user_roles` rows with `roles.code = 'expert'`.

### 14.2 Schema & Migration Hygiene Risks

1. **Migration Ledger Drift:** `_migrations` table in staging records `0055` and `0070`–`0073`, while `0063`, `0065`, and `0066` are **absent from `_migrations`** despite their DDL objects existing in staging. Future automated migration runners could fail trying to re-apply unrecorded DDL (`CREATE TABLE` without `IF NOT EXISTS`) or diverge across environments.
2. **Backend Query Pool vs RLS:** Backend Express services connect via service-role / direct `pg` pool (bypassing end-user RLS), making Express middleware + service-layer ownership checks (`partner_id = req.partner.id`, `user_id = req.user.id`) mandatory defense-in-depth alongside DB RLS.
3. **Missing Schema Entities for Complete Ecosystem:**
   - Payout destination / bank / UPI / PAN/TDS details table (with masked read projection),
   - Idempotent withdrawal requests / payout settlement audit fields (UTR, failure reason, ledger transaction link),
   - Payout remittance invoice numbering & storage metadata.

---

## 15. UI/UX & Component System Audit

- **Installed Stack (`frontend/package.json`):**
  - Framework: `next` `^16.4.6`, `react` `19.2.8`, Tailwind CSS v4 (`@tailwindcss/postcss`), `shadcn` + `@base-ui/react` + `@radix-ui/*`, `lucide-react`, `apexcharts` / `react-apexcharts`, `framer-motion`, `react-hot-toast`.
- **Visual Consistency Gaps in Partner Pages:**
  - `PartnerDashboardView`, `PartnerHeader`, `PartnerActivityMetrics`, `PartnerCouponsTab`, `PartnerReferralsTab`, `PartnerProfileTab` use purple accent styling + static KPI shells inside an un-shelled `/partner` route, whereas `/expert/*` and `/admin/*` use the unified `DashboardShell` (`DashboardSidebar` + `DashboardHeader` + theme tokens).
  - `/partner` has no responsive sidebar drawer, no breadcrumbs/page shell consistency, and zero dedicated tabs/routes for Wallet/Payouts or live charts.

---

## 16. Board UI & MCP Server Audit

### 16.1 Live `boardui` MCP Server Verification

- **Connection Status:** **ACTIVE & HEALTHY** in current environment (`mcp/boardui`).
- Executed read-only MCP calls: `get_started`, `list_components`, and `license_status`.
- **License Status (`license_status`):** **No Pro license active on this machine** (only free catalog items are installable right now without activating a Pro license via `activate_license`).

### 16.2 Available Free vs Pro Components (Verified Live Output)

- **Free Foundations & UI Primitives (Usable Immediately):**  
  `avatar`, `badge`, `breadcrumbs`, `button`, `button-group`, `calendar`, `checkbox`, `chip`, `close-button`, `combobox`, `context-menu`, `drawer`, `dropdown`, `file-upload`, `input`, `menu`, `modal`, `notification-badge`, `number-field`, `popover`, `progress`, `radio`, `scroll-area`, `search-field`, `select`, `slider`, `switch`, `table`, `tabs`, `tag`, `text-field`, `textarea`, `toast`, `toggle`, `tooltip`.
- **Free App Blocks Relevant to Partner/Admin Dashboards:**  
  `sidebar`, `command-palette`, `data-table`, `filter-bar`, `stat-cards`, `revenue-chart-card`, `orders-chart-card`, `customers-table-card`, `metric-list`, `empty-state`, `page-header`, `form-section`, `profile-card`.
- **Pro-Gated Components / Blocks (Blocked without Paid License):**  
  `earnings-chart-card`, `line-chart-card`, `bar-chart-card`, `funnel-chart-card`, `bar-list-card`, `area-chart-card`, `radar-chart-card`, `donut-chart-card`, `heatmap-chart-card`, `template-home-dashboard`, `template-marketing`, `template-finance`.

### 16.3 Frontend Readiness & Compatibility Assessment

- **Installation Readiness:** `frontend/package.json` contains **zero** BoardUI packages (`@remixicon/react`, `react-aria` / `react-aria-components`) and no `boardui.json` config. Any adoption requires running BoardUI initialization + dependency evaluation carefully.
- **Stack Compatibility Warning:**
  - Prefix4Mock uses **Tailwind CSS v4 + Next.js 16 + React 19 + `lucide-react` + `shadcn` (`@base-ui/react` & `@radix-ui/*`) + `apexcharts`**.
  - BoardUI components typically introduce **`react-aria` + `@remixicon/react` + BoardUI CSS theme tokens**. Mixing two ARIA/icon ecosystems (`@radix-ui`/`lucide-react` vs `react-aria`/`@remixicon/react`) across the same shell increases bundle size, focus-trap/popover z-index collision risk, and visual token drift unless scoped cleanly (e.g., adopting specific BoardUI free blocks adapted to Prefix4Mock tokens, or standardizing Partner analytics/tables cleanly with existing `shadcn` + `lucide-react` + `apexcharts` where Pro BoardUI blocks are unavailable).

---

## 17. Exact Affected File Inventory

### 17.1 Existing Files Requiring Modification in Future Implementation Phases

| Layer | File Path | Required Change |
|---|---|---|
| **Auth / SSR** | `frontend/lib/supabase/middleware.ts` | Add `"/partner"` to `protectedPrefixes`; resolve & pass `isPartner` into `resolveAccountAccess(...)`. |
| **Auth / SSR** | `frontend/lib/auth/accessDecision.ts` | Ensure `/partner` routes verify `isPartner` cleanly without blocking valid Partner-only or Expert+Partner sessions; handle `paused`/`suspended`/`terminated` status UX. |
| **Auth / Routing** | `frontend/lib/auth/dashboardRoute.ts` | Add `case "partner": return "/partner";`. |
| **Auth / Landing** | `frontend/components/landing/Navbar.tsx`, `frontend/components/landing/Hero.tsx` | Respect `defaultDashboard` from `AuthProvider` for multi-role / Partner-only users instead of only `roles[0].role_code`. |
| **Unified Shell** | `frontend/components/dashboard/navigationConfig.ts` | Add Partner-only nav config; expose shared helper for Expert+Partner sections. |
| **Unified Shell** | `frontend/components/dashboard/DashboardShell.tsx` | Sync mobile drawer links with `SidebarNavigation` conditional Partner Workspace items; support `role="partner"`. |
| **Unified Shell** | `frontend/components/dashboard/UserProfileMenu.tsx` | Use `activeRole` / `defaultDashboard` instead of `roles[0]?.role_code`; link Partner-only users to `/partner/profile` & `/partner/wallet`. |
| **Unified Shell** | `frontend/components/dashboard/sidebar/SidebarFooter.tsx` | Ensure Help/Support link handles `role="partner"` cleanly (`NOT VERIFIED`: whether `/partner/help` page exists). |
| **Partner Pages** | `frontend/app/partner/page.tsx` (plus proposed `layout.tsx`) | Wrap in `DashboardShell` + `RoleGuard` for Partner-only experience; add sub-views for Wallet & Profile. |
| **Partner UI** | `frontend/components/partner/dashboard/PartnerDashboardView.tsx`, `PartnerActivityMetrics.tsx`, `PartnerReferralsTab.tsx` | Connect `/api/partner/performance-summary` and `/api/referrals/partner`; replace hardcoded `₹0.00` KPIs with live data + payout tab/modal. |
| **Admin UI** | `frontend/components/admin/partners/DesignatePartnerModal.tsx` | Split Mode A (Create New Partner User) vs Mode B (Convert Verified Expert with strict search & auto-fill). |
| **Billing UI** | `frontend/components/dashboard/billing/BillingClient.tsx` | Pass UUID `inv.id` (not `inv.invoice_id` `PRFX-...`) to `/api/subscription/invoices/:id/pdf`. |
| **Partner Backend** | `backend/src/services/partner.service.ts`, `backend/src/controllers/admin-partner.controller.ts` | Enforce strict Expert-only search (`role=expert`, active + verified `expert_profiles`, `DISTINCT` rows); enforce Mode B validation in `designatePartner`; add Mode A creation transaction; replace stubbed `getSelfPerformanceSummary` with live `0065`/`0066` ledger aggregations. |
| **Subscription PDF** | `backend/src/controllers/subscription.controller.ts` | Optionally accept `id OR invoice_id` lookup and upgrade `pdf-lib` template branding/GST layout. |

### 17.2 Proposed New Files / Artifacts (Do Not Create in P1)

- `supabase/migrations/0077_partner_payout_and_financial_seed.sql` (reconcile missing `_migrations` rows `0063`/`0065`/`0066` if safe `IF NOT EXISTS`, add partner payout details / withdrawal request / payout invoice columns, seed `financial_policy_registry`).
- `backend/src/services/payout.service.ts` & `backend/src/controllers/payout.controller.ts` (+ routes under `/api/partner/payouts` & `/api/admin/payouts`).
- `frontend/app/partner/layout.tsx`, `frontend/app/partner/wallet/page.tsx`, `frontend/app/partner/profile/page.tsx`, `frontend/app/partner/help/page.tsx` (or `/partner` tab sub-routes).
- `frontend/components/admin/partners/AdminPayoutsQueue.tsx` & `frontend/components/partner/dashboard/PartnerPayoutModal.tsx`.

---

## 18. Phased Implementation Plan & Verification Checklist

| Phase | Scope | Key Deliverables | Verification Gate |
|---|---|---|---|
| **P2 — Schema Reconciliation & Financial Policy Seed** | DB Migration Hygiene | Reconcile staging `_migrations` ledger for `0063`/`0065`/`0066`; add payout destination + withdrawal request + payout invoice schema & RLS; seed `financial_policy_registry`. | Confirm `_migrations` matches DDL, RLS = true, existing data intact. |
| **P3 — SSR Auth, Routing & Security Hardening** | `middleware.ts`, `accessDecision.ts`, `dashboardRoute.ts`, `UserProfileMenu.tsx` | Protect `/partner`, inject `isPartner` into `resolveAccountAccess`, add `"partner"` dashboard route, fix `Expert + Partner` mobile drawer parity, fix `BillingClient` PDF UUID bug. | E2E Playwright/SSR curl tests across Student, Aspirant, Expert Only, Partner Only, Expert+Partner, Paused/Terminated Partner. |
| **P4 — Partner Creation Overhaul (Mode A + Strict Mode B)** | `PartnerService`, `AdminPartnerController`, `DesignatePartnerModal` | Strict Expert-only search & server-side dual-table validation (15-case matrix), Mode A passwordless new Partner creation, clear Mode A / Mode B tabs & auto-fill. | Unit + staging API integration tests covering all 15 validation matrix scenarios. |
| **P5 — Live Partner Analytics, Referrals & Shell** | `PartnerService.getSelfPerformanceSummary`, `PartnerDashboardView`, `app/partner/layout.tsx` | Aggregate real `0065`/`0066` commissions/orders/reversals, connect `GET /api/referrals/partner`, wrap `/partner` in `DashboardShell` + `RoleGuard`. | Live order attribution → verify non-zero cleared/pending KPIs in both `/partner` and `/expert/partner`. |
| **P6 — Wallet Withdrawals, Admin Payouts & Branded PDF Invoices** | Payout APIs, Admin Approval Queue, Branded PDF generator | Request withdrawal with balance locking, Admin review/approve/reject + UTR settlement, branded PDF remittance & subscription GST invoices. | End-to-end withdrawal → debit hold → Admin settle → downloadable PDF verification. |

---

## 19. Risks and Unresolved Business Decisions

1. **Staging Legacy Expert Accounts (High Impact):** `20` of `23` staging `"expert"` accounts lack `public.expert_profiles` rows. *Decision needed:* Should Mode B Partner conversion strictly enforce `expert_profiles.verification_status IN ('verified','approved')` (meaning only `2` staging accounts qualify until profiles are created/backfilled) or also tolerate legacy `expert` test accounts?
2. **Terminated Partner Re-Activation / Re-Designation:** Staging currently holds `PTR_RAHUL_283` (`status = 'terminated'`, missing `'expert'` in `user_roles`). `partners.user_id` is `UNIQUE` and `terminated` is irreversible in `PartnerService`. *Decision needed:* Must `terminated` remain permanent (`1:1` lifetime block), or can a Super Admin re-onboard a terminated partner?
3. **Unified Wallet vs Segregated Partner/Expert Commission Balances:** *Decision needed:* When an `Expert + Partner` earns both Authoring Royalties and Partner Commissions, do both settle into one shared `user_wallets` balance with tagged `wallet_transactions`, or separate withdrawable buckets (with distinct minimum thresholds / TDS rules)?
4. **Partner Commission Cooling-Off / Refund Window & Minimum Payout Threshold:** `financial_policy_registry` is empty (`0` rows). *Decision needed:* Exact hold days (`pending` → `available`), refund reversal policy (`partner_commission_reversals`), minimum payout amount (e.g., ₹500 / ₹1,000), and TDS % deduction rules for INR payouts.
5. **Mode A Initial Login & Welcome Flow:** Mode A creates a passwordless Partner (`registration_method = 'admin_created'`). Confirm whether Email OTP login works immediately out-of-the-box without hitting onboarding screens (requiring `onboarding_completed = true`).
6. **BoardUI Licensing & UI Library Standardization:** Without a BoardUI Pro license, advanced chart blocks (`earnings-chart-card`, `funnel-chart-card`, etc.) are unavailable. *Decision needed:* Either procure a BoardUI Pro license or standardize new Partner charts/tables on existing `shadcn` + `lucide-react` + `apexcharts` (+ selectively adapted free BoardUI blocks) to avoid dual icon/ARIA dependency overhead.

---

### Items Explicitly Marked `NOT VERIFIED` in This Read-Only Audit

- `frontend/app/partner/help/page.tsx` and whether `SidebarFooter.tsx` help routes exist for `"partner"` (`NOT VERIFIED`).
- Exact Playwright / runtime end-to-end execution of `POST /api/payments/verify` → `PaymentAttributionService` → `ReferralController` attribution chain in live staging (`NOT VERIFIED` — zero attribution writes executed due to strictly read-only audit scope).
- Exact GST rate, HSN/SAC codes, and legal billing entity details required for branded subscription and payout PDF invoices (`NOT VERIFIED` — pending business specification).
