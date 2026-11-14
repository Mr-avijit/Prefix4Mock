# EXECUTE SESSION SECURITY, PERFORMANCE & DATA INTEGRITY GAP ANALYSIS
## Prefix4Mock — Deep Architectural Vulnerability & Performance Audit

### Document Status: Golden Security Audit Reference (Strictly Audit Only — No Code Modified)
**Target Roles:** Student, Aspirant  
**Reference Codebase:** `backend/src/controllers/student.controller.ts`, `backend/src/services/mock.service.ts`, `backend/src/services/quiz-key.service.ts`, `frontend/app/api/student/mocks/`

---

## 1. Executive Summary

This security and performance gap analysis rigorously audits the end-to-end Student and Aspirant assessment execution pathway. We evaluated attack vectors (audience privilege escalation, quiz key brute forcing, question answer leakage, duplicate attempt race conditions) and performance bottlenecks (Next.js proxy misconfigurations, N+1 query patterns, and real-time freshness).

**Summary of Findings:**
- **Critical Architectural Gap Identified:** Next.js proxy endpoints for `register` and `details` exist as empty folders with missing `route.ts` handlers, causing client-side `404 Not Found` errors when accessed via standard Next.js frontend routes.
- **Security Strengths Confirmed:** Server-side answer-key stripping, HMAC/AES-256-GCM Quiz key encryption, 5-attempt distributed rate-limiting, and audience isolation are fully enforced in the Express backend and verified by automated test suites.
- **Performance State:** Backend queries leverage indexed lookups on `public.mocks` and Prisma `_count` aggregations. Polling intervals must be optimized to prevent redundant API queries.

---

## 2. Security Vulnerability & Mitigation Assessment

### 2.1 Question & Answer Leakage Prevention (CRITICAL)
- **Threat Vector**: A malicious candidate inspects browser network payloads to intercept correct answer indices (`is_correct`, `correct_option`) during exam initialization.
- **Source Inspection (`backend/src/controllers/student.controller.ts:startMock`)**:
  ```typescript
  // Canonical Question Payload Sanitization
  const sanitizedQuestions = mock.questions.map((q: any) => ({
    id: q.id,
    question_text: q.question_text,
    question_type: q.question_type,
    marks: q.marks,
    negative_marks: q.negative_marks,
    options: q.options.map((opt: any) => ({
      id: opt.id,
      option_text: opt.option_text
      // is_correct is strictly omitted
    }))
  }));
  ```
- **Audit Finding**: **SECURE & VERIFIED.** The automated suite (`phase4-student-aspirant.test.ts` Scenario 14) confirms `is_correct` is absent from all candidate question payloads. Solution explanations are also suppressed until `result_visibility` conditions are met.

---

### 2.2 Quiz Entry Key Brute-Force & Theft Protection
- **Threat Vector**: Candidate attempts to automate or guess the 4-character alphanumeric key (total space: $36^4 = 1,679,616$ combinations).
- **Enforcement Layers**:
  1. **Storage Security**: Entry keys are never stored in plaintext. They are persisted as `quiz_entry_keys.key_ciphertext` (AES-256-GCM) with an accompanying HMAC-SHA256 search hash (`key_hash`).
  2. **Rate Limiting**: `QuizKeyService.ts` tracks failed attempts per `(userId, mockId)`. After 5 consecutive invalid entries, the candidate is locked out for 15 minutes with HTTP `429 Too Many Requests`.
  3. **Timing-Safe Comparison**: HMAC verification uses `crypto.timingSafeEqual` to eliminate timing attacks.
  4. **Key Rotation**: Regenerating a key in the Universal Session Builder immediately overwrites `key_ciphertext` and invalidates previous keys.
- **Audit Finding**: **SECURE & VERIFIED.** Verified in automated suite Scenario 10.

---

### 2.3 Audience Privilege Escalation & Role Spoofing
- **Threat Vector**: A Student modifies client payloads to register for or execute an Aspirant-exclusive competitive exam (e.g., WBCS Executive Mock), or vice versa.
- **Source Inspection (`student.controller.ts`)**:
  ```typescript
  if (mock.target_role !== 'all' && mock.target_role !== userRole) {
    return res.status(403).json({
      success: false,
      message: 'You are not eligible for this session audience'
    });
  }
  ```
- **Audit Finding**: **SECURE & VERIFIED.** Discovery queries and execution endpoints both validate JWT claims (`req.user.role`). A Student attempting direct execution of an Aspirant session receives `403 Forbidden`.

---

### 2.4 Race Conditions & Concurrent Active Attempt Hijacking
- **Threat Vector**: A candidate opens multiple browser tabs to restart an exam, gain extra time, or generate multiple `test_sessions`.
- **Database & Controller Enforcement**:
  - `test_sessions` enforces a unique constraint on active attempts per `(user_id, mock_id)`.
  - When `startMock` executes, it checks for an existing `in_progress` session before creating a new record. If found, it returns `409 Conflict` with the existing `sessionId`, preventing state corruption.
- **Audit Finding**: **SECURE & VERIFIED.** Verified in automated suite Scenario 13.

---

## 3. Frontend-to-Backend Proxy Gaps (CRITICAL REMEDIATION NEEDED)

During deep source inspection of the Next.js API routes, we uncovered a critical architectural defect:

```
frontend/app/api/student/mocks/
├── route.ts                             <-- EXISTS: Proxies GET /api/student/mocks (Discovery)
└── [mockId]/
    ├── register/                        <-- DIRECTORY EXISTS, BUT NO route.ts FILE! (Returns 404)
    ├── details/                         <-- DIRECTORY EXISTS, BUT NO route.ts FILE! (Returns 404)
    └── verify-key/
        └── route.ts                     <-- EXISTS: Proxies POST /api/student/mocks/:id/verify-key
```

### Gap Details:
1. When the frontend attempts `fetch('/api/student/mocks/${mockId}/register', { method: 'POST' })`, Next.js responds with `404 Not Found` because `frontend/app/api/student/mocks/[mockId]/register/route.ts` is missing on disk.
2. Similarly, `frontend/app/api/student/mocks/[mockId]/details/route.ts` is missing.
3. In contrast, the Express backend at `backend/src/routes/student.routes.ts` has fully operational endpoints:
   - `POST /api/student/mocks/:mockId/register`
   - `GET /api/student/mocks/:mockId/details`

### Recommended Remediation:
In the implementation phase, create standard Next.js proxy route handlers for `register/route.ts` and `details/route.ts` forwarding JWT authorization headers to the backend server URL (`BACKEND_API_URL`).

---

## 4. Database Query & Performance Audit

### 4.1 Discovery Query Efficiency & N+1 Prevention
- **Inspection of `MockService.getMocksList`**:
  ```typescript
  const mocks = await prisma.mock.findMany({
    where: {
      status: { in: ['live', 'scheduled'] },
      target_role: { in: [userRole, 'all'] }
    },
    select: {
      id: true,
      title: true,
      mock_type: true,
      status: true,
      start_time: true,
      end_time: true,
      duration: true,
      total_marks: true,
      quiz_venue: true,
      _count: {
        select: {
          questions: true,
          registrations: true
        }
      }
    },
    orderBy: { start_time: 'asc' },
    take: 50
  });
  ```
- **Performance Evaluation**:
  - Uses Prisma `_count` aggregation, executing a single grouped SQL query rather than loading related question and registration models into memory (zero N+1 risk).
  - Bounded with `take: 50` to prevent memory exhaustion.
  - Recommended DB Index: `CREATE INDEX IF NOT EXISTS idx_mocks_discovery ON public.mocks (status, target_role, start_time);`

---

## 5. Real-Time Status Freshness & WebSocket Strategy

### Current State:
- Admin and Expert Live Session Analytics utilize WebSocket / Socket.IO rooms (`session-monitor-${mockId}`) for live participant counters, score updates, and force-submits.
- Student Overview currently uses static fetching on page load (`useEffect`).

### Evaluation for `ExecuteSessionModal`:
1. **Should the Modal open a WebSocket connection?**
   - **Recommendation: NO.** Opening Socket.IO connections for every browsing student creates unnecessary connection overhead on the WebSocket gateway.
2. **Optimal Real-Time Freshness Strategy**:
   - **Stale-While-Revalidate (SWR) or React Query with 30s Polling**: When the modal is open, poll `GET /api/student/mocks` every 30 seconds.
   - **Window Focus Revalidation**: Automatically revalidate when the candidate switches back to the tab.
   - **Local Optimistic Mutation**: When candidate clicks "Pre-Register", update the local card state immediately to `Registered` without waiting for a full list refetch.

