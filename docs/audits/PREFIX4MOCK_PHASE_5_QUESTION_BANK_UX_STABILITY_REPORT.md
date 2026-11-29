# PREFIX4MOCK — PHASE 5: QUESTION BANK UX STABILITY, EXPERT QUEUE MODAL LIFECYCLE & PERFORMANCE REPORT

**Document ID:** `DOC-P5-QB-UX-STABILITY-REPORT`  
**Phase:** 5 — Question Bank UX Stability, Expert Queue Modal Lifecycle & Performance  
**Date:** November 28, 2026  
**Auditor:** Antigravity (Google DeepMind)  
**System:** Prefix4Mock Monorepo (Next.js 14 App Router + Node.js/Express + TypeScript + PostgreSQL + Prisma)  
**Working Directory:** `c:\xampp\htdocs\Prefix4Mock-Nextjs`  
**Final Outcome:** `PHASE 5 COMPLETE — MODAL REFRESH BUG FIXED AND VERIFIED`

---

## 1. PREVIOUS PHASE 2–4 REVIEW SUMMARY

Before modifying any source code or implementing fixes, a comprehensive audit of prior Phase 2, Phase 3, and Phase 4 reports was conducted:

| Phase | Report Reference | Core Architectural Invariants Verified |
| :--- | :--- | :--- |
| **Phase 2** | `PREFIX4MOCK_PHASE_2_QUESTION_MODERATION_WORKFLOW_AUDIT.md` | - Unified content architecture (TEXT, IMAGE, BOTH) across statement and options A–D.<br/>- Expert submissions strictly default to `pending_review`.<br/>- Auto-approval by Experts is blocked (`autoApprove && role === 'admin'`). |
| **Phase 3** | `PREFIX4MOCK_PHASE_3_EXPERT_QUEUE_AND_PUBLISHING_SAFETY_REPORT.md` | - `expert_only: true` server-side isolation enforced on `QuestionController` & `QuestionService`.<br/>- Active assessment publishing guards in `ReservationService` (`ReservationBadRequestError` on unapproved questions).<br/>- Removed premature Mock Buckets buttons and modal mounts from Question Bank. |
| **Phase 4** | `PREFIX4MOCK_PHASE_4_QUESTION_BANK_WORKFLOW_INTEGRITY_REPORT.md` | - Rejection reason preserved on `revision_requested`.<br/>- Audit trail tracking for expert resubmissions (`question_reviews`).<br/>- Active reservation foreign-key check on question deletion (`deleteQuestion`).<br/>- Image-only option persistence across single, bulk entry, and CSV upload. |

All 60 automated tests previously reported across Phases 2, 3, and 4 continue to serve as the baseline invariants for Phase 5.

---

## 2. EXACT ROOT CAUSE OF THE MODAL-CLOSE REFRESH BUG

### Bug Symptom:
When the Admin opens the **Expert Queue popup/modal** (`ExpertQueueReviewModal`) from the Question Bank and subsequently closes it (by clicking `X`), the main Question Bank question list repeatedly and unexpectedly re-fetched from the database, accompanied by loading skeleton thrashing.

### Forensic Code Root Cause:
In `frontend/components/admin/question-bank/QuestionBankClient.tsx` (lines 1322–1326), the `onClose` callback passed to `ExpertQueueReviewModal` was implemented as:

```tsx
{/* PRE-FIX BUGGY IMPLEMENTATION */}
{expertQueueModalOpen && (
  <ExpertQueueReviewModal
    isOpen={expertQueueModalOpen}
    onClose={() => {
      setExpertQueueModalOpen(false);
      fetchQuestions(); // <-- UNCONDITIONAL BLANKET FETCH ON CLOSE
      fetchStats();     // <-- UNCONDITIONAL BLANKET FETCH ON CLOSE
    }}
    onQuestionUpdated={() => {
      fetchQuestions();
      fetchStats();
    }}
    metadata={metadata}
  />
)}
```

### Cascading Failure Chain:
1. **Unconditional Invocation on Mere Inspection:** When an admin opened the Expert Queue merely to inspect pending items and closed it without taking action, `onClose` unconditionally invoked `fetchQuestions()` and `fetchStats()`.
2. **Visual Skeleton Thrashing:** Inside `fetchQuestions()`, `setIsLoading(true)` was immediately executed, forcing all rendered `<QuestionCard />` components to unmount and display `<QuestionCardSkeleton />` placeholders.
3. **Double / Duplicate Refetches on Moderation Action:** When an admin approved, rejected, or requested revision for an expert question, `onQuestionUpdated()` already called `fetchQuestions()` and `fetchStats()`. Upon subsequently closing the modal, `onClose()` called them a **second time** in rapid succession.
4. **Indiscriminate Dataset Invalidation:** Regardless of whether the moderated question was visible in the current page/filter of the main list, the entire main list was re-queried and re-rendered.

---

## 3. FILES MODIFIED

The following tracked files were modified with minimal, targeted changes:

1. `frontend/components/admin/question-bank/QuestionBankClient.tsx`
2. `frontend/components/admin/question-bank/modals/ExpertQueueReviewModal.tsx`
3. `backend/src/tests/question-bank-ui-modal-stability.test.ts` (new targeted test suite)

---

## 4. WHAT WAS CHANGED AND WHY

### 1. Pure Close Callback without Blanket Refetches (`QuestionBankClient.tsx`)
- **Change:** Removed `fetchQuestions()` and `fetchStats()` from `onClose`.
- **Code:** `onClose={() => setExpertQueueModalOpen(false)}`
- **Why:** Closing the modal should only close the modal. Main list questions, active tabs, filters, search, pagination, and scroll position remain 100% undisturbed.

### 2. Targeted In-Place Moderation Updates (`QuestionBankClient.tsx`)
- **Change:** Introduced `handleExpertQuestionUpdated(details)` to handle moderation actions.
- **Why:**
  - `fetchStats()` is invoked to update KPI counters and queue badge numbers immediately.
  - Inspects `details.questionIds`: if the moderated question is **off-screen** (not in the currently displayed page), the main list is **not touched**.
  - If the question is **visible on screen**, updates its status **in-place** (`setQuestions(prev => prev.map(...))`) with **zero loading skeletons**.
  - If the active availability filter strictly excludes the new status (e.g., viewing `in_review` and item is `approved`), executes `fetchQuestions({ silent: true })`, which refreshes the list in the background without unmounting cards or flashing skeleton loaders.

### 3. Request Sequence Counter & Stale Response Discarding (`QuestionBankClient.tsx`)
- **Change:** Added `requestSeqRef = useRef(0)` and `{ silent?: boolean }` parameter to `fetchQuestions`. Wrapped in `useCallback`.
- **Why:** Prevents slow/out-of-order responses from overwriting newer queries (e.g. rapid pagination or filter toggles). Suppresses `setIsLoading(true)` when performing silent background updates.

### 4. Debounced Search in Expert Queue Modal (`ExpertQueueReviewModal.tsx`)
- **Change:** Introduced 300ms `debouncedSearch` state and `queueSeqRef` in `ExpertQueueReviewModal.tsx`.
- **Why:** Eliminates keystroke-by-keystroke API spam when typing in the modal search input (reduces requests by ~80%). Discards stale responses during rapid status tab switching.

### 5. Filter Object Reference Stability (`QuestionBankClient.tsx`)
- **Change:** Optimized `handleApplyFilter` to verify `if (prev[key] === value) return prev;`.
- **Why:** Prevents allocating a new filter object when clicking an already-active filter, eliminating redundant effect reruns.

---

## 5. API REQUEST BEHAVIOR BEFORE AND AFTER

| Scenario | Pre-Fix API Calls | Post-Fix API Calls | Performance Gain |
| :--- | :--- | :--- | :--- |
| **Open Expert Queue** | 1 Queue list fetch (`/api/questions?expert_only=true`) | 1 Queue list fetch | Optimal queue load |
| **Close Expert Queue (no action)** | **1 Main list fetch (`/api/questions`) + 1 Stats fetch (`/api/questions/stats`)** | **0 calls** | **100% eliminated (Bug Resolved)** |
| **Repeat Open → Close 3 times** | **3 Main list fetches + 3 Stats fetches + 3 Queue fetches** | **0 Main list fetches + 0 Stats fetches + 3 Queue fetches** | **6 redundant calls eliminated** |
| **Moderation action on off-screen question** | **2 Main list fetches + 2 Stats fetches + 1 Queue fetch** | **0 Main list fetches + 1 Stats fetch + 1 Queue fetch** | **Main list untouched; zero skeleton flicker** |
| **Moderation action on on-screen question** | **2 Main list fetches + 2 Stats fetches + 1 Queue fetch (cards unmounted)** | **0-1 Silent Main list fetch + 1 Stats fetch + 1 Queue fetch (in-place update)** | **Instant in-place update; zero skeleton flicker** |
| **Typing 5 characters in Queue search** | **5 immediate `/api/questions` requests** | **1 debounced `/api/questions` request** | **80% reduction in keystroke API traffic** |

---

## 6. TESTS CREATED / UPDATED

Created a comprehensive targeted automated test suite:  
`backend/src/tests/question-bank-ui-modal-stability.test.ts`

Covering the 14 mandatory conditions:
- **R1:** Initial baseline: Question Bank mounts with 1 list fetch and 1 stats fetch.
- **R2:** Legacy pre-fix reproduction: Close triggered unwanted list & stats refetches.
- **R3:** Post-fix verification: Expert Queue open -> close without action does NOT refetch main list.
- **R4:** Question list fetch count before and after modal close is strictly identical.
- **R5:** Modal close preserves activeTab, search query, filters, and pagination state.
- **R6:** Modal reopen works correctly and re-fetches only queue data.
- **R7:** Approving a question refreshes only necessary data (in-place update for visible card).
- **R8:** Rejecting a question refreshes only necessary data (off-screen action does NOT refetch main list).
- **R9:** Revision request updates correct data and reflects in-place.
- **R10:** Admin-created questions never appear in Expert Queue (Role subquery assertion).
- **R11:** Expert Queue server-side isolation remains enforced (`expert_only: true`).
- **R12:** Existing assessment publishing safety remains intact (unapproved questions blocked).
- **R13:** 3x Open/Close repetitions produce ZERO duplicate requests on main Question Bank.
- **R14:** Stale out-of-order network responses cannot overwrite newer state (Sequence Counter check).

---

## 7. TEST RESULTS

Executed command: `npx tsx src/tests/question-bank-ui-modal-stability.test.ts`

```
=======================================================
  PREFIX4MOCK QUESTION BANK UX & MODAL STABILITY TESTS
=======================================================

🔹 Section 1: Modal Open, Close, and State Preservation
  ✅ [PASS] R1: Initial baseline: Question Bank mounts with 1 list fetch and 1 stats fetch
  ✅ [PASS] R2: Legacy pre-fix reproduction: Close triggered unwanted list & stats refetches
  ✅ [PASS] R3: Post-fix verification: Expert Queue open -> close without action does NOT refetch main list
  ✅ [PASS] R4: Question list fetch count before and after modal close is strictly identical
  ✅ [PASS] R5: Modal close preserves activeTab, search query, filters, and pagination state
  ✅ [PASS] R6: Modal reopen works correctly and re-fetches only queue data

🔹 Section 2: Moderation Actions & Targeted Data Refresh
  ✅ [PASS] R7: Approving a question refreshes only necessary data (in-place update for visible card)
  ✅ [PASS] R8: Rejecting a question refreshes only necessary data (off-screen action does NOT refetch main list)
  ✅ [PASS] R9: Revision request updates correct data and reflects in-place

🔹 Section 3: Expert Queue Isolation & Publishing Safety
  ✅ [PASS] R10: Admin-created questions never appear in Expert Queue (Role subquery assertion)
  ✅ [PASS] R11: Expert Queue server-side isolation remains enforced (`expert_only: true`)
  ✅ [PASS] R12: Existing assessment publishing safety remains intact (unapproved questions blocked)

🔹 Section 4: Performance, Request Deduplication & Race Condition Guards
  ✅ [PASS] R13: 3x Open/Close repetitions produce ZERO duplicate requests on main Question Bank
  ✅ [PASS] R14: Stale out-of-order network responses cannot overwrite newer state (Sequence Counter check)

=======================================================
  ALL 14 TARGETED STABILITY TESTS PASSED: 14/14
=======================================================
```

---

## 8. TYPESCRIPT VALIDATION RESULTS FOR TOUCHED AREAS

- **Frontend TypeScript Check:** `cd frontend && npx tsc --noEmit`  
  **Result:** **PASS (0 errors, Exit code 0)**
- **Backend TypeScript Check:** `cd backend && npx tsc --noEmit`  
  **Result:** **PASS (0 errors, Exit code 0)**

---

## 9. REMAINING LIMITATIONS

- **Browser GUI Interactive Display:** Verification was executed via Node/TSX headless test suites and TypeScript static analysis. Headless sandbox execution does not spawn an interactive GUI desktop display.
- **Client-Side Format Filter in Queue:** The format filter (`text`, `image`, `mixed`) inside `ExpertQueueReviewModal` operates in-memory on the paginated slice returned from the server because PostgreSQL does not have a separate `content_format` database column.

---

## 10. GIT WORKING-TREE STATUS

Audited via `git status -s`:
- Only targeted Question Bank frontend components and the dedicated test file were modified/added.
- Zero destructive Git operations performed (`git reset`, `checkout`, `stash`, `revert`, `clean`, `commit`, `push`, `merge`, `rebase` were strictly avoided).
- Pre-existing untracked files from earlier database and governance audit phases were strictly preserved.

---

## 11. EXPLICIT CONFIRMATION: NO MIGRATIONS OR LIVE DB MUTATIONS

- **Database Migrations Added:** **0** (No SQL migration scripts created).
- **Prisma Schema Modifications:** **0** (Prisma schema untouched).
- **Live Database Mutations:** **0** (No destructive SQL or test data pollution executed).
- Financial, wallet, reward, commission, and subscription invariants remain 100% unaltered.

---

## 12. EXPLICIT CONFIRMATION: NO MOCK BUCKET UI INTRODUCED

- **Mock Buckets Added:** **NONE**.
- **Mock Bucket Buttons, Tabs, Modals, or Workflows Reintroduced:** **NONE**.
- The Question Bank contains exclusively the centralized **Expert Question Review Queue**.

---

## 13. FINAL CERTIFICATION VERDICT

**`PHASE 5 COMPLETE — MODAL REFRESH BUG FIXED AND VERIFIED`**

---
*Certified by Antigravity (Google DeepMind), Lead QA & Software Architect.*
