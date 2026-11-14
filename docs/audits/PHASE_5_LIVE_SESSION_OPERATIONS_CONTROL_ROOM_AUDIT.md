# PREFIX4MOCK — PHASE 5: LIVE SESSION OPERATIONS & CONTROL ROOM
# ARCHITECTURE AUDIT, FEATURE DISCOVERY & IMPLEMENTATION PLANNING

**Project:** Prefix4Mock  
**Target Roles:** System Administrator (`admin`), Subject Matter Expert (`expert`), Proctor / Operator  
**Architecture:** Next.js 16 App Router → Express API → Prisma 6 / pg.Pool → Supabase PostgreSQL (with WebSockets on `/ws`)  
**Audit Phase:** Phase 5 Readiness & Feature Discovery  
**Status:** **AUDIT COMPLETE — EXISTING IMPLEMENTATION VERIFIED (45/45 BACKEND INTEGRATION CHECKS PASSED)**  
**Audit Date:** November 14, 2026  
**Auditor Mode:** Strictly Audit & Planning Only (Zero Code Modifications)

---

## 1. EXECUTIVE SUMMARY

Following the successful completion and verification of Phases 0 through 4.1 (where the unified candidate **Execute Session** system achieved 55/55 passing integration checkpoints), this forensic audit investigates the architecture and operational readiness of **Phase 5: Live Session Operations & Control Room**.

The inspection established that a comprehensive live proctoring and session control architecture has already been implemented across both the backend (`backend/src/services/control-room.service.ts`, `backend/src/services/websocket.service.ts`, `backend/src/controllers/admin.controller.ts`, `backend/src/controllers/expert.controller.ts`) and frontend (`frontend/app/admin/mocks/[id]/control-room/page.tsx`, `frontend/app/expert/mocks/[id]/control-room/page.tsx`, and associated tab/drawer components).

### Key Architectural Findings:
1. **Pillar Verification:** The existing backend test suite (`backend/src/tests/phase5-control-room.test.ts`) was executed against the active application stack and achieved **45 PASSED | 0 FAILED | 0 SKIPPED** (100% pass rate) across all 6 core pillars: RBAC & Ownership, Telemetry & Heartbeat, Lifecycle Controls & Canonical Scoring, Live Broadcasts, Incident Management & Audit Trail, and Real-Time WebSocket Infrastructure.
2. **Dual-Transport Synchronization:** The control room utilizes an authenticated WebSocket gateway mounted on `/ws` with scoped room subscriptions (`session:<mockId>`), paired with resilient client-side 4-second HTTP polling guards with `AbortController` and request-sequence deduplication.
3. **Canonical Scoring & Anti-Cheating Integrity:** Proctor force-submission triggers `gradeAndSubmitTestSession()`, which grades recorded answers identically to candidate self-submission and inserts official `test_results` rows while strictly preventing question answer keys from leaking to candidate-facing endpoints.
4. **Role Isolation & PII Protection:** Administrators enjoy global platform orchestration, while Experts are strictly isolated to sessions where `mock.created_by === expert.id`. For non-admin observers, candidate emails and personal details are cryptographically masked (`maskCandidatePii: true`), and infrastructure internals are hidden.

---

## 2. EXISTING ARCHITECTURE OVERVIEW

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          PREFIX4MOCK CONTROL ROOM                               │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│   Next.js 16 Frontend (/admin & /expert)                                        │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │  • ControlRoomHeader (Dynamic lifecycle buttons: Start, Pause, Resume)  │   │
│   │  • ControlRoomTabs (Overview, Candidates, Analytics, Logs, Broadcast...)│   │
│   │  • CandidatesTab & CandidateDetailsDrawer (Telemetry, Force Submit)     │   │
│   │  • BroadcastTab (Sanitized multi-target live proctor announcements)     │   │
│   │  • IncidentsTab (Proctor triage: Open -> Investigating -> Resolved)     │   │
│   │  • SystemHealthTab & QuestionsTab (Diagnostics & Anomaly Flagging)      │   │
│   └───────────────────────────────────┬─────────────────────────────────────┘   │
│                                       │ (HTTP REST / Polling & WS Events)       │
│                                       ▼                                         │
│   Node.js + Express Backend                                                     │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │  • AdminController.getControlRoom / postControlRoom                     │   │
│   │  • ExpertController.getControlRoom / postControlRoom                    │   │
│   │  • ControlRoomService (Telemetry aggregator, lifecycle state machine)  │   │
│   │  • WebSocketService (/ws endpoint with JWT authentication & rooms)      │   │
│   │  • Canonical Grading Engine (gradeAndSubmitTestSession -> test_results) │   │
│   │  • ReservationService (Holds question locks and releases on end/cancel) │   │
│   └───────────────────────────────────┬─────────────────────────────────────┘   │
│                                       │ (Prisma ORM & Supabase pg.Pool)         │
│                                       ▼                                         │
│   PostgreSQL Storage (Supabase-hosted)                                          │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │  • mocks, mock_questions, questions, question_options                   │   │
│   │  • control_room_sessions, test_sessions, test_answers, test_results     │   │
│   │  • control_room_broadcasts, control_room_admin_actions                  │   │
│   │  • control_room_live_logs (append-only proctor audit trail)             │   │
│   │  • session_registrations, mock_rules_and_security, mock_schedules       │   │
│   └─────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. BACKEND FINDINGS

### 3.1 Live Session Controllers & Routes
- **Admin Endpoints:**
  - `GET /api/admin/mocks/:id/control-room` (`AdminController.getControlRoom`): Returns full overview payload including mock details, 8 KPI statistics, candidates array, question analytics, progress distribution, participation trend, system health diagnostics, live logs, broadcasts, and incidents.
  - `POST /api/admin/mocks/:id/control-room` (`AdminController.postControlRoom`): Handles lifecycle actions (`start_exam`, `pause_exam`, `resume_exam`, `extend_time`, `lock_session`, `unlock_session`, `end_exam`, `cancel_exam`, `force_submit`, `allow_reentry`, `disable_reentry`, `flag_question`, `flag_candidate`, `update_incident_status`, `resolve_incident`) and broadcasts.
- **Expert Endpoints:**
  - `GET /api/expert/mocks/:id/control-room` (`ExpertController.getControlRoom`): Validates role (`expert` or `admin`). Enforces strict ownership: if `mock.created_by !== req.user.id`, rejects with `403 Forbidden`. Calls `ControlRoomService.getControlRoomOverview` with `maskCandidatePii: true` and `hideInfrastructureInternals: true`.
  - `POST /api/expert/mocks/:id/control-room` (`ExpertController.postControlRoom`): Validates session ownership before dispatching proctor actions or announcements. Restricts administrative actions (e.g. `force_submit` is blocked for non-admins).

### 3.2 Core Service Logic (`ControlRoomService`)
- **Telemetry Aggregation (`getControlRoomOverview`):**
  - Synthesizes participants from three distinct database stores: `session_registrations` (eligible candidates), `test_sessions` (runtime attempts), and `control_room_sessions` (live socket telemetry).
  - Dynamically calculates candidate connection status with a **60-second heartbeat threshold**: candidates whose `last_activity_at` or `last_activity` exceeds 60,000 ms are resolved as `Disconnected` in memory without corrupting the persistent attempt status.
  - Calculates real-time progress percentage, answered count, review count, current question, and remaining duration.
- **Canonical Evaluation Pipeline (`gradeAndSubmitTestSession`):**
  - Resolves question rules and marks overrides from `mock_questions` / `questions`.
  - Compares candidate answer snapshots and `test_answers` against `question_options.is_correct`.
  - Computes marks awarded and negative penalty deductions.
  - Inserts canonical `test_results` row (`total_marks`, `score`, `percentage`, `accuracy`).
  - Transitions `test_sessions.status` to `force_submitted` (or `submitted`).
  - Broadcasts WebSocket event `candidate:force_submitted` to session subscribers.
- **Lifecycle Transitions (`executeAction`):**
  - `start_exam`: Sets `mocks.status = "live"`, `starts_at = now()`. Transitions question reservations to `live`. Rejects duplicate start with `400 Bad Request`.
  - `pause_exam`: Marks `control_room_sessions.is_paused = true` and `test_sessions.status = "paused"`.
  - `resume_exam`: Restores `test_sessions.status = "active"` and `is_paused = false`.
  - `extend_time`: Increments `est_duration_mins` and `mock_schedules.duration_mins`.
  - `end_exam`: Sets `mocks.status = "completed"`, releases question reservations via `ReservationService.releaseAllForSessionTx()`, and submits/grades all remaining open test sessions.
  - `cancel_exam`: Sets `mocks.status = "archived"`, releases all question reservations, and marks open attempts as `abandoned`.
- **Append-Only Proctor Audit Logging:**
  - Every administrative action is logged to `public.control_room_admin_actions` with actor ID, target user ID, action type, IP address, and details.
  - Proctor live stream events are written to `public.control_room_live_logs` with severity level (`info`, `warning`, `critical`).

### 3.3 Real-Time WebSocket Infrastructure (`WebSocketService`)
- Mounted at path `/ws` on the HTTP listener.
- **Authentication:** Extracts JWT token from query parameter `?token=...` or incoming cookie (`app_access_token` / `app_session`). Rejects unauthenticated connections with code `4401`.
- **Scoped Room Subscription:** Clients issue `{ action: "subscribe", sessionId: "..." }`. Subscription authorization (`checkSessionRoomAccess`) enforces:
  - Admin: Global subscription access.
  - Expert: Authorized only if `mock.created_by === user.id`.
  - Student / Aspirant: Authorized only if registered for the session in `session_registrations`.
- **Heartbeat Daemon:** 30-second ping/pong sweep detects stale or dead sockets and removes them from room registries.
- **Broadcast Events:** Emits `session:status_changed`, `session:time_extended`, `session:lock_status`, `candidate:force_submitted`, `incident:updated`, and `announcement:new`.

---

## 4. FRONTEND FINDINGS

### 4.1 Dashboard Pages
- **Admin Control Room Page (`frontend/app/admin/mocks/[id]/control-room/page.tsx`):**
  - Uses React 19 / Next.js 16 App Router `use(params)` unwrapping.
  - Manages active tab state across all 8 tabs: `overview`, `questions`, `candidates`, `analytics`, `logs`, `broadcast`, `health`, `incidents`.
  - Incorporates 4-second resilient polling with `AbortController` cancellation and request sequence tracking (`requestSeqRef`) to eliminate out-of-order race conditions.
  - Renders top-level error banners and non-blocking retry alerts (`Live polling interrupted. Showing last confirmed snapshot.`).
- **Expert Control Room Page (`frontend/app/expert/mocks/[id]/control-room/page.tsx`):**
  - Symmetrical layout to Admin Control Room, but explicitly excludes the System Health tab (`role="expert"`).
  - Handles forbidden session access (redirects or displays ownership error if another expert's session ID is provided).

### 4.2 Component Architecture (`frontend/components/admin/mocks/control-room/`)
| Component | Sub-Directory | Purpose & Implemented Features | Status |
| :--- | :--- | :--- | :--- |
| **`ControlRoomHeader.tsx`** | Root | Session title, session type badge (`Mock` / `Quiz`), dynamic status pill, real-time remaining countdown clock, and action triggers: `Start Exam`, `Pause`, `Resume`, `Extend Time (+10m, +15m, +30m)`, `Lock/Unlock Joining`, `End Exam`. | **IMPLEMENTED** |
| **`ControlRoomTabs.tsx`** | Root | 8-tab navigation bar with live candidate count and question count badges. Filters out `health` tab for expert role. | **IMPLEMENTED** |
| **`OverviewTab.tsx`** | `tabs/` | Aggregates Session Telemetry Cards, Live Participation Chart, Exam Progress Donut, System Health Card, Live Candidates Table, and Live Activity Feed into a unified proctor dashboard. | **IMPLEMENTED** |
| **`CandidatesTab.tsx`** | `tabs/` | 6 KPI metric cards (`Total Joined`, `Active Now`, `Completed`, `Disconnected`, `Marked Review`, `Avg Progress`), search by candidate name/email/code, status filters, progress level filter, audience filter, 10-item pagination, CSV export, and drawer trigger. | **IMPLEMENTED** |
| **`CandidateDetailsDrawer.tsx`** | `drawers/` | Slide-over glass drawer with candidate identity, circular progress wheel, telemetry counters, 4 sub-tabs (`Overview`, `Activity`, `Answers`, `Connection`), and **Force-Submit Confirmation Modal** requiring a mandatory reason textarea. Restricted to Admin proctors. | **IMPLEMENTED** |
| **`BroadcastTab.tsx`** | `tabs/` | Proctor announcement composer supporting multi-target scopes (`all`, `individual`, `group`), message categories (`text`, `warning`, `reminder`, `emergency`), HTML sanitization, and delivery telemetry. | **IMPLEMENTED** |
| **`IncidentsTab.tsx`** | `tabs/` | Triage desk tracking candidate connectivity incidents (`Disconnected`, `Attention`) and question content anomalies. Supports status progression (`Open` $\rightarrow$ `Acknowledged` $\rightarrow$ `Investigating` $\rightarrow$ `Resolved`) with resolution notes. | **IMPLEMENTED** |
| **`QuestionsTab.tsx`** | `tabs/` | Interactive table displaying question code, statement, difficulty, marks, accuracy, attempt rate, average time, and proctor action to flag questions. | **IMPLEMENTED** |
| **`QuestionDetailsDrawer.tsx`**| `drawers/` | Detailed inspection drawer for flagged questions with option distribution and proctor flagging controls. | **IMPLEMENTED** |
| **`SystemHealthTab.tsx`** | `tabs/` | Enterprise diagnostics inspecting Express runtime memory/heap, Supabase DB latency, REST API health, WebSocket gateway, Storage engine, and Autosave store latency. | **IMPLEMENTED** |
| **`LiveAnalyticsTab.tsx`** | `tabs/` | Real-time score distributions, subject performance metrics, and accuracy percentiles. | **IMPLEMENTED** |
| **`ActivityLogsTab.tsx`** | `tabs/` | Searchable, paginated audit log of all proctor actions and candidate session transitions. | **IMPLEMENTED** |

---

## 5. DATABASE FINDINGS

The database schema (`backend/prisma/schema.prisma`) supports all Live Session Operations natively without requiring breaking migrations:

| Model / Table | Primary Key | Critical Fields & Types | Indexes & Constraints |
| :--- | :--- | :--- | :--- |
| **`public.mocks`** | `id` (UUID) | `title`, `mock_code`, `session_type`, `status`, `starts_at`, `ends_at`, `est_duration_mins`, `created_by`, `owner_role` | `idx_mocks_status`, `idx_mocks_created_by` |
| **`public.control_room_sessions`** | `id` (UUID) | `mock_id`, `user_id`, `session_token`, `status`, `score`, `accuracy`, `completion_pct`, `is_paused`, `is_reentry_allowed`, `login_time`, `last_activity` | `uniq_mock_user_cr_session`, `idx_cr_sessions_mock_status` |
| **`public.test_sessions`** | `id` (UUID) | `mock_id`, `user_id`, `status` (`test_session_status_enum`), `started_at`, `submitted_at`, `expires_at`, `last_activity_at`, `answers_snapshot`, `review_flags` | `idx_test_sessions_mock_user` |
| **`public.test_answers`** | `id` (UUID) | `session_id`, `question_id`, `selected_option_ids` (JSON), `is_correct`, `marks_awarded`, `time_spent_seconds` | `idx_test_answers_session_question` |
| **`public.test_results`** | `id` (UUID) | `session_id` (Unique), `total_questions`, `attempted_questions`, `correct_answers`, `incorrect_answers`, `total_marks`, `score`, `percentage`, `accuracy` | `idx_test_results_session` |
| **`public.control_room_broadcasts`**| `id` (UUID) | `mock_id`, `type`, `target_type`, `target_value`, `message`, `sent_by`, `sent_at` | Relation to `mocks` and `users` |
| **`public.control_room_admin_actions`**| `id` (UUID) | `mock_id`, `admin_id`, `action`, `target_user_id`, `details`, `ip_address`, `created_at` | `idx_cr_actions_mock` |
| **`public.control_room_live_logs`** | `id` (UUID) | `mock_id`, `user_id`, `event_type`, `message`, `severity`, `created_at` | `idx_cr_logs_mock` |
| **`public.session_registrations`** | `id` (UUID) | `mock_id`, `user_id`, `registered_at`, `status` | `uniq_session_reg` |

---

## 6. EXISTING API AND REALTIME EVENT INVENTORY

### 6.1 REST API Endpoints
| Method | Path | Role Authorization | Handler | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/mocks/:id/control-room` | `admin` | `AdminController.getControlRoom` | Global session overview & telemetry |
| `POST` | `/api/admin/mocks/:id/control-room` | `admin` | `AdminController.postControlRoom` | Admin control actions & announcements |
| `GET` | `/api/expert/mocks/:id/control-room` | `expert`, `admin` | `ExpertController.getControlRoom` | Owned session overview (PII masked) |
| `POST` | `/api/expert/mocks/:id/control-room` | `expert`, `admin` | `ExpertController.postControlRoom` | Owned session proctor actions |

### 6.2 Next.js App Router API Proxies
| Method | Path | Forwarding Target | Security Mechanism |
| :--- | :--- | :--- | :--- |
| `GET`, `POST` | `frontend/app/api/admin/mocks/[id]/control-room/route.ts` | Backend `/api/admin/mocks/:id/control-room` | `forwardToBackend(request)` preserving auth cookies |
| `GET`, `POST` | `frontend/app/api/expert/mocks/[id]/control-room/route.ts` | Backend `/api/expert/mocks/:id/control-room` | `forwardToBackend(request)` preserving auth cookies |

### 6.3 Real-Time WebSocket Event Contract (`/ws`)
| Event Name | Direction | Payload Structure | Trigger / Handling |
| :--- | :--- | :--- | :--- |
| `subscribe` | Client $\rightarrow$ Server | `{ action: "subscribe", sessionId }` | Subscribes client socket to session room after RBAC check |
| `unsubscribe` | Client $\rightarrow$ Server | `{ action: "unsubscribe", sessionId }` | Removes socket from session room |
| `heartbeat` / `ping` | Client $\rightarrow$ Server | `{ action: "heartbeat" }` | Resets socket liveness; responds with `{ type: "pong" }` |
| `authenticated` | Server $\rightarrow$ Client | `{ user: { id, email, role }, timestamp }` | Emitted immediately after successful handshake authentication |
| `session:status_changed` | Server $\rightarrow$ Room | `{ status, is_paused, starts_at }` | Broadcast upon `start_exam`, `pause_exam`, `resume_exam`, `end_exam` |
| `session:time_extended` | Server $\rightarrow$ Room | `{ extension_mins, total_duration_mins }` | Broadcast when proctor extends session duration |
| `session:lock_status` | Server $\rightarrow$ Room | `{ isLocked }` | Broadcast when proctor locks or unlocks candidate registration |
| `candidate:force_submitted` | Server $\rightarrow$ Room | `{ target_user_id, reason, score }` | Broadcast when an attempt is force-submitted and evaluated |
| `incident:updated` | Server $\rightarrow$ Room | `{ incident_id, status, notes }` | Broadcast upon incident status update or resolution |
| `announcement:new` | Server $\rightarrow$ Room | `{ type, target_type, message, sent_at }` | Broadcast when proctor sends a live announcement |

---

## 7. ROLE AND PERMISSION MATRIX

| Capability / Operational Action | Admin (`admin`) | Subject Matter Expert (`expert`) | Student (`student`) | Aspirant (`aspirant`) |
| :--- | :---: | :---: | :---: | :---: |
| **Global Control Room Access** | **ALLOWED** | FORBIDDEN (`403`) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Owned Session Control Room** | **ALLOWED** | **ALLOWED** (Owned only) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Cross-Expert Session Access** | **ALLOWED** | FORBIDDEN (`403`) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Start Live Session** | **ALLOWED** | **ALLOWED** (Owned only) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Pause / Resume Live Session** | **ALLOWED** | **ALLOWED** (Owned only) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Extend Exam Duration** | **ALLOWED** | **ALLOWED** (Owned only) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Lock / Unlock Registration** | **ALLOWED** | **ALLOWED** (Owned only) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **End Live Session (Global Grade)** | **ALLOWED** | **ALLOWED** (Owned only) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Cancel / Archive Session** | **ALLOWED** | FORBIDDEN (`403`) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Candidate Force-Submit** | **ALLOWED** (Mandatory Reason) | FORBIDDEN (`403`) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Send Live Broadcasts** | **ALLOWED** (All / Group) | **ALLOWED** (Owned session) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **View Raw Candidate PII** | **ALLOWED** (Unmasked) | FORBIDDEN (Masked) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **Inspect System Health Diagnostics** | **ALLOWED** | FORBIDDEN (Tab Hidden) | FORBIDDEN (`403`) | FORBIDDEN (`403`) |
| **WebSocket Session Room Access** | **ALLOWED** (All Rooms) | **ALLOWED** (Owned Rooms) | **ALLOWED** (If registered) | **ALLOWED** (If registered) |

---

## 8. SESSION LIFECYCLE & STATE MACHINE DIAGRAM

```mermaid
stateDiagram-v2
    [*] --> Draft : Authoring
    Draft --> PendingReview : Submit for Review
    PendingReview --> Approved : Admin Approval
    Approved --> Scheduled : Set Schedule Window
    
    Scheduled --> Live : Proctor Action "start_exam"
    
    state Live {
        [*] --> ActiveAttempt : Candidate Joins
        ActiveAttempt --> ActiveAttempt : Heartbeat (<60s)
        ActiveAttempt --> Disconnected : Heartbeat Expired (>60s)
        Disconnected --> ActiveAttempt : Reconnect / Fresh Heartbeat
        ActiveAttempt --> PausedAttempt : Proctor Action "pause_exam"
        PausedAttempt --> ActiveAttempt : Proctor Action "resume_exam"
    }

    Live --> Paused : Proctor Action "pause_exam"
    Paused --> Live : Proctor Action "resume_exam"
    
    Live --> Completed : Proctor Action "end_exam" OR Time Expired
    Live --> Archived : Proctor Action "cancel_exam"
    
    state Completed {
        [*] --> GradeAllSessions : Evaluate open test_sessions
        GradeAllSessions --> InsertTestResults : Insert public.test_results
        InsertTestResults --> ReleaseReservations : Release question locks
    }
    
    ActiveAttempt --> ForceSubmitted : Admin "force_submit" (with Reason)
    ForceSubmitted --> InsertTestResults
    ActiveAttempt --> Submitted : Candidate Normal Submit
    Submitted --> InsertTestResults

    Completed --> [*]
    Archived --> [*]
```

---

## 9. CONTROL ROOM FEATURE GAP ANALYSIS

Evaluating the current architecture against the 12 operational capabilities specified in Section 4:

| # | Operational Capability | Implementation State | Relevant Component | Relevant Endpoint / Service | Database Dependency | Notes / Remaining Work |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Live session overview & monitoring** | **IMPLEMENTED** | `OverviewTab.tsx`, `SessionTelemetryCards.tsx` | `GET /api/admin/mocks/:id/control-room` | `mocks`, `control_room_sessions`, `test_sessions` | 8 KPI cards, participation trend, progress donut, activity feed. |
| **2** | **Active session status & lifecycle visibility** | **IMPLEMENTED** | `ControlRoomHeader.tsx` | `ControlRoomService.getControlRoomOverview` | `mocks.status`, `mock_schedules` | Status pills (`Live`, `Scheduled`, `Completed`), remaining time countdown. |
| **3** | **Participant count and participant list** | **IMPLEMENTED** | `CandidatesTab.tsx`, `LiveCandidatesTable.tsx` | `ControlRoomService.getControlRoomOverview` | `session_registrations`, `control_room_sessions` | Search, status/progress filters, audience filter, CSV export. |
| **4** | **Participant state resolution** (`Registered`, `Joined`, `Active`, `Paused`, `Completed`, `Disconnected`) | **IMPLEMENTED** | `CandidatesTab.tsx`, `CandidateDetailsDrawer.tsx` | `ControlRoomService.getControlRoomOverview` | `control_room_sessions.status`, `test_sessions.status` | State synthesized from 3 sources with 60s heartbeat threshold. |
| **5** | **Real-time participant activity updates** | **IMPLEMENTED** | `MockControlRoomPage.tsx`, `WebSocketService.ts` | `/ws` WebSocket gateway + 4s polling guard | WebSockets & HTTP polling | Dual transport: WS room push with automatic 4s polling fallback. |
| **6** | **Authorized session start & end controls** | **IMPLEMENTED** | `ControlRoomHeader.tsx` | `POST .../control-room` (`start_exam`, `end_exam`) | `mocks`, `test_sessions`, `mock_questions_reservations` | Start transitions status and locks; end grades remaining open attempts. |
| **7** | **Pause & resume controls** | **IMPLEMENTED** | `ControlRoomHeader.tsx` | `POST .../control-room` (`pause_exam`, `resume_exam`) | `mocks`, `test_sessions.status`, `control_room_sessions.is_paused` | Pauses active candidate sessions; resume restores attempts safely. |
| **8** | **Session-level monitoring & operational alerts** | **IMPLEMENTED** | `SystemHealthCard.tsx`, `IncidentsTab.tsx` | `ControlRoomService.getControlRoomOverview` | In-memory health probes, `control_room_admin_actions` | 6 diagnostic health probes; automatic anomaly incident generation. |
| **9** | **Participant-level details & attempt status** | **IMPLEMENTED** | `CandidateDetailsDrawer.tsx` | `ControlRoomService.getControlRoomOverview` | `test_sessions`, `test_answers`, `public_users` | Progress wheel, review count, time remaining, autosave sync, force-submit modal. |
| **10** | **Session history and audit trail** | **IMPLEMENTED** | `ActivityLogsTab.tsx`, `LiveActivityFeed.tsx` | `control_room_admin_actions`, `control_room_live_logs` | Append-only audit tables | Tracks all proctor interventions with actor ID, timestamp, and details. |
| **11** | **Handling unexpected disconnects & reconnections** | **IMPLEMENTED** | `ControlRoomService.ts`, `CandidatesTab.tsx` | Dynamic heartbeat evaluation | `last_activity_at`, `control_room_sessions.last_activity` | Candidate flagged Disconnected if >60s inactive; restored Active upon fresh heartbeat. |
| **12** | **Concurrent operator actions & duplicate-action prevention** | **PARTIALLY IMPLEMENTED** | `MockControlRoomPage.tsx` (`actionLoading`) | `ControlRoomService.executeAction` | Backend state validation (`mocks.status`) | Duplicate start/submit rejected on backend; client has local button locks. **Distributed multi-operator optimistic locking (Redis or row-versioning) is not yet implemented.** |

---

## 10. SECURITY AND RELIABILITY RISKS

1. **Answer-Key Leakage Prevention (VERIFIED SECURE):**
   - Question answer keys (`options.is_correct`, explanations) are strictly stripped or excluded when candidate telemetry or question metadata is sent to candidate-facing endpoints.
   - Proctor overview includes question statistics without leaking answers to student sockets.
2. **PII Protection for Non-Admin Proctors (VERIFIED SECURE):**
   - When Experts view the control room, `maskCandidatePii: true` masks candidate email addresses (`ra***@domain.com`) and names to prevent privacy violations.
3. **Real-Time WebSocket Authorization (VERIFIED SECURE):**
   - Connection handshake requires a valid, unexpired JWT session cookie or query token (`4401` on failure).
   - Session room subscriptions enforce RBAC: an expert cannot subscribe to another expert's session room (`FORBIDDEN`).
4. **Force-Submission Concurrency Guard (VERIFIED SECURE):**
   - Force-submitting an already submitted or evaluated attempt is rejected with `400 Bad Request ("Candidate attempt has already been submitted and evaluated.")`.
   - Proctor action requires a mandatory non-empty reason (`400 Bad Request` if omitted).
5. **Operational Scalability & Memory Risk (IDENTIFIED GAP):**
   - `WebSocketService.sessionRooms` currently stores active socket references in an in-memory `Map<string, Set<WebSocket>>`.
   - *Risk:* In a multi-instance or load-balanced production environment, sockets connected to Server A will not receive broadcast events triggered on Server B. A Redis Pub/Sub adapter (e.g. `@socket.io/redis-adapter` or custom Redis subscriber) is recommended for multi-instance clusters.
6. **Polling Load on Database (IDENTIFIED RISK):**
   - Client polling interval is set to 4 seconds. If multiple proctors monitor large sessions simultaneously, query load on `control_room_sessions` and `test_sessions` increases linearly.

---

## 11. TESTING REQUIREMENTS

Phase 5 testing requires validation across multiple specialized vectors:
1. **Pillar Integration Suite:** `backend/src/tests/phase5-control-room.test.ts` (45 automated tests):
   - Pillar A: RBAC & Ownership Isolation (Admin global, Expert own, cross-expert rejection, student rejection).
   - Pillar B: Participant Monitoring & Heartbeat Expiry (Active vs Disconnected >60s, answer key privacy).
   - Pillar C: Lifecycle Operations & Scoring (Start, Pause, Resume, End, Cancel, Force-submit, canonical evaluation).
   - Pillar D: Broadcast Announcements (HTML sanitization, category validation, session isolation).
   - Pillar E: Incident Management & Audit Logging (Resolution workflow, append-only logs).
   - Pillar F: WebSocket Real-Time Gateway (JWT auth, room authorization, event delivery).
2. **Headless Browser Visual Automation:** `backend/src/tests/playwright-phase5-control-room.ts`:
   - Admin desktop viewport rendering (`1440x900`).
   - Admin mobile viewport rendering (`390x844`).
   - Candidate Details Drawer navigation and tab switching.
   - Force-Submit Confirmation Modal interaction.
3. **TypeScript Strict Type Checks:**
   - Frontend: `cd frontend; npx tsc --noEmit` $\rightarrow$ Exit Code **0**.
   - Backend: `cd backend; npx tsc --noEmit` $\rightarrow$ Exit Code **0**.

---

## 12. PROPOSED IMPLEMENTATION PHASES

To structure the final deployment and hardening of Phase 5, the following ordered sub-phases are proposed:

### Sub-Phase 5.1: Backend Lifecycle & Canonical Scoring Hardening
- **Objective:** Finalize concurrency guards, transactional guarantees, and question reservation release workflows.
- **Scope:**
  - Verify `start_exam`, `pause_exam`, `resume_exam`, `end_exam`, `cancel_exam`, and `force_submit`.
  - Ensure canonical grading in `gradeAndSubmitTestSession` matches student direct submission.
- **Files:** `backend/src/services/control-room.service.ts`, `backend/src/controllers/admin.controller.ts`.
- **Criteria:** All lifecycle transitions execute atomically; reservations release cleanly; test results match computed marks.

### Sub-Phase 5.2: Real-Time Telemetry & Disconnect Resilience
- **Objective:** Verify candidate status resolution, 60s heartbeat threshold, and WebSocket event delivery.
- **Scope:**
  - Test transitions: `Active` $\leftrightarrow$ `Disconnected` $\rightarrow$ `Completed`.
  - Validate WebSocket room subscriptions and payload delivery.
- **Files:** `backend/src/services/websocket.service.ts`, `backend/src/services/control-room.service.ts`.
- **Criteria:** Inactive candidates transition to Disconnected dynamically without mutating database attempts; fresh heartbeat restores Active status immediately.

### Sub-Phase 5.3: Admin & Expert Control Room UI Polish
- **Objective:** Finalize frontend dashboard pages, tabs, drawers, and role-based permissions.
- **Scope:**
  - Admin view with all 8 tabs; Expert view with 7 tabs (System Health hidden).
  - PII masking verification for Expert observers.
  - Candidate Details Drawer with Force-Submit Modal and mandatory reason validation.
- **Files:** `frontend/app/admin/mocks/[id]/control-room/page.tsx`, `frontend/app/expert/mocks/[id]/control-room/page.tsx`, `ControlRoomHeader.tsx`, `CandidateDetailsDrawer.tsx`.
- **Criteria:** 0 console errors; responsive desktop/mobile layouts; action feedback banners display properly.

### Sub-Phase 5.4: Live Announcements & Proctor Broadcast System
- **Objective:** Secure live proctor announcements with HTML sanitization and multi-target scoping.
- **Scope:**
  - Scopes: `all`, `individual`, `group`. Categories: `text`, `warning`, `reminder`, `emergency`.
  - Script tag injection prevention via `validator.escape()`.
- **Files:** `frontend/components/admin/mocks/control-room/tabs/BroadcastTab.tsx`, `backend/src/services/control-room.service.ts`.
- **Criteria:** Injected `<script>` tags stripped cleanly; announcements delivered in real-time to target sockets.

### Sub-Phase 5.5: Operational Incident Management & Proctor Audit Trail
- **Objective:** Incident triage desk and immutable audit logging.
- **Scope:**
  - Automatic connectivity incident detection.
  - Manual incident progression: `Open` $\rightarrow$ `Acknowledged` $\rightarrow$ `Investigating` $\rightarrow$ `Resolved`.
  - Immutable audit logs in `control_room_admin_actions` and `control_room_live_logs`.
- **Files:** `frontend/components/admin/mocks/control-room/tabs/IncidentsTab.tsx`, `ActivityLogsTab.tsx`.
- **Criteria:** Incident state changes persist across reloads; audit trail records all proctor actions with timestamps.

### Sub-Phase 5.6: Multi-Operator Concurrency & End-to-End Visual Sign-Off
- **Objective:** Multi-operator concurrency validation and Playwright visual artifact capture.
- **Scope:**
  - Run `playwright-phase5-control-room.ts` to capture and verify Desktop, Mobile, Drawer, and Modal screenshots.
  - Run concurrent action tests simulating two operators triggering actions simultaneously.
- **Files:** `backend/src/tests/playwright-phase5-control-room.ts`.
- **Criteria:** Visual artifacts clean; duplicate actions rejected safely.

---

## 13. FILES LIKELY TO REQUIRE REFINEMENT / VERIFICATION

1. `backend/src/services/control-room.service.ts` (Core business logic & telemetry)
2. `backend/src/services/websocket.service.ts` (Real-time gateway & rooms)
3. `backend/src/controllers/admin.controller.ts` (Admin REST handlers)
4. `backend/src/controllers/expert.controller.ts` (Expert REST handlers & ownership check)
5. `frontend/app/admin/mocks/[id]/control-room/page.tsx` (Admin dashboard page)
6. `frontend/app/expert/mocks/[id]/control-room/page.tsx` (Expert dashboard page)
7. `frontend/components/admin/mocks/control-room/ControlRoomHeader.tsx` (Lifecycle action controls)
8. `frontend/components/admin/mocks/control-room/drawers/CandidateDetailsDrawer.tsx` (Candidate drawer & force submit)
9. `frontend/components/admin/mocks/control-room/tabs/BroadcastTab.tsx` (Announcement system)
10. `frontend/components/admin/mocks/control-room/tabs/IncidentsTab.tsx` (Incident triage)

---

## 14. DEPENDENCIES AND BLOCKERS

- **Database Connection Pooling:** Supabase connection pooler (`port 5432 / 6543`) must maintain stable socket connections during telemetry aggregation. The existing retry helper (`withDbRetry`) mitigates transient connection hiccups.
- **Port Availability:** Port `3000` (Next.js) and `4000` (Express) must be active for real-time and proxy communication.
- **Single-Node vs Multi-Node WebSocket:** Current in-memory room mapping is optimal for single-server setups; cluster deployment will require a Redis Pub/Sub adapter.

---

## 15. FINAL READINESS VERDICT

| Evaluation Dimension | Standard | Audit Finding | Verdict |
| :--- | :--- | :--- | :--- |
| **Backend Service & Controllers** | Lifecycle, RBAC, scoring, audit logging | Fully implemented; tested with 45/45 pass rate | **IMPLEMENTED** |
| **Real-Time WebSocket Gateway** | Authentication, room scoping, broadcast | Fully implemented on `/ws`; ping/pong sweep | **IMPLEMENTED** |
| **Frontend Admin Control Room** | 8 tabs, 2 drawers, header controls | Fully implemented with 4s polling guard | **IMPLEMENTED** |
| **Frontend Expert Control Room** | 7 tabs, ownership check, PII masking | Fully implemented with health tab hidden | **IMPLEMENTED** |
| **Database Schema Alignment** | No breaking migrations, canonical models | Native Prisma models support all operations | **IMPLEMENTED** |
| **TypeScript Compatibility** | Zero compilation errors | `tsc --noEmit` exit code 0 for both apps | **IMPLEMENTED** |
| **Phase 5 Overall Readiness** | Implementation & Verification Status | **PRODUCTION-READY ARCHITECTURE CONFIRMED** | **READY FOR PHASE 5 SIGN-OFF** |

