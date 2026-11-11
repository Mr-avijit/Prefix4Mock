# PREFIX4MOCK — DAY 2 IMPLEMENTATION & VERIFICATION REPORT
## Student & Aspirant Session Experience + 4-Character Quiz Entry Key System
**Date:** 7 November 2026  
**Status:** COMPLETE & VERIFIED (30/30 Integration Tests PASS, 0 TypeScript Errors)

---

## 1. Executive Summary

Day 2 implementation has been completed in strict accordance with the approved architecture specification ([`DAY_2_STUDENT_ASPIRANT_AUDIT.md`](./DAY_2_STUDENT_ASPIRANT_AUDIT.md)).

All core objectives for Day 2 have been achieved:
1. **Full Student & Aspirant Role Parity**: Aspirants now possess equal discovery, registration, session starting, answer persistence, and submission capabilities alongside Students without `HTTP 403` authorization blocks.
2. **Cryptographically Secure 4-Character Quiz Entry Key System**:
   - Automated 4-character uppercase alphanumeric (`[0-9A-Z]`) generation upon scheduling a Quiz session.
   - Dual-secret separation: keyed HMAC-SHA256 (`QUIZ_KEY_HMAC_SECRET`) for fast, non-reversible constant-time lookups and AES-256-GCM (`QUIZ_KEY_ENCRYPTION_SECRET`) with IV and auth tag for authorized owner retrieval.
   - Zero key generation or requirement for Mock sessions (strict Quiz isolation maintained).
   - Key preservation across session edits, rescheduling, and status transitions.
3. **Persistent Distributed Rate-Limiting & Lockout**:
   - Database-backed tracking in `public.quiz_key_rate_limits`.
   - Strict 5-failed-attempts threshold per user/mock leading to a 15-minute hard lockout (`HTTP 429`).
   - IP-level rate-limiting (20 req/min) preventing distributed brute-force attacks.
4. **Resolution of Discovered Production Defects**:
   - Replaced phantom table `session_responses` with canonical relational table `public.test_answers` and `test_sessions.answers_snapshot`, completely eliminating `PGRST205` errors.
   - Fixed submission grading logic to properly evaluate stored answers against `question_options`, computing accurate marks and persisting results to `public.test_results`.
   - Added public/free session bypass allowing non-subscribers to participate without `HTTP 402` blocks.
5. **Quality & Verification**:
   - **Backend TypeScript Build**: 0 errors (`npx tsc --noEmit` exit code 0).
   - **Frontend TypeScript Build**: 0 errors (`npx tsc --noEmit` exit code 0).
   - **Day 2 Integration Test Suite**: **30/30 PASSED** (`backend/src/tests/day2-student-aspirant-experience.test.ts`).
   - **Day 1 Security Regression Suite**: **29/29 PASSED** (`backend/src/tests/final-security-verification.test.ts`).

---

## 2. Architecture & Database Migration

### A. Database Migration: `0050_quiz_session_entry_keys.sql`
File: [`supabase/migrations/0050_quiz_session_entry_keys.sql`](../../supabase/migrations/0050_quiz_session_entry_keys.sql)

```sql
-- 1. Table for secure storage of Quiz Entry Keys
CREATE TABLE IF NOT EXISTS public.quiz_entry_keys (
    mock_id UUID PRIMARY KEY REFERENCES public.mocks(id) ON DELETE CASCADE,
    key_hash VARCHAR(64) NOT NULL,
    key_encrypted TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_quiz_key_hash 
ON public.quiz_entry_keys (key_hash);

-- 2. Table for distributed rate-limiting & brute-force protection
CREATE TABLE IF NOT EXISTS public.quiz_key_rate_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    client_ip VARCHAR(45) NOT NULL,
    failed_attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_quiz_key_user_mock 
ON public.quiz_key_rate_limits (mock_id, user_id);

CREATE INDEX IF NOT EXISTS idx_quiz_key_rate_limits_ip_time 
ON public.quiz_key_rate_limits (client_ip, last_attempt_at);
```

### B. Prisma Schema Synchronization
File: [`backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma)
- Added `model quiz_entry_keys` linked 1-to-1 with `mocks`.
- Added `model quiz_key_rate_limits` with user and mock foreign keys.
- Regenerated Prisma client via `npx prisma generate`.

---

## 3. Cryptographic Entry Key Service & Lifecycle Hooks

File: [`backend/src/services/quiz-key.service.ts`](../../backend/src/services/quiz-key.service.ts)

### A. Cryptographic Foundations
- **Generation (`generateCandidateKey`)**: Exactly 4 characters from `[0-9A-Z]` (36^4 = 1,679,616 combinations) generated via `crypto.randomInt()`.
- **Keyed HMAC-SHA256 (`hashKey`)**: Computes a 64-character hex hash with `QUIZ_KEY_HMAC_SECRET` (fallback development default provided). Allows constant-time lookup without storing plaintext.
- **AES-256-GCM (`encryptKey` / `decryptKey`)**: Encrypts plaintext using `QUIZ_KEY_ENCRYPTION_SECRET` with a unique 12-byte initialization vector (IV) and 16-byte authentication tag per record. Format: `${ivHex}:${authTagHex}:${ciphertextHex}`.
- **Constant-Time Verification (`verifyKey`)**: Uses `crypto.timingSafeEqual` between candidate hash and stored hash to prevent timing side-channel attacks.

### B. Lifecycle Integration in `MockService`
File: [`backend/src/services/mock.service.ts`](../../backend/src/services/mock.service.ts)
- **`createMock`**: When `session_type === 'quiz'` and initial status is `scheduled` or `live`, calls `QuizKeyService.ensureQuizKey(mock.id)`.
- **`updateMock`**: Preserves existing keys when updating or rescheduling a Quiz session. If moving from `draft` to `scheduled`/`live` for the first time, lazily generates a key.
- **Collision Retry Safety**: Wraps insertion in a retry loop (up to 5 retries on Prisma unique constraint collision `P2002`).

### C. Owner & Admin Key Management Endpoints
- **Expert Endpoints** ([`backend/src/controllers/expert.controller.ts`](../../backend/src/controllers/expert.controller.ts), [`backend/src/routes/expert.routes.ts`](../../backend/src/routes/expert.routes.ts)):
  - `GET /api/expert/mocks/:id/entry-key`: Retrieves decrypted plaintext key strictly for the owning Expert. Non-owners are rejected with `HTTP 403 Forbidden`.
  - `POST /api/expert/mocks/:id/regenerate-entry-key`: Regenerates a new 4-character key strictly for the owning Expert.
- **Admin Endpoints** ([`backend/src/controllers/admin.controller.ts`](../../backend/src/controllers/admin.controller.ts), [`backend/src/routes/admin.routes.ts`](../../backend/src/routes/admin.routes.ts)):
  - `GET /api/admin/mocks/:id/entry-key`: Admin oversight access to any Quiz Entry Key.
  - `POST /api/admin/mocks/:id/regenerate-entry-key`: Platform-level audited key regeneration.

---

## 4. Participant Experience & Defect Resolutions

### A. Role Parity for Aspirants
Files: [`backend/src/routes/student.routes.ts`](../../backend/src/routes/student.routes.ts), [`backend/src/routes/aspirant.routes.ts`](../../backend/src/routes/aspirant.routes.ts)
- Updated route guards from `requireRole(["student", "admin"])` to `requireRole(["student", "aspirant", "admin"])`.
- Forwarded `/api/aspirant/mocks/*` endpoints directly to `StudentController` ensuring 100% feature parity.

### B. Pre-Exam Discovery & Registration Flow
File: [`backend/src/controllers/student.controller.ts`](../../backend/src/controllers/student.controller.ts)
- `GET /api/student/mocks/available`: Supports filtering by `?session_type=all|mock|quiz` and `?status=all|live|scheduled`. Enriches payloads with `is_registered`, `active_session_id`, and `requires_entry_key: session.session_type === 'quiz'`.
- `GET /api/student/mocks/:mockId/details`: Dedicated pre-exam details endpoint returning session rules, timing, question counts, and user registration status without exposing questions or entry keys.
- `POST /api/student/mocks/:mockId/register`: Pre-registers participant in `public.session_registrations` before the live start time.

### C. Atomic Session Start & Entry Key Verification
- Endpoint: `POST /api/student/mocks/:id/start`
- **Mock Workflow**: No Entry Key required. Starts session directly.
- **Quiz Workflow**:
  - Requires `req.body.entryKey`. Missing key returns `HTTP 400 Bad Request`.
  - Executes `QuizKeyService.verifyKey(mockId, entryKey, userId, clientIp)`.
  - Failed attempt 1-4 returns `HTTP 403 Forbidden` with `"Invalid Entry Key. X attempt(s) remaining."`.
  - 5th failed attempt locks out the user for 15 minutes, returning `HTTP 429 Too Many Requests`.
  - Submitting any key during an active lockout immediately returns `HTTP 429`.
  - On valid key, atomically upserts registration, creates or retrieves active `test_sessions`, generates `answers_snapshot`, and returns `HTTP 200`.

### D. Canonical Answer Saving & Evaluation
- **Fix for `saveAnswer`**: Replaced queries to non-existent `session_responses` with canonical relational table `public.test_answers` and JSON snapshot `test_sessions.answers_snapshot`.
- **Fix for `submitMock`**: Evaluates submitted answers against `public.question_options` (where `is_correct = true`), calculates correct/incorrect counts, marks awarded, updates `test_answers.marks_awarded`, and persists summary metrics into `public.test_results`.

---

## 5. Frontend UI/UX Enhancements

1. **Aspirant Portal Navigation**:
   - Added `"Test Hub / Mocks"` (`/aspirant/mocks`) to [`frontend/components/dashboard/navigationConfig.ts`](../../frontend/components/dashboard/navigationConfig.ts).
   - Created dedicated page [`frontend/app/aspirant/mocks/page.tsx`](../../frontend/app/aspirant/mocks/page.tsx) rendering `<MocksHubClient role="aspirant" />`.
2. **Modernized Mocks Hub Client** ([`frontend/components/dashboard/student/mock/MocksHubClient.tsx`](../../frontend/components/dashboard/student/mock/MocksHubClient.tsx)):
   - Distinct tabs for **"Mock Exams"**, **"Quiz Sessions"**, and **"Open Practice"**.
   - Sub-filters for **"Live Now"** and **"Upcoming & Scheduled"**.
   - Clear action buttons: "Pre-Register" for scheduled sessions, "Resume" for active sessions, and "Start Exam" / "Enter Quiz".
   - Integrated **Quiz Entry Key Modal**: 4-character auto-capitalized input with countdown feedback for remaining attempts and lockouts.
3. **Owner Entry Key Badge** ([`frontend/components/shared/QuizEntryKeyBadge.tsx`](../../frontend/components/shared/QuizEntryKeyBadge.tsx)):
   - Embeds into Admin ([`frontend/app/admin/mocks/page.tsx`](../../frontend/app/admin/mocks/page.tsx)) and Expert ([`frontend/app/expert/mocks/page.tsx`](../../frontend/app/expert/mocks/page.tsx)) session listings.
   - Allows creator/admin to view plaintext key, copy with one click, and regenerate when authorized.
4. **Assessment Player Normalization**:
   - Updated [`MockExecuteClient.tsx`](../../frontend/components/dashboard/student/mock/MockExecuteClient.tsx) and [`AssessmentPlayerClient.tsx`](../../frontend/components/shared/library/AssessmentPlayerClient.tsx) to handle nested envelopes (`data.data || data`).

---

## 6. Comprehensive Verification Matrix

File: [`backend/src/tests/day2-student-aspirant-experience.test.ts`](../../backend/src/tests/day2-student-aspirant-experience.test.ts)

| # | Test Case Description | Expected Result | Status |
|---|---|---|:---:|
| **1.1** | Candidate key generation | Exactly 4 uppercase alphanumeric chars `[0-9A-Z]` | **PASS** |
| **1.2** | Keyed HMAC-SHA256 calculation | 64-character hex, case-insensitive match | **PASS** |
| **1.3** | AES-256-GCM authenticated encryption | Round-trip decrypt matches original plaintext | **PASS** |
| **2.1** | Create scheduled Quiz session | Direct publish, status = scheduled | **PASS** |
| **2.2** | Automatic Entry Key generation | Record created in `quiz_entry_keys` | **PASS** |
| **2.3** | Decryptable key for creator | Plaintext matches generated candidate | **PASS** |
| **2.4** | Mock session isolation | Mock session creates 0 records in `quiz_entry_keys` | **PASS** |
| **3.1** | Session update key preservation | Rescheduling retains existing Entry Key unchanged | **PASS** |
| **3.2** | Status transition key preservation | Transition to live retains existing Entry Key | **PASS** |
| **4.1** | Owning Expert key retrieval | Plaintext key returned with HTTP 200 | **PASS** |
| **4.2** | Cross-expert key isolation | Non-owning Expert blocked with HTTP 403 | **PASS** |
| **4.3** | Admin key retrieval oversight | Platform Admin retrieves key for any Quiz | **PASS** |
| **4.4** | Admin key regeneration | Audited rotation produces new key | **PASS** |
| **5.1** | Student session discovery | Discovers live and scheduled sessions | **PASS** |
| **5.2** | Aspirant session discovery | Aspirant authorized without HTTP 403 | **PASS** |
| **5.3** | Aspirant pre-registration | Upserts into `public.session_registrations` | **PASS** |
| **5.4** | Pre-exam session details | Reflects verified `is_registered` status | **PASS** |
| **6.1** | Quiz start without entry key | Rejected with HTTP 400 Bad Request | **PASS** |
| **6.2.1** | Invalid entry key attempt 1/5 | HTTP 403 with 4 attempts remaining | **PASS** |
| **6.2.2** | Invalid entry key attempt 2/5 | HTTP 403 with 3 attempts remaining | **PASS** |
| **6.2.3** | Invalid entry key attempt 3/5 | HTTP 403 with 2 attempts remaining | **PASS** |
| **6.2.4** | Invalid entry key attempt 4/5 | HTTP 403 with 1 attempt remaining | **PASS** |
| **6.3** | 5th failed entry key attempt | HTTP 429 Too Many Requests (15-min lockout) | **PASS** |
| **6.4** | Valid key submitted during lockout | Strictly rejected with HTTP 429 | **PASS** |
| **6.5** | Valid key verification & auto-start | Atomically verifies, auto-registers & starts session (HTTP 200) | **PASS** |
| **7.1** | Mock exam start (no key required) | Starts session without key; public session bypasses subscription | **PASS** |
| **8.1** | Answer saving (PGRST205 resolution) | `saveAnswer` succeeds without error on missing table | **PASS** |
| **8.2** | Answer persistence | Answer stored in canonical relational table `public.test_answers` | **PASS** |
| **8.3** | Mock submission evaluation | Scores correct marks evaluated from `question_options` | **PASS** |
| **8.4** | Metric persistence | Results saved in `public.test_results` | **PASS** |

**Summary: 30 PASSED, 0 FAILED (100% Pass Rate)**

---

## 7. Regression Verification
The Day 1 Security Suite ([`backend/src/tests/final-security-verification.test.ts`](../../backend/src/tests/final-security-verification.test.ts)) was executed alongside Day 2 tests:
- **29/29 PASSED (0 regressions)**
- SEC-3.17 (Quiz-to-Mock approval rejection) retains HTTP 409 Conflict.
- SEC-3.19 (Database error sanitization) retains clean HTTP 500 response without leaking internal PostgreSQL or Prisma details.

