# PREFIX4MOCK — PHASE 5 ARCHITECTURE AUDIT REPORT
**Generated:** November 13, 2026
**Scope:** Live Session Operations & Control Room (Admin & Expert Personas)
**System Architecture:** Next.js 16 (Frontend) + Node.js Express TypeScript (Backend) + PostgreSQL Supabase / Prisma ORM

---

## 1. EXECUTIVE SUMMARY & AUDIT OBJECTIVES

This architecture audit evaluates the readiness, security, lifecycle compatibility, data integrity, and real-time infrastructure of the **Prefix4Mock Live Session Operations & Control Room**.

Phase 5 builds directly upon:
1. **Phases 1–3**: Universal Session Builder (Mock & Quiz), Scheduling & Publishing, Quiz Entry Key architecture (HMAC + AES-256-GCM), and Unified Live Session Analytics.
2. **Phase 4**: Student & Aspirant Execution Engine (Registration, Quiz Key verification, canonical attempt management in `test_sessions`, autosave, question reservation lifecycle, and submission evaluation in `test_answers` / `test_results`).

The objective is to establish a unified, battle-tested operational command center for Administrators and Subject-Matter Experts to monitor, manage, broadcast to, and troubleshoot live Mock and Quiz sessions with zero data loss, strict RBAC isolation, server-side validation, and append-only audit logging.

---

## 2. EXISTING ARCHITECTURE INVENTORY

### 2.1 Backend Services & Controllers
| Component | File Path | Existing Capabilities | Audit Findings & Gaps |
| :--- | :--- | :--- | :--- |
| **ControlRoomService** | `backend/src/services/control-room.service.ts` | Complete telemetry aggregation, candidate synthesis, health probes, action executor, broadcast dispatcher, incident derivation. | **Gap 1:** `force_submit` action updated `test_sessions.status = 'submitted'` but bypassed canonical scoring and omitted `test_results` insertion.<br>**Gap 2:** State machine transitions lacked dedicated `start_exam`, `cancel_exam`, and `close_registration` actions.<br>**Gap 3:** Pause action previously used `approved` status instead of maintaining session state while pausing candidate test sessions. |
| **AdminController** | `backend/src/controllers/admin.controller.ts` | `getControlRoom`, `postControlRoom` routes. | Fully integrated. Global admin authority intact. |
| **ExpertController** | `backend/src/controllers/expert.controller.ts` | `getControlRoom`, `postControlRoom` routes with ownership enforcement (`mock.created_by === user.id`). | Enforces strict 403 Forbidden on cross-expert access. Masks candidate PII and hides server infrastructure internals for experts. |
| **MockService** | `backend/src/services/mock.service.ts` | Session CRUD, status transitions, question reservation synchronization. | Terminal status helper `isTerminalOrReleasedStatus` properly releases reservations on `completed`, `rejected`, or `archived`. |
| **StudentController** | `backend/src/controllers/student.controller.ts` | Canonical grading algorithm in `submitMock` evaluating `test_answers`, calculating score/accuracy, and upserting `test_results`. | Must be shared or invoked directly during proctor `force_submit` to avoid divergence. |

### 2.2 Database Models & Schema (Prisma & Supabase)
| Model | Table | Canonical Role | Phase 5 Audit Status |
| :--- | :--- | :--- | :--- |
| `mocks` | `public.mocks` | Master session record (`mock_type`, `session_type`, `status`, `starts_at`, `ends_at`, `created_by`). | Uses `mock_status_enum` (`draft`, `pending_review`, `approved`, `scheduled`, `live`, `completed`, `rejected`, `archived`). Note: Enum has no `paused` or `cancelled` value; pausing is tracked via `control_room_sessions.is_paused` and `test_sessions.status = 'paused'`; cancellation transitions to terminal `archived`. |
| `control_room_sessions` | `public.control_room_sessions` | Real-time candidate telemetry (`status`, `is_paused`, `is_reentry_allowed`, `current_question_id`, `score`, `accuracy`, `last_activity`). | Fully existing. No schema changes required. |
| `control_room_admin_actions` | `public.control_room_admin_actions` | Append-only administrative audit trail (`mock_id`, `admin_id`, `action`, `target_user_id`, `details`, `created_at`). | Fully existing. Indexed by `[mock_id, created_at(Desc)]`. |
| `control_room_broadcasts` | `public.control_room_broadcasts` | Live session announcements (`mock_id`, `type`, `target_type`, `target_value`, `message`, `sent_by`, `sent_at`). | Fully existing. Foreign-keyed to `mocks` and `public_users`. |
| `control_room_live_logs` | `public.control_room_live_logs` | Chronological session events (`mock_id`, `user_id`, `event_type`, `message`, `severity`, `created_at`). | Fully existing. Indexed by `[mock_id, created_at(Desc)]`. |
| `test_sessions` | `public.test_sessions` | Candidate attempt tracking (`status`, `answers_snapshot`, `review_flags`, `started_at`, `expires_at`, `last_activity_at`). | Uses `test_session_status_enum` (`created`, `active`, `paused`, `submitted`, `expired`, `abandoned`, `force_submitted`). Supports `paused` and `force_submitted` out-of-the-box. |
| `test_answers` | `public.test_answers` | Question-level responses and score evaluations. | Canonical response persistence. |
| `test_results` | `public.test_results` | Official evaluated exam score and rankings. | Canonical score persistence. |
| `session_question_reservations`| `public.session_question_reservations` | Question reservation lifecycle. | Preserved. Releases only upon terminal state (`completed`, `archived`, `rejected`). |

### 2.3 Frontend Layout & Components
| Component | Route / Path | Capabilities & State |
| :--- | :--- | :--- |
| **Admin Control Room Page** | `frontend/app/admin/mocks/[id]/control-room/page.tsx` | Full 8-tab operational control center with 4s HTTP polling, drawer overlays, action feedback banners, and auto-refresh. |
| **Expert Control Room Page** | `frontend/app/expert/mocks/[id]/control-room/page.tsx` | Scoped control center with PII masking, system health tab suppressed, ownership-isolated API bindings. |
| **ControlRoomHeader** | `components/admin/mocks/control-room/ControlRoomHeader.tsx` | Live IST clocks, countdown timer, status badge, lock/unlock, pause/resume, extend duration, end exam modal. |
| **Tabs: Overview, Candidates, Broadcasts, Incidents, Logs, Analytics, Questions, Health** | `components/admin/mocks/control-room/tabs/*` | Complete suite of specialized operational tabs, modals, and drawers. |

---

## 3. REAL-TIME INFRASTRUCTURE ASSESSMENT

### 3.1 Audit Finding
- **Current State**: Neither `ws` nor `socket.io` was installed in `backend/package.json`.
- **Existing Fallback**: The frontend Control Room implementations utilize a robust 4000ms (4-second) HTTP polling loop with `AbortController` cancellation to prevent race conditions or stale updates.
- **Requirement Analysis**: Phase 5 requires real-time participant monitoring, session-scoped broadcasts, reconnection resilience, and unauthorized room rejection.

### 3.2 Smallest Safe Implementation
- Introduce `ws` (`npm i ws @types/ws`) to attach directly to the existing HTTP `server` in `backend/src/server.ts`.
- Zero bloat: `ws` is a lightweight, zero-dependency native WebSocket library.
- Architecture:
  1. WebSocket server runs on `/ws` endpoint on the same port (`PORT 4000`).
  2. Connection handshake verifies JWT authentication token.
  3. Room subscriptions (`session:<mockId>`) enforce session authorization:
     - Admin can join any session room.
     - Expert can join only rooms for sessions where `mock.created_by === user.id`.
     - Student / Aspirant can join only rooms for sessions they are registered for.
     - Unauthorized subscription requests are rejected with structured error codes.
  4. Real-time events (`session_status_changed`, `broadcast_received`, `participant_updated`, `force_submitted`) are broadcast instantly to authorized subscribers in that session room.
  5. The existing 4s HTTP polling remains active as a resilient fallback, guaranteeing zero downtime even if client firewalls block WebSockets.

---

## 4. LIFECYCLE & STATE MACHINE AUDIT

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> pending_review: Submit for Review (Mock)
    draft --> approved: Direct Publish (Quiz / Admin)
    pending_review --> approved: Admin Approve
    pending_review --> rejected: Admin Reject
    rejected --> draft: Expert Edit
    approved --> scheduled: Scheduled Date Set
    approved --> live: Start Session
    scheduled --> live: Auto/Manual Start
    live --> live: Pause / Resume (test_sessions & telemetry paused)
    live --> completed: End Session (Canonical Scoring + Release Reservations)
    scheduled --> archived: Cancel Session (Release Reservations)
    approved --> archived: Cancel Session
    live --> archived: Cancel Session
    completed --> [*]
    archived --> [*]
```

### Transition Validation Rules:
1. **Start Session (`start_exam`)**:
   - Valid from: `scheduled` or `approved`.
   - Action: `mocks.status -> 'live'`, `starts_at = now()`.
   - Reservation lock reason updated to `'live'`.
2. **Pause Session (`pause_exam`)**:
   - Valid from: `live`.
   - Action: `control_room_sessions.is_paused = true`, active `test_sessions.status -> 'paused'`.
   - `mocks.status` remains `live` so the session remains accessible while test timers are paused.
3. **Resume Session (`resume_exam`)**:
   - Valid from: `live` with `is_paused = true`.
   - Action: `control_room_sessions.is_paused = false`, paused `test_sessions.status -> 'active'`.
4. **End Session (`end_exam`)**:
   - Valid from: `live` or `approved`.
   - Action: `mocks.status -> 'completed'`, `ends_at = now()`.
   - Automatically force-submits all active/paused `test_sessions` through canonical scoring.
   - Releases all reserved questions via `ReservationService.releaseAllForSessionTx(tx, mock.id, 'session_completed')`.
5. **Cancel Session (`cancel_exam`)**:
   - Valid from: `draft`, `pending_review`, `approved`, `scheduled`, `live`.
   - Action: `mocks.status -> 'archived'`.
   - Releases all reserved questions via `ReservationService.releaseAllForSessionTx(tx, mock.id, 'session_cancelled')`.
   - Marks active/created attempts as `abandoned`.
6. **Force-Submit Candidate (`force_submit`)**:
   - Restricted to Admin (or authorized Expert owner).
   - Valid only on attempts in `active`, `created`, or `paused` status.
   - Mandatory non-empty `reason` required.
   - Invokes canonical grading pipeline to insert `test_results` and calculate score/accuracy.
   - Never overwrites an already submitted or evaluated attempt.

---

## 5. INCIDENT MANAGEMENT ARCHITECTURE

Incidents are tracked through a hybrid dynamic + persistent lifecycle:
1. **Automated Incident Detection**:
   - Candidate heartbeat timeout (> 60s since `last_activity_at`): Generated as `"Candidate Connectivity"` incident.
   - Autosave latency or failure: Logged with severity `"high"`.
   - Proctor flagging: Generated as `"Candidate Flagged For Review"` or `"Question Content Issue"`.
2. **Persistent Resolution Workflow**:
   - Incident actions (`update_incident_status`, `resolve_incident`) are stored in `control_room_admin_actions`.
   - Persisted metadata includes: `incident_id`, `status` (`Open`, `Acknowledged`, `Investigating`, `Resolved`), `resolution_notes`, `resolved_by`, and `resolved_at`.
   - Incidents Tab hydrates persisted resolution states, preventing re-opening of resolved incidents.
3. **Ownership Isolation**:
   - Admin view: Global platform incidents across all sessions.
   - Expert view: Strictly scoped to incidents where `mock.created_by === expert.id`.

---

## 6. AUDIT VERIFICATION & NEXT IMPLEMENTATION STEPS

| Step | Planned Action | Risk Level | Mitigation Strategy |
| :--- | :--- | :--- | :--- |
| **1. WebSocket Server** | Add `ws` server on HTTP server in `server.ts` with JWT & room scoping. | Minimal | Non-disruptive; HTTP polling remains full fallback. |
| **2. Canonical Force-Submit** | Extract `gradeAndSubmitTestSession` helper and use in `ControlRoomService.executeAction('force_submit')`. | Zero | Reuses existing production scoring logic from `StudentController.submitMock`. |
| **3. State Controls** | Expand `executeAction` to support `start_exam`, `cancel_exam`, and `close_registration`. | Minimal | Fully respects `mock_status_enum` and `ReservationService` cleanup. |
| **4. Heartbeat Expiry** | Derives connectivity status using server-side timestamp comparison (`diffMs > 60000`). | Zero | Read-only calculation; does not corrupt attempts. |
| **5. Integration Tests** | Create `backend/src/tests/phase5-control-room.test.ts`. | Zero | Safe isolated test harness. |
| **6. Browser Verification** | Run Playwright test on Admin and Expert Control Room pages and capture screenshots. | Zero | Non-mutating visual check. |

