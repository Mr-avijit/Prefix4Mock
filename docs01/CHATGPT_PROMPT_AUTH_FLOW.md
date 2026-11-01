# ChatGPT Context Prompt: Prefix4Mock-New Authentication Flow

Use the following detailed description to initialize your context when working with ChatGPT. Copy and paste everything below this line to ChatGPT to explain the entire Sign-in, Sign-up, and Account Lifecycle architecture.

---

## Technical Spec & Context: Authentication & Registration System

Hello ChatGPT! I need you to understand how the Authentication (Sign-in/Sign-up) and Account Lifecycle workflows are implemented in **Prefix4Mock-New**. Please read this technical breakdown of all client pages, server actions, middleware guards, and database triggers.

---

### 1. Key Code Files Involved
* **Frontend UI (Auth Modal)**: `components/landing/AuthModal.tsx`
* **Route Guards & Lifecycle Middleware**: `lib/supabase/middleware.ts`
* **Auth State Context**: `components/shared/AuthProvider.tsx`
* **Server Actions (Authentication & Creation)**: `lib/auth/actions.ts`
* **Server Actions (Onboarding Profile Wizard)**: `lib/auth/onboardingActions.ts`
* **OAuth Callback Handler**: `app/auth/callback/route.ts`
* **DB-Side Automated Trigger**: `supabase/migrations/0006_auth_account_lifecycle.sql`
* **Status Blocking Screens**: `app/auth/pending/`, `app/auth/rejected/`, and `app/auth/suspended/`

---

### 2. The Authentication Lifecycle (Step-by-Step)

The sign-in/sign-up process is split into two distinct states to support manual administrator approval:
1. **State A: Authentication & Identity Verification** (Email/Phone OTP or Google OAuth).
2. **State B: Registration Application Submission** (User selects role, enters details, accepts legal policies, and submits).

```mermaid
flowchart TD
    Start[User Visits Page] --> Choice{Choose Provider}
    
    Choice -->|Email / Phone| EnterContact[Enter Email or Phone in AuthModal]
    Choice -->|Google OAuth| GoogleAuth[Trigger signInWithOAuth]
    
    EnterContact --> SendOTP[Call sendEmailOtp / sendPhoneOtp]
    SendOTP --> EnterOTP[User enters OTP code]
    EnterOTP --> VerifyOTP[Call verifyEmailOtp / verifyPhoneOtp]
    
    VerifyOTP -->|Success| CheckRegistration{Is User Registered?}
    GoogleAuth -->|Callback Handler| CheckRegistration
    
    CheckRegistration -->|No: New User| FillDetails[Show Registration Wizard in AuthModal]
    CheckRegistration -->|Yes: Existing User| CheckStatus[Middleware Checks account_status in DB]
    
    FillDetails --> SubmitReg[Submit Form & Call upsertUserProfileServer Action]
    SubmitReg --> CheckStatus
    
    CheckStatus -->|pending| RedirectPending[Redirect to /auth/pending]
    CheckStatus -->|rejected| RedirectRejected[Redirect to /auth/rejected]
    CheckStatus -->|suspended| RedirectSuspended[Redirect to /auth/suspended]
    CheckStatus -->|approved & onboarding incomplete| RedirectOnboarding[Redirect to /onboarding]
    CheckStatus -->|approved & onboarding complete| RedirectDashboard[Redirect to /role/dashboard]
```

---

### 3. Deep Dive into Functions and Features

#### Phase 1: Identity Verification (OTP & Google OAuth)
* **Email OTP generation**: 
  - Function: `sendEmailOtp(email: string)` in `lib/auth/actions.ts`.
  - Behavior: Calls Supabase `signInWithOtp` with `shouldCreateUser: true`.
  - Verification: `verifyEmailOtp(email, token)` calls Supabase `verifyOtp` with type `'email'`.
* **Phone SMS OTP generation**:
  - Function: `sendPhoneOtp(phone: string)` in `lib/auth/actions.ts`.
  - Behavior: Normalizes phone input to E.164 standard (e.g. prefixes `+91` for Indian numbers). Calls Supabase `signInWithOtp`.
  - Verification: `verifyPhoneOtp(phone, token)` calls Supabase `verifyOtp` with type `'sms'`.
* **Google OAuth**:
  - AuthModal calls `supabase.auth.signInWithOAuth` with provider `'google'`.
  - Redirects to `/auth/callback`, which exchanges the OAuth callback authorization `code` for a Supabase session (`supabase.auth.exchangeCodeForSession(code)`).

#### Phase 2: Automatic Profile Creation Trigger
When a new user authenticates for the first time via Google or OTP:
* Database migration trigger `public.handle_new_user()` is triggered immediately on the `auth.users` schema.
* It initializes a record in `public.users` with `account_status = 'pending'`.
* It provisions a default profile in `public.user_profiles` setting `onboarding_completed = false` and `onboarding_step = 'not_started'`.

#### Phase 3: Registration Form (AuthModal Wizard)
If the authenticated session does not have `registration_submitted` flagged, `AuthModal` guides them to supply the profile fields.
* **Fields Collected**:
  1. **Primary Role**: `student`, `aspirant`, or `expert`.
  2. **Personal Information**: Full Name, Gender, Date of Birth.
  3. **Address details**: Address Line, Locality, State, District (City), Pincode, Country (`India`).
* **Legal Consents (Mandatory)**: User must check all three checkboxes:
  - *Agreed to Terms of Service*
  - *Agreed to Privacy Policy*
  - *Agreed to Refund Policy*
* **Submission Action**: `upsertUserProfile(SignupData)`:
  - Enforces mandatory policy validation on the server side (re-checks that legal ticks are true).
  - Splits full name into `first_name` and `last_name` and sets `display_name`.
  - Upserts personal and address details to `public.user_profiles`.
  - Resolves selected role code, fetches corresponding role UUID from the `roles` table, and maps the user inside `public.user_roles` with `is_primary = true`.
  - Provisions the default secondary profile structure (`student_profiles`, `aspirant_profiles`, or `expert_profiles`).
  - Sets user's `account_status` to `'pending'` in the database to await review.
  - Updates the authenticated user's session metadata via `supabase.auth.updateUser` to include:
    ```json
    {
      "account_status": "pending",
      "registration_submitted": true,
      "role": "selected_role",
      "onboarding_completed": false,
      "onboarding_step": "not_started"
    }
    ```

---

### 4. Middleware Route Guards & Access Decisions (`lib/supabase/middleware.ts`)
The Next.js middleware enforces strict redirect policies on every request by checking the user's authentication and database status:

1. **Unauthenticated Session**: Intercepts requests to `/student/*`, `/aspirant/*`, `/expert/*`, `/admin/*`, and `/onboarding/*`. Redirects back to `/` with search param `?auth=required`.
2. **Account Status Matrix**:
   * **`pending`**:
     * If user metadata has `registration_submitted = false` (incomplete registration), they can remain on the landing page so they can fill out the `AuthModal` form.
     * If `registration_submitted = true`, they are strictly locked and redirected to `/auth/pending`.
   * **`rejected`**: Locked out and redirected to `/auth/rejected`.
   * **`suspended`** or **`blocked`**: Locked out and redirected to `/auth/suspended`.
   * **`deleted`**: Redirected to `/` with search param `?auth=deleted`.
   * **`approved`** or **`active`**:
     * If **Onboarding is incomplete** (`onboarding_completed = false`): Blocked from accessing dashboards and redirected to `/onboarding`.
     * If **Onboarding is complete** (`onboarding_completed = true`): Attempts to visit `/onboarding` or the status pages will trigger a redirect to `/${userRole}/dashboard`.

---

### 5. Onboarding Step Saving (`lib/auth/onboardingActions.ts`)
Once approved, the user enters `/onboarding` step forms where they save specific context:
* **Student Onboarding**: `saveStudentOnboardingData` saves school name, state, district, roll number. Strictly validates on the server that selected class is between Classes 5 and 12.
* **Aspirant Onboarding**: `saveAspirantOnboardingData` saves target exam IDs (e.g., WBCS, WB Police), year, and preparation level.
* **Expert Onboarding**: `saveExpertOnboardingData` saves credentials, qualifications, subjects/languages, bio, and verification files.
* **Completion**: `completeOnboarding()` flips `onboarding_completed` to `true` in user metadata and database, unlocking dashboard access.
