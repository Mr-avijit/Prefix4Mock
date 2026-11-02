# Prefix Mock Test — Complete Onboarding System Forensic Audit Report

**Document Status:** Final Forensic Audit  
**Author:** Senior Full-Stack Architect & Principal Systems Auditor  
**Date:** November 2026  
**Repository:** `Prefix4Mock-New`  
**Git Branch:** `main`  
**Audit Scope:** Read-Only Complete Forensic Inspection of the Onboarding Subsystem  

---

## 1. Executive Summary

### 1.1 Objective & Context
This audit was commissioned to perform an exhaustive, non-destructive, forensic evaluation of the entire Onboarding subsystem within the **Prefix Mock Test** platform (`Prefix4Mock-New`). The objective is to map every component, route, server action, API endpoint, database table, session hook, and data flow across all four user roles (**Student**, **Aspirant**, **Expert**, and **Admin**).

This investigation was conducted under **Strict Read-Only Mode**: zero application code files, database rows, or migration scripts were modified, deleted, or refactored.

### 1.2 Overall System Health & Production Readiness Rating
* **Onboarding Subsystem Health Score:** **52 / 100** *(Critical Architectural Gaps & Data Loss Discovered)*
* **Production Readiness:** **NOT READY FOR PRODUCTION**. Onboarding must undergo structural realignment before user traffic is admitted.

### 1.3 Key Forensic Findings Summary
1. **Silent Data Loss in Aspirant Onboarding:** In `AspirantStepForm.tsx`, aspirants select their target competitive exams (up to 4 exams from a 12-item list) and preparation mode (`self_study`, `online_coaching`, `offline_coaching`). However, in `saveAspirantOnboardingData()`, `targetExams` and `preparationMode` are **completely dropped** and never persisted to PostgreSQL. Furthermore, the single foreign key column `target_exam_id` in `aspirant_profiles` is left `NULL`.
2. **Silent Data Loss in Student Onboarding:** In `StudentStepForm.tsx`, students select their class (`className`, e.g., "Class 10") and academic stream (`stream`, e.g., "Science"). In `saveStudentOnboardingData()`, both values are **ignored and omitted from the database write**. Neither `class_id` nor `board_id` (foreign keys in `student_profiles`) is populated, leaving them permanently `NULL`.
3. **The Stale JWT Token Trap (Infinite Redirect Loop Risk):** When a user completes onboarding via `completeOnboarding()`, the database flags `onboarding_completed = true` in `user_profiles` and `users`. However, the user's browser cookie `app_access_token` (a 15-minute JWT) is **not re-issued or refreshed**. Because the Next.js edge proxy (`proxy.ts` / `frontend/lib/supabase/middleware.ts`) and client-side `RoleGuard.tsx` inspect the static token claims (`onboardingCompleted: false`), users risk being redirected straight back to `/onboarding`.
4. **Architectural Split & Dual-Stack Violation:** Despite the project mandate to use the dedicated Express backend and treat Supabase strictly as a PostgreSQL database, the active onboarding system bypasses Express. The UI relies on Next.js Server Actions (`frontend/lib/auth/onboardingActions.ts`) that instantiate Supabase PostgREST clients via `createAdminClient()` using the service-role key. Meanwhile, parallel onboarding endpoints in Express (`GET /api/auth/onboarding/state` and `POST /api/auth/onboarding/complete`) sit idle and unused.
5. **Mock Email Service Disconnect:** While the Express backend possesses a production-grade Nodemailer service (`backend/src/services/email.service.ts`) with HTML templates for onboarding completion, the Next.js Server Action imports a frontend dummy stub (`frontend/lib/services/email.service.ts`) whose methods simply execute `return true;`. As a result, **no onboarding confirmation emails are ever dispatched**.
6. **Hardcoded Taxonomies Disconnected from Database:** The database contains active, seeded tables for `boards` (CBSE, ICSE, WBBSE), `classes` (Class 10, 11, 12), and `exams` (JEE Main, NEET, UPSC). However, the onboarding frontend completely ignores these database tables and instead renders hardcoded static TypeScript arrays.
7. **Dummy Placeholder Defaults in Expert Form:** In `ExpertStepForm.tsx`, input fields are pre-populated with hardcoded demo strings ("Senior Content Author", "M.Sc Physics / B.Tech", 5 years experience, ["English", "Hindi"]), allowing experts to submit dummy credentials with a single click.

---

## 2. Existing Onboarding Architecture

### 2.1 Macro Architectural Topology
The application exhibits a bifurcated architecture where authentication begins on the Express backend, but onboarding execution diverts into Next.js Server Actions communicating directly with PostgreSQL via Supabase PostgREST.

```
┌─────────────────────────────────────────────────────────────────────────────────────────┐
│                                    CLIENT BROWSER                                       │
│                                                                                         │
│   ┌─────────────────────┐   ┌──────────────────────────┐   ┌────────────────────────┐   │
│   │  /onboarding/page   │──▶│  <OnboardingWizard />    │──▶│  RoleStepForm (2 of 3) │   │
│   └─────────────────────┘   └─────────────┬────────────┘   └───────────┬────────────┘   │
└───────────────────────────────────────────┼────────────────────────────┼────────────────┘
                                            │                            │
                               Calls getOnboardingState()      Calls save[Role]OnboardingData()
                                            │                            │
                                            ▼                            ▼
┌─────────────────────────────────────────────────────────────────────────────────────────┐
│                       NEXT.JS SERVER ACTIONS (onboardingActions.ts)                     │
│                                                                                         │
│   • verifyApprovedAccount()                                                             │
│   • searchSchoolsAction() [Queries schools with geo-scoring algorithm]                  │
│   • saveStudentOnboardingData()                                                         │
│   • saveAspirantOnboardingData()                                                        │
│   • saveExpertOnboardingData()                                                          │
│   • completeOnboarding()                                                                │
└───────────────────────────────────────────┬─────────────────────────────────────────────┘
                                            │ Uses @supabase/supabase-js
                                            ▼ Service-Role PostgREST
┌─────────────────────────────────────────────────────────────────────────────────────────┐
│                              POSTGRESQL DATABASE (SUPABASE)                             │
│                                                                                         │
│   • public.users               • public.student_profiles    • public.schools (73,377)   │
│   • public.user_profiles       • public.aspirant_profiles   • public.boards (3)         │
│   • public.user_roles          • public.expert_profiles     • public.classes (3)        │
│   • public.roles               • public.admin_profiles      • public.exams (3)          │
└─────────────────────────────────────────────────────────────────────────────────────────┘
        ▲                                                                ▲
        │                                                                │
        │ Direct pg Pool Connection                                      │ Direct pg Pool
        │                                                                │
┌───────┴────────────────────────────────────────────────────────────────┴────────────────┐
│                         DEDICATED EXPRESS BACKEND (PORT 4000)                           │
│                                                                                         │
│   [UNUSED BY ONBOARDING UI]:                                                           │
│   • GET  /api/auth/onboarding/state    -> AuthController.getOnboardingState            │
│   • POST /api/auth/onboarding/complete -> AuthController.completeOnboarding           │
│   • EmailService.sendOnboardingCompleteEmail() [Real Gmail SMTP Nodemailer]            │
└─────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 End-to-End Onboarding Lifecycle
1. **Pre-Condition (Registration & Verification):**
   - User signs up via Google OAuth or Email OTP.
   - User completes basic registration (`AuthController.completeRegistration`), invoking `create_platform_account()` RPC.
   - Account status is initialized to `'pending'`.
   - `onboarding_completed` is set to `false`, and `onboarding_step` is set to `'academic_info'` in `user_profiles`.
2. **Administrative Approval Gate:**
   - Platform Administrator reviews registration under `/admin/dashboard`.
   - Admin approves the account, transitioning `account_status` from `'pending'` to `'approved'` or `'active'`.
   - User logs in; Express backend evaluates `account_status` and routes user to `/onboarding`.
3. **Step 1: Confirm Identity:**
   - User lands on `/onboarding`.
   - `<OnboardingWizard />` loads profile identity (`displayName`, `email`, `role`, `accountStatus`).
   - User confirms identity and advances to Step 2.
4. **Step 2: Role-Specific Profile Details:**
   - Wizard switches form based on role:
     - `student` -> `<StudentStepForm />`
     - `aspirant` -> `<AspirantStepForm />`
     - `expert` -> `<ExpertStepForm />`
   - Form submits to Server Action (`saveStudentOnboardingData`, etc.).
5. **Step 3: Completion & Dashboard Transition:**
   - Form completion triggers `completeOnboarding()`.
   - Database flags `onboarding_completed = true`.
   - Wizard displays Step 3 success screen and redirects via `router.push('/' + role + '/dashboard')`.

---

## 3. Complete File Inventory

| File Path | Type / Role | Lines | Size | Purpose & Role Classification |
|:---|:---|:---|:---|:---|
| `frontend/app/onboarding/page.tsx` | Next.js Server Component | 125 | 4.7 KB | Root onboarding route. Checks auth session, redirects admin users to `/admin/dashboard`, gates non-approved accounts, and renders wizard. |
| `frontend/components/onboarding/OnboardingWizard.tsx` | React Client Component | 308 | 12.3 KB | 3-step onboarding orchestrator. Manages wizard step state, displays identity, renders role forms, and triggers completion. |
| `frontend/components/onboarding/StudentStepForm.tsx` | React Client Component | 215 | 7.2 KB | Student onboarding form capturing class, stream, school, district, state, and academic year. |
| `frontend/components/onboarding/AspirantStepForm.tsx` | React Client Component | 258 | 9.0 KB | Aspirant onboarding form capturing target exams, attempt year, preparation level, study mode, and city. |
| `frontend/components/onboarding/ExpertStepForm.tsx` | React Client Component | 221 | 8.7 KB | Expert onboarding form capturing designation, qualifications, specialization domain, languages, bio, and portfolio link. |
| `frontend/components/ui/school-search-input.tsx` | React Client Component | 226 | 7.1 KB | Autocomplete school search input with keyboard navigation and proximity ranking. |
| `frontend/lib/auth/onboardingActions.ts` | Next.js Server Actions | 589 | 20.8 KB | Core server actions: `getOnboardingState`, `saveStudentOnboardingData`, `saveAspirantOnboardingData`, `saveExpertOnboardingData`, `completeOnboarding`, `searchSchoolsAction`. |
| `frontend/lib/services/email.service.ts` | Frontend Service Proxy | 72 | 1.8 KB | Dead/mock stub email service returning `true` for all notification events. |
| `frontend/lib/services/school.service.ts` | Frontend Service | 304 | 9.6 KB | Duplicate of backend school service using `createAdminClient()`. |
| `frontend/app/api/profile/schools/search/route.ts` | Next.js Route Handler | 149 | 4.8 KB | Unused standalone route handler for school searches. |
| `frontend/lib/supabase/middleware.ts` | Edge Middleware / Proxy | 296 | 9.4 KB | Verifies session JWT and enforces the 9-point access decision matrix based on `onboardingCompleted` claim. |
| `frontend/proxy.ts` | Next.js Proxy Entry | 17 | 450 B | Next.js 16 proxy wrapper routing all requests to `updateSession()`. |
| `frontend/components/shared/AuthProvider.tsx` | React Context Provider | 382 | 14.1 KB | Global auth state manager tracking `onboardingCompleted` and account lifecycle states. |
| `frontend/components/dashboard/RoleGuard.tsx` | React Client Guard | 111 | 3.4 KB | Route guard wrapping `/student/*`, `/aspirant/*`, `/expert/*`, `/admin/*`. Redirects incomplete onboarding to `/onboarding`. |
| `backend/src/routes/auth.routes.ts` | Express Router | 42 | 1.8 KB | Declares `GET /onboarding/state` and `POST /onboarding/complete`. |
| `backend/src/controllers/auth.controller.ts` | Express Controller | 879 | 34.6 KB | Contains `getOnboardingState()` (lines 784-835) and `completeOnboarding()` (lines 840-878). |
| `backend/src/services/session.service.ts` | Backend Service | 533 | 19.8 KB | Issues and validates JWT access/refresh tokens with `onboardingCompleted` claims. |
| `backend/src/services/email.service.ts` | Backend Service | 413 | 14.8 KB | Real Nodemailer service implementing `sendOnboardingCompleteEmail()`. |
| `backend/src/services/school.service.ts` | Backend Service | 304 | 9.7 KB | Backend school management service for admin controls and search. |
| `backend/src/email/templates/onboarding-complete.ts` | HTML Email Template | 43 | 1.7 KB | Responsive HTML email template for onboarding completion. |
| `supabase/migrations/0001_initial_schema.sql` | SQL Migration | 622 | 24.1 KB | Creates base profile tables (`user_profiles`, `student_profiles`, `aspirant_profiles`, `expert_profiles`, `admin_profiles`). |
| `supabase/migrations/0006_auth_account_lifecycle.sql` | SQL Migration | 71 | 2.9 KB | Adds `onboarding_completed` and `onboarding_step` to `user_profiles`. |
| `supabase/migrations/0007_registration_drafts.sql` | SQL Migration | 134 | 5.8 KB | Creates `registration_drafts` and `create_platform_account()` RPC. |
| `supabase/migrations/0026_add_school_id_to_student_profiles.sql` | SQL Migration | 19 | 740 B | Adds `school_id UUID REFERENCES schools(id)` to `student_profiles`. |
| `supabase/migrations/0036_backend_native_auth_and_otps.sql` | SQL Migration | 449 | 18.2 KB | Updates `create_platform_account` and native OTP procedures. |
| `supabase/migrations/0037_jwt_refresh_token_system.sql` | SQL Migration | 175 | 7.2 KB | Adds refresh token rotation embedding `onboarding_completed` in token payload. |

---

## 4. Student Onboarding Flow (Deep Forensic Analysis)

### 4.1 Step-by-Step Flow Execution
1. **Entry:** Authenticated user with role `student` enters `/onboarding`.
2. **Step 1:** `<OnboardingWizard />` loads profile identity via `getOnboardingState()`. User clicks "Continue to Step 2".
3. **Step 2:** Wizard renders `<StudentStepForm />`.
4. **Form Inputs Presented to User:**
   - `className` (Dropdown: Class 5 through Class 12).
   - `stream` (Dropdown: Science, Commerce, Arts / Humanities, General).
   - `schoolName` (Text / Autocomplete via `<SchoolSearchInput />`).
   - `schoolId` (Hidden state populated when user selects from suggestions).
   - `state` (Dropdown: 36 Indian States and Union Territories).
   - `district` (Text input).
   - `targetAcademicYear` (Radio: "2026-2027", "2027-2028").
5. **Submission:** Submits payload to `saveStudentOnboardingData()`.

### 4.2 Field Persistence Forensic Trace

| UI Form Field | Form State | Action Payload Field | Database Table | Database Column | Persistence Status | Root Cause / Forensic Detail |
|:---|:---|:---|:---|:---|:---|:---|
| **Class** | `className` | `data.className` | `student_profiles` | `class_id` | **DROPPED (DATA LOSS)** | `student_profiles` expects a UUID foreign key `class_id`. The server action completely ignores `data.className` and leaves `class_id` `NULL`. |
| **Stream** | `stream` | `data.stream` | `student_profiles` | *(None)* | **DROPPED (DATA LOSS)** | The `student_profiles` table does not possess a `stream` column. The server action discards this value entirely. |
| **School Name** | `schoolName` | `data.schoolName` | `student_profiles` | `school_name` | **PERSISTED** | Saved as string in `student_profiles.school_name`. |
| **School ID** | `schoolId` | `data.schoolId` | `student_profiles` | `school_id` | **PERSISTED** | Saved if selected from suggestion; `NULL` if custom school. |
| **Roll Number** | `rollNumber` | `data.rollNumber` | `student_profiles` | `roll_number` | **PERSISTED** | Optional string, saved if provided. |
| **Academic Year** | `targetAcademicYear` | `data.targetAcademicYear` | `student_profiles` | `target_academic_year`| **PERSISTED** | Saved as string (defaults to "2026-2027"). |
| **State** | `state` | `data.state` | `user_profiles` | `state` | **PERSISTED** | Saved via upsert into `user_profiles.state`. |
| **District** | `district` | `data.district` | `user_profiles` | `city` | **PERSISTED (MISNAMED)** | Saved into `user_profiles.city` (district stored in city column). |
| **Board** | *(None)* | *(None)* | `student_profiles` | `board_id` | **NEVER COLLECTED** | `student_profiles.board_id` is a foreign key, but the UI has no board selector. Remains `NULL`. |

### 4.3 School Search Engine Forensics
- **Component:** `<SchoolSearchInput />` (`frontend/components/ui/school-search-input.tsx`).
- **Debounce:** 300ms timer triggering `searchSchoolsAction(value)`.
- **Backend Query:** Queries `public.schools` table (contains **73,377 recognized schools** in West Bengal / India).
- **Location-Aware Proximity Scoring:**
  ```ts
  let score = 0;
  if (userPincode && school.pin_code === userPincode) score += 10000;
  if (userDistrict && school.district.toLowerCase() === userDistrict.toLowerCase()) score += 1000;
  if (userLocality && school.block.toLowerCase().includes(userLocality)) score += 100;
  if (userState && school.state.toLowerCase() === userState.toLowerCase()) score += 10;
  ```
- **Fallback Behavior:** If the student's school is not in the database, the input accepts custom free-text entry (`schoolId` remains `null`).
- **Dead Route Discovered:** `frontend/app/api/profile/schools/search/route.ts` is an orphaned route handler implementing an earlier school search algorithm. It is completely bypassed by `searchSchoolsAction`.

---

## 5. Aspirant Onboarding Flow (Deep Forensic Analysis)

### 5.1 Step-by-Step Flow Execution
1. **Entry:** Authenticated user with role `aspirant` enters `/onboarding`.
2. **Step 1:** Confirms approved account identity.
3. **Step 2:** Wizard renders `<AspirantStepForm />`.
4. **Form Inputs Presented to User:**
   - `targetExams` (Multi-select pill buttons: up to 4 exams chosen from 12 popular exams).
   - `targetYear` (Button group: 2025, 2026, 2027).
   - `preparationLevel` (Radio cards: Beginner, Intermediate, Advanced).
   - `preparationMode` (Radio cards: Self-study, Online Coaching, Offline / Classroom).
   - `city` (Text input: "e.g. Kolkata / New Delhi").
   - `state` (Dropdown: 36 Indian States and Union Territories).
5. **Submission:** Submits payload to `saveAspirantOnboardingData()`.

### 5.2 Field Persistence Forensic Trace & Critical Data Loss

| UI Form Field | Form State | Action Payload Field | Database Table | Database Column | Persistence Status | Root Cause / Forensic Detail |
|:---|:---|:---|:---|:---|:---|:---|
| **Target Exams** | `targetExams` (Array of up to 4 strings) | `data.targetExams` | `aspirant_profiles` | `target_exam_id` | **CRITICAL DATA LOSS** | In `onboardingActions.ts:318`, `saveAspirantOnboardingData()` completely omits `data.targetExams`. The database table only has a singular `target_exam_id UUID` column which is left `NULL`. The user's chosen exams are **permanently lost**. |
| **Preparation Mode** | `preparationMode` (string) | `data.preparationMode` | `aspirant_profiles` | *(None)* | **CRITICAL DATA LOSS** | The `aspirant_profiles` table has no column for `preparation_mode`. The server action drops `data.preparationMode` silently. |
| **Target Year** | `targetYear` (number) | `data.targetYear` | `aspirant_profiles` | `target_year` | **PERSISTED** | Saved as integer in `aspirant_profiles.target_year`. |
| **Preparation Level**| `preparationLevel` (string) | `data.preparationLevel` | `aspirant_profiles` | `preparation_level`| **PERSISTED** | Saved as string in `aspirant_profiles.preparation_level`. |
| **City** | `city` | `data.city` | `user_profiles` | `city` | **PERSISTED** | Saved via upsert into `user_profiles.city`. |
| **State** | `state` | `data.state` | `user_profiles` | `state` | **PERSISTED** | Saved via upsert into `user_profiles.state`. |

---

## 6. Expert Onboarding Flow (Deep Forensic Analysis)

### 6.1 Step-by-Step Flow Execution
1. **Entry:** Authenticated user with role `expert` enters `/onboarding`.
2. **Step 1:** Confirms approved account identity.
3. **Step 2:** Wizard renders `<ExpertStepForm />`.
4. **Form Inputs Presented to User:**
   - `designation` (Text input, defaulted to `"Senior Content Author"`).
   - `qualification` (Text input, defaulted to `"M.Sc Physics / B.Tech"`).
   - `specialization` (Dropdown: 10 hardcoded domains, defaulted to `"Physics (NEET / JEE / K12)"`).
   - `experienceYears` (Number input, defaulted to `5`).
   - `teachingLanguages` (Multi-select pill buttons: defaulted to `["English", "Hindi"]`).
   - `bio` (Textarea: Professional summary).
   - `verificationDocumentUrl` (URL input: LinkedIn / Portfolio / CV link).
5. **Submission:** Submits payload to `saveExpertOnboardingData()`.

### 6.2 Field Persistence Forensic Trace

| UI Form Field | Form State | Action Payload Field | Database Table | Database Column | Persistence Status | Root Cause / Forensic Detail |
|:---|:---|:---|:---|:---|:---|:---|
| **Designation** | `designation` | `data.designation` | `expert_profiles` | `designation` | **PERSISTED** | Saved in `expert_profiles.designation`. |
| **Qualification** | `qualification` | `data.qualification` | `expert_profiles` | `qualification` | **PERSISTED** | Saved in `expert_profiles.qualification`. |
| **Specialization** | `specialization` | `data.specialization` | `expert_profiles` | `specialization` | **PERSISTED** | Saved as string in `expert_profiles.specialization`. (Not linked to `subjects` table). |
| **Languages** | `selectedLanguages` | `data.teachingLanguages` | `expert_profiles` | `teaching_languages` | **PERSISTED** | Saved as JSONB array `["English", "Hindi"]`. |
| **Experience** | `experienceYears` | `data.experienceYears` | `expert_profiles` | `experience_years` | **PERSISTED** | Saved as numeric in `expert_profiles.experience_years`. |
| **Bio** | `bio` | `data.bio` | `user_profiles` & `expert_profiles` | `bio` | **PERSISTED** | Saved in both `user_profiles.bio` and `expert_profiles.bio`. |
| **Document URL** | `docUrl` | `data.verificationDocumentUrl` | `expert_profiles` | `verification_document_url` | **PERSISTED** | Saved as text link. |
| **Status** | *(Static)* | `'pending'` | `expert_profiles` | `verification_status` | **PERSISTED** | Automatically initialized to `'pending'`. |

### 6.3 Credential Verification & Publishing Lockdown Policy
- In `saveExpertOnboardingData()`, `verification_status` is explicitly set to `'pending'` (`expert_profiles.verification_status = 'pending'`).
- The UI explicitly renders an administrative review banner:
  > **Admin Review Policy:** Expert accounts require identity & credential review by the Platform Administrator before question publishing features are unlocked.
- However, there is no dedicated file upload widget; the form only provides a text URL input (`verificationDocumentUrl`).

---

## 7. Admin Initial Setup Analysis

### 7.1 Admin Onboarding Bypass Logic
Unlike Students, Aspirants, and Experts, **Administrators have no onboarding wizard or profile configuration flow**.

In `frontend/app/onboarding/page.tsx` (lines 33-35):
```ts
if (roleCode === "admin") {
  redirect("/admin/dashboard");
}
```
Furthermore, in `frontend/components/dashboard/RoleGuard.tsx` (lines 72-76):
```ts
// Handle onboarding completion (admins bypass onboarding)
if (!isAdmin && !onboardingCompleted) {
  router.push("/onboarding");
  return;
}
```
Administrators are explicitly exempt from `onboarding_completed` validation and are routed directly to `/admin/dashboard`.

### 7.2 Database `admin_profiles` Table Analysis
The database defines an `admin_profiles` table (`0001_initial_schema.sql` and `0014_admin_profile_and_avatar_storage.sql`):
```sql
CREATE TABLE public.admin_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    admin_level VARCHAR(50) NOT NULL,
    designation VARCHAR(100),
    department VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
- In the active production database, the existing admin user (`rahul.coreai@gmail.com`) was created via direct SQL seeding with `onboarding_completed: true` in `public.users` and `public.user_profiles`.
- There is currently no web interface for an admin to initialize or edit their `admin_profiles` record (`admin_level`, `designation`, `department`).

---

## 8. Role-Wise Mermaid Flowcharts

### 8.1 Student Onboarding Flow
```mermaid
flowchart TD
    A["User Signs In (Role: Student)"] --> B{"Check Account Status"}
    B -- "pending" --> C["Redirect /?auth=pending"]
    B -- "rejected / suspended" --> D["Redirect /?auth=suspended"]
    B -- "approved / active" --> E{"Check onboarding_completed"}
    E -- "true" --> F["Redirect /student/dashboard"]
    E -- "false" --> G["Render /onboarding Page"]
    
    G --> H["Step 1: Confirm Identity"]
    H --> I["Click Continue to Step 2"]
    I --> J["Step 2: Render StudentStepForm"]
    
    J --> K["Enter School Name (Debounced Search)"]
    K --> L["searchSchoolsAction() [73,377 Schools]"]
    L --> M["Proximity Scored Dropdown"]
    M --> N["Select School or Keep Custom Entry"]
    
    N --> O["Select Class (5-12) & Stream"]
    O --> P["Select State & District"]
    P --> Q["Click Submit Academic Profile"]
    
    Q --> R["saveStudentOnboardingData() Action"]
    R --> S["Upsert user_profiles (state, city)"]
    R --> T["Upsert student_profiles (school_name, school_id)"]
    R -.-> U["NOTE: Class and Stream are Dropped!"]
    
    T --> V["Trigger completeOnboarding()"]
    V --> W["Update user_profiles.onboarding_completed = true"]
    V --> X["Update users.onboarding_completed = true"]
    V --> Y["Frontend EmailService Stub (No-Op)"]
    
    Y --> Z["Step 3: Launching Dashboard Animation"]
    Z --> AA["Redirect /student/dashboard"]
```

### 8.2 Aspirant Onboarding Flow
```mermaid
flowchart TD
    A["User Signs In (Role: Aspirant)"] --> B{"Check Account Status"}
    B -- "approved / active" --> C{"Check onboarding_completed"}
    C -- "true" --> D["Redirect /aspirant/dashboard"]
    C -- "false" --> E["Render /onboarding Page"]
    
    E --> F["Step 1: Confirm Identity"]
    F --> G["Click Continue to Step 2"]
    G --> H["Step 2: Render AspirantStepForm"]
    
    H --> I["Select Target Exams (Up to 4 from 12 Pills)"]
    H --> J["Select Attempt Year (2025, 2026, 2027)"]
    H --> K["Select Preparation Level (Beginner / Inter / Adv)"]
    H --> L["Select Preparation Mode (Self / Online / Offline)"]
    H --> M["Enter City & State"]
    
    I & J & K & L & M --> N["Click Save Preferences & Continue"]
    N --> O["saveAspirantOnboardingData() Action"]
    
    O --> P["Upsert user_profiles (city, state)"]
    O --> Q["Upsert aspirant_profiles (target_year, prep_level)"]
    O -.-> R["CRITICAL BUG: targetExams & preparationMode DROPPED!"]
    O -.-> S["target_exam_id left NULL!"]
    
    Q --> T["Trigger completeOnboarding()"]
    T --> U["Update user_profiles & users (onboarding_completed = true)"]
    T --> V["Step 3: Redirect /aspirant/dashboard"]
```

### 8.3 Expert Onboarding Flow
```mermaid
flowchart TD
    A["User Signs In (Role: Expert)"] --> B{"Check Account Status"}
    B -- "approved / active" --> C{"Check onboarding_completed"}
    C -- "true" --> D["Redirect /expert/dashboard"]
    C -- "false" --> E["Render /onboarding Page"]
    
    E --> F["Step 1: Confirm Identity"]
    F --> G["Step 2: Render ExpertStepForm"]
    
    G --> H["Pre-filled Defaults (Senior Content Author, M.Sc, etc.)"]
    H --> I["User Customizes Designation, Qualification, Domain"]
    I --> J["Select Authoring Languages (English, Hindi, etc.)"]
    J --> K["Enter Bio & Portfolio URL Link"]
    
    K --> L["Click Submit Credentials & Continue"]
    L --> M["saveExpertOnboardingData() Action"]
    
    M --> N["Update user_profiles (bio)"]
    M --> O["Upsert expert_profiles: verification_status = 'pending'"]
    
    O --> P["Trigger completeOnboarding()"]
    P --> Q["Update onboarding_completed = true"]
    Q --> R["Step 3: Redirect /expert/dashboard"]
    R --> S["Dashboard Locked until Admin Verifies Credentials"]
```

### 8.4 Admin Routing & Bypass Flow
```mermaid
flowchart TD
    A["User Signs In (Role: Admin)"] --> B["Hits /onboarding URL"]
    B --> C["onboarding/page.tsx inspects user_roles"]
    C --> D{"roleCode === 'admin'"}
    D -- "Yes" --> E["Immediate 307 Redirect: /admin/dashboard"]
    D -- "No" --> F["Proceed with Onboarding Evaluation"]
    
    G["Admin Navigates to Dashboard"] --> H["RoleGuard.tsx inspects session"]
    H --> I{"isAdmin === true"}
    I -- "Yes" --> J["Bypass onboarding_completed check!"]
    J --> K["Render Admin Dashboard Client"]
```

---

## 9. Database Schema & Persistence Forensics

### 9.1 Schema Table Comparison

```
                         POSTGRESQL TABLE RELATIONSHIPS
                         
      ┌─────────────────────────────┐
      │        public.users         │
      │─────────────────────────────│
      │ id (UUID PK)                │
      │ email (VARCHAR)             │
      │ account_status (ENUM)       │◀───── Gating: 'approved' / 'active'
      │ onboarding_completed (BOOL) │◀───── Dual Redundant Column #1
      │ onboarding_step (VARCHAR)   │
      └──────────────┬──────────────┘
                     │ 1:1
                     ▼
      ┌─────────────────────────────┐
      │    public.user_profiles     │
      │─────────────────────────────│
      │ user_id (UUID FK)           │
      │ display_name (VARCHAR)      │
      │ city (VARCHAR)              │◀───── Storing District/City
      │ state (VARCHAR)             │◀───── Storing State
      │ bio (TEXT)                  │◀───── Storing Expert Bio
      │ onboarding_completed (BOOL) │◀───── Dual Redundant Column #2
      │ onboarding_step (VARCHAR)   │
      └──────┬───────┬───────┬──────┘
             │       │       │
       1:1   │       │ 1:1   │ 1:1
     ┌───────┘       │       └───────┐
     ▼               ▼               ▼
┌──────────────┐┌──────────────┐┌──────────────┐
│student_prof. ││aspirant_prof.││ expert_prof. │
│──────────────││──────────────││──────────────│
│user_id       ││user_id       ││user_id       │
│school_name   ││target_exam_id││designation   │
│school_id (FK)││target_year   ││qualification │
│board_id (FK) ││prep_level    ││specialization│
│class_id (FK) │└──────────────┘│languages(JSON)
│roll_number   │                │exp_years     │
│target_year   │                │verif_status  │
└──────────────┘                │verif_doc_url │
                                └──────────────┘
```

### 9.2 Comprehensive Column-by-Column Schema Matrix

| Database Table | Column Name | PostgreSQL Data Type | Nullable | Default | Populated in Onboarding? | Discrepancy / Observation |
|:---|:---|:---|:---|:---|:---|:---|
| `users` | `id` | `uuid` | NO | `gen_random_uuid()` | Read-only | Matches authenticated `user.id`. |
| `users` | `account_status` | `account_status_enum` | NO | `'active'` | Checked | Must be `'approved'` or `'active'` to onboard. |
| `users` | `onboarding_completed` | `boolean` | NO | `false` | **YES** | Updated by `completeOnboarding()`. |
| `users` | `onboarding_step` | `character varying(50)`| NO | `'not_started'` | **NO** | Left unchanged in `users`. |
| `user_profiles` | `user_id` | `uuid` | NO | None | Read-only | Matches `user.id`. |
| `user_profiles` | `state` | `character varying(100)`| YES | None | **YES** | Written by Student and Aspirant forms. |
| `user_profiles` | `city` | `character varying(100)`| YES | None | **YES** | Written by Student (district) & Aspirant. |
| `user_profiles` | `bio` | `text` | YES | None | **YES** | Written by Expert form. |
| `user_profiles` | `onboarding_completed` | `boolean` | NO | `false` | **YES** | Updated to `true` by `completeOnboarding()`. |
| `user_profiles` | `onboarding_step` | `character varying(50)`| NO | `'not_started'` | **YES** | Updated to `'completed'`. |
| `student_profiles`| `user_id` | `uuid` | NO | None | **YES** | Upsert conflict target. |
| `student_profiles`| `school_name` | `character varying(255)`| YES | None | **YES** | Persisted from input. |
| `student_profiles`| `school_id` | `uuid` | YES | None | **YES** | FK to `schools.id` (or `null`). |
| `student_profiles`| `board_id` | `uuid` | YES | None | **NO** | **Orphaned FK**: Always `null`. |
| `student_profiles`| `class_id` | `uuid` | YES | None | **NO** | **Orphaned FK**: Always `null`. |
| `student_profiles`| `roll_number` | `character varying(50)` | YES | None | **YES** | Persisted if provided. |
| `student_profiles`| `target_academic_year`| `character varying(50)`| YES| None | **YES** | Persisted ("2026-2027"). |
| `aspirant_profiles`| `user_id` | `uuid` | NO | None | **YES** | Upsert conflict target. |
| `aspirant_profiles`| `target_exam_id` | `uuid` | YES | None | **NO** | **Orphaned FK**: Always `null`. |
| `aspirant_profiles`| `target_year` | `integer` | YES | None | **YES** | Persisted (e.g., 2026). |
| `aspirant_profiles`| `preparation_level`| `character varying(50)`| YES | None | **YES** | Persisted (e.g., "intermediate"). |
| `expert_profiles` | `user_id` | `uuid` | NO | None | **YES** | Upsert conflict target. |
| `expert_profiles` | `designation` | `character varying(100)`| YES | None | **YES** | Persisted from input. |
| `expert_profiles` | `qualification` | `text` | YES | None | **YES** | Persisted from input. |
| `expert_profiles` | `specialization` | `text` | YES | None | **YES** | Persisted from input. |
| `expert_profiles` | `teaching_languages` | `jsonb` | YES | None | **YES** | Persisted JSON array of strings. |
| `expert_profiles` | `experience_years` | `numeric(4,1)` | YES | None | **YES** | Persisted numeric value. |
| `expert_profiles` | `verification_status`| `verification_status_enum`| NO | `'pending'` | **YES** | Hardcoded to `'pending'`. |
| `expert_profiles` | `verification_document_url`| `text` | YES | None | **YES** | Persisted URL string. |

---

## 10. API Endpoint Inventory

| Endpoint / Action | Protocol / Method | Handler Location | Authentication Required | RBAC Scope | Request Body / Parameters | Mutation Target | Status |
|:---|:---|:---|:---|:---|:---|:---|:---|
| `getOnboardingState()` | Next.js Server Action | `frontend/lib/auth/onboardingActions.ts:89` | Yes (JWT / Session) | Authenticated User | None | None (Read queries) | **ACTIVE** |
| `saveStudentOnboardingData()` | Next.js Server Action | `frontend/lib/auth/onboardingActions.ts:241`| Yes (JWT / Session) | Student Only | `StudentOnboardingData` | `user_profiles`, `student_profiles` | **ACTIVE** |
| `saveAspirantOnboardingData()`| Next.js Server Action | `frontend/lib/auth/onboardingActions.ts:318`| Yes (JWT / Session) | Aspirant Only | `AspirantOnboardingData`| `user_profiles`, `aspirant_profiles`| **ACTIVE** |
| `saveExpertOnboardingData()` | Next.js Server Action | `frontend/lib/auth/onboardingActions.ts:352`| Yes (JWT / Session) | Expert Only | `ExpertOnboardingData` | `user_profiles`, `expert_profiles` | **ACTIVE** |
| `completeOnboarding()` | Next.js Server Action | `frontend/lib/auth/onboardingActions.ts:412`| Yes (JWT / Session) | Authenticated User | None | `user_profiles`, `users` | **ACTIVE** |
| `searchSchoolsAction()` | Next.js Server Action | `frontend/lib/auth/onboardingActions.ts:493`| Yes (JWT / Session) | Authenticated User | `searchTerm: string` | None (Read from `schools`) | **ACTIVE** |
| `GET /api/auth/onboarding/state` | Express REST HTTP GET | `backend/src/controllers/auth.controller.ts:784` | Yes (`requireAuth`) | Authenticated User | None | None (Read queries) | **IDLE (BYPASSED)** |
| `POST /api/auth/onboarding/complete` | Express REST HTTP POST | `backend/src/controllers/auth.controller.ts:840` | Yes (`requireAuth`) | Authenticated User | None | `user_profiles` + Nodemailer trigger | **IDLE (BYPASSED)** |
| `GET /api/profile/schools/search` | Next.js Route Handler | `frontend/app/api/profile/schools/search/route.ts` | Yes (`createClient`) | Authenticated User | `q`, `postalCode`, `city`, `state` | None (Read from `schools`) | **ORPHANED (UNUSED)**|

---

## 11. Authentication & Session Integration Forensics

### 11.1 Token Claim Structure & Onboarding Embedding
The platform uses HS256-signed JWT access tokens (15-minute lifespan) stored in `app_access_token` and `app_session` HTTP-only cookies.
The payload structure defined in `backend/src/services/session.service.ts` embeds:
```json
{
  "sub": "1568c208-0e7d-4d7a-9987-469b3052e8af",
  "email": "student@prefix.com",
  "role": "student",
  "accountStatus": "approved",
  "onboardingCompleted": false,
  "sid": "c2b6f120-0000-0000-0000-000000000001",
  "iat": 1730520000,
  "exp": 1730520900
}
```

### 11.2 The Stale Token Trap & Redirection Race Condition
1. When a user first logs in after approval, their JWT access token is minted with `"onboardingCompleted": false`.
2. The user successfully fills out `<StudentStepForm />` and clicks finish.
3. `completeOnboarding()` executes on the server and updates PostgreSQL: `user_profiles.onboarding_completed = true`.
4. In `OnboardingWizard.tsx` (lines 86-88):
   ```ts
   setTimeout(() => {
     router.push(`/${targetRole}/dashboard`);
   }, 1200);
   ```
5. The browser initiates client navigation to `/student/dashboard`.
6. **Edge Proxy Interception (`frontend/proxy.ts` / `middleware.ts`):**
   - The proxy inspects the cookie `app_access_token`.
   - The token's signature is cryptographically valid, but its internal payload contains `"onboardingCompleted": false`.
   - The proxy's `resolveAccountAccess()` function executes:
     ```ts
     if (!onboardingCompleted) {
       if (pathname !== "/onboarding") {
         return { action: "REDIRECT", destination: "/onboarding" };
       }
       return { action: "ALLOW" };
     }
     ```
   - **The proxy redirects the user back to `/onboarding`!**
7. **Client Component Interception (`RoleGuard.tsx`):**
   - Even if the proxy allows the request through, `RoleGuard.tsx` mounts and checks `useAuth().onboardingCompleted`.
   - Because `refreshSession()` was never called in `OnboardingWizard.tsx`, React state holds `onboardingCompleted: false`.
   - `RoleGuard.tsx` triggers `router.push('/onboarding')`.
8. **Result:** The user is trapped in an infinite onboarding redirect loop until the 15-minute access token expires and triggers a refresh rotation.

---

## 12. Sample, Demo, Placeholder & Hardcoded Data Inventory

An exhaustive search was conducted to identify all hardcoded, placeholder, and mock data across the onboarding codebase:

### 12.1 Student Form (`StudentStepForm.tsx`)
1. **Hardcoded Class List (Lines 14-23):**
   ```ts
   const CLASS_OPTIONS = [
     "Class 5", "Class 6", "Class 7", "Class 8",
     "Class 9", "Class 10", "Class 11", "Class 12"
   ];
   ```
   *Discrepancy:* Disconnected from `public.classes` table, which only contains Class 10, Class 11, and Class 12.
2. **Hardcoded Stream List (Lines 25-30):**
   ```ts
   const STREAM_OPTIONS = [
     "Science (PCM / PCB)",
     "Commerce",
     "Arts / Humanities",
     "General / Not Applicable"
   ];
   ```
   *Discrepancy:* Not stored in database schema.
3. **Hardcoded Academic Years (Lines 177-195):**
   Hardcoded radio options: `"2026-2027"` and `"2027-2028"`.
4. **Hardcoded Indian States (Lines 32-69):**
   Static 36-item string array.

### 12.2 Aspirant Form (`AspirantStepForm.tsx`)
1. **Hardcoded Exam List (Lines 14-27):**
   ```ts
   const POPULAR_EXAMS = [
     "UPSC CSE", "SSC CGL", "IBPS PO", "SBI PO", "RRB NTPC",
     "NDA", "CDS", "AFCAT", "State PSC (WBCS)", "GATE", "CAT", "CLAT"
   ];
   ```
   *Discrepancy:* Completely disconnected from `public.exams` database table (which contains JEE Main, NEET, UPSC).
2. **Hardcoded Preparation Levels & Modes (Lines 29-41):**
   Static arrays for `PREP_LEVELS` and `PREP_MODES`.
3. **Hardcoded Attempt Years (Lines 163-178):**
   Hardcoded buttons for `[2025, 2026, 2027]`.

### 12.3 Expert Form (`ExpertStepForm.tsx`)
1. **Hardcoded Default Input State (Lines 30-37):**
   ```ts
   const [designation, setDesignation] = useState(initialData?.designation || "Senior Content Author");
   const [qualification, setQualification] = useState(initialData?.qualification || "M.Sc Physics / B.Tech");
   const [specialization, setSpecialization] = useState(initialData?.specialization || SPECIALIZATIONS[0]);
   const [experienceYears, setExperienceYears] = useState<number>(initialData?.experienceYears || 5);
   const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
     initialData?.teachingLanguages?.length ? initialData.teachingLanguages : ["English", "Hindi"]
   );
   ```
   *Discrepancy:* Pre-populates fake/demo credentials. If a user clicks submit without editing, dummy credentials are written to the database.
2. **Hardcoded Specializations List (Lines 14-25):**
   10 static strings disconnected from `public.subjects`.

### 12.4 Frontend Mock Email Service (`frontend/lib/services/email.service.ts`)
Lines 64-71:
```ts
static async sendOnboardingCompleteEmail(
  userId: string,
  email: string,
  role: "student" | "aspirant" | "expert",
  schoolName?: string | null
): Promise<boolean> {
  return true; // DUMMY STUB: Returns true without sending any email!
}
```

---

## 13. Database Seed & Script Inventory

### 13.1 Production Database Examination Questions & Mocks
A read-only audit of question and mock test tables confirmed:
- `public.questions`: **10 rows total**.
  - 4 legacy sample questions (`90000000-0000-0000-0000-000000000001` through `0004`).
  - 6 integration test questions (`QSE-SEED-*`).
- `public.mocks`: **3 rows total** ("Class 10 Algebra Final Mock", "UPSC CSE Prelims CSAT Mock", "IDOR Tampered Title").
- `public.test_sessions` & `public.test_results`: **0 rows (Completely Clean)**.

### 13.2 Taxonomy Table Seeds
- `public.boards`: **3 active rows** (CBSE, ICSE, WBBSE).
- `public.classes`: **3 active rows** (Class 10, Class 11, Class 12).
- `public.exams`: **3 active rows** (JEE Main, NEET, UPSC).
- `public.schools`: **73,377 active recognized school records**.

---

## 14. Validation & Error Handling Forensics

1. **Absence of Zod Schema Validation:**
   Neither `saveStudentOnboardingData`, `saveAspirantOnboardingData`, nor `saveExpertOnboardingData` validates incoming data using Zod or equivalent validation libraries.
2. **Type Coercion & Trimming Gaps:**
   - In `saveStudentOnboardingData`: `schoolName` is trimmed, but `targetAcademicYear` and `rollNumber` have no length or format validation.
   - In `saveAspirantOnboardingData`: `targetYear` is accepted directly without range boundaries (e.g., negative years or years beyond 2040 are accepted).
   - In `saveExpertOnboardingData`: `experienceYears` accepts negative numbers if sent directly via Server Action payload.
3. **No Input Sanitization on Text Fields:**
   Fields like `bio`, `qualification`, and `designation` are saved directly to PostgreSQL without HTML stripping or length enforcement, creating potential stored XSS vulnerabilities if rendered unsafely.

---

## 15. Onboarding Completion Logic Forensics

### 15.1 Step 3 Execution Sequence
When the user finishes their role form in Step 2:
1. `completeOnboarding()` Server Action is invoked.
2. Evaluates `verifyApprovedAccount(user.id)`. If status is `'pending'`, rejects execution.
3. Executes database update:
   ```ts
   await adminSupabase.from("user_profiles").update({
     onboarding_completed: true,
     onboarding_step: "completed",
     updated_at: new Date().toISOString(),
   }).eq("user_id", user.id);
   
   await adminSupabase.from("users").update({
     onboarding_completed: true,
   }).eq("id", user.id);
   ```
4. Invokes frontend `EmailService.sendOnboardingCompleteEmail()` (returns `true` without sending).
5. Wizard state updates `step = 3`.
6. UI renders celebratory screen with spinning loader.
7. `setTimeout` calls `router.push('/' + targetRole + '/dashboard')`.

---

## 16. Security, RBAC & Edge Case Audit

### 16.1 Account Status Gating Security
- **Enforcement:** Both `onboarding/page.tsx` and `onboardingActions.ts` verify that `users.account_status` is `'approved'` or `'active'`.
- **Pending Protection:** Users with `account_status: 'pending'` cannot submit onboarding data or complete setup; they are redirected to `/?auth=pending`.
- **Verdict:** **SECURE & WELL-ENFORCED**.

### 16.2 Cross-User Mutation & IDOR Prevention
- In all server actions (`saveStudentOnboardingData`, `saveAspirantOnboardingData`, `saveExpertOnboardingData`, `completeOnboarding`), the target `user_id` is extracted strictly from `getAuthenticatedUser()`.
- Users cannot supply an arbitrary `userId` to mutate other profiles.
- **Verdict:** **SECURE AGAINST IDOR**.

### 16.3 Role Spoofing & Privilege Escalation
- In `OnboardingWizard.tsx`, the active role is retrieved authoritatively from `user_roles` via `getOnboardingState()`.
- An aspirant cannot submit expert onboarding credentials to gain expert authoring privileges because their primary role in `user_roles` remains `aspirant`.
- **Verdict:** **SECURE AGAINST ROLE SPOOFING**.

### 16.4 Architectural Boundary Violation (PostgREST Service-Role Exposure)
- `frontend/lib/auth/onboardingActions.ts` imports `createAdminClient()`, which uses the `SUPABASE_SECRET_KEY` (service role).
- This grants full admin bypass privileges to Server Actions running on Next.js, bypassing all PostgreSQL Row-Level Security (RLS) policies.
- **Verdict:** **HIGH ARCHITECTURAL RISK**. All profile mutations should flow through the Express backend.

---

## 17. Bugs and Technical Risks (with Severity Rankings)

| Issue ID | Severity | Category | Summary Description | Impact | Root Cause File & Line |
|:---|:---|:---|:---|:---|:---|
| **BUG-01** | **CRITICAL** | Data Loss | Aspirant `targetExams` and `preparationMode` dropped | Aspirants have no saved exams or study modes; `target_exam_id` remains `NULL`. | `frontend/lib/auth/onboardingActions.ts:318` |
| **BUG-02** | **CRITICAL** | Data Loss | Student `className` and `stream` dropped | Students have no saved class or stream; `class_id` and `board_id` remain `NULL`. | `frontend/lib/auth/onboardingActions.ts:241` |
| **BUG-03** | **CRITICAL** | Session / Auth | Stale JWT Token after onboarding completion | User gets trapped in an onboarding redirect loop because the JWT token still claims `onboardingCompleted: false`. | `frontend/components/onboarding/OnboardingWizard.tsx:76` & `frontend/lib/supabase/middleware.ts:80` |
| **BUG-04** | **HIGH** | Architecture | PostgREST Service Client used instead of Express Backend | Violates "Supabase = PostgreSQL DB Only" rule. Bypasses Express validations and audit logging. | `frontend/lib/auth/onboardingActions.ts:3` |
| **BUG-05** | **HIGH** | Notifications | Frontend `EmailService` stub shadows real backend Nodemailer | Onboarding completion emails are never sent to students, aspirants, or experts. | `frontend/lib/services/email.service.ts:64` |
| **BUG-06** | **HIGH** | Schema / Data | Taxonomy Disconnect: Hardcoded options vs Database tables | DB has `boards`, `classes`, and `exams` tables, but UI uses static arrays that don't match DB foreign keys. | `StudentStepForm.tsx:14` & `AspirantStepForm.tsx:14` |
| **BUG-07** | **HIGH** | Database | Dual Redundant `onboarding_completed` tracking | Dual tracking in both `users` and `user_profiles` creates potential state drift and desynchronization. | `users.onboarding_completed` vs `user_profiles.onboarding_completed` |
| **BUG-08** | **MEDIUM** | UX / Data Integrity | Expert form pre-populates hardcoded dummy credentials | Experts can accidentally submit fake qualifications ("Senior Content Author", "M.Sc Physics") without typing. | `frontend/components/onboarding/ExpertStepForm.tsx:30` |
| **BUG-09** | **MEDIUM** | Codebase Hygiene | Duplicate & orphaned route handlers and services | Dead school search route handler and duplicate school services increase maintenance overhead. | `frontend/app/api/profile/schools/search/route.ts` & `frontend/lib/services/school.service.ts` |
| **BUG-10** | **MEDIUM** | Security / Validation | Missing Zod schema validation on onboarding payloads | Raw strings accepted without format checks, length limits, or XSS sanitization. | `frontend/lib/auth/onboardingActions.ts` |

---

## 18. Unused or Duplicate Files

1. **`frontend/app/api/profile/schools/search/route.ts`:**
   - 149 lines of code.
   - Fully functional standalone school search endpoint that is completely unused because `<SchoolSearchInput />` calls `searchSchoolsAction` directly.
2. **`frontend/lib/services/school.service.ts`:**
   - 304 lines of code.
   - Direct duplicate of `backend/src/services/school.service.ts`, but rewritten using Supabase PostgREST client instead of the backend service.
3. **`backend/src/routes/auth.routes.ts` (`/onboarding/state` & `/onboarding/complete`):**
   - Endpoints defined in Express and implemented in `AuthController`, but never invoked by the frontend onboarding UI.
4. **`frontend/lib/services/email.service.ts`:**
   - 72 lines of dead stubs returning `true`. Should be replaced by calls to the backend notification system.

---

## 19. Recommended Cleanup Plan

### Phase 1: Dead Code Removal & Consolidation
- Delete orphaned route handler `frontend/app/api/profile/schools/search/route.ts`.
- Delete duplicate frontend service `frontend/lib/services/school.service.ts` and route school queries through the Express backend API.
- Eliminate dead stub methods in `frontend/lib/services/email.service.ts`.

### Phase 2: Form Cleanliness & UX Corrections
- In `ExpertStepForm.tsx`, remove all dummy default strings (`"Senior Content Author"`, `"M.Sc Physics / B.Tech"`, 5 years experience, `["English", "Hindi"]`). Initialize all fields to empty strings / empty arrays with helpful placeholders.
- Add board selection to `StudentStepForm.tsx` so students can select their examination board (CBSE, ICSE, WBBSE).

### Phase 3: Schema Cleanup & Single Source of Truth
- Standardize on `user_profiles.onboarding_completed` as the sole canonical onboarding column in PostgreSQL. Deprecate `users.onboarding_completed` via migration or ensure database triggers synchronize them automatically.

---

## 20. Recommended Future Implementation Plan

When the Onboarding Development Phase is authorized, the implementation should follow this 5-stage roadmap:

### Stage 1: Database Schema Modernization
1. **Aspirant Multi-Exam Support:**
   - Either add `target_exams JSONB` to `aspirant_profiles`, or create a join table:
     ```sql
     CREATE TABLE public.aspirant_target_exams (
       id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
       user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
       exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
       created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
       UNIQUE(user_id, exam_id)
     );
     ```
   - Add `preparation_mode VARCHAR(50)` to `aspirant_profiles`.
2. **Student Class & Stream Alignment:**
   - Add `stream VARCHAR(100)` to `student_profiles`.
   - Seed `public.classes` with Classes 5 through 9 to support all school grades, or add a fallback string column.

### Stage 2: Express Backend Onboarding Route Implementation
- Implement dedicated, authenticated Express routes under `backend/src/routes/auth.routes.ts`:
  - `PUT /api/auth/onboarding/student` -> `AuthController.saveStudentOnboarding`
  - `PUT /api/auth/onboarding/aspirant` -> `AuthController.saveAspirantOnboarding`
  - `PUT /api/auth/onboarding/expert` -> `AuthController.saveExpertOnboarding`
  - `POST /api/auth/onboarding/complete` -> `AuthController.completeOnboarding`
- Ensure all mutations execute via the backend `pg.Pool` connection, fully eliminating PostgREST clients from the onboarding flow.

### Stage 3: Dynamic Taxonomy Fetching
- Create a public/authenticated taxonomy endpoint in Express (`GET /api/taxonomy/onboarding-options`) returning:
  - Active `boards` from `public.boards`
  - Active `classes` from `public.classes`
  - Active `exams` from `public.exams`
  - Active `subjects` from `public.subjects`
- Replace hardcoded arrays in `StudentStepForm.tsx`, `AspirantStepForm.tsx`, and `ExpertStepForm.tsx` with dynamic options fetched from this endpoint.

### Stage 4: Token Re-Issuance & Session Synchronization
- When `POST /api/auth/onboarding/complete` succeeds on the backend, immediately generate and set a **fresh JWT access token** (with `"onboardingCompleted": true`) in the `app_access_token` and `app_session` cookies.
- In `OnboardingWizard.tsx`, call `await refreshSession()` on `AuthProvider` before calling `router.push('/' + targetRole + '/dashboard')`. This eliminates the stale token trap and prevents redirect loops.

### Stage 5: Real Transactional Email Dispatch
- Wire `completeOnboarding()` directly to `EmailService.sendOnboardingCompleteEmail()` in the backend.
- Ensure welcome emails are dispatched via Gmail SMTP with the user's role-specific dashboard link and school details.

---

**Report Certification:**  
*This forensic audit is complete and accurate as of November 2026. No application source code was modified during this audit. Implementation should begin only after user review and approval of the recommended implementation plan.*

