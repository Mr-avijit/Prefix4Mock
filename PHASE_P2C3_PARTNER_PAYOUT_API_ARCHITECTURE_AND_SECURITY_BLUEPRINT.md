# PHASE P2C.3 — PARTNER PAYOUT API ARCHITECTURE, SECURITY & WORKFLOW BLUEPRINT
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Document Status:** `READ-ONLY ARCHITECTURE & SECURITY BLUEPRINT` *(Zero SQL created/executed; zero Prisma, backend, or UI code modified; zero keys or policies provisioned)*  
**Evidence Tags:** `VERIFIED FACT` | `PROPOSED DESIGN` | `BDR DEPENDENCY (UNAPPROVED)`  
**Database Baseline:** Migration [0077_partner_payout_readiness_and_locking.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0077_partner_payout_readiness_and_locking.sql) & [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma) (`P2C.2B` completed on staging `oeqhtwianluoghquplkl`)  
**Prepared:** `2026-12-04T19:37:00+05:30`  
**Final Readiness Verdict:** **`READY WITH DOCUMENTED LIMITATIONS`**

---

## 1. Existing Architecture Findings (`VERIFIED FACTS`)

Direct repository inspection established the exact baseline upon which Partner Payout APIs must integrate:

### 1.1 Express Routing, Middleware & Auth Stack
- **API Mounting ([app.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/app.ts#L10-L44), [routes/index.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/index.ts#L32-L65)):**
  - `/api/partner` → [partnerRouter](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/partner.routes.ts#L1-L15) (guarded globally by `requirePartner = [requireAuth, verifyPartnerAuthorization]`).
  - `/api/admin/partners` → [adminPartnerRouter](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin-partner.routes.ts#L1-L29) (guarded globally by `requireAdmin = [requireAuth, verifyAdminAuthorization]`).
  - `/api/admin/financial-controls` → [adminFinancialControlRouter](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin-financial-control.routes.ts#L1-L64) (guarded by `requireAdmin` + method-level `FinancialPolicyRBACService`).
  - `/api/webhooks` → [webhookRouter](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/webhook.routes.ts#L1-L7) (`POST /razorpay`, `POST /payment`).
- **Authentication & CSRF ([auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/auth.middleware.ts#L20-L120)):** Hybrid Bearer JWT + HttpOnly cookies (`app_session` / `app_refresh_token`), checking `Origin` / `Referer` allowlist for cookie-authenticated mutating requests (`POST`/`PUT`/`PATCH`/`DELETE`).
- **Partner Fail-Closed Guard ([partner-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/partner-auth.middleware.ts#L22-L140)):** Attaches verified `req.partner` strictly from `public.partners WHERE user_id = req.user.id`. Rejects `paused`, `suspended`, and `terminated` partners with `403`. *(Implication: All endpoints inside `partnerRouter` require `partner.status === 'active'`; if read-only historical viewing by `paused` partners is ever desired later, it will require a dedicated read-only middleware variant rather than relaxing `verifyPartnerAuthorization`.)*
- **Admin RBAC Foundation ([admin-auth.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/admin-auth.middleware.ts#L15-L106), [financial-policy-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/financial-policy-rbac.service.ts#L24-L284)):** `verifyAdminAuthorization` verifies `admin_profiles` / `user_roles` (`roles.code = 'admin'`), while `FinancialPolicyRBACService` already resolves specialized roles from `admin_profiles.department`/`designation`/`admin_level` and `user_roles` (`finance_reviewer`, `tax_ca_reviewer`, `legal_reviewer`, `executive_approver`, `financial_policy_owner`, `system_administrator`) with fail-closed denial for generic admins.

### 1.2 P2C.2B Ledger & Database Baseline
- **PostgreSQL Structural Foundation ([0077](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0077_partner_payout_readiness_and_locking.sql)):**
  - Tables: `partner_payout_profiles`, `partner_payouts` (extended with snapshot columns + `uq_partner_payouts_active_lock` + `trg_guard_partner_payout_immutability`), `partner_payout_clawback_allocations` (composite FKs + `uq_clawback_alloc_active_reversal` + status-timestamp CHECKs), `partner_payout_audit_logs` (`trg_guard_partner_payout_audit_append_only`), `partner_earnings` (`'reserved'` status + `idx_partner_earnings_withdrawable`), `partner_earning_events` (`'payout_released'`, `'clawback_voided'`), `partner_commission_reversals` (`'clawback_voided'`).
  - Separate ledger strictly preserved (`partner_earnings`/`partner_payouts` NEVER merged with `user_wallets`).
- **Remediated Services:** [payment-attribution.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payment-attribution.service.ts), [ledger-maturation.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/ledger-maturation.service.ts), and [refund-reversal.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/refund-reversal.service.ts) enforce interactive `prisma.$transaction(..., { maxWait: 10000, timeout: 20000 })`, pure `BigInt` paise arithmetic, deterministic `<= 64`-char `deriveBoundedKey` keys, Scenario A–G handling, Scenario E `handleProcessingPayoutOutcome`, and strict lock order:  
  `partners (L1) → partner_payouts (L2) → partner_earnings (L3) → partner_commission_reversals (L4a) → partner_payout_clawback_allocations (L4b) → append-only events/audit (L5)`.

### 1.3 Infrastructure Gaps Discovered During Audit (Must Be Remediated in `P2C.4`)
1. **Raw Body Capture for Payout Webhooks ([app.ts:26](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/app.ts#L26)):** `app.ts` applies `express.raw({ type: "application/json" })` strictly to `"/api/webhooks/razorpay"`. Any payout webhook path (e.g., `/api/webhooks/payouts/razorpayx`) MUST also mount `express.raw` before `express.json()`, or HMAC signature verification against exact raw bytes will fail.
2. **Sensitive Key Redactor Coverage ([redactor.ts:7-10](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts#L7-L10)):** `SENSITIVE_KEY_REGEX` currently omits `pan`, `pan_number`, `pan_encrypted`, `pan_hash`, `account_number`, `account_number_encrypted`, `account_fingerprint_hash`, `upi_id`, `upi_id_encrypted`, `ifsc_code`, `gstin`, `bank_account_details`, `payout_pii_encryption_key`, `payout_pii_hmac_key`, and `x-razorpay-signature`. Must be expanded before KYC endpoints ship.
3. **JSON BigInt Serialization ([response.ts:4-9](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts#L4-L9)):** `BigInt.prototype.toJSON` converts safe integers to JS `number`. Per [partner.service.ts:882-884](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/partner.service.ts#L882-L884) and [admin-financial-control.service.ts:229-230](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/admin-financial-control.service.ts#L229-L230), all new payout API DTOs MUST serialize every `*_paise` amount explicitly as **decimal strings** (e.g., `"120000"`) so clients never rely on IEEE-754 floats.
4. **Notification & PDF Infrastructure Confirmed Ready:** [NotificationService](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/notification.service.ts#L1-L230) (`public.notifications` + `EmailService`) and `pdf-lib` ([subscription.controller.ts:1050-1095](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/subscription.controller.ts#L1050-L1095)) are active; encryption secret pattern exists in [QuizKeyService](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/quiz-key.service.ts#L10-L160) & [env.ts:122-130](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/config/env.ts#L122-L130).
5. **RLS vs Service-Role Bypass:** Backend Prisma/`pg` connects using PostgreSQL owner/`service_role` credentials that bypass Supabase RLS; RLS policies (`admins_all_*`, `partner_owner_read_*`) are defense-in-depth for Supabase direct clients, whereas Express middleware + `req.partner.id` SQL predicates + DB triggers carry primary enforcement.

---

## 2. Proposed API Endpoint Catalogue (`PROPOSED DESIGN`)

### 2.1 Partner Self-Service Endpoints (`/api/partner/...` — guarded by `requirePartner`)

| Method | Route | Purpose | AuthZ Guard | Mutates Tables |
|---|---|---|---|---|
| `GET` | `/api/partner/payout-profile` | Retrieve masked KYC & payout destination profile | `req.partner.id` (`active` partner) | Read-only (`partner_payout_profiles`) |
| `POST` | `/api/partner/payout-profile` | Create initial payout profile (`bank_transfer` **or** `upi`) | `req.partner.id` (`active` partner) | `partner_payout_profiles` |
| `PUT` | `/api/partner/payout-profile` | Update general editable profile fields / resubmit | `req.partner.id` (`active` partner) | `partner_payout_profiles` |
| `POST` | `/api/partner/payout-profile/kyc` | Submit or resubmit PAN / optional GSTIN | `req.partner.id` (`active` partner) | `partner_payout_profiles` |
| `PUT` | `/api/partner/payout-profile/bank-account` | Submit or update encrypted Bank + IFSC destination | `req.partner.id` (`active` partner) | `partner_payout_profiles` |
| `PUT` | `/api/partner/payout-profile/upi` | Submit or update encrypted UPI VPA destination | `req.partner.id` (`active` partner) | `partner_payout_profiles` |
| `GET` | `/api/partner/payout-profile/verification-status` | Read KYC & bank verification status + rejection reason | `req.partner.id` (`active` partner) | Read-only (`partner_payout_profiles`) |
| `GET` | `/api/partner/payouts/summary` | Derived balances, clawback offset, readiness & policy gate state | `req.partner.id` (`active` partner) | Read-only (`partner_earnings`, `reversals`, `allocs`, `payouts`) |
| `GET` | `/api/partner/payouts` | Paginated Partner payout history (masked destination) | `req.partner.id` (`active` partner) | Read-only (`partner_payouts`) |
| `GET` | `/api/partner/payouts/:id` | Single payout detail, reserved earnings, clawbacks, timeline | `req.partner.id` & `payout.partner_id === req.partner.id` | Read-only (`partner_payouts`, `earnings`, `allocs`, `audit_logs`) |
| `POST` | `/api/partner/payouts` | Create withdrawal request (`Idempotency-Key` required) | `req.partner.id` + BDR policy gates | `partner_payouts`, `partner_earnings`, `partner_earning_events`, `partner_payout_clawback_allocations`, `partner_payout_audit_logs` |
| `GET` | `/api/partner/payouts/:id/remittance-advice` | Download `pdf-lib` Remittance Advice (`completed` only) | `req.partner.id` + `BDR-10` resolved | Read-only (`partner_payouts`, `partners`, `partner_earnings`) |

### 2.2 Admin Payout & KYC Governance Endpoints (`/api/admin/payouts/...` & `/api/admin/payout-profiles/...`)
*(Mounted as `adminPayoutRouter` under `/api/admin`; guarded by `requireAdmin` + fail-closed `requirePayoutPermission(...)` RBAC middleware)*

| Method | Route | Purpose | Required Permission | Self-Action Ban (`actor !== partner.user_id`) |
|---|---|---|---|---|
| `GET` | `/api/admin/payout-profiles` | List KYC/destination review queue (`kyc_status`, `bank_verification_status`) | `PAYOUT_KYC_VIEW` (`FinancialReviewer` / `Approver` / `SuperAdmin`) | N/A |
| `GET` | `/api/admin/payout-profiles/:partnerId` | View masked profile details + hash uniqueness collision alerts | `PAYOUT_KYC_VIEW` | Enforced if partner matches self |
| `POST` | `/api/admin/payout-profiles/:partnerId/reveal` | Break-glass reveal of decrypted bank/PAN (`reason` mandatory) | `PAYOUT_KYC_REVEAL` (`FinancialApprover` or `SuperAdmin` only) | Mandatory + MFA/step-up recommended |
| `POST` | `/api/admin/payout-profiles/:partnerId/verify` | Verify KYC and/or Bank/UPI (`kyc_status -> 'verified'`) | `PAYOUT_KYC_VERIFY` (`FinancialReviewer` / `Approver` / `SuperAdmin`) | **`YES`** (`403 SELF_APPROVAL_FORBIDDEN`) |
| `POST` | `/api/admin/payout-profiles/:partnerId/reject` | Reject KYC or destination (`-> 'rejected'`, reason required) | `PAYOUT_KYC_VERIFY` | **`YES`** |
| `GET` | `/api/admin/payouts` | Filter payouts (`status`, `partnerId`, `fromDate`, `toDate`, pagination) | `PAYOUT_READ` | N/A |
| `GET` | `/api/admin/payouts/reconciliation` | Snapshot vs allocation vs event-stream parity dashboard | `PAYOUT_RECONCILE` | N/A |
| `GET` | `/api/admin/payouts/:id` | Full payout breakdown + reserved earnings + clawback allocations | `PAYOUT_READ` | N/A |
| `GET` | `/api/admin/payouts/:id/audit-logs` | Immutable timeline from `partner_payout_audit_logs` | `PAYOUT_READ` | N/A |
| `POST` | `/api/admin/payouts/:id/review` | Intake review: `requested -> pending` | `PAYOUT_REVIEW` (`FinancialReviewer`+) | **`YES`** |
| `POST` | `/api/admin/payouts/:id/approve` | Dual-control sign-off approving into disbursement queue | `PAYOUT_APPROVE` (`FinancialApprover` / `SuperAdmin`) | **`YES`** (+ Reviewer != Approver check) |
| `POST` | `/api/admin/payouts/:id/reject` | Reject (`requested` / `pending` -> `rejected`), release earnings/allocs | `PAYOUT_REVIEW` / `PAYOUT_APPROVE` | **`YES`** |
| `POST` | `/api/admin/payouts/:id/process` | Move approved payout into `processing` / invoke adapter | `PAYOUT_SETTLE` (`SettlementOperator` / `SuperAdmin`) | **`YES`** |
| `POST` | `/api/admin/payouts/:id/complete` | Mark `processing -> completed`, record UTR, settle clawbacks, mint doc ref | `PAYOUT_SETTLE` | **`YES`** |
| `POST` | `/api/admin/payouts/:id/fail` | Record disbursement failure (`processing -> failed`, Scenario E cleanup) | `PAYOUT_SETTLE` | **`YES`** |
| `POST` | `/api/admin/payouts/:id/reverse` | Bank return/bounce (`completed -> reversed`); dual-admin approval required | `PAYOUT_REVERSE` (`FinancialApprover` + `SuperAdmin` dual sign-off) | **`YES`** |

### 2.3 Webhook Endpoint
| Method | Route | Purpose | Security Guard |
|---|---|---|---|
| `POST` | `/api/webhooks/payouts/:provider` | Future async disbursement status callbacks (`processed`, `failed`, `reversed`) | `express.raw` + `timingSafeEqual` HMAC + `x-razorpay-event-id` idempotency (`BDR-09` gated) |

---

## 3. Partner Payout Profile Workflow (`PROPOSED DESIGN`)

### 3.1 Single-Active-Method Principle
Consistent with `chk_payout_profile_method CHECK (preferred_method IN ('bank_transfer', 'upi'))`:
- Partners are **never required** to submit both bank and UPI details simultaneously.
- When `preferred_method = 'bank_transfer'`, `bank_name`, `ifsc_code`, and `account_number` are required; `upi_id` remains `NULL`.
- When `preferred_method = 'upi'`, `upi_id` is required; bank columns remain `NULL`.

### 3.2 Partner Payout Profile State Machine
```mermaid
stateDiagram-v2
    [*] --> unverified: POST /payout-profile (initial save)
    unverified --> pending_review: POST /kyc or PUT destination complete
    pending_review --> verified: Admin POST /verify (kyc & bank verified)
    pending_review --> rejected: Admin POST /reject (reason required)
    rejected --> pending_review: Partner resubmits corrected KYC/destination
    verified --> pending_review: Partner edits sensitive PAN / Bank / UPI / IFSC
```

### 3.3 Security & Masking Rules Across Endpoints
- **Never Returned in Ordinary GET/POST/PUT Responses:** `account_number_encrypted`, `upi_id_encrypted`, `pan_encrypted`, `account_fingerprint_hash`, `pan_hash`, `encryption_key_version` internal key metadata, or `PAYOUT_PII_*` hints.
- **Safe Masked Response Shape:** Returns `accountHolderName`, `preferredMethod`, `bankName`, `ifscCode`, `accountNumberMasked` (`"XXXX" + account_number_last4`), `upiIdMasked` (`upi_id_masked`), `panMasked` (`pan_last4 ? "XXXXXX" + pan_last4 : null` — storing last 4 chars e.g. `1234X` cleanly), `gstin`, `kycStatus`, `bankVerificationStatus`, `verifiedAt`, `rejectionReason`.
- **Re-Verification Protection:** Modifying `pan`, `account_number`, `ifsc_code`, or `upi_id` when `kyc_status = 'verified'` OR `bank_verification_status = 'verified'` MUST inside one DB transaction:
  1. Reject with `409 PAYOUT_IN_FLIGHT_PROFILE_LOCKED` if `EXISTS (SELECT 1 FROM partner_payouts WHERE partner_id = $1 AND status IN ('requested', 'pending', 'processing'))` (matching `uq_partner_payouts_active_lock`!).
  2. Otherwise reset `kyc_status = 'pending_review'` / `bank_verification_status = 'pending'`, clear `verified_at`/`verified_by`, and audit-log destination rotation.
- **Duplicate Instrument Collisions:** Duplicate `pan_hash` or `account_fingerprint_hash` across distinct `partner_id` values triggers a Fraud Review Alert flag in Admin `GET /api/admin/payout-profiles/:partnerId` without leaking Partner B's identity to Partner A.

---

## 4. Payout Request Lifecycle & Transactional Workflow (`PROPOSED DESIGN`)

### 4.1 Complete State Transition Matrix (`partner_payouts.status`)

| From | To | Trigger | Actor | Financial / Ledger Action (All Pure `BigInt` Paise) |
|---|---|---|---|---|
| `NULL` | `requested` | `POST /api/partner/payouts` | `Partner` (`active`) | Locks `L1→L3→L4a`; reserves whole `'available'` earnings (`status='reserved'`, `payout_id=P.id`); creates FIFO `'reserved'` clawback allocations; appends `'reserved_for_payout'`; writes snapshot `gross = reserved - clawback`, `net = gross - tds`, `amount = net`. |
| `requested` | `pending` | `POST /admin/payouts/:id/review` | `FinancialReviewer` | Audit log `payout_reviewed`; earnings & allocations remain `'reserved'`. |
| `requested` / `pending` | `rejected` | Admin `/reject` **OR** Scenario C/D full refund on reserved earning | `FinancialReviewer` / `Approver` / `System` | Earnings `'reserved' → 'available'` (`payout_id=NULL`, `'payout_released'`); refunded earning (Scenario C/D) `'reserved' → 'reversed'`; allocations `'reserved' → 'released'` (`released_at=NOW()`); **monetary snapshot columns remain immutable**. |
| `pending` *(or `requested` if single-step config)* | `processing` | Admin `/approve` → `/process` | `Approver` → `SettlementOperator` | Sets `reviewed_by`, `reviewed_at`; locks for wire/RazorpayX dispatch (`P` remains covered by `uq_partner_payouts_active_lock`). |
| `processing` | `completed` | Admin `/complete` **OR** Verified Provider Webhook | `SettlementOperator` / `Webhook` | Sets `settled_at=NOW()`, `reference_number`, `invoice_number`; reserved earnings → `'paid'` (`'settled_paid'`); `'reserved'` allocations → `'settled'` (`settled_at=NOW()`, `'clawback_settled'`); Scenario E provisional `R1` remains `'clawback_liability_created'`. |
| `processing` | `failed` | Admin `/fail` **OR** Verified Provider Webhook | `SettlementOperator` / `Webhook` | Invokes `RefundReversalService.handleProcessingPayoutOutcome('failed')`: Scenario E refunded `E1` `'reserved' → 'reversed'`, `R1 → 'clawback_voided'` (+ `'clawback_voided'` event); non-refunded siblings → `'available'` (`'payout_released'`); prior allocations → `'released'`; **monetary snapshot columns remain immutable**. |
| `completed` | `reversed` | Admin `/reverse` (dual-admin) **OR** Bank bounce webhook | `FinancialApprover` + `SuperAdmin` / `Webhook` | Unrefunded `'paid'` earnings released to `'available'` (`payout_id=NULL`, `'payout_released'`); settled allocations → `'reversed'` (`reversed_at=NOW()`) + compensating `'clawback_incurred'` (`cb_reopen_...`); paid earnings with active Scenario F/G clawbacks stay excluded. |

### 4.2 Authoritative Sequence & Locking Boundary (`POST /api/partner/payouts`)
```mermaid
sequenceDiagram
    autonumber
    participant P as Partner Client
    participant MW as requirePartner + RateLimit
    participant Ctrl as PartnerPayoutController
    participant Svc as PartnerPayoutService (prisma.$transaction)
    participant PG as PostgreSQL (0077 Constraints & Triggers)
    participant Notif as NotificationService

    P->>MW: POST /api/partner/payouts (Idempotency-Key)
    MW-->>Ctrl: Verified req.partner (status='active')
    Ctrl->>Svc: createPayoutRequest(partnerId, idempotencyKey, payload)
    Svc->>PG: Check idempotency_key -> return existing 200/201 if replayed
    Svc->>PG: L1: SELECT partners WHERE id=$partnerId FOR UPDATE
    Note over Svc,PG: Re-verify partner.status='active', BDR policy gate, KYC/bank verified,<br/>and 0 active payouts (uq_partner_payouts_active_lock)
    Svc->>PG: Check verified partner_payout_profiles (read payout_profile_id)
    Svc->>PG: L3: SELECT partner_earnings WHERE partner_id=$1 AND status='available' AND payout_id IS NULL ORDER BY available_at, created_at, id FOR UPDATE
    Svc->>PG: L4a: SELECT partner_commission_reversals WHERE partner_id=$1 AND status='clawback_liability_created' ORDER BY created_at, id FOR UPDATE
    Svc->>PG: Compute BigInt reserved, clawbackOffset, gross, TDS(BDR-06), netPayable
    Note over Svc: Assert netPayable > 0n & gross >= approvedMinThreshold(BDR-04)
    Svc->>PG: INSERT partner_payouts (immutable monetary snapshot + profile dest snapshot)
    Svc->>PG: UPDATE partner_earnings SET status='reserved', payout_id=$payoutId
    Svc->>PG: INSERT partner_payout_clawback_allocations (status='reserved', FIFO)
    Svc->>PG: L5: INSERT partner_earning_events ('reserved_for_payout') + partner_payout_audit_logs ('payout_requested')
    PG-->>Svc: COMMIT Atomic
    Svc->>Notif: Async enqueue payout_requested notification (deduped)
    Svc-->>Ctrl: 201 Created (string paise amounts, masked destination)
```

### 4.3 Unresolved Policy Configuration Dependencies (No Invented Defaults)
`POST /api/partner/payouts` MUST fail closed (`503 FINANCIAL_POLICY_UNAPPROVED` or `422`) while `financial_policy_registry` lacks approved active versions for:
- `commissionApprovalStatus === 'approved'` (`BDR-01`, `BDR-02`)
- `minPayoutThresholdPaise` (`BDR-04`)
- `withdrawalGranularityMode` (`'whole_all_available'` vs `'selected_whole_earnings'` vs custom, `BDR-08`)
- `tdsConfig` (`rateBps`, `annualExemptionThresholdPaise`, `panRequiredRateBps`, `BDR-06`)
- `kycEnforcementRule` (`mandatoryBeforeFirstPayout`, `BDR-07`)
- `disbursementChannel` (`manual` vs `razorpayx`, `BDR-09`)

---

## 5. Admin Permission Matrix & Separation of Duties (`PROPOSED DESIGN`)

Existing generic `admin` role in `public.admin_profiles` / `user_roles` MUST NOT automatically grant payout financial privileges (`FinancialPolicyRBACService` pattern). Introduce 4 distinct fine-grained financial capability sets resolved server-side from `roles` / `permissions` / `user_permissions` + `admin_profiles`:

| Capability / Action | `FinancialReviewer` | `FinancialApprover` | `SettlementOperator` | `SuperAdmin` |
|---|---|---|---|---|
| View KYC queue & masked profiles (`GET`) | **ALLOW** | **ALLOW** | **DENY** | **ALLOW** |
| Break-glass decrypt/reveal PAN & full Bank (`POST /reveal`) | **DENY** | **ALLOW** (audited) | **DENY** | **ALLOW** (audited) |
| Verify / Reject Partner KYC & Bank (`POST /verify`, `/reject`) | **ALLOW** | **ALLOW** | **DENY** | **ALLOW** |
| View payout queues, reconciliation, audit logs (`GET`) | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |
| Intake review (`requested -> pending`) | **ALLOW** | **ALLOW** | **DENY** | **ALLOW** |
| Approve / Reject payout (`-> rejected` or sign-off) | **DENY** | **ALLOW** | **DENY** | **ALLOW** |
| Execute / Record UTR / Mark Completed or Failed (`-> processing/completed/failed`) | **DENY** | **DENY** *(separation of duties)* | **ALLOW** | **ALLOW** *(dual-check in Prod)* |
| Reverse settled payout (`completed -> reversed`) | **DENY** | **REQ** (1 of 2) | **DENY** | **REQ** (2 of 2) |

**Mandatory Server-Side Separation-of-Duties Guards:**
1. **Self-Dealing Ban (`403 SELF_ACTION_FORBIDDEN`):** Every Admin payout & KYC mutation MUST verify `req.user.id !== partner.user_id`. Because Prefix4Mock supports Expert+Partner dual roles (`P1` architecture), an employee who is also a Partner can NEVER verify their own KYC or approve/settle their own payout.
2. **Reviewer ≠ Settlement Operator (`409 DUAL_CONTROL_VIOLATION`):** For production high-integrity disbursements, `payout.reviewed_by !== req.user.id` when transitioning to `'completed'` (unless explicit single-operator emergency override is configured via `SuperAdmin` dual sign-off).

---

## 6. Financial Accounting & Ledger Integration (`0077` Preserved)

### 6.1 Seven-Table Partner Ledger Relationship Map
```mermaid
erDiagram
    partners ||--o| partner_payout_profiles : "1:0..1 KYC/dest"
    partners ||--o{ partner_payouts : "max 1 active lock"
    partner_payout_profiles ||--o{ partner_payouts : "composite FK (id, partner_id)"
    partner_payouts ||--o{ partner_earnings : "payout_id (1:N whole earnings)"
    partner_earnings ||--o{ partner_earning_events : "append-only stream"
    partner_earnings ||--o{ partner_commission_reversals : "refund/chargeback record"
    partner_payouts ||--o{ partner_payout_clawback_allocations : "composite FK (payout_id, partner_id)"
    partner_commission_reversals ||--o{ partner_payout_clawback_allocations : "composite FK (reversal_id, earning_id, partner_id)"
    partner_earnings ||--o{ partner_payout_clawback_allocations : "composite FK (earning_id, partner_id)"
    partner_payouts ||--o{ partner_payout_audit_logs : "append-only audit"
```

### 6.2 Accounting Treatment & Snapshot Invariance (Pure `BigInt` Paise)
1. **Monetary Snapshot Equations on `partner_payouts` (enforced by `0077` CHECKs + `trg_guard_partner_payout_immutability`):**
   - `gross_amount_paise = reserved_earnings_paise - clawback_offset_paise` (`> 0`)
   - `net_payable_paise = gross_amount_paise - tds_paise` (`> 0`)
   - `amount_paise = net_payable_paise`
   - Once inserted, monetary snapshot columns **never mutate**, including upon `'rejected'` or `'failed'`.
2. **Bucket & Allocation State Rules:**
   - **Available Earnings:** `status = 'available' AND payout_id IS NULL`. Included in `availableGrossPaise`.
   - **Reserved Earnings:** `status = 'reserved' AND payout_id = P.id`. Excluded by `idx_partner_earnings_withdrawable` from double-withdrawal.
   - **Paid Earnings:** `status = 'paid'`. Immutable historical credit under `'completed'` payout; subsequent refund/chargeback creates `'clawback_liability_created'` rather than rewinding `'paid'`.
   - **Pending Clawback Liabilities:** `partner_commission_reversals WHERE status = 'clawback_liability_created'`. Residual unallocated amount per reversal `R`:  
     `remaining(R) = MAX(0n, R.reversed_commission_paise - Σ alloc.allocated_amount_paise WHERE alloc.reversal_id = R.id AND alloc.status IN ('reserved', 'settled'))`.
   - **Reserved Allocations:** Locked to an active payout; max `1` active `'reserved'` allocation per `reversal_id` (`uq_clawback_alloc_active_reversal`). Does NOT emit `'clawback_settled'` yet.
   - **Settled Allocations:** Emitted strictly upon `processing → completed`; updates `settled_at = NOW()` and appends `'clawback_settled'` event (`bucket = 'locked'`).
   - **Released Allocations:** Emitted upon `rejected` / `failed`; sets `released_at = NOW()` and **retains the row linked to failed `payout_id`** so `payout.clawback_offset_paise == Σ alloc.allocated_amount_paise (all statuses) WHERE alloc.payout_id = P.id` always holds for audit, while freeing `R` for next recovery!
   - **Reversed Allocations:** Emitted upon `completed → reversed` (bank bounce); sets `reversed_at = NOW()` and appends compensating `'clawback_incurred'` (`cb_reopen_...`) so recovered clawback reopens cleanly.
   - **Net Withdrawable Balance:** `netWithdrawablePaise = MAX(0n, availableGrossPaise - Σ remaining(R))`. Negative payout is blocked with `422 INSUFFICIENT_WITHDRAWABLE_BALANCE`.

---

## 7. KYC, Encryption & Data Security Design (`PROPOSED DESIGN`)

### 7.1 Dual-Key Isolation & Key Versioning (`PayoutPiiCryptoService`)
Modeling directly on [QuizKeyService](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/quiz-key.service.ts#L16-L158) and [env.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/config/env.ts#L122-L130):
- **Required Unprovisioned Secrets (Fail-Fast in `validateEnv()` for Production):**
  - `PAYOUT_PII_ENCRYPTION_KEY` *(and versioned rotation keys `PAYOUT_PII_ENCRYPTION_KEY_V1`, `PAYOUT_PII_ENCRYPTION_KEY_V2`, ..., plus `PAYOUT_PII_CURRENT_KEY_VERSION`)* — 32-byte (64-hex or >=32-char SHA-256 derived) symmetric key for **AES-256-GCM**.
  - `PAYOUT_PII_HMAC_KEY` — Independent 32-byte key for deterministic **HMAC-SHA-256** lookup hashes (`pan_hash`, `account_fingerprint_hash`).
  - **Mandatory Separation Rule:** Startup/validation MUST throw fatal error if `PAYOUT_PII_ENCRYPTION_KEY === PAYOUT_PII_HMAC_KEY` or either equals `JWT_*` / `APP_SESSION_SECRET` / `QUIZ_KEY_*`.
- **Authenticated Encryption Format with AAD Binding:**
  - Generate fresh `12-byte` CSPRNG nonce (`crypto.randomBytes(12)`) per field write (`account_number_encrypted`, `upi_id_encrypted`, `pan_encrypted`).
  - Bind **Additional Authenticated Data (AAD):** `aad = Buffer.from("${partnerId}:v${keyVersion}:${fieldName}", "utf8")`.
  - Store `${ivHex}:${authTagHex}:${ciphertextHex}` paired with `encryption_key_version = <int>` on `partner_payout_profiles`.
  - Why AAD matters: Even a privileged DB attacker copying Partner A's encrypted `account_number_encrypted` into Partner B's row fails GCM tag verification on decryption!
- **Deterministic Normalized Hashing (`HMAC-SHA-256`):**
  - `pan_hash = HMAC_SHA256(PAYOUT_PII_HMAC_KEY, pan.trim().toUpperCase())`
  - `account_fingerprint_hash = HMAC_SHA256(PAYOUT_PII_HMAC_KEY, "${ifscCode.trim().toUpperCase()}:${accountNumber.replace(/\\s+/g, '')}")`
- **Key Rotation Strategy:**
  - Read `encryption_key_version` from the row to select `PAYOUT_PII_ENCRYPTION_KEY_V<n>` (or fallback keyring map) during decryption.
  - Increment `PAYOUT_PII_CURRENT_KEY_VERSION` for new writes, then run an offline re-encryption batch job updating old rows `version -> newVersion` inside per-row transactions (`updated_at = NOW()`), retiring old key only after `COUNT(*) WHERE encryption_key_version < newVersion = 0`.
- **Logging & Redactor Hardening ([redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts#L7-L10)):**
  - Expand `SENSITIVE_KEY_REGEX` / `PARTIAL_SENSITIVE_KEY_REGEX` to redact `pan`, `pan_number`, `pan_encrypted`, `pan_hash`, `account_number`, `account_number_encrypted`, `account_fingerprint_hash`, `upi_id`, `upi_id_encrypted`, `gstin`, `ifsc_code`, `bank_account_details`, `payout_pii_*`, `x-razorpay-signature`.
  - Every `POST /admin/payout-profiles/:partnerId/reveal` call MUST write an immutable security/audit record containing `actor_id`, `partner_id`, `fields_revealed`, and mandatory `reason` **before** decryption executes.
- **Verification & Legal Retention Dependencies:**
  - Syntax & format validation (PAN regex, IFSC regex, UPI syntax) runs in backend Zod/controller layer.
  - Name-match & bank ownership confirmation requires either Admin manual review + proof check OR penny-drop verification API (`BDR-07` / `BDR-09` gated).
  - Tax/KYC retention period & deletion rules (India Income Tax / PMLA vs DPDP Act erasure exceptions while `partner_payouts` exist) remain **Legal/CA dependent (`BDR-07`)** — zero premature hard-delete routes may bypass `ON DELETE RESTRICT`.

---

## 8. Payment Provider Adapter Architecture (`IPayoutProvider` — `BDR-09` Gated)

### 8.1 Option Comparison (`BDR-09`: Unapproved)

| Dimension | Option A: `ManualBankPayoutProvider` | Option B: `RazorpayXPayoutProvider` |
|---|---|---|
| Settlement Execution | Settlement Operator exports approved queue, initiates NEFT/IMPS/UPI manually, records UTR on `/complete` | Adapter calls RazorpayX Contacts → Fund Accounts → Payouts API with `X-Payout-Idempotency` |
| Confirmation Mechanism | Synchronous Admin action (`/complete` or `/fail`) | Asynchronous webhook (`/api/webhooks/payouts/razorpayx`) + reconciliation poller (`GET /payouts/:providerId`) |
| PII Decryption Scope | Requires audited `/reveal` (or secure masked export) for Admin bank entry | Server adapter decrypts destination once when creating Fund Account and stores tokenized `verification_provider_ref` / fund account ID |
| Launch Readiness | No external merchant activation needed; supports immediate controlled manual ops once BDRs approved | Requires RazorpayX live account, IP allowlist, balance pre-funding, and webhook secret (`NOT VERIFIED`) |

### 8.2 Proposed `IPayoutProvider` Interface & Safety Contract
```ts
export interface IPayoutProvider {
  readonly providerName: 'manual' | 'razorpayx';
  createOrUpdateBeneficiary(params: BeneficiarySyncInput): Promise<{ providerContactId: string; providerFundAccountId: string }>;
  initiateDisbursement(params: {
    payoutId: string;
    partnerId: string;
    amountPaise: bigint; // converted to gateway minor integer only at adapter boundary
    currency: 'INR';
    mode: 'NEFT' | 'IMPS' | 'UPI' | 'MANUAL';
    idempotencyKey: string; // deterministic e.g. `p4m_po_${payoutId}`
  }): Promise<{ providerPayoutId: string; status: 'processing' | 'queued' }>;
  fetchDisbursementStatus(providerPayoutId: string): Promise<{ status: 'processing' | 'processed' | 'failed' | 'reversed'; utr?: string; failureReason?: string }>;
  verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean;
  parseWebhookEvent(rawBody: string): PayoutWebhookEvent;
}
```
- **Timeout & Retry Rule:** Network timeouts or `5xx` from an external payout API MUST **NEVER** blindly trigger `processing -> failed` or create a second payout request; the payout stays `'processing'` and a reconciliation job calls `fetchDisbursementStatus` with the exact same `idempotencyKey` (`p4m_po_${payoutId}`) before any transition.
- **Webhook Processing (`WebhookController` pattern):** Verify raw-body HMAC (`crypto.timingSafeEqual`), reserve `x-razorpay-event-id` via `PaymentIdempotencyService`, verify `partner_payouts` monetary match (`amount_paise`), then execute `RefundReversalService.handleProcessingPayoutOutcome` (`completed` / `failed`) or bank-return reversal under `L1→L5` locks.

---

## 9. Notification & Remittance PDF Architecture (`PROPOSED DESIGN`)

### 9.1 Notification Events (`NotificationService` + `EmailService`)
Extend [NotificationService](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/notification.service.ts#L1-L230) with deduplicated `public.notifications` + SMTP dispatch (keyed on `(user_id, type, payout_id)` or notification event key inside `data` JSON so retries never double-email):

| Event Code | Trigger | Priority | Masked / Safe Payload Rule |
|---|---|---|---|
| `partner_payout_requested` | `POST /api/partner/payouts` commits | `normal` | Payout number, gross/net INR display, masked last4/VPA (`no full PAN/acct`) |
| `partner_payout_under_review` | `requested -> pending` | `normal` | Payout number, submitted timestamp |
| `partner_payout_approved` | Admin `/approve` | `high` | Payout number, expected settlement queue note |
| `partner_payout_rejected` | Admin `/reject` OR Scenario C/D auto-reject | `high` | Payout number, rejection reason, released available INR notice |
| `partner_payout_processing` | `pending -> processing` | `normal` | Payout number, channel notice |
| `partner_payout_completed` | `processing -> completed` | `high` | Payout number, net INR settled, UTR/reference, link to Remittance Advice |
| `partner_payout_failed` | `processing -> failed` | `high` | Payout number, failure reason, restored withdrawable balance summary |
| `partner_payout_reversed` | `completed -> reversed` | `high` | Payout number, bank-return reference, reopened balance notice |
| `partner_kyc_action_required` | KYC/Bank `'rejected'` OR unverified payout blocker | `high` | Exact field/action needed (`pan` / `bank_transfer` / `upi`), Admin rejection reason |

### 9.2 Remittance Advice PDF (`pdf-lib`, `BDR-10` Gated)
Following [subscription.controller.ts:1050-1095](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/subscription.controller.ts#L1050-L1095) (`PDFDocument`, `StandardFonts.Helvetica` / `HelveticaBold`):
- Issued **strictly** for `status = 'completed'` payouts (`409 PAYOUT_NOT_SETTLED` otherwise).
- Serial numbering stored immutably in `partner_payouts.invoice_number` (`uq_partner_payouts_invoice_number`, checked non-empty by `chk_payout_invoice_not_empty`) and metadata snapshot in `invoice_metadata`.
- **Mandatory Legal Guard (`BDR-10`):** Default document header MUST read **"COMMISSION PAYOUT REMITTANCE ADVICE"** (NOT "Tax Invoice") unless CA/Legal (`BDR-10`) approves GST B2B/RCM treatment and `tds_rate_bps`/`tds_paise` statutory section disclosures (`BDR-06`). Display strictly masked destination details (`account_number_last4` / `upi_id_masked`), reserved earning count, clawback offset applied, `tds_paise`, `net_payable_paise`, and UTR.

---

## 10. Security Threat Model (`14` Threat Vectors)

| # | Threat Vector | Attack Surface | Defense-in-Depth Mitigation |
|---|---|---|---|
| 1 | **Partner IDOR** | Supplying foreign `partnerId` or `payoutId` in URL/body/query | Ignore body `partnerId`; derive exclusively from verified `req.partner.id`; filter every query with `WHERE id = $id AND partner_id = req.partner.id`; verify `404`/`403` parity. |
| 2 | **Cross-Partner Data / Allocation Mixing** | Linking Partner B's payout profile or earning/reversal to Partner A | PostgreSQL `0077` composite FKs (`fk_partner_payouts_profile_partner`, `fk_clawback_alloc_payout_partner`, `fk_clawback_alloc_reversal_composite`, `fk_clawback_alloc_earning_partner`). |
| 3 | **Admin Privilege Escalation** | Non-finance Admin (e.g., Content Admin) approves or settles payouts | `requirePayoutPermission(...)` checks `roles`/`user_permissions`/`admin_profiles` server-side + `req.user.id !== partner.user_id` self-action block; generic Admins get `403`. |
| 4 | **Duplicate Payout Requests** | Partner double-clicks or fires parallel `POST /payouts` | `L1 partners FOR UPDATE` lock + `uq_partner_payouts_active_lock` partial unique index + required `Idempotency-Key` header (`uq_partner_payouts_idempotency`). |
| 5 | **Replay Attacks** | Re-submitting captured API request or CSRF from browser | Short-lived JWT + `validateOrigin` CSRF check ([auth.middleware.ts:50](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/auth.middleware.ts#L50)) + `Idempotency-Key` payload-hash comparison (`409 IDEMPOTENCY_PAYLOAD_MISMATCH` if params differ). |
| 6 | **Idempotency Collisions** | Keys truncated > 64 chars or colliding across operations | `deriveBoundedKey` (`prefix_sha256`, `<= 64` chars) on events/reversals + scoped `(partner_id, idempotency_key)` / UUIDv4 request keys (`VARCHAR(256)` on `partner_payouts`). |
| 7 | **Webhook Spoofing** | Forged payout completion webhook to `/api/webhooks/payouts/*` | Express raw-body buffer before `express.json()` ([app.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/app.ts#L26)), HMAC-SHA256 checked via `crypto.timingSafeEqual`, fail-closed `401` on invalid/missing signature. |
| 8 | **Webhook Replay / Out-of-Order Delivery** | Replaying settled/failed webhook multiple times | Event deduplication in `payment_events`/`PaymentIdempotencyService` + `L1→L2` locked state validation + unique event idempotency keys (`settle_`, `cb_settle_`, `void_cb_`). |
| 9 | **KYC PII Data Leakage** | Encrypted/plain PAN or account numbers in logs, errors, or API JSON | Expand [redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts), disallow `SELECT *` in profile queries, strict DTO masking, audited `/reveal` endpoint with `reason`. |
| 10 | **Audit Log Tampering** | Updating or deleting `partner_payout_audit_logs` | DB trigger `trg_guard_partner_payout_audit_append_only` rejects ALL `UPDATE`/`DELETE` (`23001`), even from `service_role`/`postgres`; `chk_payout_audit_non_system_actor` enforces actor attribution. |
| 11 | **Concurrent Payout Requests** | Racing withdrawal attempts exhausting balance twice | Serialized under `L1 partners FOR UPDATE`; `L3 partner_earnings` locked & moved to `'reserved'`, excluded by `idx_partner_earnings_withdrawable`. |
| 12 | **Concurrent Refunds vs Payout / Maturation** | Refund webhook arrives while payout `requested`/`pending`/`processing` or maturation batch runs | Strict lock hierarchy `L1→L2→L3→L4a→L4b→L5`; Scenarios C/D auto-reject; Scenario E defers via `'clawback_liability_created'` + `'clawback_voided'` on failure. |
| 13 | **Financial Snapshot Mutation** | Rewriting `clawback_offset_paise`, `tds_paise`, `net_payable_paise`, or rewinding `'completed'` | `trg_guard_partner_payout_immutability` blocks ALL updates to reservation-time monetary fields (`23514`) & deletes (`23001`) at database level. |
| 14 | **Unauthorized Payout Settlement** | Admin marks payout completed without UTR, self-settles, or skips review | Strict `SettlementOperator` role, `actorId !== partner.user_id`, mandatory `reference_number`, `reviewed_by !== actorId` dual control, and `chk_payout_settled_timestamp`. |

---

## 11. Request / Response Contracts & Error Catalogue (`PROPOSED DESIGN`)

### 11.1 `POST /api/partner/payouts` Contract
**Headers:** `Authorization: Bearer <token>` *(or verified session cookie)*, `Idempotency-Key: <uuid-or-client-key-8..128>`  
**Request Body (`BDR-08` Dependent):**
```json
{
  "mode": "all_eligible",
  "notes": "Optional payout request note (max 500 chars)"
}
```
*(If `BDR-08` selects subset whole-earning selection, add optional `earningIds?: string[]` UUID array validated to belong to `partner_id` & `status = 'available'`.)*

**Success Response (`201 Created` — all monetary amounts strictly decimal paise strings):**
```json
{
  "success": true,
  "message": "Payout request submitted successfully",
  "data": {
    "id": "b1c2d3e4-0000-4000-8000-000000000001",
    "payoutNumber": "PO-202612-000042",
    "status": "requested",
    "currency": "INR",
    "reservedEarningsPaise": "120000",
    "clawbackOffsetPaise": "30000",
    "grossAmountPaise": "90000",
    "tdsRateBps": 0,
    "tdsPaise": "0",
    "netPayablePaise": "90000",
    "amountPaise": "90000",
    "reservedEarningsCount": 3,
    "allocatedClawbacksCount": 1,
    "payoutMethod": "bank_transfer",
    "payoutDestination": {
      "preferredMethod": "bank_transfer",
      "accountHolderName": "Rahul Sen",
      "bankName": "HDFC Bank",
      "ifscCode": "HDFC0001234",
      "accountNumberMasked": "XXXX5678"
    },
    "createdAt": "2026-12-04T14:15:00.000Z"
  }
}
```

### 11.2 Standardized Payout & KYC Error Code Catalogue
| HTTP | Error Code | Trigger Condition |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Invalid IFSC, PAN, UPI VPA, missing `Idempotency-Key`, invalid UUID path param |
| `401` | `UNAUTHORIZED` | Missing/expired session token |
| `403` | `PARTNER_INACTIVE` | Partner status is `paused`, `suspended`, or `terminated` |
| `403` | `INSUFFICIENT_PAYOUT_PERMISSION` | Admin lacks required financial sub-role capability |
| `403` | `SELF_ACTION_FORBIDDEN` | Admin attempts to verify/approve/settle own Partner account or request |
| `404` | `PAYOUT_NOT_FOUND` / `PAYOUT_PROFILE_NOT_FOUND` | Missing resource or foreign `partner_id` mismatch (non-disclosing) |
| `409` | `ACTIVE_PAYOUT_IN_FLIGHT` | Another payout in `requested | pending | processing` (`uq_partner_payouts_active_lock`) |
| `409` | `PAYOUT_IN_FLIGHT_PROFILE_LOCKED` | Attempt to mutate sensitive KYC/bank fields while active payout exists |
| `409` | `IDEMPOTENCY_PAYLOAD_MISMATCH` | Same `Idempotency-Key` reused with different parameters |
| `409` | `INVALID_PAYOUT_TRANSITION` | Illegal state transition (e.g., `completed -> failed`) |
| `409` | `DUAL_CONTROL_VIOLATION` | Same admin attempted both intake review and settlement completion |
| `422` | `KYC_NOT_VERIFIED` | `kyc_status !== 'verified'` or `bank_verification_status !== 'verified'` (per `BDR-07`) |
| `422` | `INSUFFICIENT_WITHDRAWABLE_BALANCE` | `availableGross <= outstandingClawback` (`netWithdrawablePaise === 0n`) or `< threshold` (`BDR-04`) |
| `429` | `RATE_LIMIT_EXCEEDED` | Excessive payout requests or `/reveal` attempts |
| `503` | `FINANCIAL_POLICY_UNAPPROVED` | Required policy decision (`BDR-01..10`) not yet approved/activated in `financial_policy_registry` |
| `503` | `PII_CRYPTO_NOT_CONFIGURED` | `PAYOUT_PII_ENCRYPTION_KEY` / `PAYOUT_PII_HMAC_KEY` missing or invalid |

---

## 12. Business Decision Register (`BDR-01` to `BDR-10` — All Unapproved)

*(Zero BDR items are assumed approved; zero `financial_policy_registry` records were seeded in P2C.3.)*

| ID | Unresolved Question | Why Needed | Approver | Affected APIs / Services | Options & Tradeoffs | Safe to Implement Pre-Approval |
|---|---|---|---|---|---|---|
| **BDR-01** | Keep separate `partner_earnings`/`payouts` ledger vs merge into `user_wallets`? | Determines wallet unification vs affiliate ledger separation | Finance / Admin (`PENDING_USER_DECISION`) | Payout Summary, `/partner/payouts`, Dashboard | **A:** Separate Partner ledger (matches `0077`/`POL-019`). **B:** Unify into `user_wallets` (requires migration). | Structural services reading separate ledger + fail-closed policy check |
| **BDR-02** | Net Revenue ex-GST vs Gross Commission Base? | Determines order-level `net_revenue_paise` base | Finance / CA (`REQUIRES_CA_REVIEW`) | `PaymentAttributionService`, Remittance breakdown | **A:** Ex-18% GST (`~15.25%` lower base). **B:** Gross order. | Integer BigInt parameterized GST extraction (`approvalStatus='unapproved'` default) |
| **BDR-03** | Cooling-off hold period (`7` / `14` / `30` days)? | Sets `available_at` & maturation delay | Finance / Legal (`REQUIRES_LEGAL_REVIEW`) | `LedgerMaturationService`, Attribution | Shorter = higher clawbacks; `14`d balances partner UX & refund window. | Parameterized `holdingPeriodDays` read from approved registry |
| **BDR-04** | Minimum withdrawal threshold (e.g., `₹500` / `₹1,000` / `₹2,000`)? | Controls transfer costs & queue spam | Finance / Admin (`PENDING_USER_DECISION`) | `POST /api/partner/payouts`, Summary eligibility | Lower increases NEFT volume & admin ops; higher delays small partners. | Config lookup returning `503` if threshold policy unapproved |
| **BDR-05** | Legal enforceability of post-payout clawbacks / future offsets? | Governs customer refund & bank-chargeback deductions | Finance / CA / Legal (`REQUIRES_LEGAL_REVIEW`) | `RefundReversalService` Scenarios E/F/G, Payout offsets | Requires Partner Terms consent before deducting from subsequent payouts. | Scenario E–G allocation & `'clawback_voided'` mechanics in code |
| **BDR-06** | Sec. 194H TDS rate (`2%` vs `5%`), annual FY threshold (`₹15k`/`₹20k`), & 20% missing-PAN rule? | Governs `tds_rate_bps` & `tds_paise` withholding formula | **CA / Legal** (`REQUIRES_CA_REVIEW`) | `PartnerPayoutService`, Remittance Advice PDF | Wrong TDS triggers statutory penalty/interest under Income Tax Act. | Pure `BigInt` TDS calculator hook defaulting to blocked until CA approves |
| **BDR-07** | Mandatory PAN + Bank verification for all partners vs threshold-exempt + data retention period? | Controls `POST /payouts` KYC gate & PII retention rules | CA / Legal / Admin (`REQUIRES_LEGAL_REVIEW`) | `PartnerPayoutProfileController`, Crypto deletion workflow | Mandatory PAN avoids Sec. 206AA 20% TDS; affects partner onboarding friction. | Encrypted profile CRUD + masking + manual Admin verification queue |
| **BDR-08** | Whole-earning batch (`all_eligible` / subset) vs custom rupee withdrawal amount? | Preserves `1 earning -> 1 payout_id` vs M:N split join table | Finance / Admin (`PENDING_USER_DECISION`) | `POST /api/partner/payouts` request DTO | Whole earnings preserve simple `partner_earnings.payout_id` FK; custom amount requires a split join table migration. | Whole-earning FIFO reservation service design |
| **BDR-09** | v1 disbursement channel: Manual NEFT/UPI + UTR vs RazorpayX API? | Determines `/process`, `/complete`, webhooks & secret requirements | Admin / Finance (`PENDING_USER_DECISION`) | `IPayoutProvider`, `/webhooks/payouts`, `/reveal` | Manual launches faster with `/reveal`; RazorpayX needs gateway onboarding & webhook secret. | Provider-agnostic `IPayoutProvider` interface + `ManualBankPayoutProvider` skeleton |
| **BDR-10** | Remittance Advice PDF vs Partner GST Tax Invoice / RCM? | Controls PDF template title, `gstin` usage, & accounting vouchers | **CA / Legal** (`REQUIRES_CA_REVIEW`) | `GET /remittance-advice`, `invoice_metadata` | Unregistered partners use Remittance Advice; GST-registered need formal tax compliance. | Non-GST `pdf-lib` template blocked until `BDR-10` resolved |

---

## 13. Comprehensive Test Strategy (`13` Categories — Pre-Implementation Blueprint)

All future P2C.4 / P2C.5 tests MUST isolate unit tests, HTTP controller tests, concurrent PostgreSQL tests (rollback or dedicated ephemeral cleanup), and external mock gateway tests:
1. **Partner Authorization Tests:** Unauthenticated (`401`), non-partner (`403`), `paused`/`suspended`/`terminated` (`403`), `active` (`200`).
2. **Admin Permission Tests:** Generic admin without finance role denied (`403`); `FinancialReviewer` cannot settle (`403`); self-verification/self-approval blocked (`403 SELF_ACTION_FORBIDDEN`); reviewer ≠ settlement operator enforced (`409`).
3. **IDOR Tests:** Partner A requesting `GET /api/partner/payouts/:B_id` or `GET /remittance-advice` returns `404` without leaking existence.
4. **KYC Masking & Crypto Tests:** Confirm responses NEVER contain raw PAN/account/UPI/hashes; AAD mismatch across partners throws GCM auth error; `redactor.ts` masks all PII keys in logs; `/reveal` writes audit log **before** decryption.
5. **Payout Idempotency Tests:** Same `Idempotency-Key` + identical body replays stored response (`201`/`200`) with zero second payout; same key + altered body returns `409 IDEMPOTENCY_PAYLOAD_MISMATCH`.
6. **Concurrent Payout Request Tests:** Simultaneous `Promise.allSettled` `POST /api/partner/payouts` against live PostgreSQL creates exactly `1` payout (`uq_partner_payouts_active_lock` + `L1`) and returns `409 ACTIVE_PAYOUT_IN_FLIGHT` to the loser.
7. **Refund vs Payout Race Tests:** Concurrent `POST /payouts` vs `RefundReversalService` + concurrent `LedgerMaturationService` vs `RefundReversalService` preserve zero double-count.
8. **Clawback Allocation Tests:** Partial & full clawback offsets, Scenario C/D allocation release & re-allocation, `uq_clawback_alloc_active_reversal` enforcement, `net <= 0` returning `422`.
9. **Payout Failure & Retry Lifecycle Tests:** Scenario E `processing -> failed` (`'clawback_voided'`, `'payout_released'`, A0 `'released'`, failed payout monetary snapshot immutable), subsequent retry payout cleanly picking up surviving E2 & R0.
10. **Webhook Signature & Replay Tests:** Missing signature (`400`), forged HMAC (`401`), key-reordering preservation via `express.raw`, duplicate event ID returning `200 { duplicated: true }`.
11. **Audit Immutability Tests:** Attempting SQL `UPDATE`/`DELETE` on `partner_payout_audit_logs` or monetary fields on `partner_payouts` raises PostgreSQL exception (`23001`/`23514`).
12. **Financial Reconciliation Tests:** Reconcile `payout.clawback_offset_paise == Σ alloc.allocated_amount_paise` (all statuses) vs active recovery (`status IN ('reserved','settled')`) vs event stream (`accrued`, `matured`, `reversed_*`, `reserved_for_payout`, `payout_released`, `settled_paid`, `clawback_*`).
13. **Notification Tests:** Verify deduplicated `public.notifications` + masked email dispatch across all 9 events with zero PII leaks.

---

## 14. Implementation Roadmap & Dependency Graph

```mermaid
flowchart TD
    DONE["P2C.2B Complete: Migration 0077 + Prisma + Ledger Concurrency"] --> P2C4A["P2C.4A: Env & Crypto Foundation (redactor.ts + PayoutPiiCryptoService + RBAC Middleware)"]
    DONE --> P2C4B["P2C.4B: Payout Profile KYC APIs + Masked DTOs + Admin KYC Review"]
    BDR_GATE["BDR-01..BDR-10 Formal Sign-Off & financial_policy_registry Seeding"] --> P2C4C["P2C.4C: Partner Payout Request + Admin Settlement APIs + IPayoutProvider + Notifications + pdf-lib Advice"]
    P2C4A --> P2C4B
    P2C4B --> P2C4C
    P2C4C --> P2C5["P2C.5: Partner + Admin Dashboard Payout UI & Staging E2E Sign-Off"]
```

- **Safe Pre-BDR Track (`P2C.4A` & `P2C.4B`, after `PAYOUT_PII_*` secret provisioning):** Expand `redactor.ts`, enforce `app.ts` raw webhook prep, build `PayoutPiiCryptoService` (AES-256-GCM + AAD + key rotation), build financial RBAC permission guards, and implement encrypted `/api/partner/payout-profile*` + Admin `/api/admin/payout-profiles*` + read-only `/summary` & `/payouts` inspection endpoints (keeping payout initiation strictly fail-closed until policies are approved).
- **Policy-Gated Track (`P2C.4C`, strictly AFTER `BDR-01`–`BDR-10` sign-off):** Implement `POST /api/partner/payouts`, `/admin/payouts/*` settlement state machine, `IPayoutProvider` (`ManualBankPayoutProvider` or `RazorpayXPayoutProvider`), webhooks, notifications, and `pdf-lib` Remittance Advice.

---

## 15. Known Risks, Unresolved Questions & Final Verdict

1. **`PAYOUT_PII_ENCRYPTION_KEY` & `PAYOUT_PII_HMAC_KEY` Unprovisioned (`ENV BLOCKER`):** Profile encryption/hashing endpoints cannot execute live until distinct 32-byte secrets are provisioned in staging/production `.env`.
2. **All 10 Policy Decisions (`BDR-01`–`BDR-10`) Pending:** Statutory TDS (`BDR-06`), GST/Remittance document format (`BDR-10`), minimum withdrawal (`BDR-04`), hold days (`BDR-03`), clawback terms (`BDR-05`), and disbursement channel (`BDR-09`) remain awaiting formal Finance/CA/Legal/Admin approval (`financial_policy_registry = 0` rows).
3. **Paused Partner Read-Only Question (`OPEN QUESTION`):** Confirm whether `paused` Partners should retain read-only access to historical `/api/partner/payouts` (requiring an explicit `verifyPartnerReadOnlyAuthorization` guard) or stay fully blocked under existing `verifyPartnerAuthorization`.

### Final Readiness Verdict: **`READY WITH DOCUMENTED LIMITATIONS`**
Architectural blueprint, database contracts (`0077`), concurrency lock ordering (`L1→L5`), RBAC separation of duties, encryption architecture, provider adapter contract, threat model, and API schemas are complete and ready for `P2C.4` **only after** `PAYOUT_PII_*` secret provisioning (`P2C.4A`/`4B`) and explicit `BDR-01`–`BDR-10` sign-offs (`P2C.4C`). Zero source, schema, SQL, or staging data changes were made in P2C.3.
