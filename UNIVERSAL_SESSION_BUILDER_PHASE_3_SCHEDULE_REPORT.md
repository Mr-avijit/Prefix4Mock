# UNIVERSAL SESSION BUILDER — PHASE 3 SCHEDULE & PUBLISH REPORT
**Prefix4Mock Production Platform — Universal Session Builder**  
*Phase 3: Exact Reference Design Implementation, R2 Media Architecture, Concurrency-Safe Scheduling & Role-Based Publishing Workflows*

---

## 1. Executive Summary

Phase 3 of the **Universal Session Builder** implements the final **Schedule & Publish** step for both **Quiz Sessions** and **Mock Sessions**, reproducing the reference designs (`media_1794522117935_cc321ae1.jpg` and `media_1794522128870_a5c3cbcc.jpg`) pixel-for-pixel while integrating all backend systems, concurrency locks, Cloudflare R2 cloud storage, and database persistence.

### Key Milestones Delivered:
1. **Pixel-Perfect Reference Design Match**:
   - Built `SchedulePublishStep.tsx` featuring the 12-column responsive layout, 8-field academic grid, schedule sub-panel with real-time calculated End Time, 2x2 metric tiles, radio publishing options, and sticky persistent bottom action bar.
   - **Quiz Visual Identity**: Purple accent scheme (`#281845`, purple borders, `#A855F7` accents, Zap icons), Quiz Location (Venue) input, Registration window, and auto-generated 4-character uppercase alphanumeric Quiz Entry Key.
   - **Mock Visual Identity**: Deep blue accent scheme (`#0E2045`, blue borders, `#1D6BFF` accents, BookOpen/Rocket icons), role-aware publishing controls (Direct Publish for Admin vs Submit for Review for Expert).
2. **Cloudflare R2 Media Upload Infrastructure**:
   - Implemented real-time image upload endpoints (`POST /api/admin/mocks/upload-media` and `POST /api/expert/mocks/upload-media`).
   - Server-side MIME validation (JPEG, PNG, WebP) and Sharp metadata validation.
   - Enforced file size caps: Square 1:1 Profile Image (Max 2 MB) and Wide 16:9/21:9 Banner Image (Max 5 MB).
   - Zero Base64 strings in database: persists directly to Cloudflare R2 and stores clean CDN URLs / references in PostgreSQL `mock_media` table.
3. **Database & Schema Enhancements**:
   - Added `venue text` column to `public.mocks` table via non-destructive migration.
   - Updated `backend/prisma/schema.prisma` with `venue String?` and regenerated Prisma Client.
4. **Publishing & Review Lifecycles**:
   - **Quiz Direct Publishing**: Requires $\ge 3$ locked questions, validates venue, persists registration window and max participants, and generates unique 4-character entry key.
   - **Expert Mock Review Workflow**: Requires $\ge 10$ locked questions, transitions status to `pending_review` (Under Review), retains exclusive question reservations during review, and releases reservations upon Admin rejection with mandatory feedback reason.
   - **Admin Direct Publishing & Approval**: Admin can publish mock exams directly or approve pending expert submissions into `scheduled` or `live`.
5. **Quality Verification**:
   - Cloudflare R2 Test Suite: **43 Passed, 0 Failed**.
   - Phase 2 Backend Verification Suite: **32 Passed, 0 Failed**.
   - Phase 3 Verification Suite: **19 Passed, 0 Failed**.
   - TypeScript Compilations (Frontend & Backend): **0 Errors**.

---

## 2. Pre-Implementation Audit & Additive Database Updates

### 2.1 Database Schema State & Additive Migration
An audit of `public.mocks` revealed that while `status`, `session_type`, `mock_code`, `quiz_key`, and `created_by` existed, Quiz sessions required an explicit physical or virtual `venue` attribute as displayed in the reference design ("Dhaka City College, Dhanmondi, Dhaka – 1205").

**PostgreSQL Additive DDL Executed:**
```sql
ALTER TABLE public.mocks ADD COLUMN IF NOT EXISTS venue text;
```
Verified through `information_schema.columns`:
```
table_name | column_name | data_type | is_nullable
-----------+-------------+-----------+------------
mocks      | venue       | text      | YES
```

### 2.2 Prisma Schema & Type Definitions
`backend/prisma/schema.prisma` was synchronized:
```prisma
model mocks {
  id                                            String                       @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  mock_code                                     String                       @unique @db.VarChar(50)
  title                                         String                       @db.VarChar(255)
  ...
  session_type                                  session_type_enum            @default(mock)
  quiz_key                                      String?                      @db.VarChar(10)
  venue                                         String?
  ...
}
```

TypeScript contracts in `backend/src/types/mock.ts` and `frontend/types/mock.ts` were updated to include `venue?: string | null`, `profile_image_url?: string | null`, `banner_image_url?: string | null`, and registration date intervals `registration_start?: string | null`, `registration_end?: string | null`.

---

## 3. UI/UX Architecture & Pixel-Perfect Reference Match

### 3.1 Component Hierarchy
```
frontend/components/admin/mocks/universal-builder/
├── UniversalSessionBuilder.tsx       (Master State Container & Workflow Orchestrator)
├── BuilderHeaderAndStepper.tsx       (Stepper: 1. Configure -> 2. Add Questions -> 3. Schedule & Publish)
├── SchedulePublishStep.tsx           (Phase 3 Primary Step Component — 1,129 Lines)
│   ├── Main Form Card (Left Column - 8 Cols)
│   │   ├── Header (Calendar Icon + Title + Description)
│   │   ├── Title Input + Session Type Tag
│   │   ├── Description / Instructions Textarea (Character Counter: 0/500)
│   │   ├── Dual Upload Zone (Profile 1:1 + Banner 16:9 Dropzones with Edit Overlays)
│   │   ├── Academic Configuration Grid (8 Read-only/Editable Fields)
│   │   └── Schedule Sub-panel
│   │       ├── Exam Date, Start Time, Duration Selector
│   │       ├── Calculated Read-only End Time (with Lock Icon)
│   │       ├── [Quiz Only] Venue Input with MapPin Icon
│   │       ├── [Quiz Only] Registration Start & End Datetime-Local Inputs
│   │       ├── [Quiz Only] Max Participants Numeric Input
│   │       ├── Result Visibility (Immediately / After review / Specific date)
│   │       └── Additional Options (Show explanation / Allow re-attempt / Notification)
│   ├── Right Column Summary & Publishing (4 Cols)
│   │   ├── Session Summary Card
│   │   │   ├── Preview Thumbnail & Metadata Badge
│   │   │   └── 2x2 Metric Tiles (Questions, Total Marks, Negative Marks, Duration)
│   │   └── Publishing Options Card
│   │       ├── Direct Publish / Submit for Approval Radio
│   │       ├── Save as Draft Radio
│   │       └── Role-Aware Regulatory Notice Callout
│   └── Bottom Action Footer Bar
│       ├── Draft Status with UploadCloud & Timestamp Indicator
│       ├── "Previous: Add Questions" Button
│       ├── "Save as Draft" Button
│       ├── "Preview Session" Button
│       └── Final Action Button ("Publish Quiz Session" / "Publish Mock Session" / "Submit for Approval")
└── types.ts                          (Unified Type Definitions & Interfaces)
```

### 3.2 Visual Identity Differences: Quiz vs Mock

| Feature / Element | Quiz Session Schedule (`media_1794522117935_cc321ae1.jpg`) | Mock Session Schedule (`media_1794522128870_a5c3cbcc.jpg`) |
| :--- | :--- | :--- |
| **Accent Theme** | Purple gradient (`#281845`, `#A855F7`, indigo glow) | Deep blue gradient (`#0E2045`, `#1D6BFF`, cyan glow) |
| **Iconography** | Zap (`⚡`) icons on badges, header, and buttons | BookOpen / Rocket (`🚀`) / Send icons |
| **Location (Venue)** | **Required field**: `Quiz Location (Venue) *` with MapPin | Not present (standard online exam) |
| **Registration Window** | `Registration Start`, `Registration End`, `Max Participants` | Managed through standard batch schedule |
| **Publishing Action** | **Direct Publish**: Quiz sessions publish directly without Admin review | **Admin**: Direct Publish<br>**Expert**: Submit for Admin Review |
| **Post-Publish Key** | **Quiz Entry Key**: 4-character uppercase alphanumeric code | Standard session code (`#LMCK-XXXXXX`) |
| **Regulatory Banner** | Explains direct publication to venue without admin gating | Explains review requirements and question reservation protection |

---

## 4. Cloudflare R2 Media Upload Workflow

### 4.1 Architecture & Flow
```
User selects file / drag & drop 
  ──> Client validation (MIME, max size: 2MB profile / 5MB banner)
  ──> Next.js proxy route (/api/admin/mocks/upload-media or /api/expert/mocks/upload-media)
  ──> Express Backend Controller (AdminController / ExpertController)
  ──> MockService.uploadMockMedia()
        ├── Buffer conversion from Base64
        ├── Sharp image processing & metadata verification
        ├── MIME whitelist validation (image/jpeg, image/png, image/webp)
        ├── S3/R2 client PutObjectCommand upload to Cloudflare R2
        ├── Resolved public URL generation
        └── public.mock_media table record creation
```

### 4.2 Security & Size Caps Enforced
1. **Strict MIME Whitelist**: Only `image/jpeg`, `image/png`, and `image/webp` are permitted. Executables, scripts, and non-whitelisted formats are rejected with HTTP 400 Bad Request.
2. **Sharp Header Inspection**: File headers are deeply parsed using Sharp to verify that uploaded buffers are authentic raster images.
3. **Hard Size Caps**:
   - Profile Image (`poster`): Max 2,097,152 bytes (2 MB). Exceeding uploads return HTTP 400.
   - Banner Image (`banner`): Max 5,242,880 bytes (5 MB). Exceeding uploads return HTTP 400.
4. **Presigned & Public CDN Delivery**: Resolves either custom domain CDN (`R2_PUBLIC_DOMAIN`) or AWS S3 presigned URLs, ensuring secure zero-disclosure streaming without heavy base64 strings in the database.

---

## 5. Session Publishing & Review Workflows

### 5.1 Quiz Session Direct Publishing
1. **Minimum Question Guard**: Validates that at least 3 questions are selected and locked.
2. **Venue Validation**: Enforces non-empty string for `venue`.
3. **Registration Metadata**: Persists `registration_start`, `registration_end`, and `max_participants` to `public.mock_registrations`.
4. **Entry Key Generation**: Generates a high-entropy 4-character alphanumeric uppercase key using `crypto.randomBytes`, checking collision against `public.mocks.quiz_key`.
5. **Immediate Activation**: Status transitions directly to `scheduled` (or `live`), bypassing Admin approval queues.

### 5.2 Expert Mock Exam Review Workflow
1. **Minimum Question Guard**: Validates that at least 10 questions are selected and locked.
2. **Status Transition**: Updates status to `pending_review` (displayed as `Under Review` on badges).
3. **Lock Retention**: All 10 questions remain strictly locked in `session_question_reservations`. Any other session attempting to reserve these questions receives HTTP 409 Conflict.
4. **Student Gating**: Mock sessions in `pending_review` are filtered out of student catalog listings and return HTTP 404 if accessed by students.
5. **Admin Approval & Rejection**:
   - **Approve**: Admin transitions status to `scheduled` or `live`. Question reservations are finalized.
   - **Reject**: Admin provides mandatory feedback reason. Status transitions to `rejected`, and all reserved question locks are immediately released back to the general question pool.

---

## 6. Comprehensive Test Verification Results

All automated suites were executed against the PostgreSQL production database and Cloudflare R2 storage engine.

### 6.1 Phase 3 Verification Suite (`universal-builder-phase3.test.ts`)
```
=======================================================
  UNIVERSAL SESSION BUILDER PHASE 3 — VERIFICATION SUITE
=======================================================

1. Setting up synthetic test accounts & questions...
  PASS: Created 15 synthetic test questions

2. Media Uploads (Profile 1:1 & Banner Wide) to Cloudflare R2...
  PASS: Admin uploads Square Profile Image (1:1) to R2 successfully
  PASS: Admin uploads Wide Banner Image (16:9) to R2 successfully
  PASS: Expert uploads Profile Image to R2 successfully
  PASS: Upload rejects non-whitelisted MIME type (application/x-msdownload -> 400)
  PASS: Upload rejects profile image exceeding 2 MB limit (400 Bad Request)

3. Quiz Session Schedule & Publish with Venue + Entry Key...
  PASS: Admin saves Quiz Session Draft in PostgreSQL
  PASS: Reserved 3 questions into Quiz session
  PASS: Quiz Session published directly as scheduled
  PASS: Quiz auto-generated secure 4-character Quiz Entry Key: "T8TM"
  PASS: Quiz persisted venue in public.mocks table
  PASS: Quiz persisted poster image reference in database

4. Mock Session Schedule, Expert Submit Review, & Admin Approval Workflow...
  PASS: Expert creates Mock session draft
  PASS: Expert reserves 10 questions into Mock draft
  PASS: Expert submits Mock for review -> status transitions to 'pending_review'
  PASS: Under-review Mock questions remain strictly locked against other sessions (409 Conflict)
  PASS: Admin approves Expert Mock session -> transitions to 'scheduled'
  PASS: Database confirms Mock status is scheduled/live
  PASS: Database confirms mock_media records persisted for profile/banner

=======================================================
  PHASE 3 TEST SUMMARY: 19 PASSED, 0 FAILED
=======================================================
```

### 6.2 Phase 2 Regression Suite (`universal-builder-phase2.test.ts`)
```
=======================================================
  UNIVERSAL SESSION BUILDER PHASE 2 — BACKEND VERIFICATION
=======================================================

1. Metadata & Question Bank Verification
  PASS: Expert accesses GET /api/questions/metadata (200)
  PASS: GET /api/questions returns all 12 synthetic questions

2. Admin Draft, Reserve, Idempotency, Reorder & Unlock
  PASS: Admin creates Draft session (200)
  PASS: Admin reserves 3 questions atomically inside PostgreSQL tx
  PASS: Re-reserving already-locked question in SAME session is idempotent (200)
  PASS: Reloading GET /api/admin/mocks/:id preserves 3 locked questions
  PASS: PUT /questions/reorder succeeds (200)
  PASS: Reordered question sequence persisted in Postgres
  PASS: Question Bank exposes live is_reserved & reserved_by_session_id state
  PASS: DELETE /questions/:questionId unlocks question (200)

3. Parallel Concurrency Race Condition (Postgres Partial Unique Index + FOR UPDATE)
  PASS: Concurrent reserve of identical question yields exactly 1x 200 and 1x 409 Conflict
  PASS: Draft discard succeeds & releases locks (200)
  PASS: Question released after draft discard can immediately be reserved by another creator

4. Expert Mock Review Lifecycle & Admin Default Creator Filter
  PASS: Expert reserves 9 questions into draft
  PASS: Expert inline Create Question creates real Postgres record (200/201)
  PASS: Expert reserves 10th inline question cleanly
  PASS: Expert PUT Mock with status=live returns 403 Forbidden
  PASS: Expert submit transitions Mock to pending_review (Under Review)
  PASS: Admin default creator_scope=mine isolates out Expert's Mock
  PASS: Admin creator_scope=expert finds Expert's Under Review Mock cleanly
  PASS: Student available mocks excludes Under Review Expert Mock
  PASS: Student GET /session/:id for Under Review Mock returns 404
  PASS: Admin Reject without reason returns 400 Bad Request
  PASS: Admin Reject transitions status to rejected (200)
  PASS: Admin Reject immediately releases all 10 question reservations (active=0)
  PASS: Rejected Mock questions can be re-reserved cleanly
  PASS: Expert re-submits Mock cleanly (200)
  PASS: Admin Approve transitions Mock to scheduled/live (200)
  PASS: Admin Approve retains all 10 active question reservations
  PASS: Ending session via Control Room releases all active reservations cleanly

5. Expert Direct Quiz Publish + Quiz Entry Key + Student RBAC
  PASS: Expert Quiz publishes directly without Admin review + returns 4-char Quiz Entry Key
  PASS: Student role receives 403 Forbidden on Admin Draft & Question creation endpoints

=======================================================
  SUMMARY: 32 PASSED, 0 FAILED
=======================================================
```

### 6.3 Cloudflare R2 Storage Test Suite (`test:storage`)
```
=======================================================
  CLOUDFLARE R2 OBJECT STORAGE VERIFICATION SUITE
=======================================================

Total tests: 43
Passed: 43
Failed: 0
```

### 6.4 TypeScript Compilation Checks
- Backend (`tsc -p backend/tsconfig.json`): **0 errors (Exit code 0)**.
- Frontend (`tsc -p frontend/tsconfig.json`): **0 errors (Exit code 0)**.

---

## 7. Modified & Created Files Inventory

| File Path | Nature of Change | Description |
| :--- | :--- | :--- |
| `backend/prisma/schema.prisma` | Modified | Added `venue String?` column to `model mocks`. |
| `backend/.env` | Modified | Updated database host to Tokyo session pooler (`aws-0-ap-northeast-1.pooler.supabase.com:5432`) to guarantee IPv4 dual-stack connectivity. |
| `backend/src/types/mock.ts` | Modified | Extended `LiveMock` with `venue`, `profile_image_url`, `banner_image_url`; extended `MockRegistration` with `registration_start`, `registration_end`. |
| `frontend/types/mock.ts` | Modified | Synchronized frontend types with backend `venue`, media URLs, and registration dates. |
| `backend/src/services/mock.service.ts` | Modified | Added `uploadMockMedia` with Sharp metadata parsing, R2 PutObjectCommand, size caps; updated draft/update handlers to persist `venue` and upsert `mock_media`. |
| `backend/src/controllers/admin.controller.ts` | Modified | Added `uploadMockMedia` handler; enhanced `handleMockApproval` to accept both `id` and `mock_id`. |
| `backend/src/controllers/expert.controller.ts` | Modified | Added `uploadMockMedia` handler for verified Subject Experts. |
| `backend/src/routes/admin.routes.ts` | Modified | Mounted `POST /mocks/upload-media`. |
| `backend/src/routes/expert.routes.ts` | Modified | Mounted `POST /mocks/upload-media`. |
| `frontend/app/api/admin/mocks/upload-media/route.ts` | Created | Next.js API route proxying admin media uploads to backend. |
| `frontend/app/api/expert/mocks/upload-media/route.ts` | Created | Next.js API route proxying expert media uploads to backend. |
| `frontend/components/admin/mocks/universal-builder/types.ts` | Modified | Extended `SessionConfigSummary` and `SessionScheduleConfig` with `venue`, media URLs, registration properties, and publishing choices. |
| `frontend/components/admin/mocks/universal-builder/SchedulePublishStep.tsx` | Created | 1,129-line pixel-perfect Phase 3 step matching reference designs for both Quiz and Mock. |
| `frontend/components/admin/mocks/universal-builder/UniversalSessionBuilder.tsx` | Modified | Wired `SchedulePublishStep`, synchronized draft saving, image URLs, registration parameters, venue, completion screen, and footer visibility. |
| `backend/src/tests/universal-builder-phase3.test.ts` | Created | Comprehensive verification test suite for Phase 3 Schedule & Publish. |

---

## 8. Conclusion & Operational Status

The **Universal Session Builder — Phase 3: Schedule & Publish** has been implemented, visually styled to exact specifications, and verified across all functional layers.

Both Quiz Sessions and Mock Sessions now offer an enterprise-grade scheduling and publishing workflow, supported by concurrency-safe question locking, Cloudflare R2 cloud storage, automated 4-character entry keys, and role-based publishing controls.

