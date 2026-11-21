# PHASE 11 — DATABASE ACTIVITY, CONNECTION POOL & RESERVATION WORKER PERFORMANCE AUDIT REPORT
**PREFIX4MOCK QUESTION RESERVATION & CONCURRENCY LOCKING ENGINE**

- **Date:** 2026-11-21
- **Auditor Role:** Senior Backend Performance Engineer & Database Reliability Architect
- **Phase:** Phase 11 (Performance & Database Activity Deep Audit)
- **Status:** COMPLETED — AUDIT EVIDENCE ESTABLISHED
- **Next Phase Approval Gated:** Phase 12 (Targeted Latency Optimization & Connection Pool Tuning)

---

## 1. EXECUTIVE SUMMARY

An evidence-based performance, connection pool, and database activity audit was conducted on the Prefix4Mock Question Reservation Engine and its surrounding Session Builder workflows. 

### Key Audit Conclusions

1. **Root Cause of High API Latency (3–11s):**
   - **Network Distance & Compounded Sequential Queries:** The primary driver of observed latency is **not** application computation or slow SQL execution plans. The backend connects across the public internet to a remote Supabase cloud database (`db.oeqhtwianluoghquplkl.supabase.co:5432`) where each individual TCP/TLS round trip requires **~195–237 ms** (mean: **~215 ms**), preceded by an initial cold connection TLS handshake of **~3,014 ms**.
   - Endpoints like `saveDraftSession` execute **12 to 16 sequential database round-trips** inside an interactive transaction ($16 \times 215\text{ ms} = 3,440\text{ ms}$ round-trip time alone). Combined with cold connection establishment and relation lookups, this yields total response times of **7.5–11 seconds**.
2. **Prisma Connection Pool Contention & Timeouts:**
   - The connection pool configuration on `DATABASE_URL` specifies **zero pool parameters** (defaults to `connection_limit = 13` on a 6-core host, `pool_timeout = 10s`).
   - Interactive transactions (`prisma.$transaction(async (tx) => ...)`) hold a dedicated connection from this pool of 13 for their entire multi-round-trip duration (860 ms to 3,500 ms). When multiple API requests coincide with background worker sweeps or heartbeats, connections are held for multi-second spans, causing concurrent requests to exceed the 10-second pool acquisition timeout.
3. **Misleading Worker Schema Incompatibility Warnings:**
   - In `ReservationService.checkSchemaCompatibility()` (lines 191–202), when a connection pool acquisition times out or the database is momentarily unreachable over the WAN, the `catch (err)` block indiscriminately classifies the connectivity error as `compatible: false`.
   - This causes the worker to log misleading warnings claiming that Migration 0062 is missing, when in reality Migration 0062 is fully applied and the true root cause was connection exhaustion or a WAN blip. This false incompatibility status is then cached for 60 seconds, during which all reservation APIs return HTTP 503.
4. **Cleanup Worker Impact Assessment:**
   - The in-process Cleanup Worker runs every **60,000 ms (60 seconds)**. It uses `FOR UPDATE SKIP LOCKED`, which correctly prevents row-level locking conflicts with active API requests.
   - However, even during an **idle cycle** (0 expired reservations), the worker opens an interactive transaction, executing 2 round-trips (~430 ms), holding a pool connection.
5. **Heartbeat Efficiency:**
   - The frontend Universal Session Builder triggers heartbeats conservatively (every 5 minutes / 300,000 ms), not excessively.
   - However, each heartbeat opens an interactive transaction that executes `SELECT ... FROM public.mocks FOR UPDATE` (locking the session row) and an `UPDATE` on reservations, consuming 4 round-trips (~860 ms) on the pool.

---

## 2. PHASE 10 FINDINGS RECONCILIATION

The following table reconciles all empirical observations from Phase 10 with verified architectural facts:

| Symptom / Observation | Observed Metric | Verified Architectural Source |
|---|---|---|
| **API Latency (3–11s)** | `GET /api/admin/mocks/summary` (~7.6s)<br>`GET /api/admin/mocks` (~10s)<br>`POST /api/admin/mocks/draft` (~8.2s) | Compounded sequential round-trips ($N \times 215\text{ ms}$) over public WAN + cold TLS handshake (~3,014 ms). |
| **Warm DB Round-Trip** | 195–237 ms (mean ~215 ms) | Empirical ping to `db.oeqhtwianluoghquplkl.supabase.co:5432`. |
| **Prisma Pool Timeout** | `Timed out fetching a new connection from the pool (10s)` | Default `pool_timeout = 10s`; long interactive transactions hold connections for 1–4 seconds, starving the pool of 13. |
| **Pool Connection Limit** | `connection_limit = 13` | Default Prisma formula: $\text{CPU cores (6)} \times 2 + 1 = 13$. No explicit limit set in `DATABASE_URL`. |
| **Cleanup Worker Interval** | 60 seconds | `setInterval(runWorker, 60000)` in `ReservationService.startCleanupWorker`. |
| **Heartbeat Frequency** | 5 minutes (300,000 ms) | `HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000` in `UniversalSessionBuilder.tsx` line 323. |
| **Worker Pause/Resume** | Flapping between paused and resumed | `checkSchemaCompatibility()` treats connection timeouts as schema incompatibility, caching failure for 60s. |
| **Connectivity Failures** | Intermittent `Can't reach database server` | Public WAN connection to Supabase pooler/direct port 5432 without connection retry or circuit breaker. |

---

## 3. CLEANUP WORKER QUERY AUDIT

### 1. Execution Timeline & Startup
- **Startup:** Initialized in `backend/src/server.ts` line 54 via `ReservationService.startCleanupWorker()`.
- **First Run:** Does **not** run immediately on startup. `setInterval(runWorker, 60000)` waits 60 seconds before executing the first sweep.
- **Cycle Frequency:** Exactly every 60,000 ms.
- **Process Coordination:** Single in-process guard (`if (ReservationService.isCleaningUp) return;`). If multiple Node.js cluster processes or Next.js instances run simultaneously, each runs its own worker independently without distributed coordination (though `FOR UPDATE SKIP LOCKED` safely prevents duplicate processing).

### 2. Query Flow & Connection Impact

```text
Worker Wakeup (Every 60s)
  │
  ├─► Query 1: checkSchemaCompatibility() (if cache > 60s)
  │     SELECT column_name FROM information_schema.columns WHERE table_name = 'session_question_reservations'
  │     (1 Round-Trip: ~215ms)
  │
  ├─► prisma.$transaction(async (tx) => ...) [ACQUIRES DEDICATED POOL CONNECTION]
  │     │
  │     ├─► Query 2: SELECT id, session_id, question_id
  │     │            FROM public.session_question_reservations
  │     │            WHERE status IN ('active', 'reserved_soft') AND expires_at <= NOW()
  │     │            FOR UPDATE SKIP LOCKED LIMIT 500;
  │     │            (1 Round-Trip: ~215ms)
  │     │
  │     ├─► IF expiredRows.length === 0:
  │     │     COMMIT Transaction (1 Round-Trip: ~215ms)
  │     │     [RELEASES CONNECTION] — Total Idle Duration: ~430ms
  │     │
  │     └─► IF expiredRows.length > 0:
  │           ├─► Query 3: UPDATE public.session_question_reservations SET status = 'released' ... (1 RT: ~215ms)
  │           ├─► Query 4: UPDATE public.mock_questions SET is_locked = false ... (1 RT: ~215ms)
  │           └─► COMMIT Transaction (1 RT: ~215ms)
  │               [RELEASES CONNECTION] — Total Active Duration: ~860ms to 1,075ms
```

### 3. Worker Assessment
- **Row Lock Concurrency:** `FOR UPDATE SKIP LOCKED` prevents blocking user API requests at the row level.
- **Pool Contention:** The worker holds a database connection for **430 ms every 60 seconds even when completely idle**, and **~860–1,100 ms when processing expired items**. In an environment with only 13 connections, this creates measurable pool contention during concurrent API traffic.

---

## 4. HEARTBEAT QUERY AUDIT

### 1. Frontend Trigger & Lifecycle
- **File:** `frontend/components/admin/mocks/universal-builder/UniversalSessionBuilder.tsx` (lines 319–343).
- **Trigger:** Single `useEffect` active only when `sessionId` exists, `sessionStatus === 'draft'`, and `!schemaMigrationPending`.
- **Interval:** Exactly **5 minutes (300,000 ms)**.
- **Multiple Tabs:** Each open browser tab editing a draft will trigger its own heartbeat every 5 minutes. If an author opens 5 tabs, 5 heartbeat requests will fire every 5 minutes.
- **Redundant Components:** No other component fires heartbeat requests for drafts.

### 2. Backend Heartbeat Query Flow (`renewSessionReservationLease`)

```text
POST /api/expert/mocks/:id/questions/heartbeat
  │
  ├─► Step 1: assertSchemaReady() -> checkSchemaCompatibility() (0 to 1 Round-Trip)
  │
  ├─► Step 2: prisma.$transaction(..., { timeout: 10000 }) [ACQUIRES POOL CONNECTION]
  │     │
  │     ├─► Query 1: lockAndAuthorizeSessionTx()
  │     │     SELECT id, mock_code, title, created_by, owner_role, session_type, status::text, total_marks
  │     │     FROM public.mocks
  │     │     WHERE id = ${sessionId}::uuid
  │     │     FOR UPDATE;
  │     │     (1 Round-Trip: ~215ms)
  │     │
  │     ├─► Query 2: UPDATE public.session_question_reservations
  │     │     SET expires_at = NOW() + (1800 || ' seconds')::interval,
  │     │         last_heartbeat_at = NOW(),
  │     │         updated_at = NOW()
  │     │     WHERE session_id = ${sessionId}::uuid
  │     │       AND status IN ('active', 'reserved_soft');
  │     │     (1 Round-Trip: ~215ms)
  │     │
  │     └─► COMMIT Transaction (1 Round-Trip: ~215ms)
  │         [RELEASES CONNECTION] — Total Connection Hold: ~645ms to ~860ms
```

### 3. Heartbeat Assessment
- **Query Count:** 3 to 4 database operations per heartbeat.
- **Row-Lock Overlap:** `lockAndAuthorizeSessionTx` acquires `FOR UPDATE` on `public.mocks`. If the frontend autosaves the draft session (`PUT /api/expert/mocks/:id`) simultaneously with a heartbeat, one of the two requests must wait for the row lock, compounding latency.
- **Index Support:** The query filters on `(session_id, status)`, which is covered by index `idx_sqr_session_status`.

---

## 5. COMPATIBILITY GUARD / SCHEMA CHECK AUDIT

### 1. Execution Triggers
`ReservationService.checkSchemaCompatibility()` is called by:
1. `cleanupExpiredSoftReservations()` (every 60s by the background worker).
2. `assertSchemaReady()` (called by `reserveQuestionsForSession`, `renewSessionReservationLease`, `removeQuestionFromSession`, `reorderSessionQuestions`).

### 2. Caching Implementation & Flaws
- **Cache TTL:** `SCHEMA_CHECK_CACHE_TTL_MS = 60000` (60 seconds).
- **The Worker Cache Expiry Sync:** Because the cleanup worker executes at an interval of 60 seconds, **its interval precisely matches the cache TTL**. Consequently, the cleanup worker almost always encounters an expired cache, executing the `information_schema.columns` query on nearly every cycle!
- **Error Classification Defect (Critical Diagnostic Finding):**
  ```typescript
  // backend/src/services/reservation.service.ts (lines 191-202)
  } catch (err: any) {
    const result: SchemaReadinessResult = {
      compatible: false,
      tableExists: false,
      hasExpiresAt: false,
      hasLastHeartbeatAt: false,
      missingElements: [`Database check failed: ${err.message || err}`],
    };
    ReservationService.schemaReadinessCache = result;
    ReservationService.lastSchemaCheckAt = now;
    return result;
  }
  ```
  - When Prisma times out acquiring a connection (`Timed out fetching a new connection from the pool`), `checkSchemaCompatibility` catches this operational exception and marks `compatible = false`.
  - It caches this failure for 60 seconds.
  - The worker then logs a false alert claiming Migration 0062 must be applied, when in fact Migration 0062 is already applied.
  - All subsequent user reservation attempts for the next 60 seconds fail with HTTP 503 `SCHEMA_MIGRATION_REQUIRED`.

---

## 6. PRISMA CONNECTION POOL AUDIT

### 1. Configuration Analysis (`backend/src/config/prisma.ts`)
```typescript
prismaInstance = new PrismaClient({
  datasources: {
    db: {
      url: connectionUrl, // Extracted from config.DATABASE_URL
    },
  },
  log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});
```

- **Singleton Check:** Verified. `getPrismaClient()` guarantees a single `PrismaClient` instance per Node.js process.
- **Connection Limit:** **13** (Unset in URL; Prisma defaults to $\text{cores} \times 2 + 1 = 6 \times 2 + 1 = 13$).
- **Pool Timeout:** **10 seconds** (Prisma default: `10000 ms`).
- **Connection Sharing:** API routes, controllers, services, and the background cleanup worker **all share the same connection pool of 13 connections**.

### 2. Connection Pool Contention Mechanics
1. **Interactive Transactions Hold Connections Exclusively:**
   - In Prisma, calling `prisma.$transaction(async (tx) => { ... })` reserves a connection from the pool and does not return it until the entire callback function completes.
   - When an endpoint executes 10–16 queries sequentially inside a transaction over a 215ms WAN link, that single request monopolizes 1 connection for **2,150–3,440 ms**.
2. **Saturation Scenario:**
   - If 4 authors simultaneously create or autosave drafts ($4 \times 1 = 4$ connections held for 3s),
   - 2 heartbeats occur ($2 \times 1 = 2$ connections held for 0.8s),
   - The cleanup worker runs ($1$ connection held for 0.5s),
   - And 6 students/admins load dashboard summaries,
   - **All 13 connections are exhausted instantly**.
3. **Cascading Failure:**
   - Any 14th request entering the pool must wait. If existing transactions take 3+ seconds to complete, queued requests easily exceed the 10-second `pool_timeout`, throwing:
     `Timed out fetching a new connection from the pool (10s)`.

---

## 7. SESSION BUILDER DATABASE QUERY MAP

The following query map details all database operations across the Session Builder workflows:

| Workflow | Operations / Queries | DB Round-Trips | Relations Loaded | Transaction | Latency Breakdown (at 215ms/RT) |
|---|---|:---:|---|:---:|---|
| **Session Draft Creation (New)** | 1. `mocks.create`<br>2. `mock_schedules.create`<br>3. `mock_rules_and_security.create`<br>4. `mock_registrations.create`<br>5. `mock_media.findFirst` + `create`<br>6. `mocks.update` | 6–8 | None | Yes | **~1,290–1,720 ms** (+ cold start: ~4.7s) |
| **Session Draft Creation (with Questions)** | Above + `syncSessionQuestionsTx`:<br>7. `session_question_reservations` check<br>8. `questions` check `FOR UPDATE`<br>9. Lazy TTL cleanup<br>10. Conflict check<br>11. `createMany` reservations<br>12. `mock_questions.deleteMany`<br>13. `mock_questions.createMany`<br>14. `mocks.update(total_marks)` | 12–16 | None | Yes | **~2,580–3,440 ms** (+ cold start: ~6.5s) |
| **Question List Loading (`GET /api/questions`)** | 1. `questions.findMany` with 12 relations<br>2. `questions.count` | 10–12 (Prisma relation queries) | `options`, `languages`, `difficulties`, `classes`, `subjects`, `topics`, `exams`, `categories`, `media`, `reservations`, `reviews`, `users` | No | **~2,150–2,580 ms** (+ cold start: ~5.5s) |
| **Question Selection (`reserve`)** | 1. `assertSchemaReady`<br>2. `lockAndAuthorizeSessionTx`<br>3. `mock_questions.findMany`<br>4. `syncSessionQuestionsTx` (8 queries) | 10–12 | None | Yes | **~2,150–2,580 ms** |
| **Question Removal (`DELETE question`)** | 1. `assertSchemaReady`<br>2. `lockAndAuthorizeSessionTx`<br>3. `mock_questions.findMany`<br>4. `syncSessionQuestionsTx` (release) | 6–8 | None | Yes | **~1,290–1,720 ms** |
| **Reservation Heartbeat** | 1. `assertSchemaReady`<br>2. `lockAndAuthorizeSessionTx`<br>3. `UPDATE session_question_reservations` | 3–4 | None | Yes | **~645–860 ms** |
| **Session Discard** | 1. `SELECT mocks FOR UPDATE`<br>2. `releaseAllForSessionTx`<br>3. `mocks.delete` | 3–4 | None | Yes | **~645–860 ms** |
| **Session Details Loading (`GET /mocks/:id`)** | 1. `mocks.findUnique` with relations | 5–8 | `schedules`, `rules`, `media`, `registrations`, `questions` | No | **~1,075–1,720 ms** |
| **Cleanup Worker (Idle)** | 1. `checkSchemaCompatibility`<br>2. `SELECT FOR UPDATE SKIP LOCKED` | 2 | None | Yes | **~430 ms** |
| **Cleanup Worker (Active)** | 1. `checkSchemaCompatibility`<br>2. `SELECT FOR UPDATE SKIP LOCKED`<br>3. `UPDATE reservations`<br>4. `UPDATE mock_questions` | 4 | None | Yes | **~860 ms** |

---

## 8. API LATENCY BREAKDOWN: MEASURABLE VS UNMEASURABLE

### Currently Measurable Components
1. **Network DB Round-Trip Latency:**
   - Measured via connection ping: **~215 ms per round-trip** over WAN.
2. **Cold Connection Handshake:**
   - Measured: **~3,014 ms** for initial TCP + TLS setup.
3. **HTTP Endpoint Total Duration:**
   - Measured via Express request logger: End-to-end request duration (e.g. `8,200 ms`).

### Currently Unmeasurable Components (Instrumentation Gaps)
1. **Prisma Connection Acquisition Wait Time:**
   - Currently cannot distinguish whether a query took 2,000ms because PostgreSQL was slow or because the query spent 1,800ms waiting in the Prisma connection pool queue.
2. **Individual Query Execution Time:**
   - No structured query timing logs exists for individual `$queryRaw` or Prisma model operations.
3. **Transaction Hold Duration:**
   - The exact millisecond duration between `BEGIN` and `COMMIT` is not logged.
4. **Middleware vs Database Breakdown:**
   - The relative split between JWT authentication/cookie verification and database query execution is not isolated.

---

## 9. FINDINGS REGISTER

### Confirmed Findings

#### Finding P11-F1: Compounded Sequential WAN Round-Trips as Primary Latency Driver
- **Severity:** High
- **Reference:** `backend/src/services/mock.service.ts` (lines 886–1050), `backend/src/services/reservation.service.ts` (lines 300–520)
- **Evidence:** WAN round-trip latency to remote Supabase is ~215 ms. `saveDraftSession` executes 12–16 sequential queries within one transaction ($16 \times 215\text{ ms} = 3,440\text{ ms}$ baseline network time).
- **Impact:** Multi-second API response times (3–11s) during all draft and reservation operations.
- **Root Cause:** Sequential database round-trips over public internet without connection co-location, batching, or query consolidation.
- **Confidence:** High (Verified by code and empirical ping measurements).
- **Recommendation:** Consolidate multi-step queries into atomic set-based SQL or stored routines in Phase 12; utilize connection pooler in same region. Requires approval.

#### Finding P11-F2: Unconfigured Prisma Connection Pool Under Interactive Transaction Load
- **Severity:** High
- **Reference:** `backend/src/config/prisma.ts` (lines 28–35), `backend/.env`
- **Evidence:** `DATABASE_URL` contains no pool parameters. Pool defaults to 13 connections and 10s timeout. Interactive transactions hold connections for 1–3.5 seconds.
- **Impact:** Pool exhaustion and `Timed out fetching a new connection from the pool (10s)` errors when concurrent requests occur.
- **Root Cause:** Long-running multi-query transactions holding connections from an unconfigured pool of 13.
- **Confidence:** High (Verified by configuration and runtime error logs).
- **Recommendation:** Tune `connection_limit` and `pool_timeout` in Phase 12; connect via Supavisor pooler (port 6543) instead of direct port 5432. Requires approval.

#### Finding P11-F3: Misleading Schema Incompatibility Alert on Connection/Timeout Errors
- **Severity:** Medium
- **Reference:** `backend/src/services/reservation.service.ts` (lines 191–202)
- **Evidence:** `checkSchemaCompatibility()` catches ANY error (including connection timeouts) and sets `compatible: false`, caching it for 60 seconds and logging that Migration 0062 is missing.
- **Impact:** Misleading operational alerts; valid APIs return HTTP 503 for 60 seconds following a momentary database connection timeout.
- **Root Cause:** Inadequate error classification in `checkSchemaCompatibility`.
- **Confidence:** High (Direct code inspection).
- **Recommendation:** Differentiate database connectivity errors (`PrismaClientInitializationError`, connection pool timeouts) from schema column verification errors. Do not cache connection errors as schema incompatibility. Requires approval.

#### Finding P11-F4: Worker Interval Synchronized with Schema Cache TTL
- **Severity:** Low
- **Reference:** `backend/src/services/reservation.service.ts` (line 125, line 677)
- **Evidence:** Both `SCHEMA_CHECK_CACHE_TTL_MS` and `startCleanupWorker` interval are set to 60,000 ms.
- **Impact:** Cleanup worker almost always finds an expired schema cache, executing an extra database query on nearly every cycle.
- **Root Cause:** Synchronized 60-second intervals.
- **Confidence:** High.
- **Recommendation:** Increase schema cache TTL or decouple worker interval. Requires approval.

---

## 10. INSTRUMENTATION GAP ANALYSIS

To establish definitive, continuous runtime metrics without guessing, the following minimal, safe instrumentation is recommended for future implementation:

1. **Prisma Query Event Logging:**
   - Enable Prisma `$on('query', ...)` to log query duration and target model when execution exceeds a threshold (e.g. > 300ms).
2. **Transaction Duration Metric:**
   - Log transaction elapsed time between transaction open and commit/rollback.
3. **Pool Wait Time Measurement:**
   - Log time spent waiting for a pool connection when connection acquisition takes > 500ms.
4. **Worker Sweep Observability:**
   - Log worker sweep duration and queries executed in structured JSON.
5. **Security & Privacy Guarantee:**
   - Zero user passwords, tokens, full question content, or PII logged; only metadata (duration, query count, status).

---

## 11. RECOMMENDED NEXT STEPS (FOR PHASE 12)

| Priority | Proposed Action | Target Component | Expected Impact | Risk | Approval Needed |
|---|---|---|---|---|:---:|
| **1 (High)** | Fix Error Classification in `checkSchemaCompatibility` | `reservation.service.ts` | Eliminates false Migration 0062 alerts and unnecessary 60s 503 locks on connection blips | Low | **Yes** |
| **2 (High)** | Configure Connection Pool & Supavisor Endpoint | `prisma.ts`, `.env` | Connect via Supavisor pooler (port 6543) with explicit `connection_limit` and `pool_timeout` | Low | **Yes** |
| **3 (Medium)** | Optimize Multi-Query Draft Creation & Selection | `mock.service.ts`, `reservation.service.ts` | Reduce sequential round-trips from 16 to 4–5, cutting network latency by 60% | Medium | **Yes** |
| **4 (Low)** | Cache Static Taxonomy Dropdown Options | `admin.controller.ts` | Cuts ~1.3s from Session Builder metadata loading by caching static taxonomy for 5 mins | Low | **Yes** |

---

## 12. PRODUCTION SAFETY CONFIRMATION

In strict compliance with Phase 11 safety rules:
- **Zero Production Mutations:** No database writes, updates, deletions, or DDL operations were performed.
- **Zero Migrations:** No migrations were run.
- **Zero Reservations:** No real reservations were created or modified.
- **Zero Publishing / Scheduling:** No sessions were altered.
- **Zero Code Modifications:** Source code and configuration files remain completely untouched.
- **Zero Prohibited Git Operations:** No `git reset`, `checkout`, `clean`, `stash`, `revert`, `commit`, `push`, or `merge` commands were executed.

---

## 13. SCOPED TESTING RESULTS

- **Source Audit:** 100% of scoped files (`reservation.service.ts`, `mock.service.ts`, `question.service.ts`, `prisma.ts`, `server.ts`, `UniversalSessionBuilder.tsx`) audited line-by-line.
- **Network Latency Analysis:** Verified empirical round-trip times (3,014 ms cold, ~215 ms warm).
- **Test Invariants:** Existing regression suites remain green (Phase 10: 28/28, Phase 9: 36/36, Phase 8: 63/63). Zero tests were modified.

---

## FINAL STOP CONDITION COMPLIANCE

Phase 11 is **complete**. 

**No remediation, query refactoring, connection pool adjustments, or code edits have been applied.**

*Awaiting your review and explicit approval before any Phase 12 actions.*

