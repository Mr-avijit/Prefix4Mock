# PHASE P2C.1 — PARTNER PAYOUT ARCHITECTURE DESIGN & DATABASE MIGRATION BLUEPRINT
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Phase:** P2C.1 — Architecture & Migration Blueprint (Strictly DESIGN ONLY — zero code/DB/migration writes executed)  
**Verified Staging Baseline:** Supabase PostgreSQL `oeqhtwianluoghquplkl` (PostgreSQL `17.6`, P2A + P2B.1 `_migrations` reconciled + P2B.2 Prisma `6.19.3` parity aligned)  
**Status Legend:** `VERIFIED` | `PROPOSED` | `REQUIRES APPROVAL` | `BLOCKED` | `NOT VERIFIED`

---

## 1. Current-State Architecture (`VERIFIED`)

Inspection of staging `oeqhtwianluoghquplkl`, `backend/prisma/schema.prisma`, and backend services confirms the following verified baseline:

| Layer | Current Verified State | Key Gaps & Vulnerabilities |
|---|---|---|
| **Ledger Separation (`POL-019`, `POL-025`)** | `VERIFIED` — `user_wallets` (`UNIQUE (user_id)`, single `role` scalar) serves Student refunds & Expert library rewards. Affiliate commissions live separately in `partner_earnings`, `partner_earning_events`, `partner_commission_reversals`, `partner_payouts`. | `ExpertContributorGuidelinesTab.tsx` copy mentions Wallet withdrawal; unified UI must display Partner balances alongside Expert Wallet **without** merging accounting ledgers or TDS buckets. |
| **Attribution & Maturation** | `VERIFIED` — `PaymentAttributionService` enforces BigInt integer paise math (`MathGuard`) and strict `policy.approvalStatus !== 'approved'` gate (defaults `'unapproved'`, `0` balances credited). `LedgerMaturationService` transitions `'pending'` → `'available'` after `available_at`. | Neither `LedgerMaturationService` nor `RefundReversalService` uses `SELECT ... FOR UPDATE` row locking inside transactions. `PaymentAttributionService` catches DB errors silently in non-test environments (`catch` warns & returns in-memory object!). |
| **Refund / Reversal Gaps** | `VERIFIED` — `RefundReversalService.processRefundReversal` reverses `'pending'` (`hold_reversed`) and `'available'` (`balance_debited`), and simulates partial refunds (`simulation_only`). | **CRITICAL BUG:** If an earning is already `'paid'` or reserved for payout (`else` branch in `refund-reversal.service.ts:256-268`), reversal silently returns `reversed: false` (`already_reversed`) instead of recording `clawback_liability_created` (`partner_commission_reversals`) & `'clawback_incurred'` event! |
| **Partner Summary & Payouts** | `VERIFIED` — `partner_payouts` (`0` rows) has PK, `payout_number` UQ, `idempotency_key` UQ, `amount_paise BIGINT > 0`, `status` CHECK (`requested`, `pending`, `processing`, `completed`, `rejected`, `failed`, `reversed`), `payout_method` CHECK (`bank_transfer`, `upi`, `manual`, `razorpayx`). | **Zero** payout request/approval/settlement services, controllers, or UI exist. `PartnerService.getSelfPerformanceSummary` returns hardcoded zeros (`attributionOperational: false`). |
| **Concurrency & Security** | `VERIFIED` — `FinancialReconciliationService` checks `p.bank_account_details` for plaintext keys (`account_number`, `ifsc_code`, `upi_id`). | `partners.bank_account_details JSONB` stores unencrypted payout details; `partner_payouts` lacks a 1-active-payout partial unique lock (`POL-018`), TDS breakdown columns (`POL-023`), KYC/PAN verification state (`POL-021`/`POL-022`), or remittance invoice fields. |
| **Notifications & PDFs** | `VERIFIED` — `NotificationService` (`public.notifications` + `EmailService`) + `redactor.ts` (`maskEmail`/`maskPhone`) + `pdf-lib` in `SubscriptionController.generateInvoicePdf` exist. | No payout notification templates, no `redactor.ts` patterns for PAN/bank/IFSC/UPI, and no remittance PDF endpoint. |

---

## 2. Existing Ledger Flow (`VERIFIED`)

```
Subscription Payment Verified
  │
  ▼
PaymentAttributionService.processPaymentAttribution (BigInt MathGuard)
  ├─ Partner inactive / Scenario H renewal / Policy != 'approved' ──▶ partner_payment_attributions only (0 paise liability)
  └─ Policy == 'approved' & active Partner:
       ├─ INSERT partner_payment_attributions (snapshot rate, GST, net revenue)
       ├─ INSERT partner_earnings (status='pending', available_at = now + hold_days)
       └─ INSERT partner_earning_events (event_type='accrued', balance_bucket='pending', idempotency='accrue_<earningId>_<paymentId>')
            │
            ├──[Full Refund while pending]──▶ RefundReversalService → status='reversed', event='reversed_refund'(pending), reversal='hold_reversed'
            │
            └──[now >= available_at & no reversal & policy approved & partner active]
                 ▼
            LedgerMaturationService.matureSingleEarning
                 ├─ UPDATE partner_earnings SET status='available'
                 └─ INSERT partner_earning_events (event_type='matured', balance_bucket='available', idempotency='mature_<earningId>')
                      │
                      ├──[Full Refund while available]──▶ RefundReversalService → status='reversed', event='reversed_refund'(available), reversal='balance_debited'
                      │
                      └──[PROPOSED: Payout Request Reserves Earnings]──▶ status='reserved', payout_id=<uuid>, event='reserved_for_payout'(locked)
```

---

## 3. Proposed Payout Lifecycle (`PROPOSED` / `REQUIRES APPROVAL`)

Authoritative `partner_payouts.status` enum (`0063` CHECK constraint preserved):
`requested` → `pending` (Admin Review) → `processing` (Transfer Initiated) → `completed` (Settled) | `rejected` | `failed` | `reversed`.

### Strict Invariants
1. **Separation of Duties:** A Partner user (`req.user.id === partners.user_id`) MUST NEVER approve, mark `processing`, settle (`completed`), or reverse their own payout (`req.user.id !== partners.user_id` enforced on all Admin transitions).
2. **Whole-Earning Atomic Reservation:** Each payout reserves an exact ordered set of matured `'available'` `partner_earnings` rows (FIFO by `available_at ASC, created_at ASC, id ASC`), summing `Σ earned_amount_paise` minus any unsettled clawbacks (`clawback_incurred` not yet offset by `clawback_settled`), OR Partner withdraws full available eligible net balance (`REQUIRES APPROVAL`: BDR-08).

### Complete State Transition Specification

| Transition | Initiator | Approver | Preconditions | DB Transaction Boundary & Ledger Events | Idempotency | Notification (`NotificationService`) | Audit / Compensation |
|---|---|---|---|---|---|---|---|
| **`NULL → requested`** | Partner (`requirePartner`) | Self-submitted request | `partners.status='active'`, KYC/PAN/Bank verified (per approved policy), `0` active payouts (`uq_partner_payouts_active_lock`), net eligible balance `>= min_threshold`, request `idempotency_key` valid | Lock `partners` `FOR UPDATE` → lock eligible `partner_earnings` (`status='available'`, `payout_id IS NULL`) `FOR UPDATE` (+ open clawback rows) → insert `partner_payouts` (`status='requested'`, immutable `payout_destination_snapshot`, gross/TDS/net) → update `partner_earnings` (`status='reserved'`, `payout_id`) → append `'reserved_for_payout'` (`balance_bucket='locked'`) per earning (`settled` on offset clawbacks if applicable). | `uq_partner_payouts_idempotency` (`idempotency_key`) + `uq_partner_payouts_active_lock` (`WHERE status IN ('requested','pending','processing')`) | Email + in-app notification to Partner ("Payout Requested — #PAY-..."). Masked destination only. | Insert `partner_payout_audit_logs`; auto-rollback entire TX on any failure. |
| **`requested → pending`** | Admin (`requireAdmin`) or System Intake | Admin (non-self) | `payout.status = 'requested'`; KYC profile still valid & zero unlinked open fraud/reconciliation `critical` discrepancies | Lock `partner_payouts` row `FOR UPDATE` → update `status='pending'`, `reviewed_by`, `reviewed_at`. (No new `partner_earning_events` needed; earnings stay `'reserved'`). | Deterministic transition check `WHERE status = 'requested'` (`409` if stale). | Internal Admin queue update / optional Partner "Under Review". | Audit log (`PAYOUT_MOVED_TO_PENDING`). |
| **`requested / pending → processing`** | Admin (`requireAdmin`) | Admin (non-self; optional 2-admin check per `POL-028`) | `status IN ('requested','pending')`; KYC/Bank verified; `net_payable_paise > 0`; `partners.status = 'active'` (not `terminated`/`suspended` per freeze rule) | Lock `partner_payouts` `FOR UPDATE` → update `status='processing'`, `processed_by`, `processed_at`. Optionally reserve invoice sequence number. | Transition key `process_<payoutId>` + row status check. | Partner email/notification ("Payout Approved & Processing"). | Audit log (`PAYOUT_APPROVED_PROCESSING`). If gateway dispatch fails synchronously, rollback or move to `'failed'`. |
| **`processing → completed`** | Admin (`requireAdmin` manual UTR) OR verified Webhook | Admin / System | `status = 'processing'`; non-empty `reference_number` (UTR / RazorpayX payout ID); checksum of reserved earnings matches `gross_amount_paise` | Lock `partners` → lock `partner_payouts` → lock `partner_earnings WHERE payout_id=$1` `FOR UPDATE` → update `partner_earnings` `status='paid'` → insert `'settled_paid'` (`balance_bucket='locked'`, `idempotency='settle_<payoutId>_<earningId>'`) → generate sequential remittance `invoice_number` → update `partner_payouts` (`status='completed'`, `settled_at`, `reference_number`, `invoice_number`). | `idempotency_key` on `'settled_paid'` + `reference_number` uniqueness/check + status `'completed'` early no-op (`200`). | Partner email + in-app notification ("Payout Settled — UTR ... & Invoice Ready"). | Audit log (`PAYOUT_COMPLETED`). Remittance PDF dynamically/deterministically renderable from settled snapshot. |
| **`requested / pending → rejected`** | Admin (`requireAdmin`) | Admin | `status IN ('requested','pending')`; non-empty `failure_reason` / rejection reason | Lock `partners` → lock `partner_payouts` → lock `partner_earnings WHERE payout_id=$1` `FOR UPDATE` → update `partner_payouts` (`status='rejected'`, `processed_by`, `processed_at`, `failure_reason`) → release `partner_earnings` (`status='available'`, `payout_id=NULL`) → append `'manual_adjustment'` or dedicated `'payout_released'` (`balance_bucket='available'`) *(Note: `0066` `chk_earning_event_type` does NOT yet have `'payout_released'` — must be added in `0077`!)*. | Idempotent key `release_<payoutId>_<earningId>`. | Partner notification with sanitized rejection reason. | Full compensation releases earnings back to withdrawable pool (`uq_partner_payouts_active_lock` automatically unblocks next request). |
| **`processing → failed`** | Admin / Gateway Failure Callback | Admin / System | `status = 'processing'`; valid gateway/transfer failure reason (`failure_reason`) | Same atomic compensation as `rejected`: update `partner_payouts` (`status='failed'`, `failure_reason`), restore non-refunded `partner_earnings` to `'available'` (`payout_id=NULL`) & emit `'payout_released'`. | Idempotent key `fail_release_<payoutId>_<earningId>`. | Partner notification ("Payout Transfer Failed — Balance Restored"). | Audit log + Partner can update bank details and submit new request. |
| **`completed → reversed`** | Admin / Bank Return Webhook | Admin (Dual Control `POL-028`) | Bank bounce/return/manual clawback after `'completed'`; non-empty reason & return ref | Lock `partners` → lock `partner_payouts` → update `status='reversed'` → transition affected `partner_earnings` or create clawback liability (`clawback_incurred`) per refund/bank-bounce semantics (`REQUIRES APPROVAL`: bank bounce restores `'available'` vs refund creates `'clawback_incurred'`!). | Idempotent key `payout_rev_<payoutId>`. | Partner & Admin critical financial alert. | Dual-admin audit trail + reconciliation run trigger. |

---

## 4. Balance Reservation Model (`VERIFIED` + `PROPOSED`)

Authoritative computation strictly derived from `partner_earnings`, `partner_commission_reversals`, and `partner_payouts` — **never synced via `user_wallets`**:

| UI / API Balance Bucket | Exact Ledger Formula (`partner_earnings` / `partner_payouts`) | Status |
|---|---|---|
| **Pending Commission** | `SUM(earned_amount_paise)` WHERE `status = 'pending'` | `VERIFIED` (`0063`) |
| **Available Commission (Withdrawable Gross)** | `SUM(earned_amount_paise)` WHERE `status = 'available' AND payout_id IS NULL` **MINUS** open unsettled `clawback_liability` | `PROPOSED` (needs `clawback` offset query + `'reserved'` state separation) |
| **Reserved for Payout** | `SUM(earned_amount_paise)` WHERE `status = 'reserved' AND payout_id IS NOT NULL` (links to active `partner_payouts` in `requested`/`pending`/`processing`) | `PROPOSED` (needs `'reserved'` added to `chk_earning_status` in `0077`) |
| **Paid / Settled Lifetime** | `SUM(earned_amount_paise)` WHERE `status = 'paid'` (cross-checked against `SUM(gross_amount_paise)` of `'completed'` `partner_payouts`) | `VERIFIED` + `PROPOSED` |
| **Reversed / Cancelled** | `SUM(reversed_commission_paise)` from `partner_commission_reversals` (`hold_reversed`, `balance_debited`, `clawback_liability_created`) | `VERIFIED` (`0066`) |

---

## 5. Concurrency, Lock Ordering & Idempotency Design (`PROPOSED`)

### 5.1 Threat Scenarios Covered
1. **Two simultaneous payout requests (same or distinct `idempotency_key`s):** Prevented jointly by (a) `SELECT ... FOR UPDATE` on `public.partners WHERE id = $1`, (b) partial unique index `uq_partner_payouts_active_lock` (`ON partner_payouts(partner_id) WHERE status IN ('requested','pending','processing')`), and (c) `uq_partner_payouts_idempotency`.
2. **Concurrent Admin approvals / double-settlement clicks / repeated webhooks:** Prevented by `SELECT ... FOR UPDATE` on `partner_payouts WHERE id = $1`, strict `from_status` guard (`409` on invalid transition), `payment_idempotency_keys` / `uq_partner_earning_events_idempotency`, and terminal status idempotent return (`200`).
3. **Refund / Chargeback arriving while earning is in `'reserved'` or `'paid'` status:**
   - **Rule (`PROPOSED`):** If a full refund arrives while `partner_earnings.status = 'reserved'` (linked to an active `payout_id`):
     - If `partner_payouts.status IN ('requested','pending')`: lock in standard lock order, detach refunded earning (`status = 'reversed'`, `payout_id = NULL`), recalculate or auto-reject payout for Partner re-submission cleanly so Admin never disburses refunded commission!
     - If `partner_payouts.status = 'processing'` or `'paid'`: cannot shrink an in-flight bank transfer; record `partner_commission_reversals` with `status = 'clawback_liability_created'` + `'clawback_incurred'` event, deducting from current/future `'available'` earnings (`BDR-05`).
4. **Payout rejection/failure release:** Releases reserved `partner_earnings` atomically back to `status = 'available', payout_id = NULL` inside the same `BEGIN ... COMMIT` TX as setting `partner_payouts.status` to `'rejected'`/`'failed'`.

### 5.2 Canonical Deadlock-Free Lock Ordering
Every transactional service touching Partner financial state (`LedgerMaturationService`, `RefundReversalService`, `PartnerPayoutService`) **MUST** acquire PostgreSQL row locks (`SELECT ... FOR UPDATE`) in strictly increasing hierarchy under a single `BEGIN ... COMMIT` transaction (`READ COMMITTED` is safe and deadlock-free when lock order is strictly preserved; `SERIALIZABLE` optional not required if order is enforced):

1. **Level 1:** `public.partners` (`WHERE id = $partnerId FOR UPDATE`) — root mutex per Partner.
2. **Level 2:** `public.partner_payouts` (`WHERE id = $payoutId FOR UPDATE`, or check active lock via partial unique index).
3. **Level 3:** `public.partner_earnings` (`WHERE partner_id = $partnerId AND ... ORDER BY created_at ASC, id ASC FOR UPDATE`) — deterministic UUID/timestamp sort prevents cross-transaction lock cycles.
4. **Level 4 (Append-Only):** Insert `partner_earning_events` / `partner_commission_reversals` / audit log rows (protected by `UNIQUE (idempotency_key)`).

---

## 6. Proposed Database Schema & Payout Data Model (`PROPOSED`)

### 6.1 Evaluate Separate `partner_payout_profiles` Table vs `partners.bank_account_details JSONB`
- **Verdict (`PROPOSED`):** **Yes — a separate `public.partner_payout_profiles` table (`1:1` with `partners`) is REQUIRED.**
- **Justification:**
  1. Storing KYC status, PAN hash/encrypted ciphertext, bank account encrypted ciphertext, IFSC, UPI encrypted ciphertext, penny-drop verification timestamps, and key version inside `partners.bank_account_details JSONB` bypasses column-level constraints, makes audit/encryption key rotation fragile, and exposes fields when `partners` rows are queried/serialized (`SELECT * FROM public.partners`).
  2. Deprecate plaintext writes to `partners.bank_account_details` (keep column nullable/empty `{}` for backward read compatibility until migrated).

### 6.2 `public.partner_payout_profiles` (Proposed Columns)
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `partner_id` `UUID NOT NULL UNIQUE REFERENCES public.partners(id) ON DELETE RESTRICT`
- `preferred_method` `VARCHAR(32) NOT NULL DEFAULT 'bank_transfer'` (`bank_transfer`, `upi`)
- `account_holder_name` `VARCHAR(150) NOT NULL`
- `bank_name` `VARCHAR(120) NULL`
- `ifsc_code` `VARCHAR(11) NULL` (non-secret routing code; uppercase validated)
- `account_number_encrypted` `TEXT NULL` (`AES-256-GCM` ciphertext `iv:tag:ct`)
- `account_number_last4` `VARCHAR(4) NULL` (masked display only: `****1234`)
- `account_fingerprint_hash` `VARCHAR(64) NULL` (keyed `HMAC-SHA256` for deduplication / fraud checks)
- `upi_id_encrypted` `TEXT NULL` (`AES-256-GCM`)
- `upi_id_masked` `VARCHAR(120) NULL` (e.g., `ra***@okicici`)
- `pan_encrypted` `TEXT NULL` (`AES-256-GCM`, mandatory if TDS/KYC gate enabled)
- `pan_last4` `VARCHAR(4) NULL` (e.g., `XXXXXX123F`)
- `pan_hash` `VARCHAR(64) NULL` (`HMAC-SHA256` unique/dedup lookup)
- `kyc_status` `VARCHAR(32) NOT NULL DEFAULT 'unverified'` (`unverified`, `pending_review`, `verified`, `rejected`)
- `bank_verification_status` `VARCHAR(32) NOT NULL DEFAULT 'unverified'` (`unverified`, `pending`, `verified`, `failed`)
- `verification_provider_ref` `VARCHAR(128) NULL`
- `verified_at` `TIMESTAMPTZ(6) NULL`, `verified_by` `UUID NULL REFERENCES public.users(id) ON DELETE SET NULL`
- `rejection_reason` `TEXT NULL`
- `encryption_key_version` `INTEGER NOT NULL DEFAULT 1`
- `created_at` / `updated_at` `TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()`

### 6.3 Extensions to `public.partner_payouts` (Proposed Columns)
- `gross_amount_paise` `BIGINT NOT NULL CHECK (gross_amount_paise > 0)` (note: keep `amount_paise` synchronized as net or gross per explicit rule, recommending `gross_amount_paise - tds_paise = net_payable_paise` and `amount_paise = net_payable_paise` after formal migration / backfill `gross_amount_paise = amount_paise` for safety)
- `tds_rate_bps` `INTEGER NOT NULL DEFAULT 0 CHECK (tds_rate_bps >= 0 AND tds_rate_bps <= 10000)` (basis points, e.g., `500` = `5.00%`)
- `tds_paise` `BIGINT NOT NULL DEFAULT 0 CHECK (tds_paise >= 0)`
- `net_payable_paise` `BIGINT NOT NULL CHECK (net_payable_paise > 0 AND net_payable_paise = gross_amount_paise - tds_paise)`
- `payout_destination_snapshot` `JSONB NOT NULL DEFAULT '{}'::jsonb` — **strictly masked & non-secret snapshot** (`{ method, holder_name, bank_name, ifsc_code, account_last4, masked_upi, pan_last4, kyc_status_at_request }`) — never store plaintext PAN/account numbers in snapshot!
- `payout_profile_id` `UUID NULL REFERENCES public.partner_payout_profiles(id) ON DELETE RESTRICT`
- `reviewed_by` `UUID NULL REFERENCES public.users(id) ON DELETE SET NULL`, `reviewed_at` `TIMESTAMPTZ(6) NULL`
- `settled_at` `TIMESTAMPTZ(6) NULL`
- `failure_reason` `TEXT NULL`
- `invoice_number` `VARCHAR(64) NULL UNIQUE` (`PRFX-PAY-...` remittance advice sequence)
- `invoice_metadata` `JSONB NOT NULL DEFAULT '{}'::jsonb`

### 6.4 `public.partner_payout_audit_logs` & `partner_earnings` Updates
- Add `public.partner_payout_audit_logs` (`id`, `payout_id`, `partner_id`, `actor_id`, `actor_role`, `from_status`, `to_status`, `action`, `reason`, `metadata` redacted JSONB, `created_at` — immutable append-only).
- Widen `partner_earnings.chk_earning_status` to include `'reserved'` (`('pending', 'available', 'reserved', 'paid', 'cancelled_refunded', 'reversed', 'disputed')`).
- Widen `partner_earning_events.chk_earning_event_type` to include `'payout_released'` (`('accrued', 'matured', 'reversed_refund', 'reversed_dispute', 'reserved_for_payout', 'payout_released', 'settled_paid', 'clawback_incurred', 'clawback_settled', 'manual_adjustment')`).

---

## 7. Security, Encryption & KYC Design (`PROPOSED`)

1. **Application-Layer Envelope Encryption (`AES-256-GCM`) + Keyed Blind Index (`HMAC-SHA256`):**
   - Reuse the proven pattern in `QuizKeyService` (`crypto.createCipheriv('aes-256-gcm', key32, iv12)`) with **dedicated environment variables** (`PAYOUT_PII_ENCRYPTION_KEY`, `PAYOUT_PII_HMAC_KEY`, strictly forbidden from reusing `QUIZ_KEY_*` or falling back to hardcoded dev defaults in production!).
   - Store `encryption_key_version` on `partner_payout_profiles` so key rotation requires only decrypting with `v1` and re-encrypting with `v2` without downtime.
2. **Zero Plaintext PII Exposure in Logs, JSON Snapshots & API Responses:**
   - Extend [redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts) `SENSITIVE_KEY_REGEX` / `PARTIAL_SENSITIVE_KEY_REGEX` to redact: `pan`, `pan_number`, `pan_encrypted`, `account_number`, `account_number_encrypted`, `bank_account_details`, `upi_id`, `upi_id_encrypted`, `ifsc`, `payout_pii_*`.
   - API responses (`GET /api/partner/payout-profile`, `/api/admin/partners/:id/payout-profile`, `/api/partner/payouts`) return **ONLY** masked strings (`account_number_last4`, `upi_id_masked`, `pan_last4`). Full decrypted bank account / UPI for manual Admin NEFT/IMPS execution (if manual payout method is used instead of RazorpayX Payouts API) is returned ONLY over an audited, explicit Admin reveal endpoint (`POST /api/admin/payouts/:id/reveal-destination`, `requireAdmin`, logged to `partner_payout_audit_logs` with actor IP & reason, never cached).
3. **Access Control & Retention:**
   - RLS on `partner_payout_profiles`: Owner `SELECT` only (`partner_id IN (...)`) over safe columns or backend-only access (even stricter: **zero public/authenticated direct table `SELECT` on encrypted columns via Supabase client — use backend API only, or Admin-only RLS + backend masking**!).
   - Statutory retention: Financial invoices, TDS deductions, and payout audit logs retained minimum **8 years** under Indian Income Tax Act / GST record-keeping requirements (`ON DELETE RESTRICT` preserved).

---

## 8. Financial Policy Dependency Matrix (`VERIFIED` Code Defaults vs `REQUIRES APPROVAL`)

None of the defaults below are approved for live money movement (`financial_policy_registry = 0` rows in staging; `PaymentAttributionService` hardcodes `'unapproved'`).

| Policy Area | Canonical Policy ID | Existing Code Default (`VERIFIED`) | Staging DB State | Runtime Consumer | Missing Enforcement | Required Approver |
|---|---|---|---|---|---|---|
| **Commission Base & GST** | `POL-001`, `POL-002`, `POL-003` | Model B Net Revenue (`gross*100/118`, `18%` GST deducted; gateway fees absorbed) | Unseeded (`0` rows) | `PaymentAttributionService` | Dynamic DB policy lookup | **Finance + CA** |
| **Hold / Cooling-off Period** | `POL-010` | `holdingPeriodDays: 14` (`14` days) | Unseeded | `PaymentAttributionService`, `LedgerMaturationService`, `FinancialReconciliationService` | Configurable DB policy read | **Finance + Legal** |
| **Refund & Chargeback Reversal** | `POL-011`, `POL-012`, `POL-013` | Full refund reverses `pending`/`available`; partial refund `simulation_only` | Unseeded (`partner_commission_reversals = 0`) | `RefundReversalService` | Reversal/clawback on `'reserved'` & `'paid'` earnings; partial refund formula decision | **Finance + Legal + CA** |
| **Minimum Payout Threshold** | `POL-016` | Doc value `'₹1,000.00'` (no enforced constant in payout service) | Unseeded | **None (`MISSING`)** | Withdrawal eligibility check (`net/gross >= threshold`) | **Finance + Admin** |
| **Payout Frequency & Concurrency** | `POL-017`, `POL-018` | Doc `'Monthly'`; `'1 active payout request'` | Unseeded | **None (`MISSING`)** | Partial unique index `uq_partner_payouts_active_lock` + optional schedule window | **Admin + Finance** |
| **KYC / PAN Gate** | `POL-021` | Doc `'Mandatory verified PAN'` | Unseeded | **None (`MISSING`)** | `partner_payout_profiles` PAN storage & Admin/API KYC verification gate | **CA + Legal** |
| **Bank / UPI Verification** | `POL-022` | `FinancialReconciliationService` checks naive JSONB fields | Unseeded | `FinancialReconciliationService` | Encrypted profile + penny-drop / manual Admin verification gate | **Finance + Admin** |
| **TDS Rate & Threshold** | `POL-023` | Doc `'5% Section 194H (deferred)'` | Unseeded | **None (`MISSING`)** | Integer basis-points deduction, rounding rule, Section 194H threshold exemption check | **CA + Executive** |
| **Rounding & Failed Payouts** | *(Gap — add to registry/params)* | `BigInt` truncating division `Math.round(pct*100)` | Missing explicit policy key | Partial (`BigInt` truncation) | Standardized half-up vs floor rounding spec + automatic failure release rule | **Finance + CA** |

---

## 9. Partner UI Specification (`PROPOSED`)

### /partner & /expert/partner Views
- **KPI Strip (Separate from Expert Wallet!):**
  - `Available Commission` (`₹...`, live from `'available'` unreserved earnings minus clawbacks)
  - `Pending Maturation` (`₹...`, plus next `available_at` maturity date)
  - `Reserved in Payout` (`₹...`, highlighted banner linking to active request if present)
  - `Lifetime Paid` (`₹...`)
- **Payout Eligibility & Request Withdrawal Modal:**
  - Pre-checks displayed clearly: Active Partner status, KYC/PAN Verified status, Verified Bank/UPI destination, Min Threshold progress bar, and Max 1 Active Payout indicator.
  - Shows exact **Gross Amount**, **TDS Withheld (`X%`)**, **Net Payable (`₹`)**, and masked destination preview before submission.
  - States required: *Loading skeleton*, *Zero balance empty state*, *Threshold/KYC blocked inline guidance*, *Concurrent request disabled state*, *Validation error (`400`/`409`)*, *Success toast + live refresh*.
- **Payout Destination & KYC Card/Modal:** Mask PAN (`XXXXXX123F`), Bank (`HDFC ****4521`), or UPI (`ra***@okicici`); allow update ONLY when zero active payouts (`requested`/`pending`/`processing`) exist, resetting verification status to `pending_review` on destination edit.
- **Payout History Table & Remittance Advice:** Status pills (`requested`, `pending`, `processing`, `completed`, `rejected`, `failed`, `reversed`), UTR/reference display, failure reason alert banner if rejected/failed, and **Download Remittance PDF** button (`completed` payouts only, fetched cleanly by payout UUID!).

## 10. Admin UI Specification (`PROPOSED`)

### /admin/partners → Payouts Tab / Queue
- **Filterable Queue:** Status tabs (`Requested`, `Pending Review`, `Processing`, `Completed`, `Rejected / Failed`), date range picker, Partner search, KYC status badge.
- **Detail & Settlement Drawer:**
  - Shows Partner identity (name, code, `partners.status`), KYC & bank verification badges, linked reserved `partner_earnings` count & order list, Gross / TDS (`bps` + paise) / Net breakdown, and full `partner_payout_audit_logs` timeline.
  - **Self-Approval Block:** If an Admin is also a Partner, UI hides & API blocks (`403`) self-payout actions.
  - **Controls:**
    - `Move to Pending` / `Approve for Processing` (`processing`),
    - `Reject` (requires mandatory reason -> releases reserved earnings cleanly),
    - `Mark Completed / Settled` (requires non-empty UTR/bank reference -> settles earnings + mints `invoice_number`),
    - `Mark Failed` (requires failure reason -> releases earnings cleanly),
    - Audited `View Full Bank/UPI Details` reveal button (writes access audit log).

---

## 11. Migration `0077_partner_payout_readiness_and_locking.sql` Blueprint (`PROPOSED` — NOT CREATED OR EXECUTED)

### 11.1 Metadata & Transaction Boundary
- **Dependencies:** `0063`, `0065`, `0066`, `0068`, `0069` (all reconciled in P2B.1).
- **Transaction Boundary:** Entire DDL script wrapped in `BEGIN; ... COMMIT;` with `IF NOT EXISTS` / guarded constraint replacements so zero existing data (`partners = 1`, `partner_payouts = 0`) is harmed.

### 11.2 Exact Proposed DDL Scope
1. **Create `public.partner_payout_profiles`:** All encrypted/masked columns from Section 6.2, `UNIQUE (partner_id)`, `CHECK` constraints (`chk_payout_profile_method`, `chk_payout_profile_kyc_status`, `chk_payout_profile_bank_status`, `chk_payout_profile_ifsc_fmt`, `chk_key_ver_pos`), FK `partner_id ON DELETE RESTRICT`, `verified_by ON DELETE SET NULL`, `ROW LEVEL SECURITY` enabled (`admins_all_payout_profiles`; restrict Partner direct client table read or enforce safe backend projection).
2. **Alter `public.partner_payouts`:**
   - Add `payout_profile_id`, `gross_amount_paise`, `tds_rate_bps`, `tds_paise`, `net_payable_paise`, `payout_destination_snapshot`, `reviewed_by`, `reviewed_at`, `settled_at`, `failure_reason`, `invoice_number`, `invoice_metadata`.
   - Backfill guard for any future rows before `NOT NULL`: `UPDATE ... SET gross_amount_paise = amount_paise, net_payable_paise = amount_paise WHERE gross_amount_paise IS NULL;` (`0` rows currently in staging).
   - Add `CHECK` (`gross_amount_paise > 0`, `tds_paise >= 0`, `net_payable_paise > 0`, `net_payable_paise = gross_amount_paise - tds_paise`, `tds_rate_bps BETWEEN 0 AND 10000`).
   - Add `UNIQUE (invoice_number)` and **Concurrency Lock Partial Index**:
     `CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_payouts_active_lock ON public.partner_payouts(partner_id) WHERE status IN ('requested', 'pending', 'processing');`
3. **Create `public.partner_payout_audit_logs`:** Immutable append-only audit trail (`payout_id ON DELETE RESTRICT`, `partner_id ON DELETE RESTRICT`, `actor_id ON DELETE SET NULL`), RLS enabled (`admins_all_payout_audit_logs`).
4. **Update `partner_earnings` & `partner_earning_events` CHECKs & Index:**
   - Replace `chk_earning_status` to add `'reserved'`: `('pending', 'available', 'reserved', 'paid', 'cancelled_refunded', 'reversed', 'disputed')`.
   - Partial index for fast payout candidate locking: `CREATE INDEX IF NOT EXISTS idx_partner_earnings_withdrawable ON public.partner_earnings(partner_id, available_at, created_at, id) WHERE status = 'available' AND payout_id IS NULL;`
   - Replace `chk_earning_event_type` to add `'payout_released'`.
5. **Post-Migration Prisma Parity (`schema.prisma`):** Add models `partner_payout_profiles`, `partner_payout_audit_logs`, new columns/relations on `partners` & `partner_payouts`, document 2 new partial indexes (`uq_partner_payouts_active_lock`, `idx_partner_earnings_withdrawable`), and run `npx prisma validate` + `npx prisma generate`.

---

## 12. Rollback & Recovery Strategy (`PROPOSED`)

- **Pre-Launch Schema Rollback (Zero Live Payouts):** Since `partner_payouts = 0` and `partner_earnings = 0`, `0077` is cleanly reversible by dropping `partner_payout_audit_logs`, `partner_payout_profiles`, added columns/indexes on `partner_payouts`, and restoring original CHECK constraints inside a transaction.
- **Runtime Failed Settlement Recovery:** If transfer fails cleanly (`processing → failed`), atomic DB transaction releases reserved `partner_earnings` (`status='available', payout_id=NULL`) + appends `'payout_released'` event + logs failure reason; Partner retries without manual DB fixes.
- **Mid-Flight Crash / Idempotency Recovery:** Re-sending the same payout request `idempotency_key` returns the existing `partner_payouts` record (`uq_partner_payouts_idempotency`); Admin settlement re-runs with duplicate `event_type='settled_paid'` key (`settle_<payoutId>_<earningId>`) safely hit `uq_partner_earning_events_idempotency`.

---

## 13. Business Decision Register (`REQUIRES APPROVAL`)

| Decision ID | Question | Options | Recommended Option | Reason | Financial / Legal Impact | Required Approver | Blocks P2C.2+ Impl? |
|---|---|---|---|---|---|---|---|
| **BDR-01** | Confirm Partner commission accounting remains strictly partitioned from `user_wallets` (`POL-019`, `POL-025`) | **A:** Separate Partner ledger + unified UI cards<br>**B:** Merge into `user_wallets` | **Option A** | `user_wallets` has `UNIQUE(user_id)` & mixes student/expert credits; violates `POL-019`/`POL-025` & TDS Sec. 194H vs 194J separation | Prevents tax commingling & negative-balance/race issues | Finance / Admin | **YES** |
| **BDR-02** | Approve `POL-001`/`POL-002` commission basis | **A:** Net Revenue (ex-18% GST, platform absorbs PG fee)<br>**B:** Gross Paid | **Option A** | Matches existing `PaymentAttributionService` math (`gross*100/118`) | ~15.25% commission base variance | Finance / CA | **YES** (for live accrual) |
| **BDR-03** | Approve `POL-010` cooling-off / hold window | `7`, `14`, or `30` days | **14 days** | Aligns with cancellation/refund window (`available_at`) | Liquidity timing & refund exposure | Finance / Legal | **YES** (for accrual/maturation) |
| **BDR-04** | Approve `POL-016` minimum payout threshold | `₹500`, `₹1,000`, `₹2,000` | **`₹1,000` (`100000` paise)** | Matches `POL-016`; avoids micro-transfer overhead | Partner cashflow UX vs NEFT/IMPS cost | Finance / Admin | **YES** |
| **BDR-05** | Refund/chargeback on **already reserved or paid** earnings | **A:** Auto-reject uncommitted payout or create `clawback_liability_created` offsetting future earnings<br>**B:** Absorb platform loss | **Option A** | Prevents permanent commission leakage after refunds | Partner negative clawback balance handling | Finance / Legal / CA | **YES** |
| **BDR-06** | Approve `POL-023` TDS Sec. 194H applicability, rate & annual exemption | **A:** Always deduct `5%` (`2%` per FinAct amendment check!)<br>**B:** Apply statutory threshold (e.g. FinAct 2024/2025 limits) w/ CA sign-off | **Option B (CA sign-off)** | Sec. 194H statutory rate & threshold must match current Indian Finance Act rules | Statutory tax compliance & Form 26Q risk | **CA / Legal** | **YES** |
| **BDR-07** | Mandatory KYC (PAN) & Bank Verification before first payout | **A:** Mandatory Admin-verified PAN + Bank/UPI<br>**B:** Allow without PAN below threshold | **Option A** | Prevents anonymous/fraud payouts & matches `POL-021`/`POL-022` | Fraud prevention & TDS PAN linkage | CA / Legal / Admin | **YES** |
| **BDR-08** | Partial vs full-available withdrawal requests | **A:** Partner selects whole available earnings (full balance / whole invoices)<br>**B:** Arbitrary custom rupee amount splitting single earnings | **Option A** | Eliminates partial-earning fractional state inside `partner_earnings` (`1 earning = 1 payout_id`) | Clean `1:N` payout-to-earnings reconciliation | Finance / Admin | **YES** |
| **BDR-09** | Payout execution channel in v1 | **A:** Manual Admin NEFT/IMPS/UPI + UTR entry<br>**B:** Automated RazorpayX Payouts | **Option A first, `razorpayx` schema-ready** | Zero extra gateway onboarding delay while keeping schema compatible | Ops workload vs launch speed | Admin / Finance | **NO** (if schema supports both) |
| **BDR-10** | Remittance invoice generator & GST treatment on Partner payouts | **A:** Platform self-billed Commission Payout Advice PDF (`pdf-lib`, non-GST unless Partner GST-registered)<br>**B:** Require Partner GST invoice upload | **Option A (with optional Partner GSTIN field)** | Fast UX for individual educators while compliant if Partner registers GST later | GST Reverse Charge / ITC accuracy | **CA** | **YES** (for P2C.5 PDFs) |

---

## 14. Risks and Unresolved Questions (`BLOCKED` / `NOT VERIFIED`)

1. **`RefundReversalService` Silent Skip on Reserved/Paid Earnings (`VERIFIED` Code Bug):** Must be fixed BEFORE any payout goes live (`P2C.2`), otherwise refunds on reserved/paid commissions vanish without clawbacks.
2. **Legacy Partner Account `PTR_RAHUL_283` (`VERIFIED`):** Currently `'terminated'` in staging with `{}` `bank_account_details`; remains untouchable (`0` payouts allowed when `status != 'active'`).
3. **Key Management in Production Deployment:** `PAYOUT_PII_ENCRYPTION_KEY` & `PAYOUT_PII_HMAC_KEY` must be provisioned securely in deployment secrets before enabling `partner_payout_profiles`.
4. **`NOT VERIFIED` External Gateway Integration:** Whether RazorpayX webhook signatures/APIs exist in the codebase (`mock-payment-provider` / `razorpay` subscription only inspected) — `NOT VERIFIED` until P2C.2 manual vs automated payout decision (**BDR-09**).

---

## 15. Implementation Phase Breakdown (`PROPOSED`)

- **Gate Check (`REQUIRES APPROVAL`):** Sign-off on Business Decision Register (`BDR-01`..`BDR-10`) & key policy parameters.
- **Phase P2C.2 — Migration `0077` Execution & Prisma Parity Update:** Apply `0077_partner_payout_readiness_and_locking.sql` to staging, verify partial locks/RLS, update `schema.prisma` + generate client, fix `RefundReversalService` & `LedgerMaturationService` row locking (`FOR UPDATE`) and clawback liability handling.
- **Phase P2C.3 — Partner Policy Seeding & Dynamic Consumers:** Seed `POL-001`..`POL-030` in `financial_policy_registry`, record Admin/CA/Legal approvals cleanly, wire `PaymentAttributionService` & `PartnerPayoutService` to read approved policy config.
- **Phase P2C.4 — Backend Payout, KYC & Remittance PDF APIs:** Implement `PayoutCryptoService` (AES-256-GCM + HMAC + `redactor.ts`), `PartnerPayoutService` (request, approve, reject, fail, settle w/ deadlock-free locking), notifications, and `pdf-lib` Remittance Advice PDFs.
- **Phase P2C.5 — Partner & Admin Payout UI + Unified Dashboard Integration:** Ship live Partner balance KPIs, payout profile/KYC manager, withdrawal flow, Admin payout queue, and E2E concurrency/integration verification.

---

### Final Stop Notice
Phase P2C.1 is strictly **DESIGN ONLY**. No SQL migration files (`0077`), `schema.prisma` edits, database changes, policy seeds, or payout code have been created or modified. Execution stops here pending explicit user review and approval of the Business Decision Register and Migration `0077` blueprint.
