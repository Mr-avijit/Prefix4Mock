# PREFIX4MOCK — DAY 2: STUDENT & ASPIRANT SESSION EXPERIENCE
## PHASE 1 COMPREHENSIVE ARCHITECTURE & AUDIT REPORT (FINAL REVISION)

**Target:** Complete, production-ready Mock and Quiz participation experience for Student and Aspirant users, including the **Quiz Session 4-Character Entry Key System**.  
**Architecture:** Next.js Frontend → Express API → Prisma / Supabase PostgreSQL.  
**Scope:** Architecture & Audit Specification Only. Application code, database schemas, and environment files remain untouched until Phase 2 user approval.

---

## 1. Executive Summary & Status Classification

This audit document distinguishes between:
- **`[EXISTING VERIFIED BEHAVIOR]`**: Inspected and verified against actual running codebase, schema, and API controllers.
- **`[PLANNED IMPLEMENTATION]`**: Approved architectural designs to be implemented in Phase 2.
- **`[SECURITY ASSUMPTIONS REQUIRING VALIDATION]`**: Edge cases and threat scenarios to be empirically verified in the Phase 2 test suite.

### Core Discoveries Summary
1. **`[EXISTING VERIFIED BEHAVIOR]` Aspirant RBAC Lockout:** All mock execution endpoints (`/api/student/mocks/*`) enforce `requireRole(["student", "admin"])`. Aspirants receive **`HTTP 403 Forbidden`**. No corresponding endpoints exist under `/api/aspirant/mocks/*`.
2. **`[EXISTING VERIFIED BEHAVIOR]` Non-Existent `session_responses` Table:** `StudentController.saveAnswer` and `StudentController.submitMock` query a non-existent table `public.session_responses` (returning PostgREST error `PGRST205`). Consequently, during `submitMock`, 0 answers are loaded and all submitted tests evaluate to **0 attempted and 100% unanswered**. The real PostgreSQL relational table in the database schema is **`public.test_answers`**, while session answers are also stored in JSON column `test_sessions.answers_snapshot`.
3. **`[EXISTING VERIFIED BEHAVIOR]` Missing Session Registration Endpoint:** Although `public.session_registrations` exists with a unique constraint `uq_session_registration(mock_id, user_id)`, there is no participant API for a Student or Aspirant to register for an upcoming session or check registration status.
4. **`[EXISTING VERIFIED BEHAVIOR]` Missing Pre-Exam Session Details API:** There is no participant-facing endpoint to view mock/quiz metadata before starting (instructions, syllabus, marks, negative marking, start time, registration status).
5. **`[EXISTING VERIFIED BEHAVIOR]` Subscription Entitlement Over-Restriction:** `StudentController.startMock` strictly blocks any user without an active paid subscription or trial (`HTTP 402`), even for free or public mocks and quizzes.
6. **`[EXISTING VERIFIED BEHAVIOR]` Missing Aspirant Mock Hub UI:** The route `frontend/app/aspirant/mocks/page.tsx` does not exist, and `navigationConfig.ts` omits "Test Hub / Mocks" for the `aspirant` role.
7. **`[EXISTING VERIFIED BEHAVIOR]` Frontend Payload Shape Mismatch:** `AssessmentPlayerClient` expects `{ mock, questions, session }` directly at the top level of the JSON response, whereas `StudentController.getSessionDetails` returns `{ success: true, data: { state, questions, time_remaining, ... } }`.
8. **`[PLANNED IMPLEMENTATION]` Quiz Session 4-Character Entry Key System:** A production-grade cryptographic Entry Key system must be added exclusively for Quiz sessions, including backend generation, dual-secret storage (keyed HMAC-SHA256 + AES-256-GCM), distributed rate limiting, and owner-only management.

---

## 2. Quiz Session 4-Character Entry Key Architecture

### 2.1 Cryptographic Key Generation
- **Format:** Exactly 4 characters, uppercase alphanumeric `[A-Z0-9]` (e.g. `A7K2`, `M9P4`, `B2X8`).
- **Entropy Space:** $36^4 = 1,679,616$ combinations.
- **Algorithm:** Node.js `crypto.randomInt(0, 36)` mapped to character set `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ`.
- **Generation Lifecycle Triggers `[PLANNED IMPLEMENTATION]`:**
  - **Draft → Scheduled:** Generates a key if one does not already exist.
  - **Scheduled → Live:** **Preserves** the existing Entry Key intact.
  - **Rescheduling / Metadata Updates:** **Preserves** the existing Entry Key intact. Repeated updates to title, instructions, or dates will never rotate or invalidate the key.
  - **Explicit Authorized Regeneration:** Invalidates the previous key and issues a new one only via audited owner/Admin action with confirmation.
  - **Cancelled / Completed:** Rejects all joining attempts.
  - **Mock Sessions:** **NEVER** generates, stores, or requires an Entry Key.

---

### 2.2 Dual Cryptographic Secrets Architecture

Two independent, cryptographically isolated environment secrets are enforced:

| Secret | Purpose | Cryptographic Standard | Usage Rules |
| :--- | :--- | :--- | :--- |
| **`QUIZ_KEY_HMAC_SECRET`** | Key Verification Lookup | Keyed HMAC-SHA256 (RFC 2104) | Generates `key_hash` for constant-time matching via `crypto.timingSafeEqual`. Never salted with client data; strictly a keyed HMAC. |
| **`QUIZ_KEY_ENCRYPTION_SECRET`** | Storage Encryption at Rest | AES-256-GCM (NIST SP 800-38D) | 32-byte key (derived via SHA-256 if string format varies). Unique 12-byte IV per encryption (`crypto.randomBytes(12)`). 16-byte authentication tag. |

```
┌────────────────────────────────────────────────────────────────────────┐
│                        QUIZ ENTRY KEY ARCHITECTURE                     │
│                                                                        │
│   Plaintext Key: "M9P4" (Exists ONLY in memory during generation)      │
│                                                                        │
│   ┌───────────────────────────────┐  ┌───────────────────────────────┐ │
│   │ Layer 1: Keyed HMAC           │  │ Layer 2: Reversible Encrypted │ │
│   │                               │  │        Ciphertext at Rest     │ │
│   │ Keyed HMAC-SHA256("M9P4",     │  │ AES-256-GCM("M9P4",           │ │
│   │   QUIZ_KEY_HMAC_SECRET)       │  │   QUIZ_KEY_ENCRYPTION_SECRET, │ │
│   │ -> Constant-time verification │  │   IV: 12-byte random)         │ │
│   │ -> One-way lookup anchor      │  │ -> Stored: iv + tag + cipher  │ │
│   └──────────────┬────────────────┘  └───────────────┬───────────────┘ │
│                  │                                   │                 │
│                  ▼                                   ▼                 │
│         Stored in: public.quiz_entry_keys (key_hash, key_encrypted)    │
└────────────────────────────────────────────────────────────────────────┘
```

#### Secret Validation & Key Rotation Specification `[PLANNED IMPLEMENTATION]`
- **Startup Validation:** Backend initialization asserts that `QUIZ_KEY_HMAC_SECRET` and `QUIZ_KEY_ENCRYPTION_SECRET` are both defined and distinct. If either is missing, server startup fails with a fatal configuration error.
- **Key Versioning for Rotation:** Ciphertext payloads in `key_encrypted` include a version identifier:
  `{ "v": 1, "iv": "<hex>", "tag": "<hex>", "ciphertext": "<hex>" }`
  When rotating `QUIZ_KEY_ENCRYPTION_SECRET`, previous versions can be decrypted using legacy keys during the migration window.
- **Zero-Exposure Policy:** Neither secret is ever transmitted to the frontend, embedded in tokens, or printed in application logs.

---

### 2.3 Database Model & Collision Safety

#### Table Definition: `public.quiz_entry_keys` `[PLANNED IMPLEMENTATION]`
```sql
CREATE TABLE IF NOT EXISTS public.quiz_entry_keys (
  mock_id UUID PRIMARY KEY REFERENCES public.mocks(id) ON DELETE CASCADE,
  key_hash VARCHAR(64) NOT NULL,
  key_encrypted TEXT NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

-- Database-enforced collision safety for active/scheduled quizzes
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_quiz_key_hash 
ON public.quiz_entry_keys(key_hash);
```

#### Transactional Collision Handling
1. `QuizKeyService` generates a random 4-character candidate.
2. Computes `HMAC-SHA256(candidate, QUIZ_KEY_HMAC_SECRET)`.
3. Encrypts candidate with AES-256-GCM.
4. Executes atomic `INSERT` inside a database transaction.
5. If PostgreSQL raises `23505` (unique constraint violation on `uq_active_quiz_key_hash`), the transaction catches the collision and retries with a new random candidate (up to 5 retries).
6. **Scoped Query Verification:** Submitted keys are always verified against the specific session ID:
   `SELECT * FROM public.quiz_entry_keys WHERE mock_id = :quizId`.
   One session's key can never authorize access to another session.

---

### 2.4 Prevention of Verification Bypass

To guarantee that a Quiz cannot start without server-side key verification:
1. **Atomic Start & Verification Workflow `[PLANNED IMPLEMENTATION]`:**
   - In `StudentController.startMock`:
     - If `mock.session_type === 'quiz'`:
       - The request body **must** include `{ entryKey: string }`.
       - If `!entryKey`, returns `HTTP 400 Bad Request` (`"Entry Key is required to participate in this Quiz session."`).
       - Invokes `QuizKeyService.verifyKey(mockId, entryKey, req.user.id, clientIp)`.
       - If rate-limited $\to$ `HTTP 429 Too Many Requests`.
       - If verification fails $\to$ `HTTP 403 Forbidden` (`"Invalid Entry Key. X attempts remaining."`).
       - If verification succeeds $\to$ resets failed attempts counter, registers participant in `session_registrations`, and initializes the `test_sessions` record.
     - If `mock.session_type === 'mock'`:
       - `entryKey` is completely ignored. Standard Mock registration and start flow executes.
2. **Immutability of Authorization:**
   - No separate verification token is needed because key validation, participant registration, and session creation execute **atomically in the same backend request**.
   - Frontend validation alone cannot initiate a test. Attempting to call `startMock` with an invalid or omitted key is blocked at the database boundary.

---

### 2.5 Production-Grade Distributed Rate Limiting

#### Architecture `[PLANNED IMPLEMENTATION]`
- **Primary Engine:** Redis distributed cache (atomic `INCR` + `EXPIRE`).
- **Persistent Fallback Engine:** PostgreSQL table `public.quiz_key_rate_limits`:
  ```sql
  CREATE TABLE IF NOT EXISTS public.quiz_key_rate_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    failed_attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ(6),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_quiz_user_rate_limit UNIQUE (mock_id, user_id)
  );
  ```

#### Enforcement Rules
- **Per-User/Quiz Limit:** Maximum **5 failed attempts** per user per Quiz session within **15 minutes**.
- **Lockout Action:** On the 5th failed attempt, `locked_until` is set to `now() + 15 minutes`.
- **Active Lockout Rejection:** While `now() < locked_until`, any verification attempt immediately returns:
  `HTTP 429 Too Many Requests` (`"Too many incorrect key attempts. This quiz session is locked for 15 minutes."`).
- **Success Reset Policy:** A successful key verification immediately resets `failed_attempts = 0` and clears `locked_until`.
- **Distributed Consistency:** Survives application server restarts, process crashes, and multi-instance container deployments.
- **Global IP Rate Limit:** Max 20 verification requests per minute per IP address.

---

### 2.6 Owner & Admin Management Interface
- **Key Display (`GET /api/expert/mocks/:id/entry-key` & `GET /api/admin/mocks/:id/entry-key`):**
  - Requires authenticated Admin or the specific creator (`req.user.id === mock.created_by`).
  - Unrelated Experts receive **`HTTP 403 Forbidden`**. Participants receive **`HTTP 403 Forbidden`**.
  - Decrypts AES ciphertext and returns `{ entryKey: "M9P4", createdAt: "..." }`.
  - Frontend displays an **"Entry Key: M9P4"** card with a one-click **"Copy Key"** button.
- **Key Regeneration (`POST /api/expert/mocks/:id/regenerate-entry-key`):**
  - Authorized only for Admin or the owning Expert.
  - Updates `key_hash` and `key_encrypted` atomically.
  - Frontend prompts: *"Regenerating the Entry Key will invalidate the previous key. Any participant who has not yet joined will require the new key. Proceed?"*

---

## 3. Audit of Existing Codebase Defects & Resolutions

### 1. Aspirant RBAC Route Lockout
- **`[EXISTING VERIFIED BEHAVIOR]`:** In [`student.routes.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/student.routes.ts#L18-L25), routes use `requireRole(["student", "admin"])`. Aspirants receive `HTTP 403 Forbidden`.
- **`[PLANNED IMPLEMENTATION]`:** Update route middleware to `requireRole(["student", "aspirant", "admin"])` on all participant mock/quiz endpoints so both roles have authorized access.

### 2. Non-Existent `session_responses` Table
- **`[EXISTING VERIFIED BEHAVIOR]`:** In [`student.controller.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/student.controller.ts#L564), `saveAnswer` and `submitMock` query `public.session_responses`. PostgREST returns `PGRST205` ("table not found"). All submitted tests receive a score of 0 because answers are never retrieved.
- **`[PLANNED IMPLEMENTATION]`:**
  - Persist per-question answers to canonical PostgreSQL table **`public.test_answers`** (`session_id`, `question_id`, `selected_option_ids`, `time_spent_seconds`, `answered_at`).
  - Maintain active answer cache in `test_sessions.answers_snapshot` (JSONB).
  - In `submitMock`, evaluate answers from `test_sessions.answers_snapshot` and `test_answers`, calculating correct answers, incorrect penalties, and unanswered counts accurately.

### 3. Missing Session Registration API
- **`[EXISTING VERIFIED BEHAVIOR]`:** Table `public.session_registrations` exists with unique constraint `uq_session_registration(mock_id, user_id)`, but no participant registration endpoint exists.
- **`[PLANNED IMPLEMENTATION]`:** Implement `POST /api/student/mocks/:mockId/register` to record user registration, preventing duplicates via `ON CONFLICT (mock_id, user_id) DO NOTHING`.

### 4. Missing Pre-Exam Session Details API
- **`[EXISTING VERIFIED BEHAVIOR]`:** No participant endpoint exists to preview session details by `mock_id` before starting.
- **`[PLANNED IMPLEMENTATION]`:** Implement `GET /api/student/mocks/:mockId/details` returning title, description, session type (`mock` vs `quiz`), schedule, rules, question count, duration, registration status, attempt eligibility, and `requires_entry_key`.

### 5. Subscription Entitlement Over-Restriction
- **`[EXISTING VERIFIED BEHAVIOR]`:** [`startMock`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/student.controller.ts#L453-L463) returns `HTTP 402` for all users without an active paid subscription, even for public/free sessions.
- **`[PLANNED IMPLEMENTATION]`:** Bypass subscription requirement if `mock.visibility === 'public'` or `mock.mock_type === 'free'`. Require active subscription only for premium/private sessions.

### 6. Frontend Payload Shape Mismatch
- **`[EXISTING VERIFIED BEHAVIOR]`:** [`AssessmentPlayerClient.tsx`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/shared/library/AssessmentPlayerClient.tsx#L76-L78) expects `{ mock, questions, session: { timeRemainingSeconds } }` directly on root, but controller wraps in `{ success: true, data: { ... } }`.
- **`[PLANNED IMPLEMENTATION]`:** Normalize API response in `getSessionDetails` and client unwrapper to ensure seamless test loading and countdown restoration.

### 7. Missing Aspirant Frontend Route & Navigation
- **`[EXISTING VERIFIED BEHAVIOR]`:** `frontend/app/aspirant/mocks/page.tsx` is missing; [`navigationConfig.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/dashboard/navigationConfig.ts) lacks a "Test Hub / Mocks" link for Aspirants.
- **`[PLANNED IMPLEMENTATION]`:** Create `frontend/app/aspirant/mocks/page.tsx` rendering `MocksHubClient` and add navigation entry under `roles: ["aspirant"]`.

---

## 4. Reusable vs. Missing Components Matrix

| Component / Asset | Type | Status | Action in Phase 2 |
| :--- | :--- | :--- | :--- |
| **`AssessmentPlayerClient.tsx`** | Frontend | Reusable (High Quality) | Preserve timer, palette, review flags, auto-submit; normalize payload handling. |
| **`TestHubClient.tsx`** | Frontend | Reusable (High Quality) | Preserve history listing, expandable question breakdown with correct keys. |
| **`WizardView.tsx`** | Frontend | Reusable | Preserve 6-step open mock configurator. |
| **`MockExecuteClient.tsx`** | Frontend | Reusable | Preserve multi-state orchestrator (`loading`, `wizard`, `running`, `completed`). |
| **`MocksHubClient.tsx`** | Frontend | Needs Upgrade | Add tabs for "Mock Exams" vs "Quiz Sessions" and "Live" vs "Upcoming". |
| **`Aspirant Mocks Page`** | Frontend | **Missing** | Create `frontend/app/aspirant/mocks/page.tsx`. |
| **`Aspirant Nav Item`** | Frontend | **Missing** | Add to `navigationConfig.ts` for role `aspirant`. |
| **`QuizEntryKeyModal.tsx`** | Frontend | **New Feature** | Create 4-character input modal with auto-caps, error alerts, and lockout timer. |
| **`QuizKeyManager.tsx`** | Frontend | **New Feature** | Display Entry Key badge and "Copy Key" button in Admin & Expert session managers. |
| **`quiz_entry_keys` Table** | Database | **New Feature** | Add migration `0050` with partial unique index `uq_active_quiz_key_hash`. |
| **`quiz_key_rate_limits` Table** | Database | **New Feature** | Add persistent fallback rate-limit table with `(mock_id, user_id)` constraint. |
| **`session_registrations`** | Database | Verified Existing | Reusable existing model for participant pre-registrations. |
| **`test_answers`** | Database | Verified Existing | Reusable existing model for per-question answer persistence. |
| **`test_sessions` & `test_results`** | Database | Verified Existing | Reusable existing models for execution tracking and score aggregation. |

---

## 5. Security Assumptions Requiring Verification

The following security assertions will be verified through automated tests during Phase 2 implementation:

1. **`[SECURITY ASSUMPTIONS REQUIRING VALIDATION]`**: A user cannot start a Quiz session through `startMock` by omitting `entryKey` or passing an invalid key.
2. **`[SECURITY ASSUMPTIONS REQUIRING VALIDATION]`**: An Entry Key generated for Quiz A cannot authorize access to Quiz B, even if both are active simultaneously.
3. **`[SECURITY ASSUMPTIONS REQUIRING VALIDATION]`**: Five consecutive incorrect Entry Key submissions result in an enforced 15-minute lockout (`HTTP 429`) across backend restarts.
4. **`[SECURITY ASSUMPTIONS REQUIRING VALIDATION]`**: Plaintext Entry Keys are never returned in participant listing, search, or details endpoints.
5. **`[SECURITY ASSUMPTIONS REQUIRING VALIDATION]`**: Non-creator Experts cannot access `GET /api/expert/mocks/:id/entry-key` for another Expert's Quiz.
6. **`[SECURITY ASSUMPTIONS REQUIRING VALIDATION]`**: Editing a Quiz session's title or schedule does not alter or invalidate its existing Entry Key.
7. **`[SECURITY ASSUMPTIONS REQUIRING VALIDATION]`**: Retaking a submitted test is blocked with `HTTP 403` when `mock_rules_and_security.retake_allowed === false`.

---

## 6. Revised Phase 2 Implementation Roadmap

```mermaid
flowchart TD
    A["Stage A: Database Migration 0050 (quiz_entry_keys & rate_limits)"] --> B["Stage B: Cryptographic Service (Dual-Secret Key Architecture)"]
    B --> C["Stage C: Backend RBAC, test_answers Persistence & Scoring Fixes"]
    C --> D["Stage D: Participant Registration & Details APIs"]
    D --> E["Stage E: Atomic Quiz Start with Key Verification & Rate Limiting"]
    E --> F["Stage F: Creator & Admin Entry Key Retrieval / Regeneration APIs"]
    F --> G["Stage G: Aspirant Frontend Route & Navigation"]
    G --> H["Stage H: Session Discovery UI & Quiz Entry Key Modal"]
    H --> I["Stage I: Multi-Role End-to-End Automated Verification"]
```

### Stage A: Database Migration 0050
- File: `supabase/migrations/0050_quiz_session_entry_keys.sql`
- Tables created:
  - `public.quiz_entry_keys (mock_id UUID PRIMARY KEY, key_hash VARCHAR(64), key_encrypted TEXT, created_at, updated_at)`
  - Partial unique index `uq_active_quiz_key_hash ON public.quiz_entry_keys(key_hash)`
  - `public.quiz_key_rate_limits (mock_id UUID, user_id UUID, failed_attempts INT, locked_until TIMESTAMPTZ)`

### Stage B: Cryptographic Service (`QuizKeyService`)
- 4-character alphanumeric generation (`[A-Z0-9]`).
- Keyed `HMAC-SHA256` using `QUIZ_KEY_HMAC_SECRET`.
- Authenticated `AES-256-GCM` using `QUIZ_KEY_ENCRYPTION_SECRET` (32-byte key, 12-byte IV, 16-byte tag).
- Transactional collision handling with retry loop.
- Hook into `createMock` and `updateMock`: generate on transition to `scheduled`/`live`; preserve across rescheduling and updates.

### Stage C: Backend RBAC, Answer Scoring & Defect Fixes
- Update `student.routes.ts` to authorize `["student", "aspirant", "admin"]` across all participant endpoints.
- Update `StudentController.saveAnswer` to persist answers to `public.test_answers` and `test_sessions.answers_snapshot`.
- Update `StudentController.submitMock` to evaluate answers from `test_sessions.answers_snapshot` and `test_answers`, calculating positive and negative marks accurately.
- Update `StudentController.startMock` to allow free/public sessions without subscription blocks.
- Normalize `StudentController.getSessionDetails` payload shape for `AssessmentPlayerClient`.

### Stage D: Participant Registration & Details APIs
- Implement `GET /api/student/mocks/:mockId/details` for pre-exam overview (metadata, schedule, rules, registration status, `requires_entry_key`).
- Implement `POST /api/student/mocks/:mockId/register` upserting into `public.session_registrations` with duplicate prevention.

### Stage E: Atomic Quiz Start & Distributed Rate Limiter
- Update `StudentController.startMock`:
  - When `session_type === 'quiz'`: require `entryKey`, verify atomically via `QuizKeyService.verifyKey`, enforce 5-attempt/15-min lockout (`HTTP 429`), and initialize session upon success.
  - When `session_type === 'mock'`: proceed without entry key.

### Stage F: Creator & Admin Entry Key Management APIs
- Implement `GET /api/expert/mocks/:id/entry-key` and `GET /api/admin/mocks/:id/entry-key`.
- Implement `POST /api/expert/mocks/:id/regenerate-entry-key` and `POST /api/admin/mocks/:id/regenerate-entry-key`.
- Verify cross-owner Experts are strictly blocked (`HTTP 403`).

### Stage G: Aspirant Frontend Route & Navigation
- Create `frontend/app/aspirant/mocks/page.tsx` rendering `MocksHubClient`.
- Add "Test Hub / Mocks" to `navigationConfig.ts` under role `aspirant`.

### Stage H: Session Discovery UI & Quiz Entry Key Modal
- Enhance `MocksHubClient`:
  - Category tabs: "All Sessions", "Mock Exams", "Quiz Sessions".
  - Status tabs: "Live Now", "Upcoming Scheduled".
  - Session details preview modal with "Register" / "Join" buttons.
  - 4-character Entry Key modal for Quiz sessions with input masking, auto-caps, error countdown, and lockout states.
- Enhance Admin & Expert Quiz builders/management views to display the generated Entry Key with a "Copy Key" action.

### Stage I: Multi-Role End-to-End Automated Verification
- Automated integration test suite verifying:
  - Student & Aspirant discovery of live and scheduled Mocks and Quizzes.
  - Registration in `session_registrations`.
  - Quiz Entry Key validation: valid key succeeds, invalid key rejected (`HTTP 403`), 5 failed attempts locks user out (`HTTP 429`).
  - Mock sessions join without entry keys.
  - Cross-user session isolation: User A cannot access or submit User B's session.
  - Answer persistence and accurate grading calculation with positive/negative marks.
- Backend TypeScript compilation check (`npm --prefix backend run build`).

---

**AUDIT & ARCHITECTURE UPDATE COMPLETE — AWAITING USER APPROVAL BEFORE PROCEEDING TO PHASE 2 IMPLEMENTATION.**
