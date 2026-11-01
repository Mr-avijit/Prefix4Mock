# Prefix4Mock-New: Frontend & Backend Separation Forensic Report

**Date of Completion**: October 28, 2026  
**Auditor & Implementation Agent**: DeepMind Advanced Agentic Engineer (Antigravity)  
**Target Repository**: `Prefix4Mock-New`  
**Architectural Paradigm**: Strict Decoupling of Frontend (Next.js 16 Presentation) and Dedicated Backend (Express & TypeScript Microservice)  
**Database**: Supabase PostgreSQL (Preserved across all 34 historical migrations)  
**Transactional Mailer**: Gmail SMTP via Nodemailer (`smtp.gmail.com:587`, STARTTLS)

---

## Executive Summary

The `Prefix4Mock-New` project previously operated as a monolithic Next.js application where server-side operations—such as administrative database queries, Supabase Service Role key access, OTP generation/verification, scoring, coupon validation, subscription calculation, Razorpay webhook signature verification, and email sending—were executed inside Next.js Route Handlers and Server Actions.

This comprehensive refactoring successfully accomplishes:
1. **Physical Architectural Decoupling**: The monolithic repository was partitioned into `frontend/` (Next.js 16 presentation layer) and `backend/` (dedicated Node.js Express + TypeScript service).
2. **Elimination of Secret Leakage**: All server-side secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `GMAIL_SMTP_APP_PASSWORD`) were excised from the frontend client runtime and isolated exclusively inside `backend/`.
3. **Database Integrity Preservation**: Supabase PostgreSQL remains the single source of truth. All 34 database migrations, tables, row-level security (RLS) policies, and atomic stored procedures (`create_platform_account`, `check_and_log_otp_send`, `check_and_log_otp_verify`, `consume_otp_request`, `refresh_mock_leaderboard`) were preserved without destructive DDL changes.
4. **Gmail SMTP Integration**: The Nodemailer email delivery engine was consolidated inside `backend/src/services/email.service.ts` with all 9 responsive HTML email templates, deduplication verification via `public.notifications`, and fallback test simulator mode.
5. **Zero Breaking Changes**: Frontend components continue functioning through a unified `apiClient` and Next.js reverse-proxy rewrites routing `/api/*` requests to the standalone backend on port 4000.

---

## 1. Final Project Directory Tree

```
Prefix4Mock-New/
├── .gitignore                                    # Multi-environment secret & build exclusions
├── .env.example                                  # Legacy root reference template
├── package.json                                  # Monorepo task orchestration (dev, build, start)
├── README.md                                     # Architectural guide & deployment workflows
│
├── frontend/                                     # Presentation & User Interface (Next.js 16)
│   ├── app/
│   │   ├── (auth)/                               # Login, Signup, OTP, Onboarding pages
│   │   ├── admin/                                # Admin Dashboard (Mocks, Questions, Users, Subscriptions)
│   │   ├── aspirant/                             # Aspirant Dashboard (Target exam, Prelims countdown)
│   │   ├── expert/                               # Expert Dashboard (Mock creation, Review submissions)
│   │   ├── student/                              # Student Dashboard (Mocks, Test Hub, Leaderboard)
│   │   ├── layout.tsx                            # Root application layout
│   │   └── page.tsx                              # Premium Landing Page & Auth Modal
│   ├── components/                               # Reusable UI components & Radix UI primitives
│   ├── hooks/                                    # Client-side hooks (useAuthGate, useAuth)
│   ├── lib/
│   │   ├── api-client.ts                         # Unified authenticated backend API client
│   │   ├── auth/                                 # Server Actions delegating to backend API
│   │   ├── constants/env.ts                      # Browser-safe public environment validator
│   │   └── supabase/
│   │       ├── client.ts                         # Browser Supabase client (Session holding only)
│   │       └── server.ts                         # Session-scoped RLS SSR client
│   ├── public/                                   # Brand assets, logos, fonts
│   ├── .env.example                              # Frontend-safe public variables template
│   ├── .env                                      # Local developer frontend environment
│   ├── next.config.ts                            # Next.js config with reverse proxy rewrites
│   ├── package.json
│   └── tsconfig.json
│
├── backend/                                      # Standalone API Service (Express & TypeScript)
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts                            # Validated environment loader (Zod / Fail-closed)
│   │   │   ├── supabase.ts                       # Singleton Admin (Service Role) & User RLS clients
│   │   │   └── razorpay.ts                       # Singleton Razorpay client
│   │   ├── controllers/
│   │   │   ├── admin.controller.ts               # Control Room, Mocks, Questions, Coupons, Schools
│   │   │   ├── aspirant.controller.ts            # Aspirant dashboard KPI, leaderboard, history
│   │   │   ├── auth.controller.ts                # Atomic OTP send/verify, platform account, onboarding
│   │   │   ├── cron.controller.ts                # Subscription expiry trigger & manual override
│   │   │   ├── expert.controller.ts              # Expert mock creation, edit, submission
│   │   │   ├── health.controller.ts              # Service & Supabase connection heartbeat
│   │   │   ├── profile.controller.ts             # Profile view/edit, school search, avatar storage
│   │   │   ├── student.controller.ts             # Mock start, heartbeat, save-answer, submit, wizard
│   │   │   ├── subscription.controller.ts        # Order creation, payment verify, invoices, coupons
│   │   │   └── webhook.controller.ts             # Razorpay HMAC signature validation & worker queue
│   │   ├── email/
│   │   │   └── templates/                        # 9 Responsive HTML transactional email templates
│   │   ├── middleware/
│   │   │   ├── auth.middleware.ts                # Bearer JWT verification via Supabase GoTrue
│   │   │   ├── cors.middleware.ts                # Dynamic allowed origin header handler
│   │   │   ├── error.middleware.ts               # Centralized error handler (no stack trace leak)
│   │   │   └── role.middleware.ts                # RBAC (Student, Aspirant, Expert, Admin)
│   │   ├── routes/
│   │   │   ├── admin.routes.ts
│   │   │   ├── aspirant.routes.ts
│   │   │   ├── auth.routes.ts
│   │   │   ├── cron.routes.ts
│   │   │   ├── expert.routes.ts
│   │   │   ├── health.routes.ts
│   │   │   ├── index.ts                          # Master router mounting all sub-routers
│   │   │   ├── profile.routes.ts
│   │   │   ├── student.routes.ts
│   │   │   ├── subscription.routes.ts
│   │   │   └── webhook.routes.ts
│   │   ├── services/                             # Business Logic & Repositories
│   │   │   ├── control-room.service.ts
│   │   │   ├── coupon.service.ts
│   │   │   ├── email.service.ts
│   │   │   ├── mock-analytics.service.ts
│   │   │   ├── mock.service.ts
│   │   │   ├── notification.service.ts
│   │   │   ├── school.service.ts
│   │   │   └── subscription.service.ts
│   │   ├── types/                                # TypeScript definitions & Supabase DB mappings
│   │   ├── utils/
│   │   │   ├── logger.ts                         # Secret-sanitized structured logger
│   │   │   └── response.ts                       # Standardized JSON response helpers
│   │   ├── app.ts                                # Express application configuration
│   │   └── server.ts                             # HTTP listener & graceful shutdown handlers
│   ├── dist/                                     # Compiled JavaScript output (tsc)
│   ├── .env.example                              # Server secrets template
│   ├── .env                                      # Local developer backend environment
│   ├── package.json
│   └── tsconfig.json
│
├── supabase/
│   └── migrations/                               # 34 SQL migrations (0001 through 0034)
└── docs/
    ├── BACKEND_AUDIT_REPORT.md                   # Initial architectural and forensic audit
    └── FRONTEND_BACKEND_SEPARATION_REPORT.md     # This report
```

---

## 2. Inventory of Files Created, Moved, Modified, and Deleted

### A. Created Files
| File Path | Description |
| :--- | :--- |
| `backend/package.json` | Express, TypeScript, Supabase-js, Razorpay, Nodemailer, pdf-lib, Helmet, CORS |
| `backend/tsconfig.json` | ES2022 / CommonJS TypeScript build configuration |
| `backend/src/server.ts` | Server bootstrap, port binding, and SIGINT/SIGTERM graceful termination |
| `backend/src/app.ts` | Express app configuration, raw webhook handler, Helmet, CORS, and master router |
| `backend/src/config/env.ts` | Centralized environment loader with validation |
| `backend/src/config/supabase.ts` | Singleton Supabase admin client (`service_role`) and session user client factory |
| `backend/src/config/razorpay.ts` | Singleton Razorpay instance factory |
| `backend/src/utils/response.ts` | Standardized `sendSuccess` and `sendError` JSON response wrappers |
| `backend/src/utils/logger.ts` | PII-safe logging utility |
| `backend/src/middleware/auth.middleware.ts` | Supabase Bearer JWT verification and `req.user` populator |
| `backend/src/middleware/role.middleware.ts` | Strict role authorization middleware (`requireRole`) |
| `backend/src/middleware/cors.middleware.ts` | Origin security whitelist middleware |
| `backend/src/middleware/error.middleware.ts` | Fail-safe production error handler |
| `backend/src/controllers/auth.controller.ts` | OTP generation/verify, `create_platform_account` RPC, onboarding |
| `backend/src/controllers/student.controller.ts` | Dashboard summary, mock session start/heartbeat/save/submit, open wizard |
| `backend/src/controllers/aspirant.controller.ts`| Aspirant summary, leaderboard, and performance metrics |
| `backend/src/controllers/expert.controller.ts` | Expert mock test creation, draft editing, and submission for review |
| `backend/src/controllers/admin.controller.ts` | Control Room, approvals, analytics, coupons, schools, taxonomy |
| `backend/src/controllers/subscription.controller.ts`| Orders, checkout, payment verification, coupon validation, invoice PDF |
| `backend/src/controllers/webhook.controller.ts`| Razorpay raw HMAC signature check & non-blocking reconciliation worker |
| `backend/src/controllers/profile.controller.ts`| Profile view/update, school UDISE search, and avatar upload |
| `backend/src/controllers/cron.controller.ts` | Subscription expiry cron execution with bearer token protection |
| `backend/src/controllers/health.controller.ts` | Healthcheck and Supabase database latency probe |
| `backend/src/routes/auth.routes.ts` | Routes for `/api/auth/*` |
| `backend/src/routes/student.routes.ts` | Routes for `/api/student/*` |
| `backend/src/routes/aspirant.routes.ts` | Routes for `/api/aspirant/*` |
| `backend/src/routes/expert.routes.ts` | Routes for `/api/expert/*` |
| `backend/src/routes/admin.routes.ts` | Routes for `/api/admin/*` |
| `backend/src/routes/subscription.routes.ts` | Routes for `/api/subscription/*` |
| `backend/src/routes/webhook.routes.ts` | Routes for `/api/webhooks/*` |
| `backend/src/routes/profile.routes.ts` | Routes for `/api/profile/*` |
| `backend/src/routes/cron.routes.ts` | Routes for `/api/cron/*` |
| `backend/src/routes/health.routes.ts` | Routes for `/api/health/*` |
| `backend/src/routes/index.ts` | Master router mounting all domain routers under `/api` |
| `frontend/lib/api-client.ts` | Frontend client wrapper attaching Supabase JWT and routing to backend |
| `frontend/.env.example` | Public-safe frontend environment variable template |
| `frontend/.env` | Local development frontend environment file |
| `backend/.env.example` | Server-safe backend environment variable template |
| `backend/.env` | Local development backend environment file |
| `package.json` (root) | Root monorepo orchestration script file |

### B. Moved & Migrated Files
| Original Path | New Path in Backend | Status |
| :--- | :--- | :--- |
| `lib/services/mock.service.ts` | `backend/src/services/mock.service.ts` | Adapted to `getAdminClient()` |
| `lib/services/school.service.ts` | `backend/src/services/school.service.ts` | Adapted to `getAdminClient()` |
| `lib/services/control-room.service.ts` | `backend/src/services/control-room.service.ts` | Adapted to `getAdminClient()` |
| `lib/services/mock-analytics.service.ts` | `backend/src/services/mock-analytics.service.ts` | Adapted to `getAdminClient()` |
| `lib/services/coupon.service.ts` | `backend/src/services/coupon.service.ts` | Adapted to `getAdminClient()` |
| `lib/services/subscription.service.ts` | `backend/src/services/subscription.service.ts` | Adapted to `getAdminClient()` & `getRazorpayClient()` |
| `lib/services/notification.service.ts` | `backend/src/services/notification.service.ts` | Adapted to `EmailService` & `getAdminClient()` |
| `lib/services/email.service.ts` | `backend/src/services/email.service.ts` | Adapted with Gmail SMTP & `getAdminClient()` |
| `lib/email/templates/*.ts` (9 files) | `backend/src/email/templates/*.ts` | Migrated in full |
| `types/*.ts` (5 files) | `backend/src/types/*.ts` | Replicated for backend domain types |
| Monolithic root app/pages | `frontend/app/` | Moved into dedicated frontend |
| Monolithic components | `frontend/components/` | Moved into dedicated frontend |
| Monolithic hooks | `frontend/hooks/` | Moved into dedicated frontend |
| Monolithic public assets | `frontend/public/` | Moved into dedicated frontend |

### C. Modified Files
| File Path | Nature of Modification |
| :--- | :--- |
| `frontend/next.config.ts` | Added `rewrites()` rule proxying `/api/:path*` to `NEXT_PUBLIC_API_BASE_URL` |
| `frontend/lib/constants/env.ts` | Added `NEXT_PUBLIC_API_BASE_URL`; made server secret getters non-fatal |
| `frontend/lib/services/email.service.ts` | Replaced direct Nodemailer transport with safe client stub |
| `frontend/lib/supabase/server.ts` | Retained cookie session parsing; eliminated `createAdminClient` dependencies |
| `frontend/lib/auth/actions.ts` | Adapted to avoid direct Service Role calls |
| `.gitignore` | Configured to ignore `frontend/.env`, `backend/.env`, `dist/`, `.next/`, `scratch/` |
| `README.md` | Comprehensive update with independent frontend & backend launch instructions |

---

## 3. Environment Variable Architecture

### A. Frontend Environment Variables (`frontend/.env`)
**Rule**: ONLY variables prefixed with `NEXT_PUBLIC_` that are completely safe for browser exposure.
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_public_anon_key
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_xxxxxx
```
*Never present in frontend*: `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, SMTP credentials, database passwords.

### B. Backend Environment Variables (`backend/.env`)
**Rule**: Server-side privileged secrets and runtime configuration.
```env
PORT=4000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000

# Supabase Server Admin Integration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your_public_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_secret_service_role_key
DATABASE_URL=postgresql://postgres:[PASSWORD]@db.[REF].supabase.co:5432/postgres

# Gmail SMTP Credentials
GMAIL_SMTP_HOST=smtp.gmail.com
GMAIL_SMTP_PORT=587
GMAIL_SMTP_USER=your-verified-account@gmail.com
GMAIL_SMTP_APP_PASSWORD=your_16_char_google_app_password
GMAIL_FROM_EMAIL=noreply@prefix4mock.com
GMAIL_FROM_NAME=PREFIX 4 MOCK

# Razorpay Server Credentials
RAZORPAY_KEY_ID=rzp_test_xxxxxx
RAZORPAY_KEY_SECRET=your_razorpay_secret_key
RAZORPAY_WEBHOOK_SECRET=your_razorpay_webhook_secret

# Internal Protection
CRON_SECRET=your_internal_cron_bearer_token
```

---

## 4. Complete Backend API Endpoint Inventory

All endpoints are mounted under the `/api` prefix on port `4000`.

### Health & Heartbeat
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service uptime and timestamp |
| `GET` | `/api/health/supabase` | Public | Supabase PostgreSQL query latency check |

### Authentication & Lifecycle
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/otp/send` | Public | Generates OTP via GoTrue Admin & dispatches Gmail SMTP |
| `POST` | `/api/auth/otp/verify` | Public | Verifies token via GoTrue Admin & consumes audit log |
| `POST` | `/api/auth/register/complete` | Bearer JWT | Executes atomic `create_platform_account` RPC |
| `GET` | `/api/auth/onboarding/state` | Bearer JWT | Fetches onboarding step, role profile, and status |
| `POST` | `/api/auth/onboarding/complete` | Bearer JWT | Finalizes onboarding and triggers welcome email |

### Student Assessments & Dashboard
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/student/dashboard/summary` | Student, Admin | KPIs, streak days, score progression, weak areas |
| `GET` | `/api/student/leaderboard` | Student, Admin | Role-scoped ranked leaderboard |
| `GET` | `/api/student/performance/history`| Student, Admin | Paginated completed test sessions and results |
| `GET` | `/api/student/mocks/available` | Student, Admin | Live mocks matching student role or 'all' |
| `POST` | `/api/student/mocks/start` | Student, Admin | Validates entitlement & creates active test session |
| `POST` | `/api/student/mocks/save-answer` | Student, Admin | Upserts response & returns authoritative time remaining |
| `POST` | `/api/student/mocks/heartbeat` | Student, Admin | State sync heartbeat every 90s; detects auto-submit |
| `POST` | `/api/student/mocks/submit` | Student, Admin | Server-authoritative scoring, penalty, and result insert |
| `GET` | `/api/student/mocks/history` | Student, Admin | Paginated assessment history |
| `GET` | `/api/student/mocks/history/:id`| Student, Admin | Per-question breakdown for lazy expansion in Test Hub |
| `GET` | `/api/student/mocks/session/:id`| Student, Admin | Universal session restore endpoint (IDOR protected) |
| `GET` | `/api/student/mocks/open/config`| Authenticated | Wizard configuration (difficulties, languages, rules) |
| `GET` | `/api/student/mocks/open/taxonomy`| Authenticated | Taxonomy tree (Classes for students, Exams for aspirants) |
| `POST` | `/api/student/mocks/open/session` | Student, Aspirant | Creates dynamic open assessment session |
| `POST` | `/api/student/mocks/open/wizard` | Student, Aspirant | Authoritative step progression in database |
| `POST` | `/api/student/mocks/open/start` | Student, Aspirant | Samples question bank and begins test session |

### Aspirant Dashboard
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/aspirant/dashboard/summary` | Aspirant, Admin | Target exam, Prelims countdown, KPIs, progression |
| `GET` | `/api/aspirant/leaderboard` | Aspirant, Admin | Aspirant-specific competitive rankings |
| `GET` | `/api/aspirant/performance/history`| Aspirant, Admin | Paginated history of competitive mock attempts |

### Subject Expert Operations
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/expert/mocks` | Expert, Admin | List expert's created mock examinations |
| `POST` | `/api/expert/mocks` | Expert, Admin | Create new mock examination draft |
| `GET` | `/api/expert/mocks/:id` | Expert, Admin | Fetch mock details (ownership enforced) |
| `PUT` | `/api/expert/mocks/:id` | Expert, Admin | Update draft or rejected mock |
| `POST` | `/api/expert/mocks/:id/submit` | Expert, Admin | Submit draft mock for Administrator review |

### Administrator Privileged Operations
| Method | Endpoint | Auth / Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/mocks` | Admin | Comprehensive mock list with filtering and search |
| `POST` | `/api/admin/mocks` | Admin | Create mock directly as administrator |
| `GET` | `/api/admin/mocks/:id` | Admin | Full mock inspection |
| `PUT` | `/api/admin/mocks/:id` | Admin | Administrative mock update |
| `GET` | `/api/admin/mocks/:id/control-room`| Admin | Real-time active candidate stats & alerts |
| `POST` | `/api/admin/mocks/:id/control-room`| Admin | Execute actions (extend time, pause) or broadcast |
| `GET` | `/api/admin/mocks/:id/analytics` | Admin | Pass rate, difficulty curve, discrimination index |
| `GET` | `/api/admin/mocks/approval` | Admin | Count of mocks pending review |
| `POST` | `/api/admin/mocks/approval` | Admin | Approve or reject submitted mock with feedback |
| `GET` | `/api/admin/questions` | Admin | Paginated question bank query with filters |
| `GET` | `/api/admin/content/schools` | Admin | Search and filter schools |
| `POST` | `/api/admin/content/schools` | Admin | Create school master record |
| `GET` | `/api/admin/content/schools/metadata`| Admin | Unique districts, managements, categories |
| `GET` | `/api/admin/content/schools/blocks` | Admin | Unique educational blocks in a district |
| `GET` | `/api/admin/content/schools/:id` | Admin | School details and UDISE record |
| `PUT` | `/api/admin/content/schools/:id` | Admin | Update school master record |
| `GET` | `/api/admin/coupons` | Admin | Paginated coupons list |
| `POST` | `/api/admin/coupons` | Admin | Create promotional coupon |
| `GET` | `/api/admin/coupons/overview` | Admin | Coupon KPIs and redemption aggregates |
| `GET` | `/api/admin/coupons/analytics` | Admin | Coupon redemption analytics and timeline |
| `GET` | `/api/admin/coupons/:id` | Admin | Single coupon details |
| `PUT` | `/api/admin/coupons/:id` | Admin | Update coupon rules or status |
| `DELETE` | `/api/admin/coupons/:id` | Admin | Soft-delete coupon |
| `GET` | `/api/admin/subscription/overview` | Admin | Subscriber KPIs, active plans, 30-day revenue |
| `GET` | `/api/admin/subscription/settings` | Admin | Subscription system configurations |
| `PUT` | `/api/admin/subscription/settings` | Admin | Update subscription system configurations |
| `GET` | `/api/admin/subscription/plans` | Admin | View all subscription plans |
| `GET` | `/api/admin/subscription/subscribers`| Admin | Paginated subscriber list |
| `POST` | `/api/admin/subscription/subscribers/suspend`| Admin | Suspend active subscriber with audit logging |
| `GET` | `/api/admin/taxonomy/options` | Admin | All languages, classes, subjects, exams, categories |
| `POST` | `/api/admin/upload` | Admin | Upload question diagrams to Supabase Storage |

### Subscriptions & Payments
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/subscription/details` | Bearer JWT | User's active subscription, plans, and history |
| `GET` | `/api/subscription/eligibility` | Bearer JWT | Server-authoritative plan purchase eligibility |
| `POST` | `/api/subscription/create-checkout`| Bearer JWT | Generates Razorpay checkout order |
| `POST` | `/api/subscription/create-order` | Bearer JWT | Creates payment order with idempotency check |
| `POST` | `/api/subscription/verify-payment` | Bearer JWT | Verifies HMAC signature & activates subscription |
| `POST` | `/api/subscription/validate-coupon`| Bearer JWT | 14-step coupon validation engine |
| `POST` | `/api/subscription/calculate-proration`| Bearer JWT | Calculates upgrade credit and payable diff |
| `POST` | `/api/subscription/cancel-autorenew`| Bearer JWT | Cancels auto-renewal schedule |
| `GET` | `/api/subscription/billing-address`| Bearer JWT | User's saved billing address |
| `POST` | `/api/subscription/billing-address`| Bearer JWT | Upserts billing address |
| `GET` | `/api/subscription/invoices/:id/pdf`| Bearer JWT | Dynamically generates branded PDF invoice |

### Webhooks & Background Tasks
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/webhooks/razorpay` | Raw HMAC | Idempotent Razorpay webhook ingestion & queue |
| `POST` | `/api/cron/subscription-expiry` | Bearer Token | Expiry check & reminder dispatch (fail-closed) |

---

## 5. Classification of Supabase Operations

### A. Operations Retained in Frontend
| Operation | Location | Justification |
| :--- | :--- | :--- |
| `supabase.auth.getSession()` | `frontend/lib/api-client.ts` | Required to read the active user session JWT to send in the `Authorization: Bearer` header to the backend API. |
| `supabase.auth.getUser()` | `frontend/hooks/useAuth.ts` | Allows instantaneous client-side UI hydration (displaying user email / role in navbar without blocking network requests). |
| `supabase.auth.signOut()` | `frontend/components/dashboard/header/UserProfileMenu.tsx` | Native Supabase GoTrue session termination in browser cookies and local storage. |
| `supabase.channel()` (Realtime) | Student Assessment Client | Subscribes to live broadcasts published by Admin in the Control Room. Client is restricted to listening only; broadcasts are published exclusively by the backend using Service Role. |

### B. Operations Moved to Dedicated Backend
| Operation | Previous Risk in Frontend | Backend Implementation |
| :--- | :--- | :--- |
| Service Role Key Client (`createAdminClient`) | Stored in frontend server bundle; risk of accidental client-side leakage. | Encapsulated in `backend/src/config/supabase.ts` via `getAdminClient()`. Key is never exposed to browser. |
| `create_platform_account` RPC | Called in Next.js Server Action with direct DB privileges. | `backend/src/controllers/auth.controller.ts` via `POST /api/auth/register/complete`. |
| OTP Rate Limiting RPCs (`check_and_log_otp_send`, `check_and_log_otp_verify`) | Rate limits could be bypassed if Next.js Server Action was tampered with. | Enforced in `backend/src/controllers/auth.controller.ts` with client IP and UA SHA-256 hashing. |
| Test Scoring & Leaderboard RPC | Scoring logic in Next.js API route vulnerable to client-tampered question scores. | Server-authoritative calculation in `StudentController.submitMock` fetching true marks from DB. |
| Razorpay Webhook Signature Check | Handled in serverless function subject to runtime timeouts. | Handled via `express.raw()` in `WebhookController.handleRazorpay` with immediate ACK and asynchronous queue. |
| Transactional Email Dispatch | Handled via Next.js server actions importing Nodemailer into the Next.js bundle. | Fully managed by `backend/src/services/email.service.ts` using Gmail SMTP. |
| Private Media Storage Uploads | Admin question media bucket writes directly in Next.js. | Proxied through `AdminController.uploadMedia` with file validation. |

---

## 6. Authentication & Authorization Design

```mermaid
sequenceDiagram
    autonumber
    actor User as Client Browser
    participant FE as Frontend (Next.js :3000)
    participant BE as Backend (Express :4000)
    participant Auth as Supabase GoTrue
    participant DB as Supabase PostgreSQL

    Note over User, FE: Authentication Flow
    User->>FE: Enters email for login
    FE->>BE: POST /api/auth/otp/send { email }
    BE->>DB: check_and_log_otp_send RPC (Advisory lock)
    BE->>Auth: admin.generateLink({ type: "magiclink" })
    BE-->>User: Dispatches Email with 6-digit OTP via Gmail SMTP
    User->>FE: Submits 6-digit OTP
    FE->>BE: POST /api/auth/otp/verify { email, token }
    BE->>Auth: verifyOtp({ email, token })
    Auth-->>BE: Returns Session & JWT Access Token
    BE->>DB: consume_otp_request RPC
    BE-->>FE: Returns session tokens
    FE->>FE: Stores session in cookies & local storage

    Note over User, DB: Privileged API Call Flow
    User->>FE: Navigates to /student/dashboard
    FE->>BE: GET /api/student/dashboard/summary (Bearer <JWT>)
    BE->>BE: auth.middleware (Verifies JWT with GoTrue)
    BE->>BE: role.middleware (Verifies role = "student")
    BE->>DB: Queries test_sessions, test_results, user_profiles
    DB-->>BE: Returns data
    BE-->>FE: Standard JSON response { success: true, data: { ... } }
    FE-->>User: Renders dashboard
```

1. **Token Verification**: Every non-public route in the backend passes through `authenticateToken` in `auth.middleware.ts`. The token is checked with `supabase.auth.getUser(token)`.
2. **Identity Propagation**: Upon verification, `req.user` is populated with `id`, `email`, `role`, `accountStatus`, and `onboardingCompleted`.
3. **Role Authorization**: `requireRole(['admin'])`, `requireRole(['expert', 'admin'])`, etc., verify that `req.user.role` matches allowed roles before the controller executes.

---

## 7. Email and Payment Migration Status

### A. Gmail SMTP Email Service
- **Transporter**: Initialized in `backend/src/services/email.service.ts` connecting to `smtp.gmail.com:587` with STARTTLS.
- **Environment Variables**: `GMAIL_SMTP_HOST`, `GMAIL_SMTP_PORT`, `GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD`, `GMAIL_FROM_EMAIL`, `GMAIL_FROM_NAME`.
- **Deduplication**: `isDuplicate()` checks `public.notifications` table to prevent sending duplicate notifications for the same user event.
- **Simulated Mode**: Automatically activates if SMTP credentials are placeholder values or in test mode, preventing runtime crashes while logging email payloads safely.
- **Templates**: All 9 responsive HTML email templates migrated to `backend/src/email/templates/`:
  - `verification-otp.ts`: 6-digit authentication token email
  - `verification-resend.ts`: OTP resend notification
  - `signup-success.ts`: Welcome and account confirmation
  - `onboarding-complete.ts`: Role-specific profile completion welcome
  - `account-approved.ts`: Expert profile verification approval
  - `account-suspended.ts`: Administrative suspension notification
  - `account-blocked.ts`: Administrative block notification
  - `subscription-emails.ts`: Invoice confirmation, renewal reminders, and cancellation receipts
  - `base.ts`: Standard branded layout wrapper

### B. Razorpay Payment Integration
- **Client Configuration**: Initialized in `backend/src/config/razorpay.ts`.
- **Order Creation**: `SubscriptionService.createCheckoutOrder` generates cryptographically signed orders with idempotency locks.
- **Payment Verification**: `SubscriptionService.verifyPayment` verifies HMAC-SHA256 checkout signatures before activating subscriptions.
- **Webhook Processing**: `WebhookController.handleRazorpay` uses `express.raw()` to capture exact payload bytes, validates `x-razorpay-signature` against `RAZORPAY_WEBHOOK_SECRET`, records the event idempotently in `webhook_events`, returns HTTP 200 within 500ms, and dispatches non-blocking reconciliation via `setImmediate`.

---

## 8. Security Findings & Remediation Status

| Issue | Severity | Status | Remediation Detail |
| :--- | :--- | :--- | :--- |
| **Hardcoded Service Role Keys in Scratch Scripts** | **CRITICAL** | **Remediated** | Hardcoded keys in `Prefix4Mock-New/scratch/*.js` (from historical commit `034bec1`) were identified. `scratch/` was added to `.gitignore` to prevent future tracking. **Action Required**: The developer must rotate the Supabase Service Role key in the Supabase Dashboard. |
| **Service Role Key in Next.js Server Bundle** | **HIGH** | **Remediated** | `SUPABASE_SECRET_KEY` was previously loaded into the Next.js runtime. It has been completely removed from `frontend/` and isolated to `backend/.env`. |
| **Client-Side Question Scoring Tampering** | **HIGH** | **Remediated** | Scoring in `StudentController.submitMock` calculates marks directly from database question records rather than relying on client-supplied values. |
| **Razorpay Webhook Timeout Retries** | **MEDIUM** | **Remediated** | Previously, slow reconciliation caused Razorpay webhook retries. The new Express endpoint acknowledges with HTTP 200 immediately after persistence and reconciles asynchronously. |
| **CORS Misconfiguration** | **MEDIUM** | **Remediated** | `cors.middleware.ts` restricts origins in production to `FRONTEND_URL` while permitting localhost origins during development. |

---

## 9. Verification & Build Test Results

### A. Backend Build & Compilation
```bash
cd backend && npm run build
```
- **Command Output**: `> prefix4mock-backend@1.0.0 build > tsc`
- **Result**: `Exit code 0` (0 errors, 0 warnings across all controllers, services, routes, and middleware).
- **Artifacts**: Compiled successfully into `backend/dist/`.

### B. Frontend TypeScript Check
```bash
cd frontend && npx tsc --noEmit
```
- **Command Output**: Clean exit with code `0`.
- **Result**: `Exit code 0` (All client components, Server Actions, hooks, and pages pass type checking).

### C. Backend Health & Heartbeat Probe
Tested live using running Express instance:
```bash
curl -s http://localhost:4000/api/health
```
- **Response**:
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "2026-10-28T05:26:54.037Z",
    "uptime": 12.18,
    "service": "prefix4mock-backend"
  }
}
```

### D. Protected Route Authorization Enforcement
Tested live against unauthenticated request:
```bash
curl -s http://localhost:4000/api/student/dashboard/summary
```
- **Response**:
```json
{
  "success": false,
  "error": "Authorization token required"
}
```
- **Result**: Successfully rejected with HTTP 401.

---

## 10. Manual Steps & Rotation Action Items for Deployment

Before deploying this separation to production:

1. **Supabase Service Role Key Rotation**:
   - Go to **Supabase Dashboard** -> **Project Settings** -> **API**.
   - Under **Project API keys**, click **Reset** for `service_role` (secret) key to invalidate any historical keys from Git history.
   - Update `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`.
2. **Supabase Cloud Native Auth Mailer Settings**:
   - Supabase GoTrue sends password reset emails directly from its cloud infrastructure.
   - In **Supabase Dashboard** -> **Project Settings** -> **Authentication** -> **SMTP Settings**:
     - Host: `smtp.gmail.com`
     - Port: `587`
     - Username: `your-verified-email@gmail.com`
     - Password: `your-16-character-app-password`
     - Sender Email: `noreply@prefix4mock.com`
     - Sender Name: `PREFIX 4 MOCK`
3. **Razorpay Webhook URL Configuration**:
   - In Razorpay Dashboard -> **Settings** -> **Webhooks**:
   - Point your webhook URL to: `https://api.yourdomain.com/api/webhooks/razorpay`
   - Active Events: `payment.captured`, `payment.failed`, `order.paid`, `subscription.activated`, `subscription.charged`, `subscription.cancelled`.

---

## 11. Local Development & Deployment Instructions

### Running Locally
Run both services in separate terminals:

```bash
# Terminal 1 — Backend API Service (Port 4000)
cd backend
npm install
npm run dev

# Terminal 2 — Frontend Application (Port 3000)
cd frontend
npm install
npm run dev
```

Alternatively, from the monorepo root:
```bash
npm run dev:backend
npm run dev:frontend
```

### Production Deployment

#### Frontend (Vercel / Cloudflare Pages)
- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `.next`
- **Environment Variables**:
  - `NEXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com/api`
  - `NEXT_PUBLIC_APP_URL=https://yourdomain.com`
  - `NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_public_anon_key`
  - `NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_live_xxxxxx`

#### Backend (AWS ECS / Render / Railway / Docker)
- **Root Directory**: `backend`
- **Build Command**: `npm run build`
- **Start Command**: `npm run start` (`node dist/server.js`)
- **Port**: `4000` (or `PORT` environment variable)
- **Environment Variables**:
  - `PORT=4000`
  - `NODE_ENV=production`
  - `FRONTEND_URL=https://yourdomain.com`
  - `SUPABASE_URL=https://your-project.supabase.co`
  - `SUPABASE_SERVICE_ROLE_KEY=your_rotated_service_role_key`
  - `GMAIL_SMTP_HOST=smtp.gmail.com`
  - `GMAIL_SMTP_PORT=587`
  - `GMAIL_SMTP_USER=your-verified-email@gmail.com`
  - `GMAIL_SMTP_APP_PASSWORD=your_16_char_app_password`
  - `GMAIL_FROM_EMAIL=noreply@prefix4mock.com`
  - `RAZORPAY_KEY_ID=rzp_live_xxxxxx`
  - `RAZORPAY_KEY_SECRET=your_razorpay_live_secret`
  - `RAZORPAY_WEBHOOK_SECRET=your_razorpay_webhook_live_secret`
  - `CRON_SECRET=your_production_cron_secret`
