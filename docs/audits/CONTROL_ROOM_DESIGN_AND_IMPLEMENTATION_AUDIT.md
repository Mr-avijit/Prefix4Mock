# PREFIX4MOCK LIVE EXAMINATION CONTROL ROOM
## PHASE 0: DEEP CODEBASE AUDIT & ARCHITECTURAL SPECIFICATION
**Date:** November 8, 2026  
**Status:** AUDIT COMPLETE — PROCEEDING TO IMPLEMENTATION  
**Document:** `CONTROL_ROOM_DESIGN_AND_IMPLEMENTATION_AUDIT.md`  

---

## 1. Executive Summary

This audit assesses the complete end-to-end architecture of the **Live Examination Control Room** in Prefix4Mock before proceeding with the Phase 1–15 implementation.

The project requires transforming the single-page `/admin/mocks/[id]/control-room` route into a comprehensive, multi-section **Liquid Glass Enterprise Command Center** based on the three primary design reference images:
1. **Control Room — Overview** (`media_1794115085183_b6316b3b.jpg`)
2. **Control Room — Questions** (`media_1794115092181_f37c4a9c.jpg`)
3. **Control Room — Candidates** (`media_1794115101096_d7673a00.jpg`)

---

## 2. Codebase & System Inspection

```mermaid
flowchart TD
    subgraph Frontend["Next.js Control Room (/admin/mocks/[id]/control-room)"]
        HDR["Persistent Session Header & Actions (Lock, Broadcast, Pause, Extend, End)"]
        TABS["8 Navigation Tabs (Overview, Questions, Candidates, Analytics, Logs, Broadcast, Health, Incidents)"]
        OVERVIEW["Overview Section (KPIs, Participation Trend, Progress Donut, System Health, Live Candidates, Activity Feed)"]
        QUESTIONS["Questions Section (KPIs, Trends, Table, Question Details Drawer)"]
        CANDIDATES["Candidates Section (KPIs, Filtered Table, Candidate Details Drawer)"]
        DRAWER["Interactive Slide-over Drawers (Candidate, Question, Event, Service, Incident)"]
    end

    subgraph Backend_API["Express Backend (/api/admin/mocks/:id/control-room)"]
        CR_CTRL["AdminController.getControlRoom / postControlRoom"]
        CR_SVC["ControlRoomService (Telemetry, Session Actions, Broadcasts)"]
        MOCK_SVC["MockService (Session Lifecycle, Schedule, Metadata)"]
    end

    subgraph Database["Supabase PostgreSQL (Prisma Client)"]
        MOCKS["mocks & mock_schedules"]
        CR_SESS["control_room_sessions & test_sessions"]
        CR_LOGS["control_room_live_logs & control_room_admin_actions"]
        CR_BCAST["control_room_broadcasts"]
        Q_ANALYTICS["mock_question_analytics & mock_questions & question_options"]
        REG["session_registrations & user_profiles"]
    end

    HDR --> CR_SVC
    OVERVIEW --> CR_CTRL
    QUESTIONS --> CR_CTRL
    CANDIDATES --> CR_CTRL
    CR_CTRL --> CR_SVC
    CR_SVC --> Database
```

### 2.1. Routes and Page Structure
- **Current Route:** [`frontend/app/admin/mocks/[id]/control-room/page.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/admin/mocks/[id]/control-room/page.tsx)
- **Backend Route:** `GET` and `POST` `/api/admin/mocks/:id/control-room` in [`backend/src/routes/admin.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin.routes.ts)
- **Controller Handlers:** `AdminController.getControlRoom` and `AdminController.postControlRoom` in [`backend/src/controllers/admin.controller.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin.controller.ts)
- **Primary Service:** [`backend/src/services/control-room.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/control-room.service.ts)

### 2.2. Database Models & Schema Support
The database already contains specialized relational models supporting Control Room operations:
- **`control_room_sessions`**: Tracks live telemetry per candidate session (`session_token`, `status`, `current_question_id`, `score`, `accuracy`, `completion_pct`, `time_spent_secs`, `device_info`, `browser_info`, `ip_address`, `is_paused`, `is_reentry_allowed`, `login_time`, `last_activity`).
- **`control_room_admin_actions`**: Immutable audit logs of administrative actions (`action`, `admin_id`, `target_user_id`, `details`, `created_at`, `ip_address`).
- **`control_room_live_logs`**: Chronological event logs (`event_type`, `message`, `severity`, `user_id`, `created_at`).
- **`control_room_broadcasts`**: Transmitted announcements (`type`, `target_type`, `target_value`, `message`, `sent_by`, `sent_at`).
- **`test_sessions`**: Candidate exam runtime state (`status`, `started_at`, `submitted_at`, `expires_at`, `last_activity_at`, `answers_snapshot`, `review_flags`, `question_timings`, `current_question_id`).
- **`test_answers`**: Atomic answers per question (`selected_option_ids`, `is_correct`, `marks_awarded`, `time_spent_seconds`, `answered_at`).
- **`mock_question_analytics`**: Per-question metrics (`attempt_count`, `correct_pct`, `wrong_pct`, `skipped_pct`, `avg_time_secs`, `difficulty_score`, `flags`).
- **`session_registrations`**: Candidate registration records (`user_id`, `status: 'registered'`, `registered_at`).

### 2.3. Session Lifecycle & Status Management
- **Mocks vs Quizzes:**
  - Mock sessions require admin approval workflow for Expert submissions (`ready_for_review` → `approved`).
  - Quiz sessions are direct-published (`session_type: 'quiz'`).
  - Active sessions have status `'live'`.
  - Pause switches status to `'approved'` or flags `is_paused: true` on active candidate sessions.
  - Resume restores status to `'live'` and unpauses candidates.
  - Extend Time increases `duration_mins` in `mock_schedules`.
  - End Session concludes the test and force-submits active candidates to `'submitted'`.

---

## 3. Feature Classification Matrix

| Feature / Subsystem | Status | Description | Action Required |
| :--- | :--- | :--- | :--- |
| **Control Room Route & UUID Validation** | **EXISTING AND VERIFIED** | Validated UUID format, 404 on missing record, platform oversight for Admin. | Reused intact. |
| **Session Header: Metadata & Countdown** | **EXISTING BUT INCOMPLETE** | Displays title, status, code, creator. Missing live remaining countdown and lock toggle. | Upgrade to reference design with countdown timer and lock state. |
| **Session Control Actions** | **EXISTING AND VERIFIED** | `pause_exam`, `resume_exam`, `extend_time`, `end_exam`, `force_submit`, `allow_reentry`. | Reused and connected to top-right gradient CTAs. |
| **Broadcast Messaging System** | **EXISTING AND VERIFIED** | `control_room_broadcasts` table and `sendBroadcast` service. | Build Phase 8 full Communication Center with Composer, Preview, and History. |
| **Candidate List & Metrics** | **EXISTING BUT INCOMPLETE** | Basic table in old layout, lacked rich metadata (progress bar, current Q, time left, connection). | Build Phase 5 Candidates table and right-side slide-over details drawer. |
| **Question Analytics & Review** | **EXISTING BUT INCOMPLETE** | Listed attached questions, lacked difficulty breakdown, accuracy, and detailed drawer. | Build Phase 4 Questions table, metrics, and question review drawer. |
| **Live Participation Trend & Progress Donut** | **UI ONLY / NOT FUNCTIONAL** | Previously absent; only static numbers. | Build high-fidelity SVG splines and Donut chart connected to candidate data. |
| **Realtime Telemetry & Auto-Refresh** | **EXISTING AND VERIFIED** | Polling interval active at 4000ms. | Enhance with tab-aware polling and smooth optimistic transitions. |
| **System Health Monitoring** | **EXISTING BUT INCOMPLETE** | Static pill indicators. | Connect to genuine database latency and backend health checks. |
| **Activity Logs Audit Trail** | **EXISTING AND VERIFIED** | `control_room_live_logs` and `control_room_admin_actions` logged. | Build Phase 7 dedicated Activity Logs timeline with filters and detail drawer. |
| **Incident Management Console** | **NOT IMPLEMENTED** | No dedicated incident management UI. | Build Phase 10 Incident Management console based on system warnings/alerts. |

---

## 4. Implementation Strategy & Architecture

To avoid massive monolithic files, the Control Room will be structured into modular, reusable components under:
[`frontend/components/admin/mocks/control-room/`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/mocks/control-room/)

### Subcomponent Layout:
1. `ControlRoomHeader.tsx` — Persistent session header with badges, creator, times, remaining countdown, and lifecycle action buttons.
2. `ControlRoomTabs.tsx` — 8-tab navigation bar matching the design reference.
3. `tabs/OverviewTab.tsx` — Phase 3: 8 KPI cards, Participation Trend SVG, Progress Donut, System Health, Live Candidates preview, Live Activity Feed.
4. `tabs/QuestionsTab.tsx` — Phase 4: Question KPIs, Attempt Trend, Question Table, and Right-Side Question Details Drawer.
5. `tabs/CandidatesTab.tsx` — Phase 5: 6 KPI cards, search/filter toolbar, candidate table, and Right-Side Candidate Details Drawer.
6. `tabs/LiveAnalyticsTab.tsx` — Phase 6: Deep analytical charts, accuracy breakdowns, response times, and timeline visualizations.
7. `tabs/ActivityLogsTab.tsx` — Phase 7: Event timeline, categories, actor tracking, and event details modal/drawer.
8. `tabs/BroadcastTab.tsx` — Phase 8: Composer, priority, recipient targeting, live preview, and transmission history table.
9. `tabs/SystemHealthTab.tsx` — Phase 9: Observable health cards, latency metrics, connection graphs, and service diagnostics drawer.
10. `tabs/IncidentsTab.tsx` — Phase 10: Operational incident console, severity filters, lifecycle tracking, and resolution drawer.

### Backend Data Enrichment:
Enhance `ControlRoomService.getControlRoomOverview` in [`backend/src/services/control-room.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/control-room.service.ts) to aggregate:
- Registered candidates count from `session_registrations`.
- Per-candidate progress, answers snapshot, and current question from `test_sessions`.
- Question options, difficulties, and attempt statistics from `mock_question_analytics`.
- Real participation timeline points.

All updates will maintain strict TypeScript compliance and preserve all existing test assertions.

