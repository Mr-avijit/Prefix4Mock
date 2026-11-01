# ChatGPT Context Prompt: Prefix4Mock-New Project Status

Use the following detailed description to initialize your context when working with ChatGPT. Copy and paste everything below this line to ChatGPT to explain exactly what has been done in the project so far.

---

## PROJECT CONTEXT & CURRENT STATUS: Prefix4Mock-New

Hello ChatGPT! I am working on a Next.js (App Router) + Supabase application called **Prefix4Mock-New**. It is a modern, high-performance mock test platform for students, aspirants, and subject matter experts. Below is the exact state of the project, including the tech stack, directory structure, files implemented, server actions, database schema, and active migrations. 

Please read and understand this structure so you can help me build the next features.

---

### 1. Technology Stack
* **Framework**: Next.js 16.3.0 (App Router, Turbopack)
* **Frontend**: React 19.2.8 + TypeScript 5
* **Database & Auth**: Supabase (PostgreSQL + RLS + Server Client Integration)
* **Styling**: Tailwind CSS v4 + PostCSS
* **Component Primitives**: shadcn/ui (Radix) + Custom components
* **Icons**: `@animateicons/react` (for micro-animated buttons) & Lucide Icons
* **Toasts**: `react-hot-toast` (inside layout wrapper)

---

### 2. File & Directory Structure
Here is the active directory structure of `/Prefix4Mock-New`:

```text
├── app/
│   ├── api/                    # Next.js Server API Routes
│   │   ├── health/             # Health check endpoints
│   │   ├── onboarding/         # Onboarding helper endpoints
│   │   ├── profile/            # Profile endpoints
│   │   └── schools/            # Dynamic school listing
│   ├── auth/                   # Redirect routes and status pages
│   │   ├── callback/           # OAuth redirect handlers
│   │   ├── pending/            # Page showing "Registration Pending Approval"
│   │   ├── rejected/           # Page showing "Registration Rejected"
│   │   └── suspended/          # Page showing "Account Suspended"
│   ├── dev/
│   │   └── supabase-test/      # Supabase connection & validation page
│   ├── onboarding/
│   │   └── page.tsx            # First-login Role-based Onboarding Wizard page
│   ├── globals.css             # Main Tailwind styling + theme definitions
│   ├── layout.tsx              # Root HTML wrapper with Auth, Toast & Loader providers
│   └── page.tsx                # Public Landing Page with interactive sections
├── components/
│   ├── landing/                # Public Landing Page components
│   │   ├── AuthModal.tsx       # 97KB Modal for Login, Signup, OTP Verification & Choice
│   │   ├── ExamExplorer.tsx    # Target goal/exam picker UI
│   │   ├── ExpertShowcase.tsx  # Teacher/creator profile grid
│   │   ├── FAQ.tsx             # Interactive FAQ Accordions
│   │   ├── Features.tsx        # Features grid
│   │   ├── FinalCTA.tsx        # Bottom CTA to trigger auth modal
│   │   ├── Footer.tsx          # Public Footer
│   │   ├── Hero.tsx            # Main Hero section
│   │   ├── HowItWorks.tsx      # Core workflows animation
│   │   ├── LiveMocks.tsx       # Live mock schedule listing
│   │   ├── Navbar.tsx          # Dynamic dark-mode toggle, logo, and trigger auth modal
│   │   ├── Pricing.tsx         # Pricing plans selection
│   │   └── Testimonials.tsx    # Customer reviews slider
│   ├── onboarding/             # Onboarding specific wizard steps
│   │   ├── OnboardingWizard.tsx# Multistep wizard container
│   │   ├── StudentStepForm.tsx # Form for Student role (class 5 to 12 only)
│   │   ├── AspirantStepForm.tsx# Form for Aspirant role (target exams, prep level)
│   │   └── ExpertStepForm.tsx  # Form for Expert role (docs, qualification)
│   ├── shared/                 # Shared wrappers & components
│   │   ├── AuthProvider.tsx    # React AuthContext syncing Supabase Auth session
│   │   ├── ToastProvider.tsx   # Hot Toast UI configuration
│   │   ├── GlobalLoader.tsx    # Loading bar/spinner for page transitions
│   │   └── BackToTop.tsx       # Floating scroll helper button
│   └── ui/                     # Primtive form/button inputs
│       ├── button.tsx          # Custom themed buttons
│       ├── pearl-button.tsx    # Customized gradient button
│       ├── premium-input.tsx   # Input fields with active transition states
│       ├── school-search-input.tsx # Input component with search filter for schools
│       └── interfaces-input-otp.tsx # Input OTP layout
├── lib/
│   ├── auth/                   # Authentication logic & Server Actions
│   │   ├── actions.ts          # Email/Phone OTP generation, Signup profile upserting, Signout
│   │   └── onboardingActions.ts# Onboarding profile saver, validation (Strict Class 5-12)
│   ├── supabase/               # Supabase SSR clients
│   │   ├── client.ts           # Browser-safe client
│   │   ├── server.ts           # Next.js Server Components client
│   │   └── middleware.ts       # Auth session refresher in middleware
│   └── utils/                  # Tailwind CSS merge and utility functions
├── supabase/
│   ├── migrations/             # SQL Migrations for database schema
│   │   ├── 0001_initial_schema.sql
│   │   ├── 0002_indexes_and_constraints.sql
│   │   ├── 0003_rls_policies.sql
│   │   ├── 0004_seed_data.sql
│   │   ├── 0005_security_hardening.sql
│   │   └── 0006_auth_account_lifecycle.sql
│   └── scripts/                # Database audit, migrations, type generators
│       ├── audit_database.js
│       ├── generate_types.js
│       ├── run_migrations.js
│       └── verify_schema.js
```

---

### 3. Database Schema Overview
The database uses **PostgreSQL (via Supabase)** with 6 active migrations:
* **0001_initial_schema**: Defines relational models for identity, profiles, taxonomy, questions, mocks, test sessions, and entitlements:
  * **Core Users & Roles**: `users` (references `auth.users`), `roles` (student, aspirant, expert, admin), `user_roles` (maps roles to users).
  * **Role-Specific Profiles**: `user_profiles` (common metadata), `student_profiles`, `aspirant_profiles`, `expert_profiles`, `admin_profiles`.
  * **Taxonomy & Metadata**: `boards`, `classes`, `subjects`, `exams`, `exam_categories`, `topics`, `languages`, `difficulties`.
  * **Question Banks**: `questions` (supports types: single, multi, true_false, image, passage, mixed), `question_options`, `question_media`, and junction tables: `question_subjects`, `question_topics`, `question_exams`.
  * **Mock Engine**: `mocks` (mock tests metadata), `mock_questions` (joins questions to mock test with order and weight overrides), `mock_schedules` (timing, duration, and maximum registration thresholds), `mock_audiences`.
  * **Attempts & Scoring**: `test_sessions` (tracks user exam progress: created, active, paused, submitted, expired), `test_answers` (stores selections, marks, response speed), `test_results` (aggregates accuracy, scores, rank).
  * **E-Commerce & Subscriptions**: `subscription_plans`, `user_subscriptions`, `payments` (immutable history), `coupons`, `coupon_usages`.
* **0002_indexes_and_constraints**: Creates performance B-tree indexes for all FK queries and lookup tables.
* **0003_rls_policies**: Configures RLS policies across the tables. Features security functions like `is_admin()` and `is_expert()` using `SECURITY DEFINER` constraints.
* **0004_seed_data**: Seeds basic taxonomy constraints: roles (`student`, `aspirant`, `expert`, `admin`), difficulties (`easy`, `medium`, `hard`), and languages (`en`, `bn`, `hi`).
* **0005_security_hardening**: Restricts updates on payment and coupon logs to INSERT-only, hardening SQL helper search paths to secure search scopes.
* **0006_auth_account_lifecycle**: Alters trigger `handle_new_user()` so that every auth user registration automatically populates public schema `users` (initializing account status as `pending` to allow admin verification) and provisions a matching `user_profiles` row.

---

### 4. Core Features Implemented So Far

#### A. Authentication & Sign Up Flow
1. **Interactive AuthModal (`components/landing/AuthModal.tsx`)**:
   - Opens as a modal via navbar triggers.
   - Allows users to enter an Email or Phone number to request OTP.
   - Initiates Server Action `sendEmailOtp(email)` or `sendPhoneOtp(phone)` calling Supabase OTP triggers.
   - Verifies OTP via `verifyEmailOtp` / `verifyPhoneOtp`.
   - On verification, redirects to register profile if first-time, or dashboards if already set up.
   - During account creation, user picks a role: **Student**, **Aspirant**, or **Expert**. They must accept the legal policies (Terms, Privacy, and Refund Policies).
   - Server Action `upsertUserProfile` handles the profile provisioning, splits first/last name, maps user roles, creates the specific profile entries, sets auth metadata, and flags account status as `pending`.

#### B. First-Login Onboarding Wizard (`app/onboarding/page.tsx` & `components/onboarding/`)
- A protected route checking for user session and status.
- Renders `OnboardingWizard` which handles role-specific wizards:
  - **Student**: Requires school selection, class selection (validated to be between Classes 5 to 12 only), state, district, roll number.
  - **Aspirant**: Requires selecting target competitive exams, exam year, and preparation level.
  - **Expert**: Requires designating qualification, teaching language tags, years of experience, a bio, and document proof URL.
- On wizard completion, calls `completeOnboarding()` server action which modifies auth metadata `onboarding_completed = true` and updates `user_profiles` status.

#### C. Database Migration Tools (`supabase/scripts/`)
- Utilities to automate DB management:
  - `run_migrations.js`: Runs SQL schema updates directly.
  - `verify_schema.js`: Verifies relational constraints and tables.
  - `generate_types.js`: Syncs PostgreSQL structures to TypeScript declarations.

---

### 5. Next Milestones & Feature Implementation

Now that the core Landing page, Auth OTP flow, Onboarding wizards, and Supabase Schema migrations are fully integrated, we need to build:
1. **Role-Based Routing Middleware**: Direct users who are logged in to their respective dashboards based on their role (`student`, `aspirant`, `expert`, `admin`).
2. **Dashboard Layout Shells**:
   - **Student Dashboard** (/student): Performance charts, recent practice tests, school batch details.
   - **Aspirant Dashboard** (/aspirant): Mock calendar, weak area analytics, premium plan purchase.
   - **Expert Dashboard** (/expert): Question Builder UI, Mock Scheduler tool.
   - **Admin Dashboard** (/admin): User approval panel (to approve `pending` signups), Taxonomy manager.
3. **Exam Runner UI**: The interactive mock exam player layout with a countdown timer, question switcher drawer, marked-for-review toggles, and direct answers save mechanism.

Please use this database design and folder hierarchy as context for any component creation, code modification, or schema updates.
