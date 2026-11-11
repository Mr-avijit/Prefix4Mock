# PREFIX4MOCK — CONTROL ROOM HEADER, EXPERT PERMISSIONS, SKELETON LOADERS & ACTION LOADING AUDIT

**Author:** Senior Full-Stack & UI/UX Architect  
**Status:** AUDIT COMPLETED — IMPLEMENTATION COMMENCING  
**Date:** November 08, 2026  
**Scope:** Control Room Header, Role-Aware Permissions (Admin vs Expert), Dashboard Skeletons, Action Loading States, and Telemetry Integrity.

---

## 1. Executive Summary & Root-Cause Analysis

A comprehensive audit was performed across the frontend layouts, backend routes, controllers, services, database queries, and test suites. Five major root-cause issues were identified:

### Issue 1: Duplicate Global Header in Control Room
- **Root Cause**: The layout wrapper [`frontend/app/admin/layout.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/admin/layout.tsx) renders [`DashboardShell`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/layout/DashboardShell.tsx), which already mounts the sticky [`DashboardHeader`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/header/DashboardHeader.tsx) containing Breadcrumb, GlobalSearch, Theme toggle, Notification Bell, and Admin Profile. In [`frontend/app/admin/mocks/[id]/control-room/page.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/admin/mocks/[id]/control-room/page.tsx), a second header bar was manually rendered (lines 205–257) duplicating search, theme toggle, bell, help, and user profile capsule.
- **Impact**: Duplicated navigation controls, visual clutter, wasted screen height, and UI inconsistency.
- **Fix**: Remove the duplicate global-header elements from the Control Room page content. Keep the application layout's `DashboardHeader` intact. Retain only session-specific identification, status, countdown, and operational action buttons in `ControlRoomHeader.tsx`.

### Issue 2: Missing Expert Control Room API & Route Boundaries
- **Root Cause**: Only `adminRouter` (`/api/admin/mocks/:id/control-room`) had control-room handlers, protected by `requireRole(['admin'])`. There was no `/api/expert/mocks/:id/control-room` endpoint in `backend/src/routes/expert.routes.ts`, nor an `/expert/mocks/[id]/control-room` page in the Next.js frontend.
- **Security & Architectural Risk**: An Expert attempting to access the Admin Control Room receives a 403 Forbidden. Experts had no authorized interface to monitor or operate their own Live Quiz sessions, violating the requirement that Experts manage their own Quizzes without requiring Admin approval.
- **Fix**:
  1. Implement dedicated `ExpertController.getControlRoom` and `ExpertController.postControlRoom` in `backend/src/routes/expert.routes.ts`.
  2. Implement strict ownership verification (`session.created_by === req.user.id`).
  3. Enforce Quiz vs Mock rules: Expert can operate own Quiz without approval; Expert Mock requires Admin approval before hosting actions are unlocked.
  4. Restrict Admin-only capabilities from Experts: Force-submit candidate is Admin-only; raw infrastructure diagnostics in System Health are Admin-only; candidate IP/device info is masked.
  5. Add frontend route [`frontend/app/expert/mocks/[id]/control-room/page.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/expert/mocks/[id]/control-room/page.tsx) that seamlessly uses the shared Liquid Glass Control Room components while scoping permissions to `role="expert"`.

### Issue 3: Inconsistent Telemetry and Fallback Sample Data
- **Root Cause**:
  1. In `OverviewTab.tsx` line 226, `{progressDistribution?.total ?? 186}` and line 259 fallback segments `[ { count: 24 }, { count: 46 }, ... ]` were injected whenever `progressDistribution` had 0 total, causing the donut to show 186 candidates even when the KPI card showed 0.
  2. In `OverviewTab.tsx` and `LiveAnalyticsTab.tsx`, SVG spline trend paths used fixed coordinates (`M 40 180 C ... 480 20`) rather than dynamic rendering based on actual data points.
  3. In `LiveAnalyticsTab.tsx`, `avgAccuracy` had a fallback `68`, `avgTimeSecs` had a fallback `44`, and `paceSegments` had synthetic numbers.
  4. In `CandidateDetailsDrawer.tsx`, `progressPct` had `candidate.progressPct ?? 64`.
  5. In `ActivityLogsTab.tsx`, synthetic placeholder logs (`sys-init-1`, `sys-init-2`) were added if the database returned 0 logs.
  6. In `BroadcastTab.tsx`, recipient count and delivered packets defaulted to `186` and `182`.
  7. In `IncidentsTab.tsx`, mock incidents were hardcoded in local state.
  8. In `SystemHealthTab.tsx`, latencies and cluster statuses were static constants.
- **Fix**: Eliminate all fallback sample numbers. Every single counter, chart, and progress bar will derive strictly from real database rows. If a session has 0 candidates, 0 attempts, or 0 logs, render clean empty states ("No participant telemetry yet", "No attempt data recorded", "No audit events logged") with zero values. Compute dynamic SVG paths for trends.

### Issue 4: Missing Skeleton Loading UI Across All Dashboards
- **Root Cause**: No Next.js `loading.tsx` existed anywhere in the app directory. Dashboard client components (`AdminDashboardClient`, `ExpertDashboardClient`, `StudentDashboardClient`, `AspirantDashboardClient`, `ControlRoomPage`) relied either on full-page spinning icons (`Loader2`, `RefreshCw`) or raw unstyled divs. Control Room displayed a generic centered spinner while loading initial telemetry.
- **Fix**:
  1. Create route-level `loading.tsx` for `/admin/dashboard`, `/expert/dashboard`, `/student/dashboard`, `/aspirant/dashboard`, `/admin/mocks/[id]/control-room`, and `/expert/mocks/[id]/control-room`.
  2. Implement section-level skeletons in `frontend/components/dashboard/shared/DashboardSkeletons.tsx`:
     - `DashboardOverviewSkeleton`
     - `KpiGridSkeleton`
     - `ChartWidgetSkeleton`
     - `TableWidgetSkeleton`
     - `ControlRoomHeaderSkeleton`
     - `ControlRoomTabSkeleton` (Overview, Questions, Candidates, Analytics, Logs, Broadcast, Health, Incidents)
  3. Ensure background polling never triggers skeleton flashing when data already exists.

### Issue 5: Action Buttons Lacking Real Asynchronous Loading States
- **Root Cause**: Buttons in `ControlRoomHeader.tsx`, `CandidateDetailsDrawer.tsx`, `QuestionDetailsDrawer.tsx`, `BroadcastTab.tsx`, and `IncidentsTab.tsx` had either no loading state or only a generic `disabled={actionLoading}` without visual spinners, button text mutations (`Pausing...`, `Locking...`, `Sending...`), or per-action isolation. A slow action locked all other buttons or allowed double-clicks.
- **Fix**:
  1. Implement per-action asynchronous loading states with spinners and status text.
  2. Disable the triggered button immediately upon click to prevent race conditions or duplicate submissions.
  3. Show inline feedback / toasts upon completion or failure.
  4. Keep high-impact actions (e.g. End Session, Force Submit) behind explicit confirmation dialogs with loading states inside the confirmation modal.

---

## 2. Permission Matrix (Admin vs Expert)

| Capability | Admin Authority | Expert Authority (Own Quiz) | Expert Authority (Own Mock) | Expert (Other User's Session) |
|:---|:---:|:---:|:---:|:---:|
| **Access Control Room** | All Sessions | Own Quiz Only | Own Mock (Approved/Live only) | 403 Forbidden |
| **View Questions & Analytics** | All Sessions | Own Quiz Only | Own Mock Only | 403 Forbidden |
| **View Candidates** | Unrestricted IP & Device | Masked IP / Sanitized Device | Masked IP / Sanitized Device | 403 Forbidden |
| **Lock / Unlock Session** | Allowed | Allowed | Allowed (if Approved/Live) | 403 Forbidden |
| **Pause / Resume Session** | Allowed | Allowed | Allowed (if Approved/Live) | 403 Forbidden |
| **Extend Exam Time** | Allowed | Allowed | Allowed (if Approved/Live) | 403 Forbidden |
| **End Session** | Allowed | Allowed (with confirm) | Allowed (with confirm) | 403 Forbidden |
| **Broadcast Messages** | Global & Targeted | Own Quiz Participants Only | Own Mock Participants Only | 403 Forbidden |
| **Force Submit Candidate** | **Allowed** | **DENIED (Admin Only)** | **DENIED (Admin Only)** | 403 Forbidden |
| **Allow Reconnection** | Allowed | Allowed | Allowed (if Approved/Live) | 403 Forbidden |
| **Flag Question / Candidate** | Allowed | Allowed | Allowed | 403 Forbidden |
| **Report / Resolve Incident** | Platform-wide | Own Session Incidents Only | Own Session Incidents Only | 403 Forbidden |
| **System Health Diagnostics** | **Full Infra Diagnostics** | **DENIED (Infrastructure Protected)** | **DENIED (Infrastructure Protected)** | 403 Forbidden |
| **Mock Approval Workflow** | Approve / Reject | Submit for Review only | Submit for Review only | 403 Forbidden |

---

## 3. Files Inspected & Audit Trail

1. [`frontend/app/admin/layout.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/admin/layout.tsx): Inspected dashboard wrapper.
2. [`frontend/components/dashboard/layout/DashboardShell.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/layout/DashboardShell.tsx): Confirmed `DashboardHeader` inclusion.
3. [`frontend/components/dashboard/header/DashboardHeader.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/header/DashboardHeader.tsx): Identified search, theme, bell, and profile.
4. [`frontend/app/admin/mocks/[id]/control-room/page.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/admin/mocks/[id]/control-room/page.tsx): Identified redundant secondary header.
5. [`frontend/components/admin/mocks/control-room/ControlRoomHeader.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/mocks/control-room/ControlRoomHeader.tsx): Inspected session-specific header and actions.
6. [`backend/src/routes/admin.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin.routes.ts): Inspected Admin control room routes.
7. [`backend/src/routes/expert.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/expert.routes.ts): Verified absence of Expert control room routes.
8. [`backend/src/controllers/admin.controller.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin.controller.ts): Inspected Admin handlers.
9. [`backend/src/controllers/expert.controller.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/expert.controller.ts): Inspected Expert handlers.
10. [`backend/src/services/control-room.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/control-room.service.ts): Inspected data enrichment, actions, and health checks.
11. [`frontend/components/admin/mocks/control-room/tabs/OverviewTab.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/mocks/control-room/tabs/OverviewTab.tsx): Inspected fallback values and hardcoded SVG spline.
12. [`frontend/components/admin/mocks/control-room/tabs/LiveAnalyticsTab.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/mocks/control-room/tabs/LiveAnalyticsTab.tsx): Inspected fallback calculations.
13. [`frontend/components/admin/mocks/control-room/tabs/ActivityLogsTab.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/mocks/control-room/tabs/ActivityLogsTab.tsx): Inspected synthetic log injection.
14. [`frontend/components/admin/mocks/control-room/tabs/BroadcastTab.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/mocks/control-room/tabs/BroadcastTab.tsx): Inspected sample recipient and delivery numbers.
15. [`frontend/components/admin/mocks/control-room/tabs/SystemHealthTab.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/mocks/control-room/tabs/SystemHealthTab.tsx): Inspected hardcoded diagnostics.
16. [`frontend/components/admin/mocks/control-room/tabs/IncidentsTab.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/mocks/control-room/tabs/IncidentsTab.tsx): Inspected hardcoded incident mock array.
17. [`frontend/components/dashboard/shared/DashboardSkeletons.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/shared/DashboardSkeletons.tsx): Inspected existing skeleton primitives.

---

## 4. Planned Implementation Phases

1. **Phase 1: Backend Role-Aware Authorization & Expert Control Room API**
   - Add `/api/expert/mocks/:id/control-room` GET and POST routes in `expert.routes.ts`.
   - Implement `ExpertController.getControlRoom` and `ExpertController.postControlRoom` with session ownership check, Quiz vs Mock lifecycle validation, candidate IP masking, and infrastructure sanitization.
   - Enforce action-level rules (block Force-Submit for Experts with 403; block unapproved Mock operations).
   - Ensure Admin endpoints retain full platform supervision.
2. **Phase 2: Remove Duplicate Global Header & Polish Control Room Navigation**
   - Remove lines 205–257 in `frontend/app/admin/mocks/[id]/control-room/page.tsx`.
   - Position session breadcrumbs (`Admin > Live Session Analytics > [Title] > Control Room`) directly inside `ControlRoomHeader.tsx`.
   - Ensure no double padding or layout misalignment.
3. **Phase 3: Eliminate All Fake / Inconsistent Telemetry**
   - In `backend/src/services/control-room.service.ts`, measure genuine process uptime/memory and Supabase database latency.
   - Remove hardcoded fallbacks (`186`, `24`, `68%`, `44s`) in `OverviewTab.tsx`, `LiveAnalyticsTab.tsx`, `BroadcastTab.tsx`, `ActivityLogsTab.tsx`, `CandidateDetailsDrawer.tsx`, and `IncidentsTab.tsx`.
   - Render clean empty states and 0 values when data is empty.
   - Compute dynamic SVG spline paths based on actual participation data points.
4. **Phase 4: Platform-Wide Skeleton Loading System**
   - Create route-level `loading.tsx` for Admin, Expert, Student, Aspirant dashboards, and Control Room.
   - Enhance `DashboardSkeletons.tsx` with role-aware and section-specific skeletons matching exact layout geometry.
   - Add tab-level skeleton states inside Control Room so tab switching is seamless.
5. **Phase 5: Real Asynchronous Loading States on Action Buttons**
   - Add independent loading spinners and mutated labels (`Locking...`, `Pausing...`, `Extending...`, `Ending...`, `Transmitting...`) across Header, Drawers, Broadcast, and Incidents.
   - Disable duplicate clicks while requests are pending.
6. **Phase 6: Create Expert Control Room Frontend Route**
   - Add [`frontend/app/expert/mocks/[id]/control-room/page.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/expert/mocks/[id]/control-room/page.tsx) rendering inside `ExpertLayout`.
   - Update `frontend/app/expert/mocks/page.tsx` with a direct "Control Center" button for an Expert's own Quiz/Mock.
7. **Phase 7: Comprehensive Automated Testing & Verification**
   - Write new test suite `backend/src/tests/control-room-permissions-and-loading.test.ts` testing all 14 required authorization scenarios and action controls.
   - Verify TypeScript compilation and Next.js production build.
   - Produce final `CONTROL_ROOM_HEADER_PERMISSION_SKELETON_LOADING_IMPLEMENTATION_REPORT.md`.
