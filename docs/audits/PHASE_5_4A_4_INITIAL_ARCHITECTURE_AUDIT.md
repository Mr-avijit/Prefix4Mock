# PREFIX4MOCK — PHASE 5.4A.4: INITIAL ARCHITECTURE AUDIT

**Date:** November 15, 2026  
**Status:** AUDIT COMPLETE  
**Author:** Principal Frontend Architect & Backend Systems Engineer  

---

## 1. ARCHITECTURE MAP

### 1.1 Assessment Duration Initialization
- **Where Defined**: Stored on the `mocks` table in fields `duration_seconds` (or `est_duration_mins * 60`). Default fallback is 3600 seconds (60 minutes).
- **Session Provisioning**: When a student or aspirant starts a test session (`POST /api/student/mocks/open/session` or live mock start), `test_sessions` is inserted with:
  - `started_at = now()`
  - `time_limit_seconds = duration_seconds`
  - `expires_at = started_at + interval (duration_seconds)`
  - `status = 'active'`

### 1.2 Authoritative Timer Ownership
- **Authoritative Source**: The Backend database (`test_sessions.expires_at`).
- **Frontend Receipt**: When `AssessmentPlayerClient.tsx` mounts, it calls `GET /api/student/mocks/session/:sessionId`.
  - The backend computes:
    `now = Date.now()`
    `expiresAtMs = new Date(session.expires_at).getTime()`
    `timeRemaining = Math.max(0, Math.round((expiresAtMs - now) / 1000))`
  - The API responds with `{ data: { session: { time_remaining_seconds: timeRemaining, expires_at }, ... } }`.
- **Clock Skew Protection**: The frontend calculates remaining seconds based on `expires_at` compared to current timestamp, avoiding cumulative interval drift.

### 1.3 Synchronization of the Two Timers
- **Large Circular Countdown Timer** (`CircularTimer.tsx`): Consumes `timeRemainingSeconds` from parent state.
- **Small Question Metadata Timer Chip** (`QuestionCard.tsx`): Previously received `timeRemainingSeconds={timeRemaining}` but was also passed `timeSpentSeconds={timeSpent[currentQuestion.id]}`.
- **Root Cause of Divergence**:
  - In earlier versions, the chip showed question-level elapsed time rather than assessment remaining time.
  - In Phase 5.4A.2.6 & Phase 5.4A.4, both were bound to the exact same top-level `timeRemaining` state in `AssessmentPlayerClient.tsx`.
  - Requirement: Ensure that `largeTimer.remainingSeconds === smallTimer.remainingSeconds` at every millisecond, with no independent `setInterval` in child components.

### 1.4 Answer Autosave Flow
- **Trigger**: When an option is clicked, `handleSelectOption` updates local React state `answers[qId]`, then calls `saveAnswerToDB(qId, updated)`.
- **API Call**: `POST /api/student/mocks/save-answer`
  - Payload: `{ sessionId, questionId, selectedOptionIds, timeSpentSeconds }`.
  - Persists directly into `test_answers` table and updates `test_sessions.answers_snapshot` JSON blob.
- **Save Status Feedback**: Visual pill in `AssessmentHeader.tsx` transitions through `"saving"` → `"saved"` (with timestamp) or `"offline"`.

### 1.5 Submission Entry Points & Scoring
- **Endpoint**: `POST /api/student/mocks/submit` (or `/api/aspirant/mocks/submit`).
- **Controller**: `StudentController.submitMock`
  1. Validates user authentication and verifies `session.user_id === req.user.id`.
  2. Ensures `session.status` is in `['active', 'created']`. If already submitted, returns `400 Exam session is not active`.
  3. Fetches correct options from `question_options` where `is_correct = true`.
  4. Merges `session.answers_snapshot` with records in `test_answers`.
  5. Computes `correctCount`, `incorrectCount`, `unansweredCount`, `score`, and `accuracy`.
  6. Updates `test_sessions`: `status = 'submitted'`, `submitted_at = now()`, `score`, `accuracy`.
  7. Upserts `test_results` record with `onConflict: "session_id"` (strictly idempotent).
  8. Triggers `refresh_mock_leaderboard` for live mocks.
  9. Returns result metrics to caller.

### 1.6 Session Expiry Detection
- **Client-Side**:
  - Countdown reaches `timeRemaining <= 0`.
  - Frontend triggers auto-submit workflow.
- **Server-Side**:
  - In `StudentController.getSessionDetails`:
    If `timeRemaining <= 0 && session.status === 'active'`, server returns `{ state: 'expired' }`.
  - Backend prevents answer saves on expired sessions.

### 1.7 Active vs. Terminal Attempt Handling
- **Status Enum**:
  - Active: `'created'`, `'active'`
  - Terminal: `'submitted'`, `'force_submitted'`, `'expired'`, `'cancelled'`
- **Resume Protection**:
  - If a student visits `execute/[sessionId]` for a session with status `'submitted'`, `getSessionDetails` returns `{ state: 'completed', resultId }`.
  - The client must immediately block resumption and display the completion state or redirect to Test Hub.

### 1.8 Student vs. Aspirant Role Distinctions
- **Student**:
  - Target role: `student`
  - Dashboard: `/student/dashboard`
  - Test Hub / Mocks: `/student/mocks`
  - Execute Route: `/student/dashboard/execute/[sessionId]`
- **Aspirant**:
  - Target role: `aspirant`
  - Dashboard: `/aspirant/dashboard`
  - Test Hub / Mocks: `/aspirant/mocks`
  - Execute Route: `/aspirant/dashboard/execute/[sessionId]`
- **RBAC**: Both use `requireRole(["student", "aspirant", "admin"])` for test execution endpoints, ensuring full authorization parity.

### 1.9 Test Hub Redirection Target
- After submission (manual or auto):
  - If `role === 'aspirant'`: Redirect to `/aspirant/mocks`.
  - Else: Redirect to `/student/mocks`.

---

## 2. GAPS IDENTIFIED & REMEDIATION PLAN

1. **Auto-Submit Alert Removal**:
   - Current: `AssessmentPlayerClient.tsx:331` calls `alert("Time has elapsed!...")`.
   - Fix: Replace browser `alert()` with smooth non-blocking transition to submitting overlay and auto-redirect.
2. **Handle Server-Side Expiration on Client Mount**:
   - Current: If `state === 'completed'` or `state === 'expired'`, client fails silently or shows empty question.
   - Fix: Detect `data.state === 'completed'` and `data.state === 'expired'` in session load handler, display result or route cleanly to Test Hub.
3. **Pending Answer Flush on Submission**:
   - Ensure that if an answer save is in flight when Submit is triggered, the submission process waits up to 2.5s for the save to settle before final submission.
4. **Idempotent Post-Submission Navigation**:
   - On completion screen, the "Go to Dashboard" button now points to the role's Test Hub (`/${role}/mocks`).

