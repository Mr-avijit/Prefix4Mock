# PHASE 0: API PROXY & ENDPOINT MATRIX
## Student & Aspirant Assessment Execution Network Trace

### Document Status: Forensic Verification Report (Strictly Audit Only)
**Repository:** Prefix4Mock  
**Target Roles:** Student, Aspirant  
**Files Audited:** `frontend/app/api/student/mocks/`, `frontend/lib/backend-proxy.ts`, `backend/src/routes/student.routes.ts`, `backend/src/routes/aspirant.routes.ts`

---

## 1. Complete Route Inventory & Discrepancy Matrix

The table below correlates every Next.js App Router API proxy route with its corresponding Express backend endpoint, noting actual filesystem presence, exported HTTP methods, and status codes.

| # | Route Category | Next.js Proxy Route Path | File Exists on Disk? | HTTP Methods | Express Target Endpoint | Express Controller Method | Handled Status Codes | Status Classification |
|---|---|---|---|---|---|---|---|---|
| **1** | Discovery | `frontend/app/api/student/mocks/available/route.ts` | **YES** | `GET, POST` | `GET /api/student/mocks/available` | `StudentController.getAvailableMocks` | 200, 401, 500 | `[VERIFIED]` |
| **2** | Start / Resume / Quiz Key | `frontend/app/api/student/mocks/start/route.ts` | **YES** | `GET, POST` | `POST /api/student/mocks/start` | `StudentController.startMock` | 200, 400, 401, 402, 403, 404, 409, 429, 500 | `[VERIFIED]` |
| **3** | Active Session Environment | `frontend/app/api/student/mocks/session/[id]/route.ts` | **YES** | `GET, POST` | `GET /api/student/mocks/session/:id` | `StudentController.getSessionDetails` | 200, 401, 404, 500 | `[VERIFIED]` |
| **4** | Pre-Registration | `frontend/app/api/student/mocks/[mockId]/register/route.ts` | **NO** (Folder only) | *None* | `POST /api/student/mocks/:mockId/register` | `StudentController.registerForSession` | 200, 400, 401, 403, 404, 500 | `[MISSING]` |
| **5** | Pre-Exam Details | `frontend/app/api/student/mocks/[mockId]/details/route.ts` | **NO** (Folder only) | *None* | `GET /api/student/mocks/:mockId/details` | `StudentController.getSessionDetailsBeforeStart` | 200, 401, 403, 404, 500 | `[MISSING]` |
| **6** | Quiz Key Standalone | `frontend/app/api/student/mocks/[mockId]/verify-key/route.ts` | **NO** (Folder does not exist) | *None* | *None* (Verified inside `/start`) | *None* (Embedded in `startMock`) | N/A | `[CONFLICTING AUDIT EVIDENCE]` (Resolved) |
| **7** | Autosave Answer | `frontend/app/api/student/mocks/save-answer/route.ts` | **YES** | `POST` | `POST /api/student/mocks/save-answer` | `StudentController.saveAnswer` | 200, 400, 401, 404, 500 | `[VERIFIED]` |
| **8** | Session Heartbeat | `frontend/app/api/student/mocks/heartbeat/route.ts` | **YES** | `POST` | `POST /api/student/mocks/heartbeat` | `StudentController.heartbeat` | 200, 401, 404, 500 | `[VERIFIED]` |
| **9** | Final Submission | `frontend/app/api/student/mocks/submit/route.ts` | **YES** | `POST` | `POST /api/student/mocks/submit` | `StudentController.submitMock` | 200, 400, 401, 404, 500 | `[VERIFIED]` |
| **10** | Attempt History List | `frontend/app/api/student/mocks/history/route.ts` | **YES** | `GET` | `GET /api/student/mocks/history` | `StudentController.getMockHistory` | 200, 401, 500 | `[VERIFIED]` |
| **11** | History Session Breakdown | `frontend/app/api/student/mocks/history/[sessionId]/route.ts` | **YES** | `GET` | `GET /api/student/mocks/history/:sessionId` | `StudentController.getMockHistorySession` | 200, 401, 404, 500 | `[VERIFIED]` |
| **12** | Open Practice Wizard Config | `frontend/app/api/student/mocks/open/config/route.ts` | **YES** | `GET` | `GET /api/student/mocks/open/config` | `StudentController.getOpenMockConfig` | 200, 500 | `[VERIFIED]` |
| **13** | Open Practice Taxonomy | `frontend/app/api/student/mocks/open/taxonomy/route.ts` | **YES** | `GET` | `GET /api/student/mocks/open/taxonomy` | `StudentController.getOpenMockTaxonomy` | 200, 500 | `[VERIFIED]` |
| **14** | Open Practice Session Create | `frontend/app/api/student/mocks/open/session/route.ts` | **YES** | `POST` | `POST /api/student/mocks/open/session` | `StudentController.createOpenMockSession` | 200, 401, 500 | `[VERIFIED]` |
| **15** | Open Practice Save Wizard | `frontend/app/api/student/mocks/open/wizard/route.ts` | **YES** | `POST` | `POST /api/student/mocks/open/wizard` | `StudentController.saveOpenMockWizard` | 200, 401, 500 | `[VERIFIED]` |
| **16** | Open Practice Launch | `frontend/app/api/student/mocks/open/start/route.ts` | **YES** | `POST` | `POST /api/student/mocks/open/start` | `StudentController.startOpenMock` | 200, 401, 500 | `[VERIFIED]` |

---

## 2. Forensic Analysis of Missing Proxies

### 2.1 The Registration Proxy Void
- **Disk Evidence**:
  ```
  Directory: frontend/app/api/student/mocks/[mockId]/register
  (0 files found)
  ```
- **Client Impact**:
  In `MocksHubClient.tsx:88`:
  `await fetch('/api/student/mocks/' + mockId + '/register', { method: 'POST' });`
  When executed in a browser, this hits the Next.js server, which returns `404 Not Found` with `text/html`. The client throws `"Failed to register for session"`.
- **Backend Readiness**:
  The Express backend endpoint `POST /api/student/mocks/:mockId/register` is 100% operational, fully tested, and passing all unit/integration tests (verified via `testGroupB` in `phase4-student-aspirant.test.ts`).
- **Remediation Code Required (Phase 1)**:
  `frontend/app/api/student/mocks/[mockId]/register/route.ts`:
  ```typescript
  import { NextRequest } from "next/server";
  import { forwardToBackend } from "@/lib/backend-proxy";

  export async function POST(req: NextRequest) {
    return forwardToBackend(req);
  }
  ```

### 2.2 The Pre-Exam Details Proxy Void
- **Disk Evidence**:
  ```
  Directory: frontend/app/api/student/mocks/[mockId]/details
  (0 files found)
  ```
- **Backend Readiness**:
  Express endpoint `GET /api/student/mocks/:mockId/details` returns safe session metadata, target class, subject, venue, and registration status while stripping question answer keys.
- **Remediation Code Required (Phase 1)**:
  `frontend/app/api/student/mocks/[mockId]/details/route.ts`:
  ```typescript
  import { NextRequest } from "next/server";
  import { forwardToBackend } from "@/lib/backend-proxy";

  export async function GET(req: NextRequest) {
    return forwardToBackend(req);
  }
  ```

---

## 3. Proxy Helper Behavior & Authentication Forwarding (`@/lib/backend-proxy.ts`)

The universal proxy helper `forwardToBackend` (`frontend/lib/backend-proxy.ts`) was audited line-by-line:

1. **Authentication Token Forwarding**:
   - Lines 36-39: Extracts `app_access_token` or `app_session` from Next.js HttpOnly cookies via `await cookies()`.
   - Lines 52-56: If `Authorization` header is absent in incoming fetch, injects `headers['authorization'] = Bearer ${accessToken}`.
   - Line 46: Forwards raw `Cookie` header intact.
2. **Path & Query Preservation**:
   - Line 25: Maps `pathname = options.targetPath || req.nextUrl.pathname`.
   - Lines 29-33: Loops through `req.nextUrl.searchParams` and appends all query parameters to the backend request URL.
3. **Payload Streaming**:
   - Lines 73-88: Correctly branches between `multipart/form-data`, `application/json`, and raw text bodies.
4. **Status & Error Passthrough**:
   - Lines 100-117: Preserves backend HTTP status code (`res.status`), error messages, and JSON structure.
   - Line 129: Catches network disconnects and returns `502 Bad Gateway`.

---

## 4. Client-to-Route Calling Mismatches

| Frontend Client Component | Line # | Endpoint Called | Real Route Status | Resolution |
|---|---|---|---|---|
| `MocksHubClient.tsx` | 88 | `/api/student/mocks/${mockId}/register` | **404 (Missing proxy file)** | Add `register/route.ts` in Phase 1 |
| `MocksHubClient.tsx` | 128 | `/api/student/mocks/start` | **200 (Proxy exists)** | Verified working |
| `MocksHubClient.tsx` | 173 | `/api/student/mocks/start` (with `entryKey`) | **200 (Proxy exists)** | Verified working |
| `MocksHubClient.tsx` | 69 | `/api/student/mocks/available` | **200 (Proxy exists)** | Verified working |
| `AspirantDashboardClient.tsx` | 69 | `/api/student/mocks/available` | **200 (Proxy exists)** | Express backend allows `aspirant` role on student routes |
| `StudentDashboardClient.tsx` | 74 | `/api/student/mocks/available` | **200 (Proxy exists)** | Verified working |

