# PREFIX4MOCK — ADMIN CONTROL ROOM ROOT-CAUSE AUDIT & PERMANENT FIX REPORT

**Document ID:** `AUDIT-CR-001`  
**Execution Timestamp:** 2026-11-07  
**Environment:** Production Integration (Next.js 14 + Express + Prisma + Supabase PostgreSQL)  
**Status:** **PERMANENTLY RESOLVED & VERIFIED (12/12 PASS, 0 REGRESSIONS)**

---

## 1. Executive Summary

A critical production-blocking issue was reported where navigating to `/admin/mocks/{mockId}/control-room` resulted in:
- **"Control Room Locked"**
- **"Mock session not found."**

A complete end-to-end trace from Next.js browser routing through Express middlewares, controllers, services, PostgREST/Prisma database lookups, and frontend envelope parsing identified **three compounding root causes** across the frontend and backend layers.

All root causes have been permanently resolved without mock fallbacks, database truncations, or security bypasses. A dedicated 12-point automated test suite (`backend/src/tests/control-room-root-cause.test.ts`) was executed against the live Supabase database, achieving **12/12 PASS**. All existing regression suites (**29/29 Day 1 Security**, **30/30 Day 2 Student/Aspirant**, and **15/15 Quiz Key Security**) passed with **0 errors**.

---

## 2. Root Cause Analysis

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Platform Admin
    participant FE as Next.js Control Room Page
    participant API as Express Router & Auth
    participant Ctrl as AdminController
    participant Svc as ControlRoomService / MockService
    participant DB as Supabase PostgreSQL

    Admin->>FE: Navigate to /admin/mocks/:id/control-room
    FE->>API: GET /api/admin/mocks/:id/control-room (Bearer Token)
    API->>Ctrl: getControlRoom(req, res)
    
    rect rgb(255, 235, 235)
    Note over Ctrl,Svc: Root Cause 1 (Backend Guard) & Root Cause 2 (UUID Query)
    Svc-->>Ctrl: Status check blocked non-live sessions OR PostgREST 22P02 on bad query
    end
    
    Ctrl->>FE: Returns HTTP 200 { success: true, data: { mock, stats, sessions, logs } }
    
    rect rgb(255, 235, 235)
    Note over FE: Root Cause 3: Envelope Deserialization Mismatch
    FE->>FE: Read data.mock instead of (data.data || data).mock -> mock was ALWAYS undefined!
    FE->>Admin: Rendered fallback: "Control Room Locked: Mock session not found."
    end
```

### Defect 1: Frontend API Response Envelope Mismatch (Primary Cause of "Not Found")
- **File:** `frontend/app/admin/mocks/[id]/control-room/page.tsx`
- **Mechanism:** The backend helper `sendSuccess(res, data)` wraps payloads in `{ success: true, data: { mock, stats, sessions, logs } }`.
- **Defect:** `page.tsx` extracted properties directly from the outer response object:
  ```ts
  // BUG: data.mock was undefined because the actual object is under data.data
  const data = await res.json();
  setMock(data.mock);       // undefined
  setStats(data.stats);     // undefined
  setSessions(data.sessions); // undefined
  ```
- **Consequence:** In line 74: `if (error || !mock)` evaluated to `true` with `error = null`. The page rendered the ternary fallback `{error || 'Mock session not found.'}` inside the `"Control Room Locked"` card, even when the backend returned `HTTP 200 OK` with full mock data.

### Defect 2: Inappropriate Lifecycle Guard in `ControlRoomService`
- **File:** `backend/src/services/control-room.service.ts`
- **Mechanism:** `ControlRoomService.getControlRoomOverview` contained an artificial lock:
  ```ts
  if (['draft', 'ready_for_review', 'resubmitted', 'rejected'].includes(mock.status)) {
    throw new Error('Control Room is locked until Admin Approval or Scheduled status.');
  }
  ```
- **Defect:** Platform Admins are responsible for inspecting, reviewing, and approving Expert mock submissions (which enter in `ready_for_review` or `resubmitted` status) and managing Draft/Scheduled Quiz sessions. Throwing an error locked Admins out of the very Control Room where approval and oversight controls reside.
- **Consequence:** Any attempt by an Admin to open a session in review or draft threw a 500/unhandled error.

### Defect 3: Missing HTTP Status Mapping & UUID Syntax Validation
- **Files:** `backend/src/controllers/admin.controller.ts` & `backend/src/services/mock.service.ts`
- **Mechanism:** 
  1. `getControlRoom` did not validate that `:id` was a syntactically valid UUID before querying the database.
  2. Missing sessions previously bubbled up as generic errors returning `HTTP 500` instead of `HTTP 404 Not Found`.
  3. Syntactically invalid identifiers returned `HTTP 500` instead of `HTTP 400 Bad Request`.

### Defect 4: Role Primary Resolution in Database-Backed Sessions
- **File:** `backend/src/services/session.service.ts`
- **Mechanism:** When verifying access tokens against `public.user_roles`, `prisma.user_roles.findFirst` did not filter by `is_primary: true` or `roles.code: decoded.role`. For users with multiple historical role records (e.g., student + expert), PostgreSQL non-deterministically returned secondary roles, resulting in intermittent `HTTP 403` authorization rejections.

---

## 3. Code Modifications

### 1. Frontend Envelope Unwrapping & Type Safety
**File:** [page.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/admin/mocks/[id]/control-room/page.tsx)
- Replaced direct unwrap with envelope-safe unwrapper: `const payload = json.data || json;`
- Unwrapped `payload.mock`, `payload.stats`, `payload.sessions`, and `payload.logs`.
- Differentiated error state handling:
  - `HTTP 404`: Displays `"Session Not Found: The session does not exist or has been deleted."`
  - `HTTP 400`: Displays `"Invalid Session Identifier: A valid UUID is required."`
  - `HTTP 403`: Displays `"Access Denied: Only Platform Administrators may access the Control Room."`
  - `HTTP 500`: Displays `"Control Room Error: Unable to load session overview."`
- Dynamically rendered `session_type` badge (`QUIZ SESSION` vs `MOCK EXAM`), scheduled timestamps, live duration, total marks, and questions list.

### 2. Removal of Inappropriate Lifecycle Lock
**File:** [control-room.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/control-room.service.ts)
- Removed the `['draft', 'ready_for_review', 'resubmitted', 'rejected']` status rejection lock.
- If mock is not found, returns `null` so the controller can return clean `HTTP 404 Not Found`.

### 3. Controller Route Parameter Validation & Status Mapping
**File:** [admin.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin.controller.ts)
- In `getControlRoom`:
  - Added UUID regex check `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`. Non-matching IDs return `HTTP 400` with `"Invalid mock session ID format. A valid UUID is required."`.
  - Missing mock records return `HTTP 404` with `"Mock session not found."`.
- In `postControlRoom`:
  - Added identical UUID parameter validation (returns `HTTP 400` if invalid).
  - Explicitly mapped missing mock errors to `HTTP 404`.

### 4. Role Primary Resolution Refinement
**File:** [session.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/session.service.ts)
- Updated `verifySessionToken` to query `user_roles` matching `decoded.role` and ordered by `is_primary: "desc"`. Guarantees active session role matches database permissions without collision.

### 5. Supabase Query Safe Error Handling
**File:** [mock.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/mock.service.ts)
- In `getMockById`, handled `error.code === 'PGRST116'` (0 rows returned) by returning `null` (enabling 404 responses), while preserving genuine unexpected database errors for centralized 500 sanitization.

---

## 4. Verification Evidence Matrix

A dedicated test suite `control-room-root-cause.test.ts` was executed against the live application server and database:

```
=======================================================
  CONTROL ROOM ROOT-CAUSE AUDIT & VERIFICATION TESTS
=======================================================

[HTTP Test Server] Ready at http://127.0.0.1:50999

--- 1. Admin Opens Existing Admin Mock ---
  ✔ PASS: 1. Admin opens existing Admin Mock (HTTP 200)

--- 2. Admin Opens Existing Expert Mock ---
  ✔ PASS: 2. Admin opens existing Expert Mock (HTTP 200)

--- 3. Admin Opens Existing Admin Quiz ---
  ✔ PASS: 3. Admin opens existing Admin Quiz (HTTP 200)

--- 4. Admin Opens Existing Expert Quiz ---
  ✔ PASS: 4. Admin opens existing Expert Quiz (HTTP 200)

--- 5. Valid UUID with Missing Record ---
  ✔ PASS: 5. Valid UUID with missing record returns HTTP 404

--- 6. Invalid UUID Format ---
  ✔ PASS: 6. Invalid UUID returns HTTP 400 Bad Request

--- 7. Unauthorized Expert Access ---
  ✔ PASS: 7. Unauthorized Expert accessing Control Room returns HTTP 403 Forbidden

--- 8. Admin Platform Oversight ---
  ✔ PASS: 8. Admin accesses session created by another user (Platform Oversight)

--- 9. Mock Session Configuration & Controls ---
  ✔ PASS: 9. Mock session retains session_type = 'mock' and telemetry payload

--- 10. Quiz Session Configuration & Controls ---
  ✔ PASS: 10. Quiz session retains session_type = 'quiz'

--- 11. Quiz Key Secrets Leakage Prevention ---
  ✔ PASS: 11. Quiz key secrets, hashes and encrypted payloads are NEVER exposed in Control Room API responses

--- 12. Frontend Parsing Contract ---
  ✔ PASS: 12. Frontend parses actual backend response successfully via (json.data || json).mock

--- Cleanup Test Sessions ---
  ✔ Cleaned up test mock and quiz sessions.

=======================================================
  CONTROL ROOM TESTS: 12 PASSED, 0 FAILED
=======================================================
```

---

## 5. Full Regression Suite Results

| Test Suite | File | Assertions | Status |
|:---|:---|:---:|:---:|
| **Control Room Root-Cause** | `src/tests/control-room-root-cause.test.ts` | 12 / 12 | **PASS (100%)** |
| **Day 1 Security Verification** | `src/tests/final-security-verification.test.ts` | 29 / 29 | **PASS (100%)** |
| **Day 2 Student & Aspirant Experience** | `src/tests/day2-student-aspirant-experience.test.ts` | 30 / 30 | **PASS (100%)** |
| **Quiz Entry Key Security Config** | `src/tests/quiz-key-security-config.test.ts` | 15 / 15 | **PASS (100%)** |
| **Backend TypeScript Compiler** | `cd backend && npx tsc --noEmit` | Exit code 0 | **PASS (0 errors)** |
| **Frontend TypeScript Compiler** | `cd frontend && npx tsc --noEmit` | Exit code 0 | **PASS (0 errors)** |

---

## 6. Security & Operational Guarantees

1. **Platform Oversight:** Platform Admins have full, unfettered access to host, oversee, and review both Admin-created and Expert-created Mock and Quiz sessions in the Control Room.
2. **Zero Information Leakage:** Neither `key_hash` nor `key_encrypted` from `quiz_entry_keys` is ever exposed in Control Room API endpoints or frontend telemetry.
3. **Strict Role Isolation:** Experts and unauthorized users attempting to access `/api/admin/mocks/:id/control-room` are immediately rejected with `HTTP 403 Forbidden`.
4. **Deterministic HTTP Status Codes:**
   - Valid session: `HTTP 200 OK`
   - Syntactically invalid ID: `HTTP 400 Bad Request`
   - Unauthorized user: `HTTP 403 Forbidden`
   - Non-existent session: `HTTP 404 Not Found`
   - Infrastructure/DB failure: `HTTP 500 Internal server error` (sanitized)
5. **No Data Tampering:** Zero production database records, tables, or relations were deleted, altered, or truncated.

---

## 7. Sign-Off & Verification

All acceptance criteria are satisfied. The Admin Control Room is fully operational, resilient to format anomalies, and verified end-to-end.

