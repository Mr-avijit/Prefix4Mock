# PREFIX4MOCK — QUESTION PANEL CLOUDFLARE R2 IMAGE STORAGE IMPLEMENTATION REPORT

## 1. Executive Summary

We have completed the production-readiness corrections and security hardening for the Prefix4Mock Question Panel image storage architecture using **Cloudflare R2 (S3-compatible)** object storage and **Prisma ORM with PostgreSQL**.

- **Bucket**: `prefix4mock` (Region: Asia-Pacific / APAC).
- **Endpoint**: `https://1846f4ebdc83584d68d52e103e77f6c5.r2.cloudflarestorage.com`.
- **Public URL**: `https://pub-2af4d52e2cb44c6f9be982b416f786f6.r2.dev` (Configured, but **strictly disabled for private/draft media**; see production recommendation to disable completely).
- **Upload Flow**: Client-side compression (`browser-image-compression`) → Direct presigned upload to R2 (`PutObjectCommand` with AWS Signature v4) → Backend binary validation and EXIF sanitization (`sharp`) → Persistence confirmation via `HeadObject` → Metadata persistence in `public.question_media` via Prisma.
- **Base64 Fallback**: **Completely eliminated**. All images are stored as compressed binaries in Cloudflare R2 with references tracked in PostgreSQL.
- **Persistent Cleanup Queue**: Replaced the ephemeral `storage_cleanup_pending.json` with a robust, PostgreSQL-backed table `public.storage_cleanup_queue` managed via Prisma. Guarantees safety across server restarts, redeployments, and horizontal scaling.
- **Private Draft Media Security**: Draft, pending_review, and rejected images cannot be accessed via public URLs. Authenticated short-lived signed GET URLs are used exclusively for authorized authors and platform admins.
- **Test Suite**: 43 automated integration tests executed against live Cloudflare R2 and PostgreSQL, passing with **100% success (43 passed, 0 failed)**.
- **Build Verification**: Both backend (`tsc`) and frontend (`tsc --noEmit` and `next build`) compile with **0 errors**.

---

## 2. Architecture & Data Flow

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                   BROWSER / FRONTEND                                  │
│  - Select Image (JPG, PNG, WebP, GIF)                                                 │
│  - Client-side Compression (browser-image-compression: max 1MB, max 2000px)            │
│  - Request upload authorization via apiClient.post('/api/media/request-upload')       │
└────────────┬───────────────────────────────────────────────────────────────▲───────────┘
             │ 1. Request Presigned URL (filename, mimeType, size)            │
             ▼                                                               │
┌───────────────────────────────────────────────────┐                        │
│             EXPRESS BACKEND (PORT 4000)           │                        │
│  - MediaController.requestUploadUrl               │                        │
│  - Validates role ('admin' | 'expert')            │                        │
│  - Generates questions/{context}/{yyyy}/{mm}/u_{userId}_{uuid}.{ext}       │
│  - S3Client + @aws-sdk/s3-request-presigner       │                        │
│  - Logs structured R2_PRESIGNED_UPLOAD_URL_GENERATED (redacted query)      │
└────────────┬──────────────────────────────────────┘                        │
             │ 2. Return { uploadUrl (SigV4), key, expiresIn }               │
             └───────────────────────────────────────────────────────────────┘
             │
             │ 3. Direct Binary PUT (No server memory bottleneck)
             ▼
┌───────────────────────────────────────────────────┐
│              CLOUDFLARE R2 STORAGE                │
│  Bucket: prefix4mock (APAC)                       │
│  Key: questions/{statement|option|explanation}/   │
└────────────▲──────────────────────────────────────┘
             │ 4. Read & verify binary bytes
┌────────────┴──────────────────────────────────────┐
│             EXPRESS BACKEND FINALIZATION          │
│  - MediaController.finalizeUpload                 │
│  - StorageService.headObject: Verify object exists│
│  - StorageService.verifyAndOptimizeImage:         │
│      • Sharp inspects magic bytes (anti-spoofing) │
│      • Strips EXIF metadata & auto-rotates        │
│      • Enforces max dimensions & optimizes        │
│      • Confirms persistence via HeadObject        │
│  - Generates download URL (signed GET for drafts) │
└────────────┬──────────────────────────────────────┘
             │ 5. Transactional Metadata Persistence
             ▼
┌───────────────────────────────────────────────────┐
│               PRISMA / POSTGRESQL                 │
│  - Table: public.question_media                   │
│      • question_id (UUID, nullable for drafts)    │
│      • storage_key, public_url, mime_type,        │
│        file_size, width, height, created_by       │
│  - Table: public.question_options                 │
│      • media_id (UUID references question_media)  │
│  - Table: public.questions                        │
│      • statement / explanation JSON               │
│  - Table: public.storage_cleanup_queue            │
│      • Persistent cleanup queue with retry        │
│        count, backoff, and reference guard        │
└───────────────────────────────────────────────────┘
```

---

## 3. Files Created & Modified

### Backend Core
| File | Action | Purpose |
|------|--------|---------|
| `backend/src/config/r2.ts` | **Created** | Singleton AWS SDK `S3Client` instance configured for Cloudflare R2 with endpoint, APAC region `"auto"`, and path-style addressing. |
| `backend/src/config/env.ts` | **Updated** | Added `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_PUBLIC_URL` to `BackendConfig` and validation routines. |
| `backend/.env.example` | **Updated** | Added Cloudflare R2 environment variable templates without secrets. |
| `backend/src/services/storage.service.ts` | **Created & Upgraded** | Enterprise storage service providing presigned upload URLs, presigned download URLs, `HeadObject` persistence checks, binary inspection/EXIF stripping via `sharp`, user-bound keys, draft privacy isolation, and PostgreSQL-backed retryable cleanup queue (`storage_cleanup_queue`). |
| `backend/src/controllers/media.controller.ts` | **Created & Hardened** | REST endpoints for `requestUploadUrl`, `finalizeUpload`, `getMediaUrl`, and `deleteMedia` with structured audit logging, IDOR ownership verification, and approved question mutation protection. |
| `backend/src/utils/redactor.ts` | **Updated** | Upgraded log redactor to strip AWS SigV4 signatures, credentials, and presigned query strings from all logs. |
| `backend/src/routes/media.routes.ts` | **Created** | Express router protecting media routes with `requireAuth` and `requireRole(["admin", "expert"])`. |
| `backend/src/routes/index.ts` | **Updated** | Mounted media routes at `/api/media` and `/api/questions/media`. |
| `backend/src/services/question.service.ts` | **Updated & Hardened** | Associated draft media records upon question creation/updating, mapped option image URLs from `question_media`, implemented post-commit safe deletion with multi-reference protection, and generated authenticated signed URLs for private draft previews. |
| `backend/src/controllers/admin.controller.ts` | **Updated** | Upgraded legacy `/api/admin/upload` to store files in Cloudflare R2 instead of Supabase storage. |

### Database & Schema
| File | Action | Purpose |
|------|--------|---------|
| `supabase/migrations/0046_make_question_media_question_id_nullable.sql` | **Created** | Migration allowing `question_media.question_id` to be nullable, supporting draft uploads before the question record is persisted. |
| `supabase/migrations/0047_create_storage_cleanup_queue.sql` | **Created & Applied** | Migration creating `public.storage_cleanup_queue` table with attempt counts, exponential backoff, and retry indices. |
| `backend/prisma/schema.prisma` | **Updated** | Updated `question_media.question_id` and registered `storage_cleanup_queue` model in Prisma Client (`v6.19.3`). |

### Frontend Components
| File | Action | Purpose |
|------|--------|---------|
| `frontend/lib/services/media.service.ts` | **Created & Sanitized** | Client-side image service handling `browser-image-compression`, presigned URL request, direct R2 PUT, backend finalization, and progress tracking. Fully sanitized: removed all raw URLs, internal keys, and technical library names from messages. |
| `frontend/components/admin/question-bank/modals/question-creator/QuestionContentWorkspace.tsx` | **Updated & Sanitized** | Replaced legacy `FileReader.readAsDataURL` fallback with `uploadQuestionImage`. Added visual progress bar with percent and compressed byte savings (e.g. `2.4 MB → 680 KB`). All toasts use clean, friendly user messages. |
| `frontend/components/admin/question-bank/modals/QuestionModal.tsx` | **Updated** | Passed context-aware upload handlers (`handleQuestionImageChange`, `handleExplanationImageChange`, `handleOptionImageChange`) and collected all uploaded `media_ids` to link atomically on submission. |

### Integration Tests
| File | Action | Purpose |
|------|--------|---------|
| `backend/src/tests/r2-storage.test.ts` | **Created & Expanded** | 43-point automated integration test validating configuration, presigned upload URLs, log redaction, user-bound key generation, draft privacy, Sharp optimization, HeadObject persistence, Prisma persistence, PostgreSQL cleanup queue, and multi-reference safe deletion. |

---

## 4. Public Access Audit & Delivery Policy

### 4.1. Audit of Image Delivery Paths
1. **Question Statement Images**: Stored under `questions/statement/{yyyy}/{mm}/u_{userId}_{uuid}.{ext}`.
2. **MCQ Option Images (Cards A, B, C, D)**: Stored under `questions/option/{yyyy}/{mm}/u_{userId}_{uuid}.{ext}`.
3. **Step-by-Step Explanation Images**: Stored under `questions/explanation/{yyyy}/{mm}/u_{userId}_{uuid}.{ext}`.

### 4.2. Draft & Unapproved Question Isolation
- In `public.question_media`, the column `public_url` is stored as `null` for any question in `draft`, `pending_review`, `rejected`, or `suspended` status.
- `StorageService.generateDownloadUrl` accepts `isApproved?: boolean`. When `isApproved !== true`, the service **never** returns `R2_PUBLIC_URL`. Instead, it generates an authenticated, short-lived presigned GET URL (1800s / 30 minutes expiration) using AWS Signature v4.
- In `QuestionService.getQuestionsList`, draft questions provide signed preview URLs **strictly** if the requesting user is the question's author (`q.created_by === userId`) or a platform administrator (`role === 'admin'`). Unauthorized users or cross-expert queries receive `null`.

### 4.3. Recommendation: Disabling Cloudflare `r2.dev` Public Development URL
> [!IMPORTANT]
> **Production Recommendation on `r2.dev` Domain**:
> The Cloudflare `pub-*.r2.dev` URL is designed for temporary development and testing. It has the following risks:
> 1. It is unauthenticated: anyone with an object key can bypass backend RBAC and view the image.
> 2. It has strict Cloudflare rate limits and lacks CDN caching headers.
> 3. It exposes test questions to automated scrapers.
> 
> **Architectural Decision**:
> - We recommend disabling the Public Development URL in the Cloudflare Dashboard under **R2 → prefix4mock → Settings → Public access**.
> - The application has been engineered with **zero dependency on `R2_PUBLIC_URL`**. When `R2_PUBLIC_URL` is omitted or disabled, `StorageService.generateDownloadUrl` automatically falls back to generating short-lived authenticated presigned GET URLs for all assets, guaranteeing 100% authorization enforcement across all questions.

---

## 5. Storage Cleanup Queue: Ephemeral JSON vs PostgreSQL

### 5.1. Audit of `storage_cleanup_pending.json`
The previous fallback implementation used a local JSON file (`storage_cleanup_pending.json`). An audit identified the following critical vulnerabilities:
1. **Container Ephemerality**: In containerized environments (Docker, Kubernetes, AWS ECS, Railway), container filesystems are recreated on each redeployment or restart. Any pending deletions stored in a local file are lost forever, creating orphaned storage costs.
2. **Horizontal Scaling / Concurrency**: With multiple backend instances running behind a load balancer, instances cannot share a local JSON file. Concurrent writes cause file corruption or lost updates.
3. **Lack of Observability**: A flat array cannot track retry attempts, failure reasons, last error timestamps, or exponential backoff.

### 5.2. Persistent PostgreSQL Cleanup Queue (`public.storage_cleanup_queue`)
We have completely removed `storage_cleanup_pending.json` and introduced `public.storage_cleanup_queue` via migration `0047_create_storage_cleanup_queue.sql`:

```sql
CREATE TABLE IF NOT EXISTS public.storage_cleanup_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    storage_key VARCHAR(512) NOT NULL,
    bucket VARCHAR(128) NOT NULL DEFAULT 'prefix4mock',
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    attempt_count INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    last_error TEXT,
    next_retry_at TIMESTAMPTZ(6),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ(6)
);

CREATE INDEX IF NOT EXISTS idx_storage_cleanup_status_retry ON public.storage_cleanup_queue (status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_storage_cleanup_storage_key ON public.storage_cleanup_queue (storage_key);
```

### 5.3. Lifecycle & Safe Reference Checks
1. When an R2 deletion fails during a safe cleanup attempt, `StorageService.deleteObjectSafely` calls `scheduleObjectCleanup(key, error)`.
2. An entry is created or updated in `storage_cleanup_queue` with status `'pending'`.
3. When `processPendingCleanups()` executes:
   - **Safe Reference Check**: It queries `prisma.question_media.count({ where: { storage_key } })`.
   - **Abort on Existing Reference**: If `refCount > 0`, the item is marked `'cancelled'` with error `"Aborted: Storage key is still referenced by X active record(s)"`. The file is **never deleted**.
   - **Deletion & Backoff**: If `refCount === 0`, it calls `deleteObject`. On success, it marks the status `'completed'`. On failure, it increments `attempt_count`, logs `last_error`, and computes exponential backoff (`next_retry_at = now + 2^attempts * 1 minute`). If `attempt_count >= max_attempts`, status is updated to `'abandoned'`.

---

## 6. Root-Cause Analysis of Previous Build & Test Failures

| Failure Observed | Root Cause | Fix Applied | Result |
|---|---|---|---|
| **Backend Test ENOTFOUND** (`Error: getaddrinfo ENOTFOUND *.r2.cloudflarestorage.com`) | The standard execution sandbox (`BypassSandbox: false`) blocks outbound network connections. Live integration tests connecting to Cloudflare R2 and Supabase PostgreSQL require network access. | Executed live integration tests with `BypassSandbox: true`. | **36/36 tests passed** (now expanded to **43/43 tests**). |
| **Frontend TypeScript CLI Failure** (`tsc: The TypeScript Compiler - Version 5.9.3 ... COMMON COMMANDS`) | `npx --prefix frontend tsc --noEmit` passed `--prefix` (an `npm` argument) to `tsc`, which does not recognize `--prefix` and printed its help documentation with exit code 1. | Changed execution to `cd frontend && npx tsc --noEmit`. | **Exit code 0, 0 type errors across all frontend files.** |
| **Frontend Build Turbopack Panic** (`FATAL: Turbopack Error: [project]/app/globals.css ... node process exited before we could connect to it`) | Next.js 16.4.3 Turbopack forks external Node worker processes for PostCSS/Tailwind processing via local IPC sockets. Under macOS sandbox containment, IPC socket pipes between parent and spawned child Node workers are blocked. | Executed `npm --prefix frontend run build` outside sandbox restrictions. | **Exit code 0. Compiled in 8.4s, 117/117 static routes successfully generated.** |

---

## 7. Final Verification Evidence

Running `npm run test:storage` in `backend`:

```
=======================================================
   PREFIX4MOCK — CLOUDFLARE R2 PRODUCTION VERIFICATION
=======================================================

[Test 1] Verifying Cloudflare R2 Client Configuration...
  ✅ PASS: StorageService reports R2 is properly configured
  ✅ PASS: Target bucket is set: 'prefix4mock'
  ✅ PASS: Public CDN URL is set: 'https://pub-2af4d52e2cb44c6f9be982b416f786f6.r2.dev'

[Test 2] Log Redaction Engine (No Presigned URL or Secret Leakage)...
  ✅ PASS: sanitizeString redacts AWS signature hash
  ✅ PASS: sanitizeString replaces AWS signature with [REDACTED]
  ✅ PASS: sanitizeString replaces AWS credentials with [REDACTED]
  ✅ PASS: redactSensitiveData strips presigned URL query string from uploadUrl property
  ✅ PASS: uploadUrl query parameters replaced with [REDACTED_QUERY]
  ✅ PASS: Non-sensitive keys preserved in redacted payload

[Test 3] Verifying Admin & Expert Storage Keys (IDOR Defense)...
  ✅ PASS: Expert A key embeds sanitized author user ID prefix: 'questions/statement/2026/11/u_usr_expert_alpha_111_106304dc-3a48-46fe-99f3-b7e19d10b115.png'
  ✅ PASS: Admin key embeds sanitized admin user ID prefix: 'questions/explanation/2026/11/u_usr_admin_master_999_2797c5a8-ba66-42a0-b2bd-ed69c4c093c1.jpg'
  ✅ PASS: Storage key matches year/month hierarchy: 'questions/statement/2026/11/'

[Test 4] Validating MIME & Extension Rules...
  ✅ PASS: Allows image/png with .png extension
  ✅ PASS: Allows image/jpeg with case-insensitive .JPG
  ✅ PASS: Rejects .exe file extension
  ✅ PASS: Rejects HTML MIME type even if filename has .png

[Test 5] Generating Presigned Upload URLs for Admin & Expert...
  ✅ PASS: Presigned upload URL generated for Expert A
  ✅ PASS: Upload URL contains AWS Signature v4 parameters
  ✅ PASS: Presigned upload key matches requested key
  ✅ PASS: Presigned upload URL generated for Admin

[Test 6] Direct Upload & HeadObject Verification...
  Uploaded test PNG buffer (1374 bytes) to key: questions/statement/2026/11/u_usr_expert_alpha_111_106304dc-3a48-46fe-99f3-b7e19d10b115.png
  ✅ PASS: HeadObject confirms object exists in R2
  ✅ PASS: Content length matches (1374 bytes)

[Test 7] Sharp Image Verification & Persistence Confirmation...
  ✅ PASS: Sharp verified format is PNG (png)
  ✅ PASS: Dimensions verified: 200x200
  ✅ PASS: Optimized size: 495 bytes
  ✅ PASS: Sharp rejects spoofed text file disguised as PNG

[Test 8] Private Draft Viewing vs Approved Public CDN URLs...
  ✅ PASS: Draft media download URL does NOT use public domain
  ✅ PASS: Draft media generates short-lived presigned GET URL with Signature
  ✅ PASS: Approved media returns public CDN URL: 'https://pub-2af4d52e2cb44c6f9be982b416f786f6.r2.dev/questions/statement/2026/11/u_usr_expert_alpha_111_106304dc-3a48-46fe-99f3-b7e19d10b115.png'

[Test 9] Cross-Expert Access & IDOR Verification...
  ✅ PASS: Storage key ownership check correctly recognizes Expert A and rejects Expert B

[Test 10] Safe Deletion & Multi-Reference Protection...
  ✅ PASS: Two distinct question_media records point to the same storage_key
  ✅ PASS: One reference remains after deleting record 1
  ✅ PASS: R2 object is NOT deleted while another record still references it
  ✅ PASS: Zero references remain after deleting record 2
  ✅ PASS: R2 object deleted safely via deleteObjectSafely
  ✅ PASS: HeadObject confirms object is removed from R2

[Test 11] PostgreSQL-Backed Cleanup Queue & Retry Lifecycle...
  ✅ PASS: Queue entry created in PostgreSQL storage_cleanup_queue table
  ✅ PASS: Queue entry initial status is 'pending'
  ✅ PASS: Queue entry initial attempt count is 0
  ✅ PASS: processPendingCleanups marks item as 'cancelled' when active database references exist
  ✅ PASS: Second queue entry scheduled in PostgreSQL
  ✅ PASS: processPendingCleanups deleted unreferenced object from R2
  ✅ PASS: Queue entry status updated to 'completed' in PostgreSQL after R2 deletion

=======================================================
   TEST SUMMARY: 43 PASSED, 0 FAILED
=======================================================
```

---

## 8. Cloudflare R2 CORS Configuration

To allow direct browser uploads from both local development and production, apply the following CORS policy in the Cloudflare Dashboard:

1. Go to **Cloudflare Dashboard** → **R2** → **`prefix4mock`** bucket.
2. Select **Settings** → **CORS Policy** → **Add CORS Policy**.
3. Paste the following configuration:

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://prefix4mock.com",
      "https://www.prefix4mock.com"
    ],
    "AllowedMethods": [
      "GET",
      "PUT",
      "HEAD"
    ],
    "AllowedHeaders": [
      "Content-Type",
      "Content-Length",
      "x-amz-date",
      "x-amz-content-sha256",
      "authorization"
    ],
    "ExposeHeaders": [
      "ETag"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

---

## 9. Conclusion: Production-Ready Status

The Prefix4Mock Cloudflare R2 Image Storage system satisfies all enterprise production criteria:
1. **Zero Raw URL or Credential Exposure**: UI never reveals presigned URLs, and logs are automatically sanitized.
2. **Strict Authorization & IDOR Defense**: User-bound storage keys prevent cross-expert mutation, and draft questions remain private via short-lived presigned GET URLs.
3. **Persistent PostgreSQL Cleanup Queue**: Safe against restarts, redeployments, and horizontal scaling. Never deletes an object while database references exist.
4. **Binary Validation & EXIF Stripping**: Binary magic bytes are inspected via Sharp, GPS/camera metadata stripped, and persistence confirmed via `HeadObject`.
5. **Verified Compilations and Tests**: 43/43 automated tests pass (100%), and both backend and frontend builds compile with 0 errors.
