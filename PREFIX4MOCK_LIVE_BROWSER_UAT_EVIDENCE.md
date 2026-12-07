# PREFIX4MOCK — LIVE BROWSER UAT EVIDENCE

**Execution Date:** 2026-12-07T15:21Z (`20:51 IST`)  
**Workspace Build Tested:** `next build` (`Exit 0`, `161/161` routes) served on `http://localhost:3110` + Express `src/server.ts` on `http://localhost:4110`

---

## 1. Chrome Environment & Isolated Profile Investigation

1. **System Chrome & Remote Debugging Check:** `/Applications/Google Chrome.app` is installed, while `/Users/apple/Library/Application Support/Google/Chrome/DevToolsActivePort` does not exist (`No such file or directory`). Chrome DevTools MCP (`mcp_chrome_devtools_list_pages`) returned `BLOCKED` (`Could not connect to Chrome`). User's personal Chrome profile was left completely untouched.
2. **Isolated Test Browser Established:** Used installed Playwright Chromium (`/Users/apple/Library/Caches/ms-playwright/chromium-1254`) with isolated persistent profile `/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/playwright-isolated-profile` running in `BypassSandbox: true` via scratch runner `run_isolated_browser_uat.mjs`. Zero staging database mutations performed.

---

## 2. Live Browser Checks Executed (`PASS` vs Observed Defect)

### A. Responsive Landing & Auth Entry (`/?auth=required`)
| Viewport | Dimensions | Status | Observed Metrics | Screenshot Artifact |
|---|---|---|---|---|
| Desktop | `1440 x 900` | **PASS** | `scrollWidth: 1440`, `hasEmailInput: true`, `hasAuthModalOrButton: true`, `pageErrors: []`, `http5xx: []` | [uat_home_desktop.png](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/screenshots/uat_home_desktop.png) |
| Tablet | `768 x 1024` | **PASS** | `scrollWidth: 768`, `hasEmailInput: true`, `hasAuthModalOrButton: true`, `pageErrors: []`, `http5xx: []` | [uat_home_tablet.png](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/screenshots/uat_home_tablet.png) |
| Mobile | `390 x 844` | **FAIL (Responsive Overflow on Landing)** | `scrollWidth: 520 > innerWidth: 390` on public `/?auth=required` (`pageErrors: []`, `http5xx: []`). Visual inspection of [uat_home_mobile.png](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/screenshots/uat_home_mobile.png) confirms zero 500s, while off-fold horizontal overflow (`520px`) exists in public landing CSS. | [uat_home_mobile.png](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/screenshots/uat_home_mobile.png) |

*(Note: Testing `/login` directly confirmed `/login` is not a Next.js App Router route — it renders the custom 404 screen cleanly; auth redirects target `/?auth=required`.)*

### B. Unauthenticated Protected Route Redirects (**13/13 PASS**)
All 13 navigated protected routes returned HTTP `200` on shell load and immediately redirected to `http://localhost:3110/?auth=required` without rendering protected workspace DOM or throwing console errors:
- `/admin/dashboard`, `/admin/more`, `/admin/content`, `/admin/wallet`, `/admin/system`, `/admin/coupons`, `/admin/partners`, `/admin/financial-operations`, `/admin/partners/kyc`
- `/student/wallet`, `/aspirant/wallet`, `/expert/wallet`, `/partner`
- Captured post-redirect screenshot: [uat_protected_redirect.png](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/screenshots/uat_protected_redirect.png)

### C. Browser Fetch Security & Public Catalog Check (**PASS**)
- **8/8 Protected Endpoints Unauthenticated (`401`):** `/api/wallet/my`, `/api/wallet/statement`, `/api/wallet/quota`, `/api/wallet/events`, `/api/admin/wallet/list`, `/api/admin/content/schools`, `/api/admin/coupons`, `/api/admin/financial-operations/overview` all returned `status: 401`, `success: false`.
- **Public Read-Only Subscription Endpoints (`200`):** `/api/subscription/catalog` returned `200` (`catalogSuccess: true`, `plansCount: 1`); `/api/subscription/coupons/public` returned `200`.

---

## 3. Authenticated 7-Role Interactive Journeys (`BLOCKED`)

| Role | Journey Scope (Wallet, Schools, More Nav, Coupons, Subscriptions, Partner, FinOps) | Result | Exact Blocker |
|---|---|---|---|
| **SuperAdmin** (`super_admin`) | Hide header wallet, exclude personal wallet/self-credit, Schools CRUD, `/admin/more` & `/admin/system`, FinOps | **BLOCKED** | Authentication relies strictly on live Email OTP (`AuthController.sendEmailOtp`) or interactive Google OAuth; no OTP inbox access and staging `user_sessions` writes/session spoofing are forbidden. |
| **Generic Admin** (`admin`) | Hide header wallet, deny `/admin/financial-operations` & `/admin/partners/kyc`, active More sub-nav, Schools & Coupons | **BLOCKED** | Same interactive OTP / OAuth login prerequisite. |
| **Student** | Header wallet widget, `/student/wallet` realtime balance & statement, coupon checkout UI | **BLOCKED** | Same interactive OTP / OAuth login prerequisite. |
| **Aspirant** | Header wallet widget, `/aspirant/wallet` realtime balance & statement | **BLOCKED** | Same interactive OTP / OAuth login prerequisite. |
| **Expert** | Header wallet + pending hold, `/expert/wallet` monthly quota progress (`403` blocked for admins), rewards | **BLOCKED** | Same interactive OTP / OAuth login prerequisite. |
| **Partner-Only (Mode A)** | `/partner?tab=*` without user wallet widget (`POL-019`/`POL-025`) | **BLOCKED** | Same interactive OTP / OAuth login prerequisite (plus P13 removed active staging Partner designation). |
| **Expert + Partner (Mode B)** | Workspace switcher, separated `/expert/wallet` vs `/partner?tab=earnings` | **BLOCKED** | Same interactive OTP / OAuth login prerequisite. |

*(Automated API/SSR/contract coverage for every one of these role constraints is verified in `deep-internal-integration-audit.test.ts` `11/11` and `deep-internal-integration-ui.test.tsx` `7/7`, clearly classified as non-browser evidence.)*
