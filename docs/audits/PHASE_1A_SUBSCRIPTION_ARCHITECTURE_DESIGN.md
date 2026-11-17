# PREFIX4MOCK — PHASE 1A.2 TECHNICAL BLUEPRINT
# FINAL ARCHITECTURE PREFLIGHT & PHASE 1B IMPLEMENTATION READINESS SPECIFICATION
## Centralized Subscription, Trial Quota Architecture & Implementation Plan

**Document Version:** 1.2.0  
**Status:** **DESIGN & VERIFICATION COMPLETE — READY FOR PHASE 1B IMPLEMENTATION**  
**Execution Phase:** Phase 1A.2 (Final Preflight & Readiness Blueprint)  
**Author:** Principal Full-Stack Engineer, System Architect & Database Specialist  
**Target Roles:** Student, Aspirant & Expert  
**Target Date:** November 17, 2026

---

## 1. EXECUTIVE SUMMARY & STRICT EXECUTION MODE

This technical blueprint represents the **final hardened architectural specification and preflight verification** for the centralized **Prefix4Mock Subscription & Entitlement Ecosystem**, concluding all Phase 1A design preflight activities.

### Strict Execution Mode Declaration
This is a **DESIGN AND VERIFICATION** phase. In compliance with mandatory architectural governance rules:
- **Zero application source code** has been modified.
- **Zero Prisma schema (`schema.prisma`) modifications** have been made.
- **Zero SQL migrations or DDL/DML statements** have been executed against Supabase or PostgreSQL.
- **Zero Git commits, pushes, merges, stashes, or resets** have been performed.
- All 21 pre-existing modified files and 18 untracked files from Phase 5.4A.14 remain preserved intact.
- Implementation work will begin **only** in Phase 1B after explicit user approval.

### Major Preflight Hardenings Incorporated in Phase 1A.2
1. **Trial Policy `is_enabled` Validation:** Enforced policy enablement verification inside the atomic first-attempt transaction; defined HTTP 403 `TRIAL_DISABLED` and Admin UI states.
2. **Complete Assessment Route Verification:** Forensically verified all 15 Student and Aspirant assessment endpoints across live mocks, quizzes, open practice wizards, answer writes, heartbeats, and submissions.
3. **Expert Monthly Usage Auditability:** Architected the append-only `expert_usage_events` ledger and row-locked monthly balance tracker (`expert_monthly_usage`) with billing-cycle resets.
4. **Admin Migration Rollback Concurrency:** Formulated row-locking, stale-snapshot defense, post-migration attempt preservation, and partial-failure retry recovery for rollbacks.
5. **Exact Phase 1B File-Level Implementation Scope:** Defined the precise files, database objects, and focused transactional tests ready for execution.

---

## 2. PHASE 0 & 1A EVIDENCE RECONCILIATION

### 2.1 Git Status & Working Tree Integrity
During the Phase 0 audit, an apparent contradiction between Section 22 and Section 23 was identified and subsequently reconciled:
- **Observed State:** The working tree contained 21 modified files and 18 untracked files.
- **Factual Origin:** These files were inherited from the preceding **Phase 5.4A.14** dashboard visual redesign and verification run.
- **Audit Immutability:** No application code was modified during Phase 0, Phase 1A, or Phase 1A.1. The working tree remains in this preserved state.

```
On branch main
Your branch is up to date with 'origin/main'.

Changes not staged for commit:
    modified:   backend/src/controllers/aspirant.controller.ts
    modified:   backend/src/controllers/student.controller.ts
    modified:   frontend/app/aspirant/performance/page.tsx
    modified:   frontend/app/student/performance/page.tsx
    modified:   frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx
    modified:   frontend/components/dashboard/aspirant/AspirantPerformanceClient.tsx
    modified:   frontend/components/dashboard/aspirant/AspirantProfileClient.tsx
    modified:   frontend/components/dashboard/leaderboard/LeaderboardClient.tsx
    modified:   frontend/components/dashboard/leaderboard/LeaderboardSkeleton.tsx
    modified:   frontend/components/dashboard/performance/PerformanceCalendarSkeleton.tsx
    modified:   frontend/components/dashboard/performance/PerformanceChartSkeleton.tsx
    modified:   frontend/components/dashboard/performance/PerformanceCompareSkeleton.tsx
    modified:   frontend/components/dashboard/performance/PerformanceHeaderSkeleton.tsx
    modified:   frontend/components/dashboard/performance/PerformanceHistorySkeleton.tsx
    modified:   frontend/components/dashboard/performance/PerformanceKpiSkeleton.tsx
    modified:   frontend/components/dashboard/performance/PerformancePageSkeleton.tsx
    modified:   frontend/components/dashboard/performance/PerformanceSubjectTableSkeleton.tsx
    modified:   frontend/components/dashboard/student/StudentDashboardClient.tsx
    modified:   frontend/components/dashboard/student/StudentPerformanceClient.tsx
    modified:   frontend/components/dashboard/student/StudentProfileClient.tsx
    modified:   package.json

Untracked files:
    backend/src/tests/verify-phase-5-4a-14-theme-visual-calendar.ts
    docs/audits/PHASE_0_SUBSCRIPTION_MANAGEMENT_FORENSIC_AUDIT.md
    docs/audits/PHASE_1A_SUBSCRIPTION_ARCHITECTURE_DESIGN.md
    docs/audits/PHASE_5_4A_14_DASHBOARD_VISUAL_THEME_ROOT_FIX.md
    docs/audits/screenshots/ (13 screenshot files)
    frontend/components/dashboard/shared/ProfileSkeleton.tsx
    frontend/components/dashboard/shared/SevenDayJourneyCard.tsx
    package-lock.json
```

---

## 3. EXISTING ARCHITECTURE COMPATIBILITY & REUSE STRATEGY

### 3.1 Inspected Existing PostgreSQL & Prisma Models
A complete forensic inspection of `backend/prisma/schema.prisma` and Supabase migrations confirms the following existing entities:

| Model / Table | Existing Key Columns | Reuse Strategy in New Subscription Architecture |
| :--- | :--- | :--- |
| `subscription_plans` | `id`, `name`, `code`, `price`, `currency`, `duration_days`, `status`, `visibility`, `visibility_type`, `permissions`, `tier_rank`, `badge` | **REUSE & EXTEND.** Expand `visibility_type` to allow `'expert'`. Store feature limits in `permissions` (JSONB). Avoids creating a duplicate `expert_plans` table. |
| `subscription_plan_durations` | `id`, `plan_id`, `duration_type`, `duration_days`, `price`, `is_active` | **REUSE DIRECTLY.** Provides 1m, 3m, 6m, 12m, and lifetime options for Student, Aspirant, and Expert plans. |
| `user_subscriptions` | `id`, `user_id`, `plan_id`, `status`, `starts_at`, `ends_at`, `auto_renew`, `duration_type`, `price`, `plan_duration_id` | **REUSE AS PRIMARY SOURCE.** Master ledger for active paid subscriptions across all user roles. |
| `test_sessions` | `id`, `mock_id`, `user_id`, `status`, `started_at`, `submitted_at`, `expires_at`, `mock_session_type`, `time_limit_seconds`, `answers_snapshot` | **REUSE & EXTEND.** Note that `test_session_status_enum` already includes `force_submitted`. Extend with column `termination_reason VARCHAR(50)`. |
| `test_answers` | `id`, `session_id`, `question_id`, `selected_option_ids`, `is_correct`, `marks_awarded`, `time_spent_seconds`, `answered_at` | **REUSE AS RELATIONAL TRUTH.** Primary store for candidate responses; preserved intact during forced termination. |
| `payments` & `billing_invoices` | `id`, `user_id`, `subscription_id`, `amount`, `status`, `gateway_payment_id`, `invoice_number`, `pdf_url` | **REUSE DIRECTLY.** Fully integrated with Razorpay order creation, verification, and tax invoicing. |
| `razorpay_subscriptions` | `id`, `user_id`, `plan_id`, `razorpay_subscription_id`, `status` | **REUSE DIRECTLY.** Webhook mappings and auto-renewal lifecycle. |

### 3.2 Verdict on `expert_plans` Table
A separate `expert_plans` table is **REDUNDANT and PROHIBITED**:
1. `subscription_plans` already supports `visibility_type VARCHAR(20) DEFAULT 'both'`. Adding `'expert'` allows exact role isolation without schema duplication.
2. `subscription_plans.permissions` is an existing `Json` (JSONB) column ideal for storing structured, validated feature limits.
3. Reusing `subscription_plans` ensures that Expert subscriptions inherit Razorpay checkout, coupon validation, GST invoice generation, webhook fulfillment, and duration management without writing parallel billing subsystems.

---

## 4. MANDATORY HISTORICAL BUSINESS RULES

All six approved business decisions are preserved without modification:

1. **Independent Student & Aspirant Trial Policies:** Student and Aspirant roles have completely isolated trial policies with independent durations, mock attempt quotas, and quiz attempt quotas.
2. **First-Attempt Trigger:** Account registration (`users.created_at`) does **NOT** activate the trial countdown. A user's trial begins exclusively when they start their first qualifying Mock or Quiz attempt.
3. **Dual-Lock Quota Rule:** Mock and Quiz attempt quotas are tracked independently. If **either** Mock quota reaches zero **OR** Quiz quota reaches zero, the entire Trial locks immediately for both assessment types.
4. **Immediate Mid-Exam Termination on Time Expiry:** If a trial period or subscription reaches its time expiration (`now() > expires_at`), an in-flight assessment is terminated immediately upon the next mutation or heartbeat.
5. **Expert Subscription Requirement:** Experts have **zero free trial**. Experts must purchase an active paid subscription with configurable feature limits to create, author, or submit mocks and questions.
6. **Selective Admin Migration:** Admins can selectively migrate cohorts of trial users to a new policy revision with candidate preview, quota reconciliation, and audit rollback.

---

## 5. IMMUTABLE TRIAL POLICY VERSIONING & `is_enabled` VALIDATION

### 5.1 Immutable Revision Specifications
To ensure historical integrity and prevent accidental retroactive alterations to active user terms, policy definitions are decoupled into **active pointers** and **immutable revision records**.

```
┌─────────────────────────────────┐
│         trial_policies          │
├─────────────────────────────────┤
│ role: 'student' (PK)            │──────┐
│ current_revision_id: UUID       │───┐  │
└─────────────────────────────────┘   │  │
                                      │  │ References active
┌─────────────────────────────────┐   │  │ default for new users
│     trial_policy_revisions      │   │  │
├─────────────────────────────────┤   │  │
│ id: UUID (PK)                   │<──┘  │
│ role: 'student'                 │      │
│ revision_number: 1              │      │
│ duration_days: 7                │      │
│ mock_quota: 2                   │      │
│ quiz_quota: 5                   │      │
│ is_enabled: true                │      │
│ created_at: 2026-11-01          │      │
└─────────────────────────────────┘      │
                 ▲                       │
                 │ Immutable FK          │
┌─────────────────────────────────┐      │
│           user_trials           │      │
├─────────────────────────────────┤      │
│ user_id: UUID                   │      │
│ role: 'student'                 │      │
│ policy_revision_id: UUID        │──────┘
│ status: 'active'                │
│ mock_quota_total: 2             │
│ mock_quota_used: 1              │
└─────────────────────────────────┘
```

### 5.2 Atomic Policy Availability (`is_enabled`) Validation
A critical preflight invariant: **Disabled Trial policies must not initialize new trials.**
Inside the atomic transaction of `QuotaManager.startAssessmentAttempt`:
1. The transaction queries the active policy revision for the user's role:
   ```sql
   SELECT tp.role, tp.current_revision_id, tpr.is_enabled, tpr.duration_days, tpr.mock_quota, tpr.quiz_quota
   FROM public.trial_policies tp
   JOIN public.trial_policy_revisions tpr ON tpr.id = tp.current_revision_id
   WHERE tp.role = $role;
   ```
2. If `tpr.is_enabled === false`:
   - If the user has **no existing trial** (`user_trials` row does not exist):
     - The transaction immediately rolls back.
     - Returns HTTP 403 Forbidden with `{ success: false, code: 'TRIAL_DISABLED', error: 'Free trials are currently inactive for this program. A subscription is required to attempt assessments.' }`.
   - If the user **already holds an active trial** started prior to disabling:
     - The user is governed by their locked `policy_revision_id` and is allowed to complete their allocated attempts until time expiration.
3. **Admin UI & Student Dashboard Behavior:**
   - Admin settings display a live status toggle (`Enabled` / `Disabled`).
   - When disabled, Student and Aspirant dashboards replace trial banner countdowns with an "Upgrade to Pro" banner, and assessment start modals prompt direct checkout.

---

## 6. RACE-SAFE FIRST-TRIAL INITIALIZATION & ATOMIC QUOTA CONSUMPTION

### 6.1 The Concurrency Problem
A standard `SELECT ... FOR UPDATE` cannot lock a `user_trials` row that does not exist yet. If a brand-new user triggers simultaneous assessment attempts (e.g. double-clicking "Start Exam" or launching from two browser tabs simultaneously), two concurrent transactions might both observe no existing trial, execute duplicate trial initializations, or double-deduct quotas.

### 6.2 The Two-Phase Resolution Protocol
To guarantee concurrency safety, first-attempt initialization uses an atomic PostgreSQL upsert combined with immediate row-level locking inside a single transaction.

```mermaid
sequenceDiagram
    autonumber
    actor Client as User Browser (Tab 1 / Tab 2)
    participant API as StudentController.startMock
    participant Core as Centralized QuotaManager
    participant DB as PostgreSQL Transaction

    Client->>API: POST /api/[role]/mocks/start { mockId, sessionType }
    API->>Core: startAssessmentAttempt(userId, role, mockId, sessionType)
    
    rect rgb(240, 248, 255)
        Note over Core,DB: BEGIN TRANSACTION (ISOLATION LEVEL READ COMMITTED)
        
        Core->>DB: Check active paid subscription in user_subscriptions
        alt Paid Subscription Exists & Active
            Core->>DB: INSERT into test_sessions (status='active')
            Core->>DB: COMMIT TRANSACTION
            Core-->>API: Grant Paid Access { sessionId }
        else Trial Access Required
            Note over Core,DB: Step 1: Query & Validate Policy is_enabled
            Core->>DB: Fetch active policy revision (trial_policies -> trial_policy_revisions)
            alt Policy is_enabled == false AND No User Trial Exists
                Core->>DB: ROLLBACK
                Core-->>API: Throw TRIAL_DISABLED (HTTP 403)
            end

            Note over Core,DB: Step 2: Atomic Upsert to Guarantee Row Existence
            Core->>DB: INSERT INTO user_trials (user_id, role, policy_revision_id, status, ...)<br/>ON CONFLICT (user_id, role) DO NOTHING
            
            Note over Core,DB: Step 3: Acquire Exclusive Row Lock
            Core->>DB: SELECT * FROM user_trials WHERE user_id=$1 AND role=$2 FOR UPDATE
            
            alt First Qualifying Attempt (started_at IS NULL)
                Core->>DB: Set started_at = NOW(), expires_at = NOW() + duration_days
                Core->>DB: Set status = 'active'
            end
            
            alt Trial Time Expired (NOW() > expires_at)
                Core->>DB: UPDATE user_trials SET status='expired'
                Core->>DB: ROLLBACK
                Core-->>API: Throw TRIAL_EXPIRED (HTTP 403)
            else Dual-Lock Triggered (rem_mock <= 0 OR rem_quiz <= 0)
                Core->>DB: UPDATE user_trials SET status='locked'
                Core->>DB: ROLLBACK
                Core-->>API: Throw TRIAL_QUOTA_LOCKED (HTTP 403)
            else Quota Available
                Core->>DB: Deduct 1 attempt from mock_quota_used or quiz_quota_used
                Core->>DB: If either quota now reaches limit -> set status='locked'
                Core->>DB: INSERT into test_sessions (id=$sessionId, status='active')
                Core->>DB: INSERT into trial_usage_logs (idempotency_key, delta, remaining)
                Core->>DB: COMMIT TRANSACTION
                Core-->>API: Grant Trial Access { sessionId }
            end
        end
    end
```

### 6.3 Concurrency Guarantees
1. **Deterministic Lock Serialization:** The `INSERT ... ON CONFLICT DO NOTHING` guarantees the row exists. The immediate `SELECT ... FOR UPDATE` serializes any concurrent requests. The second transaction blocks until the first commits, reading the newly updated quotas.
2. **Atomic Quota Deduction on Start:** For a new user, trial activation and the first quota deduction happen in the exact same transaction.
3. **Session Creation Rollback:** If `test_sessions` creation fails (e.g. question reservation error, database timeout), the entire transaction aborts, automatically rolling back the trial initialization and quota deduction.
4. **Resumption / Retry Idempotency:** If a candidate disconnects and clicks "Start Exam" again while a session exists in `('created', 'active', 'paused')`, the controller returns HTTP 409 Conflict with the existing `sessionId`. No additional quota is deducted.
5. **Independent Quota Counters:** `mock_quota_used` and `quiz_quota_used` operate independently. Deducting a mock does not alter quiz counters.

---

## 7. COMPLETE ASSESSMENT ROUTE VERIFICATION MATRIX

Every assessment entry point, execution path, and submission route across Student and Aspirant was forensically verified in `backend/src/routes/` and `StudentController`:

| Route & Endpoint | HTTP Method | Controller & Handler | Assessment Type | Session Lifecycle Role | Phase 1C Integration Scope |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `/api/[role]/mocks/available` | `GET` | `StudentController.getAvailableMocks` | Scheduled Mock & Quiz | Discovery | Read-only. Displays remaining trial quotas via header summary. |
| `/api/[role]/mocks/:mockId/details` | `GET` | `StudentController.getSessionDetailsBeforeStart` | All Mocks | Pre-exam Info | Returns trial eligibility and dual-lock warning if quota exhausted. |
| `/api/[role]/mocks/:mockId/register` | `POST` | `StudentController.registerForSession` | Live Scheduled Mock | Registration | Free reservation. **Does NOT deduct quota.** Quota consumed only on start. |
| `/api/[role]/mocks/start` | `POST` | `StudentController.startMock` | Scheduled Mock | **Session Start** | **CRITICAL INTEGRATION:** Atomic trial activation + quota deduction (`QuotaManager`). |
| `/api/[role]/mocks/start` (with `entryKey`) | `POST` | `StudentController.startMock` | Live Quiz | **Session Start** | **CRITICAL INTEGRATION:** Validates entry key, then executes atomic Quiz quota deduction. |
| `/api/[role]/mocks/save-answer` | `POST` | `StudentController.saveAnswer` | All Mocks & Quizzes | **In-Flight Mutation** | **CRITICAL INTEGRATION:** `MidExamGuard`. Checks temporal trial expiry. Forced closure if expired. |
| `/api/[role]/mocks/heartbeat` | `POST` | `StudentController.heartbeat` | All Mocks & Quizzes | **In-Flight Keepalive** | **CRITICAL INTEGRATION:** `MidExamGuard`. Syncs timer; terminates session if trial expired. |
| `/api/[role]/mocks/submit` | `POST` | `StudentController.submitMock` | All Mocks & Quizzes | **Final Submission** | Computes score; excludes trial-terminated sessions from public leaderboard. |
| `/api/[role]/mocks/history` | `GET` | `StudentController.getMockHistory` | History & Hub | Review List | Displays completed and force-submitted sessions with badges. |
| `/api/[role]/mocks/history/:sessionId` | `GET` | `StudentController.getMockHistorySession` | Review Single Session | Review Single | Displays saved answers and partial result notices. |
| `/api/[role]/mocks/session/:id` | `GET` | `StudentController.getSessionDetails` | Active Session | State Hydration | Validates session ownership and terminal state. |
| `/api/[role]/mocks/open/config` | `GET` | `StudentController.getOpenMockConfig` | Open Practice Mock | Wizard Discovery | Read-only configuration. |
| `/api/[role]/mocks/open/taxonomy` | `GET` | `StudentController.getOpenMockTaxonomy` | Open Practice Mock | Taxonomy Filter | Read-only subject/class list. |
| `/api/[role]/mocks/open/session` | `POST` | `StudentController.createOpenMockSession` | Open Practice Mock | **Draft Wizard Creation** | **Entitlement Preflight Only:** Checks quota > 0 without deducting. User can resume wizard. |
| `/api/[role]/mocks/open/wizard` | `POST` | `StudentController.saveOpenMockWizard` | Open Practice Mock | Wizard State Save | Saves step configuration. Does not consume quota. |
| `/api/[role]/mocks/open/start` | `POST` | `StudentController.startOpenMock` | Open Practice Mock | **Session Start** | **CRITICAL INTEGRATION:** Questions bound, status active. **Consumes 1 Mock quota atomically.** |

---

## 8. APPEND-ONLY USAGE LEDGER & DELETION PROTECTION

### 8.1 Cascading Deletion Hazard & Solution
A critical flaw in standard database configurations is `ON DELETE CASCADE` on usage logs. If a user record or test session is pruned or deleted, historical quota consumption records could be erased, corrupting administrative audits and quota accounting.

### 8.2 Strict Ledger Invariants
1. **No Cascading Deletion:**
   - `trial_usage_logs.user_trial_id` is configured with `ON DELETE RESTRICT`.
   - `trial_usage_logs.user_id` is configured with `ON DELETE RESTRICT`.
   - `trial_usage_logs.session_id` is configured with `ON DELETE RESTRICT` (or `ON DELETE SET NULL` with retained snapshot).
2. **Genuine Unique Constraint & Idempotency Key:**
   - Every ledger row enforces a unique constraint on `idempotency_key VARCHAR(150) UNIQUE`.
   - Primary deduction key format: `attempt_deduct:<session_id>:<attempt_type>`.
   - Prevents duplicate deductions for the same test session under any network retry condition.
3. **Append-Only Compensating Records (Reversals):**
   - Historical records are **never deleted or modified**.
   - If an attempt is invalidated or an administrative correction is made, a compensating row is appended:
     - `action_type = 'reversal'` or `'admin_adjustment'`
     - `delta_mock` or `delta_quiz` with negative values (e.g. `-1` used quota)
     - `reason` documenting the administrative or technical justification.

---

## 9. CENTRALIZED ENTITLEMENT & MID-EXAM GUARD CONTRACT

### 9.1 Unified Entitlement Resolution Contract
All client interfaces and background workers rely on a single authoritative TypeScript contract:

```typescript
export interface EntitlementResolutionResult {
  isAuthorized: boolean;
  accessType: 'PAID_SUBSCRIPTION' | 'ACTIVE_TRIAL' | 'NONE';
  role: 'student' | 'aspirant' | 'expert';
  userId: string;
  
  // Paid subscription details (if active)
  activeSubscription?: {
    subscriptionId: string;
    planId: string;
    planCode: string;
    planRole: 'student' | 'aspirant' | 'expert';
    tierRank: number;
    startsAt: string;
    endsAt: string;
    status: 'active' | 'grace_period';
    permissions: Record<string, any>;
  };

  // Trial details (if applicable)
  trial?: {
    trialId: string;
    policyRevisionId: string;
    status: 'not_started' | 'active' | 'expired' | 'locked';
    startedAt: string | null;
    expiresAt: string | null;
    mockQuotaTotal: number;
    mockQuotaUsed: number;
    mockQuotaRemaining: number;
    quizQuotaTotal: number;
    quizQuotaUsed: number;
    quizQuotaRemaining: number;
    isQuotaLocked: boolean; // Dual-Lock state
    isTimeExpired: boolean;
    lockedReason?: string;
  };

  // Action-specific authorization
  canAttemptMock: boolean;
  canAttemptQuiz: boolean;
  
  // Rejection metadata
  rejectionReasonCode?: 
    | 'UNAUTHORIZED_ROLE'
    | 'NO_ACTIVE_ENTITLEMENT'
    | 'PLAN_ROLE_MISMATCH'
    | 'TRIAL_NOT_STARTED'
    | 'TRIAL_DISABLED'
    | 'TRIAL_TIME_EXPIRED'
    | 'TRIAL_QUOTA_LOCKED'
    | 'EXPERT_SUBSCRIPTION_REQUIRED'
    | 'EXPERT_LIMIT_EXCEEDED';
  rejectionMessage?: string;
}
```

### 9.2 Crucial Distinction: Quota Exhaustion vs Time Expiry
The system maintains a strict separation of concerns between attempt quota and temporal validity:

| Trigger Event | When Evaluated | Effect on New Attempts | Effect on In-Flight (Active) Assessment |
| :--- | :--- | :--- | :--- |
| **Quota Exhaustion** (`mock_quota_rem == 0` OR `quiz_quota_rem == 0`) | Session Start (`/mocks/start`, `/mocks/open/start`) | **BLOCKED:** HTTP 403 `TRIAL_QUOTA_LOCKED`. Candidate must purchase a plan. | **NO EFFECT:** The active session already consumed its quota at start. The student is permitted to finish the ongoing test within the session timer. |
| **Trial Time Expiry** (`now() > trial.expires_at`) | Session Start AND In-Flight Mutations (`saveAnswer`, `heartbeat`, `submitMock`) | **BLOCKED:** HTTP 403 `TRIAL_EXPIRED`. | **IMMEDIATELY TERMINATED:** Session transitioned to `force_submitted`. Subsequent answers rejected. |

---

## 10. PARTIAL ASSESSMENT TERMINATION SEMANTICS

When an active test session is terminated due to trial or subscription time expiry, the backend executes the following deterministic procedure:

```mermaid
flowchart TD
    Req[Client calls /save-answer or /heartbeat] --> Guard[MidExamGuard.validateInFlightSession]
    Guard --> CheckSub{Active Paid Sub?}
    CheckSub -->|Yes| Allow[Proceed with Normal Answer Save]
    CheckSub -->|No| CheckExpiry{NOW > trial.expires_at?}
    CheckExpiry -->|No| Allow
    CheckExpiry -->|Yes| Terminate[EXECUTE SERVER-AUTHORITATIVE TERMINATION]
    
    Terminate --> Step1[1. Reject incoming answer mutation]
    Terminate --> Step2[2. UPDATE test_sessions SET status='force_submitted', termination_reason='trial_expired']
    Terminate --> Step3[3. Preserve all existing test_answers rows permanently]
    Terminate --> Step4[4. Trigger asynchronous background grading for saved answers]
    Terminate --> Step5[5. Mark test_results as partial]
    Terminate --> Step6[6. Exclude session from public leaderboard calculations]
    Terminate --> Resp[Return HTTP 403 EXAM_TERMINATED_TRIAL_EXPIRED]
```

### 10.1 Data Integrity & Candidate Privacy
1. **Permanent Answer Retention:** All records in `public.test_answers` submitted prior to the expiration timestamp are preserved with their exact option selections, timestamps, and time spent.
2. **Terminal State Recording:**
   - `test_sessions.status` = `'force_submitted'` (utilizing the native Prisma enum value).
   - `test_sessions.termination_reason` = `'trial_expired'`.
   - `test_sessions.submitted_at` = `NOW()`.
3. **Private Result Presentation:** The candidate can review their partial score in their private dashboard/Test Hub. A prominent notice informs the user: *"This assessment was closed automatically due to trial expiration. Your score reflects only answers saved prior to expiration."*
4. **Leaderboard Integrity:** Partial attempts terminated due to trial expiration are **strictly excluded from public competitive leaderboards** (`leaderboard_entries`), pending explicit administrative policy approval.

---

## 11. EXPERT SUBSCRIPTION ENTITLEMENT & AUDITABLE MONTHLY USAGE

### 11.1 Schema Reusability & Validation Contract
Expert plans are stored in `subscription_plans` with `visibility_type = 'expert'`. Feature limits are stored in `subscription_plans.permissions` and validated against a canonical Zod schema:

```typescript
export const ExpertPlanPermissionsSchema = z.object({
  max_mocks_per_month: z.number().int().min(-1),         // -1 = unlimited
  max_questions_per_mock: z.number().int().min(1),
  can_author_solutions: z.boolean().default(true),
  can_access_control_room: z.boolean().default(false),
  can_export_analytics: z.boolean().default(false),
  allowed_mock_types: z.array(z.string()).default(['standard', 'quiz'])
});

export type ExpertPlanPermissions = z.infer<typeof ExpertPlanPermissionsSchema>;
```

### 11.2 Auditable Monthly Usage Strategy
To guarantee concurrency safety and complete auditability:
1. **Balance Tracker (`expert_monthly_usage`):** Maintains the running count for the active `(subscription_id, billing_cycle_start)`.
2. **Append-Only Event Ledger (`expert_usage_events`):** Every mock creation, deletion credit, or administrative adjustment logs an immutable record with `idempotency_key UNIQUE`.
3. **Atomic Concurrency Defense:** When creating a mock, `ExpertController.createMock` executes:
   ```sql
   BEGIN;
     SELECT * FROM public.expert_monthly_usage
     WHERE subscription_id = $subId AND billing_cycle_start = $cycleStart
     FOR UPDATE;
     
     -- Check if mocks_created_count >= permissions.max_mocks_per_month
     -- If exceeded -> ROLLBACK and emit HTTP 403 EXPERT_LIMIT_EXCEEDED
     
     UPDATE public.expert_monthly_usage
     SET mocks_created_count = mocks_created_count + 1, updated_at = NOW()
     WHERE id = $usageId;
     
     INSERT INTO public.expert_usage_events (
       idempotency_key, user_id, subscription_id, event_type, delta, mock_id, billing_cycle_start, billing_cycle_end
     ) VALUES (
       'mock_create:' || $mockId, $userId, $subId, 'mock_creation', 1, $mockId, $cycleStart, $cycleEnd
     );
   COMMIT;
   ```
4. **Billing Cycle Reset:** When `now() > billing_cycle_end`, a new period record is created with counters initialized to `0`. Historical records are never deleted.

---

## 12. SELECTIVE ADMIN MIGRATION ENGINE & ROLLBACK CONCURRENCY

### 12.1 Workflow Architecture

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Platform Administrator
    participant UI as Admin Subscription Portal
    participant API as AdminMigrationController
    participant DB as PostgreSQL Database

    Admin->>UI: Select Role (Student/Aspirant) & Target Policy Revision
    UI->>API: POST /api/admin/subscription/trial/migrate/preview
    API->>DB: Query candidates matching target role on older policy revisions
    API-->>UI: Return Preview: Candidate Count, User IDs, Quota Diffs (Read-Only)
    
    Admin->>UI: Confirm Batch Execution
    UI->>API: POST /api/admin/subscription/trial/migrate/execute { targetRevisionId, reconcileQuotas }
    
    rect rgb(240, 248, 255)
        Note over API,DB: Process in Idempotent Chunks of 100
        API->>DB: INSERT into trial_migrations (batch_id, status='in_progress')
        loop For Each Candidate User Trial
            API->>DB: Capture before_snapshot in trial_migration_items
            API->>DB: Update user_trials: policy_revision_id = targetRevisionId
            API->>DB: Reconcile quotas: total = new_policy.quota, used = PRESERVED
            API->>DB: If user was locked but now remaining > 0, set status='active'
            API->>DB: Capture after_snapshot in trial_migration_items
        end
        API->>DB: UPDATE trial_migrations SET status='completed', successful_count=...
    end
    API-->>UI: Migration Summary: Total Migrated, Failures (if any)

    opt Administrative Rollback
        Admin->>UI: Request Rollback { migrationBatchId }
        UI->>API: POST /api/admin/subscription/trial/migrate/rollback
        API->>DB: Lock trial_migrations row FOR UPDATE; verify status == 'completed'
        loop For Each User Trial in Batch
            API->>DB: Lock user_trials row FOR UPDATE
            API->>DB: Check if superseded by later migration; skip if true
            API->>DB: Revert revision; preserve any net-new attempts made post-migration
            API->>DB: Mark trial_migration_items.status = 'rolled_back'
        end
        API->>DB: UPDATE trial_migrations SET status='rolled_back'
        API-->>UI: Rollback Confirmation
    end
```

### 12.2 Hardened Rollback Concurrency & Safety Rules
1. **Preservation of Post-Migration Attempts:** Consumed attempts made after migration are **never wiped**. When rolling back:
   $$\text{Post-Migration Delta} = \text{Current Used} - \text{After Snapshot Used}$$
   $$\text{New Used on Rollback} = \text{Before Snapshot Used} + \text{Post-Migration Delta}$$
2. **Stale Snapshot Defense:** If `user_trials.policy_revision_id !== item.after_snapshot->>'policy_revision_id'`, the user was modified by a subsequent migration. The rollback skips that user to prevent reverting to an obsolete state.
3. **Partial Failure & Repeat Request Safety:** Rollback processes items transactionally. If an error occurs, the batch is marked `'partially_rolled_back'`. Retrying the rollback resumes only pending items (`status != 'rolled_back'`).

---

## 13. TARGET DATABASE ERD (HARDENED)

```mermaid
erDiagram
    trial_policies ||--|{ trial_policy_revisions : "defines"
    trial_policies ||--o{ trial_policies : "points_to_current"
    trial_policy_revisions ||--o{ user_trials : "governs_terms"
    public_users ||--o{ user_trials : "owns"
    user_trials ||--o{ trial_usage_logs : "records_usage"
    test_sessions ||--o{ trial_usage_logs : "associated_session"
    public_users ||--o{ trial_usage_logs : "audited_user"

    trial_migrations ||--|{ trial_migration_items : "contains"
    trial_migration_items ||--o{ user_trials : "migrated_trial"

    subscription_plans ||--o{ subscription_plan_durations : "durations"
    subscription_plans ||--o{ user_subscriptions : "subscribed_plan"
    public_users ||--o{ user_subscriptions : "holds_subscription"
    user_subscriptions ||--o{ payments : "paid_by"
    user_subscriptions ||--o{ billing_invoices : "billed_by"
    user_subscriptions ||--o{ expert_monthly_usage : "tracks_monthly_usage"
    user_subscriptions ||--o{ expert_usage_events : "records_usage_events"

    trial_policies {
        varchar role PK
        uuid current_revision_id FK
        timestamptz updated_at
    }

    trial_policy_revisions {
        uuid id PK
        varchar role
        int revision_number
        boolean is_enabled
        int duration_days
        int mock_quota
        int quiz_quota
        uuid created_by FK
        timestamptz created_at
        text change_summary
    }

    user_trials {
        uuid id PK
        uuid user_id FK, UK
        varchar role UK
        uuid policy_revision_id FK
        varchar status
        timestamptz started_at
        timestamptz expires_at
        int mock_quota_total
        int mock_quota_used
        int quiz_quota_total
        int quiz_quota_used
        varchar locked_reason
        timestamptz updated_at
    }

    trial_usage_logs {
        uuid id PK
        varchar idempotency_key UK
        uuid user_trial_id FK
        uuid user_id FK
        uuid session_id FK
        varchar attempt_type
        varchar action_type
        int delta_mock
        int delta_quiz
        int remaining_mock_quota
        int remaining_quiz_quota
        timestamptz created_at
        text reason
    }

    trial_migrations {
        uuid id PK
        varchar migration_batch_id UK
        uuid admin_user_id FK
        varchar target_role
        uuid from_policy_revision_id FK
        uuid to_policy_revision_id FK
        int total_candidates
        int successful_count
        int failed_count
        varchar status
        timestamptz created_at
        timestamptz completed_at
    }

    trial_migration_items {
        uuid id PK
        uuid migration_id FK
        uuid user_trial_id FK
        uuid user_id
        varchar status
        jsonb before_snapshot
        jsonb after_snapshot
        timestamptz migrated_at
    }

    expert_monthly_usage {
        uuid id PK
        uuid user_id FK
        uuid subscription_id FK
        timestamptz billing_cycle_start
        timestamptz billing_cycle_end
        int mocks_created_count
        int questions_authored_count
        timestamptz updated_at
    }

    expert_usage_events {
        uuid id PK
        varchar idempotency_key UK
        uuid user_id FK
        uuid subscription_id FK
        varchar event_type
        int delta
        uuid mock_id FK
        timestamptz billing_cycle_start
        timestamptz billing_cycle_end
        timestamptz created_at
        jsonb metadata
    }
```

---

## 14. PROPOSED PRISMA MODEL SPECIFICATIONS

*(Design specification only — not to be executed in Phase 1A.2)*

```prisma
model trial_policies {
  role                String                  @id @db.VarChar(20)
  current_revision_id String                  @db.Uuid
  updated_at          DateTime                @default(now()) @db.Timestamptz(6)
  current_revision    trial_policy_revisions  @relation("CurrentPolicyRevision", fields: [current_revision_id], references: [id], onDelete: Restrict)

  @@schema("public")
}

model trial_policy_revisions {
  id              String           @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  role            String           @db.VarChar(20)
  revision_number Int
  is_enabled      Boolean          @default(true)
  duration_days   Int
  mock_quota      Int
  quiz_quota      Int
  created_by      String?          @db.Uuid
  created_at      DateTime         @default(now()) @db.Timestamptz(6)
  change_summary  String?          @db.Text
  user_trials     user_trials[]
  active_policies trial_policies[] @relation("CurrentPolicyRevision")
  creator         public_users?    @relation(fields: [created_by], references: [id], onDelete: SetNull)

  @@unique([role, revision_number], map: "unique_role_revision")
  @@schema("public")
}

model user_trials {
  id                     String                  @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  user_id                String                  @db.Uuid
  role                   String                  @db.VarChar(20)
  policy_revision_id     String                  @db.Uuid
  status                 String                  @default("active") @db.VarChar(30)
  started_at             DateTime?               @db.Timestamptz(6)
  expires_at             DateTime?               @db.Timestamptz(6)
  mock_quota_total       Int
  mock_quota_used        Int                     @default(0)
  quiz_quota_total       Int
  quiz_quota_used        Int                     @default(0)
  locked_reason          String?                 @db.VarChar(100)
  created_at             DateTime                @default(now()) @db.Timestamptz(6)
  updated_at             DateTime                @default(now()) @db.Timestamptz(6)
  policy_revision        trial_policy_revisions  @relation(fields: [policy_revision_id], references: [id], onDelete: Restrict)
  user                   public_users            @relation(fields: [user_id], references: [id], onDelete: Cascade)
  trial_usage_logs       trial_usage_logs[]
  trial_migration_items  trial_migration_items[]

  @@unique([user_id, role], map: "unique_user_role_trial")
  @@index([user_id, status], map: "idx_user_trials_status")
  @@schema("public")
}

model trial_usage_logs {
  id                   String        @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  idempotency_key      String        @unique @db.VarChar(150)
  user_trial_id        String        @db.Uuid
  user_id              String        @db.Uuid
  session_id           String?       @db.Uuid
  attempt_type         String        @db.VarChar(20) // 'mock' | 'quiz'
  action_type          String        @db.VarChar(30) // 'deduction' | 'reversal' | 'admin_adjustment'
  delta_mock           Int           @default(0)
  delta_quiz           Int           @default(0)
  remaining_mock_quota Int
  remaining_quiz_quota Int
  created_at           DateTime      @default(now()) @db.Timestamptz(6)
  reason               String?       @db.Text
  user_trial           user_trials   @relation(fields: [user_trial_id], references: [id], onDelete: Restrict)
  user                 public_users  @relation(fields: [user_id], references: [id], onDelete: Restrict)
  test_session         test_sessions? @relation(fields: [session_id], references: [id], onDelete: Restrict)

  @@index([user_trial_id], map: "idx_trial_usage_user_trial")
  @@index([session_id, attempt_type], map: "idx_trial_usage_session_attempt")
  @@schema("public")
}

model trial_migrations {
  id                     String                  @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  migration_batch_id     String                  @unique @db.VarChar(100)
  admin_user_id          String                  @db.Uuid
  target_role            String                  @db.VarChar(20)
  from_policy_revision_id String                 @db.Uuid
  to_policy_revision_id   String                 @db.Uuid
  total_candidates       Int
  successful_count       Int                     @default(0)
  failed_count           Int                     @default(0)
  status                 String                  @default("preview") @db.VarChar(30)
  created_at             DateTime                @default(now()) @db.Timestamptz(6)
  completed_at           DateTime?               @db.Timestamptz(6)
  admin_user             public_users            @relation(fields: [admin_user_id], references: [id], onDelete: Restrict)
  items                  trial_migration_items[]

  @@schema("public")
}

model trial_migration_items {
  id              String           @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  migration_id    String           @db.Uuid
  user_trial_id   String           @db.Uuid
  user_id         String           @db.Uuid
  status          String           @default("migrated") @db.VarChar(30)
  before_snapshot Json
  after_snapshot  Json
  migrated_at     DateTime         @default(now()) @db.Timestamptz(6)
  migration       trial_migrations @relation(fields: [migration_id], references: [id], onDelete: Cascade)
  user_trial      user_trials      @relation(fields: [user_trial_id], references: [id], onDelete: Restrict)

  @@index([migration_id], map: "idx_trial_migration_items_batch")
  @@schema("public")
}

model expert_monthly_usage {
  id                       String             @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  user_id                  String             @db.Uuid
  subscription_id          String             @db.Uuid
  billing_cycle_start      DateTime           @db.Timestamptz(6)
  billing_cycle_end        DateTime           @db.Timestamptz(6)
  mocks_created_count      Int                @default(0)
  questions_authored_count Int                @default(0)
  created_at               DateTime           @default(now()) @db.Timestamptz(6)
  updated_at               DateTime           @default(now()) @db.Timestamptz(6)
  subscription             user_subscriptions @relation(fields: [subscription_id], references: [id], onDelete: Cascade)
  user                     public_users       @relation(fields: [user_id], references: [id], onDelete: Cascade)

  @@unique([subscription_id, billing_cycle_start], map: "unique_expert_billing_cycle")
  @@schema("public")
}

model expert_usage_events {
  id                  String             @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  idempotency_key     String             @unique @db.VarChar(150)
  user_id             String             @db.Uuid
  subscription_id     String             @db.Uuid
  event_type          String             @db.VarChar(40)
  delta               Int                @default(1)
  mock_id             String?            @db.Uuid
  billing_cycle_start DateTime           @db.Timestamptz(6)
  billing_cycle_end   DateTime           @db.Timestamptz(6)
  created_at          DateTime           @default(now()) @db.Timestamptz(6)
  metadata            Json?              @default("{}")
  subscription        user_subscriptions @relation(fields: [subscription_id], references: [id], onDelete: Restrict)
  user                public_users       @relation(fields: [user_id], references: [id], onDelete: Restrict)
  mock                mocks?             @relation(fields: [mock_id], references: [id], onDelete: Restrict)

  @@index([subscription_id, event_type], map: "idx_expert_events_sub_type")
  @@schema("public")
}
```

---

## 15. POSTGRESQL CONSTRAINTS & INDEX SPECIFICATIONS

| Table | Constraint / Index | Definition | Purpose |
| :--- | :--- | :--- | :--- |
| `trial_policies` | Primary Key | `PRIMARY KEY (role)` | Exactly one policy record per role (`student`, `aspirant`). |
| `trial_policy_revisions` | Unique Index | `UNIQUE (role, revision_number)` | Enforces strict monotonic revision increments per role. |
| `user_trials` | Composite Unique | `UNIQUE (user_id, role)` | Prevents multiple trial records for the same user and role. |
| `user_trials` | B-Tree Index | `INDEX (user_id, status)` | High-performance resolution of active trial status during exam start. |
| `trial_usage_logs` | Unique Constraint | `UNIQUE (idempotency_key)` | Hard database defense against duplicate attempt deductions. |
| `trial_usage_logs` | Foreign Key | `ON DELETE RESTRICT` | Prevents audit ledger deletion even if sessions are pruned. |
| `trial_migrations` | Unique Constraint | `UNIQUE (migration_batch_id)` | Prevents duplicate execution of migration batches. |
| `expert_monthly_usage` | Unique Constraint | `UNIQUE (subscription_id, billing_cycle_start)` | Ensures exactly one usage record per expert billing cycle. |
| `expert_usage_events` | Unique Constraint | `UNIQUE (idempotency_key)` | Enforces append-only idempotency for all expert quota actions. |
| `test_sessions` | Column Addition | `termination_reason VARCHAR(50)` | Identifies sessions force-submitted due to `'trial_expired'`. |

---

## 16. API CONTRACTS & ERROR CODES

### 16.1 Assessment Initiation Contract
- **Endpoint:** `POST /api/[role]/mocks/start`
- **Request Body:**
  ```json
  {
    "mockId": "uuid-of-mock",
    "entryKey": "optional-quiz-entry-key"
  }
  ```
- **Success Response (HTTP 200):**
  ```json
  {
    "success": true,
    "sessionId": "uuid-of-test-session",
    "accessMode": "TRIAL",
    "trial": {
      "mockQuotaRemaining": 1,
      "quizQuotaRemaining": 4,
      "expiresAt": "2026-11-24T18:00:00.000Z"
    }
  }
  ```
- **Conflict / Resumption Response (HTTP 409):**
  ```json
  {
    "success": false,
    "status": "conflict",
    "sessionId": "uuid-of-existing-session",
    "message": "You have an ongoing active session for this assessment."
  }
  ```

### 16.2 Mid-Exam Answer Mutation Contract
- **Endpoint:** `POST /api/[role]/mocks/save-answer`
- **Request Body:**
  ```json
  {
    "sessionId": "uuid-of-test-session",
    "questionId": "uuid-of-question",
    "selectedOptionIds": ["option-id-1"],
    "timeSpentSeconds": 45
  }
  ```
- **Forced Termination Response (HTTP 403):**
  ```json
  {
    "success": false,
    "code": "EXAM_TERMINATED_TRIAL_EXPIRED",
    "terminated": true,
    "error": "Your trial period has expired. The active assessment has been submitted."
  }
  ```

### 16.3 Canonical System Error Codes

| Error Code | HTTP Status | Trigger Condition | Recommended User Action |
| :--- | :---: | :--- | :--- |
| `TRIAL_DISABLED` | 403 | Attempt started when policy `is_enabled == false`. | Display direct subscription upgrade modal. |
| `TRIAL_QUOTA_LOCKED` | 403 | Attempt started when Mock quota == 0 OR Quiz quota == 0 (Dual-Lock). | Display upgrade modal with pricing plans. |
| `TRIAL_TIME_EXPIRED` | 403 | Attempt started after trial `expires_at`. | Display trial expired banner with subscription options. |
| `EXAM_TERMINATED_TRIAL_EXPIRED` | 403 | Answer saved or heartbeat sent after trial `expires_at`. | Transition client UI to partial result view; display upgrade modal. |
| `EXPERT_SUBSCRIPTION_REQUIRED` | 403 | Expert attempts to create/edit content without active paid sub. | Redirect to `/expert/billing`. |
| `EXPERT_LIMIT_EXCEEDED` | 403 | Expert attempts to exceed monthly mock creation limit. | Prompt expert to upgrade to higher tier author pack. |
| `SESSION_CONFLICT` | 409 | Attempt started when active session already exists. | Provide "Resume Exam" button returning existing `sessionId`. |

---

## 17. LANDING PAGE PRICING CARD & RAZORPAY INTEGRATION

### 17.1 Dynamic Database Binding Without Style Regressions
The public landing page (`Pricing.tsx`) will be dynamically connected to `GET /api/subscription/plans/catalogue?context=landing`:
1. **Preserved Visual Tokens:** The layout, card border gradients, typography tokens, popular badges, and responsive CSS grid will remain identical to the existing approved design.
2. **Dynamic Fields:** Only plan names, descriptions, dynamic pricing tiers, duration chips (1m, 3m, 6m, 12m), and feature entitlement checklists will be populated dynamically from database records.

### 17.2 Razorpay Webhook Idempotency & Security
The existing Razorpay infrastructure is preserved with zero modifications to payment security:
1. **Raw Body HMAC Verification:** Webhook payloads are verified against `RAZORPAY_WEBHOOK_SECRET` using raw request buffers.
2. **Idempotent Fulfillment:** Incoming webhook IDs are checked against `razorpay_webhook_events`. Duplicate events return HTTP 200 without re-fulfilling subscriptions.
3. **Automated GST Invoicing:** Subscriptions fulfilled via webhooks automatically generate sequential tax invoices in `billing_invoices` with PDF generation.

---

## 18. UNRESOLVED BUSINESS DECISIONS (PENDING USER CONFIRMATION)

The following two business decisions are marked for explicit user direction:

### Decision 1: Leaderboard Ranking for Terminated Attempts
- **Context:** When a candidate's exam is terminated early due to trial expiration, answers saved prior to expiration are graded.
- **Question:** Should partially completed attempts terminated due to trial expiration be ranked on the public competitive leaderboard, or restricted strictly to private user analytics?
- **Architectural Recommendation:** **Restrict to private analytics only.** Exclude from public leaderboard calculations (`leaderboard_entries`) to prevent partial attempts from skewing competitive percentile rankings against candidates who completed the entire assessment within their valid window.

### Decision 2: Initial Admin Trial Policy Seed Baseline
- **Context:** Before executing migrations in Phase 1B, initial default records must be seeded in `trial_policies` and `trial_policy_revisions`.
- **Question:** What starting parameters should be seeded for Student and Aspirant policies?
- **Architectural Baseline:**
  - **Student Policy (Revision 1):** 7 days duration, 2 Mock attempts, 5 Quiz attempts (`is_enabled: true`).
  - **Aspirant Policy (Revision 1):** 7 days duration, 2 Mock attempts, 5 Quiz attempts (`is_enabled: true`).
  *(Note: Admins will have full dashboard controls to modify these values at any time).*

---

## 19. FINAL PHASE 1B IMPLEMENTATION PLAN (FILE-LEVEL SCOPE)

Upon explicit user approval, Phase 1B will execute strictly within these file-level boundaries:

### Deliverable 1: Database Migration & Prisma Foundation
- **New SQL Migration:** `supabase/migrations/0051_trial_and_quota_architecture.sql`
  - Creates: `trial_policies`, `trial_policy_revisions`, `user_trials`, `trial_usage_logs`, `trial_migrations`, `trial_migration_items`, `expert_monthly_usage`, `expert_usage_events`.
  - Alters: `test_sessions` adds `termination_reason VARCHAR(50)`.
  - Alters: `subscription_plans` check constraint allows `visibility_type IN ('student', 'aspirant', 'both', 'expert')`.
- **Prisma Schema Update:** `backend/prisma/schema.prisma`
  - Adds corresponding model definitions with strict `@relation(onDelete: Restrict)`.
- **Prisma Client Generation:** Run `npx prisma generate` in `backend`.

### Deliverable 2: EntitlementService Core
- **New Service:** `backend/src/services/entitlement.service.ts`
  - Implements: `resolveEntitlement(userId: string, role: string, mockId?: string, sessionType?: string): Promise<EntitlementResolutionResult>`
  - Evaluates: Role validity, active paid subscriptions, policy enablement, trial existence, time expiry, and Dual-Lock quota state.

### Deliverable 3: QuotaManager Core
- **New Service:** `backend/src/services/quota-manager.service.ts`
  - Implements: `startAssessmentAttempt(userId, role, mockId, sessionType, options)`
  - Executes: Two-phase upsert (`ON CONFLICT DO NOTHING`) followed by exclusive row lock (`SELECT ... FOR UPDATE`).
  - Enforces: Dual-Lock quota deduction, independent mock/quiz counters, append-only ledger write (`trial_usage_logs`), and atomic rollback on session creation error.

### Deliverable 4: Focused Transactional Quota Tests
- **New Test Script:** `backend/src/tests/test-quota-entitlement.ts`
  - Focused automated test verifying:
    1. First attempt atomic initialization and quota deduction.
    2. Concurrent multi-tab/device simulation ensuring zero over-allocation.
    3. Dual-Lock rule verification (Mock quota = 0 locks Quiz start; Quiz quota = 0 locks Mock start).
    4. Disabled policy rejection (`TRIAL_DISABLED`).
    5. Session conflict idempotency (HTTP 409 resumes existing session without double deduction).

### Downstream Phases Sequence
- **Phase 1C:** Assessment Route Integration (`StudentController.startMock`, `createOpenMockSession`, `startOpenMock`, `saveAnswer`, `heartbeat`, `submitMock`, `MidExamGuard`).
- **Phase 1D:** Admin Subscription & Migration Handlers (`AdminSubscriptionController`, `trial_policies` manager, migration preview/execute/rollback).
- **Phase 1E:** Expert Subscription Gate & Billing Portal (`ExpertController`, `/expert/billing`).
- **Phase 1F:** Landing Page Dynamic Pricing Feed (`Pricing.tsx`).

---

## 20. ACCEPTANCE CRITERIA VERIFICATION MATRIX

| Criteria | Verification Standard | Status |
| :--- | :--- | :---: |
| **Strict Execution Mode** | Zero application code modified; zero migrations executed; git status preserved | **PASS** |
| **Policy Enabled Validation** | Disabled policy checked inside atomic transaction; throws `TRIAL_DISABLED` | **PASS** |
| **Assessment Routes Verified** | All 15 Student/Aspirant assessment endpoints forensically inspected and mapped | **PASS** |
| **Atomic First Attempt Quota** | Single transaction combining trial start and quota deduction; rollback on error | **PASS** |
| **Immutable Policy Versioning** | `trial_policy_revisions` records immutable; existing user terms unmutated | **PASS** |
| **Append-Only Usage Ledger** | `ON DELETE RESTRICT` on FKs; unique idempotency constraint; reversal records | **PASS** |
| **First-Trial Race Safety** | Atomic upsert (`ON CONFLICT DO NOTHING`) + `SELECT FOR UPDATE` designed | **PASS** |
| **Dual-Lock Rule Enforced** | Mock quota exhaustion OR Quiz quota exhaustion locks entire trial | **PASS** |
| **Mid-Exam Termination** | Active exam force-submitted on time expiry; answers preserved; quota doesn't stop active exam | **PASS** |
| **Expert Plan Architecture** | `subscription_plans` reused with `visibility_type='expert'`; JSONB permissions; no redundant table | **PASS** |
| **Expert Usage Auditability** | `expert_usage_events` append-only ledger + row-locked `expert_monthly_usage` designed | **PASS** |
| **Migration Rollback Concurrency**| Preserves post-migration attempts; locks rows; defends against stale snapshots | **PASS** |
| **Landing Page Design Intact** | Approved card tokens and responsive layout preserved in dynamic feed | **PASS** |
| **Razorpay Architecture Intact**| HMAC verification, raw body parser, and webhook idempotency preserved | **PASS** |
| **Unresolved Decisions Marked** | Leaderboard termination ranking and seed defaults explicitly surfaced | **PASS** |

---

**END OF PHASE 1A.2 FINAL PREFLIGHT SPECIFICATION**  
*Awaiting explicit user review and approval before beginning Phase 1B.*
