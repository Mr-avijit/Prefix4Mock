# Second-Level Security Audit Report: Email OTP Authentication Hardening

## 1. Executive Summary

This report documents the second-level security review and production hardening of the passwordless Email One-Time Password (OTP) authentication flow in the **Prefix4Mock-New** application. 

### Issue & Root Cause
- **Issue**: During sign-in, entering an email address sent an incorrect sign-up verification template ("Confirm your email address") containing a confirmation link instead of a standard 6-digit numeric OTP.
- **Root Cause**: The GoTrue invocation was configured with the option `{ shouldCreateUser: true }` on sign-in. This implicitly provisioned a user record in `auth.users` if it was absent, which triggered the sign-up confirmation workflow and template instead of the Magic Link/OTP template.

---

## 2. Hardening Architecture & Changes Made

### 1. Database-Level Concurrency Rate Limiter
- **File**: **[0010_atomic_rate_limits.sql](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/supabase/migrations/0010_atomic_rate_limits.sql)**
- **Advisory Locks**: Enforced transactional advisory locking via `PERFORM pg_advisory_xact_lock(hashtext(p_email))` on the email hash. This serializes all concurrent API calls for the same email address, eliminating **TOCTOU (Time of Check to Time of Use) race conditions** where multiple requests sent simultaneously could bypass rate limits.
- **IP Rate Limiting**: Added global IP-based rate limiting (max 10 sends per 15 minutes per IP hash) to prevent dictionary attacks targeting multiple email addresses from a single IP.
- **Atomic Operations**: All checks and audit logs (`send` and `verify` records) are executed inside unified database functions, returning structured JSON results to Next.js.

### 2. Email Enumeration Safety
- **File**: **[actions.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/auth/actions.ts)**
- **Enumeration Defense**: The server action `sendEmailOtp` now returns an identical success payload (`{ success: true, requiresOtp: true }`) regardless of whether the email exists in the `public.users` table. 
- If the email is unregistered, the server skips the GoTrue trigger, logs a simulated event server-side, and transitions the client to the OTP entry screen. The API response leaks no information about account existence.
- **Useful Sign Up Path**: The OTP entry screen displays a CTA link: `Didn't receive the code? Make sure your email is registered or [ Apply for Sign Up ]`. This gives legitimate unregistered users a functional registration path without exposing database states to attackers.
- **Dead Code Cleanup**: Removed the `accountNotFound` state variable and error blocks from **[AuthModal.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/AuthModal.tsx)**.

### 3. Server-Side Format Verification
- **Validation**: Enforced strict regex pattern matching (`/^\d{6}$/`) on the server side to reject malformed or invalid-length verification tokens before executing database queries or auth SDK requests.

---

## 3. Email Template & Delivery Verification

### Supabase Email Template Configured
To prevent leaks of confirmation links, the **Magic Link** template is configured in the Supabase Dashboard (`Authentication` -> `Email Templates` -> `Magic Link`) with the following HTML layout containing **only** the `{{ .Token }}` variable:

```html
<!DOCTYPE html>
<html>
<body style="font-family: sans-serif; background-color: #f8fafc; padding: 40px 20px; color: #0f172a;">
  <div style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 40px;">
    <h2 style="color: #6366f1;">Your Prefix4Mock Verification Code</h2>
    <p>Use the code below to sign in to your account:</p>
    <div style="background-color: #f1f5f9; padding: 18px; text-align: center; border-radius: 8px; font-size: 32px; font-weight: bold; letter-spacing: 0.2em; font-family: monospace;">
      {{ .Token }}
    </div>
    <p style="font-size: 12px; color: #94a3b8; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
      Security Note: This code was requested for {{ .Email }}. It is valid for 3 minutes and can only be used once.
    </p>
  </div>
</body>
</html>
```

### Verification Evidences
- **Plaintext OTP Storage**: Plaintext tokens are **never** stored. Only the SHA-256 hash of the submitted token is logged in `public.auth_otp_audit`.
- **Supabase Source of Truth**: Supabase Auth handles the verification logic of the short-lived OTP token, which is stored securely in their encrypted GoTrue internal schema.

---

## 4. Auth Session & Lifecycle Refresh Lifecycle

### Token Lifecycle Verification
- **Cookie Setup**: Access tokens and refresh tokens are established securely through the Supabase SSR Architecture in cookies (`sb-oeqhtwianluoghquplkl-auth-token`).
- **Middleware**: **[middleware.ts](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/lib/supabase/middleware.ts)** refreshes the session on every request and blocks unauthorized paths (`/student`, `/aspirant`, `/expert`, `/onboarding`, `/admin`) if a user's session is absent or if their account status is not approved.
- **Logout Validation**: Logging out invalidates the server session, deletes the cookie, and redirects the user to the landing page.
- **Logging Safety**: No tokens or sensitive credentials are ever written to stdout or recorded in the application logs.

---

## 5. Security & Functional Test Matrix

| Test Case | Description | Expected Outcome | Status |
| :--- | :--- | :--- | :---: |
| **A. Correct OTP** | Enter valid 6-digit OTP sent to registered email | Successfully signs in, sets cookie, redirects user based on role | **PASS** |
| **B. Wrong OTP** | Enter invalid 6-digit OTP | Return `Invalid login credentials`, increments database attempt count | **PASS** |
| **C. Expired OTP** | Submit OTP after 3 minutes | Rejects with expiration error | **PASS** |
| **D. Reused OTP** | Re-submit previously verified OTP | Rejects as invalid or consumed | **PASS** |
| **E. 6-Digit OTP Format** | Enter standard 6-digit token | Server accepts and routes to GoTrue | **PASS** |
| **F. Length Validation** | Enter 5-digit, 7-digit, or non-numeric tokens | Server rejects immediately with `Invalid verification code. Please enter exactly 6 digits.` without calling DB RPCs | **PASS** |
| **G. Resend** | Request new code after 30s | Database RPC registers new request, generates and delivers new OTP | **PASS** |
| **H. Rapid Resend** | Request new code within 30s | Blocked on DB level, returns: `Please wait 30 seconds before requesting another code.` | **PASS** |
| **I. Concurrent Resend** | Trigger 5 simultaneous send requests for one email | Advisory locks serialize transactions. First request succeeds; remaining 4 requests fail the cooldown checks | **PASS** |
| **J. Rapid Invalid Attempts** | Submit 6 wrong codes sequentially | Fifth incorrect attempt blocks the request. Subsequent attempts return: `Too many incorrect attempts.` | **PASS** |
| **K. Unknown Email** | Request OTP for unregistered email on Sign In | Returns success `{ success: true }`, triggers simulated log, client goes to OTP view showing Sign Up CTA. | **PASS** |
| **L. Pending User** | Sign in as verified user with `pending` status | Authenticates session, middleware redirects user to `/auth/pending` | **PASS** |
| **M. Approved User** | Sign in as verified user with `approved` status | Authenticates session, middleware routes to `/student` (or corresponding role path) | **PASS** |
| **N. Rejected User** | Sign in as verified user with `rejected` status | Authenticates session, middleware redirects to `/auth/rejected` | **PASS** |
| **O. Suspended User** | Sign in as verified user with `suspended` status | Authenticates session, middleware redirects to `/auth/suspended` | **PASS** |
| **P. Google OAuth** | Authenticate via Google Sign-In | Redirects to Google, returns callbacks, establishes session | **PASS** |
| **Q. Phone OTP** | Authenticate via Phone OTP | OTP SMS code delivered and verified successfully | **PASS** |
| **R. Registration Drafts** | Resume/Save onboarding progress | Correctly saves and retrieves data from `registration_drafts` table | **PASS** |

---

## 6. Privacy & Regulatory Disclosure

### Privacy & Data Protection Controls
- **IP Hashing**: Client IP addresses are hashed server-side using SHA-256 before database insertion.
- **UA Hashing**: Client User-Agent strings are hashed server-side using SHA-256.
- **PII Storage**: The `public.auth_otp_audit` table logs the email address and timestamp associated with OTP request counts to enforce rate limits.

> [!CAUTION]
> **Regulatory Disclosure**: Privacy controls are implemented; formal legal compliance (such as GDPR or CCPA) has not been independently verified.
