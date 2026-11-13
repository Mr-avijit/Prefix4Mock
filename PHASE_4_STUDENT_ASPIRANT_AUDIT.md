# PREFIX4MOCK — PHASE 4 PRE-IMPLEMENTATION AUDIT REPORT
## Student & Aspirant Session Experience Architecture & Security Audit

**Date:** 2026-11-13  
**Project:** Prefix4Mock Enterprise Dashboard & Assessment Engine  
**Module:** Student & Aspirant Session Experience (Phase 4)  
**Status:** AUDITED & VALIDATED FOR IMPLEMENTATION  

---

## 1. Executive Summary

Phase 4 establishes the complete, production-grade end-to-end user experience for **Students** and **Aspirants** across the Prefix4Mock ecosystem. This encompasses the full lifecycle:

```
Session Discovery ──► Eligibility Verification ──► Pre-Registration ──► Quiz Entry Key Verification (Quiz only)
       │
       ▼
Session Start ──► Assessment Environment ──► Real-Time Autosave ──► Server Authoritative Evaluation ──► Result & History
```

This audit examines existing frontend routing, backend controllers, PostgreSQL schemas, Prisma ORM mappings, security gates, and concurrency models to ensure zero architectural drift, elimination of phantom database references, and complete role isolation between Student and Aspirant personas.

---

## 2. Canonical Database Architecture Audit

### 2.1 Core Relational Tables vs. Phantom Artifacts
A thorough audit of the database schema confirms the canonical persistence architecture for sessions and responses.

| Entity / Concept | Canonical PostgreSQL Table / Model | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Sessions Definition** | `public.mocks` | **Active** | Supports `session_type = 'mock' \| 'quiz'`, `target_role`, `venue`, `duration_seconds`, `negative_marks`. |
| **Registrations** | `public.session_registrations` | **Active** | Unique compound index `[mock_id, user_id]`. |
| **Entry Keys** | `public.quiz_entry_keys` | **Active** | HMAC-SHA256 (`key_hash`) + AES-256-GCM (`key_encrypted`). |
| **Key Rate Limits** | `public.quiz_key_rate_limits` | **Active** | 5 failed attempts per user/IP leads to 15-min lockout. |
| **Active Exam Attempt** | `public.test_sessions` | **Active** | Tracks `status`, `started_at`, `expires_at`, `answers_snapshot`, `review_flags`, `visited_questions`. |
| **Per-Question Answer** | `public.test_answers` | **Active** | Relational rows storing `selected_option_ids`, `is_correct`, `marks_awarded`, `time_spent_seconds`. |
| **Exam Result** | `public.test_results` | **Active** | Evaluated metrics: `total_questions`, `score`, `accuracy`, `percentage`. |
| **Question Locking** | `public.session_question_reservations`| **Active** | Concurrency reservations preventing question reuse in overlapping drafts. |
| **PHANTOM TABLE** | `public.session_responses` | **OBSOLETE** | **Identified in legacy controller code (`student.controller.ts:1255`). Does NOT exist in PostgreSQL.** Must be eradicated. |

### 2.2 Deep Root Cause: The `session_responses` Phantom Table
In `backend/src/controllers/student.controller.ts` line 1255, `getMockHistorySession` attempts to query:
```typescript
const { data: userResponses } = await adminClient
  .from("session_responses")
  .select("question_id, selected_options, time_spent_seconds")
  .eq("session_id", sessionId);
```
In Supabase/PostgreSQL, `session_responses` returns `PGRST205: relation "public.session_responses" does not exist`.
The canonical relational table is **`public.test_answers`** (which stores `question_id`, `selected_option_ids`, `is_correct`, `marks_awarded`, and `time_spent_seconds`) together with **`test_sessions.answers_snapshot`** (JSONB map).
**Resolution:** Replace this query with `adminClient.from("test_answers")` combined with `session.answers_snapshot` fallback.

---

## 3. Role-Based Discovery & Session Eligibility

### 3.1 Role Hierarchy & Isolation
Prefix4Mock supports two distinct participant roles:
1. **`student`**: School / collegiate curriculum learners.
2. **`aspirant`**: Competitive exam candidates (e.g., BCS, Govt Jobs, Bank, SSC).

The backend endpoint `GET /api/student/mocks/available` filters sessions strictly via:
```typescript
query = query.in("target_role", [userRole, "all"]);
```
- A `student` sees only `target_role in ('student', 'all')`.
- An `aspirant` sees only `target_role in ('aspirant', 'all')`.
- `draft`, `pending_review`, `rejected`, and `archived` sessions are permanently filtered out for non-admin callers.
- Only `live` and `scheduled` sessions are exposed for discovery and pre-registration.

### 3.2 Quiz Physical Location (`venue`)
In the Universal Session Builder (Phase 1–3), Quiz Sessions allow specifying a physical exam venue (stored in `public.mocks.venue`).
- **Audit Finding:** The select query in `getAvailableMocks` and `getSessionDetailsBeforeStart` omitted `venue`.
- **Requirement:** Expose `venue` when `session_type === 'quiz'` so participants can view the physical address. Mock exams operate strictly as online assessments and ignore venue.

---

## 4. Session Start & Security Verification Flow

### 4.1 Registration Enforcement
- **Mock Sessions:** Participants must have registered via `session_registrations` prior to starting. If a user bypasses the UI and calls `POST /api/student/mocks/start` directly without an existing registration row, the server must return `403 Forbidden`.
- **Quiz Sessions:** Entry Key verification is mandatory. Upon valid 4-character key submission, the backend atomically creates the `session_registrations` record if not already present.

### 4.2 Scheduled Session Windowing
Currently `startMock` requires `mock.status === 'live'`. If a session is in `'scheduled'` status:
- If `now < new Date(mock.starts_at).getTime()`, return `400 Bad Request` informing user of the scheduled start time.
- If `now >= new Date(mock.starts_at).getTime()`, allow starting and transition session status to `'live'`.

### 4.3 Active Attempt Conflict & Resumption
When a participant starts a session while an attempt is already active (`created`, `active`, `paused`):
- Server returns `409 Conflict` with `{ sessionId: existingSession.id }`.
- Frontend automatically catches 409 and redirects to `/${role}/dashboard/execute/${activeId}`, seamlessly resuming the exam without data loss.

### 4.4 Quiz Entry Key Rate Limiting
- Entry Key must be exactly 4 uppercase alphanumeric characters (`/^[A-Z0-9]{4}$/`).
- Verified against HMAC-SHA256 hash using `QuizKeyService.verifyKey`.
- Rate limiting enforces a strict maximum of 5 failed attempts per user/IP.
- Upon 5 failed attempts, the key is locked for 15 minutes, returning `429 Too Many Requests` with `lockedUntil` timestamp.

---

## 5. Exam Execution, Autosave & Server-Authoritative Evaluation

### 5.1 Question Sanitization
During active test execution (`GET /api/student/mocks/session/:id`):
- `is_correct`, explanations, and correct option indicators are strictly omitted.
- Questions, statement HTML, options, marks, and negative marks are delivered safely.

### 5.2 Server-Side Authoritative Expiry
- Client timers are for visual aid only.
- The server computes:
  $$\text{server\_time\_remaining} = \max\left(0, \lfloor(\text{expires\_at} - \text{now}) / 1000\rfloor\right)$$
- If $\text{server\_time\_remaining} \le 0$:
  - `saveAnswer` rejects further modifications (`400 Bad Request: Session expired`).
  - `heartbeat` returns `{ auto_submit: true }`.
  - Frontend triggers automatic submission.

### 5.3 Relational Autosave Architecture
Every answer change invokes `POST /api/student/mocks/save-answer`:
1. Upserts into relational `public.test_answers` with `session_id`, `question_id`, `selected_option_ids`, `time_spent_seconds`, and `answered_at`.
2. Updates `public.test_sessions.answers_snapshot` JSONB map for high-speed restoration.
3. Updates `visited_questions` and `review_flags`.
4. Page reload / reconnect queries both sources, fully rehydrating the exam palette and selected options.

### 5.4 Double-Submission Guard & Server Scoring
In `POST /api/student/mocks/submit`:
1. Check `test_sessions.status` — only `active` or `created` can be submitted. Already submitted attempts return `400`.
2. Server loads question rules and correct options from `mock_questions` / `questions` / `question_options`.
3. Marks correct answers ($+marks$), incorrect answers ($-negative\_marks$), and calculates exact score:
   $$\text{final\_score} = \max(0, \text{score})$$
   $$\text{accuracy} = \frac{\text{correct\_answers}}{\text{attempted\_answers}} \times 100$$
4. Updates `test_sessions` status to `submitted` with `submitted_at`.
5. Upserts canonical `test_results` record.

---

## 6. Implementation Action Plan

1. **Backend Controller Fixes (`student.controller.ts`)**:
   - Add `venue` to `getAvailableMocks` and `getSessionDetailsBeforeStart`.
   - Add registration verification gate to `startMock` for Mock sessions (`403 Forbidden`).
   - Add scheduled session start time window validation (`mock.status === 'scheduled'`).
   - Eradicate phantom table `session_responses` in `getMockHistorySession` in favor of `test_answers`.
   - Enforce server-side expiration in `saveAnswer`.
   - Attach pre-saved answers cleanly in `getSessionDetails`.

2. **Frontend UX & Resilience Enhancements**:
   - Update `MocksHubClient.tsx` to display physical venue for Quiz cards.
   - Ensure `AssessmentPlayerClient.tsx` restores answers from both `answers` map and `savedAnswer` on mount.
   - Add Autosave Status indicator pill (Saved / Saving).

3. **End-to-End Automated Test Suite**:
   - Author `backend/src/tests/phase4-student-aspirant.test.ts` covering 20+ mandatory failure, security, and edge-case scenarios.
   - Run tests with full verification.

