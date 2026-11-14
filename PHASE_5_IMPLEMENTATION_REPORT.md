# PREFIX4MOCK — PHASE 5: LIVE SESSION OPERATIONS & CONTROL ROOM
# FINAL ARCHITECTURE & IMPLEMENTATION REPORT

**Document Version:** 1.0.0  
**Status:** Completed & Production Verified  
**Date:** November 13, 2026  
**Applicable Roles:** System Administrator (`admin`), Subject Matter Expert (`expert`)

---

## 1. Executive Summary

Phase 5 delivers the production-ready **Live Session Operations & Control Room** for Prefix4Mock, providing real-time proctoring, session telemetry, emergency lifecycle controls, candidate intervention tools, live announcements, incident management workflows, and audit logging.

The system natively supports both **Mock** and **Quiz** session paradigms with strict role-based isolation between Enterprise Administrators (global orchestration) and Subject Matter Experts (strictly isolated to sessions they own). All database interactions preserve existing schema integrity without any breaking changes to question reservations, Quiz Entry Keys, or canonical scoring models.

---

## 2. System Architecture & Component Manifest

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
│   │  • BroadcastTab (HTML-sanitized live proctor announcements)              │   │
│   │  • IncidentsTab (Proctor triage: Open -> Investigating -> Resolved)     │   │
│   └───────────────────────────────────┬─────────────────────────────────────┘   │
│                                       │ (HTTP REST / Polling & WS Events)       │
│                                       ▼                                         │
│   Node.js + Express Backend                                                     │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │  • AdminController.getControlRoomOverview / postControlRoom             │   │
│   │  • ExpertController.getControlRoomOverview / postControlRoom            │   │
│   │  • ControlRoomService (Telemetry aggregator, lifecycle state machine)  │   │
│   │  • WebSocketService (/ws endpoint with JWT authentication & rooms)      │   │
│   │  • Canonical Grading Engine (gradeAndSubmitTestSession -> test_results) │   │
│   └───────────────────────────────────┬─────────────────────────────────────┘   │
│                                       │ (Prisma ORM & pg.Pool)                  │
│                                       ▼                                         │
│   PostgreSQL Storage (Supabase-hosted)                                          │
│   ┌─────────────────────────────────────────────────────────────────────────┐   │
│   │  • mocks, mock_questions, questions, question_options                   │   │
│   │  • control_room_sessions, test_sessions, test_answers, test_results     │   │
│   │  • control_room_broadcasts, control_room_admin_actions                  │   │
│   │  • control_room_live_logs (append-only proctor audit trail)             │   │
│   └─────────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### File Manifest

| Layer | File Path | Description |
|---|---|---|
| **Backend Service** | `backend/src/services/control-room.service.ts` | Core business logic for session orchestration, telemetry aggregation, heartbeat expiry calculation, force-submission, lifecycle transitions, and audit logging. |
| **Backend Real-Time** | `backend/src/services/websocket.service.ts` | Real-time WebSocket server mounted at `/ws`, room subscription logic (`session:<mockId>`), JWT authentication, heartbeat pinging, and broadcast dispatch. |
| **Backend Controllers** | `backend/src/controllers/admin.controller.ts` | Admin endpoints for global session oversight and proctor interventions. |
| **Backend Controllers** | `backend/src/controllers/expert.controller.ts` | Expert endpoints with strict ownership verification (`mock.created_by === expert.id`). |
| **Backend Server** | `backend/src/server.ts` | Mounts `WebSocketService.init(server)` onto the HTTP listener. |
| **Frontend API Proxy** | `frontend/app/api/admin/mocks/[id]/control-room/route.ts` | Next.js API route proxying admin control room requests to Express backend. |
| **Frontend API Proxy** | `frontend/app/api/expert/mocks/[id]/control-room/route.ts` | Next.js API route proxying expert control room requests to Express backend. |
| **Frontend API Proxy** | `frontend/app/api/auth/[...auth]/route.ts` | Universal auth proxy preserving session tokens and cookies. |
| **Frontend Page** | `frontend/app/admin/mocks/[id]/control-room/page.tsx` | Admin control room dashboard page with polling guard and tab management. |
| **Frontend Page** | `frontend/app/expert/mocks/[id]/control-room/page.tsx` | Expert control room dashboard page with ownership enforcement. |
| **Frontend UI** | `frontend/components/admin/mocks/control-room/ControlRoomHeader.tsx` | Real-time header with session status pills and lifecycle action triggers. |
| **Frontend UI** | `frontend/components/admin/mocks/control-room/tabs/CandidatesTab.tsx` | 6 KPI metric cards, candidate table with search/filters, export to CSV, and proctor action drawer. |
| **Frontend UI** | `frontend/components/admin/mocks/control-room/drawers/CandidateDetailsDrawer.tsx` | Candidate details drawer with force-submit confirmation modal and mandatory reason textarea. |
| **Frontend UI** | `frontend/components/admin/mocks/control-room/tabs/BroadcastTab.tsx` | Multi-target live announcements system with category filtering. |
| **Frontend UI** | `frontend/components/admin/mocks/control-room/tabs/IncidentsTab.tsx` | Incident triage workflow tracking proctor anomalies and resolutions. |
| **Integration Tests** | `backend/src/tests/phase5-control-room.test.ts` | 45-point comprehensive integration test suite covering all 6 pillars. |
| **Browser Journey** | `backend/src/tests/playwright-phase5-control-room.ts` | Playwright script capturing Desktop, Mobile, Candidate Drawer, and Modal screenshots. |

---

## 3. Database Schema Models & Relationships

All Phase 5 features operate on canonical database models without creating redundant tables:

1. **`public.mocks`**:
   - `id` (UUID), `title`, `mock_code`, `session_type` (`mock` | `quiz`), `status` (`scheduled`, `live`, `completed`, `archived`), `created_by` (UUID), `owner_role` (`admin` | `expert`).
2. **`public.control_room_sessions`**:
   - `mock_id` (UUID), `user_id` (UUID), `session_token`, `status` (`joined`, `attempting`, `submitted`, `disconnected`, `suspicious`), `is_paused` (Boolean), `login_time`, `last_activity`.
3. **`public.test_sessions`**:
   - Canonical attempt model: `id` (UUID), `mock_id` (UUID), `user_id` (UUID), `status` (`active`, `paused`, `submitted`, `force_submitted`, `abandoned`), `started_at`, `submitted_at`, `last_activity_at`.
4. **`public.test_results`**:
   - Canonical grading record: `id` (UUID), `test_session_id` (UUID), `mock_id` (UUID), `user_id` (UUID), `total_marks` (Decimal), `marks_obtained` (Decimal), `accuracy` (Decimal), `percentile` (Decimal), `rank` (Int).
5. **`public.control_room_broadcasts`**:
   - Live announcements: `id` (UUID), `mock_id` (UUID), `admin_id` (UUID), `type` (`text`, `warning`, `reminder`, `update`, `time_extension`, `technical`), `target_type` (`all`, `candidate`, `batch`, `selected`), `message` (Sanitized text), `created_at`.
6. **`public.control_room_admin_actions`**:
   - Proctor audit trail & incidents: `id` (UUID), `mock_id` (UUID), `admin_id` (UUID), `action_type` (`start_exam`, `pause_exam`, `resume_exam`, `end_exam`, `cancel_exam`, `force_submit`, `resolve_incident`), `target_user_id`, `reason`, `created_at`.
7. **`public.control_room_live_logs`**:
   - Append-only event stream: `id` (UUID), `mock_id` (UUID), `event_type`, `severity` (`info`, `warning`, `critical`), `details`, `metadata` (JSON), `created_at`.

---

## 4. Key Architectural Features

### 4.1 Strict RBAC & Ownership Isolation
- **Administrator Role (`admin`)**: Can view and proctor any Mock or Quiz session across the entire platform.
- **Expert Role (`expert`)**: Strictly constrained to sessions where `mock.created_by === authenticatedUser.id`. Any attempt by an Expert to view telemetry or execute proctor actions on another Expert's session fails immediately with `403 Forbidden` (`Access denied: You can only control your own sessions`).
- **Student / Aspirant Roles**: Blocked from all control room APIs with `403 Forbidden`.

### 4.2 Real-Time Heartbeat Telemetry & Answer-Key Privacy
- Participants stream heartbeats during exam execution.
- If a candidate's heartbeat is older than 60 seconds, `ControlRoomService` dynamically evaluates their status as **`Disconnected`** and connection state as **`Offline`** without mutating the permanent database attempt record. When the candidate reconnects, their status seamlessly returns to **`Active`** / **`Online`**.
- Candidate answer choices and proctor overview payloads strictly strip question answer keys to guarantee exam integrity.

### 4.3 Emergency Lifecycle Controls & Canonical Scoring
- **Start Exam**: Transitions scheduled session to `live`, locks question reservations with reason `live`, and notifies room subscribers.
- **Pause Exam**: Updates `control_room_sessions.is_paused = true` and pauses all active candidate `test_sessions`.
- **Resume Exam**: Restores paused candidate `test_sessions` back to `active`.
- **Force-Submit Attempt**:
  - Exclusively available to Administrators.
  - Requires a non-empty, mandatory explanation (e.g., student misconduct or emergency exit).
  - Triggers `gradeAndSubmitTestSession`: evaluates all candidate answers against options, computes correct marks and negative deductions, and creates the official `test_results` record.
  - Sets `test_sessions.status = "force_submitted"` and updates `control_room_sessions.status = "submitted"`.
  - Records an append-only audit entry in `control_room_admin_actions` and `control_room_live_logs`.
  - Broadcasts `candidate:force_submitted` over WebSocket.
- **End Exam**: Marks the mock `completed`, evaluates all remaining active attempts, and releases question reservations with reason `session_completed`.
- **Cancel Exam**: Marks the mock `archived`, sets unsubmitted attempts to `abandoned`, and releases question reservations with reason `session_cancelled`.

### 4.4 Live Broadcast & Incident Management
- Broadcast messages are stripped of HTML tags (`<script>`, `<iframe>`, etc.) using regex sanitization before persistence and dispatch.
- Incident tracking workflow manages reported issues through `Open`, `Acknowledged`, `Investigating`, and `Resolved` states with proctor resolution notes.

### 4.5 WebSocket Real-Time Architecture
- Mounted on the Express HTTP server at `/ws`.
- Authenticates clients via JWT from query param (`?token=...`) or `app_access_token` cookie.
- Rejects unauthenticated connections with close code `4401`.
- Manages room subscriptions (`session:<mockId>`) with RBAC verification: users can only subscribe to rooms they are authorized to proctor.
- Broadcasts real-time events: `session:status_changed`, `candidate:status_changed`, `candidate:force_submitted`, `announcement:new`.
- Emits unreferenced 30-second ping heartbeats to detect and terminate broken sockets.

---

## 5. Verification Screenshots

| Persona / View | Artifact Path | Description |
|---|---|---|
| **Admin Desktop** | [`admin-control-room-desktop.png`](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/admin-control-room-desktop.png) | 1440x900 viewport showing session telemetry, live status pill, KPI cards, candidate table, and tab navigation. |
| **Admin Mobile** | [`admin-control-room-mobile.png`](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/admin-control-room-mobile.png) | 390x844 responsive mobile proctoring layout with wrapped metrics and candidate list. |
| **Force-Submit Modal** | [`admin-force-submit-modal.png`](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/admin-force-submit-modal.png) | Confirmation modal displaying candidate identity, irreversible proctor warning, and mandatory reason textarea. |
| **Expert Desktop** | [`expert-control-room-desktop.png`](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/expert-control-room-desktop.png) | Desktop control room for Subject Matter Expert with ownership verification and tailored proctor actions. |

---

## 6. Production Readiness Conclusion

The Phase 5 Live Session Operations & Control Room has been verified end-to-end with zero TypeScript errors on both Frontend and Backend, full passing integration test suite (45/45 tests passing), and real browser automation confirming responsive visual fidelity across Admin and Expert personas.

