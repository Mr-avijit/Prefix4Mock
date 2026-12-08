# PREFIX4MOCK — P22.7 RELEASE CANDIDATE REGRESSION REPORT

**Phase:** P22 — External Dependency Resolution & Production Release Candidate  
**Git Baseline:** Preserved cleanly (`M frontend/components/landing/Hero.tsx` P21.1 fix + P21/P22 reports only; zero unrequested code changes in P22)

---

## 1. Evidence Scope Separation

- **Offline / Mocked / Express Integration Tests:** Local unit, AST/SQL parser, and in-process Express tests (`DB` calls in `deep-internal-integration-audit.test.ts` fall back cleanly when staging host `db.oeqhtwianluoghquplkl.supabase.co:5432` is offline inside the sandbox).
- **Isolated Browser Tests:** Real headless Chromium (`chromium-1254`) driven via [verify_p21_responsive.mjs](file:///Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd/scratch/verify_p21_responsive.mjs) against production `next start -p 3113` and local Express `:4000`.
- **Live Staging Read-Only Audit:** `node supabase/scripts/run_migrations.js --dry-run` executed outside sandbox (read-only audit mode; `0` DB mutations).
- **Live Staging Authenticated / Distributed / Gateway E2E:** `BLOCKED` / `NOT EXECUTED`.

---

## 2. Backend Verification Results (Executed in P22)

| Check / Suite | Evidence Category | Result | Details |
| :--- | :--- | :---: | :--- |
| `cd backend && npx tsc --noEmit` | Static Typecheck | **PASS** | `Exit 0` |
| `cd backend && npx prisma validate` | Static Schema Check | **PASS** | `The schema at prisma/schema.prisma is valid` |
| `deep-internal-integration-audit.test.ts` | Local Express / Integration | **PASS** | **11/11 PASS** (Admin wallet block, school DB filters/PUT/PATCH, coupon role filter, SSE 403/isolation) |
| `test-phase-5-student-library-wallet.ts` | Offline / Mocked Integration | **PASS** | **15/15 PASS** (Dashboard wallet isolation, library visibility, paywalls, download policies) |
| `test-phase8-payment-integration-readiness.ts` | Offline / Mocked Integration | **PASS** | **30/30 PASS** (Order creation, HMAC, idempotency, state transitions, secret redaction, recon) |
| `cross-system-integration-p11.test.ts` | Local Express / Integration | **PASS** | **10/10 PASS** (`/api/webhooks/razorpay` raw HMAC, Mode A suspend, clawback, CSRF, AAD encryption) |
| `admin-security-remediation-partner-cleanup-p13.test.ts` | Offline / Mocked Integration | **PASS** | **5/5 PASS** (Advisory lock `$executeRawUnsafe`, rate-limit 503 failover, FinOps RBAC, partner cleanup) |
| `staging-remediation-migration-readiness-p15.test.ts` | Offline SQL & RBAC | **PASS** | **9/9 PASS** (`0079`/`0080`/`0081` plan parsing, `CONCURRENTLY` guard, Two-Actor RBAC, raw webhook/cron) |
| `staging-remediation-hardening-p17.test.ts` | Offline Hardening | **PASS** | **5/5 PASS** (`DIRECT_URL`/PgBouncer rejection, strict TLS, `parseAllowedOrigins`, CORS, FinOps perf) |
| `test-subscription-lifecycle-revocation.ts` | Offline Lifecycle / Cron | **PASS** | **25/25 PASS** (Cancellation, expiry, suspension, grace period, paywall, role isolation, cron cleanup) |

**Backend Subtotal:** **110/110** test assertions passed across 8 executed suites (`0` failed, `0` skipped) + `tsc` & `prisma validate` passed.

---

## 3. Frontend Verification Results (Executed in P22)

| Check / Suite | Evidence Category | Result | Details |
| :--- | :--- | :---: | :--- |
| `cd frontend && npx tsc --noEmit` | Static Typecheck | **PASS** | `Exit 0` |
| `cd frontend && npx eslint components/landing/Hero.tsx` | Targeted ESLint | **PASS** | `0` errors (`2` pre-existing warnings at lines 30 & 155) |
| `cd frontend && npm run build` | Production Bundle | **PASS** | `161/161` static/dynamic pages compiled cleanly (`BypassSandbox: true`, `13s`) |
| `deep-internal-integration-ui.test.tsx` | Offline React SSR / DOM | **PASS** | **7/7 PASS** (`DashboardWalletWidget`, `AdminWalletView`, `useWalletRealtime`, Schools, Admin More, Coupons) |
| `admin-sidebar-cleanup-p13.test.tsx` | Offline UI Security | **PASS** | **3/3 PASS** (Sidebar cleanup, 403/503/200 FinOps & KYC views) |
| `partner-workspace-ui-p4.test.tsx` | Offline UI Security | **PASS** | **6/6 PASS** (Partner-only vs Mode B nav, wallet hiding, no fake balances, fail-closed fetches) |
| `cross-system-integration-p11.test.tsx` | Offline Proxy / UI Contract | **PASS** | **6/6 PASS** (`backend-proxy`, raw webhook proxy, `SubscriptionManagementClient`, FinOps, Mode A) |
| `admin-financial-operations-ui-p7.test.tsx` | Offline RBAC UI | **PASS** | **5/5 PASS** (Generic Admin 403 block, overview metrics, read-only recon/policy/KYC/audit tabs) |
| `admin-subscription-payment-ops-ui-p10.test.tsx` | Offline Payment Ops UI | **PASS** | **3/3 PASS** (`PASSED`/`FAILED`/`BLOCKED` states, masked PII, `PAYOUT_READ` guard) |
| `admin-billing-integrity-ui-p9.test.tsx` | Offline Billing UI | **PASS** | **3/3 PASS** (Billing/Invoices integrity tab, `PAYOUT_READ` block, `no-store` credentials) |
| `admin-partner-designation-ui-p3.test.tsx` | Offline Designation & Routes | **PASS** | **3/3 PASS** (Mode A/B modal tabs, conflict alerts, `/partner` route protection) |

**Frontend Subtotal:** **36/36** UI test assertions passed across 8 executed suites (`0` failed, `0` skipped) + `tsc`, `eslint`, and `next build` (`161/161` routes) passed.

---

## 4. Browser & Live Staging Verification Results

| Check | Evidence Category | Result | Details |
| :--- | :--- | :---: | :--- |
| 6-Viewport Responsive Layout (`/` & `/?auth=required`) | Isolated Playwright Chromium | **PASS** | **12/12 PASS** across `1440`, `1280`, `768`, `430`, `390`, `360` (`0px` overflow, `0` page errors, `0` HTTP `5xx`); P21 overflow fix preserved |
| Read-Only Migration Audit (`run_migrations.js --dry-run`) | Live Staging Read-Only Check | **BLOCKED** | Strict TLS halted (`self-signed certificate in certificate chain`) due to missing `DIRECT_URL` + `DB_SSL_ROOT_CERT` (`APP-02`) |
| Authenticated 9-Identity Multi-Role Browser UAT | Live Staging Browser UAT | **BLOCKED** | Provisioned OTP/OAuth accounts & `APP-04` operators unavailable |
| Distributed Multi-Worker Redis Wallet SSE | Distributed Infrastructure | **BLOCKED** | No approved Redis infrastructure/dependency/endpoint |
| Live PG17 Replay / Rollback / Staging `0079–0081` | Database Recovery & DDL | **BLOCKED / NOT EXECUTED** | No local PG17/Docker (`APP-01`); pending `APP-02`–`APP-07` |
| Live Razorpay Test Mode Checkout, Webhooks & Cron | Live Gateway & Cron | **NOT EXECUTED** | Pending `APP-08`, `APP-09`, `APP-10` & HTTPS callback |
