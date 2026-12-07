# PHASE P3 — PARTNER CREATION & DESIGNATION WORKFLOW REPORT

**Project:** Prefix4Mock — Partner & Expert Unified Ecosystem  
**Phase:** `P3` — Partner Creation (Mode A) & Verified Expert Designation (Mode B)  
**Verdict:** **PARTIAL** *(All Mode A / Mode B backend, auth/session, SSR middleware, and Admin UI changes plus TypeScript, ESLint, and 186 mocked/simulated-transaction test assertions pass with zero failures; live staging PostgreSQL integration and live browser E2E execution were not performed because network access to staging Supabase is unavailable inside the execution sandbox.)*

---

## 1. Original Audit Finding vs Current Source

Comparing `PARTNER_EXPERT_UNIFIED_DASHBOARD_DEEP_AUDIT_REPORT.md` against the actual repository source at Phase P3 start:

1. **Confirmed Gaps Still Present at P3 Entry:**
   - `PartnerService.searchEligibleUsers` (`backend/src/services/partner.service.ts`) did not restrict to `'expert'`, ignored `users.account_status`, `users.onboarding_completed`, and `expert_profiles.verification_status`, and lacked `GROUP BY` deduplication for multi-role users.
   - `PartnerService.designatePartner` only verified `public.users` existence and `public.partners` absence—zero Expert role or credential verification enforcement, and no `FOR UPDATE` user locking.
   - Mode A (`create_user` new passwordless Partner creation) did not exist in `AdminPartnerController` / `PartnerService` / `DesignatePartnerModal.tsx`.
   - `frontend/lib/supabase/middleware.ts` still omitted `"/partner"` from `protectedPrefixes` and omitted `isPartner` / `defaultDashboard` in `resolveAccountAccess(...)`; `frontend/lib/auth/dashboardRoute.ts` still returned `null` for `"partner"`; `Hero.tsx` and `Navbar.tsx` still read `roles[0].role_code` instead of `defaultDashboard`.
2. **Critical Source Corrections Discovered Beyond the P1 Audit Report:**
   - **Enum Schema Trap Prevented:** `backend/prisma/schema.prisma` defines `verification_status_enum` as `pending | verified | rejected | not_started | in_progress | submitted | under_review`. **`'approved'` does NOT exist in `verification_status_enum`** (unlike `account_status_enum`, which has `'active'` and `'approved'`). Any SQL query testing `ep.verification_status IN ('verified', 'approved')` as originally written in the P1 audit report fails at PostgreSQL runtime (`22P02 invalid input value for enum`). P3 queries strictly compare `ep.verification_status = 'verified'`.
   - **Mode A Session Auth Blocker Discovered:** While P1 recommended creating Mode A Partner-Only users with zero rows in `public.user_roles` (and `AuthController.getMe` already computes `defaultDashboard = "partner"` cleanly for that state), **`SessionService.verifySessionToken` (`backend/src/services/session.service.ts`) explicitly rejected ANY user with `user_roles.length === 0` (`return null` -> HTTP `401`)**, and `link_or_create_email_user` falls back to `out_role = 'student'`. Leaving this unfixed would lock every Mode A Partner out of signing in or grant `/api/student/*` API access. Fixed cleanly in `SessionService.verifySessionToken` (`isPartnerOnly = true` when `partners_user` exists), `requireRole` (denies `isPartnerOnly`), and `resolveAuthDashboardContext`.
   - **`user_profiles.display_name` Length Constraint:** `partners.display_name` is `VARCHAR(150)` whereas `user_profiles.display_name` is `VARCHAR(100)`. Mode A truncates/bounds `user_profiles.display_name`, `first_name`, and `last_name` safely to 100 chars while preserving the 150-char limit on `partners.display_name`.

---

## 2. Current-State Gap Matrix (Pre-P3 -> Post-P3)

| Capability | Pre-P3 Source State | Post-P3 State |
|---|---|---|
| **Mode A: New Partner User + Partner Row** | `MISSING` | `IMPLEMENTED` (`POST /api/admin/partners` with `mode: "create_user"`, atomic SQL TX, zero base `user_roles`, `admin_created`, passwordless, audit log in TX) |
| **Mode B: Verified Expert Search** | Unfiltered (`user_roles` duplicates, non-Experts returned) | `IMPLEMENTED` (strictly `'expert'` role, `GROUP BY` deduplicated, eligibility & verification badges + `ineligibility_reason`, `eligibleOnly` filter) |
| **Mode B: Designation Eligibility Guard** | Only checked user exists & not already partner | `IMPLEMENTED` (locks user `FOR UPDATE`, verifies `'expert'`, `!admin`, `account_status IN ('active','approved')`, `onboarding_completed = true`, `expert_profiles` exists, `verification_status = 'verified'`, no prior/terminated partner) |
| **Tampering & Privilege Isolation** | No schema rejecting extra client fields | `IMPLEMENTED` (`admin-partner.schema.ts` rejects `role`, `roles`, `status`, `accountStatus`, `verificationStatus`, `isAdmin`, `partnerId`, `createdBy`, `payoutCapabilities` with HTTP `400`) |
| **Mode A Auth & `/partner` SSR Guard** | `verifySessionToken` returned `null` for `user_roles=[]`; `middleware.ts` redirected active Partners away from `/partner` | `IMPLEMENTED` (`isPartnerOnly` session support without opening student/expert routes; `/partner` in `protectedPrefixes`; live `/api/auth/me` verification in `middleware.ts`; `dashboardRoute.ts` + `Hero`/`Navbar` updated) |
| **Admin UI Dual-Mode Modal** | Mode B search without Expert filter; no Mode A; no confirm step; no result banner | `IMPLEMENTED` (`DesignatePartnerModal.tsx` with Mode A & Mode B tabs, status/partner badges, disabled duplicates, review/confirm step, resulting `partner_code` & `status` card, list refresh) |

---

## 3. Mode A Implementation (`mode: "create_user"`)

Implemented in `AdminPartnerController.createPartner` (`backend/src/controllers/admin-partner.controller.ts`), `AdminCreatePartnerModeASchema` (`backend/src/validators/admin-partner.schema.ts`), and `PartnerService.createPartnerUser` (`backend/src/services/partner.service.ts`):

- **Collected Fields:** Required `displayName`, `contactEmail`, `partnerCode`, `sharePercentage`; optional `firstName`, `lastName`, `contactPhone`, `notes`. Passwordless architecture aligns with Migration `0043` (`password_hash` dropped; login via Email OTP / Google OAuth) and reuses the `AdminUsersService.createUser` column conventions (`account_status = 'active'`, `email_verified_at = NOW()`, `onboarding_completed = true`, `onboarding_step = 'completed'`, `registration_method = 'admin_created'`).
- **Uniqueness & Security Checks:** Acquires `pg_advisory_xact_lock(hashtext(contactEmail))`, checks normalized `LOWER(email)` uniqueness (`409`), `phone` uniqueness when supplied (`409`), normalized uppercase `partner_code` uniqueness (`409`), and maps PostgreSQL `23505` constraint collisions (`users_email_key`, `users_phone_key`, `uq_partners_partner_code`, `uq_partners_user_id`) to `409 Conflict`.
- **Zero Base Role Escalation:** Creates `public.users`, `public.user_profiles`, and `public.partners` (`status = 'active'`, `created_by = adminUserId`) with **zero rows inserted into `public.user_roles`**.
- **Atomic Rollback Guarantee:** Inserts `PARTNER_USER_CREATED` into `public.audit_logs` inside the **same `BEGIN ... COMMIT` transaction**; any partner or audit insert error triggers `ROLLBACK` so partial orphan users are never committed.

---

## 4. Mode B Implementation (`mode: "link_expert"` / Default)

Implemented in `AdminPartnerController.searchEligibleUsers`, `AdminPartnerController.createPartner`, `AdminDesignatePartnerModeBSchema`, `PartnerService.searchEligibleUsers`, and `PartnerService.designatePartner`:

- **Search (`GET /api/admin/partners/eligible-users`):** Rejects non-expert `?role=` values (`400`), aggregates distinct user rows (`GROUP BY` + `ARRAY_AGG(DISTINCT LOWER(r.code))`), sorts eligible verified Experts first, computes `eligible` and `ineligibility_reason` using `PartnerService.evaluateExpertEligibility`, and supports `?eligibleOnly=true`.
- **Designation (`POST /api/admin/partners`):** Preserves existing Expert roles/workspaces, sets `status = 'active'` server-side, records `PARTNER_CREATED` (`mode: "link_expert"`) inside the DB transaction, and leaves financial payout permissions/ledgers untouched.

---

## 5. Server-Side Eligibility Enforcement Rules (`PartnerService.evaluateExpertEligibility`)

Executed authoritatively inside the Mode B `FOR UPDATE` DB transaction (never trusting frontend filters):

1. **User Exists:** Missing UUID in `public.users` -> `404 PARTNER_NOT_FOUND`.
2. **Existing / Terminated Partner Check:** Any row in `public.partners` (`uq_partners_user_id`) -> `409 PARTNER_CONFLICT`; `'terminated'` returns explicit terminal-designation conflict.
3. **Account Status (`account_status_enum`):** Must be `'active'` or `'approved'` -> else `403 PARTNER_ELIGIBILITY_DENIED`.
4. **Role Constraints:** Must NOT hold `'admin'` (`403`) and MUST hold `'expert'` (`403`).
5. **Onboarding:** `users.onboarding_completed === true` -> else `400 PARTNER_VALIDATION_ERROR`.
6. **Expert Profile & Verification (`verification_status_enum`):**
   - Missing `public.expert_profiles` row -> `400 PARTNER_VALIDATION_ERROR`.
   - `verification_status === 'rejected'` -> `403 PARTNER_ELIGIBILITY_DENIED`.
   - Anything other than `'verified'` (`pending`, `not_started`, `in_progress`, `submitted`, `under_review`) -> `409 PARTNER_CONFLICT`.
7. **Tampering Protection:** Client payloads supplying `id`, `partnerId`, `role`, `roles`, `status`, `accountStatus`, `verificationStatus`, `isAdmin`, `isPartner`, `createdBy`, `payoutCapabilities`, or `onboardingCompleted` fail closed with `400`.

---

## 6. Transaction & Concurrency Safety

- Both Mode A (`createPartnerUser`) and Mode B (`designatePartner`) execute inside explicit `BEGIN ... COMMIT` transactions with `ROLLBACK` on any failure.
- Mode A locks normalized email hash via `pg_advisory_xact_lock(hashtext($1))` plus `FOR UPDATE` uniqueness checks across email, phone, and `partner_code`.
- Mode B locks the target `public.users` row (`FOR UPDATE`), `public.partners WHERE user_id = $1 FOR UPDATE`, and `UPPER(partner_code) FOR UPDATE`.
- Concurrent race conditions hitting DB unique constraints (`23505` on `users_email_key`, `users_phone_key`, `uq_partners_user_id`, `uq_partners_partner_code`) trigger rollback and deterministic `409 Conflict` mapping.
- **No Database Migration Needed:** Existing `0063` `uq_partners_user_id`, `uq_partners_partner_code`, `chk_partner_status`, `chk_share_percentage_range` and `public.users` unique constraints enforce uniqueness at the database layer; no schema changes or migrations were created.

---

## 7. Admin UI Changes

- **`frontend/components/admin/partners/DesignatePartnerModal.tsx`:**
  - Dual workflow switcher: **Mode B: Select Eligible Expert** and **Mode A: Create New Partner**.
  - Mode B search (`role=expert`), `"Eligible verified only"` filter toggle, verification badges (`Expert Verified`, `Pending Verif`, `Rejected`, `No Expert Profile`), existing Partner status/code badges (including `terminated`), disabled selection with explicit `ineligibility_reason` for non-eligible rows, auto-fill of `displayName`, locked read-only `contactEmail`, `contactPhone`, and `partnerCode` generator.
  - Inline validation, loading, empty, search error/retry, and `409 Conflict` banners (including quick switch prompt from Mode A email conflict to Mode B search).
  - Mandatory **Review & Confirm** summary step prior to final `POST /api/admin/partners`.
  - **Success Result Card** displaying the server-returned **`partner_code`** and **`status`** (`active`) while invoking `onSuccess()` to refresh `PartnerManagementClient`.
- **`frontend/components/admin/partners/PartnerManagementClient.tsx`:** Updated action trigger label to `"Create / Designate Partner"`.

---

## 8. Authentication & Dashboard Integration

- **`backend/src/types/index.ts` & `backend/src/services/session.service.ts`:** Preserved `UserRole = "student" | "aspirant" | "expert" | "admin"` untouched (`partner-service-phase2` invariant intact). Updated `SessionService.verifySessionToken` to query `partners_user` alongside `user_roles`; when `userRoles.length === 0`, Mode A Partner users (`partners_user` present) authenticate with `isPartnerOnly: true`, while non-Partner roleless accounts still fail closed (`return null`).
- **`backend/src/middleware/role.middleware.ts`:** Blocks `req.user.isPartnerOnly` with `403` on all `requireRole([...])` routes so Mode A Partners cannot access Student, Aspirant, Expert, or Admin APIs.
- **`backend/src/controllers/auth.controller.ts`:** Added `resolveAuthDashboardContext(...)` and top-level `partnerId` & `partnerCode` fields in `/api/auth/me` (and `/api/auth/session`). Mode A Partner-Only resolves `activeRole = "partner"`, `defaultDashboard = "partner"`, `availableDashboards = ["partner"]` (when active). Mode B Expert + Partner preserves `defaultDashboard = "expert"`, `availableDashboards = ["expert", "partner"]`.
- **`frontend/lib/auth/dashboardRoute.ts`, `frontend/lib/auth/accessDecision.ts`, `frontend/lib/supabase/middleware.ts`, `frontend/components/landing/Hero.tsx`, `frontend/components/landing/Navbar.tsx`:**
  - Added `case "partner": return "/partner";`.
  - Added `"/partner"` to `protectedPrefixes` in `middleware.ts` and live `/api/auth/me` `isPartner` / `defaultDashboard` verification on `/partner` requests so active Partners are no longer redirected away while non-partners & paused/suspended/terminated Partners remain blocked.
  - Updated `Hero.tsx` and `Navbar.tsx` to route via `defaultDashboard` and render `"Partner"` label cleanly.

---

## 9. Exact Files Created & Modified

### Created
- `backend/src/validators/admin-partner.schema.ts`
- `backend/src/tests/admin-partner-creation-designation-p3.test.ts`
- `frontend/tests/admin-partner-designation-ui-p3.test.tsx`
- `PHASE_P3_PARTNER_CREATION_AND_DESIGNATION_REPORT.md`

### Modified
- `backend/src/services/partner.service.ts`
- `backend/src/controllers/admin-partner.controller.ts`
- `backend/src/controllers/auth.controller.ts`
- `backend/src/services/session.service.ts`
- `backend/src/middleware/role.middleware.ts`
- `backend/src/types/index.ts`
- `frontend/components/admin/partners/DesignatePartnerModal.tsx`
- `frontend/components/admin/partners/PartnerManagementClient.tsx`
- `frontend/lib/auth/dashboardRoute.ts`
- `frontend/lib/auth/accessDecision.ts`
- `frontend/lib/supabase/middleware.ts`
- `frontend/components/landing/Hero.tsx`
- `frontend/components/landing/Navbar.tsx`

---

## 10. Exact Test Commands & Results

All commands listed below were run **after the final source & test edits** (`exit code 0` on all listed commands):

| Check / Suite | Exact Command | Result | Classification |
|---|---|---|---|
| Backend TypeScript | `cd backend && npx tsc --noEmit -p tsconfig.json` | **PASSED (0 errors)** | Static Type Check |
| **Phase P3 Backend Suite** | `cd backend && npx tsx src/tests/admin-partner-creation-designation-p3.test.ts` | **14 PASSED, 0 FAILED** | Simulated SQL TX / Mocked DB & Unit/Auth Tests |
| Phase 2 Partner Core Regression | `cd backend && npx tsx src/tests/partner-service-phase2.test.ts` | **37 PASSED, 0 FAILED** | Mocked Store Unit Tests |
| Phase 3 Partner Security Regression | `cd backend && npx tsx src/tests/partner-security-phase3.test.ts` | **19 PASSED, 0 FAILED** | Mocked Middleware / Auth Context Tests |
| Phase 4 Partner UI & Routing Regression | `cd backend && npx tsx src/tests/partner-ui-routing-phase4.test.ts` | **24 PASSED, 0 FAILED** | Mocked Controller & `resolveAccountAccess` Tests |
| KYC & Payout Regression Suites (`p2c4b2e`, `p2c4b2d`, `p2c4b2c`, `p2c4b2b`, `p2c4b1`, `p2c4a1`, `p2c4a2`, `p2c2b`) | `cd backend && npx tsx src/tests/admin-partner-kyc-rbac-p2c4b2e.test.ts && ... && npx tsx src/tests/partner-payout-foundation-p2c2b.test.ts` | **84 PASSED, 0 FAILED** *(11 + 8 + 14 + 7 + 8 + 13 + 15 + 8)* | Mocked DB/Express & Isolated Unit Tests |
| Frontend TypeScript | `cd frontend && ./node_modules/.bin/tsc --noEmit` | **PASSED (0 errors)** | Static Type Check |
| **Phase P3 Frontend UI & Routing Tests** | `cd frontend && ../backend/node_modules/.bin/tsx tests/admin-partner-designation-ui-p3.test.tsx` | **3 PASSED, 0 FAILED** | Mocked React SSR Markup & Source/Guard Tests |
| P2C.4B.3 KYC UI Regression | `cd frontend && ../backend/node_modules/.bin/tsx tests/admin-partner-kyc-ui-p2c4b3.test.tsx` | **5 PASSED, 0 FAILED** | Mocked React SSR / Contract Tests |
| Frontend ESLint (8 P3 files) | `cd frontend && npx eslint components/admin/partners/DesignatePartnerModal.tsx components/admin/partners/PartnerManagementClient.tsx lib/auth/dashboardRoute.ts lib/auth/accessDecision.ts lib/supabase/middleware.ts components/landing/Hero.tsx components/landing/Navbar.tsx tests/admin-partner-designation-ui-p3.test.tsx` | **PASSED (0 errors, 16 warnings)** | Static Lint Check |

*(Note: Pre-existing `backend/src/tests/partner-dashboard-phase5.test.ts` ran during initial P3 baseline audit at 19 passed / 1 failed on an unrelated `PartnerReferralsTab.tsx` `?ref=` static assertion predating P3 and was not modified.)*

---

## 11. Mocked vs Real Integration Evidence

- **Simulated-SQL / Mocked Coverage (Verified):** All Mode A transactional inserts, audit-failure rollback, `23505` concurrency conflict mapping, Mode B `FOR UPDATE` locking + 9-case eligibility rejection matrix, SQL enum safety (`verification_status = 'verified'`), `SessionService.verifySessionToken` (`isPartnerOnly`), `verifyAdminAuthorization` fail-closed DB failure/non-admin blocking, SSR `DesignatePartnerModal` markup, and `resolveAccountAccess` routing ran and passed (`186` test assertions total across P3 + regressions, `0` failures).
- **Database-Backed / Live Staging / Browser E2E Coverage (NOT Executed):** Connecting to staging PostgreSQL (`db.oeqhtwianluoghquplkl.supabase.co`) inside this offline sandbox returned `ENOTFOUND` during read-only inspection. Therefore, live staging DB execution, Email OTP sign-in end-to-end as a newly created Mode A Partner in a real browser, and live Next.js middleware round-trips against `http://localhost:4000` remain **NOT VERIFIED** in this session.

---

## 12. Remaining Business Decisions

1. **Dual `admin` + `expert` Designation Policy:** P3 currently blocks accounts holding `roles.code = 'admin'` from Mode B Partner designation (`403`) to maintain separation between platform administration and referral commissions. Confirm if any Super Admin should ever be permitted dual Partner status.
2. **Legacy Un-Profiled Staging Experts:** As documented in `PARTNER_EXPERT_UNIFIED_DASHBOARD_DEEP_AUDIT_REPORT.md`, test staging contains legacy `expert`-role rows lacking `public.expert_profiles` or `onboarding_completed = true`. Mode B strictly rejects these (`400`/`409`) as required; staging operators should complete/verify their `expert_profiles` before live Mode B QA.
3. **Re-Designation of Terminated Partners:** Terminated partners (`terminated` status, e.g. `PTR_RAHUL_283` in staging) remain permanently blocked (`409`) consistent with `uq_partners_user_id` and `PartnerService.updatePartnerStatus` terminal lifecycle rules unless a future Super Admin reinstatement policy & audit migration is approved.

---

## 13. Known Limitations

1. Because `/api/auth/me` is resolved dynamically in `frontend/lib/supabase/middleware.ts` only for `/partner*` paths or `userRole === "partner"`, direct live staging E2E testing of `GET /partner` -> Express `/api/auth/me` cookie forwarding should be executed once running both servers with staging connectivity.
2. `DesignatePartnerModal.tsx` interactive DOM clicks (typing debounce, checkbox toggle, two-step confirmation click, fetch payload inspection in Chromium) were verified via React SSR static markup and source/backend controller integration tests rather than a live Playwright browser run.
3. Mode A OTP login via `AuthController.verifyEmailOtp` sets JWT `role: out_role` (`'student'` via PostgreSQL `link_or_create_email_user` fallback) while `SessionService.verifySessionToken` + `resolveAuthDashboardContext` isolate the session via `isPartnerOnly = true`. When database connectivity allows, an optional follow-up staging test should exercise a full Email OTP login -> `GET /api/auth/me` -> `GET /api/partner/profile` round-trip.

---

## 14. Final Verdict

**PARTIAL** — Mode A, Mode B, authoritative Expert eligibility enforcement, transactional rollback & concurrency safety, fail-closed Admin authorization, Partner auth/dashboard integration, and Admin Partner Management UI upgrades are **completely implemented and verified via TypeScript, ESLint, and 186 mocked/simulated-transaction assertions**. Live staging PostgreSQL verification and live browser E2E remain **unverified** due to offline sandbox constraints and must be run before production rollout.
