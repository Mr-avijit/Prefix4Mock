# Prefix4Mock-New — Full Repository Audit, Backend Architecture & Gmail SMTP Integration Report

**Document Version:** 1.0.0  
**Audit Date:** October 28, 2026  
**Target Repository:** `Prefix4Mock-New` (under `/Users/apple/Desktop/Prefix4Mock/Prefix4Mock-New`)  
**Audit Scope:** Full repository code audit, database schema & 34 migrations, API route & Server Action inventory, authentication lifecycle, email infrastructure, environment variables & secrets hygiene, and architectural proposals.

---

## EXECUTIVE SUMMARY

A forensic, deep-dive audit of the `Prefix4Mock-New` repository was conducted to inspect the underlying architecture, database structures, existing backend capabilities, email dispatch workflows, and security posture.

### Key Discoveries:
1. **Dedicated Backend Server Status:** There is currently **no standalone, dedicated backend server** (e.g. NestJS, Express, or Fastify). Instead, the application is built on **Next.js 16.4.3 (App Router)** with React 19.2.8. The Next.js server runtime acts as a complete, full-fledged backend comprising:
   - **66 Next.js Route Handlers** (`app/api/*`)
   - **8 major Server Action modules** (`lib/actions/*`, `lib/auth/*`)
   - **8 enterprise Service classes** (`lib/services/*`)
   - **Next.js 16 Edge / Server Proxy Middleware** (`proxy.ts` routing to `lib/supabase/middleware.ts`)
2. **Database Engine:** The database is **Supabase PostgreSQL** hosted on Supabase Cloud. It is managed through **34 comprehensive SQL migrations** (`supabase/migrations/0001_initial_schema.sql` to `0034_open_mock_wizard_and_test_hub.sql`), containing **74 relational tables**, 19 custom PostgreSQL enum types, row-level locking stored procedures (`pg_advisory_xact_lock`), and automated `pg_cron` jobs.
3. **Application Email Architecture:** The codebase **already contains an application-level Nodemailer integration** (`lib/services/email.service.ts`) with 9 responsive HTML email templates (`lib/email/templates/*`).
   - Crucially, the authentication signup/login OTP flow is **already decoupled from Supabase's default email delivery**: Next.js generates OTP tokens using the Supabase GoTrue Admin API (`adminClient.auth.admin.generateLink`) without letting GoTrue email it, and then dispatches the OTP directly through Nodemailer!
   - However, the service currently listens for `SMTP_*` variable names and lacks standard Gmail SMTP configuration, input validation, and `.env.example` documentation.
4. **Critical Security Finding:** Hardcoded Supabase project URLs and **full Supabase Service-Role JWT keys** were found committed in test scripts under `Prefix4Mock-New/scratch/*.js` (committed in commit `034bec1`). **Immediate credential rotation is required.**

---

## 1. CURRENT ARCHITECTURE & COMPONENT MAP

```
+-----------------------------------------------------------------------------------+
|                                 CLIENT BROWSERS                                   |
|   Student Portal   |   Aspirant Portal   |   Expert Portal   |   Admin Portal     |
|   (React 19, Tailwind CSS v4, Framer Motion, Radix UI, Lucide, ApexCharts)        |
+-----------------------------------------------------------------------------------+
                                  |
                                  | HTTPS / Cookies / Bearer
                                  v
+-----------------------------------------------------------------------------------+
|                        NEXT.JS 16.4.3 FULL-STACK RUNTIME                          |
|                                                                                   |
|  [proxy.ts / middleware.ts]                                                       |
|   └── 9-Point Account Lifecycle & Onboarding Access Decision Matrix               |
|                                                                                   |
|  [Server Actions (lib/actions/*, lib/auth/*)]                                     |
|   ├── auth/actions.ts (OTP send/verify, draft persistence, platform accounts)      |
|   ├── auth/onboardingActions.ts (role-specific onboarding & school search)        |
|   ├── actions/users.ts (CRUD, moderation, suspension, approval)                   |
|   ├── actions/question.ts (question bank, bulk entry, taxonomy)                   |
|   ├── actions/rankings.ts (leaderboards, analytics, performance)                  |
|   ├── actions/announcements.ts (universal enterprise announcements)               |
|   ├── actions/support.ts (knowledge base, ticketing system)                       |
|   └── actions/adminDashboard.ts (KPIs, revenue aggregation, system reports)       |
|                                                                                   |
|  [API Route Handlers (app/api/* - 66 Routes)]                                     |
|   ├── /api/student/* (exam execution, heartbeat, answer autosave, submit, history) |
|   ├── /api/admin/* (mock control room, approval, content, subscriptions, coupons) |
|   ├── /api/expert/* (mock creation, review submission, qbank)                     |
|   ├── /api/subscription/* (checkout, Razorpay order, proration, verify-payment)   |
|   ├── /api/webhooks/razorpay (HMAC-SHA256 signature verification, idempotency)    |
|   ├── /api/cron/subscription-expiry (fail-closed token-authenticated cron trigger)|
|   └── /api/profile/* (sessions, avatars, school search)                           |
|                                                                                   |
|  [Core Domain Services (lib/services/*)]                                          |
|   ├── EmailService (Nodemailer SMTP, template rendering, deduplication log)       |
|   ├── SubscriptionService (Razorpay sync, invoice generation, webhooks)           |
|   ├── MockService (Live & Open mock life cycle, validation, question sets)        |
|   ├── CouponService (Proration, limits, atomic stored procedure callers)           |
|   ├── SchoolService (UDISE data lookup, geospatial scoring)                       |
|   └── NotificationService (In-app + email notification triggers)                  |
+-----------------------------------------------------------------------------------+
             |                                              |
             | HTTPS (PostgREST / Auth / Storage)           | SMTP STARTTLS (Port 587)
             v                                              v
+-----------------------------------------+   +-------------------------------------+
|        SUPABASE MANAGED CLOUD           |   |             GMAIL SMTP              |
|                                         |   |          (smtp.gmail.com)           |
|  - GoTrue Auth (Admin Token Generation) |   |                                     |
|  - PostgreSQL Database (34 Migrations)  |   |  - Transactional Emails             |
|    * 74 Relational Tables               |   |  - Registration OTPs                |
|    * Row Level Security (RLS)           |   |  - Account Approval/Suspension      |
|    * Atomic Stored Procedures           |   |  - Onboarding Welcome               |
|    * pg_cron Scheduled Tasks            |   |  - Subscription Invoices & Alerts   |
|  - Storage: S3 Bucket ('avatars')       |   +-------------------------------------+
+-----------------------------------------+
```

### Operation Execution Classification

| Layer | Operations Executing | Security / Context |
|---|---|---|
| **Browser (Client)** | Form inputs, exam timer display, UI transitions, local state caching, chart rendering | Public client context, sanitized Supabase client (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) with RLS enforcement. |
| **Next.js Proxy** | Route protection, session token refresh on every request, 9-point access decision matrix | Edge / Node.js runtime, inspects user session before rendering protected routes. |
| **Next.js Server Actions** | Auth OTP requests, registration draft storage, platform account creation, user status mutations, ticket management | Server-only runtime (`"use server"`), has access to `createAdminClient()` and `EmailService`. |
| **Next.js Route Handlers** | Exam submission, answer saving, score calculation, Razorpay webhook validation, proration calculation, invoice PDF generation | Server-only runtime, validates sessions and headers, uses transaction-safe service methods. |
| **Supabase PostgreSQL** | Data persistence, foreign keys, cascade deletes, RLS policies, atomic rate limit locking (`pg_advisory_xact_lock`), coupon redemption (`redeem_coupon_atomic`), daily expiry (`process_subscription_expiry`) | Database engine level. |
| **Supabase Auth (GoTrue)** | Passwordless email OTP generation (`generateLink`), session cookie generation, OAuth integration | Cloud Auth microservice. |
| **Gmail SMTP** | Transports all application-generated transactional and notification emails | Secure STARTTLS to `smtp.gmail.com:587`. |

---

## 2. COMPLETE DATABASE & MIGRATION AUDIT

The database contains 34 chronological SQL migration files located at `Prefix4Mock-New/supabase/migrations/`.

### Migration Inventory

| # | Migration File | Primary DDL Objects & Changes |
|---|---|---|
| `0001` | `0001_initial_schema.sql` | **62 Core Tables & 19 Enums**: Sets up `users`, `roles`, `user_roles`, `permissions`, `user_profiles`, `student_profiles`, `aspirant_profiles`, `expert_profiles`, `admin_profiles`, taxonomy tables (`boards`, `classes`, `subjects`, `exams`, `topics`), `questions`, `question_options`, `question_media`, `mocks`, `mock_questions`, `mock_schedules`, `test_sessions`, `test_answers`, `test_results`, `leaderboard_entries`, `notifications`, `schools`, `subscription_plans`, `user_subscriptions`, `payments`, `coupons`, `audit_logs`, `system_settings`, `background_jobs`. Attaches `update_updated_at_column()` triggers. |
| `0002` | `0002_indexes_and_constraints.sql` | B-Tree performance indexes across foreign keys, composite indexes for test sessions, unique constraints on codes and slugs. |
| `0003` | `0003_rls_policies.sql` | Row Level Security (RLS) enabled on all 62 tables. Helper functions `public.is_admin()`, `public.has_role()`, `public.has_permission()`. User-scoped ownership policies and admin bypass policies. |
| `0004` | `0004_seed_data.sql` | Seeds foundational roles (`admin`, `expert`, `student`, `aspirant`), difficulties, languages, and initial system settings. |
| `0005` | `0005_security_hardening.sql` | Hardens functions with `SET search_path = public, pg_catalog` to prevent search_path hijacking vulnerabilities. |
| `0006` | `0006_auth_account_lifecycle.sql` | Extends `account_status_enum` with `'approved'` and `'rejected'`. Adds `onboarding_completed` and `onboarding_step` to `user_profiles`. Updates `handle_new_user()` to default to `'pending'`. |
| `0007` | `0007_registration_drafts.sql` | Creates `registration_drafts` table with RLS. Modifies `handle_new_user()` to **defer user creation** until explicit submission. Introduces atomic stored procedure `create_platform_account()`. |
| `0008` | `0008_auth_otp_audit.sql` | Creates `auth_otp_audit` table with strict RLS (admin-only read, server-side admin write) to track OTP request counts, attempts, IP hashes, and user agent hashes. |
| `0009` | `0009_auth_user_helpers.sql` | Adds `get_auth_user_id_by_email()` SECURITY DEFINER helper function. |
| `0010` | `0010_atomic_rate_limits.sql` | Implements race-condition-safe atomic rate limits with PostgreSQL transaction advisory locks (`pg_advisory_xact_lock`): `check_and_log_otp_send()`, `check_and_log_otp_verify()`, `consume_otp_request()`. |
| `0011` | `0011_announcements_enterprise_schema.sql` | Upgrades announcements architecture: adds `priority`, read tracking, target audience arrays, role restrictions, and announcement analytics. |
| `0012` | `0012_live_mock_ecosystem.sql` | Adds live mock test ecosystem: `mock_rules_and_security`, `mock_registrations`, rejection categories/notes, scheduled exam time windows, proctoring options. |
| `0013` | `0013_help_and_support_ecosystem.sql` | Creates `help_categories`, `help_articles`, `help_faqs`, `support_tickets`, `ticket_messages`, `ticket_attachments` with RLS. |
| `0014` | `0014_admin_profile_and_avatar_storage.sql` | Provisions Supabase Storage bucket `'avatars'` (5MB limit, allowed image MIME types) with public read and authenticated write RLS policies. |
| `0015` | `0015_coupon_management_legacy_parity.sql` | Adds coupon portal mapping, `coupon_plans`, `times_redeemed`, `internal_notes`, `is_deleted`, and soft-delete support for coupons. |
| `0016` | `0016_coupon_hardening.sql` | Creates atomic stored procedure `redeem_coupon_atomic()` with row-level locking (`FOR UPDATE`) to eliminate concurrent coupon reuse race conditions. |
| `0017` | `0017_subscription_system_native_razorpay.sql` | Initial Razorpay subscription tables (plan durations, webhook logs). |
| `0018` | `0018_rollback_subscription_system.sql` | Clean rollback migration of 0017 to eliminate duplicate/unclean schema state. |
| `0019` | `0019_subscription_system_production.sql` | **Production Subscription Architecture**: Creates `subscription_plan_durations`, `razorpay_subscriptions`, `billing_invoices`, `razorpay_webhook_events`, `webhook_processing_jobs`, `subscription_plan_changes`, `payment_refunds`, `subscription_notifications`, `subscription_audit_logs`. Extends `user_subscriptions` and `payments`. |
| `0020` | `0020_production_hardening.sql` | Adds constraint hardening, pricing checks, and default currency normalization. |
| `0021` | `0021_pg_cron_subscription_expiry.sql` | Implements stored function `process_subscription_expiry()` and schedules it via `pg_cron` at `00:00 UTC` daily to transition subscriptions past `ends_at` to `'expired'`. |
| `0022` | `0022_school_management_indexes.sql` | Adds pg_trgm and b-tree indexes on `schools.name`, `schools.udise_code`, and `schools.district` for instant search. |
| `0023` | `0023_school_distinct_rpc.sql` | Creates `get_distinct_schools_column()` RPC for efficient dropdown filtering. |
| `0024` | `0024_school_blocks_rpc.sql` | Creates `get_distinct_blocks()` RPC for nested district/block filtering. |
| `0025` | `0025_fix_handle_new_user_trigger.sql` | Refines `handle_new_user()` trigger to safely handle social logins (Google OAuth) without conflicting with registration drafts. |
| `0026` | `0026_add_school_id_to_student_profiles.sql` | Adds foreign key `school_id` referencing `schools(id)` to `student_profiles`. |
| `0027` | `0027_subscription_idempotency_and_audit.sql` | Creates `subscription_idempotency_keys` table for preventing double-charge scenarios during network retries. |
| `0028` | `0028_payments_add_payment_method.sql` | Adds `payment_method` column (UPI, Card, NetBanking) to `payments`. |
| `0029` | `0029_create_upcoming_bills.sql` | Creates `upcoming_bills` table to calculate projected renewals and churn analytics. |
| `0030` | `0030_notifications_partial_unique_index.sql` | Adds partial unique index on `notifications(user_id, type)` for deduplication. |
| `0031` | `0031_subscription_hardening_hierarchy_rate_limits.sql` | Creates `api_rate_limits` table with `check_api_rate_limit()` RPC and `claim_next_webhook_job()` for concurrency-safe worker processing. |
| `0032` | `0032_billing_addresses_and_subscription_hardening.sql` | Creates `billing_addresses` table (GSTIN, tax invoice requirements, state codes). |
| `0033` | `0033_retake_active_session_uniqueness.sql` | Replaces single-attempt constraint with partial unique index permitting multiple historical attempts (`attempt_number`) while forbidding multiple active attempts. |
| `0034` | `0034_open_mock_wizard_and_test_hub.sql` | Adds open mock wizard fields: `mock_session_type`, `question_ids`, `wizard_state`, `time_limit_seconds`, `time_spent_seconds` to `test_sessions`. |

### Database Object Summary
- **Total Tables**: 74
- **Custom Enums**: 19
- **Stored Functions / RPCs**: 14 (including advisory-locked rate limiters, atomic account provisioning, webhook claim workers, and school lookups)
- **RLS Status**: Row Level Security is enabled across all tables; client requests can only view or modify records permitted by policy; Server Actions run with service_role (`createAdminClient`) when performing verified admin or webhook operations.

---

## 3. API ROUTE & BACKEND FUNCTIONALITY INVENTORY

The Next.js application hosts 66 dedicated Route Handlers under `app/api/`:

### A. Student & Aspirant APIs
1. `GET /api/student/dashboard/summary` — Aggregates completed tests, pending mocks, rank, and recent scores.
2. `GET /api/student/mocks/available` — Returns open and live mocks available for student enrollment.
3. `POST /api/student/mocks/start` — Initializes a live test session, creates attempt record with idempotency lock.
4. `POST /api/student/mocks/save-answer` — Saves question response, updates session progress snapshot and timestamps.
5. `POST /api/student/mocks/heartbeat` — Periodic timer sync and activity keep-alive.
6. `POST /api/student/mocks/submit` — Evaluates answers server-side, calculates total score, accuracy, negative marks, and rank.
7. `GET /api/student/mocks/history` — Historical test session attempts.
8. `GET /api/student/mocks/history/[sessionId]` — Full question-by-question review with answer explanations.
9. `GET /api/student/mocks/open/config` — Fetches open mock taxonomy configuration.
10. `POST /api/student/mocks/open/wizard` — Validates subject/topic selection and marks distribution.
11. `POST /api/student/mocks/open/start` — Generates dynamic question sets and launches open mock session.
12. `GET /api/student/mocks/open/taxonomy` — Returns subject and difficulty hierarchies.
13. `GET /api/student/mocks/open/session` — Resumes an active open mock test session.
14. `GET /api/student/mocks/session/[id]` — Retrieves session state and questions without exposing correct answer keys.
15. `GET /api/student/leaderboard` — Returns student ranking tables filtered by daily/weekly/monthly/all-time.
16. `GET /api/student/performance/history` — Subject-wise accuracy and speed analytics.
17. `GET /api/aspirant/dashboard/summary` — Aspirant exam preparation dashboard stats.
18. `GET /api/aspirant/leaderboard` — Aspirant competitive exam leaderboard.
19. `GET /api/aspirant/performance/history` — Competitive exam subject-wise readiness.

### B. Admin APIs
20. `GET/POST /api/admin/mocks` — List all mocks, create new mock tests.
21. `GET/PUT/DELETE /api/admin/mocks/[id]` — CRUD operations for mock tests.
22. `GET /api/admin/mocks/[id]/control-room` — Real-time live mock monitoring (registrations, active takers, submissions).
23. `GET /api/admin/mocks/[id]/analytics` — Question item-response theory, difficulty index, discrimination index.
24. `POST /api/admin/mocks/approval` — Workflow approval, revision request, or rejection of expert mocks.
25. `GET/POST /api/admin/content/schools` — School registry management.
26. `GET/PUT/DELETE /api/admin/content/schools/[id]` — School details update.
27. `GET /api/admin/content/schools/metadata` — District and state aggregates.
28. `GET /api/admin/content/schools/blocks` — Block-level taxonomy filtering.
29. `GET/POST /api/admin/subscription/settings` — Gateway toggles, grace periods, currency.
30. `GET /api/admin/subscription/overview` — MRR, ARR, active subscribers, churn rate.
31. `GET /api/admin/subscription/plans` — Plan catalog CRUD.
32. `GET /api/admin/subscription/payments` — Transaction logs with Razorpay reference IDs.
33. `GET /api/admin/subscription/subscribers` — Active, grace period, and expired subscriber roster.
34. `POST /api/admin/subscription/subscribers/extend` — Manual subscription extension.
35. `POST /api/admin/subscription/subscribers/suspend` — Administrative subscription freeze.
36. `POST /api/admin/subscription/subscribers/reactivate` — Unfreeze subscription.
37. `POST /api/admin/subscription/subscribers/cancel` — Immediate subscription termination.
38. `GET /api/admin/subscription/billing` — Invoices and GST tax reporting.
39. `GET/POST /api/admin/coupons` — Coupon code management.
40. `GET/PUT/DELETE /api/admin/coupons/[id]` — Coupon modification.
41. `GET /api/admin/coupons/overview` — Coupon redemption metrics and revenue impact.
42. `GET /api/admin/coupons/metadata` — Available target plans for restriction mapping.
43. `GET /api/admin/coupons/analytics` — Discount redemption trends.
44. `GET /api/admin/taxonomy/options` — Board, class, and exam dropdown options.
45. `POST /api/admin/upload` — Media asset upload handler (S3/Supabase Storage).
46. `GET/POST /api/admin/questions` — Question bank management and filtering.

### C. Expert APIs
47. `GET/POST /api/expert/mocks` — List assigned mocks, create draft mocks.
48. `GET/PUT /api/expert/mocks/[id]` — Edit draft mock questions and settings.
49. `POST /api/expert/mocks/[id]/submit` — Submit mock for administrator review.

### D. Subscription & Payment APIs
50. `GET /api/subscription/details` — Current user's active plan, expiry date, features.
51. `GET /api/subscription/eligibility` — Checks upgrade/downgrade rules and free trial eligibility.
52. `POST /api/subscription/create-order` — Creates Razorpay order for one-time payments.
53. `POST /api/subscription/create-checkout` — Prepares checkout session with coupon application.
54. `POST /api/subscription/verify-payment` — Verifies Razorpay payment signature server-side.
55. `POST /api/subscription/validate-coupon` — Validates coupon validity, usage limits, user eligibility.
56. `POST /api/subscription/calculate-proration` — Computes credit from active plan against new plan.
57. `POST /api/subscription/billing-address` — Stores billing details and GSTIN.
58. `GET /api/subscription/invoices/[id]/pdf` — Dynamic PDF invoice generator (`pdf-lib`).
59. `POST /api/subscription/auto-renew` — Toggles auto-renewal status.
60. `POST /api/subscription/cancel-autorenew` — Disables recurring payments.

### E. Webhook, Cron & Profile APIs
61. `POST /api/webhooks/razorpay` — Razorpay webhook processor (HMAC signature verified, idempotent).
62. `GET /api/cron/subscription-expiry` — Subscription expiry processor (requires `Authorization: Bearer <CRON_SECRET>`).
63. `GET/PUT /api/profile` — User profile view and update.
64. `POST /api/profile/upload` — Avatar image upload to `avatars` bucket.
65. `GET /api/profile/sessions` — Active user sessions list.
66. `GET /api/profile/schools/search` — Autocomplete school search.
67. `GET /api/health/supabase` — Supabase database and Auth connectivity health check.

---

## 4. AUTHENTICATION & AUTHORIZATION FLOW

The platform enforces a strict **9-point Account Lifecycle & Onboarding access decision matrix** (`lib/supabase/middleware.ts` invoked via `proxy.ts` on every request):

### Authentication States & Transitions
```
[Unauthenticated User]
      |
      | 1. Google OAuth OR Email OTP
      v
[State A: Identity Verified]
  auth.users record created, but public.users is NOT yet created (Deferred provisioning).
  Registration draft saved in public.registration_drafts.
      |
      | 2. User completes multi-step registration wizard & clicks "Create Account"
      v
[State B: Registration Application Submitted]
  create_platform_account() atomic RPC executes inside a single transaction:
    - Inserts public.users with account_status = 'pending'
    - Inserts public.user_profiles with onboarding_completed = false
    - Assigns primary role in public.user_roles (student / aspirant / expert)
    - Deletes draft from public.registration_drafts
    - Asynchronously sends "Welcome / Registration Received" email via Nodemailer
      |
      | 3. Administrator reviews user in Admin Portal
      v
[State C: Account Approved / Rejected]
  - If REJECTED -> User redirected to /?auth=rejected (Account blocked modal)
  - If APPROVED -> Email sent via Nodemailer with login link -> User status becomes 'approved'
      |
      | 4. User logs in to complete Onboarding
      v
[State D: Mandatory Onboarding]
  - User redirected to /onboarding (cannot access dashboard yet)
  - Student: selects school (with distance/UDISE scoring), class (5-12), stream
  - Aspirant: selects target competitive exams and year
  - Expert: provides qualifications, subjects, verification document
  - Clicks "Complete Onboarding" -> user_profiles.onboarding_completed = true
  - Asynchronously sends "Onboarding Complete" email via Nodemailer
      |
      | 5. Full Dashboard Access
      v
[Role Dashboard]
  - /student/dashboard
  - /aspirant/dashboard
  - /expert/dashboard
  - /admin/dashboard
```

### Authorization Enforcement
- **Client Route Protection:** `proxy.ts` runs on all routes except static assets. Unauthorized users attempting to access `/student/*`, `/aspirant/*`, `/expert/*`, `/admin/*`, or `/onboarding` are instantly redirected to `/?auth=required`.
- **Role Isolation:** Users cannot cross into dashboards belonging to other roles (e.g. student accessing `/admin` or `/expert` is redirected to `/student/dashboard`).
- **Server Action Protection:** Every Server Action explicitly checks `createClient().auth.getUser()` and queries `public.user_roles` to verify the caller's role before performing sensitive reads or writes.
- **Data Access Layer:** RLS policies restrict direct Supabase queries by `auth.uid() = user_id`.

---

## 5. EMAIL DELIVERY ARCHITECTURE & GMAIL SMTP INTEGRATION

### A. Current Email Service Analysis
The application already has a centralized email module at `Prefix4Mock-New/lib/services/email.service.ts`:
- **Library:** `nodemailer` (version 10.2.1 installed).
- **Templates Available:**
  1. `getSignupSuccessTemplate` (`lib/email/templates/signup-success.ts`)
  2. `getVerificationOtpTemplate` (`lib/email/templates/verification-otp.ts`)
  3. `getAccountApprovedTemplate` (`lib/email/templates/account-approved.ts`)
  4. `getAccountSuspendedTemplate` (`lib/email/templates/account-suspended.ts`)
  5. `getAccountBlockedTemplate` (`lib/email/templates/account-blocked.ts`)
  6. `getOnboardingCompleteTemplate` (`lib/email/templates/onboarding-complete.ts`)
  7. `getSubscriptionSuccessTemplate` (`lib/email/templates/subscription-emails.ts`)
  8. `getSubscriptionFailureTemplate` (`lib/email/templates/subscription-emails.ts`)
  9. `getSubscriptionExpiryTemplate` (`lib/email/templates/subscription-emails.ts`)
- **Deduplication:** Before dispatching an email, `EmailService.isDuplicate()` checks `public.notifications` to guarantee users never receive duplicate emails for the same event. After dispatch, `recordNotification()` logs the event.

### B. Supabase Auth Emails vs. Application Transactional Emails

> [!IMPORTANT]
> **Crucial Finding:** The application already bypasses Supabase GoTrue default email sending for signup and login verification!

1. **How Email Verification OTP Works Now:**
   - In `lib/auth/actions.ts` (`sendEmailOtp`):
     ```typescript
     // Next.js calls GoTrue Admin API to generate the OTP token without emailing it:
     const linkRes = await adminClient.auth.admin.generateLink({
       type: "magiclink",
       email,
       options: { redirectTo: "..." }
     });
     const otpCode = linkRes.data.properties.email_otp;

     // Then Next.js immediately dispatches the OTP email via Nodemailer:
     await EmailService.sendEmailVerificationOtpEmail(user.id, email, otpCode, "3 minutes");
     ```
   - This means **Supabase's built-in mailer is NOT used for signup OTP**. The email is already sent by application server code!

2. **Supabase Auth Native Emails (Password Reset, Invite):**
   - If a user triggers a password reset via `supabase.auth.resetPasswordForEmail()`, Supabase's cloud backend dispatches that email directly.
   - **Setting `GMAIL_SMTP_*` in Next.js `.env.local` DOES NOT change Supabase Auth's cloud delivery.**
   - **How to route Supabase Auth emails through Gmail SMTP:**
     In the **Supabase Dashboard** -> `Project Settings` -> `Authentication` -> `SMTP Settings`:
     - Enable Custom SMTP: **ON**
     - Sender email: `<GMAIL_FROM_EMAIL>`
     - Sender name: `<GMAIL_FROM_NAME>` (e.g. `PREFIX 4 MOCK`)
     - Host: `smtp.gmail.com`
     - Port: `587`
     - Minimum TLS Version: `TLSv1.2`
     - Username: `<GMAIL_SMTP_USER>` (your Gmail address)
     - Password: `<GMAIL_SMTP_APP_PASSWORD>` (16-character Google App Password)

### C. Required Application SMTP Refactoring
In `lib/services/email.service.ts`:
- Currently, the service reads:
  `process.env.SMTP_HOST`, `process.env.SMTP_PORT`, `process.env.SMTP_USER`, `process.env.SMTP_PASS`, `process.env.SMTP_FROM`, `process.env.SMTP_FROM_NAME`.
- To fulfill the user's requirement, `EmailService` should prioritize the standard Gmail environment variables while retaining backward compatibility:
  ```typescript
  const host = process.env.GMAIL_SMTP_HOST || process.env.SMTP_HOST || "smtp.gmail.com";
  const port = parseInt(process.env.GMAIL_SMTP_PORT || process.env.SMTP_PORT || "587", 10);
  const user = process.env.GMAIL_SMTP_USER || process.env.SMTP_USER || "";
  const pass = process.env.GMAIL_SMTP_APP_PASSWORD || process.env.SMTP_PASS || "";
  const fromEmail = process.env.GMAIL_FROM_EMAIL || process.env.SMTP_FROM || user;
  const fromName = process.env.GMAIL_FROM_NAME || process.env.SMTP_FROM_NAME || "PREFIX 4 MOCK";
  ```
- **Security:** Gmail credentials will only be accessed in Node.js server environments, never exposed to the client, never prefixed with `NEXT_PUBLIC_`, and validated via `EmailService.verifyConnection()`.

---

## 6. ENVIRONMENT VARIABLES & SECRETS INVENTORY

All environment variables used across the repository were indexed. **No secret values are printed.**

### Variable Classification

| Category | Variable Name | Purpose & Scope |
|---|---|---|
| **Frontend-Public** | `NEXT_PUBLIC_SUPABASE_URL` | Supabase Cloud API URL. Safe for browser bundling. |
| **Frontend-Public** | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase anon/publishable key. Protected by RLS. Safe for browser. |
| **Frontend-Public** | `NEXT_PUBLIC_APP_URL` | Public origin URL (e.g. `http://localhost:3000` or production domain). |
| **Frontend-Public** | `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Razorpay Key ID for client checkout popup modal. Safe for browser. |
| **Server-Only Secret** | `SUPABASE_SECRET_KEY` | Supabase Service Role Key. **CRITICAL PRIVILEGE.** Bypasses RLS. Server-only. |
| **Server-Only Secret** | `RAZORPAY_KEY_SECRET` | Razorpay API secret. Server-only. |
| **Server-Only Secret** | `RAZORPAY_WEBHOOK_SECRET` | HMAC-SHA256 secret for verifying Razorpay webhook signatures. Server-only. |
| **Server-Only Secret** | `CRON_SECRET` | Bearer token for authenticating manual/external cron triggers. |
| **Database Direct** | `DATABASE_URL` | Direct PostgreSQL connection string (Supavisor pooler port 6543/5432). |
| **Gmail SMTP** | `GMAIL_SMTP_HOST` | Hostname (`smtp.gmail.com`). |
| **Gmail SMTP** | `GMAIL_SMTP_PORT` | Port (`587`). |
| **Gmail SMTP** | `GMAIL_SMTP_USER` | Gmail address. Server-only. |
| **Gmail SMTP** | `GMAIL_SMTP_APP_PASSWORD` | 16-character Google App Password. **HIGH SECRET.** Server-only. |
| **Gmail SMTP** | `GMAIL_FROM_EMAIL` | Sender email address. |
| **Gmail SMTP** | `GMAIL_FROM_NAME` | Sender display name (`PREFIX 4 MOCK`). |
| **Runtime** | `NODE_ENV` | `development`, `production`, or `test`. |

### Status of `.env.example`
The current `.env.example` file only contains Supabase and Razorpay placeholders. It is **missing**:
- `CRON_SECRET`
- `GMAIL_SMTP_HOST`
- `GMAIL_SMTP_PORT`
- `GMAIL_SMTP_USER`
- `GMAIL_SMTP_APP_PASSWORD`
- `GMAIL_FROM_EMAIL`
- `GMAIL_FROM_NAME`

Updating `.env.example` with clean placeholders is required in Phase 3.

---

## 7. SECURITY FINDINGS & VULNERABILITY AUDIT

| Severity | Issue | Description & Impact | Recommendation |
|---|---|---|---|
| **CRITICAL** | **Exposed Service Role Keys in Repository** | Test scripts under `Prefix4Mock-New/scratch/*.js` (e.g. `check_mocks_in_db.js`, `run_forensic_security_test.js`, etc.) contain hardcoded Supabase project URLs and raw `service_role` JWTs. These files were committed in git commit `034bec1`. Anyone with read access to the git repository has full administrative access to the database. | 1. **Immediately rotate** the Supabase Service Role key in Supabase Dashboard (`Project Settings -> API`).<br>2. Remove secret strings from `scratch/*.js`.<br>3. Add `/scratch/` to `Prefix4Mock-New/.gitignore`. |
| **HIGH** | **Serverless Webhook Continuation Hazard** | `app/api/webhooks/razorpay/route.ts` uses `setImmediate()` to run queue reconciliation after returning HTTP 200. On Vercel / serverless containers, background execution is not guaranteed once the HTTP response is closed. Webhook jobs could freeze mid-reconciliation. | Process the webhook synchronously if the duration is under 3 seconds, or let a dedicated background worker / Supabase Edge Function poll `webhook_processing_jobs`. |
| **MEDIUM** | **Missing Gmail SMTP Validation** | `lib/constants/env.ts` enforces `SUPABASE_SECRET_KEY` and `RAZORPAY_KEY_SECRET`, but does not validate `GMAIL_SMTP_*` variables, allowing silent email dispatch failures. | Add safe server-side getter validation for `GMAIL_SMTP_*` in `SERVER_ENV`. |
| **LOW** | **Untyped Supabase Database Type** | `Prefix4Mock-New/types/database.ts` is currently `export type Database = any;`. TypeScript cannot catch schema typos at compile time. | Generate strong TypeScript types from the Supabase schema using `supabase gen types typescript`. |

---

## 8. BACKEND ARCHITECTURE PROPOSAL (PHASE 2)

### A. Is a Separate Backend Server Necessary?

#### Evaluation:
1. **Current Next.js Capabilities:**
   - Next.js 16 App Router handles all 66 API routes and 8 Server Action modules seamlessly.
   - It already implements server-side exam scoring, answer saving, rate limiting, Razorpay webhook validation, and Nodemailer email dispatch.
   - Replacing or duplicating these routes with an external server (e.g. NestJS) would require:
     - Rewriting 66 route handlers and 50+ Server Actions.
     - Re-architecting authentication cookie synchronization between Next.js and the external backend.
     - High risk of regression for existing student, aspirant, expert, and admin dashboards.
2. **Where a Dedicated Backend is Genuinely Helpful:**
   - **Persistent Background Workers:** BullMQ / Redis queues for long-running email retries, webhook reconciliation, and automated exam expiry.
   - **Real-Time Proctoring / Telemetry:** High-frequency WebSockets for live mock test control rooms without serverless timeout limits.
   - **Heavy PDF Batch Generation:** Asynchronous invoice and report generation.

### B. Recommended Architecture: The Pragmatic Hybrid Model

Instead of a destructive rewrite that tears out existing Next.js APIs, the recommended approach is:

1. **Primary Application Backend (Keep Next.js Server-Side):**
   - Continue using Next.js 16 Route Handlers and Server Actions for all UI interactions, authentication, exam execution, profile management, and standard transactional operations.
   - Maintain 100% stability with zero UI disruption.
2. **Gmail SMTP Integration (Immediate Refinement):**
   - Update `EmailService` to cleanly support `GMAIL_SMTP_*` credentials.
   - Keep email dispatch inside trusted server-side code (`lib/services/email.service.ts`).
   - Guide the user on configuring Supabase Dashboard SMTP settings for native Supabase Auth password resets.
3. **Dedicated Micro-Service (`Prefix4Mock-New/backend/` - Optional / Staged):**
   - If dedicated persistent background processing is needed, build a lightweight TypeScript service inside `Prefix4Mock-New/backend/` (NestJS or Fastify).
   - This service connects to the **same Supabase PostgreSQL database** via `DATABASE_URL` (Supavisor pooler on port 6543) and handles:
     - Worker queue for `webhook_processing_jobs`
     - Scheduled cron jobs (if `pg_cron` is not used)
     - High-volume email retry queues
   - Next.js remains the primary frontend and core API gateway, ensuring that student test taking and admin operations are never interrupted.

### C. Prisma Evaluation for the Architecture

- **Can Prisma connect to the existing database?** Yes, via `DATABASE_URL`.
- **Is Prisma recommended right now?** **NO.**
  - **Reason 1:** The existing codebase already uses `@supabase/supabase-js` and `@supabase/ssr` across 66 routes and services with fine-grained RLS and custom stored procedures (`create_platform_account`, `check_and_log_otp_send`, `claim_next_webhook_job`, `redeem_coupon_atomic`). Prisma cannot execute or enforce Supabase RLS without bypass.
  - **Reason 2:** Prisma does not natively support Supabase GoTrue auth tokens or storage buckets.
  - **Reason 3:** Introducing Prisma would risk accidental schema drift or destructive migrations if `prisma db push` or unreviewed `prisma migrate` were executed.
- **Verdict:** Do NOT introduce Prisma into the Next.js application. Use Supabase SDK + typed database interfaces.

### D. Proposed Request & Email Flows

#### Standard Application Request Flow:
```
[User Browser]
      |
      | 1. Action / API Request (with Session Cookies or Bearer Token)
      v
[Next.js Server Runtime (proxy.ts -> Route Handler / Server Action)]
      |
      | 2. Verify Session & Permissions (createClient / createAdminClient)
      v
[Supabase PostgreSQL (Database URL / PostgREST)]
      |
      | 3. Execute Query / Stored Procedure (RLS / Advisory Locks Enforced)
      v
[Return Data to Next.js -> Rendered to Client]
```

#### Application Email Flow:
```
[Event Trigger (Signup, Approval, Expiry, Payment)]
      |
      v
[Trusted Next.js Server Service (EmailService)]
      |
      | 1. Check Deduplication in public.notifications
      | 2. Render Responsive HTML Template (lib/email/templates/*)
      | 3. Authenticate with Gmail SMTP Credentials
      v
[Gmail SMTP Server (smtp.gmail.com:587, STARTTLS)]
      |
      | 4. Deliver Email
      v
[Recipient Inbox]
      |
      v
[Record Sent Notification in public.notifications]
```

#### Supabase Auth Native Email Flow (Password Reset):
```
[User Requests Password Reset]
      |
      v
[Supabase GoTrue Cloud Engine]
      |
      | Reads Custom SMTP Settings from Supabase Project Settings
      v
[Gmail SMTP Server (smtp.gmail.com:587, STARTTLS)]
      |
      v
[Recipient Inbox with Password Reset Link]
```

---

## 9. IMPLEMENTATION PLAN FOR SUBSEQUENT PHASES

Once this audit report and architectural proposal are approved by the user, Phase 3 (Safe Implementation) will proceed as follows:

1. **Security Remediation:**
   - Sanitize all hardcoded keys in `Prefix4Mock-New/scratch/*.js`.
   - Add `/scratch/` to `Prefix4Mock-New/.gitignore`.
   - Advise the user to rotate the exposed Supabase service role key in the Supabase Dashboard.
2. **Gmail SMTP Configuration:**
   - Update `lib/services/email.service.ts` to seamlessly prioritize `GMAIL_SMTP_HOST`, `GMAIL_SMTP_PORT`, `GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD`, `GMAIL_FROM_EMAIL`, and `GMAIL_FROM_NAME`.
   - Update `lib/constants/env.ts` to cleanly validate SMTP settings in server-only mode.
   - Update `Prefix4Mock-New/.env.example` with complete placeholder documentation for all application variables.
3. **Verification & Testing (Safe Mode):**
   - Run Next.js TypeScript check (`npm run build` or `npx tsc --noEmit`) to verify zero type regressions.
   - Validate SMTP transporter configuration using `verifyConnection()` in safe test mode without sending unauthorized emails.
4. **Final Implementation Report:**
   - Generate `docs/BACKEND_IMPLEMENTATION_REPORT.md` documenting all verified changes, required environment setup, and deployment instructions.
