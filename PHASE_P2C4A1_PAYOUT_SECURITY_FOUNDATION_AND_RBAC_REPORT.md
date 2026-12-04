# PHASE P2C.4A.1 — PAYOUT SECURITY FOUNDATION & FINANCIAL RBAC REPORT
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Target Repository:** `/Users/apple/Desktop/Prefix4Mock-New` *(Zero SQL migrations created/executed; zero Prisma schema edits; zero staging/production data mutations; zero payout/KYC endpoints created)*  
**Completion Timestamp:** `2026-12-04T19:47:57+05:30` (local IST)  
**Final Verdict:** **`READY WITH DOCUMENTED LIMITATIONS`**

---

## 1. Existing Permission Architecture Findings (`VERIFIED FACTS`)

Read-only inspection of live staging `oeqhtwianluoghquplkl` catalogs and codebase established:
- **Existing Schema Tables:** `public.admin_profiles` (`admin_level`, `department`, `designation`), `public.roles`, `public.user_roles`, `public.permissions`, `public.role_permissions`, and `public.user_permissions` (`effect`: `'allow' | 'deny'`, `expires_at`, `granted_by`) already exist and support fine-grained capability enforcement without a SQL migration.
- **Current Staging RBAC Data:**
  - `public.roles` has `4` base roles (`admin`, `aspirant`, `expert`, `student`).
  - `public.permissions` has `0` seeded rows; `public.user_permissions` has `0` rows.
  - `public.admin_profiles` has `1` row (`admin_level = 'super_admin'`, `department = 'Administration'`, `designation = 'System Administrator'`).
- **Middleware Baseline:** [admin-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/admin-auth.middleware.ts) authenticates generic Admins; [FinancialPolicyRBACService](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/financial-policy-rbac.service.ts) established the server-side `admin_profiles` + `user_roles` role-resolution precedent; [partner-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/partner-auth.middleware.ts) restricts `/api/partner/*` strictly to `status === 'active'`.

---

## 2. Files Changed & Scope Control Verification

Pre-existing baseline changes (preserved untouched): `backend/prisma/schema.prisma`, `payment-attribution.service.ts`, `ledger-maturation.service.ts`, `refund-reversal.service.ts`, `financial-maturation-refund-phase15.test.ts`, `partner-payout-foundation-p2c2b.test.ts`, `0077_partner_payout_readiness_and_locking.sql`, and P1–P2C.3 reports.

| File | Action | Purpose |
|---|---|---|
| [redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts) | `MODIFIED` | Hardened sensitive PII, bank, PAN, UPI, webhook signature & key redaction |
| [payout-serializer.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/payout-serializer.ts) | `CREATED` | Dedicated non-global `BigInt` paise decimal-string DTO serializer |
| [partner-payout.schema.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/validators/partner-payout.schema.ts) | `CREATED` | Zod validation schemas, `PAYOUT_ERROR_CODES`, `PartnerPayoutDomainError` |
| [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts) | `CREATED` | Fail-closed payout RBAC (`9` capabilities) & self-action/dual-control guards |
| [payout-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/payout-auth.middleware.ts) | `CREATED` | Reusable `requirePayoutCapability(...caps)` Express guard factory |
| [payout-pii-crypto.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts) | `CREATED` | Dependency-injected AES-256-GCM + AAD + HMAC crypto & config validator |
| [partner-payout-security-foundation-p2c4a1.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/partner-payout-security-foundation-p2c4a1.test.ts) | `CREATED` | Focused P2C.4A.1 security, RBAC, serialization, validation & crypto suite |
| [PHASE_P2C4A1_PAYOUT_SECURITY_FOUNDATION_AND_RBAC_REPORT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C4A1_PAYOUT_SECURITY_FOUNDATION_AND_RBAC_REPORT.md) | `CREATED` | This phase verification report |

---

## 3. Redactor Hardening ([redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts))

- Preserved `maskEmail`, `maskPhone`, `sanitizeString`, Bearer/JWT/cookie/Postgres/R2 presigned URL redaction, circular reference safety, and zero mutation of input objects.
- Added case-insensitive `snake_case` / `camelCase` / hyphenated normalization (`normalizeSensitiveKeyName`) covering `pan`, `pan_number`, `pan_encrypted`, `pan_hash`, `account_number`, `account_number_encrypted`, `account_fingerprint_hash`, `upi_id`, `upi_id_encrypted`, `ifsc_code`, `ifsc`, `gstin`, `bank_account_details`, `payout_pii_encryption_key`, `payout_pii_hmac_key`, `payout_destination_snapshot`, `x-razorpay-signature`, `provider_webhook_secret`, `razorpay_webhook_secret`, and `webhook_secret`.
- Updated `sanitizeString` to redact embedded `PAYOUT_PII_*`, `RAZORPAY_WEBHOOK_SECRET`, `PROVIDER_WEBHOOK_SECRET`, and `x-razorpay-signature` key-value assignments.
- Added `SAFE_MASKED_PAYOUT_KEYS` (`account_number_last4`, `account_number_masked`, `pan_last4`, `pan_masked`, `upi_id_masked`) and avoided substring matching on `"pan"` so unrelated fields (`company`, `panel`, `payout_status`) are never over-redacted.

---

## 4. Payout RBAC Design & Implementation ([payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts), [payout-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/payout-auth.middleware.ts))

- Capabilities supported (`PAYOUT_CAPABILITIES`): `PAYOUT_READ`, `PAYOUT_RECONCILE`, `PAYOUT_KYC_VIEW`, `PAYOUT_KYC_REVEAL`, `PAYOUT_KYC_VERIFY`, `PAYOUT_REVIEW`, `PAYOUT_APPROVE`, `PAYOUT_SETTLE`, `PAYOUT_REVERSE`.
- Fail-closed resolution inspects DB server-side (`admin_profiles`, `user_roles -> roles -> role_permissions -> permissions`, and non-expired `user_permissions` where `effect = 'deny'` overrides any role allow):
  - **Generic Admin** (`admin_level = 'admin'` without explicit finance role/permissions): **`0` capabilities (`403 INSUFFICIENT_PAYOUT_PERMISSION`)**.
  - **Partner / Expert role alone:** **`0` capabilities**.
  - **`financial_reviewer`:** `PAYOUT_READ`, `PAYOUT_RECONCILE`, `PAYOUT_KYC_VIEW`, `PAYOUT_KYC_VERIFY`, `PAYOUT_REVIEW` *(denied reveal/approve/settle/reverse)*.
  - **`financial_approver`:** `PAYOUT_READ`, `PAYOUT_RECONCILE`, `PAYOUT_KYC_VIEW`, `PAYOUT_KYC_REVEAL`, `PAYOUT_KYC_VERIFY`, `PAYOUT_REVIEW`, `PAYOUT_APPROVE`, `PAYOUT_REVERSE` *(strictly denied `PAYOUT_SETTLE`)*.
  - **`settlement_operator`:** `PAYOUT_READ`, `PAYOUT_SETTLE` *(denied review/approve/KYC verify/reveal/reverse)*.
  - **`super_admin`:** All `9` capabilities (still subject to explicit `deny` overrides, self-action ban, and dual-control checks).
- Express guard factory: `requirePayoutCapability(...caps)` chains cleanly on top of `requireAdmin` without altering existing `admin-auth.middleware.ts`.

---

## 5. Separation-of-Duties & Self-Action Guards (`PayoutRbacService`)

Implemented reusable server-side guards for future P2C.4B / P2C.4C controllers:
- `assertNotSelfPayoutAction(actorUserId, partnerUserId, actionDescription)`: Fails closed with `403 SELF_ACTION_FORBIDDEN` if `actorUserId === partnerUserId` OR if either actor/owner ID is missing/empty.
- `assertSeparationOfDutiesForSettlement(actorUserId, { payoutId, partnerUserId, reviewedBy, approvedBy })`: Enforces self-action ban AND rejects settlement (`409 DUAL_CONTROL_VIOLATION`) if `actorUserId` matches `reviewedBy` or `approvedBy`.
- `assertDualControlApproval(primaryActorUserId, secondaryActorUserId, partnerUserId)`: Enforces two distinct non-self Admin actors (`409 DUAL_CONTROL_VIOLATION`) for `completed -> reversed` reversals.

---

## 6. BigInt Serialization Helper ([payout-serializer.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/payout-serializer.ts))

- Left [response.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts) global `BigInt.prototype.toJSON` untouched to prevent breaking unrelated API contracts.
- Implemented `serializePaiseValue` and non-mutating recursive `serializePayoutDto`:
  - Converts all `bigint` values and `*_paise` / `*Paise` fields strictly to decimal strings (`120000n -> "120000"`, `0n -> "0"`, `9007199254740993123n -> "9007199254740993123"`).
  - Preserves `null`, `undefined`, `Date`, nested objects, and arrays; throws `TypeError` on unsafe floating-point numbers.

---

## 7. Validation Schemas & Standard Errors ([partner-payout.schema.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/validators/partner-payout.schema.ts))

- Zod schemas aligned with DB constraints: `PayoutUuidSchema`, `IdempotencyKeySchema` (`8..128` safe chars), `PanNumberSchema` (normalizes uppercase `^[A-Z]{5}[0-9]{4}[A-Z]{1}$`), `IfscCodeSchema` (normalizes uppercase `^[A-Z]{4}0[A-Z0-9]{6}$`), `BankAccountNumberSchema` (`9..18` digits), `UpiVpaSchema`, `GstinSchema`, `AuditReasonSchema` (`5..500` non-whitespace), `BoundedNotesSchema` (`<= 500`).
- Implemented `PAYOUT_ERROR_CODES` (all `12` required codes + `VALIDATION_ERROR`, `PARTNER_INACTIVE`, `INSUFFICIENT_WITHDRAWABLE_BALANCE`, `RATE_LIMIT_EXCEEDED`), `PartnerPayoutDomainError`, and `sendPayoutErrorResponse` delegating cleanly to existing `sendError`.

---

## 8. Crypto Readiness & Secret Provisioning Status ([payout-pii-crypto.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts))

- **Environment Secret Check on Staging Workspace (Boolean Only, Values Never Logged):**
  - `PAYOUT_PII_ENCRYPTION_KEY`: **`NOT PROVISIONED` (`false`)**
  - `PAYOUT_PII_HMAC_KEY`: **`NOT PROVISIONED` (`false`)**
- Implemented **dependency-injected** `PayoutPiiCryptoService` + `validatePayoutPiiCryptoConfig`:
  - Fail-closed (`503 PII_CRYPTO_NOT_CONFIGURED`) when secrets are missing, weak (`< 32` chars / invalid 64-hex), equal (`encryptionKey === hmacKey`), or reuse any `JWT_*`, `APP_SESSION_SECRET`, `OTP_HMAC_SECRET`, or `QUIZ_KEY_*` peer secret.
  - Real `AES-256-GCM` with fresh 12-byte `crypto.randomBytes(12)` IVs, 16-byte authentication tag verification, `partnerId:v${keyVersion}:${fieldName}` AAD binding, multi-version keyring support (`encryption_key_version`), and independent `HMAC-SHA-256` deterministic lookup hashing.
  - Because live environment keys remain unprovisioned, NO `.env` placeholders were created and NO live KYC/encryption endpoints were activated.

---

## 9. Paused Partner Access Policy Status ([partner-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/partner-auth.middleware.ts))

- **Unchanged Existing Fail-Closed Behavior (`PRESERVED`):** `verifyPartnerAuthorization` strictly enforces `partner.status === 'active'` and returns `403 Forbidden` for `paused`, `suspended`, and `terminated` Partners.
- **Documented Design Options for Explicit Future Approval:**
  - *Option A (Current Default):* Keep `paused` Partners blocked on all `/api/partner/*` routes until an Admin unpauses them.
  - *Option B (Requires Approval):* Introduce a scoped read-only middleware variant (`requirePartnerReadOnly`) permitting ONLY `GET /api/partner/payouts*` and `GET /api/partner/payout-profile` for `paused` Partners while continuing `403` on mutations (`POST`/`PUT`) and on `suspended`/`terminated`.

---

## 10. Test Results

| Check / Suite | Classification | Outcome | Exact Output Summary |
|---|---|---|---|
| `cd backend && npx tsc --noEmit -p tsconfig.json` | **`PASSED`** (Static TypeScript Check) | Exited `0` | `0` compiler errors across all new and existing modules |
| `npx tsx src/tests/partner-payout-security-foundation-p2c4a1.test.ts` | **`PASSED`** (`13/13`: Unit + Real Crypto Integration w/ ephemeral keys) | Exited `0` | Suite 1 Redactor (`2/2`), Suite 2 RBAC (`5/5`), Suite 3 Separation-of-Duties (`2/2`), Suite 4 BigInt Serialization (`1/1`), Suite 5 Validation (`1/1`), Suite 6 Crypto Config + Real AES-256-GCM/HMAC (`2/2`) -> `13 PASSED, 0 FAILED` |
| Read-only staging RBAC & unprovisioned crypto check (`BypassSandbox: true`) | **`PASSED`** (Read-Only Live PostgreSQL `SELECT` + Env Check) | Exited `0` | Unknown UUID -> `0` caps; `PTR_RAHUL_283` Partner user -> `0` admin caps; staging `super_admin` -> `["super_admin"]` (`9/9` caps); `validatePayoutPiiCryptoConfig()` -> `PII_CRYPTO_NOT_CONFIGURED` |
| `npx tsx src/tests/partner-payout-foundation-p2c2b.test.ts` | **`PASSED`** (`8/8`: Hermetic Mocked P2C.2B Verification) | Exited `0` | `8 PASSED, 0 FAILED` (P2C.2B intact) |
| `npx tsx src/tests/payment-attribution-commission-phase14.test.ts` | **`PASSED`** (`15/15`: Hermetic Mocked Unit) | Exited `0` | `15 PASSED, 0 FAILED` |
| `npx tsx src/tests/financial-maturation-refund-phase15.test.ts` | **`PASSED`** (`20/20`: Hermetic Mocked Unit) | Exited `0` | `20 PASSED, 0 FAILED` |
| `npx tsx src/tests/r2-storage.test.ts` *(ran prior to final read-only DB check)* | **`BLOCKED`** *(Offline sandbox for Test 6)* / **`PASSED`** *(Test 2 Redaction)* | Partial (`20 PASSED, 1 FAILED` network DNS) | Log redaction regression (`6/6` assertions) passed; Test 6 blocked on Cloudflare R2 external network DNS inside sandbox *(R2 network upload unrelated to P2C.4A.1)* |
| Live Payout / KYC Endpoint & Unrelated Monorepo Suites | **`NOT RUN`** | Excluded | Out of P2C.4A.1 scope |

---

## 11. Remaining Blockers

1. **Unprovisioned PII Secrets (`ENV BLOCKER FOR P2C.4B`):** `PAYOUT_PII_ENCRYPTION_KEY` and `PAYOUT_PII_HMAC_KEY` must be generated cleanly out-of-band and provisioned in staging/production secrets managers before `PayoutPiiCryptoService` can be enabled on live KYC profile endpoints.
2. **Role / Permission Assignment Ops Readiness:** Staging `public.permissions` currently has `0` seeded rows; until financial roles (`financial_reviewer`, `financial_approver`, `settlement_operator`) or `user_permissions` rows are assigned in staging, only `admin_level = 'super_admin'` resolves payout capabilities automatically (all generic admins are denied by default).
3. **Paused Partner Access Decision & `BDR-01`–`BDR-10`:** Remain unapproved (`financial_policy_registry = 0` rows).

---

## 12. Recommended Next Phase

- **Next Phase:** **Phase P2C.4B — Encrypted Partner Payout Profile & KYC API Implementation**, contingent on:
  1. Provisioning distinct 32-byte `PAYOUT_PII_ENCRYPTION_KEY` and `PAYOUT_PII_HMAC_KEY` in staging environment configuration, and
  2. Confirming the paused-Partner read-only access policy (if historical viewing by `paused` Partners is desired).
- **Later Policy-Gated Phase (`P2C.4C`):** Payout request (`POST /api/partner/payouts`), Admin approval/settlement workflow, `IPayoutProvider`, notifications, and Remittance PDF strictly after `BDR-01`–`BDR-10` sign-off.
