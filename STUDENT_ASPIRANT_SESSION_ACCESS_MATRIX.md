# STUDENT & ASPIRANT SESSION ACCESS & AVAILABILITY MATRIX
## Prefix4Mock — Deep Architectural Audit & State Machine Specification

### Document Status: Golden Audit Reference (Strictly Audit Only — No Code Modified)
**Target Roles:** Student, Aspirant  
**Reference Components:** `frontend/components/dashboard/student/mock/MocksHubClient.tsx`, `StudentDashboardClient.tsx`, `AspirantDashboardClient.tsx`, `backend/src/controllers/student.controller.ts`, `backend/src/services/mock.service.ts`

---

## 1. Executive Overview

This matrix formalizes the complete lifecycle and authorization state machine determining what candidates (Students and Aspirants) see, what actions are enabled or disabled, and what exact backend validation occurs upon user action.

In Prefix4Mock:
1. **Mock sessions** (`mock_type = "mock"`) are scheduled or live exams requiring pre-registration (`public.session_registrations`). If registration is required and not present, direct start is rejected with `403 Forbidden` (`REGISTRATION_REQUIRED`).
2. **Quiz sessions** (`mock_type = "quiz"`) are in-venue or timed live quizzes requiring a 4-character alphanumeric uppercase Entry Key (`quiz_entry_keys.key_ciphertext` / `key_hash`). Successful verification automatically registers the candidate and issues an attempt session (`test_sessions`).
3. **Customized Mock / Open Practice** (`mock_session_type = "open"` / `WizardView.tsx`) are dynamic, self-paced generated sessions where students select subject, chapters, and question count.
4. **Active Attempts (`test_sessions.status = "in_progress"`)**: A student with an ongoing attempt gets a `409 Conflict` containing the existing `sessionId` when attempting to start anew, triggering a seamless "Resume Attempt" CTA.

---

## 2. Comprehensive Lifecycle & Candidate State Matrix

The table below maps every permutation of **Session State**, **Registration Status**, **Attempt Status**, **Access Requirements**, and candidate role against the resulting **User Action**, **Button Variant**, **Destination Route**, and **Authoritative Backend API Rule**.

| # | Session Type | Session Lifecycle (`public.mocks.status`) | Candidate Condition | Time Window Condition | Action Label (CTA) | CTA State | Destination / Handler | Authoritative Server Enforcement & Rule |
|---|--------------|-------------------------------------------|---------------------|-----------------------|--------------------|-----------|------------------------|-----------------------------------------|
| **1** | Mock | `live` | Unregistered | Within `start_time` and `end_time` | **Register & Join** | Enabled (Blue Solid) | Modal: Register -> Start | `POST /api/student/mocks/:id/register` -> `POST /api/student/mocks/:id/start`. If full -> `400 CAPACITY_FULL`. |
| **2** | Mock | `live` | Registered | Within `start_time` and `end_time` | **Join Exam** | Enabled (Emerald Solid) | `/student/mock/:mockId/execute` | `POST /api/student/mocks/:id/start` returns 200 OK + `sessionId`. Sanitizes questions (`is_correct` stripped). |
| **3** | Mock | `live` | Active Attempt (`in_progress`) | Within session validity | **Resume Exam** | Enabled (Amber Pulsing) | `/student/mock/:mockId/execute?sessionId=...` | `POST /api/student/mocks/:id/start` returns `409 Conflict` + `sessionId`. Rehydrates `test_answers`. |
| **4** | Mock | `live` | Completed Attempt (`completed`) | Attempt finished | **View Results** | Enabled (Indigo Outline) | `/student/analytics/exam/:sessionId` | Retake blocked if `allow_reattempt = false`. `test_results` displayed with score, accuracy, solutions. |
| **5** | Mock | `scheduled` | Unregistered | Before `registration_end` | **Pre-Register** | Enabled (Blue Outline) | `POST /api/student/mocks/:id/register` | Idempotent registration in `session_registrations`. Returns 200 with `registered: true`. |
| **6** | Mock | `scheduled` | Registered | Before `start_time` | **Registered (Starts in X)** | Disabled (Slate Badge) | N/A (Countdown active) | Calling start before `start_time` returns `400 SESSION_NOT_STARTED` ("Session has not started yet"). |
| **7** | Mock | `scheduled` | Registration Closed | After `registration_end`, before `start_time` | **Registration Closed** | Disabled (Slate Muted) | N/A | Server rejects `POST /api/student/mocks/:id/register` with `400 REGISTRATION_WINDOW_CLOSED`. |
| **8** | Quiz | `live` | No Key Entered | Within `start_time` and `end_time` | **Enter Quiz Key** | Enabled (Purple Solid) | Modal: 4-Char PIN Input | Validates against `quiz_entry_keys.key_ciphertext`. Max 5 failed attempts before 429 lockout. |
| **9** | Quiz | `live` | Valid Key Verified | Instant upon PIN submit | **Auto-Start Quiz** | Enabled (Purple Solid) | `/student/mock/:mockId/execute` | `POST /api/student/mocks/:id/verify-key` auto-registers and starts attempt in atomic transaction. |
| **10** | Quiz | `live` | Active Attempt (`in_progress`) | Within session validity | **Resume Quiz** | Enabled (Amber Pulsing) | `/student/mock/:mockId/execute?sessionId=...` | Rehydrates saved answers from `test_sessions.answers_snapshot` and canonical `test_answers`. |
| **11** | Quiz | `live` | Completed Attempt (`completed`) | Attempt finished | **View Scorecard** | Enabled (Indigo Outline) | `/student/analytics/quiz/:sessionId` | If `result_visibility = "immediately"`, reveals score immediately; if "after_review", displays pending banner. |
| **12** | Quiz | `scheduled` | Any Candidate | Before `start_time` | **Starts at [Time]** | Disabled (Purple Outline) | Venue card preview | Displays physical venue (`quiz_venue`), date, duration. Key input is disabled until session becomes `live`. |
| **13** | Any | `completed` | Completed Attempt | After `end_time` | **View Analysis** | Enabled (Slate Outline) | `/student/analytics/exam/:sessionId` | Full analytics, percentile, solution breakdown, subject-wise accuracy. |
| **14** | Any | `completed` | Never Attempted | After `end_time` | **Session Expired** | Disabled (Red Muted) | N/A | Start attempts return `400 SESSION_EXPIRED`. Questions reserved are unlinked/archived. |
| **15** | Any | `draft` / `pending_review` | Any Candidate | Any | **Hidden / Inaccessible** | Hidden | N/A | Strictly excluded by backend discovery query (`WHERE status IN ('live', 'scheduled')`). Returns 404 if accessed by direct URL. |
| **16** | Any | `cancelled` | Registered / Unregistered | Any | **Cancelled** | Disabled (Rose Strike) | Cancellation note banner | Backend returns `400 SESSION_CANCELLED`. Registrations marked cancelled; no starts permitted. |
| **17** | Customized | N/A (`open`) | Any Candidate | On-Demand Self-Paced | **Configure Practice** | Enabled (Emerald Solid) | Modal: 6-Step Question Wizard | Creates `test_sessions` with `mock_session_type = "open"`. Dynamic generation based on selected subjects. |
| **18** | Customized | N/A (`open`) | Ongoing Practice Session | Self-Paced | **Resume Practice** | Enabled (Emerald Outline) | `/student/practice/:sessionId` | Loads active open practice session from `test_sessions`. |

---

## 3. Student vs Aspirant Parity & Isolation Rules

Both user roles share the core assessment execution infrastructure, but the system strictly isolates target audiences:

```
                            Session in public.mocks
                                       │
                      ┌────────────────┴────────────────┐
                      │                                 │
           target_role = 'student'            target_role = 'aspirant'
                      │                                 │
           ┌──────────┴──────────┐           ┌──────────┴──────────┐
           │                     │           │                     │
    User: STUDENT         User: ASPIRANT  User: STUDENT         User: ASPIRANT
           │                     │           │                     │
        [PASS]                [BLOCK]     [BLOCK]               [PASS]
   (Visible in feed)       (403 Rejected) (403 Rejected)     (Visible in feed)
           │                                                       │
           └──────────────────┬────────────────────────────────────┘
                              │
                    target_role = 'all'
                              │
                    ┌─────────┴─────────┐
                    │                   │
             User: STUDENT       User: ASPIRANT
                 [PASS]              [PASS]
```

### Verified Audience Isolation Rules:
1. **Discovery Filtering**: `MockService.getMocksList` enforces:
   `target_role: { in: [userRole, 'all'] }`
   A Student cannot query, view, or discover Aspirant-only sessions.
2. **Start/Register Guard**: In `StudentController.startMock` and `registerForMock`:
   ```typescript
   if (mock.target_role !== 'all' && mock.target_role !== userRole) {
     return res.status(403).json({ success: false, message: 'You are not eligible for this session audience' });
   }
   ```
3. **Exam Hierarchy Parity**:
   - Students map to School/College hierarchies (Class 6–12, WB Board, CBSE, ICSE).
   - Aspirants map to Competitive hierarchies (WBCS, SSC, Rail, Banking, UPSC).
   - The UI taxonomy filters (Exam Category, Subject, Difficulty) automatically adapt based on `user.role`.

---

## 4. Quiz Entry Key Access Architecture

| Condition | Enforcement Layer | Status Code | Candidate Error / UX Feedback |
|---|---|---|---|
| Key omitted on Quiz start | `student.controller.ts:verifyQuizKey` | `400 Bad Request` | `"Entry Key is required for Quiz sessions"` |
| Format invalid (not 4 chars) | `QuizKeyService.ts` | `400 Bad Request` | `"Key must be exactly 4 uppercase alphanumeric characters"` |
| Incorrect Key | `QuizKeyService.ts` | `403 Forbidden` | `"Invalid Entry Key. X attempts remaining."` |
| 5 Failed Attempts within 15 min | Redis / In-Memory Rate Limiter | `429 Too Many Requests` | `"Too many invalid key attempts. Locked out for 15 minutes."` |
| Valid Key | `student.controller.ts:verifyQuizKey` | `200 OK` | Auto-registers candidate, initializes `test_sessions`, returns JWT session token |

---

## 5. Attempt Conflict & Concurrent Device Resolution

- When a student opens an assessment on a second tab or device while an attempt is already `in_progress`:
  - `POST /api/student/mocks/:id/start` queries `test_sessions.findFirst({ where: { user_id, mock_id, status: 'in_progress' } })`.
  - The server responds with `409 Conflict`:
    ```json
    {
      "success": false,
      "message": "You already have an active attempt for this session",
      "code": "ACTIVE_ATTEMPT_EXISTS",
      "sessionId": "ts_abc123"
    }
    ```
  - The client intercepts `409` and transitions the button from "Start Exam" to "Resume Attempt", redirecting the student cleanly to `/student/mock/:id/execute?sessionId=ts_abc123`.
- No orphan or duplicate attempts can be created in the database.

