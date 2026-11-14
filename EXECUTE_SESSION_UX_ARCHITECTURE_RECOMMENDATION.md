# EXECUTE SESSION UX ARCHITECTURE RECOMMENDATION
## Prefix4Mock — Student & Aspirant Unified Session Modal Specification

### Document Status: Golden UX Specification (Strictly Audit Only — No Code Modified)
**Target Roles:** Student, Aspirant  
**Reference Components:** `frontend/components/dashboard/student/StudentDashboardClient.tsx`, `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx`, `frontend/components/dashboard/student/mock/MocksHubClient.tsx`, `frontend/components/dashboard/student/mock/WizardView.tsx`

---

## 1. Executive Summary & Problem Statement

### The Current Flaw
In the current Student and Aspirant Overview screens:
1. The top CTA is titled **"Execute Mock"** (with rocket icon), which misleadingly implies only Mock tests can be executed.
2. Clicking it opens a narrow dialog with only two hardcoded tabs: **"Live Mock"** and **"Open Mock"**.
3. **Quizzes are completely absent** from this modal, despite Quizzes being a core 1st-class citizen in Prefix4Mock.
4. If no mock is live at that second, the student is presented with a dead-end empty state ("No Live Mocks Available") with zero awareness of upcoming scheduled sessions, registered sessions, or available practice materials.
5. In parallel, a rich, full-featured discovery experience exists at `/student/mocks` (`MocksHubClient.tsx`), which supports Mock tests, Quizzes, 4-character Entry Key verification, pre-registration, search, and subject filtering. However, the Overview modal remains completely disconnected from it.

### The Unified Solution
Transform the legacy "Execute Mock" button into a unified **"Execute Session"** launcher that opens a state-of-the-art **Execute Session Modal**. This modal will serve as a fast-access command portal for all assessable items (Mock, Quiz, Live, Scheduled, and Customized Practice) while allowing candidates to jump directly into the full dedicated hub when deep exploration or history analysis is needed.

---

## 2. Container Evaluation: Modal vs Drawer vs Dedicated Page

| Dimension | Option A: Centered Modal (Recommended) | Option B: Slide-Over Drawer | Option C: Redirect to Hub Page |
|---|---|---|---|
| **User Mental Model** | "Quick launcher / execution portal" without losing dashboard context. | "Side inspector" — awkward for multi-card discovery grids. | Navigates away from dashboard; loses current context. |
| **Information Density** | High (max-w-4xl / 920px width fits 2-column cards or structured rows). | Medium (narrow width 480–600px causes severe card cramming). | Maximum (full viewport width). |
| **Mobile Adaptability** | Excellent: Becomes full-screen overlay (`inset-0`) on viewport `< 768px`. | Good, but takes over entire screen anyway. | Good. |
| **Action Speed** | Instant execution: 1 click to open, 1 click to register or join. | Instant, but horizontal space restricts metadata badges. | Slower: triggers full page navigation and router transition. |
| **Architectural Verdict** | **ADOPT (Recommended)**: Centered responsive dialog with max-w-4xl, fixed viewport height (85vh), and sticky tab header. | REJECT | RETAIN as secondary link ("Browse All in Session Hub →"). |

---

## 3. Information Architecture & Navigation

The proposed `ExecuteSessionModal` provides 5 primary navigation tabs, cleanly separating assessment types and operational lifecycles:

```
┌─────────────────────────────────────────────────────────────────────────────────────────────┐
│  Execute Assessment Session                                                             ✕   │
│  Launch live exams, join in-venue quizzes, or configure customized practice sessions.       │
├─────────────────────────────────────────────────────────────────────────────────────────────┤
│  [ All Sessions (14) ]  [ 🔴 Live Now (2) ]  [ Mock Tests (8) ]  [ ⚡ Quizzes (4) ]  [ ⚙ Customized ]│
├─────────────────────────────────────────────────────────────────────────────────────────────┤
│  🔍 Search by title, subject...     [ Subject: All ▾ ]  [ Level: All ▾ ]  [ Sort: Starts Soon ▾ ]│
├─────────────────────────────────────────────────────────────────────────────────────────────┤
│  SESSION CARDS / LIST VIEW (Scrollable 55vh)                                                │
│  ┌───────────────────────────────────────────────────────────────────────────────────────┐  │
│  │ 🔴 LIVE NOW  •  MOCK TEST                                    25 Qs  •  60 Mins  •  100 Pts │  │
│  │ WBCS Prelims 2026 Full Length Mock 04                         Starts 10:00 AM • Closes 12:00 │  │
│  │ Subject: General Studies  •  Negative: -0.33  •  Registered: 342 Candidates           │  │
│  │ [✓ Registered]                                                    [ 🚀 Join Exam Now ] │  │
│  └───────────────────────────────────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────────────────────────────────┐  │
│  │ ⚡ QUIZ SESSION  •  IN-VENUE                                   15 Qs  •  20 Mins  •  30 Pts  │  │
│  │ Bengali Grammar & Vocabulary Sprint                           Venue: Dhaka City College   │  │
│  │ Requires 4-Char Entry Key from Instructor  •  Negative: None                             │  │
│  │                                                                   [ 🔑 Enter Quiz Key ] │  │
│  └───────────────────────────────────────────────────────────────────────────────────────┘  │
├─────────────────────────────────────────────────────────────────────────────────────────────┤
│  Showing 2 of 2 Live Sessions                          [ View Complete Sessions Hub → ] [ Close ]│
└─────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Tab Architecture Definitions:
1. **All Sessions**: Aggregated list of all published sessions (`live` + `scheduled`) eligible for the candidate's audience (`student` or `aspirant`), sorted by `start_time ASC`.
2. **🔴 Live Now**: High-priority real-time filter showing only sessions with `status = "live"` (or current time between `start_time` and `end_time`). Features an animated emerald/crimson pulse badge.
3. **Mock Tests**: Filter showing only `mock_type = "mock"`.
4. **⚡ Quizzes**: Filter showing only `mock_type = "quiz"`. Prominently highlights physical venue (`quiz_venue`) and key requirement.
5. **⚙ Customized Practice**: Embedded entry point to the 6-step dynamic Question Wizard (`WizardView.tsx`), allowing students to configure on-demand chapter-wise self-practice.

---

## 4. Session Card Visual Specification (Dark Navy Glass)

To maintain pixel-level consistency with the Admin/Expert Live Session Analytics screens:

### Card Container:
- **Background**: `bg-[#0f172a]/80 backdrop-blur-md`
- **Border**: `border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200`
- **Corner Radius**: `rounded-2xl`
- **Padding**: `p-5`
- **Shadow**: `shadow-lg shadow-black/20`

### Badge Accents:
- **Mock Session**: Blue theme (`bg-blue-500/10 text-blue-400 border border-blue-500/20`)
- **Quiz Session**: Purple theme (`bg-purple-500/10 text-purple-400 border border-purple-500/20`)
- **Live Status**: Emerald pulse (`bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5` with `<span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />`)
- **Scheduled Status**: Slate/Sky badge (`bg-sky-500/10 text-sky-400 border border-sky-500/20`)
- **Registered Status**: Green checkmark (`bg-emerald-950/40 text-emerald-300 border border-emerald-800/50`)

### Card Content Grid:
- **Header**: Type Badge + Live/Schedule Badge (left) | Quick Metrics: Questions, Duration, Total Marks (right).
- **Body**: Title (font-semibold text-slate-100 text-lg), Subject & Target Class chips, Venue details (for Quiz).
- **Footer**: Left: Registration status (`Registered` with checkmark or `Registration open until [date]`). Right: Authoritative CTA button.

---

## 5. In-Modal Execution Workflows

### Flow A: 1-Click Mock Pre-Registration
1. User clicks **"Pre-Register"** on an upcoming scheduled mock.
2. In-card state transitions to spinner (`Loader2 className="animate-spin"`).
3. Dispatches `POST /api/student/mocks/:mockId/register`.
4. Response returns `200 OK` + `{ registered: true }`.
5. Card dynamically morphs to show `✓ Registered` badge and disabled countdown button `"Starts in X hrs"`.
6. Dispatches toast notification: `"Successfully registered for [Mock Title]"`.

### Flow B: 4-Character Quiz Entry Key Verification
1. User clicks **"Enter Quiz Key"** on a Live Quiz card.
2. An inline, micro-interactive PIN verification dialog unfolds:
   - Displays 4 discrete alphanumeric input boxes with auto-focus and auto-advance.
   - Restricts input to uppercase alphanumeric characters (`A-Z, 0-9`).
   - Includes real-time attempt indicator: `"Attempt 1 of 5"`.
3. Candidate enters PIN -> dispatches `POST /api/student/mocks/:mockId/verify-key`.
4. **On Success**: Shows green checkmark animation -> auto-redirects to `/student/mock/:mockId/execute`.
5. **On Error**: Boxes flash red with shake animation; displays clear message: `"Invalid Entry Key. 4 attempts remaining."`

### Flow C: Active Attempt Resume
1. If candidate has an existing active attempt (`test_sessions.status = "in_progress"`), the card CTA automatically renders as **"Resume Attempt"** (Amber pulse).
2. Clicking it routes directly to `/student/mock/:mockId/execute?sessionId=...` without re-verifying key or re-registering.

### Flow D: Customized Practice Wizard Integration
1. Selecting the **"Customized"** tab displays the interactive practice generator:
   - Step 1: Subject Selection (Physics, Chemistry, Math, Bengali, etc.)
   - Step 2: Chapter / Module checkboxes
   - Step 3: Question count slider (10, 20, 50, 100)
   - Step 4: Time limit & Difficulty selection
2. Clicking **"Start Practice Session"** calls `POST /api/student/practice/create` and launches into the exam environment.

---

## 6. Complete Entry Point Inventory Across Student & Aspirant Dashboards

| # | Screen Location | File Path | Existing Component / Label | Recommended Modification |
|---|-----------------|-----------|----------------------------|--------------------------|
| **1** | Student Dashboard Overview Header | `StudentDashboardClient.tsx:244` | `<Button>Execute Mock</Button>` (Rocket icon) | Rename to **"Execute Session"**; wire onClick to open `ExecuteSessionModal`. |
| **2** | Aspirant Dashboard Overview Header | `AspirantDashboardClient.tsx:354` | `<Button>Execute Mock</Button>` (Rocket icon) | Rename to **"Execute Session"**; wire onClick to open `ExecuteSessionModal`. |
| **3** | Student Empty-State Banner (No Recent Mocks) | `StudentDashboardClient.tsx:512` | `<Button>Start Mock Assessment</Button>` | Wire to open `ExecuteSessionModal` on "All Sessions" tab. |
| **4** | Aspirant Empty-State Banner | `AspirantDashboardClient.tsx:620` | `<Button>Take a Mock</Button>` | Wire to open `ExecuteSessionModal` on "All Sessions" tab. |
| **5** | Student Live Banner CTA | `StudentDashboardClient.tsx:210` | `<Button>Join Live Session</Button>` | Wire to open `ExecuteSessionModal` pre-filtered to "Live Now" tab. |
| **6** | Sidebar Navigation | `Sidebar.tsx` | `"Mock Tests"` link | Keep as direct navigation to `/student/mocks` (full hub). |

---

## 7. Responsive & Accessibility Specifications

- **Mobile Viewports (< 768px)**:
  - The modal expands to `fixed inset-0 w-full h-full rounded-none` with sticky header and footer.
  - Tab navigation switches to a horizontal swipeable pill bar (`overflow-x-auto no-scrollbar`).
  - Search and filter chips stack vertically.
  - Card metadata displays in a compact 2-column key-value grid.
- **Keyboard Navigation**:
  - `Escape` key closes modal.
  - `Tab` / `Shift+Tab` cycles through controls.
  - Focus is trapped within modal while open (`aria-modal="true"`).
- **ARIA Annotations**:
  - `role="dialog"`, `aria-labelledby="execute-session-title"`, `aria-describedby="execute-session-desc"`.

