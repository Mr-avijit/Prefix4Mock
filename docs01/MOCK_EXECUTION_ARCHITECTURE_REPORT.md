# Architecture Report: New Mock Execution Stack

## 1. Architectural Blueprint
The new Mock Execution stack is built as a state-authoritative Next.js & Supabase application. It segregates mocks into two types:
1. **Live Mock**: Pre-curated, scheduled exams configured by administrators.
2. **Open Mock**: Custom exams generated dynamically from the question pool based on student settings chosen via a 6-step wizard.

```mermaid
graph TD
    User[Student Browser] -->|API Calls| RouteHandler[Next.js API Routes]
    RouteHandler -->|Queries| Supabase[Supabase DB / Policies]
    RouteHandler -->|Verify| Subs[Subscription Service]
```

---

## 2. Database Schema Extensions (Supabase)
Migration `0034_open_mock_wizard_and_test_hub.sql` extended the schema to support this architecture:

### `test_sessions` Extensions
- `mock_id` (UUID, Nullable): Null for Open Mocks, pointing to `mocks(id)` for Live Mocks.
- `mock_session_type` (VARCHAR): `'live'` or `'open'`.
- `wizard_step` (SMALLINT): Current active step (1-6) of the Open Mock wizard.
- `wizard_status` (VARCHAR): `'pending'`, `'ready'`, or `'complete'`.
- `wizard_state` (JSONB): Temporary selections (lang, category, exam, difficulty, terms).
- `question_ids` (JSONB): Server-side generated list of question UUIDs.
- `time_limit_seconds` (INT): Canonical test duration.
- **Snapshot Columns**:
  - `answers_snapshot` (JSONB): Current answers.
  - `review_flags` (JSONB): Questions flagged for review.
  - `visited_questions` (JSONB): Visited questions.
  - `question_timings` (JSONB): Active question timings.
  - `current_question_id` (UUID): Bookmark cursor.

### `test_results` Extensions
- `wizard_config` (JSONB): Frozen config snapshot of the wizard parameters at the moment of submission.

---

## 3. Next.js API Routes Breakdown

### 3.1. Open Mock Initialization & Progress
- `POST /api/student/mocks/open/session`
  - Validates authentication and subscription.
  - Checks for active sessions to prevent concurrent attempts.
- `POST /api/student/mocks/open/wizard`
  - Validates and saves selections, returning the next step.
- `POST /api/student/mocks/open/start`
  - Shuffles and selects questions. Excludes correctness attributes.
  - Transitions session status to `'active'`.

### 3.2. Heartbeat & Timer Sync
- `POST /api/student/mocks/heartbeat`
  - Fired every 90 seconds. Updates state snapshots.
  - Computes remaining duration on the server and signals auto-submit if expired.

### 3.3. Evaluation & Analysis
- `POST /api/student/mocks/submit`
  - Evaluates mock answers. Matches correct options server-side.
  - Writes records to `test_sessions` and `test_results`.
- `GET /api/student/mocks/history` & `history/[sessionId]`
  - Paginated attempts and lazy-loaded question breakdowns.

---

## 4. State Recovery and Resiliency
If a student refreshes or closes the page during an active test:
1. `GET /api/student/mocks/session/[id]` detects the status (`'wizard'` or `'running'`).
2. If `'wizard'`, it restores the last saved step.
3. If `'running'`, it loads the randomized question set in its original order and updates the client state with the saved snapshots (`answers_snapshot`, `visited_questions`, `review_flags`).
4. Calculates server-authoritative time remaining using `started_at` and `time_limit_seconds`.
