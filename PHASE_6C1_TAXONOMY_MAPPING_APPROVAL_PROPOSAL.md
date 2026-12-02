# PREFIX4MOCK — PHASE 6C.1
## Taxonomy Mapping Analysis, Evidence Audit & E2E Test-Data Approval Proposal

**Status:** **`PHASE 6C.1 — APPROVAL PROPOSAL PREPARED`** *(Read-Only Analysis Only; Zero DB or R2 Writes Executed)*  
**Inspection Timestamp:** `2026-12-02T20:18:09+05:30`

---

## 1. Verified Staging Environment Identity (`FACT`)

Reconfirmed read-only directly against the staging database and workspace configuration:
- **Supabase Project Reference:** `oeqhtwianluoghquplkl` (confirmed dedicated STAGING, NOT production)
- **PostgreSQL Host & DB:** `db.oeqhtwianluoghquplkl.supabase.co` (`postgres`)
- **Migration `0076_taxonomy_hierarchy_mappings.sql` Status:** Applied (`run_at: 2026-12-02T14:31:41.666Z`)
- **Mapping Tables & RLS Status:**
  - `public.class_subjects`: exists, `rowsecurity = true`, policies `policy_class_subjects_select` (`SELECT`), `policy_class_subjects_write` (`ALL`)
  - `public.exam_category_subjects`: exists, `rowsecurity = true`, policies `policy_exam_category_subjects_select` (`SELECT`), `policy_exam_category_subjects_write` (`ALL`)

---

## 2. Actual Staging Taxonomy Inventory (`FACT`)

### 2.1 Student Classes (`8` Active)
1. `Class 5` (`class_5`, sort_order `5`)
2. `Class 6` (`class_6`, sort_order `6`)
3. `Class 7` (`class_7`, sort_order `7`)
4. `Class 8` (`class_8`, sort_order `8`)
5. `Class 9` (`class_9`, sort_order `9`)
6. `Class 10` (`class_10`, sort_order `10`)
7. `Class 11` (`class_11`, sort_order `11`)
8. `Class 12` (`class_12`, sort_order `12`)

### 2.2 Aspirant Exam Categories (`3` Active)
1. `Civil Services` (`civil_services` — parent exam: `UPSC`)
2. `Engineering` (`engineering` — parent exam: `JEE Main`)
3. `Medical` (`medical` — parent exam: `NEET`)

### 2.3 Existing Subjects (`10` Active) & Topic Inventory (`10` Active)
| Subject | Code | Seed / DB Description | Topic Count | Actual Topics in `public.topics` |
|---|---|---|---|---|
| **Physics** | `physics` | `Physics Subject` | **6** | `Mechanics` (root), `Electromagnetism` (root), `Kinematics` (parent: `Mechanics`), `Laws of Motion` (parent: `Mechanics`), `Projectile Motion` (parent: `Kinematics`), `Relative Velocity` (parent: `Kinematics`) |
| **Mathematics** | `mathematics` | `Mathematics Subject` | **4** | `Algebra` (root), `Calculus` (root), `Quadratic Equations` (parent: `Algebra`), `Complex Numbers` (parent: `Algebra`) |
| **Biology** | `biology` | `Biology Subject` | **0** | *(None currently)* |
| **Chemistry** | `chemistry` | `Chemistry Subject` | **0** | *(None currently)* |
| **Computer Science** | `computer_science` | `Computer Science & IT Fundamentals` | **0** | *(None currently)* |
| **Current Affairs** | `current_affairs` | `National & International Current Events` | **0** | *(None currently)* |
| **English** | `english` | `English Language & Lit` | **0** | *(None currently)* |
| **General Studies** | `general_studies` | `General Studies & Indian Polity` | **0** | *(None currently)* |
| **Logical Reasoning** | `logical_reasoning` | `Mental Ability & Logical Reasoning` | **0** | *(None currently)* |
| **Quantitative Aptitude** | `quantitative_aptitude` | `Mathematics & Quantitative Reasoning` | **0** | *(None currently)* |

---

## 3. Existing Database Usage Evidence Per Subject (`FACT`)

Read-only aggregation across `questions`, `question_subjects`, `question_exams`, `mocks`, `library_resources`, `expert_profiles`, and [`0039_onboarding_schema_and_taxonomy.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0039_onboarding_schema_and_taxonomy.sql):

| Subject | Question Usage (`question_subjects` + `questions`) | `mocks` Usage | `library_resources` / `expert_profiles` | Migration / Doc Notes |
|---|---|---|---|---|
| **Physics** | `20` questions total: `10` `student` + `Class 10`, `3` `student` + `class=null`, `7` `aspirant` + `exam_category=null` | `1` mock (`target_role=all`, `Class 10`, `Engineering`) | `0` library / `0` expert spec | Core subject with `6` Physics topics |
| **Biology** | `2` questions total: `1` `student` + `Class 5`, `1` `student` + `class=null` | `0` | `0` library / `0` expert spec | No topics; minimal test rows |
| **Chemistry** | `2` questions total: `2` `student` + `Class 10` + `exam_category=Engineering` *(mixed legacy artifact)* | `0` | `0` library / `0` expert spec | Legacy mixed `Class 10 + Engineering` rows |
| **Computer Science** | `6` questions total: `6` `student` + `Class 10` + `exam_category=Engineering` *(mixed legacy artifact)* | `0` | `0` library / `0` expert spec | Seeded in `0039` (`"for expert authoring and student tracks"`) |
| **Logical Reasoning** | `4` questions total: `4` `student` + `Class 10` + `exam_category=Engineering` *(mixed legacy artifact)* | `0` | `0` library / `0` expert spec | Seeded in `0039` (`"for expert authoring and student tracks"`) |
| **Mathematics** | `0` questions | `0` | `0` library / `0` expert spec | Has `4` Topics (`Algebra`, `Calculus`, etc.), no `questions` |
| **English** | `0` questions | `0` | `0` library / `0` expert spec | No DB usage evidence |
| **General Studies** | `0` questions | `0` | `0` library / `0` expert spec | Seeded in `0039` (`"General Studies & Indian Polity"`) |
| **Current Affairs** | `0` questions | `0` | `0` library / `0` expert spec | Seeded in `0039` (`"National & International Current Events"`) |
| **Quantitative Aptitude** | `0` questions | `0` | `0` library / `0` expert spec | Seeded in `0039` (`"Mathematics & Quantitative Reasoning"`) |

*(Note: `library_resources` has `0` subject-linked rows, `expert_profiles` has `0` `specialization_subject_id` links, and `0039_onboarding_schema_and_taxonomy.sql` contains no class-to-subject or exam-category-to-subject mapping table.)*

---

## 4. Evidence-Based Mapping Proposals (`PROPOSAL` — `PENDING ADMIN APPROVAL`)

### A. Proposed Student Track Mappings (`Subject -> Applicable Classes`)

| Subject | Proposed Classes | Supporting Database Evidence | Confidence | Reason for Uncertainty / Verification Note |
|---|---|---|---|---|
| **Physics** | Candidate: `Class 10` *(and optionally other classes — **NEEDS ADMIN CONFIRMATION**)* | `10` existing `student` questions explicitly linked to `Class 10`; `1` mock linked to `Class 10`; `6` active topics | **HIGH** (`Class 10`), **LOW** (other classes) | Database evidence exists only for `Class 10`; whether Physics applies to `Class 5`–`Class 9` or `Class 11`–`Class 12` is a product decision. |
| **Biology** | Candidate: `Class 5` *(other classes — **NEEDS ADMIN CONFIRMATION**)* | `1` existing `student` question linked to `Class 5` | **LOW** | Only `1` row references `Class 5` (`Class 5` is the first sort-order class in `classes`, so this may be a default test record). |
| **Chemistry** | Candidate: **NEEDS ADMIN CONFIRMATION** *(legacy rows show `Class 10`)* | `2` rows link `Class 10`, but both also carry mixed `exam_category=Engineering` | **LOW** | Mixed `Class 10 + Engineering` rows reflect pre-Phase 4 lack of track isolation, not verified intent. |
| **Computer Science** | Candidate: **NEEDS ADMIN CONFIRMATION** *(legacy rows show `Class 10`)* | `6` rows link `Class 10` alongside mixed `exam_category=Engineering`; `0039` comment mentions student tracks | **LOW** | Mixed track rows may come from verification/test fixtures where `Class 10` was defaulted. |
| **Logical Reasoning** | Candidate: **NEEDS ADMIN CONFIRMATION** | `4` rows link `Class 10` alongside mixed `exam_category=Engineering` | **LOW** | Unclear if Logical Reasoning is offered for school students (`Class 5`–`Class 12`) or Aspirants only. |
| **Mathematics** | Candidate: **NEEDS ADMIN CONFIRMATION** | `0` question links; `4` topics (`Algebra`, `Calculus`, `Complex Numbers`, `Quadratic Equations`) | **LOW** | Zero DB class usage evidence; platform curriculum scope across Classes 5–12 requires Admin decision. |
| **English** | Candidate: **NEEDS ADMIN CONFIRMATION** *(may remain unmapped)* | `0` question/mock/topic links | **LOW** | Zero DB usage evidence. |
| **General Studies** | Candidate: **NEEDS ADMIN CONFIRMATION** *(may remain unmapped for Student)* | `0` question/mock/topic links | **LOW** | Zero DB usage evidence; seed note mentions Indian Polity. |
| **Current Affairs** | Candidate: **NEEDS ADMIN CONFIRMATION** *(may remain unmapped for Student)* | `0` question/mock/topic links | **LOW** | Zero DB usage evidence. |
| **Quantitative Aptitude** | Candidate: **NEEDS ADMIN CONFIRMATION** *(may remain unmapped for Student)* | `0` question/mock/topic links | **LOW** | Zero DB usage evidence. |

### B. Proposed Aspirant Track Mappings (`Subject -> Applicable Exam Categories`)

| Subject | Proposed Exam Categories | Supporting Database Evidence | Confidence | Reason for Uncertainty / Verification Note |
|---|---|---|---|---|
| **Physics** | Candidate: **NEEDS ADMIN CONFIRMATION** *(note: `7` `aspirant` rows + `Engineering` mock)* | `7` `aspirant` Physics questions (`exam_category_id=null`), plus `1` mock with `Engineering` (`target_role=all`) | **MEDIUM** (`Engineering`), **LOW** (`Medical`) | Existing aspirant Physics questions have `exam_category_id = null`; `Medical` (`NEET`) has `0` DB linkage evidence. |
| **Chemistry** | Candidate: **NEEDS ADMIN CONFIRMATION** *(legacy rows mention `Engineering`)* | `2` rows with mixed `student` + `Class 10` + `Engineering` | **LOW** | Legacy mixed-track artifact cannot be auto-trusted as `Engineering`-only or `Medical`-included. |
| **Computer Science** | Candidate: **NEEDS ADMIN CONFIRMATION** *(or unmapped for Aspirant)* | `6` rows with mixed `student` + `Class 10` + `Engineering` | **LOW** | No clean `aspirant`-track row; requires Admin confirmation whether `Engineering` uses Computer Science. |
| **Logical Reasoning** | Candidate: **NEEDS ADMIN CONFIRMATION** | `4` rows with mixed `student` + `Class 10` + `Engineering` | **LOW** | `exam_categories` currently contains `Engineering`, `Medical`, `Civil Services`; applicability depends on Admin intent. |
| **Mathematics** | Candidate: **NEEDS ADMIN CONFIRMATION** | `0` questions; `4` Calculus/Algebra topics exist | **LOW** | Zero DB linkage evidence for `Engineering` / others. |
| **Biology** | Candidate: **NEEDS ADMIN CONFIRMATION** | `0` `aspirant` questions, `0` `Medical` links | **LOW** | Zero DB usage evidence for Aspirants. |
| **English** | Candidate: **NEEDS ADMIN CONFIRMATION** *(may remain unmapped)* | `0` links | **LOW** | Zero DB usage evidence. |
| **General Studies** | Candidate: **NEEDS ADMIN CONFIRMATION** *(may remain unmapped or map per Admin)* | `0` links | **LOW** | Zero DB usage evidence. |
| **Current Affairs** | Candidate: **NEEDS ADMIN CONFIRMATION** *(may remain unmapped or map per Admin)* | `0` links | **LOW** | Zero DB usage evidence. |
| **Quantitative Aptitude** | Candidate: **NEEDS ADMIN CONFIRMATION** *(may remain unmapped or map per Admin)* | `0` links | **LOW** | Zero DB usage evidence. |

---

## 5. Admin Approval Decision Matrix (`PENDING ADMIN APPROVAL`)

Please review and indicate for each Subject: **Approve / Modify / Reject / Keep Unmapped**. Zero mappings will be written until explicitly approved.

| # | Subject | Code | Existing DB Evidence Summary | Student Classes (`Class 5`–`Class 12`) — Fill/Confirm | Aspirant Categories (`Engineering`, `Medical`, `Civil Services`) — Fill/Confirm | Admin Decision |
|---|---|---|---|---|---|---|
| 1 | **Physics** | `physics` | `10` student Class 10 Qs, `3` unclassed student Qs, `7` aspirant Qs (`cat=null`), `1` mock (`Class 10`, `Engineering`), `6` topics | e.g. `Class 10` *(or specify list / unmapped)* | e.g. `Engineering` *(or specify list / unmapped)* | **PENDING** |
| 2 | **Chemistry** | `chemistry` | `2` mixed `Class 10 + Engineering` Qs, `0` topics | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |
| 3 | **Mathematics** | `mathematics` | `0` Qs, `4` topics (`Algebra`, `Calculus`, `Quadratic Equations`, `Complex Numbers`) | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |
| 4 | **Biology** | `biology` | `1` student `Class 5` Q, `1` unclassed student Q, `0` topics | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |
| 5 | **Computer Science** | `computer_science` | `6` mixed `Class 10 + Engineering` Qs, `0` topics | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |
| 6 | **Logical Reasoning** | `logical_reasoning` | `4` mixed `Class 10 + Engineering` Qs, `0` topics | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |
| 7 | **English** | `english` | `0` Qs, `0` topics | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |
| 8 | **General Studies** | `general_studies` | `0` Qs, `0` topics | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |
| 9 | **Current Affairs** | `current_affairs` | `0` Qs, `0` topics | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |
| 10 | **Quantitative Aptitude** | `quantitative_aptitude` | `0` Qs, `0` topics | *(Specify classes or Keep Unmapped)* | *(Specify categories or Keep Unmapped)* | **PENDING** |

---

## 6. Proposed Isolated E2E Test-Data Plan (`PROPOSAL` — `PENDING SEPARATE AUTHORIZATION`)

No test records or R2 files have been created. Upon separate explicit authorization for `p6c_` staging test data, only these minimal isolated records are proposed:

| # | Scenario | Proposed Record Identifier (`p6c_` Prefix) | Required Role | Required Taxonomy Prerequisite | Expected Verification Outcome | Requires R2 Media |
|---|---|---|---|---|---|---|
| 1 | **Student question creation (Text-only)** | `p6c_stu_text_q1` | Admin (`Rahul Admin`) | Approved Student `Class -> Subject -> Topic` (e.g., mapped Subject w/ Topic) | Created as `approved`, `question_target='student'`, `class_id` set, `exam_category_id=null`, `topic_id` persisted, edit modal hydrates all 4 fields | No |
| 2 | **Aspirant question creation** | `p6c_asp_text_q1` | Admin (`Rahul Admin`) | Approved Aspirant `Exam Category -> Subject -> Topic` | Created as `approved`, `question_target='aspirant'`, `exam_category_id` set, `class_id=null`, `topic_id` persisted, no Class leak | No |
| 3 | **Expert question creation & Admin review** | `p6c_exp_submit_q1` | Approved Expert (`Correction Expert 1`) -> Admin (`Rahul Admin`) | Approved Student or Aspirant mapping + Topic | Expert submit enters `pending_review`; invalid cross-track rejected `400`; Expert view & Admin queue show Expert creator + avatar/role; Admin approval preserves creator distinct from reviewer | No |
| 4 | **Admin question management (Update & Track Switch)** | Reuses `p6c_stu_text_q1` (temporary edit) or `p6c_admin_edit_q1` | Admin (`Rahul Admin`) | Both a Student & Aspirant mapping | Edit updates `subject_id`/`topic_id`; negative cross-track API call returns `400`; switching tracks clears stale parent column | No |
| 5 | **BulkEntryClient (`/expert/question-bank/bulk-entry`)** | `p6c_bulk_entry_stu_q1`, `p6c_bulk_entry_asp_q1` | Admin / Approved Expert | Approved Student + Aspirant mappings + Topic | Preserves audience, `class_id` / `exam_category_id`, `subject_id`, `topic_id`, 4 options & correct key, reload hydration intact | No |
| 6 | **BulkQuestionUploadModal (CSV/JSON)** | `p6c_upload_modal_valid_q1`, `p6c_upload_modal_invalid_row` | Admin (`Rahul Admin`) | Approved mapping w/ Category/Class/Subject/Topic names | Valid row imports with `exam_category_id` & `topic_id`; invalid cross-track/topic row rejected with accurate imported/skipped counts | No |
| 7 | **InStudioBulkUploadWorkspace (Studio Import Tab)** | `p6c_studio_import_asp_q1` | Admin (`Rahul Admin`) | Approved Aspirant `Exam Category -> Subject -> Topic` | Preserves Aspirant track without assigning fallback `class_id`, persists `exam_category_id` & `topic_id` | No |
| 8 | **Question filtering (UI + Backend)** | Queries filtering `p6c_*` + existing records | Admin (`Rahul Admin`) | Scoped mappings w/ multiple Topics/Classes | Selecting Class/Category scopes Subjects; selecting Subject scopes Topics; parent change resets child filter; backend returns exact matching rows | No |
| 9 | **Image-only upload** | `p6c_media_img_only_q1` (`p6c_stmt_only.png`) | Admin (`Rahul Admin`) | Approved Student/Aspirant mapping | `POST /api/media/upload` -> R2 key; upload progress & preview succeed; `statement` JSON stores durable `media_id` (no signed URL); reload resolves signed/public URL | **Yes (R2)** |
| 10 | **Text + Image upload** | `p6c_media_mixed_q1` (`p6c_stmt_mixed.png`) | Admin (`Rahul Admin`) | Approved Student/Aspirant mapping | Text + statement image uploaded & previewed together; reload hydrates both text and durable media | **Yes (R2)** |
| 11 | **Option image upload** | `p6c_media_opt_img_q1` (`p6c_opt_a.png`) | Admin (`Rahul Admin`) | Approved Student/Aspirant mapping | Option `A` image uploads via R2 proxy, persists `media_id` on `question_options`, renders on View & Edit reload | **Yes (R2)** |
| 12 | **Explanation image upload** | `p6c_media_exp_img_q1` (`p6c_exp.png`) | Admin (`Rahul Admin`) | Approved Student/Aspirant mapping | Explanation diagram uploads via R2 proxy, links in `question_media`, hydrates in View/Edit modal | **Yes (R2)** |
| 13 | **Media edit, replace & reload hydration** | `p6c_media_img_only_q1` (replace `p6c_stmt_only.png` with `p6c_stmt_replaced.png`) | Admin (`Rahul Admin`) | Same question from Scenario 9 | Replace updates `media_id`, removes old orphaned `question_media` + R2 object post-commit, fresh signed URL resolves after reload | **Yes (R2)** |
| 14 | **Authentication, RBAC & RLS live enforcement** | No persistent data (`401`/`403` probe + RLS read/write check via `SET LOCAL ROLE` rollback-only transaction or API calls) | Unauthenticated, Expert (`Correction Expert 1`), Admin (`Rahul Admin`) | N/A | Unauthenticated API -> `401` JSON; Expert taxonomy CRUD / approve -> `403`; backend rejects mismatched Class–Subject–Topic -> `400`; direct authenticated non-admin DB write blocked by RLS | No |

---

## 7. Proposed Cleanup Strategy (`PROPOSAL` — `SEPARATE APPROVAL REQUIRED AFTER PHASE 6C`)

All staging test artifacts created during authorized Phase 6C testing will be logged deterministically before any deletion:
1. **Tracked Artifact Inventory Format:**
   - **Questions (`public.questions.id` & `question_code`):** Every row whose statement/code matches `p6c_%`.
   - **Dependent Question Child Tables:**
     - `public.question_options` (`WHERE question_id IN (...)`)
     - `public.question_subjects` (`WHERE question_id IN (...)`)
     - `public.question_topics` (`WHERE question_id IN (...)`)
     - `public.question_exams` (`WHERE question_id IN (...)`)
     - `public.question_reviews` (`WHERE question_id IN (...)`)
   - **Database Media Rows (`public.question_media`):** Exact `id` and `storage_key` values linked to `p6c_%` questions (or uploaded during Phase 6C).
   - **Cloudflare R2 Storage Objects (`prefix4mock` bucket):** Exact `storage_key` paths (`questions/<context>/...`) returned by `/api/media/upload`.
   - **Taxonomy Mappings (`public.class_subjects`, `public.exam_category_subjects`):**
     - Approved real Subject mappings (`Section 5`) are **retained permanently** as production-aligned staging configuration unless you specify temporary test-only rows (`p6c_*` test subjects/topics, if any, listed separately).
2. **Cleanup Execution Rule:** Cleanup scripts will **NOT** execute automatically; an exact cleanup inventory + SQL/R2 deletion plan will be presented at the end of Phase 6C for your explicit separate sign-off.

---

## 8. Unresolved Questions & Blockers

1. **Decision Required (Gate 1A):** Which Student Classes (`Class 5`–`Class 12`) and Aspirant Exam Categories (`Engineering`, `Medical`, `Civil Services`) should each of the `10` existing Subjects be mapped to (or kept unmapped)? *(Must provide explicit decisions before running any mapping write.)*
2. **Authorization Required (Gate 1B):** Do you authorize creating isolated `p6c_*` test questions (`~10`–`12` records) and uploading `~5` small PNG test images to Cloudflare R2 (`prefix4mock` bucket) on staging `oeqhtwianluoghquplkl` during Phase 6C?
