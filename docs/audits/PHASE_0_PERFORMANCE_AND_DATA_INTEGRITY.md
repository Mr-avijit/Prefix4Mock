# PHASE 0: PERFORMANCE & DATA INTEGRITY
## Query Analysis, Concurrency Guarantees & Index Inventory

### Document Status: Golden Performance Audit Reference (Strictly Audit Only)
**Repository:** Prefix4Mock  
**Target Roles:** Student, Aspirant  
**Files Audited:** `backend/src/controllers/student.controller.ts`, `backend/src/services/mock.service.ts`, `backend/prisma/schema.prisma`

---

## 1. Discovery Query Performance & N+1 Audit

### 1.1 Source Code Inspection (`StudentController.getAvailableMocks`)
In `backend/src/controllers/student.controller.ts:415-470`:
```typescript
// 1. Single filtered query for public mock sessions
const { data: mocks, error } = await query;

// 2. Batched Registration Lookup (Zero N+1)
const mockIds = (mocks || []).map((m: any) => m.id);
if (mockIds.length > 0) {
  const { data: registrations } = await adminClient
    .from("session_registrations")
    .select("mock_id")
    .eq("user_id", req.user.id)
    .in("mock_id", mockIds);
}

// 3. Batched Active Sessions Lookup (Zero N+1)
if (mockIds.length > 0) {
  const { data: activeSessions } = await adminClient
    .from("test_sessions")
    .select("id, mock_id")
    .eq("user_id", req.user.id)
    .in("mock_id", mockIds)
    .in("status", ["created", "active", "paused"]);
}
```

### 1.2 Evaluation & Verification:
- **N+1 Risk**: **ZERO N+1 DETECTED `[VERIFIED]`.** Registrations and active attempts are not queried inside a loop. They are fetched using two batched `.in("mock_id", mockIds)` SQL queries.
- **Query Count**: Exactly 3 indexed SQL queries per discovery load:
  1. `SELECT FROM mocks WHERE status IN (...) AND target_role IN (...)`
  2. `SELECT FROM session_registrations WHERE user_id = $1 AND mock_id = ANY($2)`
  3. `SELECT FROM test_sessions WHERE user_id = $1 AND mock_id = ANY($2) AND status IN ('created', 'active', 'paused')`
- **Result Set Limiting**: Bounded by Supabase/Prisma default limits.

---

## 2. Database Index Inventory

The following PostgreSQL B-tree indexes exist in `backend/prisma/schema.prisma` covering all assessment discovery and execution pathways:

| Table | Index Name | Columns Indexed | Type | Purpose | Finding Classification |
|---|---|---|---|---|---|
| `public.mocks` | `idx_mocks_status` | `(status)` | B-tree | Filters `status IN ('live', 'scheduled')` | `[VERIFIED]` |
| `public.mocks` | `idx_mocks_type_status` | `(session_type, status)` | B-tree | Fast compound filtering by Mock vs Quiz | `[VERIFIED]` |
| `public.mocks` | `idx_mocks_scheduled_at` | `(scheduled_at)` | B-tree | Chronological sorting by start window | `[VERIFIED]` |
| `public.session_registrations` | `uq_session_registration` | `(mock_id, user_id)` | **UNIQUE** | Prevents duplicate user registrations | `[VERIFIED]` |
| `public.session_registrations` | `idx_session_reg_user` | `(user_id)` | B-tree | Fast candidate registration lookup | `[VERIFIED]` |
| `public.session_registrations` | `idx_session_reg_mock` | `(mock_id)` | B-tree | Participant counting | `[VERIFIED]` |
| `public.quiz_entry_keys` | `uq_active_quiz_key_hash` | `(key_hash)` | **UNIQUE** | Constant-time HMAC lookup | `[VERIFIED]` |
| `public.quiz_key_rate_limits` | `uq_quiz_key_user_mock` | `(mock_id, user_id)` | **UNIQUE** | Atomic per-candidate lockout tracking | `[VERIFIED]` |
| `public.quiz_key_rate_limits` | `idx_quiz_key_ip` | `(client_ip, last_attempt_at)` | B-tree | IP DDoS / brute force rate-limiting | `[VERIFIED]` |
| `public.test_sessions` | `idx_test_sessions_user_type_status` | `(user_id, mock_session_type, status)` | B-tree | Fast resume & active attempt lookup | `[VERIFIED]` |
| `public.test_sessions` | `idx_test_sessions_mock` | `(mock_id)` | B-tree | Session participant joins | `[VERIFIED]` |

---

## 3. Data Integrity & Concurrency Risk Analysis

### 3.1 Idempotent Registration (`uq_session_registration`)
- In `student.controller.ts:607-615`:
  `adminClient.from("session_registrations").upsert({ ... }, { onConflict: "mock_id,user_id" })`
- **Result**: Atomic at the PostgreSQL database level. Concurrent pre-registration clicks produce zero primary key conflicts or duplicate rows `[VERIFIED]`.

### 3.2 Active Attempt Conflict Guard (Controller vs Database)
- In `student.controller.ts:755-771`:
  Checks `test_sessions.select("id, status").eq("user_id", req.user.id).eq("mock_id", mockId).in("status", ["created", "active", "paused"])`.
  If found, returns `409 Conflict`.
- **Architectural Observation `[RISK]`**:
  There is currently no PostgreSQL partial unique constraint on `(user_id, mock_id)` where `status IN ('created', 'active', 'paused')`.
  - Under normal usage, the controller check reliably returns `409 Conflict` (verified in `phase4-student-aspirant.test.ts` test 13).
  - Under extreme sub-millisecond simultaneous double-clicks, two concurrent requests could both pass the `findFirst` query before the first insert completes.
  - *Recommendation*: While controller enforcement is sufficient for Phase 1, a future database migration should add `CREATE UNIQUE INDEX uq_active_test_session ON test_sessions (user_id, mock_id) WHERE status IN ('created', 'active', 'paused');`.

---

## 4. In-Flight Question Payload Privacy & Anti-Cheating

- **Payload Sanitization (`phase4-student-aspirant.test.ts` Scenario 14)**:
  - When a candidate begins an assessment (`GET /api/student/mocks/session/:id`), the server fetches questions from the question bank.
  - It maps over each question's `options` array, explicitly omitting:
    - `is_correct`
    - `explanation`
    - `marking_notes`
  - Automated test assertion **PASS 14.2**: Confirmed exactly `0` `is_correct` occurrences across the entire candidate response body `[VERIFIED]`.
- **Authoritative Expiry (`phase4-student-aspirant.test.ts` Scenario 20)**:
  - When `expires_at` is reached, `saveAnswer` and `submitMock` reject subsequent student inputs with `400 Bad Request` (`"Session has expired"`).
  - Client-side clock manipulation cannot grant extra time `[VERIFIED]`.

---

## 5. Summary of Claims: Verified vs Unverified

| Claim | Evidence Source | Verdict |
|---|---|---|
| Discovery query has no N+1 query leaks | Source inspection of lines 415-470 | **`[VERIFIED]`** |
| Quiz key rate limit is backed by database | Prisma schema line 1748 & `quiz-key.service.ts` | **`[VERIFIED]`** |
| Registration is protected against duplicates | Unique index `uq_session_registration` | **`[VERIFIED]`** |
| Question options leak zero answers | Verified via live test 14.2 in `phase4-student-aspirant.test.ts` | **`[VERIFIED]`** |
| Active attempt has DB-level unique constraint | Checked schema lines 2603-2610 (No partial index) | **`[RISK]`** (Controller only) |
| System can handle 10,000 concurrent candidates | No load test executed in this phase | **`[NOT TESTED]`** |

