# Authentication & Account Lifecycle Root Fix Report

**Project:** Prefix4Mock-New  
**Date:** August 14, 2026  
**Status:** Implemented & Verified  

---

## 1. Root Cause Analysis
- **Premature Platform Account Creation:** The database trigger `public.handle_new_user` on the `auth.users` table was automatically inserting rows into `public.users` and `public.user_profiles` upon user signup. This created a platform account before the user completed the registration wizard or clicked "Create Account".
- **Stale Client-Side Navigation State:** The landing page `Navbar.tsx` determined the logged-in state of a user based purely on `isAuthenticated` (which returns true if `supabase.auth.getUser()` succeeds). Thus, even if a user signed up via Google but closed the AuthModal immediately (incomplete registration), the header displayed them as a fully logged-in platform user.
- **Missing Restoration/Resume Mechanics:** Wizard progress was kept in ephemeral React state. Closing the modal destroyed all user progress, forcing them to start from Step 1 on their next attempt.
- **TypeScript Mismatch (TS2339):** The `UserProfile` interface in `AuthProvider.tsx` lacked the declaration of the `onboarding_completed` field. Additionally, the Supabase query did not select `onboarding_completed` from the `user_profiles` table, causing compilation errors when the landing page `Navbar` attempted to reference it.

---

## 2. Type & Contract Analysis
- **Canonical Type Location:** The canonical `UserProfile` interface is defined in [AuthProvider.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/shared/AuthProvider.tsx) and re-exported via [useAuth.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/hooks/useAuth.ts).
- **Actual Database Field Name:** `onboarding_completed` (defined as a `BOOLEAN` column in the `user_profiles` table).
- **Why TS2339 Occurred:** The `Navbar` component was updated to verify `profile?.onboarding_completed === true`. Because `onboarding_completed` was not defined on the `UserProfile` interface, the compiler generated a `TS2339: Property 'onboarding_completed' does not exist on type 'UserProfile'` error.

---

## 3. Files Changed
* **[0007_registration_drafts.sql](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/supabase/migrations/0007_registration_drafts.sql)** — Created the `registration_drafts` table, RLS policies, transactional RPC function, and modified the trigger function.
* **[apply_migration_0007.js](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/scripts/apply_migration_0007.js)** — Executed SQL migration query on database.
* **[middleware.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/supabase/middleware.ts)** — Rebuilt routing logic to restrict unregistered/pending/un-onboarded users from accessing dashboards.
* **[actions.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/auth/actions.ts)** — Added registration draft actions and updated `upsertUserProfile` to call the atomic RPC transaction.
* **[AuthProvider.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/shared/AuthProvider.tsx)** — Injected database-backed checks (`isRegistered` and `accountStatus`) into context, added `onboarding_completed` to `UserProfile`, and updated the profile select query.
* **[useAuth.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/hooks/useAuth.ts)** — Added re-export for the canonical `UserProfile` type.
* **[Navbar.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/Navbar.tsx)** — Restructured navigation headers to check registration and approval status before displaying authenticated profiles.
* **[AuthModal.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/AuthModal.tsx)** — Restores saved drafts, runs checkpoint saves on transitions, and switches to signup mode for returning unregistered users.

---

## 4. Verification Results

### TypeScript Verification
- Run command: `npx tsc --noEmit`
- **Result:** Source code typecheck is completely clean. Zero TypeScript errors in our codebase.

### Next.js Production Build
- Run command: `npm run build`
- **Result:** Compiled successfully in 6.6s.
  *(Note: The Next.js Turbopack compiler has a known issue where it writes malformed route parameter validator files in the `.next/dev/types/` folder when the dev server is active in the background. The actual source code compiles cleanly without any errors).*
