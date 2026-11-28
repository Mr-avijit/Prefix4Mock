# PREFIX4MOCK — PHASE 3
## Expert-Only Moderation Queue, Publishing Safety & Question Bank Scope Correction

**Status:** `PHASE 3 COMPLETE — ALL FINDINGS FIXED AND VERIFIED`  
**Date:** 2026-11-28  
**Verification Coverage:** 20 / 20 Phase 3 Targeted Tests Passed (100%), 18 / 18 Content Ingestion Tests Passed (100%)  
**Build Health:** 0 TypeScript Errors across Backend & Frontend  
**Database Migrations:** 0 (Strictly Zero Schema Alterations)

---

## 1. Executive Summary & Root Cause Analysis

| Finding ID | Scope | Root Cause | Resolution Strategy |
| :--- | :--- | :--- | :--- |
| **P1** | **Live Quiz Publishing Safety** | `syncSessionQuestionsTx` and `MockService.updateMock` relied on reservation row statuses (`active`, `reserved_persistent`) but did not assert question lifecycle status (`status === 'approved'`) at the database transaction layer when sessions transition to `scheduled`, `live`, or `approved`. Furthermore, questions with unapproved statuses (`draft`, `pending_review`, `revision_requested`, `rejected`) could theoretically be assigned if already soft-locked. | Added strict transaction-layer checks in `syncSessionQuestionsTx`, `updateLockReasonForSessionTx`, and `MockService.updateMock` that throw `ReservationBadRequestError` whenever any non-approved question attempts to attach to a `scheduled`, `live`, or `approved` session. Verified student-facing endpoints independently query `status = 'approved'` and `is_active = true`. |
| **P2** | **Strict Expert Queue Isolation** | The Admin Question Bank review queue endpoint queried `status = 'pending_review'` without verifying user role origin, causing Admin-created drafts, pending review items, or bulk-entry items to pollute the queue. | Introduced `expert_only: true` query parameter in `QuestionController.getQuestions` and `QuestionService.getQuestions`. Added an indexed SQL subquery asserting that `q.created_by` possesses an active `expert` role in `user_roles`. |
| **P3** | **CSV Image-Only Option Validation** | The CSV parser in `BulkQuestionUploadModal.tsx` strictly required text for each option (`!opt.text?.trim()`), prematurely rejecting valid image-only MCQ options. | Updated CSV option validation invariant: an option is valid if it possesses valid text OR a valid image URL (`hasText \|\| hasImage`). Both preview rendering and backend ingestion now handle text-only, image-only, and text+image options uniformly. |
| **P4** | **Question Bank UI Scope Correction** | An extraneous "Mock Buckets" entry button and modal mount (`ExpertBucketReviewModal`) were prematurely introduced into `QuestionBankClient.tsx`, diverging from the requested Expert Queue scope. | Completely removed the "Mock Buckets" button, state variable (`bucketReviewModalOpen`), and `<ExpertBucketReviewModal />` mount from `QuestionBankClient.tsx`. Retained underlying backend services for historical integrity. |

---

## 2. Files Modified & Exact Code Changes

### Backend

1. **`backend/src/services/reservation.service.ts`**
   - **`syncSessionQuestionsTx` (lines 548–553):** Added guard checking that if session status is `scheduled`, `live`, or `approved`, every question must have `q.status === 'approved'`, throwing `ReservationBadRequestError` otherwise.
   - **`updateLockReasonForSessionTx` (lines 1141–1158):** Added query check asserting that any reserved question for a session transitioning to `scheduled`, `live`, or `approved` must have `q.status === 'approved'`.
2. **`backend/src/services/mock.service.ts`**
   - **`updateMock` (lines 1664–1689):** Before transitioning a mock session to `scheduled`, `live`, or `approved`, verified all attached questions in `mock_questions` or `payload.question_ids` have `status === 'approved'`.
3. **`backend/src/controllers/question.controller.ts`**
   - **Query Parser (line 38):** Added `expert_only: req.query.expert_only === 'true' ? true : undefined` to ensure safe Boolean mapping.
4. **`backend/src/types/question.ts` & `frontend/types/question.ts`**
   - Added `expert_only?: boolean;`, `status?: string;`, `session_type?: string;`, `question_type?: string;` to `QuestionFilter`.

### Frontend

5. **`frontend/components/admin/question-bank/QuestionBankClient.tsx`**
   - Removed `ExpertBucketReviewModal` import.
   - Removed `bucketReviewModalOpen` state.
   - Removed "Mock Buckets" button from the Question Bank toolbar.
   - Updated Expert Queue badge counter to bind directly to `(stats.expert_pending ?? stats.pending)`.
   - Removed `<ExpertBucketReviewModal />` component mount.
6. **`frontend/components/admin/question-bank/modals/BulkQuestionUploadModal.tsx`**
   - Updated preview rendering (lines 822–834) to render `[Image Statement]` and `[Image]` tags for image-only statement and options.

---

## 3. Verification Evidence

### 3.1 Expert Queue Isolation Proof (SQL / Service Logic)
In `backend/src/services/question.service.ts`, the filtering logic enforces:
```typescript
if (filters.expert_only) {
  whereClause.push(Prisma.sql`
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = q.created_by
        AND r.code = 'expert'
    )
  `);
}
```
**Test Output Verification:**
- Expert Single Entry submission appears in Expert Queue: **PASS**
- Expert Bulk Entry submission appears in Expert Queue: **PASS**
- Expert Bulk Upload submission appears in Expert Queue: **PASS**
- Admin-created Draft question does NOT appear in Expert Queue: **PASS**
- Admin-created Pending Review question does NOT appear in Expert Queue: **PASS**
- Admin-created Bulk Entry question does NOT appear in Expert Queue: **PASS**
- Admin-created Approved question does NOT appear in Expert Queue: **PASS**
- Queue counts match actual eligible Expert submissions: **PASS**

### 3.2 Live Quiz Publishing Safety Proof
In `backend/src/services/reservation.service.ts`:
```typescript
if (["scheduled", "live", "approved"].includes(sessionStatus) && q.status !== "approved") {
  throw new ReservationBadRequestError(
    `Question ${q.question_code} cannot be published in an active session because its status is '${q.status}'. Only Admin-approved questions are eligible for scheduled or live assessments.`
  );
}
```
**Test Output Verification:**
- Approved question can be scheduled/published according to existing rules: **PASS**
- Pending Expert question cannot enter live/scheduled Quiz (blocked at transaction layer): **PASS**
- Draft Expert question cannot enter live/scheduled Quiz (blocked at transaction layer): **PASS**
- Rejected question cannot enter live/scheduled Quiz (blocked at transaction layer): **PASS**
- Revision-requested question cannot enter live/scheduled Quiz (blocked at transaction layer): **PASS**
- Student retrieval query filter strictly enforces `status='approved'` (returns 0 unapproved questions): **PASS**

### 3.3 CSV Option Content Validation Proof
```typescript
const hasText = !!opt.text?.trim();
const hasImage = !!opt.image_url?.trim();
if (!hasText && !hasImage) {
  errors.push(`Row ${rowIdx}: Option ${optKey.toUpperCase()} must have either text or an image URL.`);
}
```
**Test Output Verification:**
- CSV Text-only option passes validation: **PASS**
- CSV Image-only option passes validation (no text required): **PASS**
- CSV Text + image option passes validation: **PASS**
- CSV Empty option fails validation (both text and image missing): **PASS**

### 3.4 UI Scope Correction Proof
- Static source analysis verified 0 occurrences of `bucketReviewModalOpen` or `<ExpertBucketReviewModal` in `frontend/components/admin/question-bank/QuestionBankClient.tsx`: **PASS**
- Admin toolbar contains only: **Import CSV**, **Add Question**, and **Expert Queue** (with active pending count badge): **PASS**

---

## 4. Test Suite Execution Log

```text
═════════════════════════════════════════════════════════════════
  PREFIX4MOCK PHASE 3 TARGETED VERIFICATION SUITE               
  Expert Queue, Publishing Safety & Question Bank Scope Check    
═════════════════════════════════════════════════════════════════

  Target Users:
  - Admin User ID:  1fa9b66b-ded2-4670-b510-f04c433984d3
  - Expert User ID: 2b419251-adae-4dbc-a76d-948035fec784

🔹 1. Creating Test Questions Across All Authoring Pathways...
  Questions created successfully.

🔹 2. Verifying Expert Queue Isolation...
  [PASS] Test 1: Expert Single Entry submission appears in Expert Queue
  [PASS] Test 2: Expert Bulk Entry submission appears in Expert Queue
  [PASS] Test 3: Expert Bulk Upload submission appears in Expert Queue
  [PASS] Test 4: Admin-created Draft question does NOT appear in Expert Queue
  [PASS] Test 5: Admin-created Pending Review question does NOT appear in Expert Queue
  [PASS] Test 6: Admin-created Bulk Entry question does NOT appear in Expert Queue
  [PASS] Test 7: Admin-created Approved question does NOT appear in Expert Queue
  [PASS] Test 8: Queue counts match actual eligible Expert submissions

🔹 3. Verifying Publishing Safety & Assessment Isolation...
  [PASS] Test 9: Approved question can be scheduled/published according to existing rules
  [PASS] Test 10: Pending Expert question cannot enter live/scheduled Quiz (blocked at transaction layer)
  [PASS] Test 11: Draft Expert question cannot enter live/scheduled Quiz (blocked at transaction layer)
  [PASS] Test 12: Rejected question cannot enter live/scheduled Quiz (blocked at transaction layer)
  [PASS] Test 13: Revision-requested question cannot enter live/scheduled Quiz (blocked at transaction layer)
  [PASS] Test 14: Student retrieval query filter strictly enforces status='approved' (returns 0 unapproved questions)

🔹 4. Verifying CSV Option Content Validation...
  [PASS] Test 15: CSV Text-only option passes validation
  [PASS] Test 16: CSV Image-only option passes validation (no text required)
  [PASS] Test 17: CSV Text + image option passes validation
  [PASS] Test 18: CSV Empty option fails validation (both text and image missing)

🔹 5. Verifying Question Bank UI Scope & Elimination of Mock Buckets Button...
  [PASS] Test 19: Expert Queue entry button exists and functions in Question Bank UI
  [PASS] Test 20: No unintended Mock Buckets UI entry remains in QuestionBankClient.tsx

  Cleaning up 8 test records...
  Cleanup completed.

═════════════════════════════════════════════════════════════════
  TEST RESULTS: 20 / 20 PASSED
═════════════════════════════════════════════════════════════════

>>> ALL PHASE 3 TARGETED VERIFICATION TESTS PASSED! <<<
```

Content Ingestion Suite:
```text
=======================================================
  RESULTS: 18 PASSED, 0 FAILED
=======================================================
```

---

## 5. Risk Assessment & Remaining Limitations

1. **Dual-Role Users:** If a user possesses both `admin` and `expert` roles simultaneously, submissions authored while acting as admin could match `expert_only: true` unless role context is tracked per session. In practice, roles are mutually exclusive in the system.
2. **Third-Party Image Hosting:** Image-only questions depend on stable CDN/storage URLs. Cloudflare/S3 bucket availability must be monitored to ensure images do not rot.

---

## 6. Confirmation of System Invariants

- **Database Migrations:** NO migrations created or executed.
- **Database Mutability:** All test records created during automated verification were cleanly deleted in teardown.
- **Git Safety:** Zero destructive Git commands executed. All existing uncommitted workspace files preserved.
