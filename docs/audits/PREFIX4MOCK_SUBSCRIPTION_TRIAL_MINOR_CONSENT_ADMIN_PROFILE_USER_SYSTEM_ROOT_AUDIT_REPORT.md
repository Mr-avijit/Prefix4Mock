# PREFIX4MOCK — ROOT-LEVEL SUBSCRIPTION, MINOR CONSENT, ADMIN PROFILE & USER SYSTEM AUDIT
## PHASE 0: COMPREHENSIVE AUDIT & ARCHITECTURAL ROADMAP REPORT

**Project:** Prefix4Mock Multi-Role Platform  
**Audit Phase:** Phase 0 — Comprehensive Root-Level Audit Only (Zero Implementation)  
**Date:** 2026-11-24  
**Audit Roles:** Senior Software Architect, Backend Engineer, Frontend Engineer, Security Engineer, QA Engineer, Product Analyst  
**Status:** COMPLETE — AWAITING PROJECT OWNER REVIEW & PHASE PLAN APPROVAL  

---

## 1. Executive Summary

### 1.1 Current System State
Prefix4Mock operates as a multi-role educational assessment and practice platform serving **Admin**, **Expert**, **Student**, and **Aspirant** roles. The backend is built on Express.js with TypeScript, utilizing PostgreSQL via both direct connection pooling (`pg.Pool`) and Prisma ORM alongside Supabase integration. The frontend is built on Next.js 14+ (App Router) with Tailwind CSS.

Across Phases 1 through 12A, core engine foundations—including the Session Builder, Question Bank, Reservation Engine, and Library System—have been established and hardened. However, a root-level audit of the **Subscription Lifecycle**, **Trial Entitlements**, **Date of Birth / Minor Consent**, **Admin Profile**, and **User Management Systems** reveals significant architectural fractures, conflicting dual-implementations, security bypasses, and unhandled edge cases.

### 1.2 Major Problems Discovered
1. **Dual Inconsistent Trial Architectures:** Two independent, conflicting trial calculation engines exist simultaneously in the codebase:
   - `SubscriptionService.getSubscriptionEntitlement()` calculates a **fixed 14-day calendar window** strictly from `users.created_at`, completely ignoring quotas, policy revisions, and the `user_trials` table.
   - `EntitlementService.resolveEntitlement()` calculates trial validity from the relational `user_trials` table based on **first test attempt activation** and **Dual-Lock Quota Exhaustion**.
   - Different controllers and frontend components call different services, producing conflicting entitlement states for the same user.
2. **Subscription Bypass on Public Assessments:** In `StudentController.startMock()`, the entitlement check is gated behind `if (mock.visibility === 'private')`. Public mock exams bypass subscription and trial checks completely, allowing expired trial and unentitled users to start assessments via direct API calls.
3. **Flawed Grace Period Mechanics:**
   - Under `EntitlementService`, subscriptions in `grace_period` require `ends_at > now`. Once a subscription naturally expires past `ends_at`, the user is **immediately locked out**, rendering the grace period non-functional.
   - Razorpay `subscription.pending` webhook resets the grace period to `Date.now() + 3 days` on *every* retry event, creating an infinite grace period vulnerability.
   - `payment.failed` webhook writes an invalid enum value `status = 'failed'` (which does not exist in `subscription_status_enum`), bypassing grace period logic entirely.
4. **Zero Minor Protection & Missing Parental Consent:**
   - Users submit raw Date of Birth during onboarding, but the backend performs **zero server-side age validation**, allowing future dates and impossible dates.
   - No guardian models, consent tables, verification workflows, or DPDP/COPPA compliance checks exist.
   - Minor users (< 18) can purchase subscriptions, initiate recurring Razorpay debits, and execute binding financial transactions without any parental authorization.
5. **Admin Profile Silent Save Failure & Avatar Preview Breakage:**
   - In `EditProfileModal.tsx`, the frontend submits snake_case payload (`display_name`, `first_name`, `last_name`, `phone`, `avatar_url`), while `ProfileController.updateProfile` expects camelCase (`displayName`, `firstName`, `lastName`). The PUT request succeeds with 200 OK but saves **zero field updates** to the database.
   - `ProfileController.uploadAvatar` returns `{ avatarUrl }` (camelCase), but `EditProfileModal` expects `data.avatar_url` (snake_case), breaking the image preview on upload.
   - Phone number updates are dropped because `user_profiles` does not possess a `phone` column (stored on `public.users`).
6. **Incomplete Role Approval Synchronization:**
   - Admin approval of an Expert via `AdminUsersService.updateUserStatus` updates `public.users.account_status = 'approved'`, but leaves `expert_profiles.verification_status = 'pending'`. Because `ExpertController.isExpertApproved` checks `expert_profiles`, approved experts remain locked out from question and mock authoring.

### 1.3 Critical Risks
- **Financial & Legal Exposure:** Allowing minors to enter into recurring payment mandates without verifiable parental consent creates severe regulatory exposure under the Indian Digital Personal Data Protection (DPDP) Act 2023, Section 11 of the Indian Contract Act 1872 (agreements with minors void *ab initio*), and consumer protection regulations.
- **Revenue Leakage:** Bypassing subscription checks for non-private mocks and indefinite grace periods via webhook retries allow unpaid platform consumption.
- **Data Inconsistency:** Divergent entitlement logic causes the UI and backend guards to report contradictory access statuses, confusing candidates and generating support escalations.

### 1.4 Overall Readiness
The system is **NOT ready** for unmonitored production subscription operations, minor self-checkout, or admin profile management. A structured, phased implementation is required to resolve these root causes without introducing regressions.

---

## 2. Current Architecture & Dependency Mapping

### 2.1 Component & Service Map

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              FRONTEND (Next.js 14)                         │
├───────────────────────────────┬─────────────────────────────────────────────┤
│ Dashboards:                   │ Portals & Modals:                           │
│ - /student/dashboard          │ - UserSubscriptionPortal.tsx                │
│ - /aspirant/dashboard         │ - AccessRestrictionBanner.tsx (Only Portal) │
│ - /expert/dashboard           │ - ExecuteSessionModal.tsx (No Entitlement)  │
│ - /admin/profile              │ - EditProfileModal.tsx (Payload Mismatched) │
└───────────────┬───────────────┴─────────────────────────────┬───────────────┘
                │ HTTP Proxy (Next.js Routes)                 │
                ▼                                             ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         BACKEND CONTROLLERS (Express.js)                   │
├───────────────────────────────┬─────────────────────────────────────────────┤
│ StudentController:            │ ProfileController:                          │
│ - startMock (Checks private)  │ - getProfile (Role-merged)                  │
│ - startOpenMock               │ - updateProfile (camelCase destructure)     │
│ SubscriptionController:       │ - uploadAvatar ({ avatarUrl } response)     │
│ - getEntitlementStatus        │ AdminUsersService:                          │
│ - createCheckoutOrder         │ - updateUserStatus (Desynced approval)      │
└───────────────┬───────────────┴─────────────────────────────┬───────────────┘
                │                                             │
                ▼                                             ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CORE BUSINESS SERVICES                            │
├───────────────────────────────┬─────────────────────────────────────────────┤
│ EntitlementService:           │ SubscriptionService:                        │
│ - resolveEntitlement()        │ - getSubscriptionEntitlement() [14-day calc]│
│ - Uses user_trials table      │ - runDailySubscriptionCron()                │
│ - Dual-Lock Rule enforcement  │ - reconcileWebhookEventById()               │
│ - Gated by ends_at > now      │ - createCheckoutOrder() (Zero minor check)  │
└───────────────┬───────────────┴─────────────────────────────┬───────────────┘
                │                                             │
                ▼                                             ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          DATABASE (PostgreSQL / Prisma)                     │
├───────────────────────────────┬─────────────────────────────────────────────┤
│ public.users                  │ public.user_subscriptions                   │
│ public.user_profiles (dob)    │ public.subscription_plans                   │
│ public.user_trials            │ public.payments                             │
│ public.trial_policies         │ public.razorpay_subscriptions               │
│ public.expert_profiles        │ public.user_sessions                        │
└───────────────────────────────┴─────────────────────────────────────────────┘
```

### 2.2 Shared Components & Conflict Hotspots
- **Entitlement Hotspot:** `SubscriptionService.getSubscriptionEntitlement()` vs `EntitlementService.resolveEntitlement()` must be unified into a single authoritative service.
- **Assessment Hotspot:** `StudentController.startMock()` and `StudentController.startOpenMock()` use ad-hoc checks; all assessment attempt initializations must pass through a unified entitlement guard.
- **Profile Hotspot:** `user_profiles` holds personal info; `users` holds phone and auth status; `student_profiles`/`aspirant_profiles`/`expert_profiles` hold role metadata. Updates must be coordinated transactionally.

---

## 3. Feature-by-Feature Detailed Findings

### FEATURE A — USER-SPECIFIC TRIAL EXPIRY LOCK

#### Current Implementation
- Handled partially by `EntitlementService.resolveEntitlement()` and partially by `SubscriptionService.getSubscriptionEntitlement()`.
- Student Dashboard (`StudentDashboardClient.tsx:128-143`) displays a small badge ("Free Trial (X days left)" or "Trial Expired").

#### Existing Behavior
- If `user_trials.expires_at < now`, `EntitlementService` returns `isAuthorized: false, rejectionReasonCode: "TRIAL_TIME_EXPIRED"`.
- If either mock or quiz quota reaches 0, `EntitlementService` triggers the Dual-Lock rule, locking both mock and quiz starts (`rejectionReasonCode: "TRIAL_QUOTA_LOCKED"`).

#### Missing Behavior & Bugs
1. **No Dashboard Arrival Popup:** The user enters the dashboard, sees the normal overview, and no "Your Free Trial Has Ended" modal is triggered.
2. **Execute Session Still Active:** The "Execute Session" button (`StudentDashboardClient.tsx:146`) remains clickable. Clicking it opens the mock launcher without any trial warning.
3. **Public Mock Bypass (`student.controller.ts:966`):**
   ```typescript
   if (mock.visibility === "private") {
     // checks entitlement
   }
   // Public mocks bypass entitlement check completely!
   ```
4. **Stale Hardcoded 14-Day Fallback (`subscription.service.ts:132`):**
   `SubscriptionService.getSubscriptionEntitlement()` computes `trialEnd = new Date(userCreatedAt.getTime() + 14 * 24 * 60 * 60 * 1000)` instead of checking the actual `user_trials` table.
5. **Running Assessment Boundary:** If a candidate starts an assessment 5 minutes before trial expiry, the exam session (`test_sessions`) has its own timer (`session.expires_at`). `saveAnswer` and `submitMock` do not check trial expiry mid-exam. (This behavior is architecturally correct—preventing abrupt mid-test disconnection—but must be formally documented as platform policy).

#### Files Affected
- `backend/src/services/entitlement.service.ts`
- `backend/src/services/subscription.service.ts`
- `backend/src/controllers/student.controller.ts`
- `frontend/components/dashboard/student/StudentDashboardClient.tsx`
- `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx`
- `frontend/components/dashboard/student/mock/ExecuteSessionModal.tsx`

---

### FEATURE B — SUBSCRIPTION EXPIRY & FAILED AUTO-PAYMENT GRACE PERIOD

#### Current Implementation
- `SubscriptionService.reconcileWebhookEventById()` handles Razorpay events:
  - `subscription.charged`
  - `subscription.pending`
  - `subscription.halted`
  - `subscription.cancelled`
  - `payment.failed`
- `SubscriptionService.runDailySubscriptionCron()` runs once per day to expire subscriptions past `ends_at`.

#### Existing Behavior
- In `subscription.pending`:
  ```typescript
  const graceDays = Number(settings.grace_period || 3);
  const gracePeriodEnd = new Date(Date.now() + graceDays * 24 * 60 * 60 * 1000);
  await supabase.from('user_subscriptions')
    .update({ status: 'grace_period', grace_period_end: gracePeriodEnd.toISOString() })
    .eq('id', rzpSub.subscription_id);
  ```

#### Missing Behavior & Bugs
1. **Grace Period Length Discrepancy:** Platform defaults to 3 days (`settings.grace_period || 3`), whereas the requested business rule is strictly **24 hours**.
2. **Infinite Grace Period via Retry Loop:** Every time Razorpay retries and issues `subscription.pending`, the code overwrites `grace_period_end` with `Date.now() + graceDays`, extending the grace period indefinitely.
3. **Immediate Lockout Despite Grace Period in `EntitlementService` (`entitlement.service.ts:145-147`):**
   ```typescript
   where: {
     user_id: userId,
     status: { in: ["active", "grace_period", "cancel_at_period_end"] },
     starts_at: { lte: now },
     ends_at: { gt: now }, // KILLS GRACE PERIOD!
   }
   ```
   Because auto-debit failure occurs *at* `ends_at`, `ends_at <= now` is true. Even though status is `grace_period`, the query finds no active subscription, immediately revoking access!
4. **Premature Daily Cron Expiration (`subscription.service.ts:2618`):**
   ```typescript
   .in('status', ['active', 'grace_period', 'renewal_pending'])
   .lt('ends_at', isoNow);
   ```
   The cron marks subscriptions `expired` based purely on `ends_at < now`, ignoring `grace_period_end`.
5. **Invalid Enum in `payment.failed` (`subscription.service.ts:1986`):**
   Sets `status: 'failed'`, which is not present in `subscription_status_enum`.
6. **No Auto-Lock Worker at 24 Hours:** No hourly or event-driven worker checks when `grace_period_end <= now` to transition status from `grace_period` to `expired` / `locked`.

#### Files Affected
- `backend/prisma/schema.prisma`
- `backend/src/services/subscription.service.ts`
- `backend/src/services/entitlement.service.ts`
- `backend/src/controllers/webhook.controller.ts`
- `backend/src/controllers/cron.controller.ts`

---

### FEATURE C — AGE CALCULATION & PARENT/GUARDIAN CONSENT

#### Current Implementation
- `user_profiles.date_of_birth` exists as `@db.Date`.
- Collected in `auth.controller.ts:completeRegistration` and `profile.controller.ts:updateProfile`.

#### Existing Behavior
- Accepts raw string `dob` without format verification, future date checks, or age calculations.
- No minor gating exists anywhere in checkout, payment, or subscription activation.

#### Missing Behavior & Gaps
1. **Zero Server-Side Age Verification:** No utility computes authoritative age from DOB. Client-side dates can be spoofed.
2. **No Minor Flagging:** The system has no concept of whether a user is < 18 years old.
3. **No Guardian Consent Architecture:**
   - No `parent_email`, `guardian_name`, `guardian_phone`, or relationship data model.
   - No `guardian_consent_records` table to record consent timestamp, IP address, consent type, plan details, or authorization method.
   - No verification mechanism (OTP to guardian, verification link, or consent workflow).
4. **Unrestricted Minor Financial Checkout:** `SubscriptionService.createCheckoutOrder()` does not inspect user age or require verified guardian consent before creating Razorpay orders or recurring debits.

#### Legal & Regulatory Considerations (Qualified Legal Review Required)
- **Indian DPDP Act 2023 (Section 9):** Requires verifiable consent of the parent or lawful guardian prior to processing personal data of any child (< 18).
- **Indian Contract Act 1872 (Section 11):** Contracts with minors are void *ab initio* (*Mohori Bibee v. Dharmodas Ghose*). Subscriptions with financial recurring debit mandates require legal guardian agreement.
- **Data Minimization:** Collecting guardian data must adhere to necessity principles—collecting only the minimum verifiable contact information (e.g. Guardian Name, Verified Guardian Email/Phone, Relationship).

#### Files Affected
- `backend/prisma/schema.prisma`
- `backend/src/controllers/auth.controller.ts`
- `backend/src/controllers/profile.controller.ts`
- `backend/src/controllers/subscription.controller.ts`
- `backend/src/services/subscription.service.ts`
- `backend/src/services/guardian-consent.service.ts` (New)
- `frontend/components/landing/AuthModal.tsx`
- `frontend/components/subscription/UserSubscriptionPortal.tsx`

---

### FEATURE D — ADMIN DASHBOARD PROFILE SECTION

#### Current Implementation
- `frontend/app/admin/profile/page.tsx` renders `AdminProfileClient.tsx`.
- Divided into three tabs: `My Info` (`MyInfoCard.tsx`), `Device & Login History` (`DeviceLoginHistory.tsx`), and `Authentication Method` (`AuthenticationMethodCard.tsx`).
- Submits edits via `EditProfileModal.tsx` to `PUT /api/profile`.

#### Existing Behavior & Bugs
1. **Payload Case Mismatch (Zero-Save Bug):**
   - `EditProfileModal.tsx:79-85`:
     ```json
     { "display_name": "...", "first_name": "...", "last_name": "...", "phone": "...", "avatar_url": "..." }
     ```
   - `ProfileController.updateProfile` (`profile.controller.ts:144`):
     ```typescript
     const { firstName, lastName, displayName, bio, gender, dateOfBirth, address, city, state, postalCode } = req.body;
     ```
   - Because keys are snake_case vs camelCase, `firstName`, `lastName`, and `displayName` are `undefined`. The update query modifies only `updated_at`. **Changes are never saved.**
2. **Broken Avatar Upload Preview:**
   - `ProfileController.uploadAvatar` returns `{ avatarUrl }`.
   - `EditProfileModal.tsx:57` expects `data.avatar_url`.
   - Result: `avatarUrl` is set to `undefined`, and the preview fails to reflect the newly uploaded picture.
3. **Phone Number Silently Dropped:**
   - Admin edits phone in `EditProfileModal.tsx`.
   - Phone is stored on `public.users.phone`, but `ProfileController.updateProfile` only updates `public.user_profiles` and completely ignores `phone`.
4. **N-Request Session Revocation Fan-out:**
   - "Log out from all other devices" runs `Promise.all` calling `DELETE /api/profile/sessions?id=${s.id}` in a loop instead of utilizing a single atomic bulk revocation endpoint.
5. **Mobile Viewport Overflow:**
   - On small screens (< 375px), horizontal tab navigation in `ProfileSidebar.tsx` and long admin emails in `MyInfoCard.tsx` cause horizontal layout clipping.
6. **No Password/Credential Change Workflow:**
   - System is passwordless, which is appropriately stated, but provides no option to link Google OAuth or manage alternate recovery methods.

#### Files Affected
- `backend/src/controllers/profile.controller.ts`
- `backend/src/controllers/auth.controller.ts`
- `frontend/components/admin/profile/AdminProfileClient.tsx`
- `frontend/components/admin/profile/EditProfileModal.tsx`
- `frontend/components/admin/profile/MyInfoCard.tsx`
- `frontend/components/admin/profile/ProfileSidebar.tsx`

---

### FEATURE E — ROOT-LEVEL USER SYSTEM ERROR AUDIT

#### Current Implementation
- Multi-role architecture: `admin`, `expert`, `student`, `aspirant`.
- Authenticated via JWT tokens, HttpOnly cookies, and PostgreSQL `user_sessions`.
- Handled across `auth.controller.ts`, `profile.controller.ts`, `admin-users.service.ts`, `session.service.ts`.

#### Existing Behavior & Root-Level Inconsistencies
1. **Expert Approval Synchronization Gap:**
   - Admin user management (`AdminUsersService.updateUserStatus`) updates `users.account_status = 'approved'`.
   - `ExpertController.isExpertApproved` checks `expert_profiles.verification_status`.
   - If an admin approves the user account, `expert_profiles.verification_status` remains `'pending'`, leaving the expert permanently blocked from authoring mocks until manually patched in the database.
2. **Onboarding Gate Inconsistency:**
   - `requireOnboardingComplete` middleware is mounted on `student.routes.ts`, `aspirant.routes.ts`, and `expert.routes.ts`.
   - It is **omitted** from `library.routes.ts`, `roadmap.routes.ts`, `wallet.routes.ts`, and `support.routes.ts`, allowing users who aborted onboarding to interact with platform resources.
3. **Active Subscriptions Unaffected by User Suspension:**
   - When an admin suspends or blocks a user in `AdminUsersService.updateUserStatus`, active sessions are revoked, but active rows in `user_subscriptions` and `razorpay_subscriptions` remain `'active'`. Scheduled auto-debits will continue to bill the suspended user.
4. **Candidate Role Isolation Gaps:**
   - Students and Aspirants share identical endpoints in `studentRouter` (`requireRole(["student", "aspirant", "admin"])`).
   - If a Student attempts a Mock tagged for Aspirants, only taxonomy tags filter it; no strict backend program validation rejects cross-program attempt creation.

#### Files Affected
- `backend/src/services/admin-users.service.ts`
- `backend/src/controllers/expert.controller.ts`
- `backend/src/middleware/onboarding.middleware.ts`
- `backend/src/routes/library.routes.ts`
- `backend/src/routes/roadmap.routes.ts`
- `backend/src/services/session.service.ts`

---

## 4. Severity Classification

- **CRITICAL:** High security, legal, or financial liability; complete feature failure or silent data loss.
- **HIGH:** Significant functionality bypass, broken user experience, or architectural contradiction.
- **MEDIUM:** Inefficient execution, inconsistent state, or lack of graceful UI feedback.
- **LOW:** Minor cosmetic misalignment, styling edge case, or non-breaking typing issue.
- **INFORMATIONAL:** Architectural notes, legal consultation requirements, or design documentation.

---

## 5. Findings Matrix

| ID | Area | Finding Summary | Severity | Concrete Evidence | Required Fix | Dependencies |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| **F-01** | Feature A (Trial) | Public mocks bypass subscription/trial entitlement check | **CRITICAL** | `student.controller.ts:966` (`if (mock.visibility === "private")`) | Enforce `EntitlementService.resolveEntitlement` universally for all mock starts | None |
| **F-02** | Feature A (Trial) | Dual conflicting trial engines in codebase | **HIGH** | `subscription.service.ts:132` (14-day hardcode) vs `entitlement.service.ts:316` | Deprecate hardcoded 14-day calculation; unify all entitlement calls to `EntitlementService` | F-01 |
| **F-03** | Feature A (Trial) | Missing "Free Trial Ended" popup on dashboard entry | **HIGH** | `StudentDashboardClient.tsx:140` (renders static badge; execute button remains active) | Implement dedicated dismissible Trial Expired modal locking execute session | F-01, F-02 |
| **F-04** | Feature B (Grace) | Grace period immediately revokes access because `ends_at <= now` | **CRITICAL** | `entitlement.service.ts:147` (`ends_at: { gt: now }`) & `test-subscription-lifecycle-revocation.ts:235` | Modify active subscription query to permit `status = 'grace_period'` while `grace_period_end > now` | None |
| **F-05** | Feature B (Grace) | Webhook retry loop resets grace period indefinitely | **HIGH** | `subscription.service.ts:2255` (`new Date(Date.now() + graceDays)`) | Only set `grace_period_end` on the *initial* failure timestamp; subsequent retries do not push date | None |
| **F-06** | Feature B (Grace) | Daily cron expires grace period subscriptions immediately | **HIGH** | `subscription.service.ts:2618` (`in('status', ['active', 'grace_period']) lt('ends_at', isoNow)`) | Exclude `grace_period` from standard `ends_at` check; expire only when `grace_period_end < now` | F-04, F-05 |
| **F-07** | Feature B (Grace) | `payment.failed` sets invalid enum value `failed` on subscription | **MEDIUM** | `subscription.service.ts:1986` (`update({ status: 'failed' })`) | Map to `subscription_status_enum` or initiate grace period state machine | None |
| **F-08** | Feature C (Minor) | Zero server-side DOB and age verification | **CRITICAL** | `auth.controller.ts:1030` (`dob || null` passed directly to DB) | Implement robust server-side age calculation and validation utility | None |
| **F-09** | Feature C (Minor) | Minors can purchase subscriptions without guardian consent | **CRITICAL** | `subscription.service.ts:350` (`createCheckoutOrder` has no age or consent check) | Gate checkout for minors behind verified guardian consent record | F-08 |
| **F-10** | Feature C (Minor) | No guardian data models or consent verification tables | **HIGH** | `backend/prisma/schema.prisma` (zero guardian/parent tables exist) | Create `guardian_consent_records` table and OTP/verification workflow | F-08, F-09 |
| **F-11** | Feature D (Admin) | Profile updates fail silently due to payload key casing mismatch | **CRITICAL** | `EditProfileModal.tsx:79` (snake_case) vs `profile.controller.ts:144` (camelCase) | Support both camelCase and snake_case in `ProfileController.updateProfile` | None |
| **F-12** | Feature D (Admin) | Avatar upload preview broken due to key name mismatch | **HIGH** | `profile.controller.ts:224` (`{ avatarUrl }`) vs `EditProfileModal.tsx:57` (`data.avatar_url`) | Normalize upload response to provide both `avatarUrl` and `avatar_url` | None |
| **F-13** | Feature D (Admin) | Phone updates silently ignored in admin profile edit | **MEDIUM** | `EditProfileModal.tsx:83` sends `phone`, `profile.controller.ts` drops it | Update `users.phone` alongside `user_profiles` in transaction | F-11 |
| **F-14** | Feature D (Admin) | Session revocation fires N parallel HTTP calls | **LOW** | `AdminProfileClient.tsx:93` (`otherSessions.map(fetch)`) | Add atomic bulk session revocation endpoint `DELETE /api/auth/sessions/other` | None |
| **F-15** | Feature E (User) | Expert approval in `users` does not update `expert_profiles` | **HIGH** | `AdminUsersService.updateUserStatus` vs `ExpertController.isExpertApproved` | Synchronize `expert_profiles.verification_status` when admin approves expert | None |
| **F-16** | Feature E (User) | Incomplete onboarding users can access Library and Roadmaps | **MEDIUM** | `library.routes.ts:10` lacks `requireOnboardingComplete` | Mount `requireOnboardingComplete` across all student/aspirant/expert feature routes | None |
| **F-17** | Feature E (User) | User suspension does not pause recurring Razorpay subscriptions | **HIGH** | `AdminUsersService.updateUserStatus:1023` only revokes sessions | Suspend `user_subscriptions` and halt `razorpay_subscriptions` when account suspended | None |

---

## 6. Proposed Business Rules & Policy Taxonomy

### 6.1 Verified Existing Rules
- **Dual-Lock Quota Rule:** In `user_trials`, if either mock quota reaches 0 OR quiz quota reaches 0, the candidate is locked from starting either assessment type.
- **Server Authoritative Timer:** Ongoing exams rely on server-calculated `expiresAtMs`, rejecting late submissions regardless of client clock tampering.
- **Passwordless Authentication:** Platform uses Google OAuth and Email OTP; traditional password management is not implemented.

### 6.2 User-Requested Rules
- **User-Specific Trial Lock:** When a trial expires for User A, User A is locked from all protected features; User B remains completely unaffected.
- **Trial Expired Popup:** Upon logging in and reaching the dashboard, display an explicit "Your Free Trial Has Ended" modal with "Subscribe Now" action. Dismissing the modal must NOT unlock features.
- **24-Hour Grace Period on Failed Auto-Payment:** When subscription auto-debit fails at period end, grant exactly 24 hours of grace period. If payment succeeds, return to `ACTIVE`; if not, transition to `LOCKED`.
- **Minor Parental Consent:** Any user under 18 must obtain verified parent/guardian authorization before purchasing or activating a subscription.

### 6.3 Recommended Architecture Rules
- **Deterministic Grace Origin:** The 24-hour grace window must begin strictly from `initial_payment_failure_at`. Subsequent payment retries during the 24 hours must NOT advance the deadline.
- **Running Assessment Leniency Policy:** If a trial or subscription expires while an assessment is actively running, the candidate is permitted to complete and submit their in-flight attempt. Subsequent attempts are strictly blocked.
- **Server-Side Robust Age Calculation:** Age must be calculated using UTC year/month/day comparison, preventing timezone conversion shifts from altering calculated age on birthday boundaries.

### 6.4 Rules Requiring Project Owner Approval
- **Grace Period Access Level:** Does the user receive FULL access or LIMITED access during the 24-hour grace period? *(Recommendation: Full practice access for 24 hours to minimize disruption, with persistent warning banner)*.
- **Guardian Consent Flow Choice:** Should guardian consent be via **Verified Parent Email OTP / Magic Link** or **Parent Phone OTP (SMS)**? *(Recommendation: Email OTP + Authorization Disclosure Link for Phase 1)*.

### 6.5 Rules Requiring Qualified Legal Review
- Method of verifiable parental consent compliance under the pending **Rules of the Digital Personal Data Protection (DPDP) Act, 2023 (India)**.
- Enforceability of recurring subscription debit mandates for minors under the **Indian Contract Act, 1872**.
- Mandated disclosures required on guardian consent screen regarding cancellation and refund rights.

---

## 7. Proposed Implementation Architecture

### 7.1 Trial Expiration & Entitlement Architecture
- **Single Source of Truth:** Deprecate `SubscriptionService.getSubscriptionEntitlement()`. Route all candidate and expert entitlement checks through `EntitlementService.resolveEntitlement()`.
- **Universal Assessment Interceptor:** Add an Express middleware `requireActiveEntitlement` or call `EntitlementService.resolveEntitlement()` uniformly inside `StudentController.startMock()`, `startOpenMock()`, and future assessment handlers.
- **Trial-Expired Dashboard Guard:**
  - In `StudentDashboardClient` and `AspirantDashboardClient`, inspect `entitlement.accessType === "NONE"` or `trial.isTimeExpired`.
  - When true, render `<TrialExpiredModal isOpen={true} />`.
  - If dismissed, set `dismissed = true` locally, but leave all protected action buttons (e.g. "Execute Session", "Start Practice") permanently disabled with a lock icon.

### 7.2 Subscription 24-Hour Grace Period State Machine
- **State Machine Transitions:**
  ```
  ACTIVE 
    ──(Auto-debit failure at period end)──> 
  GRACE_PERIOD [starts: failure_timestamp, ends: failure_timestamp + 24h]
    ──(Payment succeeded within 24h)──────> ACTIVE [new period calculated]
    ──(24h elapsed without payment)───────> EXPIRED / LOCKED
  ```
- **Prisma Schema Enhancements:**
  - Add `initial_payment_failure_at DateTime?` to `user_subscriptions`.
  - Ensure `grace_period_end` is populated once upon first failure.
- **Entitlement Query Refinement:**
  In `EntitlementService.resolveEntitlement()`:
  ```typescript
  where: {
    user_id: userId,
    OR: [
      { status: { in: ["active", "cancel_at_period_end"] }, ends_at: { gt: now } },
      { status: "grace_period", grace_period_end: { gt: now } }
    ]
  }
  ```
- **Hourly Grace Sweep Worker:**
  Add an automated background worker or cron route running every hour:
  ```sql
  UPDATE public.user_subscriptions
  SET status = 'expired', updated_at = NOW()
  WHERE status = 'grace_period' AND grace_period_end <= NOW();
  ```

### 7.3 Minor & Guardian Consent Architecture
- **Server Age Validator (`utils/ageValidator.ts`):**
  Calculates exact age from `date_of_birth` using UTC calendar comparison:
  ```typescript
  export function calculateAge(dob: Date, referenceDate = new Date()): number {
    let age = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
    const m = referenceDate.getUTCMonth() - dob.getUTCMonth();
    if (m < 0 || (m === 0 && referenceDate.getUTCDate() < dob.getUTCDate())) {
      age--;
    }
    return age;
  }
  ```
- **New Prisma Model: `guardian_consents`:**
  ```prisma
  model guardian_consents {
    id                  String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
    user_id             String    @db.Uuid
    guardian_name       String    @db.VarChar(150)
    guardian_email      String    @db.VarChar(320)
    guardian_phone      String?   @db.VarChar(20)
    relationship        String    @db.VarChar(50)
    verification_token  String?   @db.VarChar(128)
    token_expires_at    DateTime? @db.Timestamptz(6)
    is_verified         Boolean   @default(false)
    verified_at         DateTime? @db.Timestamptz(6)
    ip_address          String?   @db.Inet
    user_agent          String?
    created_at          DateTime  @default(now()) @db.Timestamptz(6)
    users               public_users @relation(fields: [user_id], references: [id], onDelete: Cascade)
    @@index([user_id, is_verified])
  }
  ```
- **Checkout Guard:**
  In `SubscriptionService.createCheckoutOrder()`, if `calculateAge(user.dob) < 18`:
  Verify active record in `guardian_consents` with `is_verified = true`. If missing, reject order creation with `code: "GUARDIAN_CONSENT_REQUIRED"`.

### 7.4 Admin Profile Remediation Architecture
- **Normalize Payload Ingestion:** Update `ProfileController.updateProfile` to accept both camelCase and snake_case fields.
- **Support Phone Updates:** In `ProfileController.updateProfile`, update `users.phone` inside a transaction if `phone` is provided.
- **Normalize Upload Response:** Return `{ avatarUrl, avatar_url }` from `ProfileController.uploadAvatar`.
- **Add Atomic Bulk Session Revocation:** Add `DELETE /api/auth/sessions/other` to revoke all non-current sessions in a single query.

---

## 8. Sequenced Implementation Phase Breakdown

The work is structured into five focused, non-breaking, incremental phases:

### PHASE 1 — Admin Profile Repair, API Normalization & User Status Synchronization
- **Objectives:** Fix silent profile save failures, resolve avatar upload preview breakage, add bulk session logout, and synchronize Admin Expert approval across `users` and `expert_profiles`.
- **Scope:** `ProfileController`, `AdminUsersService`, `EditProfileModal.tsx`, `AdminProfileClient.tsx`.
- **Database Changes:** None (schema-compatible).
- **API Changes:** Update `PUT /api/profile` (handle casing & phone), add `DELETE /api/auth/sessions/other`.
- **Complexity:** Low.
- **Estimated Risk:** Minimal (no billing/entitlement risk).

### PHASE 2 — Unified Authoritative Entitlement Engine & User-Specific Trial Lock
- **Objectives:** Deprecate hardcoded 14-day trial, unify all assessment attempt checks behind `EntitlementService.resolveEntitlement()`, close public mock bypass, and create the "Your Free Trial Has Ended" dashboard modal.
- **Scope:** `student.controller.ts`, `entitlement.service.ts`, `subscription.service.ts`, `StudentDashboardClient.tsx`, `AspirantDashboardClient.tsx`.
- **Database Changes:** None.
- **API Changes:** Enforce 402/403 rejection on all unentitled mock starts.
- **Frontend Changes:** New `TrialExpiredModal.tsx`, feature locking state on dashboard.
- **Complexity:** Medium.
- **Estimated Risk:** Low (purely access protection; test-covered).

### PHASE 3 — Subscription 24-Hour Grace Period & Failed Payment State Machine
- **Objectives:** Replace 3-day grace period with deterministic 24-hour window from failure timestamp, fix `ends_at <= now` entitlement lockout bug, prevent infinite retry extensions, fix invalid `status = 'failed'`, and implement hourly grace cleanup worker.
- **Scope:** `schema.prisma`, `subscription.service.ts`, `entitlement.service.ts`, `cron.controller.ts`, `webhook.controller.ts`.
- **Database Changes:** Add `initial_payment_failure_at` to `user_subscriptions`.
- **API Changes:** Webhook state updates; hourly cron endpoint for grace expiry.
- **Complexity:** High.
- **Estimated Risk:** Medium (financial state machine; requires idempotent webhook simulation).

### PHASE 4 — Server-Side Age Verification & Minor Guardian Consent Foundation
- **Objectives:** Implement server-side Date of Birth parsing and UTC age calculation, prevent future/invalid DOBs during signup/profile, create `guardian_consents` schema, and build the guardian authorization token/OTP verification workflow.
- **Scope:** `ageValidator.ts`, `auth.controller.ts`, `profile.controller.ts`, `guardian-consent.service.ts`, `schema.prisma`.
- **Database Changes:** Create table `guardian_consents`.
- **API Changes:** POST `/api/guardian/request-consent`, POST `/api/guardian/verify-consent`.
- **Complexity:** High.
- **Estimated Risk:** Medium (compliance & communication workflow).

### PHASE 5 — Minor Subscription Checkout Enforcement, UI Workflow & E2E Validation
- **Objectives:** Wire guardian consent verification directly into `createCheckoutOrder()`, create frontend Guardian Consent modal in the checkout drawer, enforce zero minor subscription purchases without verified consent, and execute complete cross-role regression testing.
- **Scope:** `subscription.service.ts`, `UserSubscriptionPortal.tsx`, `CheckoutDrawer`, comprehensive test suites.
- **Database Changes:** None.
- **API Changes:** Checkout error code `GUARDIAN_CONSENT_REQUIRED`.
- **Complexity:** Medium.
- **Estimated Risk:** Low (builds on Phase 4 foundation).

---

## 9. Recommended Priority & Execution Order

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ RECOMMENDED EXECUTION ORDER:                                                │
│                                                                             │
│ 1. PHASE 1: Admin Profile Repair & User Status Synchronization (Immediate)   │
│    Reason: Completely self-contained, fixes active Admin UI bugs, zero      │
│    financial risk, establishes clean baseline.                              │
│                                                                             │
│ 2. PHASE 2: Unified Entitlement Engine & User-Specific Trial Lock           │
│    Reason: Closes critical revenue leak (public mock bypass) and unifies     │
│    divergent entitlement calculation engines.                               │
│                                                                             │
│ 3. PHASE 3: Subscription 24-Hour Grace Period & Payment State Machine       │
│    Reason: Fixes broken payment failure recovery and prevents infinite      │
│    grace periods in production Razorpay webhooks.                           │
│                                                                             │
│ 4. PHASE 4: Server-Side Age Verification & Guardian Consent Foundation      │
│    Reason: Builds necessary legal data models and age validation utilities. │
│                                                                             │
│ 5. PHASE 5: Minor Checkout Gating & End-to-End Verification                 │
│    Reason: Final integration connecting minor check to subscription order   │
│    creation with comprehensive test sign-off.                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 10. Strict Safety & Environment Confirmations

1. **Phase 23 & 24 Deferral Adherence:**
   - Phases 23 and 24 remain explicitly **deferred** per project owner instructions.
   - Zero PostgreSQL installation, Docker configuration, or local database provisioning was attempted.
2. **Database Mutation Safety:**
   - **Zero database mutations**, DDL migrations, backfills, or table modifications were performed.
   - Zero real user records, subscriptions, or transactions were created or modified.
3. **Financial Safety Invariants:**
   - `masterPolicyApproved = false`
   - `commissionActivation = false`
   - `activationAllowed = false`
   - `payoutEnabled = false`
   - Platform payable liability remains strictly **₹0.00 / 0n paise**.
4. **Git State Immutability:**
   - Zero destructive Git commands (`reset`, `checkout`, `clean`, `stash`, `revert`, `commit`, `push`, `merge`) were executed.
   - Working tree remains clean and untouched on branch `main`.

---

## 11. Sign-off & Stop Declaration

Phase 0 Comprehensive Audit is **100% complete**. No code implementation has been performed.

**AWAITING PROJECT OWNER INSTRUCTION TO PROCEED WITH PHASE 1.**

