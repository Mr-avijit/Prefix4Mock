# PREFIX4MOCK — AUTHENTICATION SESSION PERSISTENCE ROOT-CAUSE AUDIT
**Document Reference**: `AUTH_SESSION_PERSISTENCE_ROOT_CAUSE_AUDIT.md`  
**Date**: November 9, 2026  
**Auditor**: Senior Full-Stack Architect & Principal Security Engineer  
**System Target**: Prefix4Mock Authentication & Session Lifecycle (Express, Next.js 16, PostgreSQL)  
**Status**: **ROOT-CAUSE AUDIT COMPLETED — P0 DEFECTS PINPOINTED**

---

## 1. EXECUTIVE OVERVIEW

An exhaustive, end-to-end trace of the complete authentication lifecycle across frontend client code, Next.js proxy/middleware, Server Components, Server Actions, Express controllers, Express middleware, and PostgreSQL database functions was conducted.

The core failure — **"After a user logs in successfully, their authenticated session does not remain active reliably for a sufficiently long period"** — is caused by a multi-layered architectural breakdown between short-lived access tokens (15m), refresh token rotation, and cookie context boundaries in Next.js App Router and Express:

1. **Server Component Token Refresh Trap**: Server Components invoke `getAuthenticatedUser()`, which attempts to verify the JWT signature using secrets not available to the frontend. Failing this, it calls `/api/auth/refresh` on every page load. In Next.js App Router, Server Components **cannot mutate cookies** (`cookieStore.set` throws or is ignored). The database rotates the refresh token, but the browser retains the old token. After 60 seconds, the next navigation presents the old token, triggering PostgreSQL `reuse_detected`, which **unilaterally revokes the entire session family**!
2. **Missing Client-Side 401 Interception & Background Timer**: All frontend UI components call native `window.fetch("/api/...")` directly without a refresh interceptor. No background timer refreshes the token before the 15-minute access token expires. After 15 minutes of user activity, all API requests fail with HTTP 401.
3. **Backend Express Middleware Non-Renewal**: Express `authenticateToken` middleware rejects requests with 401 immediately if the access token is expired or absent, even when a valid, active 7-day `app_refresh_token` cookie is present on the request.
4. **Missing Multi-Tab Synchronization**: Competing tabs operate independently, causing rotation race conditions that exceed grace windows and trigger reuse revocation.

---

## 2. DETAILED FINDINGS & ROOT-CAUSE IDENTIFICATION

### ISSUE 1: Server Component Token Refresh Rotation Without Cookie Mutation Capability
- **Classification**: **VERIFIED ROOT CAUSE**
- **Exact File & Function**:
  - `frontend/lib/supabase/server.ts` -> `getAuthenticatedUser()` (lines 179–287)
  - `frontend/lib/actions/adminDashboard.ts` -> `getAdminDashboardSummary()` (line 44)
  - `frontend/lib/supabase/middleware.ts` -> `verifyAppSessionToken()` (lines 140–182)
- **Existing Behaviour**:
  - `getAuthenticatedUser()` in `server.ts` is invoked by Server Components (e.g. `admin/dashboard/page.tsx`).
  - It tries to verify the JWT access token signature against `SERVER_ENV.JWT_ACCESS_SECRET` / `process.env.JWT_ACCESS_SECRET`.
  - These secrets are not present in `frontend/.env` (and should never be exposed to the frontend runtime).
  - `secrets` array is empty, signature verification always evaluates to `false`, and line 234 executes on **every single server page render**:
    ```ts
    const res = await fetch(`${backendOrigin}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    ```
  - The Express backend calls `SessionService.rotateRefreshToken()`, updating PostgreSQL `public.user_sessions`: `refresh_token_hash` becomes `newHash` and `rotated_from_hash` becomes `oldHash`.
  - However, in Next.js App Router, **Server Components execute in a read-only cookie context**. Calling `cookieStore.set()` inside a Server Component throws an error (caught silently by line 284).
  - Consequently, the browser's `app_refresh_token` cookie **remains the old refresh token**.
  - After 60 seconds (when the database grace period in `rotate_refresh_token` expires), any page refresh or navigation presents the old token again.
  - PostgreSQL executes:
    ```sql
    -- OUTSIDE GRACE PERIOD: Genuine token reuse / replay attack detected!
    UPDATE public.user_sessions
    SET revoked_at = NOW(), is_revoked = TRUE, revocation_reason = 'reuse_detected'
    WHERE family_id = v_session.family_id;
    ```
  - **The user's session is completely destroyed, and they are booted back to the login screen!**
- **Reproduction Steps**:
  1. Log in to `/admin/dashboard` or `/student/dashboard`.
  2. Wait 65 seconds (longer than the 60s grace period).
  3. Press F5 (browser refresh).
  4. The page hits `getAuthenticatedUser()`, presents the un-updated old refresh token, triggers `reuse_detected`, revokes the session, and redirects to `/?auth=required`.
- **Security Impact**:
  - Critical availability defect. Legitimate, active user sessions are falsely flagged as replay attacks and terminated.
- **Affected Roles**:
  - All roles: Admin, Expert, Student, Aspirant.
- **Proposed Correction**:
  - Prohibit Server Components from executing destructive refresh token rotation.
  - Move session refreshing to contexts that can mutate response cookies: Next.js Middleware (`frontend/proxy.ts` / `lib/supabase/middleware.ts`) and Client-Side API handlers.
  - In `getAuthenticatedUser()`, if running in a Server Component, read and validate existing claims or delegate session validation to the backend `/api/auth/me` endpoint without rotating the refresh token.

---

### ISSUE 2: Absence of Client-Side 401 Interception and Proactive Refresh Timer
- **Classification**: **VERIFIED ROOT CAUSE**
- **Exact File & Function**:
  - `frontend/components/shared/AuthProvider.tsx` -> `checkBackendSession` (lines 189–274)
  - `frontend/lib/api-client.ts` (isolated, unused)
  - Frontend client components (`StudentDashboardClient.tsx`, `AspirantDashboardClient.tsx`, `ExpertDashboardClient.tsx`, `CandidateDetailsDrawer.tsx`, `AssessmentPlayerClient.tsx`, `LiveMockBuilder.tsx`)
- **Existing Behaviour**:
  - Access tokens have a 15-minute TTL (`ACCESS_TOKEN_DURATION_MINUTES = 15`).
  - `AuthProvider` only verifies session on initial mount (`useEffect(..., [])`). It does NOT schedule any background timer to refresh the token before 15 minutes expire.
  - When a user stays on a page for > 15 minutes (taking a test, reviewing a question bank, monitoring a control room), the access token expires.
  - Components call raw `window.fetch("/api/...")`.
  - When the access token expires, Express `authenticateToken` returns HTTP 401.
  - There is no global fetch interceptor to catch the 401, refresh the token via `/api/auth/refresh`, and retry the original request.
  - The API call permanently fails. During live exams, candidate answers fail to autosave or submit!
- **Reproduction Steps**:
  1. Log in as a Student and open a mock exam or the dashboard.
  2. Leave the tab open for 15 minutes.
  3. Click "Save Answer", "Start Mock", or any action button.
  4. The request fails with HTTP 401 Unauthorized.
- **Security Impact**:
  - Candidate session drop during live examinations, leading to data loss and unsubmitted tests.
- **Affected Roles**:
  - All roles: Student, Aspirant, Expert, Admin.
- **Proposed Correction**:
  - 1. **Proactive Timer**: In `AuthProvider.tsx`, schedule a proactive refresh timer (e.g. at 12–14 minutes, before the 15-minute token expires).
  - 2. **Tab Wake Listener**: Add `visibilitychange` and `focus` event listeners in `AuthProvider.tsx` so that when a user switches tabs or wakes a sleeping laptop, it checks token freshness and refreshes proactively.
  - 3. **Single-Flight Fetch Interceptor**: Implement a resilient client-side `apiFetch` utility / interceptor that handles 401 responses, performs a deduplicated refresh, updates cookies, and retries the original request.

---

### ISSUE 3: Backend Express Middleware Rejection on Expired Access Token Despite Valid Refresh Cookie
- **Classification**: **VERIFIED ROOT CAUSE**
- **Exact File & Function**:
  - `backend/src/middleware/auth.middleware.ts` -> `authenticateToken` (lines 20–89)
- **Existing Behaviour**:
  - `authenticateToken` only checks `req.cookies[SessionService.ACCESS_COOKIE_NAME]` or `req.cookies[SessionService.COOKIE_NAME]`.
  - If the access token is expired or absent, it immediately returns:
    `sendError(res, "Authorization required. Please log in.", 401)`.
  - It completely ignores `req.cookies[SessionService.REFRESH_COOKIE_NAME]`, even though the client is sending a valid, active 7-day refresh token in the exact same cookie header!
- **Reproduction Steps**:
  1. Let the 15-minute access token expire (or delete `app_access_token` while retaining `app_refresh_token`).
  2. Send any authenticated request to Express, e.g. `GET /api/student/dashboard/summary`.
  3. Express returns 401 instead of recognizing the valid refresh token and renewing the session.
- **Security Impact**:
  - Forces unnecessary 401 errors on active, legitimate users.
- **Affected Roles**:
  - All roles: Student, Aspirant, Expert, Admin.
- **Proposed Correction**:
  - In `authenticateToken`: If the access token is expired or missing, check if `req.cookies[SessionService.REFRESH_COOKIE_NAME]` exists.
  - If refresh token cookie exists, perform an internal session renewal via `SessionService.rotateRefreshToken(refreshToken, req)`.
  - If rotation succeeds: attach fresh `Set-Cookie` headers on `res`, populate `req.user`, and call `next()`.
  - This allows the user's request to succeed seamlessly, returning the requested data AND fresh cookies in one single roundtrip!

---

### ISSUE 4: Multi-Tab Concurrency & Race Conditions
- **Classification**: **CONFIRMED DEFECT**
- **Exact File & Function**:
  - `frontend/components/shared/AuthProvider.tsx`
  - `backend/src/services/session.service.ts`
- **Existing Behaviour**:
  - When a user has multiple tabs open, each tab operates in its own isolated JavaScript runtime.
  - If both tabs attempt to refresh around the same time, or if Tab 1 refreshes and Tab 2 subsequently sends an old token outside the grace period, Tab 2 triggers token reuse revocation.
- **Reproduction Steps**:
  1. Open two tabs with the same logged-in account.
  2. Leave both tabs idle for 15 minutes.
  3. Tab 1 refreshes the session.
  4. 70 seconds later, Tab 2 tries to refresh with its cached refresh token.
  5. The backend flags reuse and revokes both sessions.
- **Security Impact**:
  - Multi-tab users frequently get logged out.
- **Proposed Correction**:
  - Add client-side multi-tab synchronization via `BroadcastChannel` or `storage` events. When one tab refreshes, it broadcasts the refresh event so other tabs synchronize their state without firing competing refresh requests.

---

### ISSUE 5: `verifyAppSessionToken` in Next.js Middleware Fails Silently Due to Missing Frontend Secrets
- **Classification**: **CONFIRMED DEFECT**
- **Exact File & Function**:
  - `frontend/lib/supabase/middleware.ts` -> `verifyAppSessionToken()` (lines 140–182)
- **Existing Behaviour**:
  - `verifyAppSessionToken` tries to verify JWT HMAC SHA-256 signature using `JWT_ACCESS_SECRET`.
  - Secrets are not available in frontend runtime (by design).
  - `verifyAppSessionToken` returns `null` on every single request.
  - Middleware relies exclusively on the presence of the `app_refresh_token` string without knowing the actual user role or claims, forcing fallback to unauthenticated or cookie role guesses.
- **Proposed Correction**:
  - In Next.js middleware, safely decode the JWT header and payload (base64url parse) to inspect expiration and claims without needing the private HMAC secret. The backend remains the cryptographic authority when requests hit Express.
  - If the access token is expired but `app_refresh_token` is present, Next.js middleware calls `/api/auth/refresh` on the backend, sets the rotated cookies on `supabaseResponse`, and forwards the request with fresh credentials.

---

## 3. AUDIT CLASSIFICATION MATRIX

| Target Component | Issue | Classification | Impact |
|------------------|-------|----------------|--------|
| `frontend/lib/supabase/server.ts` | Server Component `getAuthenticatedUser()` rotates refresh token without cookie setting capability, triggering 60s reuse cascade | **VERIFIED ROOT CAUSE** | P0 Session Revocation on Page Refresh |
| `frontend/components/shared/AuthProvider.tsx` & UI Components | No proactive refresh timer, no tab wake listener, and no client-side 401 retry interceptor | **VERIFIED ROOT CAUSE** | P0 Session Dropped After 15 Minutes |
| `backend/src/middleware/auth.middleware.ts` | `authenticateToken` rejects with 401 on expired access token even when valid `app_refresh_token` cookie is present | **VERIFIED ROOT CAUSE** | P0 Premature 401 on Valid Sessions |
| Multi-tab browser lifecycle | Lack of inter-tab synchronization causes out-of-grace rotation attempts | **CONFIRMED DEFECT** | P1 Multi-tab Session Revocation |
| `frontend/lib/supabase/middleware.ts` | Middleware signature check fails due to missing frontend signing secrets | **CONFIRMED DEFECT** | P1 Ineffective Middleware Token Verification |

---

## 4. PROPOSED COMPREHENSIVE FIX ARCHITECTURE

```
                               ┌──────────────────────────────────────────────┐
                               │             BROWSER CLIENT                   │
                               │                                              │
                               │  1. Proactive Timer (refreshes @ 12m)        │
                               │  2. Tab Wake / Visibility Listener           │
                               │  3. Inter-Tab Sync (BroadcastChannel)        │
                               │  4. Resilient Fetch Interceptor (single-     │
                               │     flight refresh retry on 401)             │
                               └──────────────────────┬───────────────────────┘
                                                      │
                       ┌──────────────────────────────┴──────────────────────────────┐
                       │                                                             │
                       ▼                                                             ▼
             [Next.js SSR / Proxy]                                           [Direct /api/ Call]
     (frontend/proxy.ts + middleware.ts)                                    (Next.js Rewrite -> Express)
                       │                                                             │
  • Checks claims & expiration                                                       │
  • If access token expired & refresh token present:                                  │
    Calls /api/auth/refresh from middleware                                           │
  • Sets rotated cookies on NextResponse & request                                    │
  • Forwards to Server Components with FRESH cookies!                                 │
                       │                                                             │
                       ▼                                                             ▼
            [Next.js Server Component]                                   [Express authenticateToken]
            (getAuthenticatedUser())                                                  │
                       │                                         • If access token valid: proceed
    • Reads valid access token claims                            • If access token expired & refresh token present:
    • NEVER rotates refresh token inside                           transparently rotates session via SessionService,
      Server Components (prevents read-only                        sets fresh cookies on res, & proceeds!
      cookie dropping bug!)                                      • If refresh token expired/revoked: returns 401
                       │                                                             │
                       └──────────────────────────────┬──────────────────────────────┘
                                                      │
                                                      ▼
                                       [PostgreSQL public.user_sessions]
                                      (Atomic 60s Grace Window & Family)
```

---

## 5. REGRESSION TEST MATRIX REQUIRED (PHASE 4)

1. Login and immediate protected API access (Admin, Expert, Student, Aspirant).
2. Browser refresh (F5) 70 seconds after login (verifies no token reuse revocation).
3. Direct protected URL navigation (verifies middleware claim decoding).
4. Access token expiration (15m elapsed) with transparent background renewal.
5. Successful automatic refresh (access token renewed, refresh token rotated).
6. Expired refresh token (7 days elapsed) correctly triggers 401 and clean logout.
7. Revoked refresh token correctly rejected.
8. True refresh token reuse detection retains security alerting.
9. Two simultaneous requests triggering refresh share a single in-flight operation.
10. Multiple browser tabs do not invalidate each other's sessions.
11. Browser sleep and wake (visibilitychange) triggers proactive renewal.
12. Network disconnection and reconnection handles retry gracefully.
13. Backend 500 error does NOT log the user out.
14. HTTP 403 permission error does NOT log the user out.
15. Correct role restoration across all four roles without role conversion.
16. Cross-role route access correctly rejected without session destruction.
17. Current-device logout revokes only the current session.
18. Global logout (`logoutAll`) revokes all user sessions.
19. Session restoration after Express server restart.
20. Account status check (suspended/blocked user immediately rejected on next request).

