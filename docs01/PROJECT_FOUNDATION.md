# Prefix 4 Mock New — Project Foundation Spec

## 1. Project Purpose
The **PREFIX 4 MOCK** platform is a modern, high-performance, academic, and enterprise-grade Mock Test Platform rebuilt from the ground up to replace the legacy PHP/HTML/JS implementation. The platform serves:
* **Students**: To practice mock exams, track performance, and analyze subject strengths.
* **Aspirants**: To prepare for niche exams with structured test runs, schedules, and analytics.
* **Experts**: To author questions (Question Builder), schedule live mock exams (Mock Scheduler), and review platform performance.
* **Admins**: To manage users, review content, define taxonomy, publish mocks, and control global settings.

---

## 2. Old vs. New Project Boundary
* **Legacy Production-Reference Project (`Prefix-Mock Test`)**:
  * **Status**: Read-Only.
  * **Allowed Actions**: Code inspection, UI/UX structure audits, route behavior mapping, database schema referencing.
  * **Forbidden Actions**: Do NOT modify, delete, rename, or move any file in `Prefix-Mock Test`. Do NOT commit or push changes here.
* **New Platform Project (`Prefix 4 Mock New`)**:
  * **Status**: Active Workspace.
  * **Allowed Actions**: Full creation, modifications, package installation, refactoring, and directory structure design.
  * **Focus**: Rebuild all features using clean, modern architecture; do not mix legacy PHP or old spaghetti JS/HTML scripts.

---

## 3. Technology Stack
* **Framework**: Next.js (App Router, Turbopack)
* **Frontend Library**: React 19 + TypeScript
* **Styling**: Tailwind CSS (v4 structure or version established) + Vanilla CSS (where custom transitions/effects are required)
* **Component Kit**: shadcn/ui (Radix Primitives)
* **Icon System**: `@animateicons/react` (for micro-animations on interactive actions) and Lucide Icons (fallback/static)
* **Toasts**: `react-hot-toast` (success, error, warning, info, loading states)
* **Animations**: Framer Motion / Motion + CSS transitions
* **Future Backend**: Supabase (PostgreSQL, Auth, Storage, Realtime, RLS)

---

## 4. Folder Architecture
The new project uses a clean and scalable Next.js structure:
```text
app/
├── (public)/                 # Landing page, public routes
├── auth/                     # Login, Registration, Password Reset, Verification (Google/OTP)
├── student/                  # Student Dashboard (tests, performance, bookmarks, profile)
├── aspirant/                 # Aspirant Dashboard (preparations, analytics, subscriptions)
├── expert/                   # Expert Dashboard (Question Builder, Mock Scheduler, Q-Bank)
├── admin/                    # Admin Control Room (Taxonomy, User Management, Mocks control)
├── api/                      # Next.js API Routes (Supabase clients, utility endpoints)
components/
├── ui/                       # shadcn/ui primitive components
├── layout/                   # Navbar, Footer, Sidebar, Shell layouts
├── landing/                  # Landing page sections (Hero, Features, Pricing)
├── auth/                     # Auth forms, Google login buttons, OTP inputs
├── student/                  # Student-specific dashboard components
├── aspirant/                 # Aspirant-specific dashboard components
├── expert/                   # Question builders, schedule wizard components
├── admin/                    # Admin tables, audit logs, system control modules
├── mock/                     # Mock exam run layout, timer, question switcher
└── shared/                   # Custom buttons, charts, skeletons, modal wrappers
lib/
├── supabase/                 # Supabase client instances (client.ts, server.ts, types.ts)
├── utils/                    # Tailwind merges, formatters, and helpers
├── constants/                # Menu configs, metadata, taxomony listings
└── validations/              # Zod validation schemas (forms, auth, builders)
types/                        # TypeScript type definitions (auth.ts, mock.ts, question.ts)
```

---

## 5. Design System Foundation
* **Theme**: Modern Dark-First
* **Color Tokens**:
  * **Backgrounds**: Deep Navy (`#030712`, `#0B1329`)
  * **Surfaces**: Translucent dark panels, glassmorphism cards (`#111827` with backdrop-filter)
  * **Primary Accents**: Blue / Indigo gradients (`#3B82F6` to `#6366F1`)
  * **Borders**: Thin, soft border lines (`rgba(255, 255, 255, 0.08)`)
  * **Typography**: Clean sans-serif hierarchy (e.g., Inter, Outfit, or Roboto)
* **Feel**: Serious, trustable, professional EdTech SaaS interface. Avoid bright glowing halos or excessive/slow transition delays.

---

## 6. Component Conventions
* Keep components focused, typed, and modular.
* Use `@/components` absolute imports.
* Separate large layout containers from reusable sub-components.
* Avoid inline styles; leverage Tailwind classes and utility wrappers.
* Every interactive component must define states: `idle`, `hover`, `focus-visible`, `active`, `disabled`, and `loading`.

---

## 7. State Management Strategy
* **Local State**: Use standard React `useState` / `useReducer` for local module logic (e.g., Modal open states, dropdown selections).
* **Router/URL State**: Leverage Next.js search parameters for dashboard tab filters, search terms, and paginations (enables link-sharing).
* **Server State**: Next.js Server Components and Server Actions for data fetching and mutations.
* **Global Context**: Minimal usage of React Context where necessary (e.g., Auth state, global toast coordination). Avoid importing Redux or complex global stores unnecessarily.

---

## 8. Notification Strategy
* Standard Toast Library: `react-hot-toast`.
* All mutations (Save, Delete, Publish, Auth) must show a loading state first, followed by a success/error toast.
* Never run background operations silently when triggered by user actions.

---

## 9. Loading Strategy
* Establish Skeleton loaders for card list views, statistics panels, and table data.
* Buttons must switch to a disabled loading state (`isLoading=true`) with a spinner icon during form submission.
* Modals must disable interaction while async processes are resolving.

---

## 10. Responsive Strategy
* Target standard break points: mobile (320px - 480px), tablet (768px - 820px), desktop (1024px+).
* Ensure question builder panels, schedules, and test screens wrap cleanly on tablet and mobile layouts without clipping.
* Clicking elements must be finger-friendly on touch displays (minimum size 44px).

---

## 11. Supabase Integration Strategy
* **Boundary (`lib/supabase/`)**:
  * `client.ts` - Browser-safe client.
  * `server.ts` - Next.js Server Component/Route client.
  * `types.ts` - Generated database typings.
* **Environment variables**: Use `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
* **Data Flow**: Ready to switch from local mockup stores to Supabase bindings without restructuring dashboard layouts.

---

## 12. Environment Strategy
* Local `.env` and `.env.local` must remain gitignored.
* Do NOT check in Supabase secrets, keys, or database credentials.
* Include `.env.example` defining expected environment variables.

---

## 13. Development Rules
* Enable strict TypeScript checks.
* Avoid `any` type definitions and `@ts-ignore` bypasses unless structurally justified and documented.
* Keep imports clean and run builds locally before code pushes.

---

## 14. Forbidden Actions
* ❌ NEVER edit or modify files in `Prefix-Mock Test`.
* ❌ Do not write Prisma, Redis, NestJS, Socket.io, or other unapproved dependency setups.
* ❌ Do not seed local databases or run MySQL/PostgreSQL migration scripts during this foundation phase.
* ❌ Do not write fake credentials or mock auth backends that pretend to communicate with Supabase.

---

## 15. Future Implementation Roadmap
1. **Foundation**: Build config files, basic theme layouts, layout containers.
2. **Landing Page**: Modernize legacy page into Next.js App Router public layout.
3. **Auth Screen flow**: Recreate login/signup modals and forms using Tailwind.
4. **Dashboards**: Create layout shells for Student, Aspirant, Expert, and Admin roles.
5. **Core Feature modules**: Rebuild Question Builder, Schedule Wizards, and Exam Runner.
6. **Supabase Binding**: Connect auth, schema, and live realtime endpoints.
