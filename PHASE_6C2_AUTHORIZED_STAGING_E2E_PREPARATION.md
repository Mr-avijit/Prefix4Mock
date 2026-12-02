# PREFIX4MOCK — PHASE 6C.2
## Authorization Acknowledgement, Safe Mapping-Independent Staging Tests & Artifact Ledger

**Status:** **`PHASE 6C.2 — SAFE STAGING PREP COMPLETE (GATE 1A PENDING)`**  
**Execution Timestamp:** `2026-12-02T20:38:13+05:30` (`2026-12-02T15:08:13Z`)  
**Target Staging Project:** `oeqhtwianluoghquplkl` (`db.oeqhtwianluoghquplkl.supabase.co`, bucket `prefix4mock`)

---

## 1. Gate & Cleanup Authorization Status

| Control Gate | Status | Scope & Binding Constraint |
|---|---|---|
| **Gate 1A — Subject Mapping Approval** | **PENDING** | Zero `class_subjects` (`0`) and zero `exam_category_subjects` (`0`) rows created. No validation bypassed and no dummy mappings inserted. |
| **Gate 1B — Isolated `p6c_*` Data & R2 Media** | **APPROVED** | Executed 5 isolated `p6c_*` PNG uploads via live `/api/media/upload` proxy to R2 `prefix4mock` (`question_id = null`, zero dummy `questions` rows created). |
| **Cleanup Execution** | **NOT AUTHORIZED** | Zero `DELETE` operations performed against `questions`, `question_media`, or R2 `prefix4mock`. Retained all created artifacts in the Cleanup Inventory below. |

---

## 2. Mandatory Pre-Execution Checks

| # | Check | Status | Verified Evidence |
|---|---|---|---|
| 1 | Active Supabase Project Reference | **PASSED** | `oeqhtwianluoghquplkl` (`backend/.env` `SUPABASE_URL` & `DATABASE_URL`) |
| 2 | Dedicated Staging Environment Identity | **PASSED** | Host `db.oeqhtwianluoghquplkl.supabase.co` (`postgres`), baseline `questions = 250`, `question_media = 3` |
| 3 | Migration `0076` & Mapping Tables | **PASSED** | `0076_taxonomy_hierarchy_mappings.sql` applied (`2026-12-02T14:31:41.666Z`); `class_subjects` (`rowsecurity = true`, `0` rows) & `exam_category_subjects` (`rowsecurity = true`, `0` rows) |
| 4 | Cloudflare R2 Bucket Identity | **PASSED** | `R2_BUCKET_NAME = prefix4mock` (`HeadBucketCommand` HTTP `200 OK`, `0` pre-existing `p6c_` keys) |
| 5 | Staging Test Accounts Availability | **PASSED** | Admin: `Rahul Admin` (`f7167705-38e7-4c4e-ab0e-cba9441f55d6`); Verified Expert 1: `Correction Expert 1` (`e404b94c-d121-4644-825c-eb40131e0704`); Verified Expert 2: `Correction Expert 2` (`a72e6d80-0c0a-46c2-b7a9-04cd2da59d23`); Pending Expert: `Phase 3 Expert` (`ab5708e7-2b51-4c98-ba22-7bb2dbf24cc4`); Student: `Correction Student` (`b219dfdf-4916-4f57-abcc-358aaf599484`) |
| 6 | Staging Servers & Upload Dependencies | **PASSED** | Next.js frontend `http://localhost:3000` (`200 OK`), Express backend `http://localhost:4000/api/health` (`200 OK`); [`uploadDirect`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/media.controller.ts#L97-L283) supports standalone pre-question upload (`question_id = null`) without creating invalid `questions` rows; [`validateQuestionTaxonomyHierarchy`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/questionTaxonomy.ts#L120-L245) enforces track & topic integrity |

---

## 3. Mapping-Independent Verification Results

*(Note: Live HTTP probes used `http://localhost:3000/api/*` through the Next.js rewrite proxy with real `SessionService` DB-backed `app_access_token` cookies and `Origin: http://localhost:3000`; temporary verification sessions were revoked with `is_revoked = true` and zero rows were deleted.)*

### 3.1 Auth, RBAC, RLS, CSRF & Negative Taxonomy Validation

| Test Case | Status | Observed Result |
|---|---|---|
| Unauthenticated API rejection across all 8 endpoints (`GET /api/questions`, `/metadata`, `/stats`, `POST /api/questions`, `/bulk`, `POST /api/media/upload`, `/request-upload`, `GET /api/media/url`) | **PASSED** | All 8 requests returned HTTP `401`. |
| RLS on `public.class_subjects` & `public.exam_category_subjects` (`BEGIN; SET LOCAL ROLE authenticated; ... ROLLBACK;`) | **PASSED** | `SELECT` succeeded (`0` rows); direct non-admin `INSERT` blocked by PostgreSQL RLS (`42501`). |
| Student role (`Correction Student`) blocked on Question Bank & media upload | **PASSED** | `GET /api/questions` -> `403`, `GET /api/questions/metadata` -> `403`, `POST /api/media/upload` -> `403`. |
| Unverified Expert (`Phase 3 Expert`, `verification_status: pending`) blocked by `requireExpertApproved` | **PASSED** | `POST /api/media/upload` -> `403`, `POST /api/questions` -> `403`. |
| Verified Expert (`Correction Expert 1`) read access vs Admin-only guards | **PASSED** | `GET /api/questions/metadata` -> `200`, `GET /api/questions` -> `200`; `POST /api/questions/taxonomy/subject` -> `403`, `PATCH /api/questions/.../status` -> `403`. |
| Cookie CSRF defense on mutating request from untrusted `Origin` | **PASSED** | `POST /api/media/request-upload` with `Origin: https://untrusted.example.com` -> `403`. |
| Admin Question Metadata & Author Identity hydration (`GET /api/questions/metadata`, `GET /api/questions`) | **PASSED** | `metadata` returned `200` (`classes: 8`, `examCategories: 3`, `subjects: 10`, `classSubjects: []`, `examCategorySubjects: []`); question list returned `200` with `author.name` & `author.role` populated (`p5_admin_browser_77217b User (admin)`). *(Note: an internal script assertion initially flagged because `mappingsAvailable` is private to `loadTaxonomyHierarchyMappingsSafe()` and intentionally omitted from the public `/metadata` response shape.)* |
| Cross-track & Topic-ownership negative validation (`POST /api/questions`) | **PASSED** | Student+ExamCategory -> `400` (`"Student questions cannot be linked to an Exam Category or Competitive Exam."`); Aspirant+Class -> `400` (`"Aspirant questions cannot be linked to a Student Academic Class."`); Physics+Algebra (`Mathematics` topic) -> `400` (`"Selected Topic does not belong to the chosen Subject."`). `questions` table unchanged (`250` rows). |

### 3.2 Media Pipeline Validation & Isolated `p6c_*` R2 Uploads

| Test Case | Status | Observed Result |
|---|---|---|
| Reject invalid MIME type (`Content-Type: text/plain`, `p6c_bad_mime.png`) | **PASSED** | Returned HTTP `400`; 0 R2/DB writes. |
| Reject unsupported extension (`Content-Type: image/png`, `p6c_bad_ext.svg`) | **PASSED** | Returned HTTP `400`; 0 R2/DB writes. |
| Reject empty 0-byte upload (`p6c_empty.png`) | **PASSED** | Returned HTTP `400`; 0 R2/DB writes. |
| Reject oversize >5 MB upload (`5 MB + 64 B`, `p6c_oversize.png`) | **PASSED** | Returned HTTP `413`; 0 R2/DB writes. |
| Presigned key generation (`POST /api/media/request-upload`, `p6c_presign_probe.png`, `context=statement`) | **PASSED** | Returned HTTP `200` with user-bound key `questions/statement/YYYY/MM/u_f7167705-38e7-4c4e-ab0e-cba9441f55d6_<uuid>.png`; 0 DB/R2 writes. |
| **Defect:** Spoofed non-image bytes with valid PNG headers (`Content-Type: image/png`, `p6c_spoof.png`) | **FAILED** | Returned HTTP **`500`** instead of `400`. [`verifyAndOptimizeBuffer`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/storage.service.ts#L475-L480) passes buffer to `sharp(buffer).metadata()`, which throws an unsupported-format error lacking `statusCode` or `"Invalid image binary"`, hitting the `500` catch fallback in [`uploadDirect`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/media.controller.ts#L274-L280). *(0 R2/DB writes occurred; code left unmodified per Phase 6C.2 read/prep scope.)* |
| Upload #1: `p6c_stmt_only.png` (`statement`, Admin) + R2 `HeadObject`/Sharp + `GET /api/media/:id/url` | **PASSED** | HTTP `200`, persisted in `question_media` (`question_id = null`), R2 `prefix4mock` verified (`120x60` PNG, `196` bytes), signed GET URL HTTP `200`. |
| Upload #1 Idempotency Replay (`X-Upload-Idempotency-Key` retry) | **PASSED** | Returned HTTP `200` with identical `id` (`23c71f79-8eed-4c2f-bc13-c4a39c4b9819`) and `storageKey`; no duplicate R2 object or DB row. |
| Upload #2: `p6c_stmt_mixed.png` (`statement`, Admin) + R2 `HeadObject`/Sharp + signed GET | **PASSED** | HTTP `200`, R2 `prefix4mock` verified (`120x60` PNG, `196` bytes), signed GET URL HTTP `200`. |
| Upload #3: `p6c_opt_a.png` (`option`, Admin) + R2 `HeadObject`/Sharp + signed GET | **PASSED** | HTTP `200`, R2 `prefix4mock` verified (`120x60` PNG, `196` bytes), signed GET URL HTTP `200`. |
| Upload #4: `p6c_exp.png` (`explanation`, Admin) + R2 `HeadObject`/Sharp + signed GET | **PASSED** | HTTP `200`, R2 `prefix4mock` verified (`120x60` PNG, `195` bytes), signed GET URL HTTP `200`. |
| Upload #5: `p6c_stmt_replaced.png` (`statement`, Verified Expert 1) + R2 `HeadObject`/Sharp + signed GET | **PASSED** | HTTP `200`, R2 `prefix4mock` verified (`120x60` PNG, `196` bytes), signed GET URL HTTP `200`. |
| Private unattached media IDOR check (`GET /api/media/0722c9ae-73f7-4b4f-b495-b20e304ce9fd/url`) | **PASSED** | `Correction Expert 2` blocked (`403`); creator `Correction Expert 1` (`200`) & `Rahul Admin` (`200`) allowed. |
| Staging isolation invariant (`class_subjects=0`, `exam_category_subjects=0`, `questions=250`, `question_media=8`) | **PASSED** | `p6c_q_count = 0`, `p6c_qm_count = 5`, zero unapproved mappings or dummy questions created. |

---

## 4. Authorized Test Artifact Ledger & Cleanup Inventory (NO CLEANUP EXECUTED)

Cleanup is **NOT AUTHORIZED**. All `5` `question_media` rows and `5` Cloudflare R2 objects remain retained in staging `oeqhtwianluoghquplkl` / bucket `prefix4mock`:

| # | Test Identifier | Context | Uploader (`created_by`) | `question_media.id` | R2 `storage_key` (`prefix4mock`) | MIME / Size / Dim | `question_id` | Timestamp (UTC) |
|---|---|---|---|---|---|---|---|---|
| 1 | `p6c_stmt_only` (`p6c_stmt_only.png`) | `statement` | `Rahul Admin` (`f7167705-38e7-4c4e-ab0e-cba9441f55d6`) | `23c71f79-8eed-4c2f-bc13-c4a39c4b9819` | `questions/statement/2026/12/u_f7167705-38e7-4c4e-ab0e-cba9441f55d6_568acde6-6537-4ca8-a423-91fe99b12925.png` | `image/png` / `196 B` / `120x60` | `null` | `2026-12-02T15:06:57.047Z` |
| 2 | `p6c_stmt_mixed` (`p6c_stmt_mixed.png`) | `statement` | `Rahul Admin` (`f7167705-38e7-4c4e-ab0e-cba9441f55d6`) | `ca704bc1-e114-4c16-b4c4-57ea8ada5abc` | `questions/statement/2026/12/u_f7167705-38e7-4c4e-ab0e-cba9441f55d6_9f8efc51-a69d-44a8-a04e-25186184e405.png` | `image/png` / `196 B` / `120x60` | `null` | `2026-12-02T15:06:59.685Z` |
| 3 | `p6c_opt_a` (`p6c_opt_a.png`) | `option` | `Rahul Admin` (`f7167705-38e7-4c4e-ab0e-cba9441f55d6`) | `9c34d980-c51d-4e3b-81ff-325e3e211fe3` | `questions/option/2026/12/u_f7167705-38e7-4c4e-ab0e-cba9441f55d6_3ea1616d-5cfe-4f1f-9ed5-dcdfbe267f77.png` | `image/png` / `196 B` / `120x60` | `null` | `2026-12-02T15:07:01.749Z` |
| 4 | `p6c_exp` (`p6c_exp.png`) | `explanation` | `Rahul Admin` (`f7167705-38e7-4c4e-ab0e-cba9441f55d6`) | `2b7b844e-ba95-4753-b454-d8237644cc8d` | `questions/explanation/2026/12/u_f7167705-38e7-4c4e-ab0e-cba9441f55d6_fcd1d1e5-b0a9-4083-9828-6b455923f3c2.png` | `image/png` / `195 B` / `120x60` | `null` | `2026-12-02T15:07:03.547Z` |
| 5 | `p6c_stmt_replaced` (`p6c_stmt_replaced.png`) | `statement` | `Correction Expert 1` (`e404b94c-d121-4644-825c-eb40131e0704`) | `0722c9ae-73f7-4b4f-b495-b20e304ce9fd` | `questions/statement/2026/12/u_e404b94c-d121-4644-825c-eb40131e0704_857735cb-fd87-4732-b606-8c8b2b0ab875.png` | `image/png` / `196 B` / `120x60` | `null` | `2026-12-02T15:07:06.154Z` |

- **`questions` / child tables created:** `0` (`p6c_q_count = 0`).
- **Temporary verification sessions revoked:** `5` rows in `public.user_sessions` marked `is_revoked = true` (`0` deletions).

---

## 5. Blocked & Not-Run Mapping-Dependent Scenarios (Pending Gate 1A)

All question creation, bulk import, UI filtering, and question-attached media edit/replace tests from [PHASE_6C1_TAXONOMY_MAPPING_APPROVAL_PROPOSAL.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_6C1_TAXONOMY_MAPPING_APPROVAL_PROPOSAL.md) remain held back until Gate 1A is decided:

| Scenarios | Status | Blocking Dependency |
|---|---|---|
| `#1` Student question creation (`p6c_stu_text_q1`) & reload hydration | **BLOCKED** | Requires approved `Class -> Subject` mapping in `class_subjects`. |
| `#2` Aspirant question creation (`p6c_asp_text_q1`) & reload hydration | **BLOCKED** | Requires approved `Exam Category -> Subject` mapping in `exam_category_subjects`. |
| `#3` Expert question creation (`p6c_exp_submit_q1`) & Admin approval preserving author identity | **BLOCKED** | Requires at least one approved `Class -> Subject` or `Exam Category -> Subject` mapping. |
| `#4` Admin question edit & track-switch hierarchy enforcement | **BLOCKED** | Requires both Student & Aspirant approved Subject mappings. |
| `#5` `BulkEntryClient` (`/expert/question-bank/bulk-entry`) E2E flow | **BLOCKED** | Requires approved Student + Aspirant mappings + Topic. |
| `#6` `BulkQuestionUploadModal` CSV/JSON valid/invalid import | **BLOCKED** | Requires approved Subject/Category/Class names + Topic. |
| `#7` `InStudioBulkUploadWorkspace` Studio Import preserving Aspirant track | **BLOCKED** | Requires approved Aspirant `Exam Category -> Subject -> Topic`. |
| `#8` Dependent UI + backend question filtering cascade | **BLOCKED** | Requires populated `class_subjects` & `exam_category_subjects` mappings. |
| `#9`–`#12` Question-attachment, View/Edit modal media hydration (`p6c_stmt_only.png`, `p6c_stmt_mixed.png`, `p6c_opt_a.png`, `p6c_exp.png`) | **BLOCKED** *(standalone R2 upload sub-step **PASSED**)* | Attachment to real `p6c_*` questions requires approved taxonomy mappings; uploaded `question_media` IDs are ready to bind. |
| `#13` Media replace & orphan cleanup check (`p6c_stmt_only.png` -> `p6c_stmt_replaced.png`) | **BLOCKED** | Requires existing `p6c_*` question + explicit edit lifecycle; also must respect cleanup restriction until authorized. |
| `#14` Full RBAC, RLS & invalid mapped Subject rejection | **NOT RUN** *(unauth/RBAC/RLS/cross-track checks **PASSED**)* | Negative check of *mapped* Subject assigned to wrong Class/Category requires active `class_subjects` / `exam_category_subjects` rows. |
| Real Chrome Browser UI E2E across `/admin/question-bank` & `/expert/question-bank` | **NOT RUN** | Deferred to post-Gate-1A Phase 6C full browser + API E2E pass. |

---

## 6. Exact Remaining Admin Decisions Required to Unblock Phase 6C

Please provide explicit decisions (**Student Classes `Class 5`–`Class 12` or Unmapped**, and **Aspirant Categories `Engineering`, `Medical`, `Civil Services` or Unmapped**) for each of the `10` Subjects in staging:
1. **Physics** (`physics`) — *(Candidate evidence: `Class 10` [HIGH], `Engineering` [MEDIUM])*
2. **Chemistry** (`chemistry`)
3. **Mathematics** (`mathematics`) — *(4 active topics: `Algebra`, `Calculus`, `Quadratic Equations`, `Complex Numbers`)*
4. **Biology** (`biology`)
5. **Computer Science** (`computer_science`)
6. **Logical Reasoning** (`logical_reasoning`)
7. **English** (`english`)
8. **General Studies** (`general_studies`)
9. **Current Affairs** (`current_affairs`)
10. **Quantitative Aptitude** (`quantitative_aptitude`)

*(Optional defect follow-up: confirm whether to fix the `500` vs `400` status code on spoofed magic-byte buffers in `MediaController.uploadDirect` before resuming Phase 6C.)*
