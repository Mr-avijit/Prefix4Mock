# PHASE 9 — SECURITY, AUTHORIZATION, RBAC & OWNERSHIP DEEP AUDIT REPORT
**PREFIX4MOCK QUESTION RESERVATION & CONCURRENCY LOCKING ENGINE**

- **Date:** 2026-11-21
- **Auditor Role:** Senior Application Security Engineer, Backend Security Architect, API Authorization Specialist & PostgreSQL Security Auditor
- **Phase:** Phase 9 (Security, Authorization, RBAC & Ownership Deep Audit)
- **Status:** COMPLETED
- **Verdict:** `PHASE 9 COMPLETE — READY FOR PHASE 10`

---

## A. EXECUTIVE SUMMARY

An exhaustive, multi-layered security and authorization audit was conducted across the Prefix4Mock Question Reservation Engine, Universal Session Builder APIs, backend controllers, services, middleware, frontend API proxies, and PostgreSQL database access patterns.

### Key Audit Conclusions
1. **Trusted Identity Enforcement:** User identity (`userId`) and role (`role`) are derived exclusively from cryptographically verified server-side tokens (`req.user.id`, `req.user.role`). Client-supplied body, query, or header overrides (e.g. `userId`, `role`, `reserved_by`, `reserved_role`) are completely ignored and cannot spoof ownership or escalate privileges.
2. **Strict RBAC & Privilege Separation:** The administrative boundary between `admin` and `expert` is securely enforced across Express routes, controller layers, and service methods. Experts cannot approve, publish, schedule, or activate Mock Sessions directly, nor can they access any administrative session endpoints (HTTP 403 Forbidden).
3. **Robust IDOR / BOLA Prevention:** Row-level authorization inside `ReservationService.lockAndAuthorizeSessionTx` and `MockService.discardDraftSession` verifies `session.created_by === userId` for all non-admin users. Cross-user reservation, heartbeat renewal, question removal, reordering, and draft discard attempts by unauthorized experts are rejected with HTTP 403 Forbidden with **zero state mutations**.
4. **Question Visibility & Isolation Guard:** Experts are restricted to selecting either their own questions (`created_by === userId`) or approved shared mock questions (`session_type === 'mock' && status === 'approved'`). Quiz questions created by other users and unapproved mock questions are strictly inaccessible via both catalog queries and direct UUID reservation requests.
5. **Terminal Session Locking:** Sessions in terminal or published states (`completed`, `archived`, `live`, `published`) are locked against unauthorized question modifications.
6. **Input Validation & SQL Injection Immunity:** All reservation database operations utilize parameterized queries (`Prisma.sql`), strict hexadecimal UUID regex validation (`/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`), and deduplication sets, eliminating SQL injection and prototype pollution vulnerabilities.
7. **Production Safety & Test Verification:** Zero production mutations occurred during this audit. All 36 dedicated Phase 9 security regression tests passed, 63 Phase 8 tests passed, and both backend and frontend TypeScript builds succeeded with zero errors.

---

## B. AUDIT SCOPE

The audit inspected all components along the complete request execution path:

| Layer | Component / File | Inspected Functionality |
|---|---|---|
| **Frontend Proxy** | `frontend/lib/backend-proxy.ts` | Cookie forwarding, Bearer header injection, origin preservation |
| **Frontend API Routes** | `frontend/app/api/admin/mocks/[id]/questions/*`<br>`frontend/app/api/expert/mocks/[id]/questions/*`<br>`frontend/app/api/cron/reservations/cleanup/route.ts` | Next.js API route proxies for reserve, heartbeat, reorder, release, discard |
| **HTTP Middleware** | `backend/src/middleware/auth.middleware.ts`<br>`backend/src/middleware/role.middleware.ts`<br>`backend/src/middleware/onboarding.middleware.ts` | JWT/Cookie session authentication, role guard (`requireRole`), onboarding gate |
| **API Routers** | `backend/src/routes/admin.routes.ts`<br>`backend/src/routes/expert.routes.ts`<br>`backend/src/routes/cron.routes.ts` | Route-level middleware binding, URL parameter structure |
| **Controllers** | `backend/src/controllers/admin.controller.ts`<br>`backend/src/controllers/expert.controller.ts`<br>`backend/src/controllers/cron.controller.ts` | Request extraction, identity binding, error mapping, status code handling |
| **Service Layer** | `backend/src/services/reservation.service.ts`<br>`backend/src/services/mock.service.ts`<br>`backend/src/services/question.service.ts` | Core authorization logic, question isolation, transaction locking, lifecycle transitions |
| **Database Migrations** | `supabase/migrations/0062_session_question_reservations_and_locking.sql` | Table constraints, partial unique indexes, RLS policies |

---

## C. AUTHENTICATION & IDENTITY TRUST AUDIT

### 1. Token Validation & Session Verification
- Evaluation occurs in `backend/src/middleware/auth.middleware.ts`:
  1. Checks `Authorization: Bearer <token>` header or HttpOnly cookie (`app_session` / `app_access_token`).
  2. Resolves token via `SessionService.verifySessionToken(token)`.
  3. Verifies active session status and user block status in `public.user_sessions` and `public.users`.
  4. If access token is expired, transparently rotates session via HttpOnly refresh cookie (`app_refresh_token`) with reuse detection.
  5. Populates `req.user = { id, email, role, ... }` on success, or terminates request with HTTP 401 Unauthorized.

### 2. Request Spoofing Immunity
- **Client Request Body:**
  - Neither `AdminController` nor `ExpertController` reads `userId`, `expertId`, `role`, `reserved_by`, or `reserved_role` from `req.body`.
  - In `AdminController`:
    ```typescript
    userId: req.user!.id,
    role: "admin",
    ```
  - In `ExpertController`:
    ```typescript
    userId: req.user.id,
    role: "expert",
    ```
- **Conclusion:** Identity and role are derived **exclusively from trusted server-side authentication**. Client-controlled ownership tampering is impossible at the controller and service boundaries.

---

## D. ADMIN vs EXPERT AUTHORIZATION MATRIX

The following matrix documents server-side enforcement across the session reservation lifecycle:

| Operation | Endpoint | Admin Allowed | Expert Allowed | Ownership Check Enforced | Lifecycle Restrictions |
|---|---|:---:|:---:|:---:|---|
| **Create Draft** | `POST /api/expert/mocks/draft` | Yes | Yes | N/A (creates new) | Allows creation in draft status |
| **View Draft** | `GET /api/expert/mocks/:id` | Yes | Yes | Yes (`mock.created_by === userId`) | None |
| **Edit Draft Settings** | `PUT /api/expert/mocks/:id` | Yes | Yes | Yes (`mock.created_by === userId`) | Expert cannot edit completed or live sessions |
| **Select / Reserve Questions** | `POST /api/expert/mocks/:id/questions/reserve` | Yes | Yes | Yes (`session.created_by === userId`) | Blocked on `completed`, `archived`, `live` (quiz) |
| **Renew Heartbeat** | `POST /api/expert/mocks/:id/questions/heartbeat` | Yes | Yes | Yes (`session.created_by === userId`) | Extends soft lease by 30 mins; blocked on completed |
| **Reorder Questions** | `PUT /api/expert/mocks/:id/questions/reorder` | Yes | Yes | Yes (`session.created_by === userId`) | Blocked on completed/archived |
| **Release Single Question** | `DELETE /api/expert/mocks/:id/questions/:questionId` | Yes | Yes | Yes (`session.created_by === userId`) | Blocked on completed/archived |
| **Discard Draft** | `POST /api/expert/mocks/:id/discard` | Yes | Yes | Yes (`session.created_by === userId`) | Allowed for `draft`, `rejected`, `pending_review` |
| **Submit for Review** | `POST /api/expert/mocks/:id/submit` | Yes | Yes | Yes (`mock.created_by === userId`) | Requires min 10 questions; sets `pending_review` |
| **Direct Approval** | `POST /api/admin/mocks/approval` | Yes | **No (403)** | N/A (Admin only) | Platform admin approval only |
| **Direct Publish / Schedule** | `PUT /api/expert/mocks/:id` (with status) | Yes | **No (403)** | N/A (Admin only) | Experts attempting `live`/`scheduled` trigger 403 |
| **Archive Session** | `PUT /api/admin/mocks/:id` | Yes | Limited | Admin unrestricted; Expert only own quizzes | Atomically releases all question reservations |
| **Cleanup Expired Leases** | `POST /api/cron/reservations/cleanup` | Cron Secret | **No (401)** | N/A (CRON_SECRET only) | Reclaims soft leases where `expires_at <= NOW()` |

---

## E. IDOR / BOLA & CROSS-USER TESTING RESULTS

All scenarios were executed against isolated synthetic test identities (`expertUserA: 11111111-...`, `expertUserB: 22222222-...`, `adminUser: 99999999-...`):

| Test Scenario | Action Tested | Result | Response Code | State Mutation |
|---|---|---|:---:|:---:|
| **Scenario 1** | Expert A reserves questions on Expert B's session | REJECTED | `403 Forbidden` | Zero rows inserted/updated |
| **Scenario 2** | Expert A attempts heartbeat renewal on Expert B's session | REJECTED | `403 Forbidden` | Zero rows updated |
| **Scenario 3** | Expert A attempts single question release on Expert B's session | REJECTED | `403 Forbidden` | Zero rows released |
| **Scenario 4** | Expert A attempts question reordering on Expert B's session | REJECTED | `403 Forbidden` | Zero rows updated |
| **Scenario 5** | Expert A attempts draft discard on Expert B's session | REJECTED | `403 Forbidden` | Zero rows deleted/released |
| **Scenario 6** | Expert A attempts to view Expert B's session details | REJECTED | `403 Forbidden` | Access denied |
| **Scenario 7** | Non-admin attempts to access `/api/admin/mocks/*` | REJECTED | `403 Forbidden` | Access denied |
| **Scenario 8** | Admin accesses Expert B's session for management | ALLOWED | `200 OK` | Authorized oversight |

**Conclusion:** Complete immunity against IDOR / BOLA across all session management and reservation endpoints.

---

## F. RESERVATION OWNERSHIP SECURITY

The reservation service guarantees that ownership integrity is preserved across every lifecycle step:
1. **`lockAndAuthorizeSessionTx` Enforcement:**
   Every mutating reservation operation (`reserve`, `heartbeat`, `reorder`, `release`, `discard`) acquires an exclusive row lock (`FOR UPDATE`) on the target session in `public.mocks` and evaluates:
   ```typescript
   if (role !== "admin" && session.created_by !== userId) {
     throw new ReservationForbiddenError("Forbidden: You do not own this session.");
   }
   ```
2. **Partial Mutation Prevention:**
   All operations run inside atomic PostgreSQL transactions (`prisma.$transaction`). When authorization fails, the transaction immediately rolls back, ensuring zero partial mutations.
3. **Lease Extension Integrity:**
   `renewSessionReservationLease` cannot renew reservations belonging to another session because it verifies session ownership before executing the `UPDATE session_question_reservations` query scoped strictly by `session_id = ${sessionId}::uuid`.

---

## G. QUESTION VISIBILITY & OWNERSHIP

### 1. Catalog Filtering vs Direct Reservation Access
- **Catalog Filtering (`QuestionService.getQuestionsList`):**
  Experts only receive questions where:
  `created_by = userId OR (session_type = 'mock' AND status = 'approved')`.
- **Direct Reservation Verification (`ReservationService.syncSessionQuestionsTx`):**
  If a malicious expert bypasses frontend UI filtering and submits arbitrary question UUIDs directly to `/api/expert/mocks/:id/questions/reserve`:
  ```typescript
  if (role === "expert") {
    const isOwn = q.created_by === userId;
    const isApprovedMock = q.session_type === "mock" && q.status === "approved";
    if (!isOwn && !isApprovedMock) {
      throw new ReservationForbiddenError(
        `Forbidden: You do not have access to question ${q.question_code}.`
      );
    }
  }
  ```
- **Quiz Isolation:**
  Quiz questions are strictly isolated to their author. An expert attempting to reserve another author's quiz question (or an admin's quiz question) receives HTTP 403 Forbidden.

---

## H. ADMIN PRIVILEGE SEPARATION

1. **Route-Level Guarding:**
   `adminRouter.use(requireAuth, requireRole(["admin"]))` globally guards all routes mounted under `/api/admin/*`. An authenticated user with role `expert`, `student`, or `aspirant` is denied access with HTTP 403 Forbidden.
2. **Workflow Authority:**
   Only Platform Admins can invoke `/api/admin/mocks/approval` to approve, publish, schedule, or reject mock sessions.
3. **MockService Status Transition Guard:**
   `MockService.updateMock` explicitly forbids experts from supplying `status: 'live'`, `'scheduled'`, or `'approved'`, even if called programmatically.

---

## I. RLS & DATABASE PRIVILEGE REVIEW

### 1. Row-Level Security Policies (Migration 0062)
Migration `0062_session_question_reservations_and_locking.sql` defines:
- `ALTER TABLE public.session_question_reservations ENABLE ROW LEVEL SECURITY;`
- **Policy 1:** `"Admins have full access to reservations"` (`FOR ALL TO authenticated USING (public.is_admin())`).
- **Policy 2:** `"Experts view own session reservations"` (`FOR SELECT TO authenticated USING (public.is_expert() AND (reserved_by = auth.uid() OR EXISTS (...)))`).
- **Policy 3:** `"Experts manage own draft reservations"` (`FOR ALL TO authenticated USING (public.is_expert() AND reserved_by = auth.uid() AND EXISTS (SELECT 1 FROM public.mocks m WHERE m.id = session_id AND m.created_by = auth.uid() AND m.status IN ('draft', 'pending_review', 'rejected')))`).

### 2. Privilege Distinction: RLS vs Application Layer
- **PostgreSQL Connection Privilege:**
  The Express backend connects via Prisma using the connection string configured in `DATABASE_URL`. In standard Supabase/PostgreSQL architectures, this connection authenticates as `postgres` or `service_role`, which possesses the `BYPASSRLS` attribute.
- **Architectural Role:**
  Because the backend connection bypasses RLS, **the application layer (`ReservationService`, controllers, Express middleware) is the primary, authoritative enforcement boundary**.
- **Defense in Depth:**
  The PostgreSQL RLS policies in Migration 0062 provide defense in depth for direct client connections (e.g. Supabase client SDK / PostgREST) should those ever be permitted in the future.

---

## J. INPUT VALIDATION & MASS ASSIGNMENT

1. **UUID Format Strictness:**
   Both session IDs and question IDs are strictly validated against hexadecimal regex `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`. Any non-hex character, SQL fragment, or directory traversal payload is rejected with HTTP 400 Bad Request.
2. **Array Sanitization & Deduplication:**
   Input arrays in `reserveQuestionsForSession` and `reorderSessionQuestions` are sanitized via:
   ```typescript
   Array.from(new Set(rawIds.map((id) => String(id || "").trim()).filter((id) => UUID_RE.test(id))))
   ```
   Invalid elements, prototype pollution attributes, and duplicates are cleanly filtered before reaching any database query.
3. **Parameterized SQL Queries:**
   All queries use `Prisma.sql` template tags (e.g. `WHERE session_id = ${sessionId}::uuid` and `question_id = ANY(${sortedIds}::uuid[])`), ensuring compile-time separation of SQL code and data.

---

## K. INFORMATION LEAKAGE

1. **Conflict Responses (HTTP 409):**
   When a question is already locked, `ReservationService` returns:
   - `question_id`: UUID
   - `question_code`: e.g. "Q-100"
   - `reserved_by_session_id`: UUID
   - `reserved_by_session_code`: e.g. "MCK-200"
   - `reserved_by_session_title`: Session title string
   - `lock_reason`: e.g. "session_draft"
   - **Audit Check:** Zero user account IDs, author names, email addresses, password hashes, or internal database table names are returned.
2. **Error Responses (HTTP 400 / 401 / 403 / 404):**
   Standardized error responses via `sendError(res, message, status)` do not leak stack traces in non-development environments.

---

## L. RATE LIMITING & ABUSE PROTECTIONS

1. **Cron Endpoint Security:**
   `/api/cron/reservations/cleanup` strictly enforces `Authorization: Bearer <CRON_SECRET>`. Unauthenticated calls or calls with invalid secrets are rejected with HTTP 401.
2. **Heartbeat Abuse Analysis:**
   - Heartbeats update `last_heartbeat_at = NOW()` and `expires_at = NOW() + INTERVAL '30 minutes'`.
   - The operation is idempotent and lightweight. However, there is currently no Express-level rate limiting middleware (e.g. `express-rate-limit`) restricting the number of heartbeat calls per minute per user/IP.
   - Recommended as an informational improvement (see Finding `P9-F1`).

---

## M. SECURITY FINDINGS REGISTER

| Finding ID | Severity | Status | Description & Affected Component | Impact | Remediation | Regression Test |
|---|---|---|---|---|---|---|
| **P9-F1** | Low / Informational | Confirmed / Non-Blocking | Missing rate limiter on `/api/*/mocks/:id/questions/heartbeat` | An authenticated author could spam heartbeat requests, increasing database transaction overhead. | Add `express-rate-limit` guard restricting heartbeats to max 30 requests/minute per authenticated user. | Test Suite 7 & 9 |
| **P9-F2** | Informational | Confirmed / Non-Blocking | Conflicting draft session title visible in 409 Conflict payload | If an author creates a draft session with a highly sensitive title, a competing author reserving the same question can see the session title in the conflict modal. | In multi-tenant environments, consider masking `reserved_by_session_title` as "Another Active Session" for non-admin callers. | Test Suite 8 |
| **P9-F3** | Informational | Confirmed / Non-Blocking | Maximum question array length bound | `express.json({ limit: "15mb" })` permits large payloads; submitting > 1,000 question IDs in a single batch could cause high transaction memory usage. | Add explicit limit check `if (orderedIds.length > 500) throw new ReservationBadRequestError(...)`. | Test Suite 6 |

---

## N. REMEDIATION SUMMARY

- **Phase 8 Remediation Maintained:**
  `backend/src/services/reservation.service.ts`: The Phase 8 performance fix (bounding cleanup queries with `LIMIT 500` and atomic set-based subquery) remains intact and verified.
- **Phase 9 Test Deliverable:**
  Created dedicated regression test suite:
  `backend/src/tests/reservation-engine-phase9-security.test.ts` (36 comprehensive security test cases covering identity trust, RBAC, IDOR, question isolation, terminal locking, SQL injection defense, cron authorization, and zero-mutation guarantees).

---

## O. TEST RESULTS

### 1. Directly Relevant Scoped Security Tests
- **Test File:** `backend/src/tests/reservation-engine-phase9-security.test.ts`
  - **Passed:** 36 / 36 (100%)
  - **Failed:** 0
  - **Skipped:** 0
- **Test File:** `backend/src/tests/reservation-engine-phase8-lifecycle.test.ts`
  - **Passed:** 63 / 63 (100%)
  - **Failed:** 0
- **Test File:** `backend/src/tests/reservation-engine-phase4.test.ts`
  - **Passed:** 51 / 51 (100%)
  - **Failed:** 0
- **Total Scoped Tests Passing:** 150 / 150

### 2. Compilation & Type Checks
- **Backend Build:** `npm --prefix backend run build` (`tsc`) → **EXIT CODE 0 (PASSED)**
- **Frontend Build Check:** `./frontend/node_modules/.bin/tsc --noEmit --project frontend/tsconfig.json` → **EXIT CODE 0 (PASSED)**

### 3. Test Methodology Classification
- **Source-Level Verification:** Inspected all router guards, middleware chains, controller extractions, and service transaction boundaries.
- **Mocked Transactional Testing:** Used isolated synthetic identities (`11111111-...`, `22222222-...`, `99999999-...`) and transactional spies to verify error throwing and zero mutation without touching production data.

---

## P. PRODUCTION SAFETY CONFIRMATION

In strict compliance with the Phase 9 safety rules:
- **Zero Production Mutations:** No `INSERT`, `UPDATE`, `DELETE`, `ALTER`, `DROP`, `CREATE`, or `TRUNCATE` operations were executed against any production database.
- **Zero Real Reservations Created:** All tests used synthetic UUIDs and isolated in-memory transactional mocks.
- **Zero Real Sessions Published/Scheduled:** No mock sessions were published, scheduled, or altered.
- **Zero Emails / Notifications Sent:** No notification services were triggered.
- **Zero Git State Disruption:** No destructive Git commands (`reset`, `checkout`, `clean`, `stash`, `revert`, `commit`, `push`, `merge`) were executed.

---

## Q. RESIDUAL RISKS

1. **Prisma Connection Bypasses RLS:**
   Because Prisma connects with administrative database privileges (`BYPASSRLS`), application code must remain the single source of truth for authorization. Direct raw SQL queries that bypass `ReservationService` should never be introduced.
2. **Unmetered Heartbeats:**
   Absence of an IP/user rate limiter on the heartbeat route (`P9-F1`) represents a minor denial-of-service vector for authenticated users with valid sessions. Can be easily hardened in Phase 10 performance tuning.

---

## R. PHASE 9 VERDICT

# `PHASE 9 COMPLETE — READY FOR PHASE 10`

### Justification
- Zero Critical, High, or Medium security vulnerabilities exist.
- All authorization boundaries (Identity Trust, Admin vs Expert RBAC, IDOR/BOLA Protection, Question Visibility, Terminal State Locking, SQL Injection Prevention, and Cron Endpoint Authorization) are verified and enforced.
- 150/150 scoped tests passed.
- Both backend and frontend TypeScript builds compile cleanly with zero errors.
- Production data and Git history remain strictly untouched and preserved.

---
*Report filed by: Senior Application Security Engineer & PostgreSQL Security Auditor*
*Awaiting review and explicit approval before Phase 10.*

