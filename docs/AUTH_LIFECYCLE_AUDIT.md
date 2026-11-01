# Authentication & Account Lifecycle Root Audit

**Project:** Prefix4Mock-New  
**Date:** August 14, 2026  
**Status:** Completed Audit  
**Auditor:** Principal Software Architect & Security Specialist  

---

## 1. Executive Summary
We have conducted a complete audit of the authentication, registration, onboarding, and dashboard access lifecycle for Prefix4Mock-New. 

Currently, the system suffers from a critical architectural loophole: **it equates identity verification (authenticated through Supabase Auth) with completed Prefix4Mock platform registration.** 

Specifically, a PostgreSQL database trigger (`public.handle_new_user`) automatically provisions a user in `public.users` and `public.user_profiles` immediately upon sign-up (Google OAuth or OTP). This creates a platform account *before* the user has completed the registration wizard, clicked "Create Account", or accepted mandatory legal policies.

---

## 2. Detailed Findings

### A. Database Trigger Behavior (`public.handle_new_user`)
- **Location:** [0006_auth_account_lifecycle.sql](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/supabase/migrations/0006_auth_account_lifecycle.sql) and [0001_initial_schema.sql](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/supabase/migrations/0001_initial_schema.sql)
- **Behavior:** The trigger is bound to `auth.users` via `AFTER INSERT`. It immediately inserts a row into `public.users` (with status `pending`) and `public.user_profiles` (with onboarding status `not_started`).
- **Loophole:** This automatically registers the user on the platform. The platform account is created prematurely, violating the business rule:
  $$\text{Supabase Auth Identity} \neq \text{Prefix4Mock Platform Account}$$

### B. Incomplete Registration & Lack of Drafts
- **Behavior:** The registration wizard state is entirely ephemeral and kept in the React component's state ([AuthModal.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/AuthModal.tsx)). There is no server-side or persistent draft storage.
- **Loophole:** If a user closes their browser or switches devices during Step 2, 3, or 4 of the registration wizard, all progress is lost. If they log back in, they are redirected to `/` but they already have a `public.users` record, making it difficult to resume registration cleanly.

### C. Middleware Routing Behavior
- **Location:** [middleware.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/supabase/middleware.ts)
- **Behavior:** The middleware checks `accountStatus`, `registrationSubmitted`, and `onboardingCompleted` from the user's auth metadata, and falls back to queries on the `public.users` and `public.user_profiles` tables.
- **Loophole:** Because the `public.users` record is created on initial signup, the middleware cannot easily distinguish between:
  1. A user who logged in via Google but closed the wizard (incomplete registration).
  2. A user who clicked "Create Account" and is waiting for approval (pending admin approval).
  This relies on the `registration_submitted` flag in user metadata, which is insecure and prone to client-side race conditions.

### D. Google OAuth & OTP Callback Lifecycle
- **Location:** [route.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/app/auth/callback/route.ts)
- **Behavior:** The callback exchanges the code for a session and blindly redirects to the `next` parameter (or `/` or `/student/dashboard`).
- **Loophole:** If the `next` redirect parameter is manipulated, an unapproved/unregistered user could bypass checks or experience broken page transitions.

### E. RLS (Row-Level Security) & Action Security
- **Behavior:** Policies in `0003_rls_policies.sql` allow users to select and update their own `user_profiles` and role-specific profiles.
- **Loophole:** Since `public.users` is already created, a user could theoretically execute updates directly via API to bypass registration validation or modify fields like `onboarding_completed` (though blocked in server actions, RLS should act as a hard firewall).

---

## 3. Account Lifecycle Mappings & Flaws

| Current State | Database Representation | Issues Identified |
|---|---|---|
| **Identity Verified** | Row in `auth.users` + premature row in `public.users` | Violates separation of Identity vs. Platform Account. |
| **Registration Incomplete** | Expressed only via client React state. | Inability to resume across browsers/devices. |
| **Platform Account Created** | Automatically done at signup. | Boundary of clicking "Create Account" is not respected. |
| **Pending Admin Approval** | `account_status = 'pending'` in `public.users`. | Relies on client-supplied updates to metadata. |

---

## 4. Root Cause Summary
1. **Database-level coupling:** The trigger `handle_new_user` inserts platform user records immediately on auth user creation.
2. **Lack of draft persistence:** Registration data is not saved server-side, preventing a multi-step resume mechanism.
3. **Decentralized state logic:** The middleware, AuthModal, and AuthProvider do not share a single, unified account lifecycle state resolver.
