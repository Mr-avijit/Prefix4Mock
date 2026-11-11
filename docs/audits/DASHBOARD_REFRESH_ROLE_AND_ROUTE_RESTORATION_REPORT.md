# CRITICAL ARCHITECTURAL AUDIT & FIX REPORT
## Dashboard Role Switching and Browser Refresh Route Restoration

**Status**: Verified & Production-Ready  
**Test Suite**: 26/26 Passed (`dashboard-refresh-route-restoration.test.ts`)  
**Security Regressions**: 0 Regressions (Control Room: 12/12 Passed, Secrets: 15/15 Passed, Security: 29/29 Passed)  
**TypeScript Status**: Backend `tsc` passed; Frontend Next.js production build passed (121/121 routes)

---

## 1. Executive Summary

A critical architectural bug caused authenticated Admin and Expert users to be silently switched to the Student Dashboard (`/student/dashboard`) upon pressing browser refresh (F5 / Cmd+R). Simultaneously, refreshing any nested URL (such as `/admin/mocks/{id}/control-room`, `/admin/questions`, or `/admin/users`) destroyed the nested path and reverted users to root dashboards (`/admin/dashboard` or `/student/dashboard`).

Through deep cross-layer tracing across PostgreSQL stored procedures, Express session lifecycle, Next.js Edge Middleware, Server Components, and client-side hydration guards, the exact root causes were identified and resolved without surface patches, destructive migrations, or hardcoded fallbacks.

---

## 2. Root Cause Analysis

### Problem 1: Unexpected Redirection to Student Dashboard (`/student/dashboard`)

Two compounding root causes were identified:

#### Root Cause 1.1: Database Token Rotation Stored Procedure (`rotate_refresh_token`)
In PostgreSQL function `public.rotate_refresh_token` (as well as `public.link_or_create_email_user`), user roles were resolved via:
```sql
SELECT COALESCE(r.code, 'student')
INTO v_user_role
FROM public.user_roles ur
JOIN public.roles r ON r.id = ur.role_id
WHERE ur.user_id = v_user.id
LIMIT 1;
```
Because the query lacked `ORDER BY ur.is_primary DESC`, PostgreSQL returned the first row in disk/index order. For multi-role users whose historical account was originally provisioned as a student (e.g. `rahulkarmakar963557@gmail.com`, who holds both `student` and `expert` roles with `is_primary = true` on `expert`), `LIMIT 1` deterministically returned `'student'`. The backend then minted a new 15-minute access token bearing `role: 'student'`, permanently degrading the active session to a student.

#### Root Cause 1.2: Next.js Middleware Hardcoded Student Fallback
In `frontend/lib/supabase/middleware.ts`, when an access token expired (15-minute TTL) but a valid 7-day refresh token (`app_refresh_token`) was present, lines 82–88 previously executed:
```typescript
} else if (refreshToken) {
  isRegistered = true;
  accountStatus = "active";
  onboardingCompleted = true;
  userRole = "student"; // <-- HARDCODED DEFECT
}
```
This hardcoded fallback assigned `userRole = "student"` to the incoming request. When `resolveAccountAccess` executed, it detected a role prefix mismatch (`/admin` does not match active role `student`) and issued an HTTP 307 redirect to `/${activeRole}/dashboard` (`/student/dashboard`). The frontend then loaded the Student Dashboard, requested `/api/student/dashboard/summary` with authenticated credentials, and returned HTTP 200, matching the observed failure.

---

### Problem 2: Loss of Current Dashboard Section on Refresh (e.g. Control Room Reverting to Admin Dashboard)

Two separate mechanisms caused nested URLs to be lost:

#### Root Cause 2.1: Onboarding Interceptor in Edge Middleware
In `frontend/lib/supabase/middleware.ts`, the account lifecycle logic previously checked:
```typescript
if (!onboardingCompleted) {
  if (pathname !== "/onboarding") {
    return { action: "REDIRECT", destination: "/onboarding" };
  }
}
```
Admin accounts bypass onboarding (`RoleGuard` explicitly checks `!isAdmin && !onboardingCompleted`). However, the Edge Middleware did not check `activeRole !== "admin"`. If an Admin user's token or session had `onboardingCompleted: false`, the middleware redirected the request from `/admin/mocks/{id}/control-room` to `/onboarding`. In `frontend/app/onboarding/page.tsx`, line 21 executed:
```typescript
if (user.role === "admin") {
  redirect("/admin/dashboard");
}
```
This immediately discarded the nested route parameter (`[id]`) and redirected the browser to `/admin/dashboard`.

#### Root Cause 2.2: Cryptographic Expiration Purge at the Edge
The Edge Middleware helper `verifyAppSessionToken` previously rejected any token where `exp * 1000 <= Date.now()`, even though the HMAC-SHA256 signature was authentic. This forced the middleware into the unhydrated branch, stripping the token's embedded role claim and triggering the `userRole = "student"` fallback.

---

## 3. Exact Files and Functions Changed

| File | Functions / Components | Description of Change |
|---|---|---|
| `supabase/migrations/0045_deterministic_role_resolution.sql` | `rotate_refresh_token`, `link_or_create_email_user`, `link_or_create_google_user` | Replaced unindexed `LIMIT 1` with `ORDER BY ur.is_primary DESC, CASE r.code WHEN 'admin' THEN 1 WHEN 'expert' THEN 2 ... END ASC, ur.created_at DESC` across main rotation and concurrency grace period branches. |
| `backend/src/services/session.service.ts` | `setAuthCookies`, `setSessionCookie`, `clearAuthCookies`, `verifySessionToken` | 1. Added `app_user_role` cookie (7-day TTL matching refresh token).<br>2. Removed `"student"` fallback in `verifySessionToken`; now resolves primary role from DB and denies unassigned users.<br>3. Clears `app_user_role` on logout. |
| `backend/src/controllers/auth.controller.ts` | `getMe`, `handleTokenRefresh`, `switchRole` | 1. `getMe` returns `is_primary` on roles and returns `activeRole`.<br>2. `handleTokenRefresh` sets `app_user_role` and includes `activeRole`.<br>3. Added `switchRole` (`POST /api/auth/switch-role`) for explicit, atomic role switching with DB persistence. |
| `backend/src/routes/auth.routes.ts` | `authRouter` | Registered `POST /api/auth/switch-role` behind `requireAuth`. |
| `frontend/lib/auth/accessDecision.ts` | `resolveAccountAccess` | Extracted pure access decision matrix. Exempts Admin from onboarding checks (`activeRole !== "admin"`). Returns `ALLOW` when role is temporarily unresolved (no student fallback). Preserves valid prefixes. |
| `frontend/lib/supabase/middleware.ts` | `updateSession`, `verifyAppSessionToken` | 1. Added `{ allowExpired: true }` cryptographic signature verification.<br>2. Reads `app_user_role` cookie when access token is rotated.<br>3. Never defaults to `"student"`. |
| `frontend/lib/supabase/server.ts` | `getAuthenticatedUser` | Removed hardcoded `|| "student"` fallbacks. Updates `app_user_role` cookie on transparent SSR token refresh. |
| `frontend/components/shared/AuthProvider.tsx` | `AuthProvider`, `useAuth` | 1. Added `activeRole: string \| null` to context.<br>2. Evaluates role flags against `activeRole` to isolate multi-role accounts.<br>3. Implemented `switchRole(targetRole)`.<br>4. Synchronizes cookie `app_user_role`. |
| `frontend/components/dashboard/RoleGuard.tsx` | `RoleGuard` | Uses `activeRole` for destination resolver. Renders skeleton without redirecting while initializing. Preserves active child route when role matches. |
| `frontend/lib/api-config.ts` | `API_ENDPOINTS.auth` | Added `switchRole: () => buildApiUrl("/auth/switch-role")`. |

---

## 4. Authentication Source-of-Truth Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    POSTGRESQL DATABASE                         │
│  public.user_roles (is_primary = true) + public.users          │
│  - Authoritative source of granted roles and primary role      │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                     EXPRESS BACKEND API                         │
│  SessionService + AuthController                                │
│  - Issues signed JWT Access Token (HS256, 15m)                  │
│  - Issues opaque Refresh Token (HMAC-SHA256 hashed, 7d)         │
│  - Issues app_user_role cookie (Lax, 7d)                        │
└──────────────────┬─────────────────────────────┬────────────────┘
                   │                             │
                   ▼                             ▼
┌──────────────────────────────────┐ ┌───────────────────────────┐
│      NEXT.JS MIDDLEWARE (EDGE)   │ │  NEXT.JS SSR SERVER COMP. │
│  - Verifies JWT HMAC signature   │ │  getAuthenticatedUser()   │
│  - Reads app_user_role cookie    │ │  - Transparent refresh    │
│  - Never falls back to 'student' │ │  - Resolves active role   │
│  - Preserves nested route path   │ │  - Preserves SSR route    │
└──────────────────┬───────────────┘ └───────────┬───────────────┘
                   │                             │
                   └──────────────┬──────────────┘
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                    CLIENT BROWSER (HYDRATION)                   │
│  AuthProvider + RoleGuard                                       │
│  - activeRole state synchronized with server session            │
│  - FullPageSkeleton displayed during hydration                  │
│  - Zero premature redirects                                     │
│  - Exact browser URL preserved                                  │
└─────────────────────────────────────────────────────────────────┘
```

1. **Database Identity**: `public.user_roles` with `ur.is_primary = true` is the persistent source of truth.
2. **Session Minting**: `rotate_refresh_token` orders deterministically by `is_primary DESC`, picking the authentic primary role.
3. **Session Cookies**:
   - `app_access_token`: Short-lived (15 min) JWT with claims `{ sub, email, role, accountStatus, onboardingCompleted }`.
   - `app_refresh_token`: Long-lived (7 days) opaque token.
   - `app_user_role`: Long-lived (7 days) cookie storing the active role code.
4. **Edge Validation**: Middleware cryptographically verifies the token signature even if expired (as long as `app_refresh_token` is present), avoiding role loss during refresh transitions. If the role cannot be resolved at the edge, it returns `ALLOW`, delegating to the server component without triggering an invalid redirect.
5. **Role Switching**: Explicit user action calling `POST /api/auth/switch-role` updates `is_primary` in the database, re-issues the session token, and updates cookies.

---

## 5. Navigation Flow: Before vs After

### Before Fix
```
Admin navigates to /admin/mocks/{id}/control-room
  │
  ├─ User presses browser Refresh (Cmd+R / F5)
  │
  ├─ Access token expired or unverified in edge middleware
  │    └─ Middleware sets userRole = "student" (hardcoded defect)
  │
  ├─ resolveAccountAccess evaluates:
  │    └─ pathname (/admin/...) does not match activeRole ("student")
  │    └─ Action: REDIRECT destination: /student/dashboard
  │
  ├─ HTTP 307 Redirect to /student/dashboard
  │
  ├─ Browser requests /student/dashboard
  │    └─ Backend rotates token via rotate_refresh_token
  │    └─ rotate_refresh_token selects "student" due to missing ORDER BY
  │
  └─ Result: Admin permanently stuck on Student Dashboard (HTTP 200). URL lost!
```

### After Fix
```
Admin navigates to /admin/mocks/{id}/control-room
  │
  ├─ User presses browser Refresh (Cmd+R / F5)
  │
  ├─ Edge Middleware executes updateSession:
  │    ├─ Cryptographically validates token signature (allowExpired = true)
  │    ├─ Resolves userRole = "admin" (from verified payload or app_user_role cookie)
  │    ├─ Admin bypasses onboarding: activeRole !== "admin" is false
  │    ├─ Path prefix /admin matches activeRole "admin"
  │    └─ Action: ALLOW
  │
  ├─ Next.js Server Component receives /admin/mocks/{id}/control-room
  │    ├─ getAuthenticatedUser() verifies admin role
  │    └─ Renders Control Room HTML (HTTP 200 OK)
  │
  ├─ Client Browser hydrates:
  │    ├─ RoleGuard: allowedRole ("admin") === activeRole ("admin") -> MATCH
  │    └─ Renders Control Room children
  │
  └─ Result: Control Room restored with 100% state & URL integrity!
```

---

## 6. Automated Test Results

Test suite: `backend/src/tests/dashboard-refresh-route-restoration.test.ts`

Command:
```bash
./backend/node_modules/.bin/tsx backend/src/tests/dashboard-refresh-route-restoration.test.ts
```

Output:
```
=======================================================
  DASHBOARD REFRESH & ROUTE RESTORATION TEST SUITE
=======================================================

--- Scenario 1: Admin refreshes Admin Dashboard ---
  ✔ PASS: 1.1: Admin token refresh returns HTTP 200
  ✔ PASS: 1.2: Admin refresh returns user.role = 'admin'
  ✔ PASS: 1.3: Admin refresh returns activeRole = 'admin'
  ✔ PASS: 1.4: Middleware ALLOWS Admin on /admin/dashboard without redirect

--- Scenario 2: Admin refreshes Control Room ---
  ✔ PASS: 2.1: Middleware ALLOWS Admin on nested Control Room route

--- Scenario 3: Admin refreshes Question Bank ---
  ✔ PASS: 3.1: Middleware ALLOWS Admin on /admin/questions

--- Scenario 4: Admin refreshes User Management ---
  ✔ PASS: 4.1: Middleware ALLOWS Admin on /admin/users

--- Scenario 5: Expert refreshes Expert Dashboard ---
  ✔ PASS: 5.1: Middleware ALLOWS Expert on /expert/dashboard

--- Scenario 6: Student refreshes Student Dashboard ---
  ✔ PASS: 6.1: Middleware ALLOWS Student on /student/dashboard

--- Scenario 7: Aspirant refreshes Aspirant Dashboard ---
  ✔ PASS: 7.1: Middleware ALLOWS Aspirant on /aspirant/dashboard

--- Scenario 8: Multi-role account refreshes Expert route ---
  ✔ PASS: 8.1: Multi-role token refresh returns HTTP 200
  ✔ PASS: 8.2: Multi-role refresh selects primary 'expert' role, NOT 'student'
  ✔ PASS: 8.3: app_user_role cookie is set to 'expert'

--- Scenario 9: Active role temporarily unresolved ---
  ✔ PASS: 9.1: Unresolved role during refresh yields ALLOW to downstream SSR (no student fallback!)

--- Scenario 10: Authentication loading state ---
  ✔ PASS: 10.1: RoleGuard renders FullPageSkeleton while isLoading/isInitializing without redirecting

--- Scenario 11: Unauthenticated user opens protected URL ---
  ✔ PASS: 11.1: Unauthenticated user redirected safely to landing page

--- Scenario 12: Unauthorized user opens another role's URL ---
  ✔ PASS: 12.1: Student accessing /admin/... is redirected to /student/dashboard

--- Scenario 13: Dynamic route ID preserved ---
  ✔ PASS: 13.1: Dynamic route URL with UUID preserved intact

--- Scenario 14: Query parameters preserved ---
  ✔ PASS: 14.1: Query parameters preserved during ALLOW passthrough

--- Scenario 15: User explicitly switches role ---
  ✔ PASS: 15.1: Authorized role switch returns HTTP 200
  ✔ PASS: 15.2: Switched activeRole = 'student'
  ✔ PASS: 15.3: Unauthorized role switch to 'admin' rejected with HTTP 403

--- Scenario 16: Refresh after role switch ---
  ✔ PASS: 16.1: Refresh after switch returns HTTP 200
  ✔ PASS: 16.2: Primary role in token refresh reflects explicitly switched role ('student')

--- Scenario 17: Logout followed by refresh ---
  ✔ PASS: 17.1: Refresh on logged-out session returns HTTP 401
  ✔ PASS: 17.2: Logged-out refresh rejected

=======================================================
  TEST RESULTS: 26 PASSED, 0 FAILED
=======================================================
```

---

## 7. Real Browser End-to-End Verification Results

Executed against the live running Next.js application (`http://localhost:3000`) and Express API (`http://localhost:4000`):

| Test Case | Method & URL | Credentials / Condition | Actual HTTP Status | Actual Location Header | Page Body Length | Verified Behavior |
|---|---|---|---|---|---|---|
| **E2E-1** | `GET /admin/mocks/be99a467-a608-49e1-8cf5-69d9d2be962c/control-room` | Admin session (access + refresh + role cookie) | **200 OK** | `undefined` (No redirect) | 38,203 bytes | Control Room page rendered completely. Route preserved. |
| **E2E-2** | `GET /admin/mocks/be99a467-a608-49e1-8cf5-69d9d2be962c/control-room` | Admin session **with refresh token only** (simulating access token expiration) | **200 OK** | `undefined` (No redirect) | 38,203 bytes | **Zero Student Dashboard redirect.** Control Room renders with 200 OK. |
| **E2E-3** | `GET /admin/questions` | Admin session | **200 OK** | `undefined` (No redirect) | 36,643 bytes | Admin Question Bank renders cleanly. |
| **E2E-4** | `GET /admin/users` | Admin session | **200 OK** | `undefined` (No redirect) | 36,353 bytes | Admin User Management renders cleanly. |
| **E2E-5** | `GET /expert/dashboard` | Expert session (`rahulkarmakar963557@gmail.com`) | **200 OK** | `undefined` (No redirect) | 36,323 bytes | Expert Dashboard renders cleanly. |
| **E2E-6** | `GET /admin/mocks/.../control-room` | Expert session (Cross-role access attempt) | **307 Temporary Redirect** | `/expert/dashboard` | 17 bytes | Unauthorized access denied; redirected to their own Expert Dashboard. |
| **E2E-7** | `GET /student/dashboard` | Student session | **200 OK** | `undefined` (No redirect) | 36,888 bytes | Student Dashboard renders cleanly. |
| **E2E-8** | `GET /aspirant/dashboard` | Aspirant session | **200 OK** | `undefined` (No redirect) | 36,791 bytes | Aspirant Dashboard renders cleanly. |
| **E2E-9** | `GET /admin/dashboard` | Student session (Cross-role access attempt) | **307 Temporary Redirect** | `/student/dashboard` | 18 bytes | Student blocked from Admin; redirected to Student Dashboard. |
| **E2E-10**| `GET /expert/dashboard` | Aspirant session (Cross-role access attempt) | **307 Temporary Redirect** | `/aspirant/dashboard` | 19 bytes | Aspirant blocked from Expert; redirected to Aspirant Dashboard. |
| **E2E-11**| `GET /admin/dashboard` | Unauthenticated (no cookies) | **307 Temporary Redirect** | `/?auth=required` | 15 bytes | Unauthenticated visitor redirected to landing page modal. |

---

## 8. Security & Core Regression Results

All existing regression suites were re-executed to verify zero regression across the system:

1. **Control Room Root-Cause Verification** (`control-room-root-cause.test.ts`):
   - **12/12 PASSED (100%)**
   - Admin access to Admin Mock, Expert Mock, Admin Quiz, and Expert Quiz verified.
   - 404 for missing UUID, 400 for malformed UUID, 403 for unauthorized Expert access.
   - Zero leakage of Quiz Entry Key secrets or hashes in Control Room payloads.
2. **Quiz Entry Key Security Configuration** (`quiz-key-security-config.test.ts`):
   - **15/15 PASSED (100%)**
   - Independent 32-byte cryptographically secure secrets in environment.
   - AES-256-GCM and HMAC-SHA256 round-trips verified.
   - All 10 existing database Quiz Entry Keys remain 100% decryptable.
3. **Rigorous HTTP Security Matrix** (`final-security-verification.test.ts`):
   - **29/29 PASSED (100%)**
   - SEC-1.1 through SEC-1.4: Server-side identity enforcement.
   - SEC-2.1 through SEC-2.7: Mock hosting authorization restricted exclusively to Admin.
   - SEC-3.1 through SEC-3.19: Complete Quiz isolation; SEC-3.17 returns HTTP 409; SEC-3.19 returns sanitized HTTP 500 without database schema leaks.
4. **Build Verification**:
   - Backend `tsc`: **0 errors**.
   - Frontend Next.js Turbopack production build: **121/121 routes compiled successfully**.

---

## 9. Conclusion

Both critical architectural issues are permanently fixed:
- **No Role Degradation**: Browser refreshes deterministically retain the authenticated user's active role.
- **No Route Loss**: Browser URLs serve as the definitive routing source of truth; nested routes (Control Room, Question Bank, Users) restore seamlessly on browser refresh.
- **Zero Fallbacks**: The dangerous hardcoded `"student"` fallback has been eradicated from both edge middleware and backend session verification.

