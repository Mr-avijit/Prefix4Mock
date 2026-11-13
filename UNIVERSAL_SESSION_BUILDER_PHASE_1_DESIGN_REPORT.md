# Phase 1 Design Report: Universal Session Builder UI Implementation

## 1. Overview & Strict Scope Confirmation
Phase 1 delivers a redesigned **Universal Session Builder** frontend UI at `/admin/mocks/create` (`?type=mock` and `?type=quiz`) modeled on the reference design, unifying the visual experience for both **Mock Session** (blue accent) and **Quiz Session** (purple accent) workflows inside the existing Admin Dashboard shell.

**Backend & Database Non-Modification Confirmation:**
- Zero backend controllers, services, routes, API proxies, Prisma schema definitions, or PostgreSQL tables were modified in this phase.
- No database writes, question reservations, PostgreSQL row locking, or publishing workflows are connected; all interactive state runs locally in isolated demonstration state (`demoData.ts`).
- Legacy builder components (`LiveMockBuilder.tsx`, `QuizSessionBuilder.tsx`, `ScheduleMockWizardModal.tsx`) and existing edit/expert routes (`/admin/mocks/[id]/edit`, `/expert/mocks/create`, `/expert/mocks/[id]/edit`) remain intact on disk and untouched.

---

## 2. Files Created & Modified

### Files Created
1. [`frontend/components/admin/mocks/universal-builder/demoData.ts`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/universal-builder/demoData.ts)
   - Isolated TypeScript interfaces (`SessionMode`, `BuilderStepId`, `UniversalQuestionItem`, `SessionConfigSummary`), default Mock vs Quiz configurations (`DEFAULT_CONFIG_BY_MODE`), filter presets (`DEMO_FILTER_OPTIONS`), 14 multi-subject/multi-language demonstration questions (`DEMO_QUESTION_BANK`), and 3 initial selected questions (`INITIAL_DEMO_SELECTED_QUESTIONS`).
2. [`frontend/components/admin/mocks/universal-builder/BuilderHeaderAndStepper.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/universal-builder/BuilderHeaderAndStepper.tsx)
   - Hero header bar featuring stacked-layer emblem, **Universal Session Builder** title + mode pill, Mock Session (blue) / Quiz Session (purple) visual toggle, and a 3-step horizontal progress indicator (`1. Configure Session` green completed state, `2. Add Questions` active highlighted state, `3. Schedule & Publish` muted neutral state).
3. [`frontend/components/admin/mocks/universal-builder/SessionConfigSidebar.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/universal-builder/SessionConfigSidebar.tsx)
   - Collapsible left-side **Session Configuration** panel with `Configured ✓` badge, 10 compact icon+divider summary rows (Session Type, Language, Target Audience, Subject, Class Level, Exam Category, Difficulty, Marks per Question, Negative Marks, Duration), desktop collapse/expand rail toggle, and bottom **Edit Configuration** action button.
4. [`frontend/components/admin/mocks/universal-builder/QuestionBankPanel.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/universal-builder/QuestionBankPanel.tsx)
   - Largest center **Add Questions to Session** workspace with dual mode tabs (**Question Bank (N)** and **Create Question** UI preview), search input, collapsible 5-filter toolbar (Subject, Class, Difficulty, Language, Question Type), active filter chips + `Clear All`, result counter, sort dropdown, 3-per-page compact Question Cards (checkbox, ID, type badge, difficulty pill, question text, A/B/C/D options highlighting correct answer, footer metadata, `Preview`, `+ Add` / `✓ Added`), and numbered pagination.
5. [`frontend/components/admin/mocks/universal-builder/SelectedQuestionsPanel.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/universal-builder/SelectedQuestionsPanel.tsx)
   - Dedicated right-side **Selected Questions** panel showing question count, live total marks, illustrative `Locked for this session` badge, numbered selection cards (sequence number, ID / `Manual` pill, type, difficulty, marks, lock indicator, `Preview` & `Remove` buttons, truncated statement), plus a separate **Question Locking Status** informational card detailing reservation lifecycle notes.
6. [`frontend/components/admin/mocks/universal-builder/PreviewModals.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/universal-builder/PreviewModals.tsx)
   - Keyboard-accessible (`Escape` closes) UI preview modals for **Question Preview**, **Edit Session Configuration (UI Preview)**, and **Session Visual Preview**.
7. [`frontend/components/admin/mocks/universal-builder/UniversalSessionBuilder.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/admin/mocks/universal-builder/UniversalSessionBuilder.tsx)
   - Main orchestrator combining the header/stepper, responsive 3-area workspace, mobile/tablet slide-over drawer & accordion controls, Phase 1 honest preview notice banner, and persistent bottom action bar (`UI Preview Mode • Draft not saved to database yet`, `Save as Draft`, `Preview Session`, `Previous`, `Next: Schedule & Publish`).

### Files Modified
- [`frontend/app/admin/mocks/create/page.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/app/admin/mocks/create/page.tsx)
  - Updated `/admin/mocks/create` (`?type=mock|quiz`) to render `<UniversalSessionBuilder initialSessionType={sessionType === 'quiz' ? 'quiz' : 'mock'} role="admin" />` inside the existing `DashboardShell` without duplicating sidebar or header chrome.

---

## 3. Existing Components & Infrastructure Reused
- **Global Shell & Chrome**: [`DashboardShell.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/dashboard/layout/DashboardShell.tsx), `DashboardSidebar`, `DashboardHeader`, [`Breadcrumb.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/dashboard/header/Breadcrumb.tsx), and [`MainContent.tsx`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/components/dashboard/layout/MainContent.tsx) preserved intact.
- **Design Tokens & Accessibility**: Built on Tailwind CSS v4 + existing theme variables in [`globals.css`](file:///c:/xampp/htdocs/Prefix4Mock/frontend/app/globals.css) (dark navy `#060A15` / `#0B1222` / `#0D1526` surfaces alongside full `light` theme utility classes and global `prefers-reduced-motion` support + `motion-reduce:transition-none`).
- **Icons**: `lucide-react` icons only (no new third-party dependencies added).

---

## 4. Verification Results

### TypeScript & Production Build (Run After Final Edit)
- `cd frontend; npx tsc --noEmit` — **PASSED** (`exit code 0`, 0 errors).
- `cd frontend; npm run build` (run outside sandbox so Next.js 16.4.3 Turbopack PostCSS worker processes can spawn on Windows) — **PASSED** (`exit code 0`, 121/121 routes compiled including `/admin/mocks/create`).

### Playwright Visual & Responsive Verification
- Script: [`verify-universal-builder-phase1.ts`](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/scratch/verify-universal-builder-phase1.ts) (run against `next start` on `http://localhost:3099` and isolated Express backend on `http://localhost:4099`)
- **Result**: **`15 PASSED, 0 FAILED`** (`exit code 0`), `0` browser console errors, `0` uncaught page errors, `0` unexpected HTTP `4xx/5xx` responses:
  - **1440 × 900 (Desktop)**: Three-column side-by-side layout confirmed (`Session Configuration` left, widest `Add Questions to Session` center, `Selected Questions` + `Question Locking Status` right); collapsing Configuration expands Center Question Bank horizontally; Mock vs Quiz visual switch updates header pill, active mode cards/buttons, and default config summary cleanly; Question Bank add/remove updates counts & marks cleanly; `Create Question` tab switches cleanly; `Save as Draft` displays honest Phase 1 UI preview notice; `0` horizontal overflow.
  - **1366 × 768 (Laptop)**: Three-column side-by-side layout balanced with `0` horizontal overflow.
  - **1280 × 720 (Laptop)**: Three-column layout with `0` horizontal overflow.
  - **1024 × 768 (Tablet)**: Left Configuration + Center Question Bank side-by-side; Selected Questions + Locking Status arranged cleanly side-by-side below with `0` horizontal overflow.
  - **768 × 1024 (Small Tablet)**: Clean vertical layout with `0` horizontal overflow.
  - **390 × 844 (Mobile)**: Collapsible `Session Config` & slide-over `Selected (3)` drawer buttons active, usable stacked question cards, persistent bottom controls, `0` horizontal overflow.

### Captured Verification Screenshots
- [1440x900-mock.png](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/scratch/universal-builder-phase1-screenshots/1440x900-mock.png)
- [1440x900-mock-collapsed.png](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/scratch/universal-builder-phase1-screenshots/1440x900-mock-collapsed.png)
- [1440x900-quiz.png](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/scratch/universal-builder-phase1-screenshots/1440x900-quiz.png)
- [1366x768-mock.png](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/scratch/universal-builder-phase1-screenshots/1366x768-mock.png)
- [1024x768-mock.png](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/scratch/universal-builder-phase1-screenshots/1024x768-mock.png)
- [390x844-mock.png](file:///C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31/scratch/universal-builder-phase1-screenshots/390x844-mock.png)

---

## 5. Known Phase 1 Limitations (Deferred to Phase 2)
- Question Bank cards, filter counts, Selected Questions, locking badges, Draft indicator, and Step 1 / Step 3 transitions operate strictly on local demonstration state (`demoData.ts`).
- Live Question Bank API queries, PostgreSQL row-level question locking/reservation, Expert vs Admin approval states, Session creation/editing persistence, and Schedule & Publish flows are intentionally deferred to **Phase 2**.

