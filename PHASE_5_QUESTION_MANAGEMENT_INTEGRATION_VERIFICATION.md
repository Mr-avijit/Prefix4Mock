# PREFIX4MOCK — PHASE 5
## Question Management Integration Verification, Database Readiness & Audit Report

**Audit Date:** 2026-12-01  
**Scope:** Phases 1–4 Question Management & Taxonomy Integration (Admin Dashboard, Expert Dashboard, Question Creation/Edit/Bulk/Upload, Media Upload/Resolution, Author Identity, Taxonomy Hierarchy, and Auth/API Transport)

---

## 1. Executive Summary and Final Verdict

### **Verdict: `READY FOR STAGING VALIDATION`**

All codebase-level implementations across **Phases 1–4** compile with zero TypeScript errors, pass Prisma schema validation, and pass all Phase 1–5 automated regression and contract integration checks (**63 / 63 assertions passed** across 6 focused test suites) after remediation of **3 integration defects** discovered during Phase 5 inspection.

**Why not production-ready without staging:**  
Target remote PostgreSQL (`db.oeqhtwianluoghquplkl.supabase.co:5432`) is unreachable from this execution environment (`getaddrinfo ENOTFOUND`), and per strict safety rules migration `0076_taxonomy_hierarchy_mappings.sql` was **not** executed automatically. Consequently, live Supabase SQL execution, live R2 binary round-trip upload, and authenticated browser walkthroughs remain **BLOCKED / UNVERIFIED** here and must be completed in staging before production release.

---

## 2. Scope and Files Inspected

### Backend Inspected
- [`supabase/migrations/0076_taxonomy_hierarchy_mappings.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0076_taxonomy_hierarchy_mappings.sql)
- [`supabase/migrations/0003_rls_policies.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0003_rls_policies.sql)
- [`backend/prisma/schema.prisma`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma)
- [`backend/src/utils/questionTaxonomy.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/questionTaxonomy.ts)
- [`backend/src/utils/questionMedia.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/questionMedia.ts)
- [`backend/src/utils/questionAuthor.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/questionAuthor.ts)
- [`backend/src/services/question.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/question.service.ts)
- [`backend/src/services/question-media-resolver.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/question-media-resolver.ts)
- [`backend/src/services/storage.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/storage.service.ts)
- [`backend/src/services/bucket.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/bucket.service.ts)
- [`backend/src/controllers/question.controller.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/question.controller.ts)
- [`backend/src/controllers/media.controller.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/media.controller.ts)
- [`backend/src/routes/question.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/question.routes.ts)
- [`backend/src/routes/media.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/media.routes.ts)
- [`backend/src/routes/taxonomy.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/taxonomy.routes.ts)
- [`backend/src/types/question.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/types/question.ts)

### Frontend Inspected & Remediated
- [`frontend/lib/supabase/middleware.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/supabase/middleware.ts) & [`frontend/lib/auth/requestClassification.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/auth/requestClassification.ts) & [`frontend/lib/auth/middlewareSessionRefresh.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/auth/middlewareSessionRefresh.ts)
- [`frontend/lib/api-client.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/api-client.ts) & [`frontend/lib/api/taxonomy.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/api/taxonomy.ts)
- [`frontend/lib/actions/question.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/actions/question.ts)
- [`frontend/lib/services/media.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/services/media.service.ts) & [`frontend/lib/utils/questionMedia.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/utils/questionMedia.ts)
- [`frontend/lib/utils/questionAuthor.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/utils/questionAuthor.ts)
- [`frontend/types/question.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/types/question.ts)
- [`frontend/components/admin/question-bank/QuestionBankClient.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/QuestionBankClient.tsx)
- [`frontend/components/admin/question-bank/QuestionBankGridCard.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/QuestionBankGridCard.tsx)
- [`frontend/components/admin/question-bank/QuestionBankListTable.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/QuestionBankListTable.tsx)
- [`frontend/components/admin/question-bank/modals/QuestionModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/QuestionModal.tsx) *(remediated)*
- [`frontend/components/admin/question-bank/modals/question-creator/QuestionParametersPanel.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/question-creator/QuestionParametersPanel.tsx)
- [`frontend/components/admin/question-bank/modals/question-creator/QuestionContentWorkspace.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/question-creator/QuestionContentWorkspace.tsx)
- [`frontend/components/admin/question-bank/modals/question-creator/InStudioBulkUploadWorkspace.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/question-creator/InStudioBulkUploadWorkspace.tsx) *(remediated)*
- [`frontend/components/admin/question-bank/modals/BulkQuestionUploadModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/BulkQuestionUploadModal.tsx) *(remediated)*
- [`frontend/components/admin/question-bank/modals/TaxonomyModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/TaxonomyModal.tsx)
- [`frontend/components/admin/question-bank/modals/QuestionViewModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/QuestionViewModal.tsx)
- [`frontend/components/admin/question-bank/modals/ExpertQueueReviewModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/ExpertQueueReviewModal.tsx)
- [`frontend/components/shared/profile/UserAvatar.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/shared/profile/UserAvatar.tsx)
- [`frontend/app/expert/mock-buckets/page.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/expert/mock-buckets/page.tsx)
- [`frontend/app/expert/question-bank/bulk-entry/BulkEntryClient.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/expert/question-bank/bulk-entry/BulkEntryClient.tsx) *(remediated)*

---

## 3. Database Migration Readiness (`0076_taxonomy_hierarchy_mappings.sql`)

| Item Checked | Status | Evidence / Notes |
|---|---|---|
| Migration file presence & structure | **PASSED (Static)** | [`0076_taxonomy_hierarchy_mappings.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0076_taxonomy_hierarchy_mappings.sql) uses idempotent `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `DO $$ ... END $$` RLS guards, zero `DROP`/`TRUNCATE`/`DELETE`. |
| `class_subjects` schema & constraints | **PASSED (Static / Schema Parity)** | Defines `id UUID PK`, `class_id -> public.classes(id) ON DELETE CASCADE`, `subject_id -> public.subjects(id) ON DELETE CASCADE`, `sort_order`, `created_at`, `CONSTRAINT unique_class_subject UNIQUE (class_id, subject_id)`, indexes on `(class_id)` and `(subject_id)`. Matches [`schema.prisma`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L966-L978). |
| `exam_category_subjects` schema & constraints | **PASSED (Static / Schema Parity)** | Defines `id UUID PK`, `exam_category_id -> public.exam_categories(id) ON DELETE CASCADE`, `subject_id -> public.subjects(id) ON DELETE CASCADE`, `sort_order`, `created_at`, `CONSTRAINT unique_exam_category_subject UNIQUE (exam_category_id, subject_id)`, indexes on `(exam_category_id)` and `(subject_id)`. Matches [`schema.prisma`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L1288-L1300). |
| `question_topics(topic_id)` index | **PASSED (Static)** | `CREATE INDEX IF NOT EXISTS idx_question_topics_topic ON public.question_topics(topic_id);` present in [`0076_taxonomy_hierarchy_mappings.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0076_taxonomy_hierarchy_mappings.sql#L38-L39). |
| RLS policies | **PASSED (Static)** | Enables RLS on both new tables with `policy_*_select USING (true)` and `policy_*_write FOR ALL TO authenticated USING (public.is_admin())`, matching [`0003_rls_policies.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0003_rls_policies.sql#L144-L157). |
| Legacy row preservation | **PASSED (Static & Graceful Fallback)** | Migration executes zero data mutations on `subjects`/`topics`/`questions`. Backend `loadTaxonomyHierarchyMappingsSafe()` also catches PostgreSQL `42P01` / Prisma `P2021` cleanly if queried before SQL execution. |
| **Live target DB status** | **UNVERIFIED / BLOCKED** | Read-only check (`SELECT to_regclass('public.class_subjects'), to_regclass('public.exam_category_subjects')` via `pg`) returned `DB_CONNECTIVITY_RESULT ENOTFOUND getaddrinfo ENOTFOUND db.oeqhtwianluoghquplkl.supabase.co`. Migration `0076` was **not** executed and live DB state is **unverified**. |

---

## 4. Phase 1–4 Integration Verification Matrix

- **Phase 1 (Auth, Proxy & Taxonomy API):** **PASSED (Code + Unit/Contract Tests)**; live cookie refresh against running backend/browser **BLOCKED (offline env)**.
  - Verified `updateSession` distinguishes browser navigation (`307 -> /?auth=required`) from `/api/*` and Server Action `Next-Action` `POST` requests (`401` JSON), coalesces concurrent refreshes (`1` refresh for `10` parallel callers), `apiClient` rejects HTTP `200` HTML responses, and `TaxonomyModal` uses `/api/questions/metadata` + `/api/questions/taxonomy/*` REST endpoints exclusively with Retry error alert.
- **Phase 2 (Image Upload Proxy, Preview & Durable Media Persistence):** **PASSED (Code + Mocked Integration)**; live Cloudflare R2 PUT/GET **BLOCKED (offline env)**.
  - Verified `QuestionContentWorkspace` binds `ImageUploader` (`POST /api/media/upload`) for statement, options, and explanation across all 3 content modes (`text`, `image`, `mixed`), strips temporary signed URLs before storing JSON (`sanitizeSerializedContentForStorage` / `sanitizeOptionTextForStorage`), links & cleans up `question_media` transactionally (`sync_media: true`), and re-resolves fresh signed/public URLs on read (`hydrateQuestionMediaPayload`).
- **Phase 3 (Author Identity, Role & Avatar Rendering):** **PASSED (Code + Mocked Integration)**.
  - Verified SQL `COALESCE(NULLIF(BTRIM(...), ''), ...)` and Prisma 1:1 `user_profiles` relation, separation of creator (`question.author`) from moderator (`reviews[].reviewer_name`), preservation of true `author.role` alongside legacy `author_role: "You"`, zero email/phone PII projection, and `UserAvatar` fallback rendering in Grid cards, List rows, View modal, Expert Queue, and Mock Bucket review.
- **Phase 4 (Taxonomy Hierarchy, CRUD & Classification):** **PASSED (Static, Schema, Mocked Service + Remediated Bulk/Import Entrypoints)**; live SQL verification **BLOCKED (migration 0076 not yet applied on DB)**.

---

## 5. Student Workflow Results (`Student -> Class -> Subject -> Topic`)

- **UI Cascading & Empty States ([`QuestionParametersPanel.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/question-creator/QuestionParametersPanel.tsx)):**
  - Selecting `Student` and choosing `classId` scopes Subjects strictly via `getSubjectsForClass(metadata.subjects, metadata.classSubjects, classId)` and clears `subjectId` + `topicId`.
  - Selecting `subjectId` scopes Topics strictly via `getTopicsForSubject(metadata.topics, subjectId)` and clears `topicId`.
  - If a Class has 0 mapped Subjects, displays `"No subjects mapped to this Class yet"` cleanly without falling back to flat subjects; edit mode preserves legacy unmapped options cleanly as `"{name} (Legacy Unmapped)"`.
- **Single Create & Edit Persistence ([`QuestionModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/QuestionModal.tsx), [`QuestionService`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/question.service.ts)):**
  - Verified in [`phase5_verify.ts`](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/phase5_verify.ts) Test 1 across Text-only, Image-only, and Text+Image payloads: persists `question_target: "student"`, `class_id`, `exam_category_id: null`, `question_subjects`, `question_topics`, `media_ids`, and strips signed URLs from `questions.statement`.
  - Edit mode (`QuestionModal.tsx:236-265`) restores `audience`, `classId`, `subjectId`, `topicId`, hydrated media IDs/URLs, and options.

---

## 6. Aspirant Workflow Results (`Aspirant -> Exam Category -> Subject -> Topic`)

- **UI Cascading & Isolation:**
  - Switching to `Aspirant` scopes Subjects strictly via `getSubjectsForExamCategory` for selected `examCategoryId` and scopes Topics to the chosen `examSubjectId`.
  - Changing `examCategoryId` resets `examSubjectId` and `topicId`.
- **Persistence & Cross-Track Isolation ([`QuestionService.createQuestion` & `updateQuestion`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/question.service.ts)):**
  - Verified in [`phase5_verify.ts`](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/phase5_verify.ts) Test 2: Aspirant questions persist `question_target: "aspirant"`, `exam_category_id`, `question_exams`, `question_subjects`, `question_topics`, and force `class_id: null`.
  - Verified switching track on `updateQuestion` (`Aspirant -> Student` and vice versa) clears stale `exam_category_id` + `question_exams` (or clears `class_id`), preventing cross-track leakage.

---

## 7. Expert Submission Workflow Results

- **Taxonomy & Validation:** Experts use the exact same [`QuestionModal`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/QuestionModal.tsx) (`QuestionParametersPanel`) and [`BulkEntryClient`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/expert/question-bank/bulk-entry/BulkEntryClient.tsx), plus Mock Buckets ([`mock-buckets/page.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/expert/mock-buckets/page.tsx)), now all hydrated with `classSubjects` and `examCategorySubjects`.
- **Approval & RBAC Workflow:**
  - Expert-created questions enter `status = 'pending_review'` (`phase5_verify.ts` Test 2).
  - Backend [`validateTaxonomySelection`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/question.service.ts#L76-L169) rejects invalid `Class <-> Subject`, `Exam Category <-> Subject`, cross-track fields, and wrong `Subject <-> Topic` ownership even for Experts.
  - Experts cannot edit `approved` questions or questions in `pending_review` buckets, cannot access Admin taxonomy mutations (`requireRole(["admin"])` -> HTTP `403`), and cannot approve/reject questions.

---

## 8. Bulk Entry and Filtering Results

- **Bulk Question Entry & CSV/JSON Upload:**
  - Fixed **3 defects** discovered during Phase 5 audit (see Section 12) across [`QuestionModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/QuestionModal.tsx), [`InStudioBulkUploadWorkspace.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/question-creator/InStudioBulkUploadWorkspace.tsx), [`BulkEntryClient.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/expert/question-bank/bulk-entry/BulkEntryClient.tsx), and [`BulkQuestionUploadModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/BulkQuestionUploadModal.tsx).
  - Single-studio Bulk Entry, Fast Bulk Entry (`/expert/question-bank/bulk-entry`), Studio Import, and Modal Bulk Upload now consistently preserve `audience`, `exam_category_id` / `exam_category_name`, `class_id` (Student only), `subject_id` / `subject_name`, and `topic_id` / `topic_name`.
  - Backend [`QuestionService.bulkCreateQuestions`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/question.service.ts#L3095-L3260) validates hierarchy per row cleanly and persists `question_topics`.
- **Question Bank Filtering ([`QuestionBankClient.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/QuestionBankClient.tsx)):**
  - Audience track / Class / Exam / Exam Category filter changes reset invalid downstream `subject_id` and `topic_id`.
  - `topic_id` passes through [`getQuestionsList`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/actions/question.ts#L43-L56) -> [`QuestionController.getQuestions`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/question.controller.ts#L8-L56) -> [`QuestionService.getQuestionsList`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/question.service.ts#L311-L314) (verified in `phase4_verify.ts` Test 13 & `phase5_verify.ts` Test 4).

---

## 9. Media and Author Identity Results

- **Media Upload & Resolution:**
  - [`media.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/services/media.service.ts) streams binary via XHR `POST /api/media/upload` with progress callbacks, HTML-on-200 rejection, and single 401 refresh retry (`phase2_verify.ts`: 10/10 passed).
  - [`MediaController.uploadDirect`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/media.controller.ts) + [`StorageService`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/storage.service.ts) verify image binary with Sharp, enforce 5 MB limit, clean up orphaned R2 objects on DB failure, and resolve fresh URLs cleanly via [`question-media-resolver.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/question-media-resolver.ts).
  - **Limitation:** Real end-to-end R2 object PUT/GET could not be executed in offline sandbox (`BLOCKED`).
- **Author Identity ([`questionAuthor.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/questionAuthor.ts), [`UserAvatar.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/shared/profile/UserAvatar.tsx)):**
  - Verified (`phase3_verify.ts`: 8/8 passed) across Grid, List, View Modal, Expert Queue, and Mock Buckets: creator name/avatar/role resolve from `created_by`, `"You"` never overwrites true role, missing names default safely (`"Unknown Author"`), missing/broken avatars fall back to initials/icon, reviewers remain separate (`reviews[].reviewer_name`), and email/phone PII is absent.

---

## 10. API, Authentication and Security Results

| Security / API Control | Verification Method | Result |
|---|---|---|
| API & `Next-Action` auth handling (no HTML `307`) | Code inspection + `phase1_verify.ts` | **PASSED (Mocked/Unit)** |
| Taxonomy CRUD Admin-only enforcement (`requireRole(["admin"])`) | Route inspection ([`question.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/question.routes.ts#L35-L46)) + `phase5_verify.ts` Test 3 | **PASSED (403 for Expert)** |
| Expert moderation lockout (`updateMultipleQuestionsStatus` / `updateQuestionStatus`) | Route & Service checks + `phase5_verify.ts` Test 3 | **PASSED** |
| Media upload/delete RBAC + approval gate | [`media.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/media.routes.ts#L11-L27) + `phase2_verify.ts` | **PASSED** |
| Backend taxonomy bypass protection | `validateQuestionTaxonomyHierarchy` called in `createQuestion`, `updateQuestion`, `bulkCreateQuestions` (`phase4_verify.ts`, `phase5_verify.ts`) | **PASSED** |
| Author email/phone PII exposure | Checked SQL `SELECT`, Prisma `select`, `questionAuthor.ts` (`phase3_verify.ts` Tests 2B, 11-17) | **PASSED (Zero PII)** |

---

## 11. Tests Executed & Exact Results (Post-Final-Edit)

| Check / Test Suite | Status | Exact Count / Result | Environment / Caveats |
|---|---|---|---|
| `./frontend/node_modules/.bin/tsc --noEmit --project frontend/tsconfig.json` | **PASSED** | Exit `0` (0 errors) | Real TypeScript compiler check |
| `./backend/node_modules/.bin/tsc --noEmit --project backend/tsconfig.json` | **PASSED** | Exit `0` (0 errors) | Real TypeScript compiler check |
| `DATABASE_URL=... ./backend/node_modules/.bin/prisma validate --schema=backend/prisma/schema.prisma` | **PASSED** | Exit `0` (`schema.prisma is valid`) | Static schema validation only (not DB migration proof) |
| [`phase1_verify.ts`](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/phase1_verify.ts) | **PASSED** | **15 / 15 passed** | Mocked `fetch` & unit assertions |
| [`phase2_verify.ts`](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/phase2_verify.ts) | **PASSED** | **10 / 10 passed** | Mocked R2 / Prisma / XHR; sharp binary check real |
| [`phase3_verify.ts`](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/phase3_verify.ts) | **PASSED** | **8 / 8 passed** | Mocked Prisma & SQL-Fallback / static UI checks |
| [`phase4_verify.ts`](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/phase4_verify.ts) | **PASSED** | **14 / 14 passed** | Mocked Prisma (`42P01` & hierarchy validation) + static checks |
| [`phase5_verify.ts`](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/phase5_verify.ts) | **PASSED** | **5 / 5 passed** | Mocked Prisma/Controller + Phase 5 remediation contracts |
| [`question-bank-content-invariants.test.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/question-bank-content-invariants.test.ts) | **PASSED** | **11 / 11 passed** | Pure content & option format invariant checks |
| Read-only DB Connectivity & `0076` Verification (`pg` client) | **BLOCKED** | Connection failed (`ENOTFOUND`) | Offline sandbox cannot reach `db.oeqhtwianluoghquplkl.supabase.co:5432` |
| Live Browser + Real Authenticated R2 E2E Walkthrough | **NOT RUN (BLOCKED)** | N/A | Requires deployed/staging DB (`0076` applied) + R2 credentials + auth session |

---

## 12. Defects Discovered and Corrections Made

1. **Defect #1 — Studio File Import Track Contamination & Missing Taxonomy Context**
   - **Location:** [`QuestionModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/QuestionModal.tsx#L1610-L1624), [`InStudioBulkUploadWorkspace.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/question-creator/InStudioBulkUploadWorkspace.tsx#L39-L535)
   - **Root Cause:** `QuestionModal` did not pass `audience` or `topicId` to `InStudioBulkUploadWorkspace`, and `InStudioBulkUploadWorkspace` defaulted `classId = commonParameters?.classId || metadata?.classes?.[0]?.id || null` even when Aspirant was selected, dropped `exam_category_id` / `topic_id`, and ignored CSV/JSON `exam_category_name` / `topic_name` columns.
   - **Remediation:** Passed `audience` and `topicId` into `commonParameters`; updated `InStudioBulkUploadWorkspace` to respect track boundaries (`class_id: null` when Aspirant, `exam_category_id` & `topic_id` when applicable), parse `audience`, `class_name`, `exam_category_name`, `subject_name`, and `topic_name`, and remove blind fallback to `metadata?.classes?.[0]?.id` / `metadata?.subjects?.[0]?.id`.

2. **Defect #2 — Fast Bulk Entry Page (`/expert/question-bank/bulk-entry`) Missing Scoped Subject Mappings & Topic Persistence**
   - **Location:** [`BulkEntryClient.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/expert/question-bank/bulk-entry/BulkEntryClient.tsx#L29-L565)
   - **Root Cause:** `BulkEntryClient` still called the legacy Server Action metadata loader (`getQuestionMetadata()`) without storing `classSubjects` / `examCategorySubjects` into state, causing `<QuestionParametersPanel>` inside Fast Bulk Entry to show `"No subjects mapped to this Class yet"` once `0076` mappings exist. It also omitted `topicId` from form state, draft queue items, edit-draft hydration, and `bulkCreateQuestions` payloads.
   - **Remediation:** Switched metadata loading to REST `fetchTaxonomyMetadata()` (`@/lib/api/taxonomy`), stored `classSubjects` & `examCategorySubjects`, wired `topicId` across state/drafts/`QuestionParametersPanel`, and added `topic_id` + `exam_id` to submitted `payloadQuestions`.

3. **Defect #3 — Bulk Upload Modal Dropping `exam_category_name` & `topic_name` Columns**
   - **Location:** [`BulkQuestionUploadModal.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/question-bank/modals/BulkQuestionUploadModal.tsx#L51-L698)
   - **Root Cause:** Parsed CSV/JSON rows read `class_name`, `exam_name`, and `subject_name`, but omitted `exam_category_name` and `topic_name` from `ParsedQuestionRow` and `executeImport` payloads even though backend `bulkCreateQuestions` resolves both.
   - **Remediation:** Extracted `exam_category_name` and `topic_name` in row parsing/audience detection and forwarded them in `executeImport`.

---

## 13. Blocked and Unverified Items

1. **Live Supabase Migration `0076` Execution Status:** Cannot verify in sandbox (`ENOTFOUND db.oeqhtwianluoghquplkl.supabase.co`).
2. **Real PostgreSQL Execution of `getQuestionsList` Lateral Joins, `class_subjects`/`exam_category_subjects` Constraints & RLS Enforcement:** Verified in schema/SQL source and mocked tests only.
3. **Real Cloudflare R2 Binary Upload / Presigned GET Round-Trip & CORS Headers:** Proxy route & binary checks mocked in sandbox.
4. **Interactive Admin/Expert Browser Session & Session Expiry Cookie Rotation E2E:** Requires running frontend + backend servers with real Supabase Auth tokens.

---

## 14. Remaining Manual Staging Verification Steps

1. **Apply Migration `0076` in Staging DB (Explicitly Approved Run):**
   - Execute [`supabase/migrations/0076_taxonomy_hierarchy_mappings.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0076_taxonomy_hierarchy_mappings.sql) via Supabase CLI or SQL Editor.
   - Verify tables `public.class_subjects` & `public.exam_category_subjects`, `idx_question_topics_topic`, and `policy_*` RLS rules exist via `information_schema` / `pg_policies`.
2. **Map Legacy Subjects in Staging UI:**
   - Open Admin Question Bank → **Add Subject & Category (Taxonomy)** → map existing Subjects to target Student Classes and/or Aspirant Exam Categories.
3. **End-to-End Staging Smoke Tests:**
   - Create & edit Student (`Class -> Subject -> Topic`) and Aspirant (`Exam Category -> Subject -> Topic`) questions in Single Entry, Authoring Studio Bulk Entry, Studio Import, Fast Bulk Entry (`/expert/question-bank/bulk-entry`), and Bulk Upload Modal across Text-only, Image-only, and Text+Image modes.
   - Verify R2 diagram upload shows progress + inline preview, survives 30+ min presigned window re-hydration, and cleans up removed images on edit.
   - Filter Question Bank by Track → Class/Category → Subject → Topic and verify matching counts + child filter resets.
   - Log in as approved Expert and verify Mock Bucket + Question Queue submission (`pending_review`), author attribution (`name`, `avatarUrl`, `role`), `403` on Admin taxonomy endpoints, and Admin Review Queue moderation.

---

## 15. Final Production-Readiness Assessment

The Question Management codebase across **Phases 1–5** is **verified, consistent, and ready for staging deployment and validation**. Production rollout **must remain gated** behind executing [`supabase/migrations/0076_taxonomy_hierarchy_mappings.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0076_taxonomy_hierarchy_mappings.sql) against staging/production PostgreSQL, mapping existing Subjects to their parent Classes/Exam Categories, and completing the live authenticated R2/browser staging checklist in Section 14.
