# EXECUTE SESSION PHASED IMPLEMENTATION PLAN
## Prefix4Mock — Student & Aspirant Unified Session Modal

### Document Status: Golden Implementation Roadmap (Strictly Audit Only — No Code Modified)
**Target Roles:** Student, Aspirant  
**Target Dependencies:** Next.js 16, React, Express, Prisma 6, Supabase PostgreSQL

---

## 1. Overview & Implementation Principles

This phased plan outlines the precise engineering steps required to transition from the legacy, two-tab "Execute Mock" modal to the unified, five-category **"Execute Session"** architecture across both Student and Aspirant dashboards.

### Mandatory Ground Rules:
1. **Zero Database Migrations Required**: Reuses canonical `public.mocks`, `session_registrations`, `test_sessions`, `test_answers`, and `quiz_entry_keys`.
2. **Reuses Existing Backend Express Endpoints**: No duplicate controllers or business services.
3. **Role Parity with Strict Isolation**: Single shared modal component parameterized by `userRole` (`student` or `aspirant`).
4. **Non-Breaking Incremental Delivery**: Each phase is independently testable without regressions.

---

## 2. Phased Execution Roadmap

```mermaid
flowchart TD
    P1[Phase 1: Next.js Proxy Route Completion] --> P2[Phase 2: Build Unified ExecuteSessionModal]
    P2 --> P3[Phase 3: Dashboard Overview Integration]
    P3 --> P4[Phase 4: In-Modal Execution Flows & Key Verification]
    P4 --> P5[Phase 5: End-to-End Verification & Automated Testing]
```

---

### Phase 1: Next.js API Proxy Route Completion
**Objective**: Fix the missing Next.js proxy route handlers so client fetch requests resolve cleanly to the Express backend.

- **Tasks**:
  1. Create `frontend/app/api/student/mocks/[mockId]/register/route.ts`:
     - Method: `POST`
     - Behavior: Forward request with `Authorization: Bearer <token>` to Express `POST /api/student/mocks/:mockId/register`.
  2. Create `frontend/app/api/student/mocks/[mockId]/details/route.ts`:
     - Method: `GET`
     - Behavior: Forward request with `Authorization: Bearer <token>` to Express `GET /api/student/mocks/:mockId/details`.
  3. Ensure identical proxy route parity under `frontend/app/api/aspirant/mocks/...` if routed role-specifically.
- **Verification**: `curl` or automated test verifies 200 OK / 401 Unauthorized instead of 404 Not Found.

---

### Phase 2: Component Architecture — `ExecuteSessionModal.tsx`
**Objective**: Build the state-of-the-art unified session discovery dialog conforming to the Admin/Expert visual design language.

- **Target File**: `frontend/components/dashboard/student/mock/ExecuteSessionModal.tsx`
- **Features & Tabs**:
  1. **Header**: "Execute Assessment Session" with subtext and close button.
  2. **Top Navigation Tabs**:
     - `All Sessions` (Aggregated count)
     - `🔴 Live Now` (Live pulsator badge)
     - `Mock Tests` (Blue theme)
     - `⚡ Quizzes` (Purple theme)
     - `⚙ Customized Practice` (Emerald theme)
  3. **Filter & Search Bar**: Real-time search, subject dropdown, difficulty filter.
  4. **Session Card Component**:
     - Status badges: `LIVE`, `SCHEDULED`, `REGISTERED`.
     - Metadata chips: Questions, Duration, Marks, Negative Marks, Quiz Venue.
     - Dynamic Action CTA: "Join Exam", "Pre-Register", "Enter Quiz Key", "Resume Attempt".
  5. **Customized Practice Tab**: Embed existing `WizardView.tsx` for 6-step dynamic chapter/question generation.
  6. **Empty & Loading States**: Skeleton loaders during fetch; role-appropriate empty illustrations.
- **Visual Design**: Dark navy glass (`bg-[#0f172a]/95`), `border-slate-800`, subtle gradients, accessible focus rings.

---

### Phase 3: Dashboard Overview Integration & Legacy Cleanup
**Objective**: Replace the legacy inline modal across both Student and Aspirant dashboards with the unified component.

- **Target Files**:
  - `frontend/components/dashboard/student/StudentDashboardClient.tsx`
  - `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx`
- **Modifications**:
  1. **Rename Header CTA**: Change button text from `"Execute Mock"` to `"Execute Session"`. Retain rocket icon.
  2. **Wire Empty State CTAs**: Point `"Start Mock Assessment"` and `"Take a Mock"` to open `ExecuteSessionModal` on the `"All Sessions"` tab.
  3. **Wire Live Banner CTAs**: Point `"Join Live Session"` to open `ExecuteSessionModal` on the `"Live Now"` tab.
  4. **Delete Obsolete Inline Modal Code**:
     - Remove lines 268–414 in `StudentDashboardClient.tsx`.
     - Remove lines 378–524 in `AspirantDashboardClient.tsx`.
     - Replace with `<ExecuteSessionModal isOpen={isExecuteModalOpen} onClose={() => setIsExecuteModalOpen(false)} userRole={userRole} />`.

---

### Phase 4: In-Modal Execution Flows & Quiz Key Dialog
**Objective**: Provide seamless in-modal micro-interactions without redirecting unless the exam is actually launching.

- **Features**:
  1. **1-Click Pre-Registration**:
     - Dispatches `POST /api/student/mocks/:mockId/register`.
     - Optimistically updates card state to `✓ Registered`.
     - Displays success toast notification.
  2. **4-Character Quiz Entry Key Verification**:
     - Clicking "Enter Quiz Key" unfolds the PIN input UI.
     - 4 discrete uppercase alphanumeric boxes with auto-focus.
     - Submits to `POST /api/student/mocks/:mockId/verify-key`.
     - Handles 5-attempt rate-limiting and 429 lockout errors gracefully.
  3. **Resume Active Attempt**:
     - Handles `409 Conflict` by presenting direct "Resume Exam" action.
  4. **Session Launch**:
     - On start, redirects candidate directly to `/student/mock/:mockId/execute` or `/aspirant/mock/:mockId/execute`.

---

### Phase 5: End-to-End Verification & Automated Testing
**Objective**: Validate full security, accessibility, performance, and role-isolation guarantees.

- **Test Suite Scenarios**:
  1. Discovery returns both `mock` and `quiz` sessions for `target_role = 'student'`.
  2. Aspirant-only sessions are completely invisible to Student.
  3. Next.js proxy endpoints return 200 OK.
  4. 1-click registration succeeds idempotently.
  5. 4-character Quiz Entry Key verification succeeds and auto-starts session.
  6. Rate limiting locks out after 5 invalid Quiz key attempts.
  7. Active attempts trigger 409 Conflict and present Resume action.
  8. Responsive testing on Desktop (1920x1080), Tablet (768x1024), and Mobile (375x812).

---

## 3. File Change & Inventory Matrix

| File Path | Type | Action | Description |
|---|---|---|---|
| `frontend/app/api/student/mocks/[mockId]/register/route.ts` | Backend Proxy | Create | Next.js API route proxying `POST /api/student/mocks/:id/register` |
| `frontend/app/api/student/mocks/[mockId]/details/route.ts` | Backend Proxy | Create | Next.js API route proxying `GET /api/student/mocks/:id/details` |
| `frontend/components/dashboard/student/mock/ExecuteSessionModal.tsx` | UI Component | Create | Unified Execute Session dialog with 5 tabs, filters, and cards |
| `frontend/components/dashboard/student/StudentDashboardClient.tsx` | UI Page | Modify | Rename CTA to "Execute Session", replace inline modal |
| `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx` | UI Page | Modify | Rename CTA to "Execute Session", replace inline modal |
| `backend/src/tests/execute-session-audit.test.ts` | Test Suite | Create | Automated regression suite verifying API proxy and discovery rules |

---

## 4. Verification Checkpoints & Success Criteria

1. **Discovery Parity**: Candidate sees all eligible Mock tests and Quizzes with accurate live counters.
2. **Key Security**: Quizzes cannot be started without a valid 4-character Entry Key.
3. **No Phantom Endpoints**: All frontend fetches hit existing, tested Express endpoints.
4. **Pixel Perfection**: UI strictly conforms to Prefix4Mock dark navy glass styling, matching Admin/Expert Live Session Analytics.
5. **Zero Test Regressions**: All 45 existing Phase 4 and Phase 5 automated tests continue to pass with 0 failures.

