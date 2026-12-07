# PHASE P2C.4B.2E — DEDICATED ADMIN KYC RBAC ISOLATION REPORT
## Backend Authorization Hardening — No Permission Seeding or Activation

**Target Repository:** `/Users/apple/Desktop/Prefix4Mock-New`  
**Phase Scope:** Enforce independent `PAYOUT_KYC_VIEW` authorization on read-only Admin Partner KYC Queue & Detail routes and controller, isolating KYC visibility from `PAYOUT_READ` / `settlement_operator` (`ZERO` permission seeding, `ZERO` DB migrations, `ZERO` staging DML, `ZERO` production modifications)  
**Completion Timestamp:** `2026-12-06T19:56:00+05:30` (local IST)  
**P2C.4B.2E Acceptance Verdict:** **`COMPLETE`** *(within authorized unseeded/isolated boundaries; staging RBAC seeding [Gate 4], live concurrency [Gate 5], `BDR-01`–`BDR-10`, and Admin KYC mutations/activation remain **`NOT AUTHORIZED`** / **`BLOCKED`**)*

---

## 1. Security Finding & Root Cause

- **Finding:** Prior read-only KYC endpoints (`GET /api/admin/partners/kyc` and `GET /api/admin/partners/kyc/:profileId`) required `PAYOUT_CAPABILITIES.PAYOUT_READ` in [admin-partner-kyc.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin-partner-kyc.routes.ts) and [admin-partner-kyc.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin-partner-kyc.controller.ts).
- **Root Cause & Least-Privilege Risk:** In [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts#L69-L73), `ROLE_CAPABILITY_MATRIX.settlement_operator` intentionally grants `[PAYOUT_READ, PAYOUT_SETTLE]` while explicitly withholding `PAYOUT_KYC_VIEW` (`"settlement_operator CANNOT approve/reject payouts or view/verify KYC"`). Binding KYC routes to `PAYOUT_READ` allowed settlement operators or `PAYOUT_READ`-only grants to view Partner KYC queues and masked tax/bank details.

---

## 2. Existing Capability-Definition Inspection ([payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts))

Confirmed canonical capability & resolution logic without creating duplicate capabilities or database seeds:
- **Canonical Constant:** `PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW = "PAYOUT_KYC_VIEW"` (`line 9`).
- **Role Matrix:**
  - `financial_reviewer`: includes `PAYOUT_KYC_VIEW`
  - `financial_approver`: includes `PAYOUT_KYC_VIEW`
  - `super_admin`: includes `PAYOUT_KYC_VIEW` (all 9 capabilities, subject to explicit deny & Two-Actor verification rules)
  - `settlement_operator`: `[PAYOUT_READ, PAYOUT_SETTLE]` ONLY (**excludes `PAYOUT_KYC_VIEW`**)
  - Generic `admin` / `partner` / `expert` / `student`: **`[]` (`0` capabilities)**
- **Fail-Closed Resolution:** `assertHasCapabilities(userId, required)` checks logical AND across required capabilities; `getUserAuthorizationContext` prioritizes `user_permissions (effect='deny')` over role/allow grants and returns `capabilities: []` on missing IDs or DB errors.

---

## 3. Exact Files Modified / Created

| File | Action | Purpose |
|---|---|---|
| [admin-partner-kyc.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin-partner-kyc.routes.ts) | **MODIFIED** | Switched both `GET /` and `GET /:profileId` route guards from `PAYOUT_READ` to `PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW` |
| [admin-partner-kyc.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin-partner-kyc.controller.ts) | **MODIFIED** | Replaced `assertTrustedPayoutReaderContext` with `assertTrustedKycViewerContext`, enforcing canonical UUID format (`PayoutUuidSchema`), `req.user.id === req.payoutAuth.userId`, and `PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW` |
| [admin-partner-kyc-rbac-p2c4b2e.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-partner-kyc-rbac-p2c4b2e.test.ts) | **CREATED** | Dedicated isolated matrix suite (11 tests) verifying every actor/role/deny/DB-failure/tamper scenario against registered route handlers & controller |
| [admin-partner-kyc-p2c4b2c.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-partner-kyc-p2c4b2c.test.ts) | **MODIFIED** | Updated KYC queue/detail mocked capability expectations to `PAYOUT_KYC_VIEW` |
| [admin-partner-kyc-p2c4b2d.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-partner-kyc-p2c4b2d.test.ts) | **MODIFIED** | Updated KYC minimization mocked capability expectations to `PAYOUT_KYC_VIEW` |
| [PHASE_P2C4B2E_DEDICATED_KYC_RBAC_ISOLATION_REPORT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C4B2E_DEDICATED_KYC_RBAC_ISOLATION_REPORT.md) | **CREATED** | This authorization hardening & compliance report |

*(Preserved untouched: `payout-rbac.service.ts`, `payout-auth.middleware.ts`, `admin-partner-kyc.service.ts` DTO minimization, `backend/prisma/schema.prisma`, `supabase/migrations/`, and `.env`.)*

---

## 4–5. Route Middleware & Controller Authorization Changes

- **Queue Route (`GET /api/admin/partners/kyc`):**
  `...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW)` -> `adminPartnerKycReadLimiter.middleware` -> `AdminPartnerKycController.listKycQueue`
- **Detail Route (`GET /api/admin/partners/kyc/:profileId`):**
  `...requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW)` -> `adminPartnerKycReadLimiter.middleware` -> `AdminPartnerKycController.getKycDetail`
- **Controller Defense-in-Depth (`assertTrustedKycViewerContext`):**
  - Verifies non-empty valid canonical UUIDs for both `req.user.id` and `req.payoutAuth.userId` (`PayoutUuidSchema`), exact case-insensitive equality (`req.user.id === req.payoutAuth.userId`), and explicit `PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW` membership.
  - Missing/forged/mismatched context returns `403 INSUFFICIENT_PAYOUT_PERMISSION` (`"Forbidden: Insufficient payout permissions (missing: PAYOUT_KYC_VIEW)."`), while retaining `Cache-Control: no-store` headers and omitting any KYC response payload.

---

## 6. Before / After Authorization Matrix (`GET /api/admin/partners/kyc*`)

| Actor / Permission State | Before (`PAYOUT_READ`) | After (`PAYOUT_KYC_VIEW`) | Status Code on Denial |
|---|---|---|---|
| `financial_reviewer` (`PAYOUT_KYC_VIEW`) | Allowed | **ALLOWED (`200`)** | — |
| `financial_approver` (`PAYOUT_KYC_VIEW`) | Allowed | **ALLOWED (`200`)** | — |
| `super_admin` (explicit authorized cap, no deny) | Allowed | **ALLOWED (`200`)** *(Two-Actor rules unchanged)* | — |
| Generic Admin (`roles.code = 'admin'` only) | Denied (`403`) | **DENIED** | `403 INSUFFICIENT_PAYOUT_PERMISSION` |
| `settlement_operator` (`PAYOUT_READ`, `PAYOUT_SETTLE`) | **Allowed (Risk)** | **DENIED (Fixed)** | `403 INSUFFICIENT_PAYOUT_PERMISSION` |
| User with explicit `PAYOUT_READ` only | **Allowed (Risk)** | **DENIED (Fixed)** | `403 INSUFFICIENT_PAYOUT_PERMISSION` |
| `partner` / `expert` / `student` | Denied (`403`) | **DENIED** | `403` |
| Missing Authentication (`req.user` absent) | Denied (`401`) | **DENIED** | `401` |
| Explicit `deny` override on `PAYOUT_KYC_VIEW` | Denied if denied `READ` | **DENIED** | `403 INSUFFICIENT_PAYOUT_PERMISSION` |
| RBAC DB Lookup Error | Denied (`403`) | **DENIED (Fail-Closed)** | `403 INSUFFICIENT_PAYOUT_PERMISSION` |
| Missing/Malformed/Forged `req.payoutAuth` or `PAYOUT_READ` query/body tamper | Denied (`403`) | **DENIED** | `403 INSUFFICIENT_PAYOUT_PERMISSION` |

---

## 7–8. Test & TypeScript Verification Results

*(All authorization checks executed against isolated/mocked RBAC & repository dependencies; zero live staging DB calls or seeds used.)*

| Check / Suite | Scope & Mock Type | Classification | Outcome |
|---|---|---|---|
| `cd backend && npx tsc --noEmit -p tsconfig.json` | Backend static TypeScript compilation | **`PASS`** | Exited `0`, `0` errors |
| `npx tsx src/tests/admin-partner-kyc-rbac-p2c4b2e.test.ts` | Dedicated Isolated KYC RBAC Isolation Suite (`PAYOUT_KYC_VIEW` matrix across route middleware + controller + forged payload + DB error + deny override) | **`PASS`** | **`11 PASSED, 0 FAILED`** |
| `npx tsx src/tests/admin-partner-kyc-p2c4b2d.test.ts` | Isolated Data-Minimization & Hardening Suite (`P2C.4B.2D`) | **`PASS`** | **`8 PASSED, 0 FAILED`** |
| `npx tsx src/tests/admin-partner-kyc-p2c4b2c.test.ts` | Isolated Read-Only KYC Queue & Detail Suite (`P2C.4B.2C`) | **`PASS`** | **`14 PASSED, 0 FAILED`** |
| `npx tsx src/tests/payout-two-actor-rbac-p2c4b2b.test.ts` | Isolated Two-Actor RBAC Guard Suite (`P2C.4B.2B`) | **`PASS`** | **`7 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-payout-profile-p2c4b1.test.ts` | Mocked Repo DB + Real `backend/.env` Crypto (`P2C.4B.1`) | **`PASS`** | **`8 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-payout-security-foundation-p2c4a1.test.ts` | Isolated Unit + Ephemeral Crypto (`P2C.4A.1`) | **`PASS`** | **`13 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-payout-security-hardening-p2c4a2.test.ts` | Isolated Hardening Suite (`P2C.4A.2`) | **`PASS`** | **`15 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-security-phase3.test.ts` | Hermetic Mocked Partner Auth & Isolation | **`PASS`** | **`19 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-payout-foundation-p2c2b.test.ts` | Hermetic Mocked P2C.2B Ledger & Scenarios A–G | **`PASS`** | **`8 PASSED, 0 FAILED`** |
| Live Staging DML, RBAC Seed & Concurrency | Staging `oeqhtwianluoghquplkl` | **`NOT RUN`** | Gate 4 & Gate 5 **`NOT AUTHORIZED`** |

---

## 9–11. Explicit Scope & Prohibition Confirmations

- **No staging permission seeds or operators created:** Confirmed — `0` `permissions`, `role_permissions`, `user_permissions`, or operator accounts created or altered (`staging remains 0 seeded payout permissions, failing closed`).
- **No live staging DML or concurrency tests ran:** Confirmed — all tests use hermetic/mocked store overrides cleanly without staging DB writes.
- **Production not accessed or modified:** Confirmed — zero production connections, secrets, migrations, or feature activations performed.

---

## 12. Remaining Blockers & Activation Requirements

1. **Gate 4 (Authorized Staging Permission Seeding & Synthetic Operators):** Required before live staging UAT (`PAYOUT_KYC_VIEW` seeded & assigned to dedicated `financial_reviewer`/`financial_approver` accounts).
2. **Gate 5 (Authorized Live Staging Concurrency & DML Tests):** Required to live-test PostgreSQL rate limiting, `FOR UPDATE` locking, and append-only audit enforcement.
3. **`BDR-07` & `BDR-01`–`BDR-10` Approvals (`financial_policy_registry = 0`):** Required before implementing mutating P2C.4B.2 endpoints (`verify`, `reject`, `reveal`), SLA policies, or production activation.

**Final Verdict: `COMPLETE`** *(Dedicated `PAYOUT_KYC_VIEW` isolation enforced across Admin KYC routes and controller; `PAYOUT_READ` / `settlement_operator` denied; **`103/103` assertions passing across 9 suites + `tsc` `0` errors**).*
