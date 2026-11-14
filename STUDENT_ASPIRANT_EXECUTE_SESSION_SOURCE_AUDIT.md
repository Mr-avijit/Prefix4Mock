# PREFIX4MOCK — STUDENT & ASPIRANT EXECUTE SESSION SYSTEM
# SOURCE AUDIT REPORT: STUDENT & ASPIRANT DISCOVERY & EXECUTION

**Document Version:** 1.0.0  
**Phase:** Source Audit & UX/Data Architecture Assessment  
**Mode:** STRICTLY AUDIT ONLY — ZERO CODE MODIFICATIONS  
**Date:** November 13, 2026  
**Auditor:** Antigravity AI Engineering Team  

---

## 1. Executive Summary

This source audit investigates the existing discovery, registration, and assessment execution architecture across both the **Student** (`student`) and **Aspirant** (`aspirant`) user roles in the Prefix4Mock platform.

### Core Findings:
1. **Fragmented Entry Points:** The Student Overview (`StudentDashboardClient.tsx`) and Aspirant Overview (`AspirantDashboardClient.tsx`) currently render an incomplete inline modal titled `"Execute Mock Assessment"` featuring only two hardcoded tabs: **Live Mock** and **Open Mock**. Quizzes and comprehensive session categories are completely absent from this primary entry point.
2. **Duplicated & Disconnected Components:** A separate dedicated page exists at `/student/mocks` and `/aspirant/mocks` powered by `MocksHubClient.tsx`, which contains rich session filtering (Mock vs Quiz vs Open Mock), 4-character Quiz Entry Key verification, pre-registration, and 409 conflict resumption. However, this functionality is currently disconnected from the Overview dashboard's primary `Execute Mock` button.
3. **Missing Next.js API Proxy Routes:** While the Express backend exposes complete endpoints for registration (`/api/student/mocks/:mockId/register`) and session details (`/api/student/mocks/:mockId/details`), the corresponding Next.js App Router folders on the frontend:
   - `frontend/app/api/student/mocks/[mockId]/register/`
   - `frontend/app/api/student/mocks/[mockId]/details/`
   are **empty directories with no `route.ts` file**. Consequently, any direct frontend registration requests fail with a Next.js `404 Not Found` error.
4. **Backend Role Parity:** Both `studentRouter` and `aspirantRouter` delegate to the unified `StudentController` in `backend/src/controllers/student.controller.ts`, which validates session visibility, role targeting (`target_role IN [userRole, 'all']`), and status (`status IN ['live', 'scheduled']`).

---

## 2. Comprehensive Inventory of "Execute Mock" Entry Points

A repository-wide search reveals every location where the legacy "Execute Mock" label and trigger exist:

| File Path | Line | Context | Current Behavior | Recommended Action |
|---|---|---|---|---|
| `frontend/components/dashboard/student/StudentDashboardClient.tsx` | 108 | Primary Overview Header CTA | Opens inline `showMockModal` (Live Mock / Open Mock only) | Rename to **Execute Session**, open unified `ExecuteSessionModal` |
| `frontend/components/dashboard/student/StudentDashboardClient.tsx` | 225 | Score Progression Chart Empty-State | Opens inline `showMockModal` | Rename to **Execute Session**, open unified `ExecuteSessionModal` |
| `frontend/components/dashboard/student/StudentDashboardClient.tsx` | 244 | Study Schedule Item click | Opens inline `showMockModal` | Open unified `ExecuteSessionModal` pre-filtered to selected session |
| `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx` | 202 | Overview Quick Action Pill | Opens inline `showMockModal` (Live Mock / Open Mock only) | Rename to **Execute Session**, open unified `ExecuteSessionModal` |
| `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx` | 319 | Primary Overview Header CTA | Opens inline `showMockModal` | Rename to **Execute Session**, open unified `ExecuteSessionModal` |
| `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx` | 358 | Performance Progression Empty-State | Opens inline `showMockModal` | Rename to **Execute Session**, open unified `ExecuteSessionModal` |
| `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx` | 368 | Study Schedule Item click | Opens inline `showMockModal` | Open unified `ExecuteSessionModal` pre-filtered to selected session |
| `frontend/components/dashboard/student/StudentPerformanceClient.tsx` | 517 | Performance Hub Action Button | Navigates to `/student/mocks` | Retain navigation or trigger modal depending on page context |
| `frontend/components/dashboard/student/StudentPerformanceClient.tsx` | 538 | Performance Empty-State CTA | Navigates to `/student/mocks` | Retain navigation or trigger modal |
| `frontend/components/dashboard/aspirant/AspirantPerformanceClient.tsx` | 494 | Aspirant Performance Action Button | Navigates to `/aspirant/mocks` | Retain navigation or trigger modal |
| `frontend/components/dashboard/aspirant/AspirantPerformanceClient.tsx` | 515 | Aspirant Performance Empty-State | Navigates to `/aspirant/mocks` | Retain navigation or trigger modal |
| `frontend/components/dashboard/leaderboard/LeaderboardClient.tsx` | 134, 217 | Leaderboard Action Header & CTA | Navigates to `/${role}/mocks` | Standardize label to "Explore Sessions" |

---

## 3. Analysis of the Current Inline Modal

In both `StudentDashboardClient.tsx` (Lines 268–414) and `AspirantDashboardClient.tsx` (Lines 378–524), the modal is implemented inline with local state.

### Structural Breakdown:
```tsx
{/* Current Inline Modal State in StudentDashboardClient.tsx */}
const [showMockModal, setShowMockModal] = useState(false);
const [mockModalTab, setMockModalTab] = useState<"live" | "open">("live");
const [mocks, setMocks] = useState<any[]>([]);
const [loadingMocks, setLoadingMocks] = useState(false);
const [startingSessionId, setStartingSessionId] = useState<string | null>(null);
const [startingStatusText, setStartingStatusText] = useState("Preparing secure session...");
const [startingOpenMock, setStartingOpenMock] = useState(false);
const [errorMsg, setErrorMsg] = useState<string | null>(null);
```

### Critical Limitations Identified:
1. **Hardcoded Two-Tab Limitation:**
   - Tab 1: `Live Mock` — fetches from `/api/student/mocks/available` without query parameters. Since `backend/src/controllers/student.controller.ts:418` defaults to `status IN ['live', 'scheduled']`, this tab displays both live and scheduled sessions mixed together, labeling everything with a generic mock badge.
   - Tab 2: `Open Mock` — renders a static informational card for the 6-step setup wizard, launching `/api/student/mocks/open/session`.
2. **Total Absence of Quizzes:**
   - Quizzes (`session_type === 'quiz'`) are completely invisible in this modal.
   - No UI exists for entering the mandatory 4-character Quiz Entry Key.
   - No display of physical venue information for offline/hybrid Quiz events.
3. **No Filtering or Search:**
   - Students cannot filter by subject, class, difficulty, or scheduled date.
   - No search bar exists to quickly find tests by code (`#WB-MOCK-01`) or title.
4. **Registration Gate Failure:**
   - If a mock requires registration prior to starting (`backend/src/controllers/student.controller.ts:684`), the inline modal immediately calls `/api/student/mocks/start` without registering first. The backend rejects with `403 Forbidden` (`Registration is required before starting this Mock session`).
   - The modal has no "Register" button or pre-registration status display.

---

## 4. Analysis of Dedicated Mocks Hub (`MocksHubClient.tsx`)

Located at `frontend/components/dashboard/student/mock/MocksHubClient.tsx`, this component represents the most advanced assessment interface in the codebase.

### Capabilities Currently Present:
1. **Category Toggling:**
   - State: `modalCategory: "mock" | "quiz" | "open"`
   - Sub-Filter: `statusFilter: "live" | "scheduled"`
2. **Quiz Entry Key Verification:**
   - Intercepts Quiz start actions and displays an entry key dialog (Lines 159–217).
   - Validates length (exactly 4 uppercase alphanumeric characters).
   - Submits `{ mockId, entryKey }` to `/api/student/mocks/start`.
   - Displays rate-limit feedback (`429 Too Many Requests` lockout or `403` with remaining attempts).
3. **Pre-Registration Flow:**
   - `handleRegister` invokes `/api/student/mocks/${mockId}/register`.
   - Auto-updates local button state from `Register Now` to `Registered` / `Start Mock`.
4. **Resumption of In-Flight Attempts (409 Conflict):**
   - Seamlessly captures `409 Conflict` from `/api/student/mocks/start` with `{ sessionId }` and navigates directly to `/${role}/dashboard/execute/${activeId}`.

### Architectural Gap:
`MocksHubClient.tsx` is only accessible when the user navigates directly to `/student/mocks` or `/aspirant/mocks`. The primary dashboard Overview button does NOT use this component or modal, creating an inconsistent user experience.

---

## 5. Role Parity & Comparison Matrix: Student vs. Aspirant

| Capability / Flow | Student Role (`student`) | Aspirant Role (`aspirant`) | Parity Status & Audit Notes |
|---|---|---|---|
| **Overview Dashboard** | `/student/dashboard` | `/aspirant/dashboard` | **Parity:** Both have identical header CTAs and empty-state triggers. |
| **Discovery Route** | `/api/student/mocks/available` | `/api/student/mocks/available` (via client) | **Parity:** Backend `StudentController.getAvailableMocks` checks `req.user.role`. |
| **Audience Isolation** | Sees `target_role IN ('student', 'all')` | Sees `target_role IN ('aspirant', 'all')` | **Verified:** Strict backend SQL filtering prevents cross-role leaks. |
| **Open Mock Wizard** | Supported (`/api/student/mocks/open/session`) | Supported (`/api/student/mocks/open/session`) | **Parity:** Wizard accommodates academic classes and competitive categories. |
| **Live Mock Execution** | Supported | Supported | **Parity:** Same execution engine (`MockExecuteClient.tsx`). |
| **Quiz Discovery** | Supported on `/student/mocks` | Supported on `/aspirant/mocks` | **Parity:** Both lack quiz access on Overview dashboard. |
| **Quiz Entry Key** | Supported via `QuizKeyService` | Supported via `QuizKeyService` | **Verified:** Rate-limited and validated equally. |
| **Execution URL** | `/student/dashboard/execute/[id]` | `/aspirant/dashboard/execute/[id]` | **Parity:** Role-prefixed routing preserved cleanly. |
| **Results & History** | `/student/dashboard/history` | `/aspirant/dashboard/history` | **Parity:** Uses canonical `test_results` and `test_answers`. |

---

## 6. Audit Conclusion & Recommendations

1. **Unify Modal Architecture:** Create a standalone, reusable `ExecuteSessionModal.tsx` in `frontend/components/dashboard/shared/modal/` or `frontend/components/dashboard/student/mock/`.
2. **Wire Up Both Dashboards:** Replace the legacy inline modal code in both `StudentDashboardClient.tsx` and `AspirantDashboardClient.tsx` with the unified modal component.
3. **Resolve Next.js Proxy Gaps:** Add missing `route.ts` handlers for:
   - `frontend/app/api/student/mocks/[mockId]/register/route.ts`
   - `frontend/app/api/student/mocks/[mockId]/details/route.ts`
4. **Preserve Existing Backend & Schema:** The existing PostgreSQL models (`mocks`, `session_registrations`, `test_sessions`, `quiz_entry_keys`) and Express controller methods are robust and fully functional. No database schema changes are required.

