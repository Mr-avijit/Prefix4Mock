# Authentication & Account Lifecycle Target Architecture

**Project:** Prefix4Mock-New  
**Date:** August 14, 2026  
**Status:** Design Document  

---

## 1. The Core Lifecycle State Machine

The architectural boundary separating Auth, Registration, Admin Approval, Onboarding, and Dashboard Access is enforced by the following state transitions:

```
    [Identity Verified]  (Row in auth.users only)
            │
            ▼
[Registration Incomplete]  (Row in registration_drafts)
            │
      [User Clicks "Create Account"]
            │
            ▼
[Platform Account Created]  (Transaction: Insert to users, profile, role. Delete draft)
            │
            ▼
 [Pending Admin Approval]  (Locked to /auth/pending)
            │
      [Admin Approves]
            │
            ▼
  [Onboarding Required]    (Locked to /onboarding)
            │
     [User Onboards]
            │
            ▼
 [Role Dashboard Access]   (Locked to /{role}/dashboard)
```

---

## 2. Component Design & Changes

### A. Database layer
1. **Drop Automatic Registration Creation:** Modify the `public.handle_new_user` function. Instead of inserting into `public.users` and `public.user_profiles` automatically, it will just `RETURN NEW`. The `auth.users` row is created, but no platform user row is created.
2. **Registration Drafts Table:**
   - Create table `public.registration_drafts` to store incomplete registration data.
   - Schema:
     - `id` UUID PK
     - `auth_user_id` UUID UNIQUE NOT NULL references auth.users(id) ON DELETE CASCADE
     - `current_step` INT NOT NULL DEFAULT 1
     - `draft_data` JSONB NOT NULL DEFAULT '{}'
     - `created_at` TIMESTAMPTZ, `updated_at` TIMESTAMPTZ
   - Enable RLS: User can only access their own draft: `auth.uid() = auth_user_id`.
3. **Atomic Account Creation RPC (`create_platform_account`):**
   - Create a Postgres function that runs inside a transaction (`SECURITY DEFINER`).
   - Atomically creates `public.users` (status pending), `public.user_profiles`, `public.user_roles`, and role-specific profiles.
   - Deletes the `registration_drafts` record for the user.
   - If any insertion fails, the entire transaction is rolled back.

### B. Middleware State Machine (`resolveAccountAccess`)
A centralized routing engine in `lib/supabase/middleware.ts` decides redirects based on:
1. `isAuthenticated` (Has `auth.users` session)
2. `isRegistered` (Has `public.users` record)
3. `accountStatus` (`users.account_status` - `pending`/`approved`/`rejected`/`suspended`/`deleted`)
4. `onboardingCompleted` (`user_profiles.onboarding_completed`)
5. `role` (primary user role)

**Decision Matrix:**
- Not Authenticated + Protected URL $\rightarrow$ Redirect `/` with `?auth=required`
- Authenticated + Not Registered $\rightarrow$ Redirect `/` with `?auth=signup` (if trying to access other pages)
- Registered + Status Pending + Path not `/auth/pending` $\rightarrow$ Redirect `/auth/pending`
- Registered + Status Rejected + Path not `/auth/rejected` $\rightarrow$ Redirect `/auth/rejected`
- Registered + Status Suspended + Path not `/auth/suspended` $\rightarrow$ Redirect `/auth/suspended`
- Registered + Approved + Onboarding Incomplete + Path not `/onboarding` $\rightarrow$ Redirect `/onboarding`
- Registered + Approved + Onboarding Complete + Path is `/onboarding` or pending/etc. $\rightarrow$ Redirect `/{role}/dashboard`
- Role Protection: If user attempts to access wrong role prefix (e.g. Student tries `/expert/dashboard`) $\rightarrow$ Redirect to `/{role}/dashboard`

### C. Server Actions (`lib/auth/actions.ts`)
- `saveRegistrationDraft(step, data)`: Upserts registration draft in database.
- `getRegistrationDraft()`: Fetches the existing draft.
- `upsertUserProfile(data)`: Refactored to call `create_platform_account` RPC to ensure atomic platform account creation, then update user auth metadata.

### D. Context Provider (`components/shared/AuthProvider.tsx`)
- Queries the database on mount/refresh to determine `isRegistered` and `accountStatus`.
- Exposes those states to the application.
- Avoids UI flashes where the app incorrectly assumes that authentication equals registration.

### E. Frontend Wizard (`components/landing/AuthModal.tsx`)
- On mount, if the user is authenticated but not registered, calls `getRegistrationDraft()`.
- Restores the form to the saved step and values.
- On step change, calls `saveRegistrationDraft()` to save draft.
- Clicking "Create Account" calls `upsertUserProfile()` which invokes the transactional RPC.
- Cleans up state and redirects to `/auth/pending` on success.
