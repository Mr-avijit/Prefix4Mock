# P0 Root-Cause Audit & Fix Report: Quiz Session Analytics Routing & Data Resolution

## 1. Executive Summary
Clicking the **Analytics** action button on a Quiz session in **Admin → Live Session Analytics → Manage Sessions → Quiz Sessions** navigated to `/admin/mocks/[id]/analytics`, which previously rendered:

> **Analytics Unavailable — Mock session not found.**

The failure was not caused by missing Quiz rows in PostgreSQL—both Mock and Quiz sessions live in `public.mocks` distinguished by `session_type` (`'mock' | 'quiz'`). Instead, the breakdown was caused by a frontend response-envelope unwrap bug combined with hard-coded `"Mock"` copy, unsafe backend ID resolution on non-UUID codes, non-session-scoped Question Bank answer aggregation, and missing Expert analytics routing/PII masking.

All root causes have been fixed end-to-end across frontend, Next.js API proxies, and Express/Supabase/PostgreSQL services, verified with dedicated backend regression tests (`10 PASSED, 0 FAILED`) and headless Playwright E2E verification (`10 PASSED, 0 FAILED`).

---

## 2. Primary Root Cause Found & Traced

1. **Click Action & URL Generation (`frontend/components/admin/mocks/analytics/SessionTable.tsx`)**:
   - The Completed-session primary action button (`session-analytics-btn-${session.id}`) and action dropdown item (`session-menu-analytics-${session.id}`) navigate to `/admin/mocks/${session.id}/analytics` for both Mock and Quiz sessions.
2. **Next.js Proxy (`frontend/app/api/admin/mocks/[id]/analytics/route.ts`)**:
   - Uses `forwardToBackend(request)` to forward cookies and bearer tokens to `${BACKEND}/api/admin/mocks/:id/analytics`.
3. **Backend Envelope Format (`backend/src/controllers/admin.controller.ts` & `backend/src/utils/response.ts`)**:
   - `AdminController.getMockAnalytics` (`backend/src/controllers/admin.controller.ts:230-252`) calls `sendSuccess(res, data)` (`backend/src/utils/response.ts:10-24`), returning `{ success: true, data: { mock, sessionType, summary, questionAnalytics, candidateResults, topPerformers } }`.
4. **Primary Client Bug (`frontend/app/admin/mocks/[id]/analytics/page.tsx`, pre-fix)**:
   - Previously read `data.mock` directly instead of unwrapping `data.data`, while the backend responded HTTP `200` with `{ success: true, data: { mock: ... } }`.
   - Because `data.mock` evaluated to `undefined` while `error` remained `null`, the guard `if (error || !mock)` always triggered and displayed the hardcoded `"Analytics Unavailable"` / `"Mock session not found."` fallback card for **both** Quiz and Mock sessions viewed on that route.

---

## 3. Secondary Bugs Discovered During Deep Audit

1. **Invalid UUID Query Error in `MockService.getMockById` (`backend/src/services/mock.service.ts:572-606`)**:
   - Previously executed `.or(\`id.eq.${id},mock_code.eq.${id}\`)`, causing PostgreSQL error `22P02 invalid input syntax for type uuid` (HTTP `500`) whenever a non-UUID code or malformed session ID was requested.
   - **Fix**: Validates UUID format upfront (`UUID_REGEX`) and branches cleanly to `query.eq('id', id)` vs `query.eq('mock_code', id)` with `.maybeSingle()`.
2. **HTTP Status Handling (`backend/src/controllers/admin.controller.ts`, `backend/src/controllers/expert.controller.ts`, `backend/src/services/mock-analytics.service.ts`)**:
   - Missing or non-existent sessions previously threw generic errors caught as HTTP `500`.
   - **Fix**: `MockAnalyticsService.getMockAnalytics` attaches `err.statusCode = 404` (`'Session not found.'`), and both controllers map `404` explicitly instead of `500`.
3. **Cross-Session Question Answer Leakage & Null/Empty Fabrication (`backend/src/services/mock-analytics.service.ts`)**:
   - Previously queried `test_answers` globally by `question_id` without filtering by the current session's `test_session` IDs, causing Question Bank items reused across Mocks and Quizzes to leak attempt counts across sessions.
   - Previously hardcoded `skipped_pct: 100` on zero-attempt sessions and coerced unevaluated scores to `0` rather than honest `null`.
   - **Fix**: Scopes `test_answers` strictly with `.in('session_id', testSessionIds)` for `rawSession.id`, includes `session_registrations` + `control_room_sessions` + `test_sessions` + `test_results`, and separates count metrics from nullable score/accuracy/time metrics (`hasEvaluatedScores`, `avgScore`, `highestScore`, `lowestScore`, `avgAccuracy`, `passPercentage`, `avgTimeSpentSecs`).
4. **Missing Expert Session Analytics Flow & PII Masking**:
   - Express had `GET /api/expert/mocks/:id/analytics`, but Expert frontend lacked `/api/expert/mocks/[id]/analytics`, `/expert/mocks/[id]/analytics`, and an Analytics button on `/expert/mocks`, and `MockAnalyticsService` returned unmasked candidate PII (`topPerformers` / names / emails).
   - **Fix**: Added Expert API proxy + page, Expert `Analytics` link, ownership enforcement in `ExpertController.getMockAnalytics` (`403 Forbidden: You can only access analytics for your own sessions`), and `maskCandidatePii` masking (`maskEmailAddress` + masked display name `ab***`) when invoked for an Expert.

---

## 4. Files Modified & Created

### Backend
- [`backend/src/services/mock.service.ts`](file:///c:/xampp/htdocs/Prefix4Mock/backend/src/services/mock.service.ts#L572-L606) — UUID-safe `getMockById` lookup by `id` vs `mock_code`.
- [`backend/src/services/mock-analytics.service.ts`](file:///c:/xampp/htdocs/Prefix4Mock/backend/src/services/mock-analytics.service.ts#L1-L475) — Rewrote analytics aggregation with `sessionType: 'mock' | 'quiz'`, `404` missing-session handling, `session_registrations` / `test_sessions` / `control_room_sessions` / `test_results` / session-scoped `test_answers`, null-safe metrics, and Expert PII masking (`maskCandidatePii`).
- [`backend/src/controllers/admin.controller.ts`](file:///c:/xampp/htdocs/Prefix4Mock/backend/src/controllers/admin.controller.ts#L230-L252) — Passes `{ role: 'admin', maskCandidatePii: false }` and returns `404` `"Session not found."` on missing sessions.
- [`backend/src/controllers/expert.controller.ts`](file:///c:/xampp/htdocs/Prefix4Mock/backend/src/controllers/expert.controller.ts#L305-L340) — Enforces `mock.created_by !== req.user.id && req.user.role !== "admin"` (`403`), passes `{ role: 'expert', maskCandidatePii: true }`, returns `404` `"Session not found."`.
- [`backend/src/tests/quiz-session-analytics.test.ts`](file:///c:/xampp/htdocs/Prefix4Mock/backend/src/tests/quiz-session-analytics.test.ts) — Added 10 targeted regression tests covering Admin Quiz analytics, canonical DB counts, Question Bank cross-session isolation, Admin Mock regression safety, empty Quiz honest null/zero states, `404` on invalid/missing IDs, Expert own-Quiz `200` + PII masking, Expert `403` on other Experts'/Admin's Quizzes, and Student `403`.

### Frontend
- [`frontend/types/mock.ts`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/types/mock.ts#L381-L452) — Added `SessionAnalyticsSummary`, `SessionAnalyticsCandidateResult`, `SessionAnalyticsResponse`, and optional count fields on `MockQuestionAnalytics`.
- [`frontend/components/admin/mocks/analytics/SessionAnalyticsView.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/analytics/SessionAnalyticsView.tsx#L1-L510) — Unified, session-type-aware Analytics UI unwrapping `json?.data ?? json`, rendering Quiz (`QUIZ SESSION`) vs Mock (`MOCK SESSION`) titles/badges, 8 KPI summary cards with `'—'` for unevaluated scores/times, Question-Wise Performance table, Candidate-Wise Results table, `403` Access Restricted & `404` Session Not Found cards, and Retry action.
- [`frontend/app/admin/mocks/[id]/analytics/page.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/app/admin/mocks/[id]/analytics/page.tsx#L1-L13) — Renders `<SessionAnalyticsView sessionId={id} role="admin" />`.
- [`frontend/app/expert/mocks/[id]/analytics/page.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/app/expert/mocks/[id]/analytics/page.tsx#L1-L14) — Renders `<SessionAnalyticsView sessionId={id} role="expert" />`.
- [`frontend/app/api/expert/mocks/[id]/analytics/route.ts`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/app/api/expert/mocks/[id]/analytics/route.ts#L1-L7) — Next.js GET proxy forwarding Expert analytics requests to backend.
- [`frontend/components/admin/mocks/analytics/SessionTable.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/analytics/SessionTable.tsx) — Preserved Quiz/Mock `/admin/mocks/${session.id}/analytics` navigation with `data-testid` (`session-analytics-btn-${session.id}`, `session-menu-analytics-${session.id}`) and `aria-label` attributes.
- [`frontend/app/expert/mocks/page.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/app/expert/mocks/page.tsx) — Added `Analytics` action link (`/expert/mocks/${session.id}/analytics`) for owned sessions.

---

## 5. How Session-Type Resolution & Canonical DB Metrics Work

- Unified storage in `public.mocks` is preserved (`session_type: 'mock' | 'quiz'`).
- `MockAnalyticsService.getMockAnalytics(sessionId, options)` resolves the record once via `MockService.getMockById`, derives `sessionType = rawSession.session_type === 'quiz' ? 'quiz' : 'mock'`, normalizes 1:1 `schedule` objects, and computes:
  - **Registrations**: distinct active rows in `session_registrations` for `rawSession.id`.
  - **Participants & Attempts**: distinct `user_id`s across `test_sessions` + `control_room_sessions`; `startedAttempts`, `completedParticipants`, `pendingAttempts`, and `completionRate`.
  - **Scores, Accuracy, Pass %, Time**: strictly computed from completed attempts where `score` / `accuracy` / `time_spent_seconds` exist (`null` / `'—'` if none evaluated yet; never fabricated as `0`).
  - **Question-Wise Breakdown**: `test_answers` filtered with `.in('session_id', testSessionIds)` so shared Question Bank questions never bleed across sessions.
  - **Candidate Results & Top Performers**: Full name/email returned for `admin`; masked (`ab***` / `ab***@domain`) when `maskCandidatePii` is `true` for `expert`.

---

## 6. Authorization & Security Matrix

| Endpoint / Route | Admin | Expert (Owner) | Expert (Non-Owner / Admin Session) | Student |
|---|---|---|---|---|
| `GET /api/admin/mocks/:id/analytics` | `200` (Unmasked) | `403` | `403` | `403` |
| `GET /api/expert/mocks/:id/analytics` | `200` (Unmasked) | `200` (PII Masked) | `403` (`"You can only access analytics for your own sessions"`) | `403` |
| Invalid / Non-existent Session ID | `404` (`"Session not found."`) | `404` (`"Session not found."`) | `404` (`"Session not found."`) | `403` |

---

## 7. Build & Targeted Verification Results

1. **Backend TypeScript Check** (`cd backend; npx tsc --noEmit`):
   - **Result**: Exited with code `0` after all backend source edits.
2. **Frontend TypeScript Check & Production Build** (`cd frontend; npx tsc --noEmit` & `npm run build`):
   - **Result**: Exited with code `0` (compiled routes including `/admin/mocks/[id]/analytics`, `/expert/mocks/[id]/analytics`, `/api/expert/mocks/[id]/analytics`).
3. **Backend Regression Suite** (`cd backend; npx tsx src/tests/quiz-session-analytics.test.ts` — outside sandbox for PostgreSQL access):
   - **Result**: `10 PASSED, 0 FAILED` (exit code `0`).
   - Verified Admin Quiz `200`, canonical PostgreSQL metrics, strict session-scoped Question Bank counts, unmasked Admin candidate table, Admin Mock non-regression, empty Quiz honest null/zero states, `404` for invalid/missing UUIDs, Expert own-Quiz `200` + masked PII, Expert `403` isolation, Student `403` block.
4. **Playwright E2E Verification** (`verify-quiz-session-analytics.ts` against Next.js `http://localhost:3098` + isolated Express `http://localhost:4098`):
   - **Result**: `10 PASSED, 0 FAILED` (exit code `0`), `0` console errors, `0` uncaught page errors, `0` unexpected `4xx/5xx`.
   - Verified UI navigation from Admin Manage Sessions → Quiz Sessions → Analytics button, Quiz Session badge/title & real DB metrics, Mock non-regression, `404` missing session rendering, Expert Studio Quiz analytics with masked PII, and Expert `403 Access Restricted` view.
   - Visually verified screenshots in `scratch/quiz-analytics-screenshots/`:
     - `admin-quiz-analytics.png`
     - `admin-mock-analytics.png`
     - `expert-quiz-analytics.png`
     - `expert-quiz-analytics-403.png`

---

## 8. Non-Interference & Database Safety

- Zero destructive migrations or alterations to `public.mocks` or existing production Quiz/Mock records.
- Existing Control Room telemetry, Manage Sessions filters/pagination, and Quiz creation/entry keys/submission flows remain untouched.
- Both test suites use disposable UUID records cleaned up inside `finally` blocks.
