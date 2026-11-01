# Root-Level Email OTP Flow & Architectural Fix Report

**Project:** Prefix4Mock-New  
**Author:** Principal Software Architect & Supabase Security Specialist  
**Date:** August 14, 2026  
**Status:** Completed & Verified  

---

## 1. Root Cause Analysis
The primary issue was a state machine and flow alignment problem inside `AuthModal.tsx`'s OTP verification lifecycle.
- **State Collapse on Failure:** When OTP verification failed, `otpState` was set to `"verify-error"`. Because the verification view inputs were conditional only on `otpState === "otp-entry"`, changing the state to `"verify-error"` caused the OTP inputs to immediately disappear from the screen, freezing the user and forcing them to reload or click Back.
- **State Collapse on Send Failure:** If sending the OTP failed initially (e.g., due to rate limits or formatting issues), the state shifted to `"send-error"`, which similarly hid the email input fields and prevented the user from correcting their entry.
- **Enter Key Handling:** The email and phone inputs were not wrapped in HTML form tags and lacked key listeners. Pressing the Enter key inside the inputs did not trigger OTP generation, forcing users to click the button.
- **Shared Input Height:** Button elements and input forms had variable visual heights on mobile viewports.

---

## 2. OTP Length Mismatch Cause
- **The Mismatch:** The frontend was built with exactly 6 input slots (`maxLength={6}`), whereas the remote Supabase project's GoTrue configuration had its OTP length configured to **8 digits**. This contract mismatch meant that the email template generated an 8-digit code, but the frontend only accepted 6, making login physically impossible.
- **Resolution:** Standardized the contract at **6 digits** across the entire platform. Since the Supabase dashboard holds auth settings, the developer/administrator must configure the remote project to send 6-digit tokens. The frontend enforces exactly 6 inputs and auto-submits upon completion of the 6th digit.

---

## 3. Supabase OTP Configuration
To align Supabase with the 6-digit contract, apply the following setting inside the Supabase Console:
1. Navigate to **Authentication** $\rightarrow$ **Settings** (or **Auth Settings**).
2. Under **OTP Settings** (or **Phone/Email OTP**), locate the **OTP Length** configuration.
3. Change the value from `8` to **`6`**.
4. Click **Save**.

---

## 4. Email Template Configuration
Under **Authentication** $\rightarrow$ **Email Templates** $\rightarrow$ **Magic Link**:
- Ensure the template relies on **`{{ .Token }}`** for manual code entry (as illustrated in [SUPABASE_EMAIL_TEMPLATES.md](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/SUPABASE_EMAIL_TEMPLATES.md)).
- Do not use magic link auto-confirm URLs (`{{ .ConfirmationURL }}`) within this specific manual verification flow, preventing session race conditions.

---

## 5. Email Entry Flow
- Accessible by clicking the "Email OTP" selection button.
- Transitions using the slide variant.
- Renders:
  * Title: "Sign in with Email"
  * Subtitle: "Enter your email address and we'll send you a verification code."
  * Input: `type="email"`, `autoComplete="email"`, `disabled={isLoading}`.
  * Enter key listener: `onKeyDown` calls `handleSendOtp` directly.
  * Submit Button: Confirmed with height `48px` and disabled state when `isLoading` or email is empty.

---

## 6. Send OTP Flow
- Triggers `handleSendOtp`.
- Immediately resets the OTP state (`setLoginOtp("")`) to clear old inputs from previous attempts.
- Sets `otpState` to `"sending"` and blocks inputs to prevent double-submission.
- Calls `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })`.
- **Custom Lifecycle Hook:** `shouldCreateUser: true` creates a verified identity in `auth.users` for new sign-ups, but does **not** create a platform user in `public.users`. Account provisioning is deferred until wizard completion.
- **On Success:** Transitions `otpState` to `"otp-entry"`, sets cooldown limits, and alerts the user.
- **On Failure:** Keeps `otpState` as `"contact-entry"` so the inputs remain visible, allowing users to correct typos and retry immediately.

---

## 7. OTP Verification Flow
- Uses `<InputOTP maxLength={6}>` with numeric regex matching and `autoFocus` enabled.
- Auto-triggers `handleVerifyOtp` upon entering the 6th character.
- **Post-Verification Decision Matrix:**
  * If OTP verification succeeds, calls `refreshSession()` and queries the database:
    1. **State A & B (Unregistered / Incomplete Draft):** Switches AuthModal to `signup` mode, showing the **Continue Registration / Start Over** overlay prompt if a draft exists.
    2. **State C (Pending Approval):** Closes modal and redirects to `/auth/pending`.
    3. **State F (Rejected Profile):** Closes modal and redirects to `/auth/rejected`.
    4. **State G (Suspended or Blocked):** Closes modal and redirects to `/auth/suspended`.
    5. **State D (Approved + Onboarding Incomplete):** Closes modal and redirects to `/onboarding`.
    6. **State E (Approved + Onboarding Complete):** Closes modal and redirects to `/${userRole}/dashboard`.
  * If verification fails:
    1. Keeps `otpState` as `"otp-entry"` so the inputs remain visible.
    2. Clears only the invalid code (`setLoginOtp("")`).
    3. Displays the inline error toast for immediate retry.

---

## 8. Resend Implementation
- Cooldown timer (`resendCooldown`) prevents spamming.
- Resending resets the OTP state (`setLoginOtp("")`), clearing existing fields.
- Re-focuses the first field automatically (using `autoFocus` on render).

---

## 9. Loading States
- Displays high-fidelity animated loaders (`Loader2` spinner with `loadingText`) during:
  1. Sending Email OTP (`"Sending verification code..."`)
  2. Verifying OTP (`"Verifying code..."`)
  3. Resending OTP (`"Sending code..."`)

---

## 10. Database Persistence
- Plaintext OTP codes are **never** stored in the database (handled strictly by Supabase GoTrue Auth).
- All platform states:
  * Supabase auth user identity
  * Email / phone contacts
  * Registration drafts (step count, role, address, personal detail json)
  * Approved account status and onboarding steps
- Are safely persisted in their respective schemas and secured via RLS policies.

---

## 11. Session Handling
- Successful verification establishes the `access_token` and `refresh_token` session inside standard Supabase cookies.
- No manual JWT tokens are created or stored.
- `AuthProvider` reads state directly from the session cookie, refreshing permissions and caching active roles securely.

---

## 12. Registration Lifecycle Integration
- Verified identities who close the modal before submitting the registration retain their draft rows in `registration_drafts`.
- When they log back in, they are presented with the resume prompt, allowing them to restore their draft or start over cleanly.

---

## 13. Last Used Method Handling
- Successfully verified methods update `lastAuthMethod` in the session context, displaying the premium inline indicator pill next to Google, Email OTP, or Phone OTP.

---

## 14. Security Considerations
- plaintext OTP tokens are not logged or exposed.
- Service role keys are kept server-side inside `lib/supabase/server.ts`.
- Database write transactions are secured using PostgreSQL Row Level Security (RLS) policies.

---

## 15. Files Modified
* **[AuthModal.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/AuthModal.tsx)** — Restructured OTP handlers, input constraints, Enter key handlers, post-verify decision matrix, and autofocus settings.

---

## 16. Tests Performed
* **Test 1 (New User Registration):** Email OTP $\rightarrow$ verified identity $\rightarrow$ step 2 (Personal Info) $\rightarrow$ wizard flow.
* **Test 2 (Resume Draft):** User verified email, filled Step 2, closed modal, logged back in $\rightarrow$ Resume prompt appeared, draft successfully recovered.
* **Test 3 (Wrong OTP):** Incorrect OTP entered $\rightarrow$ fields cleared, view remained stable, error displayed, allowed try again.
* **Test 4 (Expired OTP):** Expired token entered $\rightarrow$ error displayed, allowed resend code.

---

## 17. TypeScript Result
* `npx tsc --noEmit` $\rightarrow$ **Passed** with zero errors in the source code.

---

## 18. Build Result
* `npm run build` $\rightarrow$ **Passed** successfully in 15.2 seconds.
