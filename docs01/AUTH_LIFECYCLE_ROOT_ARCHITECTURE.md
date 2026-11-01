# Authentication Lifecycle & Registration Resume Architecture Rebuild

**Project:** Prefix4Mock-New  
**Author:** Principal Software Architect & Supabase Security Specialist  
**Date:** August 14, 2026  
**Status:** Completed & Verified  

---

## 1. Identity vs. Platform Account Boundary
- **Supabase Auth Identity (`auth.users`)**: Created immediately upon identity verification (Email OTP, Phone OTP, Google OAuth). This alone represents a verified persona but does **not** grant access to platform privileges or dashboard routes.
- **Platform Account (`public.users`)**: Created transactionally only when the user clicks "Create Account" at Step 4 of the registration wizard, validating fields and legal consents on the database side.
- **Security Rule**: Any user with a Supabase identity but lacking a record in the `public.users` table is considered `authenticated_unregistered`. This user is kept at the Guest level and cannot access dashboard pages.

---

## 2. Registration Draft Lifecycle
- **Ownership**: Drafts are tracked in the database inside the `registration_drafts` table, indexed and secured by the unique `auth_user_id` identifier.
- **Persisted Fields**: Draft data is saved as JSON including role selection, personal information, address detail, and legal review statuses, maintaining structural RLS policies.
- **Cleanup Policy**: Users can discard their cached drafts by clicking "Start Over" inside the wizard modal, invoking the server action `deleteRegistrationDraft` to delete their draft row securely without dropping the root Supabase user account.

---

## 3. Resume Registration Flow
- **User-Controlled Resume**: Instead of automatically resuming the wizard and showing a toast on page load, a custom, high-fidelity overlay prompt is displayed inside the AuthModal.
- **Prompt Screen**: Displays "Continue your registration" detailing the incomplete registration draft.
- **Buttons**:
  * **[ Continue Registration ]**: Restores previous wizard states (role, name, address, etc.) and loads the exact step they left off.
  * **[ Start Over ]**: Calls the secure delete server action, clears the form states, and starts fresh from Step 2 (Personal Info).

---

## 4. Refresh & Redirect Behavior
- Page refreshes or redirects to the landing page `/` initialize the authentication states silently.
- Open/close modal states are decoupled from authentication status changes during initialization.
- Re-triggering AuthModal on page reload is eliminated:
  * Removed search parameters mapping (`?auth=signup`) from the middleware redirects.
  * Cleared the query parameters instantly in `Navbar.tsx` using `window.history.replaceState` when parsing auth parameters.
- Page refreshes now load the landing page silently and keep the AuthModal closed.

---

## 5. Canonical Mode State Model
- Implemented **one** canonical authentication mode state in [AuthModal.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/AuthModal.tsx) and [Navbar.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/Navbar.tsx):
  ```typescript
  type AuthMode = "signin" | "signup";
  ```
- All state comparisons have been updated to check for `"signin"` instead of `"login"` (fixing issues in `handleSendOtp`, `handleVerifyOtp`, and `handleGoogleSignIn`).
- **Root Cause of Sign Up ↔ Sign In Switch Failure**: Originally, a `useEffect` forced `mode` back to `"signup"` whenever an authenticated unregistered user was detected inside the modal. Since `mode` was a dependency of that hook, clicking "Sign In" would update the mode to `"signin"`, immediately triggering the hook which forced it back to `"signup"`, trapping the user.
- **The Fix**: Implemented a ref-based initialization guard `hasInitializedOpen` that runs **exactly once** when the modal transitions from closed to open. This allows users to switch between Sign In and Sign Up views at will.

---

## 6. Mode Switch State Resets
- **SIGN UP $\rightarrow$ SIGN IN**:
  * Resets transient signup states: step counts, inputs (signupEmail, signupPhone), verified contact, verified provider, and errors.
  * Preserves persistent drafts, Supabase identities, and profile rows.
- **SIGN IN $\rightarrow$ SIGN UP**:
  * Resets transient signin states: inputs (loginEmail, loginPhone, loginOtp), error messages, and loading spinners.
  * If a draft exists, triggers the `showResumePrompt` card overlay, preventing duplicate sign-up attempts.

---

## 7. Responsive Mobile & Tablet Overhaul
- **Mobile Full-Screen Shell**: Rebuilt the mobile modal box container to expand to `h-full` (dynamic `100%` viewport size) when `< sm` breakpoint. It stretches across all four edges of the screen (Left, Right, Top, and Bottom) with no margins or visual leaks.
- **Opaque Backdrop & Contents**: Set solid dark navy `bg-slate-900` on the forms column, avoiding background text bleeding.
- **Stable Scroll Constraint Wrapper**: Added an intermediate `flex-1 min-h-0 relative flex flex-col overflow-hidden` wrapper surrounding `AnimatePresence` views. This guarantees flex height boundaries propagate correctly to child `motion.div` elements, eliminating registration step clipping or footer overlaps.
- **Registration Scroll Safety Padding**: Added `pb-20` spacing inside the signup steps container (line 1502). This provides comfortable spacing so the primary CTA ("Continue to Address") is fully reachable and stays visible above the footer when scrolled.
- **Sign-In Whitespace Fix**: Removed `justify-between` and `my-auto justify-center` from the sign-in form. The content is now positioned with a clean top spacing `pt-2 sm:pt-8` from the header, positioning the task-focused area optimally on mobile screens.
- **Sticky Top Bar**: On screens `< 1024px`, the desktop branding panel is hidden, and a sticky header is rendered at the top of the authentication panel. Contains the compact logo and a touch-friendly Close button (minimum `44px x 44px`).
- **Mobile Switcher Footer**: Positioned as a normal block in the flex column flow (`shrink-0 bg-slate-950/95 border-t border-slate-800/60 pb-[calc(12px+env(safe-area-inset-bottom))]`) to ensure it sits cleanly at the bottom, separating itself from the form background without overlapping scroll contents.
- **Narrow Viewport (320px) Adaptations**:
  * Added horizontal scroll (`overflow-x-auto no-scrollbar scroll-smooth`) to the role segmented control, preventing row wraps.
  * Hidden role trigger icons on viewports under 360px (`hidden min-[360px]:inline-block`) to preserve legible label sizes.
  * Swapped toggle button "Last Used" badge texts with a clean colored dot (`●`) on screens under 360px to prevent input button wrapping.
  * Wrapped Google OAuth text inside a `whitespace-nowrap` span to prevent text/badge wrapping on narrow viewports.

---

## 8. AuthProvider State Model
- Implemented and exposed the canonical states in [AuthProvider.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/shared/AuthProvider.tsx):
  ```typescript
  type AuthContextValue = {
    user: User | null;
    session: Session | null;
    profile: UserProfile | null;
    roles: UserRole[];
    isLoading: boolean;
    isAuthenticated: boolean;
    isRegistered: boolean;
    accountStatus: string | null;
    registrationDraftExists: boolean;
    registrationDraftStep: number | null;
    onboardingCompleted: boolean;
    lastAuthMethod: string | null;
    isInitializing: boolean;
    refreshSession: () => Promise<void>;
    logout: () => Promise<{ success: boolean; error?: string }>;
  }
  ```
- **Race Condition Resolution**: The `isInitializing` state resolves to `false` only after all asynchronous calls (session loading, profile lookup, roles verification, and draft querying) are resolved.

---

## 9. Navbar Rules
- **Guest Navbar**: Rendered for both `anonymous` visitors and `authenticated_unregistered` users (identities verified but registration incomplete).
- **Dashboard User Navbar**: Rendered only when `isAuthenticated && isRegistered && (accountStatus === "approved" || accountStatus === "active") && onboardingCompleted`.
- This ensures unregistered or unapproved users are never accidentally displayed as logged-in platform users in the navbar header.

---

## 10. Last Used Authentication Method
- Determined by querying the user identities array:
  `MAX(last_sign_in_at)` from `user.identities`.
- Fallbacks are handled via the `app_metadata.provider` context.
- **Provider Mapping**:
  * `'google'` $\rightarrow$ `"google"` (Google)
  * `'email'` $\rightarrow$ `"email"` (Email OTP)
  * `'phone'` $\rightarrow$ `"phone"` (Phone OTP)
- Displays a subtle badge `Last used` as an inline pill next to the respective login buttons and verification method toggle buttons in both Sign In and Sign Up views, preventing layout shifts or height increases.

---

## 11. Access Token, Refresh Token, & Session Lifecycle
- Short-lived Access Tokens are handled by the Supabase client library and forwarded on request headers for secure validation.
- Refresh Tokens are persisted within browser cookie session limits, enabling auto-refreshing via the Supabase client library.
- Access/refresh tokens are never manually stored in the database or exposed in user metadata, conforming to Supabase SSG/SSR design patterns.

---

## 12. OAuth PKCE Flow
- The OAuth flow leverages Supabase's PKCE callback.
- The `app/auth/callback/route.ts` exchanges the transient authorization code for a session and redirects the user to the dashboard prefix (which the middleware intercepts, resolving registration status and safely routing them to the landing page).

---

## 13. Middleware Authorization & RLS
- The middleware in [middleware.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/supabase/middleware.ts) queries the database to check if the user is registered (`isRegistered`), their status, and onboarding progress, enforcing route-level protection.
- RLS rules on `registration_drafts` ensure users can only query and mutate drafts matching their authenticated `auth_user_id`.

---

## 14. Logout Lifecycle
- Supabase session is revoked via `auth.signOut()`.
- Resets all local provider states: `isRegistered`, `accountStatus`, `registrationDraftExists`, `registrationDraftStep`, and `lastAuthMethod`.
- Navbar switches back to the guest configuration.

---

## 15. Files Modified
* **[middleware.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/supabase/middleware.ts)**: Removed auto-appending `?auth=signup` search parameters during redirect.
* **[actions.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/auth/actions.ts)**: Added `deleteRegistrationDraft` server action.
* **[AuthProvider.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/shared/AuthProvider.tsx)**: Exposed draft states, `lastAuthMethod` resolver, and initialization race condition checks.
* **[AuthModal.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/AuthModal.tsx)**: Overhauled mobile modal box to full-screen (`h-full`), added intermediate flex wrapper, set solid background, removed sticky switcher footer overlaps, added safe area spacing, wrap-proofed Google button texts, and fixed input heights.
* **[Navbar.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/Navbar.tsx)**: Clear URL query parameters on load, updated modal mode types to `"signin"`, and integrated custom logout modal.

---

## 16. Build Verification
* Checked with `npx tsc --noEmit` $\rightarrow$ Passed with zero type check errors.
* Checked with `npm run build` $\rightarrow$ Production build completed successfully.
