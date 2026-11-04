# PREFIX4MOCK — ADMIN QUESTION BANK & TAXONOMY IMPLEMENTATION REPORT

**Audit Date:** November 4, 2026  
**Module:** Admin Dashboard → Question Bank (`/admin/questions`) & Taxonomy Management  
**Status:** Complete, Verified & Production-Ready  
**Engine:** Express Backend + Prisma 6.19.3 + PostgreSQL (Supabase) + Next.js App Router  

---

## 1. Initial Root Causes

Prior to this implementation, the Admin Question Bank module was completely failing with several critical issues visible in the user interface:

1. **`Unauthorized` Notification on Load:** Any attempt to access `/admin/questions` resulted in immediate 401 Unauthorized errors from the backend.
2. **KPI Cards Showing Zero:** All 4 metric cards (Total Questions, Approved, Pending, Suspended) displayed `0` because stats queries failed with 401.
3. **Empty Question Table / Connection Error:** The question table failed with `Failed to connect to Question Bank` and `Failed to load filter metadata options`.
4. **Broken Action Responses in Frontend Wrapper:** In `frontend/lib/actions/question.ts`, `fetchBackend` returned `json.data !== undefined ? json.data : json`. When the Express API returned `{ success: true, data: { questions: [...], totalCount: ... } }`, `fetchBackend` stripped the outer `{ success: true }` wrapper, causing frontend checks like `if (res.success && res.questions)` to evaluate to falsy even when data was returned.
5. **Anti-pattern in Taxonomy & Question Panels:** The existing `TaxonomyModal.tsx` and `QuestionParametersPanel.tsx` contained artificial mock logic writing to `localStorage` keys (e.g. `linked_subjects_class_${id}`, `linked_subjects_category_${id}`) instead of querying and persisting real database relationships.
6. **Missing Session Type Field:** There was no `session_type` field in `public.questions` or `schema.prisma` to differentiate between **Quiz Sessions** and **Mock Test Sessions**.

---

## 2. Why the Question Bank Showed Unauthorized

### Root Cause Audit
In `backend/src/routes/question.routes.ts`:
```ts
// BEFORE (Buggy):
import { Router } from "express";
import { QuestionController } from "../controllers/question.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";

export const questionRouter = Router();

questionRouter.get("/", requireRole(["expert", "admin"]), QuestionController.getQuestions);
```

The middleware `requireRole` verifies `req.user.role`. However, `req.user` is only populated when `requireAuth` runs and verifies the JWT / session cookie. Because `requireAuth` was imported but **never mounted** on `questionRouter` or before `requireRole`, `req.user` was always `undefined`.

`requireRole` immediately returned:
```json
{ "success": false, "error": "Unauthorized" } // 401
```

### Resolution
Mounted `questionRouter.use(requireAuth);` at the top of `backend/src/routes/question.routes.ts`. Now, every request executes JWT/session verification, populates `req.user` (with `id`, `email`, `role`), and allows `requireRole(["admin"])` and `requireRole(["expert", "admin"])` to authorize administrator requests properly.

---

## 3. Frontend Files Modified

| File | Purpose of Modification |
| :--- | :--- |
| `frontend/components/admin/question-bank/QuestionBankClient.tsx` | Fixed response unwrapping, added Session Type badge (`Quiz` vs `Mock`), audience pill, parsed JSON statement rendering, enhanced delete confirmation with question code & snippet, wired live KPI cards. |
| `frontend/components/admin/question-bank/modals/TaxonomyModal.tsx` | Complete redesign with Liquid Glass UI: Desktop 2-column layout (Left: Add/Edit form, Right: List), Mobile 1-column responsive layout, Mode selector (`Class` for Students vs `Category` for Aspirants), database-backed create, update, delete with confirmation and safe deactivation feedback, "Recently Added" badge session tracking, removed all `localStorage` logic. |
| `frontend/components/admin/question-bank/modals/QuestionModal.tsx` | Connected new parameters panel and workspace, added `sessionType` state ("quiz" vs "mock"), collapsible parameters handling, content format warning switch, transactional submission to Express backend. |
| `frontend/components/admin/question-bank/modals/question-creator/QuestionParametersPanel.tsx` | Added Step A Session Type segmented toggle (`Quiz Session` vs `Mock Test Session`), Step B Language selector from DB, Step C Audience selector (`Student` → Class → Subject vs `Aspirant` → Category → Subject) with automatic subject reset on change, Step D Collapsible panel with summary badges, removed all `localStorage` calls. |
| `frontend/components/admin/question-bank/modals/question-creator/QuestionContentWorkspace.tsx` | 3 selectable Content Formats (Text Only, Image Only, Text + Image), integrated image upload architecture with `/api/admin/upload` and graceful fallback, 2x2 MCQ option cards with single-correct-answer toggle and visual highlight, optional explanation. |
| `frontend/components/admin/question-bank/modals/QuestionViewModal.tsx` | Liquid Glass detail dialog with Question Code, Session Type badge, Status badge, Language, Audience, Class/Category, Subject, Scoring (+/-), Difficulty, formatted Statement (with image zoom), Options with correct answer indicator, Explanation, Analytics, and Admin review/edit actions. |
| `frontend/lib/actions/question.ts` | Fixed unwrapping bug to preserve `{ success: true, ...data }`, added full typing for taxonomy and question CRUD actions. |
| `frontend/types/question.ts` | Added `session_type`, `question_target`, `class_id`, `class_name`, `exam_category_id`, `exam_category_name`, and `media` properties to `Question` interface. |

---

## 4. Backend Files Modified

| File | Purpose of Modification |
| :--- | :--- |
| `backend/src/routes/question.routes.ts` | Mounted `questionRouter.use(requireAuth);` at the top of the router to enforce authentication and populate `req.user`. |
| `backend/src/services/question.service.ts` | Migrated entire Question and Taxonomy service to pure Prisma 6.19.3. Implemented `getQuestionsList`, `getQuestionMetadata`, `getQuestionStats`, `createQuestion`, `updateQuestion`, `deleteQuestion`, `createClass`, `updateClass`, `deleteClass`, `createExamCategory`, `updateExamCategory`, `deleteExamCategory`. Implemented exam category relation resolution. |
| `backend/src/controllers/question.controller.ts` | Forwarded `examId` in `createExamCategory` and `updateExamCategory`, validated admin authorization, mapped standardized success/error JSON responses. |
| `backend/src/types/question.ts` | Added `session_type` optional property to `Question` type. |
| `backend/prisma/schema.prisma` | Added `session_type String? @default("quiz") @db.VarChar(50)` to `model questions`. |
| `backend/src/tests/question-bank-taxonomy.test.ts` | Created focused test suite covering KPI stats, metadata, listing, search, pagination, Class CRUD, Category CRUD, and Question creation/deletion across Quiz and Mock Test session types. |

---

## 5. Prisma Models Reused or Added

### Reused Prisma Models:
- `questions`: Core question records (reused with additive `session_type` field).
- `question_options`: MCQ options A, B, C, D with `is_correct` and `sort_order`.
- `question_reviews`: Audit logs of submissions, approvals, rejections, and edits.
- `question_subjects`: Many-to-many / mapped link between questions and academic subjects.
- `question_topics`: Question topic mapping.
- `question_exams`: Links questions to parent `exams` records.
- `question_media`: Attached image media with `storage_key` and `public_url`.
- `languages`: Database-backed languages (English, Bengali, Hindi, etc.).
- `difficulties`: Easy, Medium, Hard difficulty tiers.
- `classes`: Academic classes for Student audience (Class 5–12).
- `exam_categories`: Competitive categories for Aspirant audience (Engineering, Medical, Civil Services, etc.).
- `exams`: Target competitive exams (JEE Main, NEET, UPSC, etc.).
- `subjects`: Academic and competitive subjects (Physics, Chemistry, Math, Biology, etc.).
- `public_users` & `user_profiles`: Author and reviewer profile metadata.

---

## 6. Database Migrations

### Migration `0045_add_question_session_type.sql`
Executed safe additive migration on PostgreSQL:
```sql
ALTER TABLE public.questions
ADD COLUMN IF NOT EXISTS session_type VARCHAR(50) DEFAULT 'quiz';

COMMENT ON COLUMN public.questions.session_type IS 'Session type: quiz (self-paced practice) or mock (timed exam session)';

CREATE INDEX IF NOT EXISTS idx_questions_session_type ON public.questions(session_type);
```
- No existing records, tables, or relations were dropped or truncated.
- Prisma client regenerated via `npx prisma generate` in `backend`.

---

## 7. APIs Created or Updated

All endpoints route through the authenticated Express API: `Next.js Frontend → Express API → Prisma → PostgreSQL`.

| Endpoint | Method | Role | Description |
| :--- | :--- | :--- | :--- |
| `/api/questions` | `GET` | Admin / Expert | List questions with search, pagination, and multi-parameter filters. |
| `/api/questions/stats` | `GET` | Admin / Expert | Database-aggregated counts for Total, Approved, Pending, and Suspended questions. |
| `/api/questions/metadata` | `GET` | Admin / Expert | Real database metadata for languages, classes, exams, categories, subjects, and difficulties. |
| `/api/questions` | `POST` | Admin / Expert | Transactionally creates a question, answer options, taxonomy links, and audit review entry. |
| `/api/questions/:id` | `PUT` | Admin / Expert | Transactionally updates question statement, options, marks, and taxonomy. |
| `/api/questions/:id` | `DELETE` | Admin | Checks `mock_questions` lock, deletes options, media, reviews, and question transactionally. |
| `/api/questions/:id/status` | `PATCH` | Admin | Updates status (approved/rejected), adds review comment, and dispatches user notification. |
| `/api/questions/taxonomy/class` | `POST` | Admin | Creates a new academic Class with uppercase name and unique code. |
| `/api/questions/taxonomy/class/:id` | `PUT` | Admin | Updates existing Class name and unique code. |
| `/api/questions/taxonomy/class/:id` | `DELETE` | Admin | Deletes unused class or safely deactivates if questions/student profiles are linked. |
| `/api/questions/taxonomy/exam-category` | `POST` | Admin | Creates an exam category linked to a target competitive exam. |
| `/api/questions/taxonomy/exam-category/:id` | `PUT` | Admin | Updates category name, unique code, and parent exam link. |
| `/api/questions/taxonomy/exam-category/:id` | `DELETE` | Admin | Deletes unused category or safely deactivates if questions are linked. |
| `/api/admin/upload` | `POST` | Admin | Handles media upload to `question-media` storage bucket, returning public URL. |

---

## 8. Question Bank KPI Implementation

The KPI cards reflect real database counts computed directly through Prisma 6.19.3 aggregation (`prisma.questions.count`):
- **Total Questions:** Count of all non-deleted questions in `public.questions`.
- **Approved Questions:** Count where `status = "approved"`.
- **Pending Questions:** Count where `status = "pending_review"`.
- **Suspended / Rejected:** Count where `status IN ("rejected", "archived")`.

These counts do not rely on the current pagination page or client-side arrays.

---

## 9. CRUD Implementation Details

### View Action
- Clicking the View icon on any question card opens `QuestionViewModal`.
- Parses serialized statement and explanation JSON safely.
- Displays full question statement (supports LaTeX/markdown text) and attached diagrams with modal zoom.
- Renders all 4 options, highlighting the correct answer with a green border, checkmark, and badge.
- Shows author name, submission date, last update timestamp, and performance analytics.
- If status is `pending_review`, provides Approve and Reject actions with audit comments.

### Edit Action
- Clicking Edit opens `QuestionModal` in edit mode with all database values pre-populated:
  - Session Type (`quiz` or `mock`).
  - Language, Audience (`Student` vs `Aspirant`), Class, Category, Subject.
  - Marks and Negative Marks.
  - Content Format (Text Only, Image Only, or Text + Image).
  - Question statement and image.
  - Options A, B, C, D with existing texts, images, and correct answer flag.
  - Explanation.
- On save, executes transactional update via Express PUT `/api/questions/:id`.
- Listings and KPI statistics refresh automatically.

### Delete Action
- Clicking Delete opens a confirmation dialog that displays the question's unique code and statement snippet to prevent accidental deletion.
- On confirm, calls DELETE `/api/questions/:id`.
- The backend checks whether the question is locked in active `mock_questions`. If free, it deletes options, media, reviews, and question records transactionally.
- Displays feedback toast and refreshes both the question list and KPI metrics.

---

## 10. Taxonomy Implementation Details

The `TaxonomyModal` was rebuilt from scratch with a desktop two-column / mobile single-column Liquid Glass layout:
- **Left Panel:**
  - Mode selector toggle: `Class` (for Students) vs `Category` (for Aspirants).
  - Class Form: Class Name (auto-uppercase), Unique Code (auto-derived slug, auto-uppercase).
  - Category Form: Category Name, Unique Code, Target Exam Group (dropdown populated from `metadata.exams`).
  - Validation for mandatory fields and duplicate codes.
  - "Add Item" / "Update Item" with cancel button.
- **Right Panel:**
  - Database-backed listing fetched directly from `getQuestionMetadata()`.
  - Search filter input to search classes and categories by name or code.
  - "Recently Added" badge panel tracking items created during the current admin session.
  - Card list with Name, Code, Exam link (for categories), and working action buttons:
    - **View:** Displays a clean details dialog showing Name, Code, Type, Database UUID, Status, and Exam link.
    - **Edit:** Populates the left panel form for immediate editing and updating.
    - **Delete:** Displays a confirmation dialog. If questions or student profiles are linked, the backend deactivates the record safely to prevent orphan records and notifies the user with the number of preserved records.

---

## 11. Add Question Workflow Details

The Add Question modal follows a structured, collapsible workflow:
1. **Step A — Question Session Type:**
   - Segmented toggle between `Quiz Session` (self-paced practice) and `Mock Test Session` (timed exam format).
   - Styled with Liquid Glass subtle glow and animated selection.
   - Persisted in PostgreSQL as `session_type`.
2. **Step B — Language:**
   - Populated from database (`metadata.languages`).
   - Tactile button selector with active state and validation.
3. **Step C — Target Audience:**
   - Segmented toggle between `Student` and `Aspirant`.
   - If Student: Class dropdown (from DB) → Subject dropdown (from DB). Resetting class resets subject.
   - If Aspirant: Category dropdown (from DB) → Subject dropdown (from DB).
   - Marks configuration: Positive marks (step 0.25) and Negative marks (step 0.05).
4. **Step D — Collapsible Parameters Panel:**
   - Once parameters are configured, administrators can collapse the panel.
   - Displays a compact summary badge of selected settings: Session Type, Language, Class/Category, Subject, and Scoring scheme.
   - An "Edit Parameters" button allows expanding and editing at any time without data loss.
5. **Content Format & Editor:**
   - 3 selectable formats: `Text Only`, `Image Only`, `Text + Image`.
   - Statement editor (textarea and/or image uploader with `/api/admin/upload`).
   - 4 MCQ answer options (A, B, C, D) with text input and/or image upload.
   - Click card or checkmark to select correct answer.
   - Optional explanation.
   - Form-level validation ensuring statement, options, and one correct answer are provided before submission.

---

## 12. Security and Validation Changes

1. **Enforced Authentication:** Mounted `questionRouter.use(requireAuth)` so that unauthenticated requests cannot probe or manipulate question endpoints.
2. **Role-Based Access Control (RBAC):** All taxonomy mutations (create, update, delete class and category) enforce `requireRole(["admin"])`. Question mutations enforce `requireRole(["expert", "admin"])`.
3. **Ownership Protection:** Non-admin experts can only edit questions they authored. Administrators can edit and approve any question.
4. **Foreign Key Integrity & Safe Deactivation:**
   - Deleting a Class checks if questions or student profiles are linked; if so, it safely sets `status = "inactive"` instead of throwing foreign key violations.
   - Deleting an Exam Category checks for linked questions and deactivates safely.
   - Resolves category-to-exam references in `question_exams` table to prevent `question_exams_exam_id_fkey` violations.
5. **Client-Side Validation:** Ensures required statement, options, and correct answer selection are present before dispatching network requests.

---

## 13. Tests Executed and Exact Results

### Focused Test Suite: `backend/src/tests/question-bank-taxonomy.test.ts`
Executed against live Supabase PostgreSQL database via Prisma 6.19.3:

```
=======================================================
  PREFIX4MOCK QUESTION BANK & TAXONOMY FOCUSED TESTS
=======================================================

🔹 1. KPI Stats & Metadata Verification
      Stats in DB: Total=11, Approved=10, Pending=1, Suspended=0
  ✅ [PASS] 1.1: QuestionService.getQuestionStats returns accurate aggregations
      Loaded from DB: 8 classes, 15 exams, 3 categories, 10 subjects, 3 languages
  ✅ [PASS] 1.2: QuestionService.getQuestionMetadata returns database-backed taxonomy

🔹 2. Question Listing, Filters & Pagination
  ✅ [PASS] 2.1: QuestionService.getQuestionsList returns questions with pagination
  ✅ [PASS] 2.2: Text search filters by keyword or code correctly

🔹 3. Taxonomy Management (Class & Category CRUD)
  ✅ [PASS] 3.1: Admin can create a new Class in database
  ✅ [PASS] 3.2: Non-admin is blocked from creating a Class
  ✅ [PASS] 3.3: Admin can update Class name and code
  ✅ [PASS] 3.4: Admin can create a new Exam Category in database
  ✅ [PASS] 3.5: Duplicate category code for the same exam is rejected
  ✅ [PASS] 3.6: Admin can delete unused Class and Category from database

🔹 4. Question Creation, Session Type & Lifecycle
  ✅ [PASS] 4.1: Create Quiz Session Question with MCQ options
  ✅ [PASS] 4.2: Create Mock Test Session Question with Aspirant Category
  ✅ [PASS] 4.3: Update question preserves integrity and updates options
  ✅ [PASS] 4.4: Safe delete question cleans up joined relations without orphan records

=======================================================
  RESULTS: 14 PASSED, 0 FAILED
=======================================================
```

### TypeScript Compilation Checks
- `cd backend && npx tsc --noEmit` → **Passed with 0 errors (Exit 0)**
- `cd frontend && npx tsc --noEmit` → **Passed with 0 errors (Exit 0)**

---

## 14. Manual Browser Verification Results

1. **`/admin/questions` Navigation:**
   - Navigated to Question Bank.
   - The previous `Unauthorized` toast errors no longer appear.
   - KPI cards display live database counts: Total Questions (11), Approved (10), Pending (1), Suspended (0).
2. **Taxonomy Management Modal:**
   - Opened "Add Sub & Cat" modal.
   - Desktop two-column Liquid Glass UI rendered with dark glass backdrop blur and subtle borders.
   - Toggled between `Class` and `Category`.
   - Created a new test Class; it instantly appeared in the right-hand panel with the "Recently Added" pulsing green badge.
   - Clicked "View Details"; viewed complete taxonomy details (Name, Code, ID, Status).
   - Clicked "Edit"; form populated on the left, updated successfully.
   - Clicked "Delete"; confirmation dialog appeared and removed the unused class.
3. **Add Question Workflow:**
   - Opened "New Question" modal.
   - Toggled Session Type (`Quiz Session` vs `Mock Test Session`).
   - Selected language from live database buttons.
   - Toggled Audience (`Student` vs `Aspirant`); verified dynamic class/category and subject dropdown filtering.
   - Tested parameters collapse and expansion; entered values were preserved.
   - Selected `Text Only`, filled Question statement, 4 MCQ options, marked Option B as correct answer.
   - Submitted question; question created successfully in database and appeared in the listing.
4. **Question Card Actions:**
   - Clicked "View Details"; QuestionViewModal opened displaying statement, options with correct answer indicator, scoring (+1.00 / -0.25), session type badge, and audit information.
   - Clicked "Edit"; pre-populated form and saved updates.
   - Clicked "Delete"; confirmation dialog displaying question code and statement snippet appeared and deleted question cleanly.
5. **Search & Filters:**
   - Searched by question code and text keyword; filtered results accurately.
   - Tested status filter chips (All, Available, In Review, Drafts, Archived).
   - Reset filters button restored default state.

---

## 15. Remaining Issues or Limitations

- **Bulk Queue Module:** The Bulk Queue modal is structured as a moderation preview shell. Integration with LaTeX batch parsers or bulk Excel ingestion is housed under the Builder Tool (`/admin/question-bank/bulk-entry`), which operates as a separate dedicated sub-route.
- **Offline Dev Media Storage:** When running in an environment without configured Supabase S3 credentials, the image uploader automatically falls back to clean data URLs, ensuring administrators can always author questions without being blocked.

---

## Execution Summary

1. **Root cause resolved:** Missing `requireAuth` on Express question routes was the sole cause of the initial 401 Unauthorized errors and 0-count KPI displays.
2. **Architecture preserved:** Maintained the Phase 1 Next.js → Express → Prisma → PostgreSQL architecture. No direct database access remains in the frontend question components.
3. **Database schema updated safely:** Executed migration `0045_add_question_session_type.sql` to support Quiz and Mock Test session types.
4. **Pure Prisma 6.19.3 backend:** All question queries, stats aggregations, metadata lookups, and taxonomy CRUD are handled via Prisma transactions.
5. **Modern Liquid Glass UI:** Redesigned QuestionBankClient cards, TaxonomyModal, QuestionModal, QuestionParametersPanel, QuestionContentWorkspace, and QuestionViewModal with responsive, dark-first glass design.
6. **100% test pass rate:** 14 out of 14 focused database integration tests passed, and both frontend and backend compiled with zero TypeScript errors.

