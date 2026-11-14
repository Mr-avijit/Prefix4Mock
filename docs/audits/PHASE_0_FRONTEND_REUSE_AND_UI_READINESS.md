# PHASE 0: FRONTEND REUSE & UI READINESS
## Student & Aspirant Unified Session Modal Architectural Blueprint

### Document Status: Golden Architectural Blueprint (Strictly Audit Only)
**Repository:** Prefix4Mock  
**Target Roles:** Student, Aspirant  
**Files Audited:** `frontend/components/dashboard/student/mock/MocksHubClient.tsx`, `StudentDashboardClient.tsx`, `AspirantDashboardClient.tsx`, `frontend/components/admin/mocks/analytics/SessionTable.tsx`, `frontend/components/dashboard/student/mock/WizardView.tsx`

---

## 1. Audit of Current Dashboard Trigger Points

### 1.1 Student Dashboard Overview (`StudentDashboardClient.tsx`)
- **Header Action CTA (Line 108)**: Button currently labeled `"Execute Mock"`. Triggers `handleOpenMockModal`.
- **Empty State CTA (Line 225)**: Button labeled `"Execute Mock"` within `"No performance data yet"` card.
- **Inline Modal (Lines 268–414)**:
  - Narrow 2-tab dialog (`max-w-lg`).
  - Only features `"Live Mock"` and `"Open Mock"`.
  - Quizzes and scheduled sessions are completely absent.
  - Hardcoded to show `"No Live Mocks Available"` when zero live sessions exist.
- **Working Tree Defect Detected**: Lines 21 & 32 contain an uncommitted import for `@/components/dashboard/student/mock/ExecuteSessionModal`, while the actual file does not exist on disk.

### 1.2 Aspirant Dashboard Overview (`AspirantDashboardClient.tsx`)
- **Header Action CTA (Line 198)**: Button labeled `"Execute Mock"` with rocket icon. Triggers `handleOpenMockModal`.
- **Inline Modal (Lines 358–450)**:
  - Exact duplicate of Student's dual-tab inline modal (`showMockModal`).
  - Calls `fetch("/api/student/mocks/available")` on line 69.
  - Lacks Quiz discovery, scheduled sessions, and 4-character Entry Key verification.

---

## 2. Inventory of Existing Functionality in `MocksHubClient.tsx`

The dedicated hub component at `frontend/components/dashboard/student/mock/MocksHubClient.tsx` (675 lines) already contains the complete feature set required for the modal:

| Feature in MocksHubClient | Implementation Details | Ready for Direct Modal Reuse? |
|---|---|---|
| **Mock Discovery** | Fetches `/api/student/mocks/available`, categorizes by `mock_type = "mock"`. | **YES (100% reusable)** |
| **Quiz Discovery** | Filters by `mock_type = "quiz"`, exposes `quiz_venue`. | **YES (100% reusable)** |
| **Live & Scheduled Filtering** | Compares `status = "live"` vs `status = "scheduled"`. | **YES (100% reusable)** |
| **1-Click Pre-Registration** | `handleRegister(mockId)` calls `/api/student/mocks/${mockId}/register`. | **YES (100% reusable)** |
| **Quiz Key Input Dialog** | 4-character PIN input modal with auto-focus and uppercase conversion. | **YES (100% reusable)** |
| **Rate Limit Feedback** | Displays lockout countdown and remaining attempts on 429/403. | **YES (100% reusable)** |
| **409 Conflict Resume** | Redirects to `/${role}/dashboard/execute/${activeId}` on 409 status. | **YES (100% reusable)** |
| **Custom Practice Wizard** | Embeds `<WizardView />` for on-demand chapter selection. | **YES (100% reusable)** |
| **Search & Subject Filtering** | Instant client-side search by title, subject, and difficulty. | **YES (100% reusable)** |

> [!TIP]
> **Key Architectural Takeaway:**  
> We do NOT need to write new execution or discovery logic.  
> The new `ExecuteSessionModal.tsx` can adapt the tested, working logic from `MocksHubClient.tsx` into a modal format matching the Admin/Expert visual aesthetics.

---

## 3. Visual Design System Borrowed from Admin/Expert Analytics

The new `ExecuteSessionModal.tsx` must adopt the high-density, dark navy glass aesthetics from Admin Live Session Analytics ([SessionTable.tsx](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/analytics/SessionTable.tsx)):

### Visual Design Tokens:
1. **Modal Surface**:
   - `bg-[#0f172a]/95 backdrop-blur-xl border border-slate-800/80 shadow-2xl rounded-2xl`
   - Fixed height `max-h-[85vh]` with flex scroll container.
2. **Type Badges**:
   - **Mock**: `bg-blue-500/10 text-blue-400 border border-blue-500/20`
   - **Quiz**: `bg-purple-500/10 text-purple-400 border border-purple-500/20`
3. **Status Badges**:
   - **Live Now**: `bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5` + animated emerald pulse dot.
   - **Scheduled**: `bg-sky-500/10 text-sky-400 border border-sky-500/20`
   - **Registered**: `bg-emerald-950/40 text-emerald-300 border border-emerald-800/50` + Check icon.
4. **Action CTAs**:
   - **Join Live Mock**: Solid emerald button (`bg-emerald-600 hover:bg-emerald-500 text-white`).
   - **Pre-Register**: Blue outline button (`border border-blue-500/30 text-blue-400 hover:bg-blue-500/10`).
   - **Enter Quiz Key**: Solid purple button (`bg-purple-600 hover:bg-purple-500 text-white`).
   - **Resume Active**: Amber pulse button (`bg-amber-600 hover:bg-amber-500 text-white animate-pulse`).

---

## 4. Customized Practice (`WizardView.tsx`) Integration

- **File Path**: `frontend/components/dashboard/student/mock/WizardView.tsx` (535 lines)
- **Status**: Fully functional self-paced question generator.
- **Workflow**:
  1. Calls `GET /api/student/mocks/open/taxonomy` for class/subject/chapter hierarchy.
  2. Candidate selects question count (10, 20, 50, 100), time limit, and difficulty.
  3. Dispatches `POST /api/student/mocks/open/session` to create `test_sessions` with `mock_session_type = "open"`.
  4. Redirects to `/dashboard/execute/:sessionId`.
- **Modal Integration Plan**:
  - The 5th tab of `ExecuteSessionModal` (`"⚙ Customized"`) directly renders `<WizardView onComplete={...} role={userRole} />`, offering seamless embedded practice creation.

---

## 5. Exact Implementation File Change Inventory (For Subsequent Phases)

| Phase | File Path | Action | Description |
|---|---|---|---|
| **Phase 1** | `frontend/app/api/student/mocks/[mockId]/register/route.ts` | **Create** | Next.js API proxy for session pre-registration |
| **Phase 1** | `frontend/app/api/student/mocks/[mockId]/details/route.ts` | **Create** | Next.js API proxy for pre-exam metadata |
| **Phase 2** | `frontend/components/dashboard/student/mock/ExecuteSessionModal.tsx` | **Create** | 5-tab modal dialog combining discovery, key entry, and wizard |
| **Phase 3** | `frontend/components/dashboard/student/StudentDashboardClient.tsx` | **Modify** | Rename button to "Execute Session", remove lines 268-414, mount modal |
| **Phase 3** | `frontend/components/dashboard/aspirant/AspirantDashboardClient.tsx` | **Modify** | Rename button to "Execute Session", remove lines 358-450, mount modal |

