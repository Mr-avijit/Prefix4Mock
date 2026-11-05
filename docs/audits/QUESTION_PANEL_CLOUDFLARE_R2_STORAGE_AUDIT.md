# PREFIX4MOCK — QUESTION PANEL IMAGE STORAGE AUDIT & CLOUDFLARE R2 MIGRATION PLAN

**Target Architecture:** Admin / Expert Frontend → Express Backend API → Cloudflare R2 (S3-Compatible Object Storage)  
**Database References:** Prisma 6.19.3 → PostgreSQL (`public.question_media`, `public.questions`, `public.question_options`)  
**Audit Status:** STAGE 1 COMPLETE — Ready for User Review & Bucket Creation Approval  
**Audit Date:** November 5, 2026  

---

## 1. Executive Summary

This audit establishes the technical foundation for migrating the **Prefix4Mock Question Panel** image storage from legacy Supabase Storage to **Cloudflare R2** (S3-compatible object storage).

Currently:
1. Image uploads in the Question Panel route through a single legacy endpoint (`POST /api/admin/upload`), which directly invokes Supabase Storage (`adminClient.storage.from("question-media").upload(...)`).
2. The endpoint is locked to `role === "admin"`. Consequently, **Experts** attempting to upload question diagrams in their dedicated panel trigger permission errors and fall back to browser-side Base64 DataURLs.
3. The database currently contains **0** image records in `question_media`, **0** Base64 images in `questions`, and **0** files in the Supabase bucket. There is **zero legacy storage debt**, meaning this migration can be implemented cleanly as a greenfield R2 integration with zero risk of production data loss or orphan objects.
4. The user-requested bucket name is **`Prefix4Mock`**. However, Cloudflare R2 strictly enforces Amazon S3 DNS-compliant bucket naming rules: **uppercase characters are not permitted**. The validated recommended bucket name is **`prefix4mock`**.

---

## 2. Stage 1 — Existing Architecture Audit

### 2.1 Frontend Component Inventory

A comprehensive trace of all frontend components, modals, and actions handling images was conducted:

| Component / File Path | Role & View Context | Image Operations Identified |
| :--- | :--- | :--- |
| `frontend/components/admin/question-bank/modals/question-creator/QuestionContentWorkspace.tsx` | Admin & Expert Add/Edit Modals; Bulk Entry Tool | Contains `ImageUploader` component. Supports `text`, `image`, and `mixed` modes. Validates `image/*` and size `<= 5MB`. Submits `multipart/form-data` to `/api/admin/upload`. On error or unconfigured storage, falls back to `FileReader.readAsDataURL` Base64 string. |
| `frontend/components/admin/question-bank/modals/QuestionModal.tsx` | Admin & Expert Question Modal | Manages state for `questionImage` (statement), `explanationImage` (explanation), and `options[].option_image_url`. Packages statement as JSON string `{"text":"...","image":"..."}` and explanation as `{"text":"...","image":"..."}`. |
| `frontend/components/admin/question-bank/modals/QuestionViewModal.tsx` | Admin & Expert Question Details Modal | Parses statement and explanation JSON via `parseContent()`. Renders statement image, option images, and explanation image. Includes full-screen image zoom modal (`zoomImage` state with click-to-enlarge). |
| `frontend/components/admin/question-bank/QuestionBankClient.tsx` | Admin & Expert Question Listing Grid | Card grid (140px cards) parses statement JSON (`parsedStmt`). Renders `(Image Diagram Question)` badge when statement has diagram without text. Delete confirmation modal also parses statement to show preview. |
| `frontend/app/expert/question-bank/bulk-entry/BulkEntryClient.tsx` | Expert & Admin Bulk Builder Tool | Imports `QuestionContentWorkspace`. Provides queue creation with statement image, explanation image, and MCQ option images. Preview card and drawer render visual diagrams. |
| `frontend/app/api/admin/upload/route.ts` | Next.js API Proxy | Receives `multipart/form-data`, converts file to Base64 buffer, and proxies request to `${backendOrigin}/api/admin/upload` with Bearer token. |
| `frontend/types/question.ts` | Shared TypeScript Types | Defines `QuestionOption` (`option_image_url?: string | null; media_id?: string | null;`), `Question` (`media?: any[];`), and `QuestionContentWorkspaceProps`. |

### 2.2 Backend Codebase Inventory

| File Path | Function / Route | Current Implementation & Critical Finding |
| :--- | :--- | :--- |
| `backend/src/routes/admin.routes.ts` | `POST /upload` (Line 76) | Gated by `adminRouter.use(requireAuth, requireRole(["admin"]))`. **Critical Flaw:** Experts are blocked with HTTP 403 Forbidden when uploading images, triggering the Base64 fallback in the UI. |
| `backend/src/controllers/admin.controller.ts` | `uploadMedia` (Lines 1075–1113) | Reads `base64Data`, `fileName`, `mimeType`. Uploads buffer to Supabase Storage: `adminClient.storage.from("question-media").upload(filePath, buffer)`. Generates public URL via `adminClient.storage.from("question-media").getPublicUrl(filePath)`. Returns `{ url, storageKey }`. |
| `backend/src/services/question.service.ts` | `createQuestion` (Lines 467–481) | Inserts record into `question_media` if `formData.question_image` is present. Saves `storage_key`, `public_url`, `mime_type`, `file_size`, and `created_by`. Currently does not link option images or explanation images to `question_media`. |
| `backend/src/services/question.service.ts` | `updateQuestion` (Lines 655–671) | Deletes existing `question_media` for the question and creates a new record if `formData.question_image` is provided. |
| `backend/src/services/question.service.ts` | `deleteQuestion` (Line 741) | Deletes joined `question_media` rows inside transactional cascade deletion. Does not delete object binary from storage bucket. |
| `backend/src/services/question.service.ts` | `getQuestionsList` (Line 123) | Includes `question_media: true` and maps `media: q.question_media || []`. |

### 2.3 Database Schema Inventory

Inspects Prisma schema (`backend/prisma/schema.prisma`) and PostgreSQL migrations:

#### Model 1: `public.question_media`
```prisma
model question_media {
  id          String        @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  question_id String        @db.Uuid
  media_type  String        @db.VarChar(20)  // 'image', 'audio', 'video'
  storage_key String        // Object path inside bucket
  public_url  String?       // Edge CDN / Public URL
  mime_type   String        @db.VarChar(100)
  file_size   BigInt
  width       Int?
  height      Int?
  alt_text    String?
  created_by  String?       @db.Uuid
  created_at  DateTime      @default(now()) @db.Timestamptz(6)
  users       public_users? @relation(fields: [created_by], references: [id], onUpdate: NoAction)
  questions   questions     @relation(fields: [question_id], references: [id], onDelete: Cascade, onUpdate: NoAction)

  @@index([question_id], map: "idx_question_media_question")
  @@schema("public")
}
```

#### Model 2: `public.question_options`
```prisma
model question_options {
  id          String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  question_id String    @db.Uuid
  option_key  String    @db.VarChar(10)
  option_text String?
  option_html String?
  media_id    String?   @db.Uuid  // Dedicated foreign key to question_media
  sort_order  Int       @default(0)
  is_correct  Boolean   @default(false)
  created_at  DateTime  @default(now()) @db.Timestamptz(6)
  updated_at  DateTime  @default(now()) @db.Timestamptz(6)
  questions   questions @relation(fields: [question_id], references: [id], onDelete: Cascade, onUpdate: NoAction)

  @@unique([question_id, option_key], map: "unique_question_option")
  @@index([question_id], map: "idx_question_options_question")
  @@schema("public")
}
```

#### Model 3: `public.questions`
- `statement` (`TEXT`): Stores serialized JSON string `{"text":"...","image":"<public_url>"}`.
- `explanation` (`TEXT`): Stores serialized JSON string `{"text":"...","image":"<public_url>"}`.

### 2.4 Existing Image & Data Inventory

Live database query execution results on PostgreSQL (Supabase):
- **Total `question_media` rows**: `0`
- **Total `questions` rows**: `11`
- **Total `question_options` rows**: `28` (with `media_id` not null: `0`)
- **Base64 strings in `questions`**: `0`
- **Supabase Storage objects in `question-media`**: `0`

**Conclusion**: The current application has no stored media binaries or database records pointing to Supabase Storage. There is no legacy file migration burden, allowing a clean, direct integration with Cloudflare R2.

---

## 3. Stage 1.5 — Cloudflare R2 Configuration & Naming Review

### 3.1 Bucket Naming Validation: `Prefix4Mock` vs `prefix4mock`

- **User Requested Name**: `Prefix4Mock`
- **Cloudflare R2 Specification**:
  Cloudflare R2 adheres to standard Amazon S3 DNS-compliant bucket naming specifications:
  - Must be between 3 and 63 characters long.
  - Can only contain **lowercase** letters, numbers, and hyphens (`-`).
  - Cannot begin or end with a hyphen.
  - Cannot contain uppercase characters or underscores (`_`).
- **Validation Finding**:
  Creating a bucket named `Prefix4Mock` in Cloudflare R2 will **fail with a validation error** because it contains uppercase characters (`P` and `M`).
- **Recommendation**:
  The bucket name must be lowercase: **`prefix4mock`** (or `prefix4mock-media`).

### 3.2 Required Cloudflare Configuration Information

| Configuration Parameter | Source / Value | Description |
| :--- | :--- | :--- |
| **Cloudflare Account ID** | Generated by Cloudflare | 32-character hexadecimal string found on the Cloudflare Dashboard right sidebar under *Account ID*. |
| **R2 Access Key ID** | Generated by Cloudflare | 32-character key generated under *R2 Object Storage → Manage R2 API Tokens* (Permissions: Object Read & Write). |
| **R2 Secret Access Key** | Generated by Cloudflare | 64-character secret key generated with the token. |
| **R2 S3 Endpoint** | Derived | `https://<account_id>.r2.cloudflarestorage.com` |
| **R2 Bucket Name** | Chosen by User | `prefix4mock` (Verified valid lowercase name) |
| **Public Base URL (`R2_PUBLIC_BASE_URL`)** | User / Cloudflare Config | Either a custom domain (e.g. `https://media.prefix4mock.com`) or Cloudflare's managed public bucket URL (`https://pub-<hash>.r2.dev`). |

### 3.3 Public vs Private Access Recommendation

- **Analysis**: Question statement diagrams, answer option figures, and step-by-step explanations are educational test assets loaded by registered students and aspirants taking tests. Generating short-lived signed URLs for every option across hundreds of exam questions introduces unnecessary server latency and impedes CDN caching.
- **Recommendation**:
  1. **Uploads and Deletions**: 100% **Private**, executed strictly server-side by Express using AWS SDK v3 credentials.
  2. **Delivery (Read)**: **Public Read-Only** via Cloudflare Custom Domain (e.g. `media.prefix4mock.com`) or Cloudflare Managed `r2.dev` URL with Cloudflare Edge Caching (`Cache-Control: public, max-age=31536000, immutable`).

---

## 4. Stage 2 — Concrete Implementation Plan

### 4.1 Backend Environment Configuration

All Cloudflare R2 credentials will reside strictly in `backend/.env`. No secrets will ever be exposed to Next.js or client-side bundles.

#### Proposed Environment Variables:
```env
# Cloudflare R2 Storage Configuration
R2_ACCOUNT_ID=your_cloudflare_account_id_here
R2_ACCESS_KEY_ID=your_r2_access_key_id_here
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key_here
R2_BUCKET_NAME=prefix4mock
R2_ENDPOINT=https://your_cloudflare_account_id_here.r2.cloudflarestorage.com
R2_PUBLIC_BASE_URL=https://media.prefix4mock.com
```

#### Startup Validation (`backend/src/config/r2.ts`):
On server startup, validate that all six environment variables are populated. If any are missing or placeholder, log a non-fatal warning in development or throw a startup configuration error in production without printing secret values.

### 4.2 S3-Compatible Integration Architecture

Install the official AWS SDK v3 packages in `backend`:
```bash
npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
```

#### Singleton Storage Service (`backend/src/services/storage.service.ts`):
```typescript
import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

export class R2StorageService {
  private static client: S3Client;

  static getClient(): S3Client {
    if (!this.client) {
      this.client = new S3Client({
        region: "auto",
        endpoint: process.env.R2_ENDPOINT,
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID!,
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
        },
      });
    }
    return this.client;
  }

  static async uploadObject(params: {
    key: string;
    buffer: Buffer;
    contentType: string;
  }): Promise<{ storageKey: string; publicUrl: string }> { ... }

  static async deleteObject(key: string): Promise<boolean> { ... }
}
```

### 4.3 Upload Security & Validation
1. **Magic Bytes Validation**: Read the first 4-8 bytes of the binary buffer to verify authentic MIME types:
   - PNG: `89 50 4E 47`
   - JPEG: `FF D8 FF`
   - WebP: `52 49 46 46 ... 57 45 42 50`
   - GIF: `47 49 46 38`
2. **File Size Limit**: Strict 5 MB maximum per image.
3. **No SVG Allowed**: SVG files are rejected to eliminate Stored XSS vectors from embedded JavaScript.
4. **Sanitized Object Keys**: Never use browser-supplied filenames. Generate unique random UUID paths.

### 4.4 Object-Key Hierarchy Inside R2

```
questions/
├── statements/
│   └── {yyyy}/{mm}/{uuid}.{ext}
├── options/
│   └── {yyyy}/{mm}/{uuid}.{ext}
├── explanations/
│   └── {yyyy}/{mm}/{uuid}.{ext}
└── drafts/
    └── {userId}/{timestamp}_{uuid}.{ext}
```

### 4.5 Admin and Expert Unified Endpoint
- Create `POST /api/questions/upload` in `backend/src/routes/question.routes.ts`.
- Protected by `requireRole(["admin", "expert"])`.
- Both Admins and Experts use the exact same secure backend service without permission errors or Base64 fallback.
- Deprecate legacy Supabase storage in `AdminController.uploadMedia`.

### 4.6 Database Lifecycle & Cleanup
- When a question or option image is replaced: Upload the new image to R2, update PostgreSQL, and delete the prior R2 object key.
- When a question is deleted: Transactionally remove database rows and trigger deletion of associated R2 objects (`questions.question_media` storage keys).

---

## 5. Comparison: Current Supabase Storage vs. Proposed Cloudflare R2

| Feature / Metric | Legacy Supabase Storage | Proposed Cloudflare R2 Architecture |
| :--- | :--- | :--- |
| **Object Storage Protocol** | Proprietary PostgREST / Supabase JS | Standard AWS S3-compatible API (`@aws-sdk/client-s3`) |
| **Egress Fees** | High egress charges on heavy mock test traffic | **Zero egress fees ($0 / GB bandwidth)** |
| **Role Accessibility** | Admin-only (Experts blocked -> Base64 fallback) | **Unified Admin & Expert access (`requireRole(["admin", "expert"])`)** |
| **Global CDN Delivery** | Regional edge caching | Cloudflare 300+ city Global Anycast Edge CDN |
| **Security Validation** | Basic client extension check | Strict backend magic-byte binary header validation |
| **Object Key Safety** | Unscoped `questions/{timestamp}_{rand}` | Structured hierarchy (`questions/statements/`, `options/`) with UUIDs |
| **Database Synchronization** | Manual detached storage upload | Atomic metadata synchronization in `public.question_media` |

---

## 6. Pre-Implementation Checklist (Before Bucket Creation)

- [x] Full audit of frontend question creation and viewing components completed.
- [x] Full audit of backend routes and controllers completed.
- [x] Database media tables (`question_media`, `question_options`, `questions`) verified.
- [x] Existing database inventory checked (0 legacy image records).
- [x] Cloudflare R2 bucket naming constraint verified (uppercase invalid; lowercase required).
- [ ] User approval received for proposed bucket name `prefix4mock`.
- [ ] Cloudflare R2 bucket `prefix4mock` created in Cloudflare Dashboard.
- [ ] Cloudflare API token credentials generated (Access Key ID & Secret Access Key).
- [ ] Backend environment variables configured in `backend/.env`.

---

## 7. Stage 3 — Stop & User Approval Protocol

As instructed in the prompt, implementation and bucket creation are held until the user provides explicit authorization.

Please review the findings above. To proceed to bucket setup and credential configuration, provide your confirmation.

