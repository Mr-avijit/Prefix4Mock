# PREFIX4MOCK — PHASE 1C COMPLETION REPORT
# ASSESSMENT INTEGRATION, MID-EXAM GUARD & ASSESSMENT FREQUENCY LIMITS

**Execution Date:** November 18, 2026  
**Status:** COMPLETED & VERIFIED  
**Deliverables:**
- Migration `0052_assessment_frequency_limits.sql`
- Hardened Prisma Schema (`backend/prisma/schema.prisma`)
- Hardened Expert Permissions Schema (`backend/src/services/entitlement.service.ts`)
- Assessment Rate Limit Service (`backend/src/services/assessment-rate-limit.service.ts`)
- Mid-Exam Guard Service (`backend/src/services/mid-exam-guard.service.ts`)
- Centralized QuotaManager Integration (`backend/src/services/quota-manager.service.ts`)
- Student & Aspirant Assessment Route Controller Integration (`backend/src/controllers/student.controller.ts`)
- Focused Frequency Limits Test Suite (`backend/src/tests/test-assessment-frequency-limit.ts`)
- Focused Mid-Exam Guard Test Suite (`backend/src/tests/test-mid-exam-guard.ts`)
- Cumulative Test Suite Pass Rate: **43 / 43 PASSED (100%)**

---

## 1. EXECUTIVE SUMMARY

Phase 1C extends the approved Subscription, Trial Quota, and Entitlement Foundation established in Phase 1B into the live assessment lifecycle of the Prefix4Mock platform.

In addition to integrating the entitlement and quota management layers, this phase designed, implemented, and verified two critical subsystems:
1. **Assessment Frequency Limit System:** A multi-tier, rolling-window rate-limiting architecture supporting independent policies for Student and Aspirant across hourly (60m), daily (24h), weekly (7d), and monthly (30d) intervals with row-level transaction serialization.
2. **Server-Authoritative Mid-Exam Guard:** A bulletproof in-flight exam session monitor that validates session ownership, prevents cross-user pollution, gracefully isolates quota exhaustion from active exams (enforcing the invariant that in-flight exams continue even when quota or frequency is exhausted), and auto-terminates exams upon Trial duration expiry while preserving all answered questions, generating partial scores, and excluding trial-terminated sessions from public competitive leaderboards.

---

## 2. PRE-INTEGRATION HARDENING AUDIT

Before assessment route integration, forensic verification of Phase 1B primitives was conducted with the following remediations applied:

### 2.1 Referential Integrity and Historical Audit Protection
- **Vulnerability Identified:** Foreign keys on `user_trials.user_id`, `trial_migration_items.migration_id`, `expert_monthly_usage.subscription_id`, and `expert_monthly_usage.user_id` previously permitted `ON DELETE CASCADE`. In production, a cascade could unintentionally erase immutable historical trial usage ledgers and migration audit logs.
- **Remediation:** All four foreign key relationships in `0051_trial_and_quota_architecture.sql` and `backend/prisma/schema.prisma` were migrated to `ON DELETE RESTRICT` (with `ON DELETE SET NULL` reserved strictly for administrative auditor tracking). Historical audit snapshots cannot be deleted by cascading user actions.

### 2.2 Expert Plan Permission Schema Hardening
- **Vulnerability Identified:** `ExpertPlanPermissionsSchema` in `backend/src/services/entitlement.service.ts` previously defaulted `can_author_solutions` to `true` and `allowed_mock_types` to `["standard", "quiz"]`, violating the principle of least privilege.
- **Remediation:**
  - `can_author_solutions: z.boolean().default(false)`
  - `allowed_mock_types: z.array(z.string()).min(1)` (required non-empty array)
  - Missing or malformed JSONB configurations fail safely (`parseExpertPermissions` returns `null`), preventing silent elevation of privileges.

### 2.3 PostgreSQL CHECK Constraint Verification
- Inspection of database migrations revealed that `subscription_plans.visibility_type` was historically unconstrained in migration 0019 (only documented by SQL comments).
- Migration `0051_trial_and_quota_architecture.sql` explicitly establishes the authoritative constraint:
  ```sql
  ALTER TABLE public.subscription_plans DROP CONSTRAINT IF EXISTS chk_subscription_plans_visibility_type;
  ALTER TABLE public.subscription_plans ADD CONSTRAINT chk_subscription_plans_visibility_type 
      CHECK (visibility_type IS NULL OR visibility_type IN ('student', 'aspirant', 'both', 'expert'));
  ```

---

## 3. ASSESSMENT FREQUENCY LIMIT SYSTEM

### 3.1 Separation of Concerns: Quota vs Frequency Limits
- **Trial Quota:** Governs the finite pool of qualifying attempts (e.g., 2 Mocks, 5 Quizzes) during the trial period.
- **Frequency Limits:** Governs the burst rate and pacing of new session initializations across rolling temporal windows (hourly, daily, weekly, monthly) regardless of remaining quota.
- Both systems operate concurrently in the same transaction: Paid subscriptions bypass Trial quota deduction but **must strictly observe frequency limits**.

### 3.2 Database Architecture (`0052_assessment_frequency_limits.sql`)
1. **`assessment_rate_limit_policies`**:
   - Primary key UUID, `(role, applies_to)` unique constraint.
   - Independent policies for `student` and `aspirant`.
   - `applies_to` support: `'all'`, `'trial'`, `'paid'`.
   - `count_scope`: `'combined'` (default for Mock + Quiz) or `'separate_by_type'`.
   - Unprivileged default: `is_enabled = false`, limits `NULL` (no invented limits).
2. **`assessment_attempt_events`**:
   - Append-only event store of authoritative session starts.
   - Unique constraints on `idempotency_key` and `session_id`.
   - Multi-column index on `(user_id, role, started_at)` for instant window evaluations.
   - Referential integrity: `ON DELETE RESTRICT` on `users` and `test_sessions`.
3. **`assessment_rate_limit_locks`**:
   - High-performance row-lock coordinator with primary key `(user_id, role)` ensuring concurrent session creation attempts for the same user serialize cleanly without race conditions.

### 3.3 Rolling-Window Enforcement Engine (`assessment-rate-limit.service.ts`)
- Calculates exact rolling windows:
  - Hourly: `now - 60 minutes`
  - Daily: `now - 24 hours`
  - Weekly: `now - 7 days`
  - Monthly: `now - 30 days`
- If any active limit is breached, rejects immediately with rejection code:
  - `HOURLY_ATTEMPT_LIMIT_EXCEEDED`
  - `DAILY_ATTEMPT_LIMIT_EXCEEDED`
  - `WEEKLY_ATTEMPT_LIMIT_EXCEEDED`
  - `MONTHLY_ATTEMPT_LIMIT_EXCEEDED`
  and calculates server-authoritative `retryAfter` (seconds until oldest event leaves the rolling window).
- Atomic integration: executed directly within `QuotaManager.startAssessmentAttempt` transaction.

---

## 4. MID-EXAM GUARD & TRIAL EXPIRY ENGINE

### 4.1 Server-Authoritative Session Validation (`mid-exam-guard.service.ts`)
- **Strict Ownership Check:** Validates that `session.user_id === authenticated_user_id`. Prevents cross-tenant answer hijacking.
- **Status Validation:** Rejects mutations for already terminal sessions (`force_submitted`, `submitted`, `expired`).
- **Mid-Exam Temporal Expiry:** Inspects `trial_usage_logs` and `user_trials.expires_at`.
  - If `now >= user_trials.expires_at`, atomic force-termination is triggered.
  - Session status transitions to `force_submitted`.
  - `termination_reason` is recorded as `'trial_expired'`.
  - Rejection code `EXAM_TERMINATED_TRIAL_EXPIRED` is returned.

### 4.2 Critical In-Flight Invariants
1. **Quota Exhaustion Never Terminates In-Flight Exams:** If trial Mock/Quiz quota reaches 0 while an exam is running, the active exam is completely unaffected. The Dual-Lock rule only gates *new* attempt starts.
2. **Frequency Exhaustion Never Terminates In-Flight Exams:** Frequency limits only gate *new* attempt initializations.
3. **Answer Preservation:** Force-termination rejects subsequent writes but **never erases previously recorded answers**.

### 4.3 Partial Scoring & Leaderboard Protection
- In `StudentController.submitMock`:
  - When `session.status === 'force_submitted'` or `termination_reason === 'trial_expired'`, partial scores are computed across existing answers.
  - `test_results` record is inserted/upserted with partial accuracy and score.
  - The call to `refresh_mock_leaderboard` is **explicitly skipped** for trial-expired sessions, keeping competitive public leaderboards clean and uncontaminated by incomplete trials.
  - Repeated submit requests return existing scores idempotently without re-calculation errors.

---

## 5. ROUTE INTEGRATION ARCHITECTURE

All Student and Aspirant assessment endpoints are mapped to `StudentController`:

| Route Path | Method | Controller Handler | Phase 1C Lifecycle Behavior |
| :--- | :---: | :--- | :--- |
| `/api/student/mocks/start` | POST | `startMock` | Atomically verifies entitlement, consumes trial quota (if trial), enforces rolling frequency limits, records attempt event, and creates active session. |
| `/api/aspirant/mocks/start` | POST | `startMock` | Same handler with dynamic `userRole = 'aspirant'`, enforcing independent Aspirant policy. |
| `/api/student/mocks/open/session` | POST | `createOpenMockSession` | Preflights entitlement check. Creates wizard draft in `created` state (`wizard_step = 1`). **Non-consuming** (zero quota or frequency deduction). |
| `/api/student/mocks/open/wizard` | POST | `saveOpenMockWizard` | Persists step progression. **Non-consuming**. |
| `/api/student/mocks/open/start` | POST | `startOpenMock` | Consumes trial quota and frequency allowance atomically for Open Mock, activates timer. |
| `/api/student/mocks/save-answer` | POST | `saveAnswer` | Guarded by `MidExamGuard`. Rejects writes with 403 on trial expiry. |
| `/api/student/mocks/heartbeat` | POST | `heartbeat` | Guarded by `MidExamGuard`. Returns `auto_submit: true` on trial expiry. |
| `/api/student/mocks/submit` | POST | `submitMock` | Idempotent scoring, partial result generation, leaderboard exclusion for expired trials. |

---

## 6. VERIFICATION & TEST RESULTS MATRIX

Three focused transactional suites were executed using `npx tsx`:

```
===============================================================================
  1. PREFIX4MOCK — PHASE 1B QUOTA & ENTITLEMENT TESTS (15/15 PASSED)
===============================================================================
  ✅ Case 1: First qualifying attempt initializes Trial correctly with duration and timestamps.
  ✅ Case 2: First attempt consumes exactly one correct quota, keeping the other quota untouched.
  ✅ Case 3: Trial initialization and deduction roll back together on failure.
  ✅ Case 4: Concurrent first-attempt requests cannot over-allocate quota beyond limit.
  ✅ Case 5: Concurrent attempts cannot create duplicate Trial records (unique constraint respected).
  ✅ Case 6: Mock quota exhaustion blocks Quiz attempts (Dual-Lock Rule validated).
  ✅ Case 7: Quiz quota exhaustion blocks Mock attempts (Dual-Lock Rule validated).
  ✅ Case 8: Disabled policy rejects new Trial initialization inside atomic transaction.
  ✅ Case 9: Existing active Trial retains its immutable policy revision when a new revision is published.
  ✅ Case 10: Expired Trial rejects new assessment attempts based on server-authoritative timestamp.
  ✅ Case 11: Duplicate idempotency key cannot deduct quota twice.
  ✅ Case 12: Existing session retry returns conflict/resumption without consuming additional quota.
  ✅ Case 13: Active paid subscription is correctly prioritized and distinguished from Trial entitlement.
  ✅ Case 14: Invalid role or mismatched subscription plan correctly returns rejection reason code.
  ✅ Case 15: Malformed Expert permissions fail safely without granting privileged defaults.

===============================================================================
  2. PREFIX4MOCK — PHASE 1C ASSESSMENT FREQUENCY LIMITS (15/15 PASSED)
===============================================================================
  ✅ Case 1: Hourly limit blocks the next attempt when exhausted with correct rejection code and retryAfter.
  ✅ Case 2: Daily limit blocks the next attempt when exhausted (DAILY_ATTEMPT_LIMIT_EXCEEDED).
  ✅ Case 3: Weekly limit blocks the next attempt when exhausted (WEEKLY_ATTEMPT_LIMIT_EXCEEDED).
  ✅ Case 4: Monthly limit blocks the next attempt when exhausted (MONTHLY_ATTEMPT_LIMIT_EXCEEDED).
  ✅ Case 5: Rolling-window expiry restores eligibility dynamically based on server timestamp.
  ✅ Case 6: Student and Aspirant frequency policies operate independently without cross-role leakage.
  ✅ Case 7: Policy scope targeting ('trial' vs 'paid') behaves according to configured applies_to.
  ✅ Case 8: Mock and Quiz share combined frequency count under count_scope = 'combined'.
  ✅ Case 9: Duplicate session start retries are idempotent and do not increment usage.
  ✅ Case 10: Existing session resumption does not consume an additional frequency allowance.
  ✅ Case 11: Transaction atomicity invariant: failed session creation rolls back the attempt event.
  ✅ Case 12: Row-lock serialization prevents concurrent race conditions from exceeding limit.
  ✅ Case 13: Disabled policy (is_enabled = false) allows attempts without rate-limiting.
  ✅ Case 14: Missing/unconfigured policy defaults safely to unconstrained access without inventing limits.
  ✅ Case 15: Admin authorization boundary strictly protects frequency limit policy modifications.

===============================================================================
  3. PREFIX4MOCK — PHASE 1C MID-EXAM GUARD & TRIAL EXPIRY (13/13 PASSED)
===============================================================================
  ✅ Case 1: Active Trial session remains fully valid with accurate remaining server time before expiry.
  ✅ Case 2: Expired Trial mid-exam immediately rejects subsequent answer writes (EXAM_TERMINATED_TRIAL_EXPIRED).
  ✅ Case 3: Heartbeat gracefully detects trial expiry, returning auto_submit: true with reason: 'trial_expired'.
  ✅ Case 4: All previously saved answers remain completely intact following mid-exam termination.
  ✅ Case 5: Test session status atomically transitions to 'force_submitted'.
  ✅ Case 6: Session termination_reason is explicitly recorded as 'trial_expired'.
  ✅ Case 7: Partial results scored accurately for all questions answered prior to termination.
  ✅ Case 8: Repeated submission requests for force_submitted sessions are idempotent and prevent duplicate scores.
  ✅ Case 9: Critical Invariant: Quota exhaustion or 'locked' trial status NEVER terminates an active in-flight session.
  ✅ Case 10: Critical Invariant: Frequency limit exhaustion does NOT terminate an active in-flight assessment session.
  ✅ Case 11: Session ownership is strictly enforced, rejecting cross-user mutations (UNAUTHORIZED_SESSION_ACCESS).
  ✅ Case 12: Simultaneous answer-save and heartbeat requests at expiry boundary resolve consistently.
  ✅ Case 13: Both Student and Aspirant role assessment lifecycles verified under identical MidExamGuard semantics.

-------------------------------------------------------------------------------
TOTAL PASSED: 43 / 43 (100% Pass Rate, 0 Failures)
TYPESCRIPT EMIT CHECK: Exit code 0 (Zero compiler diagnostics across full backend)
-------------------------------------------------------------------------------
```

---

## 7. PHASE BOUNDARY & READINESS FOR PHASE 1D

- Phase 1C is completely sealed, fully tested, and verified.
- No user changes were stashed, reset, or committed.
- No DDL or migrations were run against production Supabase.
- The platform is now prepared for **Phase 1D: Admin Subscription, Trial & Rate Limit Management Dashboard**.

