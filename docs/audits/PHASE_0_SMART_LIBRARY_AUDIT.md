# PHASE 0 — UNIFIED SMART LIBRARY SYSTEM COMPREHENSIVE AUDIT & ARCHITECTURAL FOUNDATION

**Platform:** Prefix4Mock Monorepo (`Prefix4Mock-Nextjs`)  
**Audit Scope:** Admin, Expert, Student & Aspirant Library across Frontend, Backend, Database, Cloudflare R2 Storage & Subscription Integration  
**Date:** November 19, 2026  
**Auditor:** Senior Full-Stack Engineer, Backend Architect, Principal Security Engineer & Educational Product Designer  
**Status:** Audit Complete — Ready for Unified Library Architecture Implementation  

---

## 1. EXECUTIVE SUMMARY & FORENSIC DISCOVERY

A thorough forensic audit was conducted across the entire monorepo to inspect existing implementations, database schemas, storage services, UI components, and API routing for the **Unified Smart Library System**.

### Primary Forensic Findings:
1. **Frontend State (100% Stubs):**
   - Navigation links exist in `frontend/components/dashboard/navigationConfig.ts` for all four target roles (`/admin/library`, `/expert/library`, `/student/library`, `/aspirant/library`).
   - The corresponding page handlers (`frontend/app/*/library/page.tsx`) mount either `AdminLibraryClient.tsx` or `UserLibraryClient.tsx`.
   - Both client components are **empty placeholder stubs** containing only static iconography and copy ("This space is empty and ready for administration controls / resource integration").
   - There are zero upload wizards, zero search/filter controls, zero file preview components, and zero pagination mechanisms.
2. **Backend State (0% Implemented):**
   - There are **zero backend routes, controllers, or services** dedicated to the Library.
   - No endpoints exist under `/api/library`, `/api/admin/library`, or role-scoped routers.
   - No request validation schemas, audience permission checks, or download logging routines exist for educational study materials.
3. **Database & Schema State (No Dedicated Models):**
   - Inspection of `backend/prisma/schema.prisma` and Supabase migrations reveals **zero Library-specific tables**.
   - No schema exists for resource metadata, audience targeting (school/class/exam), download policies, resource versioning, or user assignments.
   - However, the surrounding relational foundation is robust and reusable:
     - Schools (`schools`, `student_profiles.school_id`)
     - Classes (`classes`, `student_profiles.class_id`)
     - Boards (`boards`, `student_profiles.board_id`)
     - Subjects & Topics (`subjects`, `topics` with hierarchical `parent_id`)
     - Exams & Categories (`exams`, `exam_categories`, `aspirant_profiles.target_exam_id`, `aspirant_target_exams`)
     - Users & Roles (`public_users`, `user_roles`, `expert_profiles`)
     - Question Bookmarks (`bookmarks` table exists specifically for `question_id`, necessitating a clean dedicated model or polymorphic pattern for library resources).
4. **Cloudflare R2 Storage State (Production-Ready Image Service, Needs General Educational Resource Extension):**
   - Cloudflare R2 is configured via AWS S3 SDK v3 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`) in `backend/src/services/storage.service.ts`.
   - The current `StorageService` is hardcoded strictly for Question Panel images (MIME: JPG, PNG, WebP, GIF; Max size: 5 MB; Storage path: `questions/{context}/...`).
   - R2 configuration supports presigned PUT uploads and presigned GET downloads with short-lived tokens, which can be extended to support educational documents (PDF, DOCX, XLSX, PPTX, CSV, ZIP) up to 50–100 MB.
5. **Subscription & Entitlement Integration (Available but Gapped):**
   - `SubscriptionService` and `EntitlementService` (`backend/src/services/entitlement.service.ts`) manage active subscriptions and permissions.
   - Plans in `subscription_plans` store feature entitlements in `permissions: string[]` (e.g. `mock_exam_access`, `analytical_reports`).
   - Currently, there are **no Library permission tokens** (`library_access`, `library_download`, `premium_study_materials`) registered in the entitlement engine.

---

## 2. DETAILED DASHBOARD-BY-DASHBOARD AUDIT

### 2.1 Admin Dashboard (`/admin/library`)
- **Existing Files:**
  - `frontend/app/admin/library/page.tsx`
  - `frontend/app/admin/taxonomy/page.tsx` (redundantly imports `AdminLibraryClient`)
  - `frontend/components/admin/library/AdminLibraryClient.tsx`
- **Current Capability:** Static empty card. Zero CRUD, zero upload, zero analytics, zero targeting.
- **Required Capabilities:**
  - Centralized master repository view with server-side pagination, search, and filtering.
  - Multi-step upload wizard supporting PDF, Word, Excel, PowerPoint, ZIP, and Images.
  - Audience targeting:
    - *All Users* (Public educational materials)
    - *Student Targeting:* School, Academic Session, Class, Subject, Topic.
    - *Aspirant Targeting:* Exam Category, Specific Exam, Subject, Topic, Subtopic, Exam Year.
    - *Specific User Assignment:* Assigning confidential or targeted resources to specific user IDs.
  - Download Policy Control: `download_allowed`, `preview_only`, `subscription_required_to_download`, `download_disabled`.
  - Subscription Gating: `free` vs `subscription_protected`.
  - Publishing Lifecycle: `draft`, `published`, `scheduled`, `archived`.
  - File replacement with version tracking and activity analytics.

### 2.2 Expert Dashboard (`/expert/library`)
- **Existing Files:**
  - `frontend/app/expert/library/page.tsx`
  - `frontend/components/shared/library/UserLibraryClient.tsx` (`role="Expert"`)
- **Current Capability:** Static empty card.
- **Required Capabilities & School-Scoped Isolation:**
  - Experts are educational contributors associated with specific schools or subjects.
  - An expert must only see and manage resources authored by themselves or associated with their authorized school.
  - Class and Subject filters aligned with the Expert's specialization (`expert_profiles.specialization_subject_id`).
  - School isolation enforced strictly at the database query level (never relying on frontend filtering).
  - Draft, publish, and view student engagement analytics for their own materials.

### 2.3 Student Dashboard (`/student/library`)
- **Existing Files:**
  - `frontend/app/student/library/page.tsx`
  - `frontend/components/shared/library/UserLibraryClient.tsx` (`role="Student"`)
- **Current Capability:** Static empty card.
- **Required Capabilities & Personalized Taxonomy:**
  - Personalized content hierarchy: School $\to$ Academic Session $\to$ Class $\to$ Subject $\to$ Topic.
  - Student views:
    - *My School & Class Materials:* Resources published by their school's teachers or admins for their verified class.
    - *Admin Standard Study Materials:* Public or subscription-based notes, suggestions, and question papers.
    - *Assigned to Me:* Direct user assignments.
    - *Saved / Bookmarked Materials.*
    - *Recently Viewed & New Indicators.*
  - High-performance in-app PDF previewer and image viewer with zoom, page navigation, and fullscreen.
  - Strict enforcement of download policies (preview-only vs downloadable).

### 2.4 Aspirant Dashboard (`/aspirant/library`)
- **Existing Files:**
  - `frontend/app/aspirant/library/page.tsx`
  - `frontend/components/shared/library/UserLibraryClient.tsx` (`role="Aspirant"`)
- **Current Capability:** Static empty card.
- **Required Capabilities & Competitive Exam Taxonomy:**
  - Completely decoupled from School/Class taxonomy.
  - Hierarchical structure: Exam Category $\to$ Examination $\to$ Subject $\to$ Topic $\to$ Subtopic $\to$ Resource.
  - Multi-exam tagging: Resources relevant to multiple exams (e.g. general science for both SSC CGL and Railway NTPC) must link to multiple exams without duplicate file uploads.
  - Categorization: PYQs (Previous Year Questions), Formula Sheets, Current Affairs, Revision Notes, Worksheets.
  - Subscription-aware premium badges and access locks.

---

## 3. STORAGE & CLOUDFLARE R2 AUDIT

### 3.1 Current R2 Implementation (`StorageService`)
- **Configuration:** Loaded in `backend/src/config/r2.ts` from environment variables:
  - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_PUBLIC_URL`.
- **Presigned Upload Flow:** Uses `@aws-sdk/s3-request-presigner` with `PutObjectCommand`.
- **Presigned Download Flow:** Uses `GetObjectCommand` with private expiration (default: 30 minutes / 1800s).
- **Limitations Identified:**
  1. `ALLOWED_MIME_TYPES` and `ALLOWED_EXTENSIONS` only allow 4 image formats (`jpg`, `jpeg`, `png`, `webp`, `gif`).
  2. `MAX_FILE_SIZE` is fixed to 5 MB.
  3. Key naming is hardcoded to `questions/{context}/...`.
  4. There is no dedicated educational document validation (PDF, DOCX, XLSX, PPTX, CSV, ZIP).
  5. Content-Disposition headers for forcing secure browser downloads vs in-app inline previewing are not parameterized.

### 3.2 Secure R2 Library Architecture
1. **Private by Default:** All educational resources are stored in private R2 bucket prefixes:
   - `library/documents/{yyyy}/{mm}/{resourceId}/{cleanFilename}`
2. **Access Control:** Files are NEVER accessed via permanent public URLs. Downloads and previews use short-lived presigned URLs (e.g. 15–30 minutes) generated ONLY after server-authoritative entitlement and permission checks.
3. **MIME & Extension Security:**
   - PDF: `application/pdf` (.pdf) — Max 50 MB
   - Office Docs: `.docx`, `.doc`, `.xlsx`, `.xls`, `.pptx`, `.ppt`, `.csv` — Max 30 MB
   - Images: `.jpg`, `.jpeg`, `.png`, `.webp` — Max 15 MB
   - Archives: `.zip` — Max 100 MB
4. **Header Enforcement:**
   - Previews: `response-content-disposition: inline; filename="..."`
   - Downloads: `response-content-disposition: attachment; filename="..."`

---

## 4. DATABASE & DATA MODEL ARCHITECTURAL SPECIFICATION

To ensure full scalability, high performance, and zero data corruption, we establish the following relational database architecture:

### 4.1 Tables Required:

```
+-------------------------------------------------------------------------------------------------+
|                                     library_resources                                           |
|  - id (UUID PK)                                                                                 |
|  - title (VARCHAR 255)                                                                          |
|  - description (TEXT)                                                                           |
|  - resource_type (ENUM: notes, suggestion, study_material, pyq, worksheet, formula_sheet, etc.) |
|  - audience_type (ENUM: all, student, aspirant, specific_users)                                 |
|  - file_key (VARCHAR 500) -> Cloudflare R2 Object Key                                           |
|  - file_name (VARCHAR 255)                                                                      |
|  - file_size_bytes (BIGINT)                                                                     |
|  - mime_type (VARCHAR 100)                                                                      |
|  - file_extension (VARCHAR 20)                                                                  |
|  - download_policy (ENUM: download_allowed, preview_only, subscription_required, disabled)      |
|  - access_type (ENUM: free, subscription_protected, assigned_only)                             |
|  - school_id (UUID FK -> schools.id, NULL for general/aspirant)                                 |
|  - class_id (UUID FK -> classes.id, NULL for aspirant)                                          |
|  - subject_id (UUID FK -> subjects.id, NULLABLE)                                               |
|  - topic_id (UUID FK -> topics.id, NULLABLE)                                                   |
|  - target_academic_year (VARCHAR 50)                                                            |
|  - status (ENUM: draft, published, scheduled, archived)                                         |
|  - published_at (TIMESTAMPTZ)                                                                   |
|  - expires_at (TIMESTAMPTZ NULLABLE)                                                            |
|  - version (INT DEFAULT 1)                                                                      |
|  - view_count (INT DEFAULT 0)                                                                   |
|  - download_count (INT DEFAULT 0)                                                               |
|  - created_by (UUID FK -> public_users.id)                                                      |
|  - owner_role (VARCHAR 50: admin | expert)                                                      |
|  - tags (JSONB / TEXT[])                                                                        |
|  - created_at, updated_at                                                                       |
+------------------------------------------------+------------------------------------------------+
                                                 | 1-to-many
         +---------------------------------------+---------------------------------------+
         |                                       |                                       |
         v                                       v                                       v
+------------------------+      +------------------------+      +--------------------------------+
| library_resource_exams |      |  library_assignments   |      |        library_bookmarks       |
|  - id (UUID PK)        |      |  - id (UUID PK)        |      |  - id (UUID PK)                |
|  - resource_id (FK)    |      |  - resource_id (FK)    |      |  - resource_id (FK)            |
|  - exam_id (FK->exams) |      |  - user_id (FK->users) |      |  - user_id (FK->users)         |
|  - exam_category_id    |      |  - assigned_by (FK)    |      |  - created_at                  |
|  - target_year (INT)   |      |  - assigned_at         |      +--------------------------------+
+------------------------+      +------------------------+
                                                 |
                                                 v
                                +--------------------------------+
                                |      library_access_logs       |
                                |  - id (UUID PK)                |
                                |  - resource_id (FK)            |
                                |  - user_id (FK->users)         |
                                |  - action (view | download)    |
                                |  - ip_address, user_agent      |
                                |  - created_at                  |
                                +--------------------------------+
```

---

## 5. SUBSCRIPTION & ENTITLEMENT INTEGRATION ARCHITECTURE

The Library directly links with the existing Prefix4Mock subscription architecture:
1. **Public/Free Resources (`access_type = 'free'`):** Accessible to all authenticated users of the targeted audience without requiring an active paid subscription.
2. **Subscription Protected (`access_type = 'subscription_protected'`):**
   - For **Students:** User must possess an active `student` subscription (`user_subscriptions.status = 'active'` and `plan.target_role IN ('student', 'both')`).
   - For **Aspirants:** User must possess an active `aspirant` subscription (`user_subscriptions.status = 'active'` and `plan.target_role IN ('aspirant', 'both')`).
   - **Cross-Role Isolation:** An Aspirant subscription NEVER unlocks Student premium library resources, and vice versa.
3. **Download Permission Gating:**
   - If `download_policy = 'subscription_required'`, free users may view the preview, but downloading the file requires an active subscription.
   - If `download_policy = 'preview_only'`, downloading is disabled for all users regardless of subscription tier.

---

## 6. IMPLEMENTATION ROADMAP

### Phase 1: Database Migration & Schema Setup
- Create Supabase migration `0054_unified_smart_library_system.sql`.
- Add Prisma models in `backend/prisma/schema.prisma` (`library_resources`, `library_resource_exams`, `library_assignments`, `library_bookmarks`, `library_access_logs`).
- Configure foreign keys, composite indexes (`idx_library_student_query`, `idx_library_aspirant_query`), and audit triggers.

### Phase 2: Backend Library Services, R2 Engine & API Routes
- Extend `StorageService` to support multi-format educational documents, size thresholds, and presigned PUT/GET URLs.
- Build `LibraryService`:
  - Resource creation, metadata updates, draft/publish lifecycle.
  - School and class-scoped queries for Students and Experts.
  - Multi-exam taxonomy-scoped queries for Aspirants.
  - Presigned preview and download URL generators with server-side entitlement checks.
  - Download and view analytics tracking.
  - User assignments and bookmark toggles.
- Build `LibraryController` and `AdminLibraryController`.
- Register routes in `backend/src/routes/library.routes.ts` and `backend/src/routes/admin-library.routes.ts` mounted on `/api/library` and `/api/admin/library`.

### Phase 3: Admin Library Management UI
- Master Resource Catalog with tabs: All, Published, Drafts, Archived, Assignments.
- Unified Upload Wizard (Dropzone, metadata, audience targeting, download policy, subscription gating).
- Edit metadata, replace file, and real-time engagement analytics.

### Phase 4: Expert Library UI
- School-scoped resource dashboard.
- Class and subject filters.
- Expert file upload with school isolation.
- Published materials list and student view tracking.

### Phase 5: Student Library UI
- Personalized academic hub (My School, My Class, My Subjects, Notes, PYQs, Solutions).
- High-fidelity PDF & image in-app viewer with zoom, fullscreen, and download controls.
- Search, filter by subject, bookmarks, recently viewed.

### Phase 6: Aspirant Library UI
- Exam-centric exploration (Exam Category $\to$ Specific Exam $\to$ Subject $\to$ Topic $\to$ Subtopic).
- PYQ papers, formula sheets, revision notes, current affairs.
- Subscription status badge and upgrade prompts.

### Phase 7: UI/UX States, Skeletons, Error Handling & Scoped Testing
- Card skeletons, list skeletons, empty states, download progress, and responsive mobile layouts.
- Run scoped automated tests verifying authorization, school isolation, subscription enforcement, and R2 presigned flows.
