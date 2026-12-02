# PREFIX4MOCK — PHASE 6C.3A
## Spoofed Image Validation Error-Handling Fix Report

**Status:** **`PHASE 6C.3A — FIX VERIFIED & COMPLETED`**  
**Completion Timestamp:** `2026-12-02T20:46:01+05:30` (`2026-12-02T15:16:01Z`)

---

## 1. Root Cause

In [`StorageService.verifyAndOptimizeBuffer`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/storage.service.ts#L496-L580):
1. Calling `await sharp(buffer).metadata()` or `await transformer.toBuffer()` on spoofed non-image bytes, truncated headers, or corrupted image streams caused Sharp / libvips to throw native decode errors (such as `"Input buffer contains unsupported image format"`, `"Input buffer has corrupt header:"`, or `"vipspng: libpng read error"`) with no HTTP `statusCode` property.
2. In [`MediaController.uploadDirect`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/media.controller.ts#L287-L291), the `catch` handler only mapped HTTP `400` if `err.message` included `"Invalid image binary"` or `"empty"`. Any native Sharp format/decode error bypassed those substrings and fell through to HTTP **`500`** (and likewise `finalizeUpload` previously returned `err.message` at `500` unconditionally).

---

## 2. Files Modified

1. [`backend/src/services/storage.service.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/storage.service.ts)
   - Added typed [`MediaValidationError`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/storage.service.ts#L46-L55) (`statusCode`, default `400`).
   - Added [`isSharpClientImageError`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/storage.service.ts#L61-L75) to match genuine client-supplied malformed/corrupt/unsupported image binary errors from Sharp (`unsupported image format`, `corrupt header`, `premature end`, `libpng`/`vipsjpeg`/`gifload`/`webpload`, etc.) while explicitly excluding OS/infrastructure failures (`out of memory`, `ENOMEM`, `EMFILE`, `allocate`, `EACCES`, `ENOENT`, `EPERM`, `EIO`) so runtime/infra faults still surface as HTTP `500`.
   - Normalized empty buffer (`400`), >5 MB buffer (`413`), unsupported image containers such as SVG (`400`), zero/invalid image dimensions (`400`), and Sharp metadata/decode errors (`400`) inside [`verifyAndOptimizeBuffer`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/storage.service.ts#L496-L580) before any R2 or database write runs.
2. [`backend/src/controllers/media.controller.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/media.controller.ts)
   - Added shared [`resolveMediaErrorResponse`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/media.controller.ts#L31-L42) helper used by both `uploadDirect` and `finalizeUpload` to emit controlled `MediaValidationError` / `4xx` responses while returning only a generic HTTP `500` message for unexpected Sharp, R2, or Prisma errors (no internal stack/DB/bucket/credential text leaked).
3. [`backend/src/tests/media-validation.test.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/media-validation.test.ts) *(new focused unit/controller test suite)*
   - Covers valid PNG & JPEG uploads, invalid MIME, unsupported extension, empty file, spoofed PNG ASCII payload, corrupt PNG header & corrupt IDAT bytes, unsupported SVG format, oversize >5 MB, and mocked unexpected Sharp OOM / R2 / Prisma failures.

---

## 3. Before & After Behavior

| Input / Failure | Before Fix (HTTP) | After Fix (HTTP) | Response / Guarantee |
|---|---:|---:|---|
| Invalid MIME (`text/plain`) | `400` | `400` | Controlled client error; 0 R2/DB writes |
| Unsupported extension (`.svg`) | `400` | `400` | Controlled client error; 0 R2/DB writes |
| Empty file (`0` bytes) | `400` | `400` | Controlled client error; 0 R2/DB writes |
| Spoofed `image/png` with ASCII payload | **`500`** | **`400`** | `"Invalid or corrupted image binary..."`; 0 R2/DB writes |
| Corrupt PNG header / corrupt IDAT data | **`500`** | **`400`** | `"Invalid or corrupted image binary..."` / `"Corrupted or unreadable image data..."`; 0 R2/DB writes |
| Unsupported format (`SVG` XML sent as `image/png`) | **`500`** | **`400`** | `"Unsupported image format. Allowed formats: JPG, PNG, WebP, GIF."`; 0 R2/DB writes |
| File > 5 MB | `413` | `413` | `"File size exceeds the 5 MB limit."`; 0 R2/DB writes |
| Unexpected Sharp/R2/DB failure | `500` *(could expose raw msg if non-SQL)* | `500` | Sanitized `"Internal server error"`, full error logged server-side only |

---

## 4. Focused Verification Results

### 4.1 TypeScript & Focused Unit/Controller Tests (`backend`)
- **`./node_modules/.bin/tsc --noEmit`**: **PASSED** (`exit 0`, zero errors).
- **`./node_modules/.bin/tsx src/tests/media-validation.test.ts`** *(R2 & Prisma boundaries mocked so zero extra R2 objects or DB rows are written)*: **12 PASSED, 0 FAILED**:
  - Valid PNG upload -> `200`, R2 upload mock `1`, DB create mock `1`
  - Valid JPEG upload -> `200`, R2 upload mock `1`, DB create mock `1`
  - Invalid MIME (`text/plain`) -> `400`, R2 `0`, DB `0`
  - Unsupported extension (`.svg`) -> `400`, R2 `0`, DB `0`
  - Empty file -> `400`, R2 `0`, DB `0`
  - Spoofed PNG ASCII payload -> `400`, R2 `0`, DB `0`
  - Corrupt PNG truncated header & corrupt IDAT -> `400`, R2 `0`, DB `0`
  - Unsupported SVG format disguised as PNG -> `400`, R2 `0`, DB `0`
  - Oversized file (>5 MB) -> `413`, R2 `0`, DB `0`
  - Unexpected Sharp OOM failure (mocked) -> `500`, internal error stripped, R2 `0`, DB `0`
  - Unexpected R2 signature failure (mocked) -> `500`, R2 bucket/credential text stripped, DB `0`
  - Unexpected Prisma DB failure (mocked) -> `500`, DB host text stripped, compensating `deleteObjectSafely` invoked once

### 4.2 Live Zero-Write Negative Staging HTTP Verification (`http://localhost:3000/api/media/upload` -> `:4000`)
- All `8` authenticated live staging negative probes **PASSED**:
  - `badMime` (`text/plain`): `400`
  - `badExt` (`.svg`): `400`
  - `empty` (`0` bytes): `400`
  - `spoofAscii` (`"THIS_IS_NOT_PNG_MAGIC_BYTES"`): `400`
  - `corruptHeader`: `400`
  - `corruptIdat`: `400`
  - `svgUnsupported`: `400`
  - `oversize` (`5 MB + 64 B`): `413`

---

## 5. Confirmation of Zero Invalid R2/DB Writes & Preserved Staging Artifacts

- `public.question_media` count before vs after live negative probes: **`8` -> `8`** (`0` new rows created; all `5` Phase 6C.2 `p6c_*` rows untouched).
- Cloudflare R2 `prefix4mock` `questions/` object count before vs after: **`7` -> `7`** (`0` new objects uploaded; `0` deleted).
- Taxonomy & question tables remain untouched (`class_subjects = 0`, `exam_category_subjects = 0`, `questions = 250`, `p6c_q_count = 0`).

---

## 6. Remaining Limitations

- Unexpected infrastructure-failure HTTP `500` cases (Sharp OOM, R2 `SignatureDoesNotMatch`, Prisma DB failure) were verified via mocked service/ORM boundaries in `media-validation.test.ts` rather than inducing outages on live staging infrastructure.
- `MediaController.finalizeUpload` uses the same updated `verifyAndOptimizeBuffer` and `resolveMediaErrorResponse` path; end-to-end presigned-PUT corrupt-object finalization was not executed live to avoid uploading extra test objects to R2 without explicit need.
- Phase 6C mapping-dependent tests remain paused pending Gate 1A Subject mapping approvals.
