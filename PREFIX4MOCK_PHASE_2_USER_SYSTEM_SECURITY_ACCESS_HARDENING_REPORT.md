# PREFIX4MOCK — PHASE 2
# USER SYSTEM SECURITY, ROLE ACCESS CONTROL & ACCOUNT STATE HARDENING REPORT

**Audit Date:** November 24, 2026  
**Auditor Roles:** Senior Application Security Engineer, Backend Security Architect, API Authorization Specialist, PostgreSQL Security Auditor  
**Phase Status:** **PASS** (100% of Scoped Objectives Verified)  
**Test Suite Coverage:** 49 / 49 Scoped Phase 2 Security Test Cases Passed (100%)  
**Regression Status:** Phase 1 Verification 30 / 30 Passed (Zero Regressions)  
**TypeScript Status:** Backend `tsc --noEmit` Passed (0 errors); Frontend `tsc --noEmit` Passed (0 errors)  
**Deferred Phases Maintained:** Phase 23 & Phase 24 explicitly deferred; Phase 3 Subscription / Minor Consent / Paywall untouched.  
**Financial Invariant:** `masterPolicyApproved = false`, `commissionActivation = false`, `liability = ₹0.00 / 0n paise`.

---

## 1. EXECUTIVE SECURITY SUMMARY

Phase 2 focused on conducting a comprehensive, evidence-based security audit and hardening of the **Prefix4Mock User System, Authentication Middleware, Role-Based Access Control (RBAC), Account Status State Machine, and Resource Ownership Enforcement**.

The audit uncovered critical access-control vulnerabilities and architectural gaps in the existing codebase:
1. **Critical Refresh Token Renewal Leak:** When an access token expired, `performRotateRefreshToken()` in `session.service.ts` failed to validate the returned account status (`result.out_account_status`). As a result, suspended, blocked, rejected, and deleted accounts could transparently renew session access tokens indefinitely.
2. **Missing Deleted Account Check:** `SessionService.verifySessionToken()` checked for `"suspended"`, `"blocked"`, and `"rejected"` accounts, but omitted `"deleted"` accounts, allowing soft-deleted users with valid JWTs to continue accessing APIs.
3. **Unprotected Question Bank Authoring:** While `question.routes.ts` enforced role checks (`admin`, `expert`), it completely omitted expert verification checks (`isExpertApproved`), allowing unverified, pending, or rejected experts to author, modify, and delete questions in the central question bank.
4. **Missing Onboarding Access Gates:** Protected operational routes in `library.routes.ts`, `roadmap.routes.ts`, `wallet.routes.ts`, `question.routes.ts`, and `media.routes.ts` omitted the `requireOnboardingComplete` gate, allowing incomplete onboarding profiles to query questions, enroll in roadmaps, access wallet balances, and upload media.
5. **Open Mock Configuration Role Tampering:** Public and learner endpoints `/mocks/open/config` and `/mocks/open/taxonomy` in `student.routes.ts` and `aspirant.routes.ts` lacked role restrictions.

All identified vulnerabilities have been remediated with centralized guards, dual-table state synchronization, fail-closed authorization, and zero-disclosure architectural patterns. The hardened system has been validated by a targeted 49-case security test suite (`backend/src/tests/test-phase2-user-system-security.ts`).

---

## 2. AUDIT SCOPE & METHODOLOGY

The Phase 2 audit covered all core authorization layers, routes, middleware, controllers, services, and session lifecycles across the four platform roles: **Admin**, **Expert**, **Student**, and **Aspirant**.

### Audited Codebases & Boundaries
- **Middleware:** `backend/src/middleware/auth.middleware.ts`, `role.middleware.ts`, `admin-auth.middleware.ts`, `onboarding.middleware.ts`, and new `expert-approval.middleware.ts`.
- **Services:** `backend/src/services/session.service.ts`, `admin-users.service.ts`, `question.service.ts`, `library.service.ts`, `mock.service.ts`, `reservation.service.ts`.
- **Controllers:** `backend/src/controllers/auth.controller.ts`, `admin.controller.ts`, `expert.controller.ts`, `student.controller.ts`, `aspirant.controller.ts`, `question.controller.ts`, `library.controller.ts`, `media.controller.ts`, `wallet.controller.ts`, `roadmap.controller.ts`.
- **Routers:** `backend/src/routes/admin.routes.ts`, `expert.routes.ts`, `student.routes.ts`, `aspirant.routes.ts`, `question.routes.ts`, `library.routes.ts`, `media.routes.ts`, `wallet.routes.ts`, `roadmap.routes.ts`, `bucket.routes.ts`.

---

## 3. AUTHENTICATION ENGINE DEEP DIVE

The authentication architecture relies on a hybrid session model:
- **Short-Lived JWT Access Tokens:** 15-minute expiration (`ACCESS_TOKEN_DURATION_MINUTES = 15`), signed with `JWT_SECRET`, containing `sub` (userId), `email`, `role`, `sid` (sessionId), `accountStatus`, and `onboardingCompleted`.
- **High-Entropy Opaque Refresh Tokens:** 32-byte cryptographically secure random hex strings (`crypto.randomBytes(32)`), hashed with SHA-256 for database lookup, stored in `public.user_sessions`.
- **Cookie Transportation:** Stored in `HttpOnly`, `Secure`, `SameSite=Lax` cookies (`app_access_token` and `app_refresh_token`).
- **Distributed Multi-Instance Recovery:** Canonical refresh tokens are AES-256-GCM encrypted prior to storage in `public.user_sessions.session_token_hash`.

---

## 4. SESSION LIFECYCLE & MULTI-DEVICE MANAGEMENT

1. **Session Creation:** Handled atomically in `SessionService.createSession()`. A hardened validation guard prevents creating sessions for accounts with `account_status` in `['suspended', 'blocked', 'rejected', 'deleted']`.
2. **Device Fingerprinting:** Captures IP address, user-agent string, device label, browser name, and operating system for auditable login histories in `user_sessions`.
3. **Session Expiry & Absolute Cap:**
   - Inactivity timeout: 7 days (`REFRESH_TOKEN_DURATION_DAYS = 7`).
   - Absolute session cap: 30 days (`ABSOLUTE_SESSION_DAYS = 30`).
   - Last activity touched asynchronously via Prisma (`last_seen_at = new Date()`).

---

## 5. BULK SESSION REVOCATION & CONCURRENCY CONTROLS

Phase 1 introduced and Phase 2 validated atomic bulk revocation via `DELETE /api/auth/sessions/other`:
- **Atomic Database Execution:** Executes `UPDATE public.user_sessions SET is_revoked = true, revoked_at = NOW(), revocation_reason = 'user_bulk_revoked' WHERE user_id = $1 AND id != $2 AND is_revoked = false`.
- **IDOR Immunity:** Scoped strictly to `req.user.id`. Sessions belonging to other users are completely inaccessible and untouched.
- **Route Registration Order:** `/sessions/other` is registered prior to `/:id` in `auth.routes.ts` to prevent path collision.

---

## 6. ROLE-BASED ACCESS CONTROL (RBAC) ARCHITECTURE

RBAC is enforced hierarchically:
- **Admin:** Master administrative control across users, taxonomies, buckets, financial controls, and system configurations.
- **Expert:** Content authoring, mock drafting, question submission buckets, and library educational uploads.
- **Student:** K-12 academic mock exams, quizzes, classroom taxonomies, learning roadmaps.
- **Aspirant:** Competitive examination mock exams, leaderboards, performance analytics, milestone roadmaps.

Enforced via `requireRole(allowedRoles: UserRole[])`:
- Rejects missing sessions with `401 Unauthorized`.
- Rejects role mismatches with `403 Forbidden` (`"Access denied: insufficient permissions"`).

---

## 7. ADMIN AUTHORIZATION & FAIL-CLOSED GUARDS

The Admin router (`backend/src/routes/admin.routes.ts`) now enforces the centralized `requireAdmin` stack (`[requireAuth, verifyAdminAuthorization]`):
- **Role Verification:** Validates that `req.user.role === 'admin'`.
- **Database Verification:** Validates user existence directly in `public.admin_profiles` or `public.user_roles` joined with `roles.code = 'admin'`.
- **Fail-Closed Policy:** Stale JWT claims without a valid, corresponding database admin record are rejected with `403 Forbidden`.

---

## 8. EXPERT VERIFICATION & APPROVAL SECURITY LIFECYCLE

To address the vulnerability where unapproved experts could author content, a centralized middleware guard `requireExpertApproved` (`backend/src/middleware/expert-approval.middleware.ts`) was implemented:
- **Admins Exempt:** Administrators cleanly bypass expert verification checks.
- **Dual-Table Verification:**
  1. `public.users.account_status` must be `'active'` or `'approved'`.
  2. `public.expert_profiles.verification_status` must be `'approved'` or `'verified'`.
- **Enforcement Scope:** Applied to all content-mutating routes:
  - `question.routes.ts`: `POST /`, `PUT /:id`, `DELETE /:id`.
  - `bucket.routes.ts`: `POST /:id/submit`.
  - `library.routes.ts`: `POST /request-upload`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/submit-review`.
  - `media.routes.ts`: `POST /request-upload`, `POST /finalize`, `DELETE /:id`.
  - `expert.routes.ts`: `POST /mocks`, `POST /mocks/draft`, `PUT /mocks/:id`, `DELETE /mocks/:id`, `POST /mocks/:id/questions/reserve`.

---

## 9. STUDENT & ASPIRANT PROGRAM ISOLATION

Strict boundary separation is enforced between School/Board Students and Competitive Exam Aspirants:
1. **Catalog Query Isolation:** `StudentController.getAvailableMocks()` filters `query.in("target_role", [userRole, "all"])`. Students cannot view Aspirant mocks, and Aspirants cannot view Student mocks.
2. **Registration & Start Session Isolation:** `StudentController.startMock()` and `registerForSession()` verify `if (mock.target_role !== userRole && mock.target_role !== "all") { return sendError(res, "Unauthorized to access this session category", 403); }`.
3. **Open Mock Isolation:** Open Mock endpoints (`/mocks/open/config`, `/mocks/open/taxonomy`) now enforce `requireRole(["student", "aspirant", "admin"])`, rejecting non-learner roles.

---

## 10. ONBOARDING GATEWAY & BYPASS ELIMINATION

The `requireOnboardingComplete` middleware verifies `public.user_profiles.onboarding_completed = true`. Incomplete profiles are rejected with `403 Forbidden`.

### Fixed Gaps in Phase 2
- `question.routes.ts`: Added `questionRouter.use(requireAuth, requireOnboardingComplete)`.
- `library.routes.ts`: Added `libraryRouter.use(requireAuth, requireOnboardingComplete)`.
- `roadmap.routes.ts`: Added `requireOnboardingComplete` on enrollment, widget, and progress endpoints.
- `wallet.routes.ts`: Added `walletRouter.use(requireAuth, requireOnboardingComplete)`.
- `media.routes.ts`: Added `mediaRouter.use(requireAuth, requireOnboardingComplete)`.
- `bucket.routes.ts`: Added `bucketRouter.use(requireAuth, requireOnboardingComplete)`.

---

## 11. ACCOUNT STATUS STATE-MACHINE ENFORCEMENT

The platform supports 7 account states: `pending`, `active`, `approved`, `rejected`, `suspended`, `blocked`, `deleted`.

### Hardened Rules
- `verifySessionToken()`: Returns `null` if user status is `suspended`, `blocked`, `rejected`, or `deleted`.
- `performRotateRefreshToken()`: Returns `{ success: false, error: 'user_blocked' }` if account status is `suspended`, `blocked`, `rejected`, or `deleted`.
- `createSession()`: Throws an error immediately if user account status is blocked.
- `auth.controller.ts`: Rejects OTP verification attempts for suspended, blocked, rejected, or deleted accounts with `403 Forbidden`.

---

## 12. REFRESH TOKEN ROTATION & LEAKAGE REMEDIATION

### Vulnerability Remediation
In `backend/src/services/session.service.ts`:
- Added validation for `result.out_account_status` in `performRotateRefreshToken()` for both standard rotation and grace period replay.
- Added check for `"deleted"` in `verifySessionToken()`.
- Added database existence validation (`if (!userRecord) return null`).

### Zero-Disclosure Grace Period Replay
During concurrent requests (within the 20-second grace window), old refresh tokens replay safely without disclosing new canonical refresh tokens to prevent token harvesting.

---

## 13. MASS ASSIGNMENT & INPUT SANITIZATION AUDIT

- **Profile Updates:** Profile payloads are normalized via explicit schema mappers (`sanitizeInput()`, `trim()`). Fields like `id`, `user_id`, `role`, and `account_status` cannot be modified via profile endpoints.
- **Admin User Updates:** `AdminUsersService.updateUser()` uses an explicit field whitelist, preventing unauthorized elevation of privileges.

---

## 14. SENSITIVE DATA EXPOSURE & ZERO-DISCLOSURE GUARANTEES

- Password hashes, session token secrets, and encryption keys are excluded from API payloads.
- Test session ownership checks return `404 Not Found` rather than `403 Forbidden` to prevent resource enumeration.
- Verification status checks return clean, informative error messages without leaking database structure.

---

## 15. CSRF, CORS & ORIGIN VALIDATION

- All mutating requests (`POST`, `PUT`, `DELETE`, `PATCH`) validate the `Origin` and `Referer` headers against `allowedOrigins` (`config.FRONTEND_URL`, `http://localhost:3000`).
- Cross-origin requests from untrusted origins are rejected with `403 Forbidden`.
- Cookies use `SameSite=Lax` and `HttpOnly` attributes.

---

## 16. IDOR & RESOURCE OWNERSHIP DEEP AUDIT

All major database entities were audited for Insecure Direct Object References (IDOR):
- **Test Sessions:** Verified in `StudentController` (`saveAnswer`, `submitMock`, `heartbeat`, `getSessionDetails`, `getMockHistorySession`). All queries enforce `session.user_id === req.user.id`.
- **Mocks:** Verified in `ExpertController` (`updateMock`, `deleteMock`, `getMockById`). Enforces `mock.created_by === req.user.id` or `req.user.role === 'admin'`.
- **Library Resources:** Verified in `LibraryService` (`updateResource`, `deleteResource`). Enforces `resource.created_by === req.user.id` or admin role.
- **Questions:** Verified in `QuestionService` (`updateQuestion`, `deleteQuestion`). Enforces `question.created_by === req.user.id` or admin role.
- **Media Assets:** Verified in `MediaController` (`deleteMedia`). Enforces `media.created_by === req.user.id` or admin role.
- **User Sessions:** Verified in `SessionService` (`revokeSpecificSession`, `revokeOtherSessions`). Enforces `user_id === req.user.id`.

---

## 17. TEST SESSION SECURE LIFECYCLE (EXAM INTEGRITY)

- Exam start requires verified live status and eligibility check.
- Heartbeat operations monitor candidate presence and enforce time limits.
- Submissions transition sessions to `completed` and lock answers from further mutation.

---

## 18. EXPERT MOCK & BUCKET OWNERSHIP CONTROLS

- Experts can only view, edit, or submit mocks and buckets they author.
- Submitted buckets under administrative review are locked from expert editing.
- Administrators can review, approve, or reject buckets in whole or by individual question.

---

## 19. QUESTION BANK AUTHORING & EDITING PERMISSIONS

- Authoring requires `requireRole(["expert", "admin"])` AND `requireExpertApproved`.
- Approved questions become read-only for experts; modifications require administrative action.
- Status updates (`/status`, `/batch/status`) are restricted exclusively to administrators.

---

## 20. LIBRARY RESOURCE & STORAGE ISOLATION

- Educational resources authored by experts require moderation before publication.
- Resource files are stored under private S3/R2 storage buckets.
- Download URLs are generated with short-lived presigned access URLs (15 minutes).

---

## 21. MEDIA ASSET SECURITY & UPLOAD URL ACCESS

- Presigned upload URLs (`/request-upload`) require verified expert or administrator credentials.
- Uploaded binaries are verified with Sharp for valid image MIME types and dimensional constraints before finalization.
- Deletions are strictly restricted to the asset creator or administrators.

---

## 22. ROADMAP & ENROLLMENT ACCESS CONTROLS

- Roadmaps can be discovered publicly, but enrollment and task tracking require authenticated sessions with completed onboarding.
- Aspirants cannot manipulate task milestones across other candidates.

---

## 23. WALLET & FINANCIAL ACCESS GATES

- Incomplete onboarding profiles cannot access wallet balances or statements.
- Financial transactions remain strictly gated.
- Commission and payout safety invariants are maintained: `masterPolicyApproved = false`, `liability = ₹0.00 / 0n paise`.

---

## 24. FRONTEND DEFENSE-IN-DEPTH ALIGNMENT

- Dashboard route guards redirect unauthenticated users to `/login`.
- Role-based layouts redirect mismatched roles to their dedicated dashboards.
- Pending and rejected experts see clear verification banners explaining the administrative review workflow.

---

## 25. MIGRATION & RUNTIME COMPATIBILITY PREFLIGHT

- No schema migrations or database mutations were executed.
- All checks use existing database schemas (`public.users`, `public.user_profiles`, `public.expert_profiles`, `public.admin_profiles`, `public.user_sessions`).
- Zero Git branch mutations or destructive operations occurred.

---

## 26. SCOPED TEST SUITE VERIFICATION EVIDENCE

The targeted security test suite (`backend/src/tests/test-phase2-user-system-security.ts`) executed 49 test cases with 100% pass rate:

```text
===============================================================================
  PREFIX4MOCK — PHASE 2: USER SYSTEM SECURITY & ACCESS CONTROL TEST SUITE
===============================================================================

--- Group 1: Role Hierarchy & Access Guards ---
  ✅ [PASS] Case 1 [Role Guard]: Unauthenticated request rejected with 401 Unauthorized
  ✅ [PASS] Case 2 [Role Guard]: Student role rejected from expert-only route with 403 Forbidden
  ✅ [PASS] Case 3 [Role Guard]: Aspirant role rejected from expert-only route with 403 Forbidden
  ✅ [PASS] Case 4 [Role Guard]: Expert role rejected from student/aspirant routes with 403 Forbidden
  ✅ [PASS] Case 5 [Role Guard]: Expert role rejected from admin routes with 403 Forbidden
  ✅ [PASS] Case 6 [Role Guard]: Student role rejected from admin routes with 403 Forbidden

--- Group 2: Strict Admin Authorization & Fail-Closed Guard ---
  ✅ [PASS] Case 7 [Admin Auth]: Admin JWT with verified admin_profiles record allowed access
  ✅ [PASS] Case 8 [Admin Auth]: Admin with user_roles database record allowed access
  ✅ [PASS] Case 9 [Admin Auth]: Stale Admin JWT without DB record rejected with 403 Fail-Closed
  ✅ [PASS] Case 10 [Admin Auth]: Non-admin user rejected from admin guard with 403 Forbidden

--- Group 3: Expert Approval & Dual-Table Verification Guard ---
  ✅ [PASS] Case 11 [Expert Approval]: Unapproved expert (pending) blocked from question authoring (403)
  ✅ [PASS] Case 12 [Expert Approval]: Unapproved expert (pending) blocked from mock creation/drafting (403)
  ✅ [PASS] Case 13 [Expert Approval]: Unapproved expert blocked from Session Builder reservation engine (403)
  ✅ [PASS] Case 14 [Expert Approval]: Unapproved expert blocked from library resource uploads (403)
  ✅ [PASS] Case 15 [Expert Approval]: Unapproved expert blocked from presigned media asset uploads (403)
  ✅ [PASS] Case 16 [Expert Approval]: Rejected expert credentials strictly blocked from authoring (403)
  ✅ [PASS] Case 17 [Expert Approval]: Dual check blocks authoring when account_status='suspended' even if verification_status='verified'
  ✅ [PASS] Case 18 [Expert Approval]: Verified expert granted authoring access; Admin user cleanly exempt

--- Group 4: Account Status Enforcement & Refresh Token Leak Prevention ---
  ✅ [PASS] Case 19 [Account Status]: Active user session token verified successfully
  ✅ [PASS] Case 20 [Account Status]: Suspended user token verification strictly rejected (null)
  ✅ [PASS] Case 21 [Account Status]: Blocked user token verification strictly rejected (null)
  ✅ [PASS] Case 22 [Account Status]: Rejected account token verification strictly rejected (null)
  ✅ [PASS] Case 23 [Account Status]: Deleted account token verification strictly rejected (null)
  ✅ [PASS] Case 24 [Account Status]: Non-existent user in DB during token verification returns null
  ✅ [PASS] Case 25 [Account Status]: Refresh token rotation for active user issues fresh access token
  ✅ [PASS] Case 26 [Account Status]: Refresh token rotation for suspended/blocked/deleted users returns user_blocked (403)
  ✅ [PASS] Case 27 [Account Status]: Grace period concurrent refresh rejects blocked user with user_blocked

--- Group 5: Onboarding Gate & Route Protection ---
  ✅ [PASS] Case 28 [Onboarding Gate]: Incomplete student blocked from dashboard & mocks (403)
  ✅ [PASS] Case 29 [Onboarding Gate]: Incomplete aspirant blocked from dashboard & roadmaps (403)
  ✅ [PASS] Case 30 [Onboarding Gate]: Incomplete expert blocked from expert dashboard (403)
  ✅ [PASS] Case 31 [Onboarding Gate]: Incomplete user blocked from question bank queries (403)
  ✅ [PASS] Case 32 [Onboarding Gate]: Incomplete user blocked from library catalog & resources (403)
  ✅ [PASS] Case 33 [Onboarding Gate]: Incomplete user blocked from roadmap enrollment & task progress (403)
  ✅ [PASS] Case 34 [Onboarding Gate]: Incomplete user blocked from wallet balance & statements (403)
  ✅ [PASS] Case 35 [Onboarding Gate]: Incomplete user blocked from media presigned upload requests (403)
  ✅ [PASS] Case 36 [Onboarding Gate]: Admin user cleanly exempt from onboarding; Completed user allowed

--- Group 6: Student & Aspirant Program Isolation ---
  ✅ [PASS] Case 37 [Program Isolation]: Student query strictly filters out aspirant and private mocks
  ✅ [PASS] Case 38 [Program Isolation]: Aspirant query strictly filters out student and private mocks
  ✅ [PASS] Case 39 [Program Isolation]: Student attempting to start aspirant mock rejected with 403 Forbidden
  ✅ [PASS] Case 40 [Program Isolation]: Aspirant attempting to start student mock rejected with 403 Forbidden
  ✅ [PASS] Case 41 [Program Isolation]: Open mock wizard/taxonomy protected by role guard: Experts blocked (403), Learners allowed

--- Group 7: IDOR & Resource Ownership Controls ---
  ✅ [PASS] Case 42 [IDOR Prevention]: Cross-user test session answer save / heartbeat rejected with 404
  ✅ [PASS] Case 43 [IDOR Prevention]: Cross-user test session submission rejected with 404
  ✅ [PASS] Case 44 [IDOR Prevention]: Cross-user test session history/details access rejected with 404
  ✅ [PASS] Case 45 [IDOR Prevention]: Expert mock editing and deletion ownership verified; Cross-expert access blocked
  ✅ [PASS] Case 46 [IDOR Prevention]: Library resource modification ownership verified; Cross-expert access blocked
  ✅ [PASS] Case 47 [IDOR Prevention]: Question bank modification ownership verified; Cross-expert access blocked
  ✅ [PASS] Case 48 [IDOR Prevention]: Media asset deletion ownership verified; Cross-expert deletion blocked
  ✅ [PASS] Case 49 [IDOR Prevention]: Bulk session revocation strictly scoped to req.user.id; Cross-user sessions untouched

===============================================================================
  TEST RUN SUMMARY
===============================================================================
  Total Cases Scoped: 49
  Total Passed:       49
  Total Failed:       0

  🎯 ALL 49 PHASE 2 USER SYSTEM SECURITY TEST CASES PASSED SUCCESSFULLY!
```

---

## 27. REMEDIATED VULNERABILITIES REGISTRY

| Vulnerability ID | Severity | Component | Description | Remediation |
|---|---|---|---|---|
| **P2-SEC-01** | Critical | `session.service.ts` | Refresh token rotation issued access tokens for suspended, blocked, rejected, and deleted accounts | Added check for `result.out_account_status` in `performRotateRefreshToken()` for both standard rotation and grace period replay |
| **P2-SEC-02** | High | `session.service.ts` | Deleted accounts bypassed token verification checks | Added `accountStatus === 'deleted'` and non-existent DB user check in `verifySessionToken()` |
| **P2-SEC-03** | High | `question.routes.ts` | Unapproved or rejected experts could author, edit, and delete questions | Added `requireExpertApproved` middleware guard on mutating question endpoints |
| **P2-SEC-04** | High | `library.routes.ts` | Unapproved experts could upload and create library educational resources | Added `requireExpertApproved` middleware guard on resource authoring and upload endpoints |
| **P2-SEC-05** | High | `media.routes.ts` | Unapproved experts could request presigned upload URLs and delete media | Added `requireExpertApproved` middleware guard on media upload and deletion routes |
| **P2-SEC-06** | Medium | Multiple Routers | Onboarding gate omitted on `library`, `roadmap`, `wallet`, `question`, and `media` routes | Enforced `requireOnboardingComplete` across all protected routers |
| **P2-SEC-07** | Medium | `student.routes.ts`, `aspirant.routes.ts` | Open mock config and taxonomy endpoints omitted role restriction | Added `requireRole(["student", "aspirant", "admin"])` |
| **P2-SEC-08** | Medium | `admin.routes.ts` | Admin router used generic role guard instead of database-verified admin guard | Replaced with centralized `requireAdmin` (`verifyAdminAuthorization`) |

---

## 28. RESIDUAL RISKS & DEFERRED SCOPE BOUNDARIES

- **Phase 3 Scope Preserved:** No trial expiration locking, payment grace periods, minor guardian consent flows, or payment checkout gating was altered or implemented.
- **Phase 23 & 24 Scope Preserved:** No local database creation, no Docker infrastructure, and no remote Supabase migrations were run.
- **Financial Invariants Intact:** Zero financial liability change (`₹0.00` / `0n` paise).

---

## 29. PHASE 2 PASS/FAIL VERDICT

### FINAL VERDICT: **PASS**

All requirements for **Prefix4Mock Phase 2 — User System Security, Role Access Control & Account State Hardening** are 100% satisfied. The backend code has been hardened, all authorization boundaries are strictly enforced, zero regressions were introduced, and all 49 security test cases passed.

