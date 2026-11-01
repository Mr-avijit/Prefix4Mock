# Prefix4Mock — Enterprise Assessment Platform

Prefix4Mock is an enterprise online assessment and mock examination platform supporting Students (Classes 5–12), Aspirants (Competitive exams such as UPSC, WBJEE, JEE, NEET), Subject Experts, and System Administrators.

The project is structured with a strict separation between **Frontend** (Next.js 16 Presentation Layer) and **Backend** (Dedicated Node.js Express & TypeScript API Service).

---

## 🏗️ Architecture Overview

```
Prefix4Mock-New/
├── frontend/             # Next.js 16 App Router (Client Presentation & UI)
│   ├── app/              # Routes, Pages, Dashboards (Student, Aspirant, Expert, Admin)
│   ├── components/       # Modular UI Components, Radix UI, Framer Motion
│   ├── lib/              # API Client (api-client.ts), Supabase Browser Client
│   ├── public/           # Static Assets, Fonts & Media
│   ├── .env.example      # Browser-safe public variables template
│   └── package.json
│
├── backend/              # Standalone Node.js & Express TypeScript Service
│   ├── src/
│   │   ├── config/       # Supabase Admin/RLS Clients, Razorpay, Environment
│   │   ├── controllers/  # Auth, Student, Aspirant, Expert, Admin, Subscription, etc.
│   │   ├── email/        # Nodemailer Gmail SMTP & 9 Responsive HTML Templates
│   │   ├── middleware/   # Bearer JWT Auth, Role-Based Access Control, CORS, Error
│   │   ├── routes/       # Central Router mounting all domain sub-routers (/api/*)
│   │   ├── services/     # Mock, Analytics, Control Room, Subscription, Coupons, School
│   │   ├── types/        # TypeScript Interfaces & Database Mappings
│   │   └── utils/        # Standardized Response, Logging & Crypto
│   ├── .env.example      # Server-only secrets & credentials template
│   └── package.json
│
├── supabase/             # 34 Database Migrations, Schema, RLS & Seed Functions
├── docs/                 # Separation Report & Technical Documentation
├── .gitignore            # Security rules excluding all secrets and build output
└── README.md             # This guide
```

---

## 🚀 Quick Start (Local Development)

### Prerequisites

- **Node.js**: `v20.x` or later (tested on `v24.15.0`)
- **npm**: `v10.x` or later
- **Supabase Account**: With PostgreSQL project provisioned
- **Gmail Account**: With App Password generated for SMTP email delivery

---

### 1. Backend Setup

1. Navigate to the backend directory and install dependencies:
   ```bash
   cd backend
   npm install
   ```

2. Create `.env` from template:
   ```bash
   cp .env.example .env
   ```

3. Populate `.env` with your actual Supabase and Gmail SMTP credentials:
   ```env
   PORT=4000
   NODE_ENV=development
   FRONTEND_URL=http://localhost:3000

   # Supabase Credentials (from Supabase Dashboard -> Project Settings -> API)
   SUPABASE_URL=https://your-project-ref.supabase.co
   SUPABASE_PUBLISHABLE_KEY=your_public_anon_key
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_secret_key

   # Gmail SMTP Configuration
   GMAIL_SMTP_HOST=smtp.gmail.com
   GMAIL_SMTP_PORT=587
   GMAIL_SMTP_USER=your-verified-email@gmail.com
   GMAIL_SMTP_APP_PASSWORD=your_16_char_app_password
   GMAIL_FROM_EMAIL=noreply@prefix4mock.com
   GMAIL_FROM_NAME=PREFIX 4 MOCK

   # Razorpay Credentials
   RAZORPAY_KEY_ID=rzp_test_xxxxxx
   RAZORPAY_KEY_SECRET=your_razorpay_secret
   RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
   ```

4. Start the backend development server:
   ```bash
   npm run dev
   ```
   *The backend runs on [http://localhost:4000](http://localhost:4000). Verify via `curl http://localhost:4000/api/health`.*

---

### 2. Frontend Setup

1. Open a new terminal, navigate to `frontend` and install dependencies:
   ```bash
   cd frontend
   npm install
   ```

2. Create `.env` from template:
   ```bash
   cp .env.example .env
   ```

3. Configure public variables (**Safe for browser exposure only**):
   ```env
   NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_public_anon_key
   NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_xxxxxx
   ```
   > ⚠️ **SECURITY WARNING**: Never add `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, or SMTP passwords to `frontend/.env`.

4. Start the frontend development server:
   ```bash
   npm run dev
   ```
   *The frontend runs on [http://localhost:3000](http://localhost:3000).*

---

### 3. Monorepo Root Commands

From the project root (`Prefix4Mock-New/`), you can execute:

| Command | Description |
| :--- | :--- |
| `npm run dev:backend` | Start Express backend on `:4000` |
| `npm run dev:frontend` | Start Next.js frontend on `:3000` |
| `npm run build:backend` | Compile backend TypeScript (`tsc`) |
| `npm run build:frontend` | Build production Next.js bundle |
| `npm run build` | Build both backend and frontend |

---

## 🔒 Security Architecture

1. **Strict Key Isolation**:
   - The Supabase Service Role key is strictly loaded in `backend/` and never referenced or accessible in `frontend/`.
   - Razorpay secret key and webhook HMAC signing key exist only in `backend/`.
   - Gmail SMTP credentials run strictly server-side through Nodemailer in `backend/`.
2. **Bearer Token Authentication**:
   - The frontend holds the user session via Supabase GoTrue and passes `Authorization: Bearer <access_token>` on API requests.
   - The backend `authenticateToken` middleware verifies the JWT with Supabase GoTrue and injects `req.user` (`id`, `email`, `role`, `accountStatus`).
3. **Role-Based Access Control (RBAC)**:
   - Protected routes enforce role membership: `requireRole(['admin'])`, `requireRole(['expert', 'admin'])`, `requireRole(['student', 'admin'])`, etc.
   - Frontend route guards are treated purely as UX helpers; all security boundaries are strictly enforced on the Express backend.

---

## 🚢 Deployment Guidelines

### Frontend Deployment (e.g., Vercel, Netlify, Cloudflare Pages)

1. Root directory: `frontend/`
2. Build command: `npm run build`
3. Output directory: `.next`
4. Set environment variables in the hosting provider dashboard:
   - `NEXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com/api`
   - `NEXT_PUBLIC_APP_URL=https://yourdomain.com`
   - `NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_public_anon_key`
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_live_xxxxxx`

### Backend Deployment (e.g., AWS ECS, Render, Railway, DigitalOcean App Platform)

1. Root directory: `backend/`
2. Build command: `npm run build`
3. Start command: `npm run start` (executes `node dist/server.js`)
4. Set environment variables:
   - `PORT=4000`
   - `NODE_ENV=production`
   - `FRONTEND_URL=https://yourdomain.com`
   - `SUPABASE_URL=https://your-project-ref.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY=your_secret_service_role_key`
   - `GMAIL_SMTP_*` (Gmail SMTP user & 16-character App Password)
   - `RAZORPAY_*` (Live Key ID, Secret & Webhook Secret)

---

## 📖 Documentation

- **Full Forensic Separation Report**: [`docs/FRONTEND_BACKEND_SEPARATION_REPORT.md`](docs/FRONTEND_BACKEND_SEPARATION_REPORT.md)
- **Database Migrations**: [`supabase/migrations/`](supabase/migrations/)
