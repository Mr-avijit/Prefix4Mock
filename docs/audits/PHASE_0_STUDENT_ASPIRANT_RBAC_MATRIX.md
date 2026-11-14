# PHASE 0: STUDENT & ASPIRANT RBAC & AUTHORIZATION MATRIX
## Prefix4Mock — Complete Role-Based Access Control Audit

### Document Status: Golden Security Audit Reference (Strictly Audit Only)
**Repository:** Prefix4Mock  
**Target Roles:** Student, Aspirant, Admin, Expert, Unauthenticated  
**Files Audited:** `backend/src/routes/student.routes.ts`, `backend/src/routes/aspirant.routes.ts`, `backend/src/middleware/role.middleware.ts`, `backend/src/middleware/auth.middleware.ts`, `backend/src/controllers/student.controller.ts`

---

## 1. Authentication & Role Derivation Flow

Every request entering the Express backend passes through `authenticateToken` (`backend/src/middleware/auth.middleware.ts`):

```
                       Incoming Request
                              │
               Has Bearer Token or Cookie?
                     ┌────────┴────────┐
                    YES                NO
                     │                 │
           Verify Session JWT     Reject 401 Unauthorized
                     │
            req.user = appUser
            req.user.role derived (e.g. 'student', 'aspirant', 'admin')
                     │
             requireOnboardingComplete (Enforces onboarding gate)
                     │
             requireRole([...allowedRoles]) (Route-level guard)
                     │
            Controller-Level Audience Filter (target_role vs req.user.role)
```

### Verified Middlewares:
1. **`requireAuth`**: Rejects missing or invalid tokens with HTTP `401 Unauthorized`.
2. **`requireOnboardingComplete`**: Blocks users who have not completed profile onboarding with HTTP `403 Forbidden` (`{"code": "ONBOARDING_INCOMPLETE"}`).
3. **`requireRole(allowedRoles)`**: Compares `req.user.role` against array of permitted roles. If not matched, returns `403 Forbidden` (`"Forbidden: Requires one of [...] permissions"`).

---

## 2. Endpoint-by-Endpoint RBAC Matrix

The table below documents the exact authorization behavior for every assessment endpoint across all possible user contexts.

| Endpoint | HTTP Method | Student Role | Aspirant Role | Admin Role | Expert Role | Unauthenticated | Route Middleware | Controller Rule | Status |
|---|---|---|---|---|---|---|---|---|---|
| `/api/student/mocks/available` | `GET` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Filters `target_role IN [userRole, 'all']` | `[VERIFIED]` |
| `/api/student/mocks/:mockId/register` | `POST` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Checks `mock.target_role === userRole \|\| 'all'` | `[VERIFIED]` |
| `/api/student/mocks/:mockId/details` | `GET` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Checks `mock.target_role === userRole \|\| 'all'` | `[VERIFIED]` |
| `/api/student/mocks/start` | `POST` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Validates registration, Quiz key, and role | `[VERIFIED]` |
| `/api/student/mocks/save-answer` | `POST` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Verifies `test_sessions.user_id === req.user.id` | `[VERIFIED]` |
| `/api/student/mocks/heartbeat` | `POST` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Updates `last_activity_at` for active session | `[VERIFIED]` |
| `/api/student/mocks/submit` | `POST` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Double-submission guard; server scoring | `[VERIFIED]` |
| `/api/student/mocks/session/:id` | `GET` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Strips `is_correct` flags from question options | `[VERIFIED]` |
| `/api/student/mocks/history` | `GET` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Scoped to `user_id = req.user.id` | `[VERIFIED]` |
| `/api/student/mocks/history/:sessionId` | `GET` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Scoped to `user_id = req.user.id` | `[VERIFIED]` |
| `/api/student/mocks/open/session` | `POST` | **ALLOW** | **ALLOW** | **ALLOW** | **BLOCK (403)** | **BLOCK (401)** | `requireRole(["student", "aspirant", "admin"])` | Creates dynamic practice session | `[VERIFIED]` |

---

## 3. Audience Filtering & Negative Isolation Proof

### 3.1 Server-Side Audience Filter (`student.controller.ts:429`)
```typescript
query = query.in("target_role", [userRole, "all"]).order("created_at", { ascending: false });
```
When evaluated:
- **Student User (`userRole = "student"`)**:
  - `target_role = 'student'` → **MATCH (Returned)**
  - `target_role = 'all'` → **MATCH (Returned)**
  - `target_role = 'aspirant'` → **EXCLUDED (Zero exposure)**
- **Aspirant User (`userRole = "aspirant"`)**:
  - `target_role = 'aspirant'` → **MATCH (Returned)**
  - `target_role = 'all'` → **MATCH (Returned)**
  - `target_role = 'student'` → **EXCLUDED (Zero exposure)**

### 3.2 Negative Discovery Automated Test Evidence
In `backend/src/tests/phase4-student-aspirant.test.ts`:
- **PASS 1.3**: Student discovery strictly excludes aspirant-only session.
- **PASS 2.3**: Aspirant discovery strictly excludes student-only session.
- **PASS 5**: Direct start without registration is rejected with `403 Forbidden`.
- **Outcome**: Role spoofing and audience leakage are structurally prevented at the database query layer.

---

## 4. Privilege Escalation & Session Hijacking Analysis

1. **Horizontal Privilege Escalation (User A accessing User B's Session)**:
   - In `StudentController.saveAnswer`, `submitMock`, and `getSessionDetails`:
     ```typescript
     .eq("id", sessionId)
     .eq("user_id", req.user.id)
     ```
   - Queries enforce `user_id = req.user.id`. A candidate cannot read, autosave, or submit another student's test session. Attempting to do so returns `404 Session not found` `[VERIFIED]`.
2. **Draft & Unpublished Session Leakage**:
   - In `StudentController.getSessionDetailsBeforeStart`:
     ```typescript
     if (userRole !== "admin" && ["draft", "pending_review", "rejected", "archived"].includes(mock.status)) {
       sendError(res, "Session not found", 404);
       return;
     }
     ```
   - Candidates cannot bypass discovery by directly requesting draft or pending sessions by UUID. They receive `404 Not Found` `[VERIFIED]`.
3. **Verdict**: **ZERO PRIVILEGE ESCALATION VULNERABILITIES IDENTIFIED.**

