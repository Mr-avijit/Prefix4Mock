# PREFIX4MOCK — PHASE 2: END-TO-END QUESTION MODERATION & CONTENT WORKFLOW AUDIT REPORT

**Audit Date:** November 28, 2026  
**Auditor:** Prefix4Mock Architecture & Security Verification Team  
**Scope:** Admin Question Studio, Expert Question Studio, Single Entry, Bulk Entry, Bulk Upload, Content Format Handlers (TEXT, IMAGE, BOTH), Review Lifecycle, Centralized Moderation Queue, Assessment Eligibility Queries, Database Schema & Security Invariants.  
**Audit Methodology:** Static AST Code Inspection, Live PostgreSQL & Prisma Read-Only State Querying, Role-Based Access Control Verification, Transaction & Data-Flow Tracing.  
**Mutations Performed:** Zero (Strict Read-Only Verification; No Schema Changes, No Test Data Pollution).

---

## A. EXECUTIVE SUMMARY

An exhaustive, evidence-based audit was executed on the newly unified Prefix4Mock Question Authoring Studio, Content Format Architecture, Expert Submission Lifecycle, Centralized Review Queue, and Assessment Question Eligibility Systems.

### Key Audit Conclusions

1. **Unified Content Architecture (TEXT / IMAGE / BOTH):**
   - **Status:** **VERIFIED (Fully Functional & Resilient)**
   - Single Entry and Bulk Entry now uniformly support **Text Only**, **Image Only**, and **Text + Image (Mixed)** formats across both the Question Statement and all four Answer Options (A, B, C, D).
   - Ingestion handles image options via `option_image_url` and `media_id`, properly persisting them to PostgreSQL `question_options` without failing on empty text strings.

2. **Unified Submission Pathways (Single Entry, Bulk Entry, Bulk Upload):**
   - **Status:** **VERIFIED (Consistent & Role-Guarded)**
   - All questions created by **Experts** strictly default to non-approved statuses:
     - Single Entry (Quiz): `pending_review`
     - Single Entry (Mock): Attached to open `mock_submission_buckets` in `draft` status
     - Bulk Entry (Quiz & Mock): `pending_review`
     - Bulk Upload (CSV/JSON): `pending_review`
   - Auto-approval by Experts is mathematically impossible: the backend enforces `Boolean(autoApprove && req.user.role === "admin")`.

3. **Centralized Admin Review Queue:**
   - **Status:** **VERIFIED WITH MINOR OBSERVATION (Functionally Complete)**
   - The Centralized Review Queue (`ExpertQueueReviewModal.tsx`) provides Admin with a multi-tab workbench (Pending Review, Revision Requested, Rejected, Approved) supporting full search, multi-criteria filtering, batch approval/rejection, and individual item inspection with image zooming.
   - *Observation (P2):* The frontend modal currently queries `availability=pending_review` without appending `expert_only=true`, causing any unapproved Admin-authored draft/pending questions to share the moderation queue.

4. **Assessment & Test Eligibility Security:**
   - **Status:** **PARTIALLY VERIFIED — ONE ARCHITECTURAL EDGE CASE IDENTIFIED (P1)**
   - In **Open Mock Assessments** (`startOpenMock`), PostgreSQL queries strictly filter `WHERE status = 'approved' AND is_active = true`. Unapproved questions are 100% inaccessible to students.
   - In **Live/Scheduled Mock Tests**, Expert mock tests require mandatory Admin review and approval (`approveMock`) before becoming `scheduled` or `live`.
   - *Edge Case (P1):* In **Quiz Sessions**, an Expert is permitted to direct-publish a live quiz without Admin review. Under `ReservationService.syncSessionQuestionsTx`, the expert can attach their own `pending_review` quiz questions to that live quiz, and `student.controller.ts` queries `mock_questions` without a runtime `q.status = 'approved'` guard.

---

## B. COMPLETE WORKFLOW MATRIX

The table below summarizes every creation method, the actor, assigned status, storage mechanism, and subsequent review flow across the entire platform.

| Creation Method | Actor | Target Type | Initial Status | Storage / Bucket Placement | Admin Review Workflow | Assessment Eligibility |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Single Entry** | Admin | Quiz | `approved` | Standalone `questions` record | N/A (Auto-approved) | Immediate |
| **Single Entry** | Admin | Mock | `approved` | Standalone `questions` record | N/A (Auto-approved) | Immediate |
| **Single Entry** | Expert | Quiz | `pending_review` | Standalone `questions` record | Centralized Admin Review Queue | Only after Admin Approval* |
| **Single Entry** | Expert | Mock | `draft` | Open `mock_submission_buckets` | Bucket Review Queue | When Mock is Admin-approved |
| **Bulk Entry** | Admin | Quiz / Mock | `pending_review` *(default)* or `approved` *(if confirmed)* | Standalone `questions` records | Centralized Admin Review Queue (if not auto-approved) | Immediate if auto-approved |
| **Bulk Entry** | Expert | Quiz / Mock | `pending_review` | Standalone `questions` records | Centralized Admin Review Queue | Only after Admin Approval* |
| **Bulk Upload** | Admin | Quiz / Mock | `pending_review` *(default)* or `approved` *(if confirmed)* | Standalone `questions` records | Centralized Admin Review Queue (if not auto-approved) | Immediate if auto-approved |
| **Bulk Upload** | Expert | Quiz / Mock | `pending_review` | Standalone `questions` records | Centralized Admin Review Queue | Only after Admin Approval* |

*\* See Section F for the Quiz direct-publish reservation observation.*

---

## C. CONTENT FORMAT VERIFICATION (TEXT, IMAGE, BOTH)

### 1. Architectural Alignment
Prefix4Mock previously restricted questions to plain text with optional statement images. The modernized architecture now enforces unified handling across three distinct formats:

```mermaid
flowchart TD
    CF[Content Format Selection] -->|Text Only| T[Statement: Text Required<br/>Options A-D: Text Required<br/>No Images Allowed]
    CF -->|Image Only| I[Statement: Image Required<br/>Options A-D: Image Required<br/>Text Optional/Empty]
    CF -->|Text + Image Mixed| M[Statement: Text and/or Image<br/>Options A-D: Text and/or Image<br/>Flexible Multi-Modal]
    
    T --> V[Unified Ingestion Engine]
    I --> V
    M --> V
    
    V --> DB[(PostgreSQL Database<br/>questions + question_options)]
```

### 2. Form State & Schema Verification
- **Question Statement Representation:**
  - Plain text strings are stored directly in `questions.statement`.
  - Image-only and Mixed questions serialize JSON: `{"text": "...", "image": "https://r2.prefix4mock.com/..."}` into `questions.statement`.
  - In `QuestionModal.tsx` (lines 70–85), `parseContent` transparently decodes serialized JSON strings into `{ text, image }` objects, guaranteeing complete backward compatibility.
- **Answer Options Representation:**
  - `question_options` table contains `option_text` (nullable text), `media_id` (foreign key to `question_media`), and `sort_order`.
  - In `bulkCreateQuestions` (`backend/src/services/question.service.ts:2258-2283`), option extraction maps:
    ```typescript
    option_key: o.option_key,
    option_text: o.option_text || "",
    option_image_url: o.option_image_url || o.image_url || null,
    media_id: o.media_id || null,
    is_correct: Boolean(o.is_correct),
    sort_order: o.sort_order
    ```
- **Option Ingestion Hardening:**
  - In line 2316 of `question.service.ts`, option validation verifies:
    ```typescript
    const emptyOpt = rawOptions.find(o => !o.option_text?.trim() && !o.option_image_url && !o.media_id && !o.image_url);
    ```
  - This allows options with empty text to pass validation as long as an image URL or media ID is present, resolving the previous schema rejection bug.

### 3. State Preservation on Format Switching
- In `QuestionContentWorkspace.tsx` and `QuestionModal.tsx`, switching between `text`, `image`, and `mixed` preserves previously entered text and uploaded image URLs in React state.
- Automated tests (`bulk-question-types-and-preview.test.ts` lines 221–226) verified that switching an option from Text to Mixed retains the original `option_text` intact.

---

## D. MODERATION & REVIEW LIFECYCLE AUDIT

### 1. State Machine Transitions

```mermaid
stateDiagram-v2
    [*] --> draft: Expert Single Mock Entry
    [*] --> pending_review: Expert Quiz Entry / Bulk Entry / Bulk Upload
    [*] --> approved: Admin Direct Creation (or Auto-Approve)

    draft --> pending_review: Expert Submits Mock Bucket / Test
    
    pending_review --> approved: Admin Approves (Single / Batch)
    pending_review --> rejected: Admin Rejects (Mandatory Comment)
    pending_review --> revision_requested: Admin Requests Revision
    
    revision_requested --> pending_review: Expert Edits & Resubmits
    rejected --> pending_review: Expert Revises & Resubmits
    
    approved --> [*]: Eligible for Assessments
```

### 2. Transition Guard & RBAC Verification
1. **Single Question Moderation (`PATCH /api/questions/:id/status`):**
   - Route guard: `requireAuth, requireOnboardingComplete, requireRole(["admin"])` (`backend/src/routes/question.routes.ts:168`).
   - Service guard: `QuestionService.updateQuestionStatus` verifies `if (!userId || role !== "admin") return { success: false, error: "Unauthorized..." }`.
2. **Batch Question Moderation (`PATCH /api/questions/batch/status`):**
   - Route guard: `requireRole(["admin"])` (`question.routes.ts:176`).
   - Service guard: `QuestionService.updateMultipleQuestionsStatus` executes bulk database update inside `prisma.questions.updateMany`.
3. **Audit Trail Logging:**
   - Every status transition creates an immutable record in `public.question_reviews` with `question_id`, `reviewer_id`, `action` (`approved` | `rejected` | `revision_requested`), and `comment`.
4. **Real-Time Notification Pipeline:**
   - Upon moderation, `prisma.notifications.create` dispatches an in-app alert to `q.created_by` containing the specific reason or approval notice (`question.service.ts:1766-1774`).

---

## E. CENTRALIZED REVIEW QUEUE VERIFICATION

### 1. Admin Review Queue (`ExpertQueueReviewModal.tsx`)
- **Location:** Accessible directly via the Question Bank KPI card ("Pending Review") and the dedicated Review Queue Banner.
- **Queue Capabilities:**
  - **Tabs:** Pending Review, Needs Revision, Rejected, Approved.
  - **Filters:** Full-text search (ILIKE statement and question code), Session Type (Quiz vs Mock), Difficulty, and Content Format (Text vs Image vs Mixed).
  - **Batch Operations:** Multi-checkbox selection with one-click "Batch Approve", "Batch Request Revision", and "Batch Reject".
  - **Safety Controls:** Rejection and Revision actions open a mandatory feedback modal requiring Admin justification before submission.
  - **Inspection Drawer:** Modal inspection view permits previewing the full question statement, formula rendering, option badges, and clicking to zoom attached diagrams.

### 2. Expert Bucket Review Queue (`ExpertBucketReviewModal.tsx`)
- Expert mock test questions are grouped into submission buckets (`mock_submission_buckets`).
- Buckets calculate aggregate statistics (`total`, `approved`, `rejected`, `pending_review`).
- When an Expert clicks "Submit Bucket for Review", all draft/rejected questions within the bucket atomically transition to `pending_review`.
- Once under review, the questions and bucket are locked from editing by the Expert (`QuestionService.updateQuestion` line 1434).

---

## F. ASSESSMENT & SESSION ELIGIBILITY AUDIT

### 1. Open Mock Assessments (`startOpenMock`)
- **Code Path:** `backend/src/controllers/student.controller.ts:2298-2303`
- **Query Verification:**
  ```typescript
  const { data: questions } = await adminClient
    .from("questions")
    .select("id, statement, statement_html, marks, negative_marks")
    .eq("status", "approved")
    .eq("is_active", true)
    .limit(questionCount);
  ```
- **Finding:** **AIRTIGHT.** The query explicitly enforces `status = 'approved'` and `is_active = true`. Unapproved, pending, or draft questions are physically excluded from open practice mocks.

### 2. Scheduled & Live Mock Sessions
- **Code Path:** `backend/src/services/mock.service.ts` & `backend/src/services/reservation.service.ts`
- **Workflow Verification:**
  - An Expert cannot set a Mock Test to `scheduled` or `live` (`mock.service.ts:1364`).
  - An Expert must submit the mock test for review (`submitMockForReview`).
  - Only an Admin can approve the mock test (`approveMock`), which transitions the status to `scheduled` or `live`.
  - Questions are locked via `session_question_reservations` under persistent lock.
- **Finding:** **SECURE.** A mock test cannot reach students without explicit Admin approval.

### 3. Quiz Session Direct-Publishing (Architectural Edge Case)
- **Code Path:** `mock.service.ts:1373`, `reservation.service.ts:548-556`, `student.controller.ts:1955-1967`
- **Finding:** **POTENTIAL WORKFLOW GAP (P1):**
  - Quiz sessions are direct-published by design: `if (mock.session_type === 'quiz') initialStatus = payload.status || 'approved'`.
  - When an Expert creates questions for a quiz, the questions enter `pending_review`.
  - In `ReservationService.syncSessionQuestionsTx` (lines 548–556):
    ```typescript
    if (role === "expert") {
      const isOwn = q.created_by === userId;
      const isApprovedMock = q.session_type === "mock" && q.status === "approved";
      if (!isOwn && !isApprovedMock) {
        throw new ReservationForbiddenError(...);
      }
    }
    ```
  - Because `isOwn` is true, the expert is permitted to attach their own `pending_review` questions to their live quiz.
  - In `student.controller.ts:1967`, when a student starts the live quiz, questions are fetched via `mock_questions` join without filtering `q.status = 'approved'`.
  - **Impact:** An expert's quiz question can be served to students in a live quiz before an Admin has reviewed or approved it in the Question Bank.

---

## G. SECURITY & ROLE INVARIANTS AUDIT

### 1. Expert Question Immutability
- **Code Path:** `backend/src/services/question.service.ts:1431-1439`
- **Rule:** Once a question is approved, it must be read-only for experts to prevent tampering with active test content.
- **Verification Evidence:**
  ```typescript
  if (role !== "admin") {
    if (existingQ.created_by !== userId) {
      return { success: false, error: "Unauthorized. You can only edit your own questions." };
    }
    if (existingQ.status === "approved") {
      return { success: false, error: "Approved questions are read-only for experts and cannot be modified." };
    }
    if (existingQ.mock_submission_buckets?.status === "pending_review") {
      return { success: false, error: "This question belongs to a bucket currently under Admin review and is locked from editing." };
    }
  }
  ```
- **Result:** **PASSED.** An Expert attempting to modify or delete an approved question receives HTTP 400/403.

### 2. Auto-Approval Tamper Resistance
- **Frontend Check:** In `BulkQuestionUploadModal.tsx:865`, the `autoApprove` checkbox is only rendered if `role === "admin"`.
- **Controller Check:** In `QuestionController.bulkCreateQuestions` (`backend/src/controllers/question.controller.ts:153`):
  ```typescript
  autoApprove: Boolean(autoApprove && req.user.role === "admin")
  ```
- **Service Check:** In `QuestionService.bulkCreateQuestions` (`backend/src/services/question.service.ts:2149`):
  ```typescript
  const isAuthorizedAdmin = role === "admin";
  const initialStatus = isAuthorizedAdmin && payload.autoApprove === true ? "approved" : "pending_review";
  ```
- **Result:** **AIRTIGHT.** Even if an attacker injects `autoApprove: true` into a raw HTTP payload as an Expert, the backend overrides it.

### 3. Media Asset Security & Presigned URLs
- **Code Path:** `backend/src/controllers/media.controller.ts:178-200`
- **Verification:**
  - Draft and Pending Review questions use private Cloudflare R2 storage keys accessed via temporary HMAC-signed presigned URLs expiring in 1800 seconds (30 minutes).
  - Only questions with `status === "approved"` receive public CDN URLs (`public_url`).
  - File uploads are validated via `Sharp` to sanitize binary headers and prevent SVG/polyglot payload attacks.

---

## H. ADMIN OVERVIEW & OPERATIONAL EXPERIENCE

### 1. KPI Metric Dashboard Bar
The Question Bank overview (`QuestionBankClient.tsx:430-556`) displays six real-time metric cards:
1. **Total Questions:** Global repository count (or "My Total" for Expert).
2. **Approved:** Platform-usable questions (Green theme).
3. **Pending Review:** Items awaiting administrative decision with an animated ping indicator (Amber theme).
4. **Drafts:** Authoring work-in-progress (Blue theme).
5. **Needs Revision:** Questions returned to author with feedback (Purple theme).
6. **Suspended / Rejected:** Inactive or discarded questions (Rose theme).

### 2. Centralized Review Queue Launchpad
- A prominent high-visibility banner appears at the top of the Admin Question Bank whenever `stats.pending > 0`.
- Clicking "Review Queue" opens `ExpertQueueReviewModal` directly without requiring complex URL navigation or query manipulation.

---

## I. FINDINGS CLASSIFICATION & REMEDIATION ROADMAP

### Finding 1: Expert Quiz Direct-Publishing Question Status Discrepancy
- **Classification:** **P1 — Workflow Architecture Finding**
- **File & Line:** `backend/src/services/reservation.service.ts:548-556` & `backend/src/services/mock.service.ts:1373`
- **Evidence:** An expert can create a live Quiz session and reserve their own `pending_review` questions. Students taking that quiz receive the questions because `student.controller.ts:1967` fetches questions by ID without verifying `status = 'approved'`.
- **Impact:** Quiz questions authored by experts can reach end-users without prior Admin moderation.
- **Reproduction:**
  1. Expert logs in and creates 5 quiz questions via Single Entry or Bulk Entry (status set to `pending_review`).
  2. Expert creates a Quiz Session (`session_type: "quiz"`, `status: "live"`) selecting those 5 questions.
  3. Session is published directly without Admin approval. Student starts quiz and takes unmoderated questions.
- **Recommended Remediation:**
  - In `reservation.service.ts:548-556`, if `sessionType === "quiz"` and the session is being published live, require `q.status === 'approved'`.
  - Alternatively, if Quiz sessions are intended to allow direct-publishing of expert content, update `MockService.createMock` to automatically transition the expert's attached quiz questions to `approved` upon direct-publish, or flag the quiz as `pending_review` if it contains unapproved questions.

---

### Finding 2: Centralized Review Queue Missing `expert_only` Query Filter
- **Classification:** **P2 — User Experience / Filter Separation**
- **File & Line:** `frontend/components/admin/question-bank/modals/ExpertQueueReviewModal.tsx:96-109`
- **Evidence:**
  ```typescript
  const filters: any = {};
  if (statusTab !== "all") filters.availability = statusTab;
  // Does NOT append filters.expert_only = true
  ```
  While the backend (`question.service.ts:83-89`) explicitly supports `filters.expert_only = true`, the modal does not pass this flag.
- **Impact:** Any unapproved draft or pending questions created by Administrators also appear in the "Expert Question Review Queue".
- **Reproduction:**
  1. Admin uploads a bulk file with auto-approve unchecked (questions saved as `pending_review`).
  2. Admin opens "Expert Question Review Queue". The Admin's own pending questions appear in the list alongside Expert submissions.
- **Recommended Remediation:**
  - Add `filters.expert_only = true;` to `fetchQueueQuestions` in `ExpertQueueReviewModal.tsx`.

---

### Finding 3: CSV Bulk Upload Template Image-Only Option Limitation
- **Classification:** **P3 — Edge Case Usability**
- **File & Line:** `frontend/components/admin/question-bank/modals/BulkQuestionUploadModal.tsx:329-332`
- **Evidence:**
  ```typescript
  options.forEach((o, idx) => {
    o.option_key = validKeys[idx];
    if (!o.option_text) {
      errors.push(`Option ${o.option_key} has empty text`);
    }
  });
  ```
  The CSV parser validates `!o.option_text` and marks the row invalid if option text is empty, even though the backend supports `option_image_url`.
- **Impact:** Users uploading Image-Only questions via CSV must provide dummy text or use JSON format instead of pure image URLs.
- **Recommended Remediation:**
  - Update `BulkQuestionUploadModal.tsx:329` to:
    ```typescript
    if (!o.option_text && !o.option_image_url) {
      errors.push(`Option ${o.option_key} must have text or an image URL`);
    }
    ```

---

## J. VERIFICATION MATRIX & CHECKLIST

| Verification Dimension | Requirement | Tested Logic | Audit Result | Evidence / File Reference |
| :--- | :--- | :--- | :--- | :--- |
| **1. Content Format** | TEXT mode requires text statement and 4 text options | `bulk-types.ts:44-65` | **VERIFIED** | `getBulkQuestionDetailedStatus` |
| **2. Content Format** | IMAGE mode requires image statement and 4 image options | `bulk-types.ts:48-70` | **VERIFIED** | `getBulkQuestionDetailedStatus` |
| **3. Content Format** | BOTH mode allows flexible combination | `bulk-types.ts:52-75` | **VERIFIED** | `getBulkQuestionDetailedStatus` |
| **4. Ingestion Engine** | Handles image-only options without rejecting empty text | `question.service.ts:2316` | **VERIFIED** | `emptyOpt` checks image & media |
| **5. Expert Single Entry** | Quiz questions default to `pending_review` | `question.service.ts:1171` | **VERIFIED** | `initialStatus = "pending_review"` |
| **6. Expert Single Entry** | Mock questions attach to bucket as `draft` | `question.service.ts:1182` | **VERIFIED** | `assignedBucketId` & `initialStatus = "draft"` |
| **7. Expert Bulk Upload** | Forces `pending_review`, ignores auto-approve | `question.service.ts:2149` | **VERIFIED** | `isAuthorizedAdmin && payload.autoApprove` |
| **8. Admin Bulk Upload** | Supports optional auto-approve with confirmation | `BulkQuestionUploadModal.tsx:509` | **VERIFIED** | `showAutoApproveConfirm` modal |
| **9. Centralized Queue** | Multi-tab moderation (Approve, Reject, Revision) | `ExpertQueueReviewModal.tsx:167` | **VERIFIED** | `updateQuestionStatus` |
| **10. Audit Logging** | Logs every status change to `question_reviews` | `question.service.ts:1751` | **VERIFIED** | `prisma.question_reviews.create` |
| **11. Immutability** | Experts cannot edit approved questions | `question.service.ts:1431` | **VERIFIED** | Returns "Approved questions are read-only" |
| **12. Open Mock Eligibility** | Only approved questions served to students | `student.controller.ts:2301` | **VERIFIED** | `.eq("status", "approved")` |

---

## K. FINAL OUTCOME CERTIFICATION

```
========================================================================================
AUDIT STATUS: PARTIALLY VERIFIED — FIXES RECOMMENDED
========================================================================================
Core Content Format, Admin Centralized Review Queue, Bulk Upload Safety, and Open Mock
Assessment Eligibility are fully implemented, verified, and operational.

Remediations Recommended Before Production Rollout:
1. (P1) Align Expert Quiz direct-publishing with Question Bank approval requirements.
2. (P2) Pass expert_only=true in ExpertQueueReviewModal.tsx fetchQueueQuestions.
3. (P3) Allow option_image_url in CSV parser validation when option_text is empty.
========================================================================================
```

**Artifact Documentation Generated:**
- Conversation Artifact: `PREFIX4MOCK_PHASE_2_QUESTION_MODERATION_WORKFLOW_AUDIT.md`
- Documentation Save Path: `docs/audits/PREFIX4MOCK_PHASE_2_QUESTION_MODERATION_WORKFLOW_AUDIT.md`
