# PREFIX4MOCK — ROOT CAUSE AND FIX REPORT

**Audit Date:** 2026-12-07

---

## Issue 1: Wallet Management Self-Credit & Admin Beneficiary Exposure (CRITICAL)

### Root Causes
1. **Unrestricted Auto-Creation on `/api/wallet/my`:** `DashboardWalletWidget` rendered in Admin headers (`HeaderActions.tsx` only excluded `partner`), calling `/api/wallet/my` -> `WalletController.getMyWallet` -> `WalletService.getOrCreateWallet`, creating `user_wallets` rows with `role = 'admin'`.
2. **Missing Self-Adjustment & Target Role Checks:** `WalletService.adminAdjustWallet`, `WalletService.setWalletFreezeStatus`, `WalletService.executeTransaction`, and `AdminWalletController.adjustWallet` lacked checks blocking `adminId === targetUserId` or rejecting target users listed in `admin_profiles` / `user_roles` (`admin`, `super_admin`, `superadmin`) or `partner`-only accounts.
3. **Admin Directory & UI Exposure:** `WalletService.adminListWallets` included `role = 'admin'` rows; `AdminWalletView.tsx` fetched `fetchMyWalletData()`, rendered `"Admin Available Balance"` / `"My Admin Ledger Statement"`, offered `<option value="admin">Administrators</option>`, and lacked a stable client-supplied `idempotencyKey`.
4. **Missing Realtime Push Sync:** Beneficiary views (`DashboardWalletWidget`, `StudentWalletView`, `AspirantWalletView`, `ExpertWalletView`) lacked authenticated real-time push synchronization across sessions, and `backend-proxy.ts` buffered non-JSON responses with `await res.arrayBuffer()`, incompatible with SSE streams.

### Fixes Implemented
- **[backend/src/services/wallet.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/wallet.service.ts):** Added `WalletAuthorizationError`, `assertBeneficiaryEligible()`, `isAdminOperator()`, `getExcludedAdminUserIds()`, self-credit blocking (`403 SELF_WALLET_ADJUSTMENT_FORBIDDEN`), authoritative DB role isolation in `getOrCreateWallet`, `executeTransaction`, `adminAdjustWallet`, `setWalletFreezeStatus`, and `adminListWallets`, deterministic client `idempotencyKey` support, and `WalletService.onWalletUpdated` event emission.
- **[backend/src/controllers/wallet.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/wallet.controller.ts) & [backend/src/routes/wallet.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/wallet.routes.ts):** Blocked admin/super_admin roles with `403 ADMIN_WALLET_FORBIDDEN` on `/my`, `/statement`, and added authenticated user-scoped SSE stream `GET /api/wallet/events`.
- **[backend/src/controllers/admin-wallet.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin-wallet.controller.ts):** Enforced self-adjustment block (`403`), excluded `?role=admin` (`400 ADMIN_WALLET_ROLE_EXCLUDED`), forwarded `search` and `idempotency-key`.
- **[frontend/lib/backend-proxy.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/backend-proxy.ts):** Passed `res.body` directly for `text/event-stream` responses.
- **[frontend/components/dashboard/header/HeaderActions.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/header/HeaderActions.tsx) & [DashboardWalletWidget.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/header/DashboardWalletWidget.tsx):** Excluded Admin, SuperAdmin, and Partner headers while preserving P4 Partner header invariants.
- **[frontend/components/admin/wallet/AdminWalletView.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/wallet/AdminWalletView.tsx):** Removed Admin self-wallet cards/statement and `"admin"` filter option; added email search, defensive self/admin filtering, per-submission `idempotencyKey`, and `emitWalletSyncBroadcast`.
- **[frontend/lib/hooks/useWalletRealtime.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/hooks/useWalletRealtime.ts), [StudentWalletView.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/student/wallet/StudentWalletView.tsx), [AspirantWalletView.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/aspirant/wallet/AspirantWalletView.tsx), [ExpertWalletView.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/expert/wallet/ExpertWalletView.tsx):** Wired multi-layer realtime sync (SSE + Supabase Realtime `user_id` filter + `BroadcastChannel` + visibility/focus/online reconnect) with strict unmount cleanup.

---

## Issue 2: School Management Database Fetch Failure

### Root Causes
1. `ContentManagementClient.tsx` checked `json.status === "success"` in 5 places (`fetchMetadata`, `fetchBlocks`, `fetchSchools`, submit handler, `toggleSchoolStatus`), while backend `sendSuccess()` returns `{ success: true, data }`.
2. `ContentManagementClient.tsx` sent `PATCH` to `/api/admin/content/schools/${id}`, causing HTTP 405 because `[id]/route.ts` only exported `GET`/`PUT` and `admin.routes.ts` only mounted `PUT`.
3. `AdminController.getSchools` dropped `category`, `pin_code`, `sortBy`, and `sortOrder`; `SchoolService.getSchoolsList` omitted `pin_code` from `search` `OR` and `allowedSortFields`.
4. `SchoolService.getDistinctMetadata` & `getDistinctBlocks` fetched all `73,377` rows into Node memory instead of `SELECT DISTINCT`.

### Fixes Implemented
- **[frontend/components/admin/content/ContentManagementClient.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/content/ContentManagementClient.tsx):** Updated all 5 response handlers to accept `res.ok && (json.success || json.status === "success")` and switched update mutations to `PUT`.
- **[frontend/app/api/admin/content/schools/[id]/route.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/api/admin/content/schools/%5Bid%5D/route.ts) & [backend/src/routes/admin.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin.routes.ts):** Added `PATCH` handlers alongside `PUT` for full backward compatibility.
- **[backend/src/controllers/admin.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin.controller.ts) & [backend/src/services/school.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/school.service.ts):** Forwarded `category`, `pin_code`, `sortBy`, `sortOrder`; added `pin_code` to search `OR` and expanded `allowedSortFields`; replaced full-table scans with `prisma.schools.findMany({ distinct: [...] })`.

---

## Issue 3: Admin Sidebar / More Navigation Disappearance & Broken Sub-Routes

### Root Causes
1. Clicking `System Settings` (`/admin/system`) hit HTTP 404 because no `frontend/app/admin/system/page.tsx` existed.
2. `isDashboardNavItemActive` only matched `/admin/more`, causing `More` and the entire sidebar to lose active context whenever an Admin navigated to `/admin/coupons`, `/admin/content`, `/admin/wallet`, `/admin/partners`, `/admin/roadmaps`, `/admin/subscriptions`, `/admin/taxonomy`, or `/admin/drivers`.
3. Desktop `SidebarNavigation.tsx` and mobile `DashboardShell.tsx` drawer lacked contextual sub-navigation under active `More`, mobile drawer links did not close on click, and `Breadcrumb.tsx` lacked `wallet`, `partners`, `roadmaps`, `taxonomy`, `financial-operations`, `?tab=` crumbs, and an internal `<Suspense>` boundary.

### Fixes Implemented
- **[frontend/components/dashboard/navigationConfig.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/navigationConfig.ts):** Added `ADMIN_MORE_SUBROUTE_PREFIXES` matching in `isDashboardNavItemActive` and exported `ADMIN_MORE_SUBNAV_ITEMS` (explicitly excluding `Financial Ops` & `Partner KYC` per P13 Gate 3).
- **[frontend/components/dashboard/sidebar/SidebarNavigation.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/sidebar/SidebarNavigation.tsx) & [DashboardShell.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/layout/DashboardShell.tsx):** Rendered contextual `More` sub-navigation in both desktop expanded sidebar and mobile drawer, and closed mobile drawer on navigation clicks.
- **[frontend/components/dashboard/header/Breadcrumb.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/header/Breadcrumb.tsx):** Added all `ADMIN_MORE_SUBROUTES`, `?tab=` query label support, and built-in `<React.Suspense>`.
- **[frontend/app/admin/system/page.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/admin/system/page.tsx) & [AdminSystemSettingsClient.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/system/AdminSystemSettingsClient.tsx):** Created real diagnostics and configuration hub at `/admin/system`.

---

## Issue 4: Coupon Portal Filter Disconnect

### Root Cause
`CouponManagementClient.tsx` maintained `filterPortal` state (`STUDENT` / `ASPIRANT` / `EXPERT`) and UI select control without passing `portal_role` to `GET /api/admin/coupons`, while `AdminController.getCoupons` and `CouponService.getCouponsList` lacked `portal_role` filtering.

### Fix Implemented
- Wired `portal_role` from **[CouponManagementClient.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/coupons/CouponManagementClient.tsx)** -> **[AdminController.getCoupons](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin.controller.ts#L711)** -> **[CouponService.getCouponsList](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/coupon.service.ts#L406)** (`coupon_portal_mapping` case-insensitive filter).
