# STUDENT & ASPIRANT DASHBOARD BACKEND FORENSIC REPORT
**Author: Antigravity pair-programming assistant**
**Date: August 25, 2026**

---

## 1. Forensic Comparison: Old Stack vs. New Next.js Stack

| Architectural Domain | Old Stack (PHP/HTML) | New Next.js Stack (React/Supabase) |
| :--- | :--- | :--- |
| **User Identity** | Derived from custom PHP Session cookie (`$_SESSION['user_id']`). | Derived from secure client cookies verified server-side via Supabase Auth (`supabase.auth.getUser()`). |
| **Mock Selection** | Static dropdown lists on `student-dashboard.html` invoking XHR request. | Dynamic modal fetching live mocks matching user roles from `/api/student/mocks/available`. |
| **Session Starting API** | POST to `/api/student/create_mock_session.php` calling `SecureSessionHelper::createMockSession($userId, $mockId)`. | POST to `/api/student/mocks/start` checking roles and active subscription status via `SubscriptionService`. |
| **Session Conflict Handling** | 409 conflict returned if active session exists. Handled client-side to redirect to `mock-test.html?token=<uuid>`. | API matches existing active session status ('created', 'active', 'paused') and automatically resolves conflict by returning the existing session UUID. |
| **Exam Player UI** | Wizard steps in `mock-test.html` referencing static styles and jQuery wrappers. | High-performance, full-screen player under `/student/dashboard/execute/[sessionId]` with glassmorphic layouts, timers, and question grid status. |
| **Option Verification (Cheating)** | Correct flags (`is_correct`) were loaded into JavaScript memory, exposing options to console cheating. | Correctness flags are stripped from the GET endpoint `/api/student/mocks/session/[id]`. Questions are evaluated 100% server-side on submission. |
| **Answer Persistence** | Local draft storage or ajax syncs on blur to `validate_mock_session.php`. | Auto-saving POST `/api/student/mocks/save-answer` backup draft responses directly to `public.test_answers`. |
| **Evaluation Engine** | Evaluated on-submit via PHP processing and db insertions. | Server-side validation `/api/student/mocks/submit` that pulls correct options from DB, calculates scores, updates session status to `submitted`, and logs to `public.test_results`. |

---

## 2. Security Audit & Entitlement Checks

To prevent vulnerabilities, tamper exploits, and unauthorized access, the following server-side security checks have been implemented:

1. **Authentication Check**:
   All new endpoints verify caller identity using Supabase server client `supabase.auth.getUser()`. If invalid or expired, a `401 Unauthorized` is returned.
2. **Role Enforcement**:
   Endpoints verify roles in `public.user_roles`. Students are blocked from accessing aspirant metrics, and aspirants are blocked from student metrics.
3. **Plan & Subscription Validation**:
   The `/api/student/mocks/start` endpoint calls `SubscriptionService.getSubscriptionEntitlement` server-side. Access is denied (returning `402 Payment Required`) if the user has no premium plan and their 14-day free trial has expired.
4. **IDOR Prevention (Session Ownership)**:
   The session details getter, answer saver, and submitter endpoints perform a database ownership check:
   `session.user_id === user.id`. If a user attempts to view or submit a `sessionId` belonging to another user, the server returns `403 Forbidden`.
5. **No Client-side Correctness Leak**:
   In the session details endpoint `/api/student/mocks/session/[id]`, queries fetching `question_options` explicitly exclude the `is_correct` boolean field, ensuring correct options are never transmitted to the client.
6. **Unique Constraints & Conflict Resolution**:
   Database constraint `unique_mock_user_attempt` enforces that a user can have at most one session per mock. If a session is active, the system restores it; if it was previously submitted, the system removes the old session to permit clean retakes.

---

## 3. List of Deleted Demo Data (Hardcoded Placeholders)

The following hardcoded static variables and dummy representations have been purged from the client files:

1. **KPI Cards (Student Overview)**:
   - `mocksCompleted: 14` -> replaced with dynamic count from `public.test_sessions`.
   - `avgScore: 72.8` -> replaced with average percentage from `public.test_results`.
   - `studyTime: 28.5 hrs` -> replaced with sum of `time_spent_seconds` converted to hours.
   - `xp: 1250` -> replaced with dynamic formula `(correct_answers * 10) + (completions * 50)`.
   - `streak: 7` -> replaced with dynamic date-based streak calculations.
2. **KPI Cards (Aspirant Overview)**:
   - `daysRemaining: 184` -> replaced with dynamic countdown to Prelims (June 1st of `target_year`).
   - `preparationLevel: 65%` -> replaced with average test accuracy rate.
   - `rank: "AIR 452"` -> replaced with dynamic simulated AIR rank based on accuracy.
   - `streakDays: 12` -> replaced with dynamic attempt date streaks.
3. **Score & Accuracy Progression Charts**:
   - Replaced static arrays with real history points (percentage and accuracy) from the user's last 6 completed test results.
4. **Schedules & Syllabus Tracking**:
   - Replaced static schedules with available mocks list.
   - Replaced static syllabus percentages (Polity 85%, History 52%, Geography 38%) with dynamic values tied to subject correctness performance.

---

## 4. Database Schema Reference

The following PostgreSQL tables, constraints, and triggers from Supabase are utilized:

- **`public.mocks`**: Stores mock exam metadata (durations, marks, roles).
- **`public.mock_questions`**: Links mocks to questions with order sorting.
- **`public.questions`**: Stores question statements, types, and marks.
- **`public.question_options`**: Stores options (A, B, C, D) and correctness flags.
- **`public.test_sessions`**: Stores user attempt states (`'created'`, `'active'`, `'paused'`, `'submitted'`, `'expired'`).
  - *Unique Constraint*: `unique_mock_user_attempt` UNIQUE (`mock_id`, `user_id`).
- **`public.test_answers`**: Stores user-selected option drafts and question times.
- **`public.test_results`**: Stores aggregated correctness counters and final evaluation percentages.
- **`public.user_roles`**: Maps users to role credentials (`admin`, `student`, `aspirant`).
- **`public.student_profiles` & `public.aspirant_profiles`**: Maps target exam parameters, classes, and boards.

---

## 5. Performance System Restoration & Security Controls

During this phase, we completed a forensic audit of the performance system metrics and successfully restored the full dashboard views.

### Architectural Summary
1. **API Endpoints**:
   - `/api/student/performance/history`: Aggregates attempt counts, study durations (over 4 weeks), correctness percentages, and simulated ranks for students.
   - `/api/aspirant/performance/history`: Performs equivalent aggregates scoped to competitive GS subjects for aspirants.
2. **Dynamic UI Bento Modules**:
   - Timeframe Master selectors (filtering datasets locally to prevent redundant DB requests).
   - Interactive monthly Activity Heat Calendars mapping scores to color thresholds, with slide-out daily detail logs.
   - Comparative periods grids (Today/Yesterday, Week/Week, Month/Month) matching performance rates.
   - Subject table matrices with search, sort, and pagination.
   - Dynamic line and bar graphs using dynamic, SSR-safe ApexCharts libraries.

### Security Controls (IDOR/Auth)
- Strict checking of user credentials via Supabase Server clients.
- Enforced role validation matching role profiles in `public.user_roles` to block cross-role endpoint queries.
- Exclusively server-side calculated totals, scoring percentages, and study hours to prevent client tampering.
