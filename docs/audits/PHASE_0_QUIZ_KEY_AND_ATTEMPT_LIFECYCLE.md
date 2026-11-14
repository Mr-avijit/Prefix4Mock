# PHASE 0: QUIZ ENTRY KEY & ATTEMPT LIFECYCLE
## Forensic Verification of Key Verification, Rate Limiting & Attempt State Machine

### Document Status: Golden Technical Specification (Strictly Audit Only)
**Repository:** Prefix4Mock  
**Target Roles:** Student, Aspirant  
**Files Audited:** `backend/src/services/quiz-key.service.ts`, `backend/src/controllers/student.controller.ts`, `backend/prisma/schema.prisma`

---

## 1. End-to-End Quiz Entry Key Sequence

The complete cryptographic validation and session creation sequence is executed as follows:

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Student / Aspirant
    participant Client as MocksHubClient / ExecuteSessionModal
    participant Proxy as Next.js Proxy (/api/student/mocks/start)
    participant Controller as StudentController.startMock
    participant QKService as QuizKeyService.verifyKey
    participant DB as PostgreSQL (quiz_entry_keys & quiz_key_rate_limits)
    participant SessionDB as PostgreSQL (test_sessions & session_registrations)

    Candidate->>Client: Enters 4-Character PIN (e.g. "A7K9")
    Client->>Proxy: POST /api/student/mocks/start { mockId, entryKey: "A7K9" }
    Proxy->>Controller: Forwards request with Bearer JWT
    Controller->>Controller: Validates mock exists, status = "live", target_role matches
    Controller->>QKService: verifyKey(mockId, "A7K9", userId, clientIp)
    
    QKService->>DB: Check IP rate limit (<20/min) & user lockout in quiz_key_rate_limits
    alt Account is currently locked (locked_until > now)
        QKService-->>Controller: { valid: false, locked: true, lockedUntil }
        Controller-->>Client: 429 Too Many Requests { locked: true, error: "Account locked..." }
    end

    QKService->>DB: Query stored record from quiz_entry_keys (mock_id)
    QKService->>QKService: Compute HMAC-SHA256 of candidate key using QUIZ_KEY_HMAC_SECRET
    QKService->>QKService: crypto.timingSafeEqual(candidateBuffer, storedBuffer)

    alt Hash Mismatch (Invalid PIN)
        QKService->>DB: Upsert failed_attempts += 1. If >= 5, set locked_until = now + 15 mins
        QKService-->>Controller: { valid: false, attemptsRemaining }
        Controller-->>Client: 403 Forbidden { error: "Invalid Entry Key. X attempts remaining." }
    else Hash Matches (Valid PIN)
        QKService->>DB: Reset failed_attempts = 0, locked_until = null
        QKService-->>Controller: { valid: true }
        Controller->>SessionDB: Upsert session_registrations { mock_id, user_id, status: "registered" }
        Controller->>SessionDB: Check existing active session in test_sessions
        alt Active Attempt Exists (status in ['created', 'active', 'paused'])
            Controller-->>Client: 409 Conflict { sessionId, status: "conflict" }
        else Fresh Attempt
            Controller->>SessionDB: Insert test_sessions { status: "active", mock_session_type: "live" }
            Controller-->>Client: 200 OK { success: true, session: newSession }
        end
    end
    Client->>Candidate: Redirects to /dashboard/execute/:sessionId
```

---

## 2. Answers to Section 6 Forensic Questions

| # | Question | Verified Answer from Codebase | Source Evidence |
|---|---|---|---|
| **1** | Does the frontend submit key to `/start` or `/verify-key`? | **Submits to `/start`.** The payload is `{ mockId, entryKey }`. | `frontend/components/dashboard/student/mock/MocksHubClient.tsx:173-180` |
| **2** | Does `/verify-key` independently exist? | **NO.** Neither Next.js nor Express has a `/verify-key` route. | `backend/src/routes/student.routes.ts` & filesystem inspection |
| **3** | Which endpoint invokes `QuizKeyService.verifyKey()`? | `StudentController.startMock` directly invokes it at line 705. | `backend/src/controllers/student.controller.ts:705` |
| **4** | Is the key validated against the correct `mockId`? | **YES.** `quiz_entry_keys.findUnique({ where: { mock_id: mockId } })`. | `backend/src/services/quiz-key.service.ts:251` |
| **5** | Is a valid key sufficient to create registration? | **YES.** `startMock` executes auto-registration upon key match. | `backend/src/controllers/student.controller.ts:725-734` |
| **6** | Does verification create a session, or is a separate start request needed? | **Single atomic request.** Verification inside `startMock` initializes and returns the test session immediately. | `backend/src/controllers/student.controller.ts:784-804` |
| **7** | What happens on invalid key submission? | `quiz_key_rate_limits.failed_attempts` increments, returns `403 Forbidden` with `attemptsRemaining`. | `backend/src/services/quiz-key.service.ts:275-300` |
| **8** | What happens after 5 failed attempts? | User is locked out for 15 minutes (`429 Too Many Requests`). | `backend/src/services/quiz-key.service.ts:285` |
| **9** | Is the 15-minute lockout persisted? | **YES.** Persisted in PostgreSQL table `public.quiz_key_rate_limits` column `locked_until`. | `backend/prisma/schema.prisma:1754` |
| **10** | Is the lockout atomic under concurrent requests? | **YES.** Uses PostgreSQL `upsert` with constraint `uq_quiz_key_user_mock`. | `backend/prisma/schema.prisma:1759` |
| **11** | Is rate limiting shared across instances? | **YES.** Backed by PostgreSQL, independent of node process memory. | `backend/src/services/quiz-key.service.ts:240` |
| **12** | Are timing-safe comparisons used? | **YES.** `crypto.timingSafeEqual(candidateBuffer, storedBuffer)`. | `backend/src/services/quiz-key.service.ts:266` |
| **13** | Is plaintext key exposed in participant responses? | **NO.** Striped from all candidate API endpoints. | `backend/src/controllers/student.controller.ts` |
| **14** | Can one Quiz's key authorize another Quiz? | **NO.** Keys are unique primary keys on `mock_id` in `quiz_entry_keys`. | `backend/prisma/schema.prisma:1737` |

---

## 3. Database Schema: Models & Enum Verification

### 3.1 Canonical Model: `quiz_entry_keys` (`backend/prisma/schema.prisma:1736-1746`)
```prisma
model quiz_entry_keys {
  mock_id       String   @id @db.Uuid
  key_hash      String   @db.VarChar(64)
  key_encrypted String   @db.Text
  created_at    DateTime @default(now()) @db.Timestamptz(6)
  updated_at    DateTime @default(now()) @db.Timestamptz(6)
  mocks         mocks    @relation(fields: [mock_id], references: [id], onDelete: Cascade, onUpdate: NoAction)

  @@unique([key_hash], map: "uq_active_quiz_key_hash")
  @@schema("public")
}
```
*Note on historical naming:* The encrypted column is named **`key_encrypted`**, NOT `key_ciphertext`.

### 3.2 Canonical Model: `quiz_key_rate_limits` (`backend/prisma/schema.prisma:1748-1763`)
```prisma
model quiz_key_rate_limits {
  id              String       @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  mock_id         String       @db.Uuid
  user_id         String       @db.Uuid
  client_ip       String       @db.VarChar(45)
  failed_attempts Int          @default(0)
  locked_until    DateTime?    @db.Timestamptz(6)
  last_attempt_at DateTime     @default(now()) @db.Timestamptz(6)

  @@unique([mock_id, user_id], map: "uq_quiz_key_user_mock")
  @@index([client_ip, last_attempt_at], map: "idx_quiz_key_ip")
  @@index([mock_id, user_id], map: "idx_quiz_key_mock_user")
}
```

---

## 4. Test Session Status Enum & Attempt State Machine

### 4.1 Canonical PostgreSQL Enum: `test_session_status_enum` (`backend/prisma/schema.prisma:3211-3221`)
```prisma
enum test_session_status_enum {
  created
  active
  paused
  submitted
  expired
  abandoned
  force_submitted

  @@schema("public")
}
```

> [!IMPORTANT]
> **Resolution of Previous Audit Conflict:**  
> The string `'in_progress'` is **INVALID** and does not exist in PostgreSQL.  
> Active sessions in Prefix4Mock are represented by statuses: **`'created'`, `'active'`, and `'paused'`**.

### 4.2 Attempt State Transition Table

| Source State | Trigger Event | Destination State | Allowed? | API / Handler | Resulting Action & Side Effects |
|---|---|---|---|---|---|
| *None* | `POST /mocks/start` (Fresh) | `active` | **YES** | `StudentController.startMock` | Inserts `test_sessions`, creates `attempt_number = 1`, computes `expires_at`. |
| `created` / `active` / `paused` | `POST /mocks/start` (Duplicate) | `active` (unchanged) | **BLOCKED (409)** | `StudentController.startMock` | Returns `409 Conflict` with `sessionId`. Client redirects to resume attempt. |
| `active` | Autosave payload | `active` | **YES** | `StudentController.saveAnswer` | Updates `test_answers` & `test_sessions.answers_snapshot`. |
| `active` | `POST /mocks/heartbeat` | `active` | **YES** | `StudentController.heartbeat` | Updates `test_sessions.last_activity_at = now()`. |
| `active` | Candidate submits | `submitted` | **YES** | `StudentController.submitMock` | Computes score, accuracy, negative marks; writes `test_results`. |
| `active` | Timer passes `expires_at` | `expired` | **YES** | Server timer / cron | Rejects subsequent answer updates with `400 Bad Request`. |
| `active` | Admin forces submit | `force_submitted` | **YES** | Control Room API | Auto-evaluates current snapshot; terminates candidate exam window. |
| `submitted` / `expired` | Repeat submit call | Unchanged | **BLOCKED (400)** | `StudentController.submitMock` | Double submission guard returns `400 Bad Request`. |
| `submitted` / `expired` | Retake if policy allows | `active` | **YES** | `StudentController.startMock` | Increments `attempt_number = priorAttempts + 1`. |

