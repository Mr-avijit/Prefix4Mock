# PHASE P2C.4B.2D — ADMIN KYC API DATA-MINIMIZATION & SECURITY HARDENING REPORT
## Read-Only Security Audit & Minimal Source-Level Remediation

**Target Repository:** `/Users/apple/Desktop/Prefix4Mock-New`  
**Audit & Hardening Scope:** Focused data-minimization & security review of read-only `GET /api/admin/partners/kyc` and `GET /api/admin/partners/kyc/:profileId` (`P2C.4B.2C`), with minimal source-level hardening and isolated verification (`ZERO` state-changing KYC routes, `ZERO` migrations, `ZERO` `.env`/secret changes, `ZERO` RBAC seeds, `ZERO` staging DML, `ZERO` production changes)  
**Completion Timestamp:** `2026-12-06T19:48:00+05:30` (local IST)  
**P2C.4B.2D Completion Verdict:** **`COMPLETE`** *(within authorized read-only scope; Gate 4, Gate 5, and Production remain **`NOT AUTHORIZED — NOT EXECUTED`** / **`NOT MODIFIED`**)*

---

## 1. Scope & Authorization Compliance

| Scope / Gate | State | Compliance Verified |
|---|---|---|
| Staging Migration `0078` & Two-Actor Guard | Completed (`P2C.4B.2B`) | Preserved intact (`reviewed_by !== verified_by`, `authorizeTwoActorVerification`) |
| P2C.4B.2D Security Audit & Minimal Source Hardening | **EXECUTED** | Minimized queue/detail DTOs & Prisma `select`s, hardened `rejectionReason`/`requestId` scrubbing, capped pagination offset |
| Database Migrations / Prisma Schema / `.env` / New Permissions | **NOT AUTHORIZED — NOT EXECUTED** | `0` migrations, `0` `schema.prisma` changes, `0` `.env` changes, `0` new capabilities/roles |
| Gate 4 (Staging RBAC Seeding & Operator Creation) | **NOT AUTHORIZED — NOT EXECUTED** | `0` permissions, `role_permissions`, `user_permissions`, or operator accounts created |
| Gate 5 (Live Staging DML & Concurrency Tests) | **NOT AUTHORIZED — NOT EXECUTED** | `0` live DB mutations or concurrency tests executed |
| Production Access & Feature Activation | **NOT AUTHORIZED — NOT MODIFIED** | Zero production connections, schemas, secrets, or workflow activation (`BDR-01`–`BDR-10` untouched) |

---

## 2. Files Inspected

- [admin-partner-kyc.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/admin-partner-kyc.service.ts)
- [admin-partner-kyc.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin-partner-kyc.controller.ts)
- [admin-partner-kyc.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin-partner-kyc.routes.ts)
- [partner-payout.schema.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/validators/partner-payout.schema.ts)
- [payout-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/payout-auth.middleware.ts)
- [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts)
- [partner-payout-profile.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner-payout-profile.service.ts) (`toSafeAuditSnapshot`, `buildSafeKycAuditMetadata`)
- [rate-limit.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/rate-limit.middleware.ts)
- [error.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/error.middleware.ts), [response.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts), [redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts)
- [payout-serializer.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/payout-serializer.ts)
- [routes/index.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/index.ts), [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma)
- [admin-partner-kyc-p2c4b2c.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-partner-kyc-p2c4b2c.test.ts)
- Frontend grep across `frontend/app/`, `frontend/lib/`, `frontend/components/` confirming **`0`** existing UI consumers of `/api/admin/partners/kyc`

---

## 3. Audit Findings Grouped by Severity

| Severity | Finding in P2C.4B.2C Baseline | Remediation Applied | Status |
|---|---|---|---|
| **Medium-High** | **Queue (`GET /api/admin/partners/kyc`) over-exposed banking/tax/identity fields & internal `partnerId` UUID:** Returned `accountHolderName`, `bankName`, `ifscCode` (full branch location), `accountNumberLast4`, `panLast4`, `panMasked`, `hasGstin`, `gstinMasked` (leaking 2-digit Indian State Code + suffix), and `partner.partnerId` to every `PAYOUT_READ` caller (including `settlement_operator`, whose role forbids KYC view/verify). Zero frontend consumers existed. | Minimized `ADMIN_KYC_PROFILE_QUEUE_SELECT` and `AdminPartnerKycQueueItemDto` strictly to triage fields: `profileId`, `partner: { partnerCode, displayName, status }`, `preferredMethod`, `maskedDestination` (`"XXXX5544"` or `"ra***@okicici"`), and status/review timestamps. | **`PASS`** *(Remediated)* |
| **Medium** | **Detail (`GET /api/admin/partners/kyc/:profileId`) exposed `verificationProviderRef`, raw `ifscCode`, `gstinMasked`, redundant `*Last4`, and `partner.partnerId`:** `verificationProviderRef` leaks external gateway handles without a `BDR-09`-approved purpose; raw `ifscCode` reveals exact bank branch location; `gstinMasked` reveals State Code + suffix. | Removed `verification_provider_ref` completely from `ADMIN_KYC_PROFILE_DETAIL_SELECT` & DTO; replaced raw `ifscCode` with `ifscMasked` (`HDFCXXXX234`); removed `gstinMasked`, `accountNumberLast4`, `panLast4`, and `partner.partnerId` from Detail DTO (`hasPanOnFile` + `panMasked` + `hasGstin` kept). | **`PASS`** *(Remediated)* |
| **Medium** | **Raw `rejectionReason` & header-derived `requestId` reflected without diagnostic/token filtering:** If DB `rejection_reason` contained SQL/Prisma/Razorpay error text or PII, or if `x-request-id` contained an `eyJ...` JWT / Bearer string written on create/update, Detail reflected it unredacted. | Added `sanitizeRejectionReasonForDisplay` (scrubbing infra/Prisma/SQL/provider diagnostics and PII -> safe placeholder) and `sanitizeRequestIdForDisplay` (strict `/^[A-Za-z0-9._:-]{1,64}$/` allowlist stripping JWTs/tokens -> `null`). | **`PASS`** *(Remediated)* |
| **Low-Medium** | **Deep PostgreSQL `OFFSET` scan possible:** `page` max `10000` × `limit` `100` permitted `OFFSET 999,900` scans. | Bounded `page <= 250` AND enforced `.refine((d) => (d.page - 1) * d.limit <= 5000)` in `AdminPartnerKycQueueQuerySchema` + runtime `skip > 5000` guard (`400 VALIDATION_ERROR`). | **`PASS`** *(Remediated)* |
| **Info / Verified Safe** | **Rate-limit failure handling & P2C.4B.1 `buildSafeKycAuditMetadata`:** Verified `rate-limit.middleware.ts` fails closed (`503 RATE_LIMIT_EXCEEDED`) on store errors and `buildSafeKycAuditMetadata` strictly allowlists non-PII keys + calls `redactSensitiveData`. | Added explicit rate-limit fail-closed regression assertion in `admin-partner-kyc-p2c4b2d.test.ts`. | **`PASS`** |

---

## 4. Field-by-Field Queue & Detail DTO Minimization Review

| Field | Queue Before | Queue After (Hardened) | Detail Before | Detail After (Hardened) | Operational Rationale |
|---|---|---|---|---|---|
| `profileId` | Included | **KEEP** | Included | **KEEP** | Primary resource identifier for Detail lookup |
| `partner.partnerId` | Included | **REMOVED** | Included | **REMOVED** | Unnecessary internal UUID (`partnerCode` + `displayName` + `status` suffice; 0 frontend consumers depend on `partnerId`) |
| `partner.{partnerCode,displayName,status}` | Included | **KEEP** | Included | **KEEP** | Safe operational Partner display & lifecycle context |
| `preferredMethod` | Included | **KEEP** | Included | **KEEP** | Identifies destination rail (`bank_transfer` vs `upi`) |
| `maskedDestination` | Absent *(split into 3 fields)* | **ADDED (`XXXX5544` / `ra***@okicici`)** | Absent *(split)* | **KEEP** | Minimal destination identifier without disclosing bank/branch/holder on Queue |
| `accountHolderName` | Included | **REMOVED from Queue & Select** | Included | **KEEP on Detail** | Unnecessary in triage list; needed only during individual profile inspection |
| `bankName` | Included | **REMOVED from Queue & Select** | Included | **KEEP on Detail** | Unnecessary in triage list; helpful on Detail alongside masked destination |
| `ifscCode` / `ifscMasked` | Full `ifscCode` | **REMOVED from Queue & Select** | Full `ifscCode` | **`ifscMasked` (`HDFCXXXX234`)** | Masks exact physical branch code while preserving bank code + last-3 verification cue |
| `accountNumberLast4` / `panLast4` | Both raw last4 & masked | **REMOVED from Queue DTO** | Both raw last4 & masked | **REMOVED** | Redundant when `maskedDestination` / `panMasked` is returned |
| `panMasked` / `hasPanOnFile` | `panMasked` | **REMOVED `pan_last4` from Queue** | Included | **KEEP on Detail** | Tax masking restricted to individual Detail inspection (`hasPanOnFile` derived safely from `pan_last4`) |
| `gstinMasked` / `hasGstin` | Both included | **REMOVED `gstin` from Queue** | Both included | **`hasGstin` boolean ONLY (`gstinMasked` REMOVED)** | Raw `gstin` discarded immediately after deriving boolean; stops Indian State Code + checksum disclosure |
| `verificationProviderRef` | Absent | **EXCLUDED** | Included | **REMOVED from Detail & Select** | Gateway vendor ref has no read-only purpose prior to `BDR-09` approval |
| `rejectionReason` / `hasRejectionReason` | Absent | **EXCLUDED** | Raw text | **`hasRejectionReason` + scrubbed `rejectionReason`** | Prevents SQL/Prisma/stack/provider/PII leak via rejection text |
| `reviewedAt`, `verifiedAt`, `bankVerifiedAt`, `createdAt`, `updatedAt` | Included | **KEEP** | Included | **KEEP** | Safe workflow state timestamps (**zero** `*_by` UUIDs anywhere) |

---

## 5. Audit-Event Metadata Review (`recentAuditEvents`)

- `ADMIN_KYC_AUDIT_SAFE_SELECT` selects strictly `{ id, action, scope, from_kyc_status, to_kyc_status, from_bank_status, to_bank_status, actor_role, request_id, created_at }` and is explicitly filtered by composite `{ payout_profile_id: row.id, partner_id: row.partner_id }`.
- **Forbidden fields never selected or returned:** `metadata` (JSONB), `actor_id` (internal UUIDs), `reason`, `ip_address`, `user_agent`.
- `requestId` now passes `sanitizeRequestIdForDisplay`, rejecting JWTs (`eyJ*`), `Bearer` tokens, URLs, or strings failing `/^[A-Za-z0-9._:-]{1,64}$/` cleanly (`-> null`).
- Confirmed P2C.4B.1's `buildSafeKycAuditMetadata` in [partner-payout-profile.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner-payout-profile.service.ts#L160-L180) maintains an explicit allowlist of non-PII keys passed through `redactSensitiveData` cleanly.

---

## 6. Query & Pagination Review

- Queue filters (`kycStatus`, `bankVerificationStatus`, `preferredMethod`) use `.strict()` Zod enum validation; unknown keys, arbitrary Prisma `where`/`select`/`orderBy` objects, and raw SQL fragments return `400 VALIDATION_ERROR`.
- Sorting is hardcoded & deterministic (`[{ updated_at: "desc" }, { id: "asc" }]`).
- Offset DoS mitigation applied: `page <= 250`, `limit <= 100`, and `(page - 1) * limit <= 5000` enforced in both Zod schema and `AdminPartnerKycService.listKycQueue`.
- Verified `findMany` and `count` receive the exact same validated `where` predicate, and cross-Partner detail mismatches (`partners.id !== partner_id` or missing row) return uniform `404 PAYOUT_PROFILE_NOT_FOUND`.

---

## 7. RBAC, Rate-Limiter & Cache Review

- Both routes keep `requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ)` + controller `assertTrustedPayoutReaderContext(req)` failing closed (`401` unauthenticated, `403 INSUFFICIENT_PAYOUT_PERMISSION` for generic Admin / Partner / Expert / missing capability / RBAC DB errors).
- `PostgresApiRateLimitStore` (`60 req / 1m`, `user_and_ip`) verified fail-closed (`503 RATE_LIMIT_EXCEEDED`) on store errors.
- Both endpoints emit `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, and `Expires: 0`.
- [error.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/error.middleware.ts) and [response.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts) sanitize both `4xx` and `5xx` errors (`sanitizeClientErrorMessage`).

---

## 8. Exact Files Modified / Created

| File | Action | Purpose |
|---|---|---|
| [partner-payout.schema.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/validators/partner-payout.schema.ts#L148-L166) | **MODIFIED** | Capped `page` (`<= 250`) and added `(page - 1) * limit <= 5000` offset refinement |
| [admin-partner-kyc.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/admin-partner-kyc.service.ts) | **MODIFIED** | Minimized queue/detail Prisma `select`s and DTOs; dropped `partnerId`, `verificationProviderRef`, `gstinMasked`, raw `ifscCode`, redundant `*Last4`; added `maskIfscForKycDetail`, `sanitizeRejectionReasonForDisplay`, `sanitizeRequestIdForDisplay`, and offset cap |
| [admin-partner-kyc-p2c4b2c.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-partner-kyc-p2c4b2c.test.ts) | **MODIFIED** | Aligned Test 9 & Tests 12–14 with stricter minimized DTOs (asserting `gstinMasked`, `HDFC0001234`, `prov_ref_123`, `partnerAId` exclusion) |
| [admin-partner-kyc-p2c4b2d.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/admin-partner-kyc-p2c4b2d.test.ts) | **CREATED** | 8 multi-assertion security tests covering all 17 P2C.4B.2D requirements + rate-limiter fail-closed check |
| [PHASE_P2C4B2D_ADMIN_KYC_DATA_MINIMIZATION_SECURITY_HARDENING_REPORT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C4B2D_ADMIN_KYC_DATA_MINIMIZATION_SECURITY_HARDENING_REPORT.md) | **CREATED** | This security audit & hardening report |

*(Unchanged: `backend/prisma/schema.prisma`, `supabase/migrations/`, `backend/.env`, `payout-rbac.service.ts`, `admin-partner-kyc.controller.ts`, `admin-partner-kyc.routes.ts`, `routes/index.ts`.)*

---

## 9. Before / After Response-Contract Comparison (Synthetic Data Only)

### 9.1 Queue Item (`GET /api/admin/partners/kyc`)

- **Before (`P2C.4B.2C`):** Returned `partner.partnerId`, `accountHolderName`, `bankName`, `ifscCode`, `accountNumberLast4`, `accountNumberMasked`, `upiIdMasked`, `panLast4`, `panMasked`, `hasGstin`, `gstinMasked`.
- **After (`P2C.4B.2D` Minimized):**
```json
{
  "profileId": "33333333-3333-4333-8333-333333333333",
  "partner": {
    "partnerCode": "PTR_DEMO_101",
    "displayName": "Demo Academy",
    "status": "active"
  },
  "preferredMethod": "bank_transfer",
  "maskedDestination": "XXXX5544",
  "kycStatus": "pending_review",
  "bankVerificationStatus": "pending",
  "reviewedAt": "2026-12-06T08:00:00.000Z",
  "verifiedAt": null,
  "bankVerifiedAt": null,
  "createdAt": "2026-12-06T07:00:00.000Z",
  "updatedAt": "2026-12-06T10:00:00.000Z"
}
```

### 9.2 Detail Item (`GET /api/admin/partners/kyc/:profileId`)

- **Before (`P2C.4B.2C`):** Returned `partner.partnerId`, full `ifscCode`, `accountNumberLast4`, `panLast4`, `gstinMasked`, `verificationProviderRef`, raw `rejectionReason`, and unsanitized `recentAuditEvents[*].requestId`.
- **After (`P2C.4B.2D` Minimized & Scrubbed):**
```json
{
  "profileId": "33333333-3333-4333-8333-333333333333",
  "partner": {
    "partnerCode": "PTR_DEMO_101",
    "displayName": "Demo Academy",
    "status": "active"
  },
  "preferredMethod": "bank_transfer",
  "maskedDestination": "XXXX5544",
  "accountHolderName": "Demo Partner",
  "bankName": "HDFC Bank",
  "ifscMasked": "HDFCXXXX234",
  "panMasked": "XXXXXX678L",
  "hasPanOnFile": true,
  "hasGstin": true,
  "hasRejectionReason": true,
  "rejectionReason": "Rejection details withheld (internal diagnostic text scrubbed).",
  "kycStatus": "rejected",
  "bankVerificationStatus": "failed",
  "reviewedAt": "2026-12-06T08:00:00.000Z",
  "verifiedAt": null,
  "bankVerifiedAt": "2026-12-06T09:00:00.000Z",
  "createdAt": "2026-12-06T07:00:00.000Z",
  "updatedAt": "2026-12-06T10:00:00.000Z",
  "recentAuditEvents": [
    {
      "id": "99999999-9999-4999-8999-999999999991",
      "action": "PAYOUT_PROFILE_CREATED",
      "scope": null,
      "fromKycStatus": null,
      "toKycStatus": "pending_review",
      "fromBankStatus": null,
      "toBankStatus": "pending",
      "actorRole": "partner",
      "requestId": null,
      "createdAt": "2026-12-06T07:00:00.000Z"
    }
  ]
}
```

---

## 10–11. Test & TypeScript Verification Results

*(All tests run cleanly against mocked/isolated dependencies; zero live staging DB DML executed.)*

| Check / Suite | Scope & Mock Type | Classification | Outcome |
|---|---|---|---|
| `cd backend && npx tsc --noEmit -p tsconfig.json` | Backend static TypeScript compilation | **`PASS`** | Exited `0`, `0` errors |
| `npx tsx src/tests/admin-partner-kyc-p2c4b2d.test.ts` | Isolated Mocked P2C.4B.2D Hardening Suite (all 17 security tests + rate-limit fail-closed) | **`PASS`** | **`8 PASSED, 0 FAILED`** |
| `npx tsx src/tests/admin-partner-kyc-p2c4b2c.test.ts` | Isolated Mocked P2C.4B.2C API Suite | **`PASS`** | **`14 PASSED, 0 FAILED`** |
| `npx tsx src/tests/payout-two-actor-rbac-p2c4b2b.test.ts` | Isolated Unit P2C.4B.2B Two-Actor RBAC Suite | **`PASS`** | **`7 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-payout-profile-p2c4b1.test.ts` | Mocked Repo + Real `backend/.env` Crypto (P2C.4B.1) | **`PASS`** | **`8 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-payout-security-foundation-p2c4a1.test.ts` | Isolated Unit + Ephemeral Crypto (P2C.4A.1) | **`PASS`** | **`13 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-payout-security-hardening-p2c4a2.test.ts` | Isolated Security Hardening (P2C.4A.2) | **`PASS`** | **`15 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-security-phase3.test.ts` | Hermetic Mocked Partner Auth & Isolation | **`PASS`** | **`19 PASSED, 0 FAILED`** |
| `npx tsx src/tests/partner-payout-foundation-p2c2b.test.ts` | Hermetic Mocked P2C.2B Ledger & Scenarios A–G | **`PASS`** | **`8 PASSED, 0 FAILED`** |
| Live Staging DML, RLS Enforcement & Concurrency | Staging DB `oeqhtwianluoghquplkl` | **`NOT RUN`** | Gate 5 `NOT AUTHORIZED` |
| Monorepo Full Test Suite (`admin-users`, `r2`, etc.) | Unrelated integration tests hitting staging DB / external R2 | **`NOT RUN`** | Excluded cleanly per prompt scope |

---

## 12–14. Explicit Scope & Prohibition Confirmations

- **No database migration or DML occurred:** Confirmed — `0` SQL migrations modified/added, `schema.prisma` untouched since P2C.4B.2B, and zero DB queries/writes executed against staging.
- **Gate 4 and Gate 5 were not executed:** Confirmed — zero RBAC permission seeding, zero operator creation, and zero live staging concurrency tests performed.
- **Production was not accessed or modified:** Confirmed — zero production connections, secrets, schema changes, or feature activations performed.

---

## 15. Remaining Blockers & Recommendations

1. **Gate 4 (Staging RBAC Permission Seeding & Operator Creation):** Needed before multi-operator UAT (`permissions`, `role_permissions`, `financial_reviewer` / `financial_approver` accounts).
2. **Gate 5 (Live Staging PostgreSQL Concurrency & DML Verification):** Needed to live-verify `PostgresApiRateLimitStore`, `FOR UPDATE` locks, and append-only audit triggers.
3. **`BDR-07` & `BDR-01`–`BDR-10` Policy Sign-Off (`financial_policy_registry = 0`):** Required before implementing Admin KYC state transitions (`verify`, `reject`, `reveal`), SLA rules, or automated provider checks (`BDR-09`).
4. **Recommendation on Future Frontend UI Integration:** When the Admin KYC dashboard frontend is built, bind exclusively to `profileId` and masked DTOs; never request raw bank/PAN fields on ordinary `PAYOUT_READ` routes (restrict raw reveal solely to the future audited `PAYOUT_KYC_REVEAL` workflow).

**Final Verdict: `COMPLETE`** *(Read-only Admin KYC Queue & Detail APIs hardened for strict data minimization, safe audit summarization, scrubbed error notes, bounded pagination offsets, and fail-closed authorization/rate-limiting — **`92/92` assertions passing across 8 suites + `tsc` `0` errors**).*
