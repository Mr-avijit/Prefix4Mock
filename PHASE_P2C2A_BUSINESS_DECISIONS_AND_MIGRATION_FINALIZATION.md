# PHASE P2C.2A — BUSINESS DECISION RESOLUTION & MIGRATION 0077 FINALIZATION
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Phase:** P2C.2A — Design & Validation Only (`0077_partner_payout_readiness_and_locking.sql` NOT created as a source file; zero SQL executed against staging `oeqhtwianluoghquplkl`; zero Prisma/source edits)  
**Target Staging Project:** `oeqhtwianluoghquplkl`  
**Reference Blueprint:** [PHASE_P2C1_PARTNER_PAYOUT_ARCHITECTURE_BLUEPRINT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C1_PARTNER_PAYOUT_ARCHITECTURE_BLUEPRINT.md)  
**Status Tags:** `VERIFIED` | `PROPOSED` | `REQUIRES APPROVAL` | `BLOCKED` | `NOT VERIFIED`  
**BDR Classification Tags:** `APPROVED` | `PENDING_USER_DECISION` | `REQUIRES_CA_REVIEW` | `REQUIRES_LEGAL_REVIEW` | `BLOCKED`

---

## 1. Executive Decision Summary (`VERIFIED` + `PROPOSED`)

Phase P2C.2A resolves the technical, accounting, concurrency, reversal, and cryptographic design questions identified in P2C.1 while isolating business/tax/legal decisions requiring explicit sign-off before Migration `0077` implementation begins.

1. **Authoritative Accounting Invariant (`PROPOSED`):** Existing `partner_payouts.amount_paise` has **zero** code consumers and `0` staging rows (`VERIFIED`). To preserve its original `0063` disbursement ledger semantics while adding TDS and clawback offsets cleanly:
   - `gross_amount_paise = reserved_earnings_paise - clawback_offset_paise`
   - `net_payable_paise = gross_amount_paise - tds_paise`
   - `amount_paise = net_payable_paise` (net cash actually disbursed).
2. **Clawback Derivation Without Extra Balance Tables (`PROPOSED`):** Outstanding clawback liabilities are derived strictly via `partner_earning_events` (`SUM(clawback_incurred) - SUM(clawback_settled)`), which already exist in `0066` `chk_earning_event_type`, paired with `partner_commission_reversals.status = 'clawback_liability_created'` (`VERIFIED` in staging `pg_constraint`).
3. **Refund / Chargeback Safety Across All 7 States (`PROPOSED`):** Fixes the verified `RefundReversalService` bug (`refund-reversal.service.ts:256-268`) that silently skips reversals on `'reserved'` or `'paid'` earnings, and distinguishes bank-bounce returns from customer refund clawbacks.
4. **Deadlock-Free Concurrency Lock Order (`PROPOSED`):** Standardizing `partners` (Level 1) → `partner_payouts` (Level 2) → `partner_earnings ORDER BY created_at, id` (Level 3) → append-only events (Level 4) across `PaymentAttributionService`, `LedgerMaturationService`, `RefundReversalService`, and `PartnerPayoutService` eliminates row-lock cycles (`0` `FOR UPDATE` locks currently exist in the codebase — `VERIFIED`).
5. **Migration `0077` Split Strategy:** Structural DDL (`partner_payout_profiles`, `partner_payout_audit_logs`, `partner_payouts` extensions, partial locks, and CHECK updates) requires zero tax/rate constants in DDL (`tds_rate_bps` defaults to `0`, runtime policy thresholds remain cleanly externalized in `financial_policy_registry`). However, **no BDR item is assumed approved**.

---

## 2. BDR-01 to BDR-10 Decision Matrix

*(No BDR item is marked `APPROVED`; zero Finance/CA/Legal/Admin approvals have been granted yet.)*

| Decision ID | Available Options & Recommended Option | Technical Consequences | Financial, Operational & Legal Consequences | Required Approver | Current Status |
|---|---|---|---|---|---|
| **BDR-01**<br>Ledger Partitioning | **A (Recommended):** Separate `partner_earnings`/`partner_payouts` accounting + unified UI display.<br>**B:** Merge into `user_wallets`. | Preserves `user_wallets` `UNIQUE (user_id)`, aligns with `POL-019`/`POL-025`, allows dedicated `FOR UPDATE` lock hierarchy. | Separates affiliate commission liability (Sec. 194H) from student refunds & expert royalties; zero wallet commingling. | Finance / Admin | `PENDING_USER_DECISION` |
| **BDR-02**<br>Commission Basis (`POL-001`, `POL-002`) | **A (Recommended):** Net Revenue ex-GST (`gross*100/(100+gstRate)`), platform absorbs gateway fees.<br>**B:** Gross amount. | Uses existing `PaymentAttributionService` `BigInt` backward GST formula. | ~15.25% payout basis difference if `18%` GST is excluded vs gross; requires CA confirmation on GST treatment (`POL-002`). | Finance / CA | `REQUIRES_CA_REVIEW` |
| **BDR-03**<br>Cooling-Off Hold (`POL-010`) | `7`, **`14` (Recommended)**, or `30` days (`available_at`). | Drives partial index `idx_partner_earnings_available_at` & `LedgerMaturationService`. | Shorter windows raise post-payout refund clawbacks; `14` days matches standard refund policy window. | Finance / Legal | `REQUIRES_LEGAL_REVIEW` |
| **BDR-04**<br>Minimum Payout (`POL-016`) | `₹500`, **`₹1,000` (Recommended)**, `₹2,000`. | Enforced via BigInt check (`gross_amount_paise >= thresholdPaise`) before reserving earnings. | Lower threshold increases bank transfer fees & Admin queue load; higher delays small educators. | Finance / Admin | `PENDING_USER_DECISION` |
| **BDR-05**<br>Post-Reservation / Post-Settlement Clawbacks | **A (Recommended):** Auto-reject uncommitted `requested`/`pending` payouts on earning refund; create `clawback_incurred` + `clawback_liability_created` for `processing`/`completed`.<br>**B:** Platform absorbs loss. | Requires fixing `RefundReversalService` (`else` branch) and clawback offset math on future payouts. | Protects platform unit economics; requires legal Partner Terms allowing commission offset against future payouts & chargeback recovery. | Finance / CA / Legal | `REQUIRES_LEGAL_REVIEW` |
| **BDR-06**<br>TDS Applicability, Rate & Exemptions (`POL-023`) | **A:** Flat deduction per payout.<br>**B (Recommended):** Statutory Sec. 194H rate + financial-year threshold & non-PAN higher rate per current Finance Act. | Needs `tds_rate_bps`, `tds_paise`, YTD gross payout query per Partner FY (`Apr 1 – Mar 31`), and half-up/floor rounding spec. | **CA Legal Question:** Confirm Sec. 194H applicable rate (`2%` amended FinAct 2024 vs `5%` in old `POL-023` copy), ₹15k/₹20k annual threshold per FY, 20% Sec. 206AA missing-PAN rule, and challan/Form 26Q workflow. | **CA / Legal** | `REQUIRES_CA_REVIEW` |
| **BDR-07**<br>KYC (PAN) & Bank/UPI Verification (`POL-021`, `POL-022`) | **A (Recommended):** Mandatory verified PAN + verified Bank/UPI before payout.<br>**B:** PAN optional below exemption limit. | Drives `partner_payout_profiles` checks & `PAYOUT_PII_*` secret provisioning (`BLOCKED` until keys set). | **Legal/CA Question:** Confirm whether KYC/PAN is mandatory for *every* partner onboarding vs before first payout, and manual verification vs penny-drop API. | CA / Legal / Admin | `REQUIRES_LEGAL_REVIEW` |
| **BDR-08**<br>Whole-Earning vs Custom Amount Withdrawal | **A (Recommended):** Full eligible available earnings (or subset of whole earning rows) so `1 earning -> 1 payout_id`.<br>**B:** Arbitrary rupee amount splitting 1 earning across multiple payouts. | Preserves simple `partner_earnings.payout_id UUID` FK without requiring a M:N `payout_earning_allocations` join table. | Clean 1:1 auditability per subscription sale → remittance invoice; prevents rounding drift. | Finance / Admin | `PENDING_USER_DECISION` |
| **BDR-09**<br>v1 Disbursement Channel | **A (Recommended):** Manual Admin NEFT/IMPS/UPI + UTR entry in v1; RazorpayX schema-compatible.<br>**B:** Automated RazorpayX API in v1. | Uses existing `payout_method IN ('bank_transfer','upi','manual','razorpayx')`; Admin reveal endpoint needed only for Manual v1. | Faster launch with zero RazorpayX webhook/whitelist setup; Admin ops manual entry risk mitigated via dual review & reference checks. | Admin / Finance | `PENDING_USER_DECISION` |
| **BDR-10**<br>Remittance Document & GST on Partner Payout (`POL-015`/Tax) | **A (Recommended):** Platform-issued **Commission Payout Remittance Advice** PDF (`pdf-lib`, non-GST by default; optional Partner `gstin`).<br>**B:** Partner-uploaded GST Tax Invoice. | Determines PDF title (`Remittance Advice` vs `Tax Invoice`), optional `gstin` on `partner_payout_profiles`, and RCM tracking. | **CA Question:** Confirm whether unregistered partners (turnover < ₹20L) allow simple Payout Advice vs Reverse Charge (RCM), and B2B invoice requirement for GST-registered Partners. | **CA / Legal** | `REQUIRES_CA_REVIEW` |

---

## 3. Accounting Field Semantics (`VERIFIED` + `PROPOSED`)

Inspected every reference to `partner_payouts`, `earned_amount_paise`, and `amount_paise` across `backend/src/` (`VERIFIED`):
- `partner_earnings.earned_amount_paise`: **Gross partner commission earned on a single paid order** (after order-level discount & GST extraction per `PaymentAttributionService`, **before** any payout-time TDS withholding). Immutable historical snapshot (`VERIFIED`).
- `partner_earning_events.amount_paise`: **Signed magnitude (`BIGINT` positive integer)** of the delta event (`accrued`, `matured`, `reversed_refund`, `reserved_for_payout`, `payout_released`, `settled_paid`, `clawback_incurred`, `clawback_settled`) (`VERIFIED`).
- `partner_payouts.amount_paise`: **Zero runtime code currently reads or writes this column**, and staging holds `0` rows (`VERIFIED`).

### Authoritative Proposed Payout Field Semantics (`PROPOSED`)
For every row in `public.partner_payouts`:
1. `reserved_earnings_paise` (`BIGINT NOT NULL`): Exact sum `Σ partner_earnings.earned_amount_paise WHERE payout_id = partner_payouts.id`.
2. `clawback_offset_paise` (`BIGINT NOT NULL DEFAULT 0`): Unsettled prior clawback liability absorbed against this payout (`>= 0`).
3. `gross_amount_paise` (`BIGINT NOT NULL`): Pre-TDS payout entitlement:
   `gross_amount_paise = reserved_earnings_paise - clawback_offset_paise` (`> 0`).
4. `tds_rate_bps` (`INTEGER NOT NULL DEFAULT 0`): Statutory TDS rate applied in basis points (`0..10000`; e.g., `200` = `2.00%`, `500` = `5.00%`).
5. `tds_paise` (`BIGINT NOT NULL DEFAULT 0`): Integer paise TDS withheld on `gross_amount_paise`.
6. `net_payable_paise` (`BIGINT NOT NULL`): Cash settled to partner:
   `net_payable_paise = gross_amount_paise - tds_paise` (`> 0`).
7. `amount_paise` (`BIGINT NOT NULL`): Synchronized with **`net_payable_paise`** (`CHECK (amount_paise = net_payable_paise)`) so existing 0063 semantics ("disbursement amount") remain accurate and unambiguous for zero-TDS (`tds_paise = 0` ⇒ `amount_paise = net_payable_paise = gross_amount_paise`) and TDS-withheld payouts alike.

*Future Tax Adjustment Rule:* If TDS was under-/over-deducted after `'completed'`, **never** mutate historical `partner_payouts` rows; record an adjusting event (`manual_adjustment` / `clawback_incurred`) applied to the Partner's next disbursement cycle.

---

## 4. Balance & Reservation Formulas (`PROPOSED` — Pure `BigInt` Paise)

All UI balances and API validations are derived strictly using integer `BigInt` sums in `paise` (zero IEEE-754 floats):

1. **`pendingBalancePaise`** = `Σ earned_amount_paise WHERE status = 'pending'`
2. **`availableGrossPaise`** = `Σ earned_amount_paise WHERE status = 'available' AND payout_id IS NULL`
3. **`reservedBalancePaise`** = `Σ earned_amount_paise WHERE status = 'reserved' AND payout_id IS NOT NULL`
4. **`lifetimeSettledGrossPaise`** = `Σ earned_amount_paise WHERE status = 'paid'` (cross-checks to `Σ (gross_amount_paise + clawback_offset_paise)` across `'completed'` `partner_payouts`)
5. **`lifetimeReversedPaise`** = `Σ reversed_commission_paise` from `public.partner_commission_reversals` (`status IN ('hold_reversed', 'balance_debited', 'clawback_liability_created')`)
6. **`outstandingClawbackPaise`** = `MAX(0n, Σ amount_paise (event_type = 'clawback_incurred') - Σ amount_paise (event_type = 'clawback_settled'))`
7. **`netWithdrawablePaise`** = `availableGrossPaise > outstandingClawbackPaise ? availableGrossPaise - outstandingClawbackPaise : 0n`

### Clawback Deduction & Negative Net Rule
- **Clawbacks deduct from currently `availableGrossPaise` first, then automatically carry forward to offset future matured earnings** until `Σ clawback_settled === Σ clawback_incurred`.
- **When `outstandingClawbackPaise >= availableGrossPaise`:** `netWithdrawablePaise = 0n`. Withdrawal API returns HTTP `422 INSUFFICIENT_WITHDRAWABLE_BALANCE` (showing exact `outstandingClawbackPaise` recovery deficit). **Negative payouts are strictly impossible (`CHECK (net_payable_paise > 0)`).**

---

## 5. Refund, Reversal & Clawback State Matrix (`PROPOSED`)

Fixes the `VERIFIED` silent skip bug in [refund-reversal.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/refund-reversal.service.ts#L256-L268). Every reversal acquires lock hierarchy `partners (L1) → partner_payouts (L2, if payout_id != null) → partner_earnings (L3) → append-only (L4)`.

| Scenario | Earning Before → After | Payout Before → After | Reversal Record (`partner_commission_reversals`) | Ledger Event (`partner_earning_events`) | Clawback & Balance Impact | Idempotency Key & Recovery |
|---|---|---|---|---|---|---|
| **A. Refund while earning `'pending'`** | `'pending'` → `'reversed'` | `NULL` (unchanged) | `status='hold_reversed'`, `reversed_commission_paise = earned` | `'reversed_refund'` (`bucket='pending'`, `after=0`) | `0` clawback; `-earned` from `pendingBalancePaise` | `rev_<earningId>_<refundId>` |
| **B. Refund while earning `'available'`** | `'available'` → `'reversed'` | `NULL` (unchanged) | `status='balance_debited'`, `reversed_commission_paise = earned` | `'reversed_refund'` (`bucket='available'`, `after=0`) | `0` clawback; `-earned` from `availableGrossPaise` | `rev_<earningId>_<refundId>` |
| **C. Refund while `'reserved'` & payout `'requested'`** | `'reserved'` → `'reversed'`, `payout_id=NULL` | `'requested'` → `'rejected'` (`failure_reason='RESERVED_EARNING_REFUNDED'`) | `status='balance_debited'`, `reversed_commission_paise = earned` | `'reversed_refund'` on refunded row + `'payout_released'` on sibling reserved rows | Uncommitted payout aborted & remaining non-refunded rows return to `'available'`; `0` clawback | `rev_<earningId>_<refundId>`; Partner immediately unblocked to re-request remaining balance |
| **D. Refund while payout `'pending'` (Admin review)** | `'reserved'` → `'reversed'`, `payout_id=NULL` | `'pending'` → `'rejected'` (`failure_reason='RESERVED_EARNING_REFUNDED'`) | Same as C (`'balance_debited'`) | Same as C (`'reversed_refund'` + sibling `'payout_released'`) | Prevents Admin from approving disbursement containing refunded order | `rev_<earningId>_<refundId>` + Admin notification |
| **E. Refund while payout `'processing'` (Bank in-flight)** | `'reserved'` *(stays attached to bank batch)* or marked disputed | `'processing'` *(cannot shrink active bank wire!)* | `status='clawback_liability_created'`, `reversed_commission_paise = earned` | `'clawback_incurred'` (`bucket='locked'`, `amount=earned`) | `outstandingClawbackPaise += earned`; if payout later fails (`processing→failed`), payout failure release transitions refunded earning directly to `'reversed'` & offsets clawback! | `rev_<earningId>_<refundId>`; clawback automatically offsets next payout |
| **F. Refund after payout `'completed'`** | `'paid'` *(stays historical `'paid'`)* | `'completed'` *(historical invoice immutable)* | `status='clawback_liability_created'`, `reversed_commission_paise = earned` | `'clawback_incurred'` (`bucket='locked'`, `amount=earned`) | `outstandingClawbackPaise += earned`; deducted from current/future `availableGrossPaise` | `rev_<earningId>_<refundId>`; optional Admin alert if Partner inactive |
| **G. Chargeback after settlement (`'completed'`)** | `'paid'` | `'completed'` *(stays settled; not bank bounce)* | `reversal_type='chargeback'`, `status='clawback_liability_created'` | `'clawback_incurred'` (`bucket='locked'`, `amount=earned`) | Same as F + optional Partner `'suspended'` freeze trigger per dispute policy (`POL-013`/`POL-030`) | `rev_cb_<earningId>_<disputeId>` |

**Distinction — Bank Return / Bounce (`completed → reversed`) vs Customer Refund Clawback:**
- **Customer Refund / Chargeback (Scenarios F–G):** Partner *did* receive the money validly when settled, then the end-buyer refunded/disputed → `partner_payouts` stays `'completed'`, while `partner_commission_reversals` records `clawback_liability_created` (`outstandingClawbackPaise += earned`) so future earnings repay the platform.
- **Bank Return / NEFT Bounce:** Partner **never received cash** (`UTR rejected/reversed by bank`) → `partner_payouts` transitions `'completed' → 'reversed'` with dual-Admin approval (`POL-028`), releasing linked non-refunded `partner_earnings` (`'paid' → 'available'`, `payout_id=NULL`) via `'payout_released'` event so Partner can fix bank details and withdraw again without losing entitlement.

---

## 6. Locking & Concurrency Review Across All Services (`VERIFIED` + `PROPOSED`)

### Current Code Inspection (`VERIFIED`)
- Zero `SELECT ... FOR UPDATE` or `SERIALIZABLE` blocks exist in `PaymentAttributionService`, `LedgerMaturationService`, `RefundReversalService`, or `WalletService`.
- `LedgerMaturationService` and `RefundReversalService` both run check-then-act queries *outside* `prisma.$transaction([...])`, creating race windows under concurrent maturation + refund or concurrent payouts.

### Compatibility Verification of Proposed 4-Level Lock Order
Strict ascending PostgreSQL `FOR UPDATE` hierarchy across **all 4 mutating services** inside interactive `prisma.$transaction(async (tx) => ...)`:
1. **Level 1:** `SELECT id, status FROM public.partners WHERE id = $1 FOR UPDATE`
2. **Level 2 (if payout involved):** `SELECT id, status, ... FROM public.partner_payouts WHERE id = $1 FOR UPDATE` (plus `uq_partner_payouts_active_lock` partial unique index prevents concurrent creates even if no existing payout row existed yet!)
3. **Level 3:** `SELECT id, status, earned_amount_paise FROM public.partner_earnings WHERE ... ORDER BY created_at ASC, id ASC FOR UPDATE`
4. **Level 4:** `INSERT` append-only rows (`partner_earning_events`, `partner_commission_reversals`, `partner_payout_audit_logs`) protected by `UNIQUE (idempotency_key)`.

- **Deadlock Cycle Check:** `PaymentAttributionService` (only inserts L3/L4 after locking L1 `partners`), `LedgerMaturationService` (locks L1 → L3 → L4), `RefundReversalService` (locks L1 → L2 if `payout_id` set → L3 → L4), and `PartnerPayoutService` (locks L1 → L2 → L3 → L4) **all traverse strictly monotonic lock ordering (1 → 2 → 3 → 4)**. Mathematical cycle probability = **0**.
- **Read-Only Service:** `FinancialReconciliationService` only reads committed snapshots (`0` writes to financial ledger); no lock contention unless run concurrently mid-second on unclosed TX, which sees consistent MVCC read-committed snapshot per transaction!

---

## 7. Payout Profile Security Specification (`PROPOSED`)

Adapts `QuizKeyService` cryptographic primitives (`AES-256-GCM` + `HMAC-SHA256`) using **strictly isolated dedicated keys** (never reuse `QUIZ_KEY_*`, never allow dev fallback strings in any environment where `partner_payout_profiles` writes happen):

1. **Mandatory Dedicated Secrets (`backend/src/config/env.ts`):**
   - `PAYOUT_PII_ENCRYPTION_KEY`: 32-byte key (64 hex chars or SHA-256 derived only from `>=32` char high-entropy secret; fail-fast startup/route error `503 PAYOUT_ENCRYPTION_UNCONFIGURED` blocking ANY payout profile create/update/decrypt if missing, invalid, or equal to `PAYOUT_PII_HMAC_KEY` or `QUIZ_KEY_*`).
   - `PAYOUT_PII_HMAC_KEY`: Independent `>=32` char / 64-hex secret for blind-index hashing.
2. **Ciphertext Format & Rotation:**
   - Stored in `account_number_encrypted`, `upi_id_encrypted`, `pan_encrypted` as `v<encryption_key_version>:<iv_hex_24>:<auth_tag_hex_32>:<ciphertext_hex>` (`12-byte random CSPRNG IV` per encryption).
   - Supports zero-downtime rotation via `PAYOUT_PII_ENCRYPTION_KEY_V2` + `encryption_key_version` column (`v1` decrypt + `v2` lazy/batch re-encrypt).
3. **Masking, Blind Indexing & Redaction:**
   - **PAN:** Normalize uppercase (`^[A-Z]{5}[0-9]{4}[A-Z]$`), store `pan_hash = HMAC-SHA256(key, pan)`, `pan_last4 = pan.slice(-4)` (`XXXXXX123F` UI mask).
   - **Bank Account:** Strip spaces, validate length/IFSC (`^[A-Z]{4}0[A-Z0-9]{6}$`), store `account_fingerprint_hash = HMAC-SHA256(key, ifsc + ':' + acct)`, `account_number_last4 = acct.slice(-4)` (`****1234`).
   - **UPI:** Store `upi_id_encrypted` + `upi_id_masked` (`ab***@okicici`).
   - **Redactor ([redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts)):** Extend `SENSITIVE_KEY_REGEX` / `PARTIAL_SENSITIVE_KEY_REGEX` to cover `pan`, `pan_number`, `pan_encrypted`, `account_number`, `account_number_encrypted`, `upi_id`, `upi_id_encrypted`, `bank_account_details`, `payout_pii_*`.
4. **API & RLS Boundary:**
   - RLS on `partner_payout_profiles`: `admins_all_payout_profiles` (`public.is_admin()`). **Do NOT create broad `SELECT` RLS policies exposing encrypted/hash columns directly to browser Supabase anon clients**; serve strictly masked projections through Express API (`GET /api/partner/payout-profile`).
   - Admin manual settlement reveal (`POST /api/admin/payouts/:id/reveal-destination`) requires `requireAdmin` + non-self check + mandatory `reason`, returns non-cacheable (`Cache-Control: no-store`) decrypted details once, and logs an immutable `partner_payout_audit_logs` entry.

---

## 8. KYC, TDS & GST Approval Dependencies (`REQUIRES APPROVAL`)

| Item | Requires Confirmation From | Exact Question Blocking Live Activation |
|---|---|---|
| **TDS Rate & Threshold** | Chartered Accountant (`CA`) | Confirm current Section 194H rate (`2%` vs `5%`), annual FY exemption threshold per Partner, `20%` Sec. 206AA missing-PAN penalty, and `MathGuard` rounding rule (nearest rupee/paise vs floor). |
| **PAN & Bank Verification** | Legal / CA / Admin | Confirm whether PAN verification + Bank/UPI penny-drop (or Admin proof check) is a strict prerequisite for *first* payout or all partner designations. |
| **GST & Remittance Advice** | Chartered Accountant (`CA`) | Confirm whether platform issues non-GST Self-Billed Commission Payout Advice PDFs (with optional Partner `gstin` on `partner_payout_profiles`), Reverse Charge obligations, and 8-year statutory archival format. |
| **Clawback & Hold Terms** | Legal Counsel | Confirm Partner Agreement legal terms authorizing 14-day cooling-off hold, full-refund/chargeback clawback recovery from future payouts, and suspension/termination forfeiture rules (`POL-010`..`POL-015`). |

---

## 9. Final Proposed Migration `0077_partner_payout_readiness_and_locking.sql` (`PROPOSED` — NOT CREATED)

```sql
-- =============================================================================
-- PROPOSED Migration: 0077_partner_payout_readiness_and_locking.sql
-- Status: DESIGN BLUEPRINT ONLY — DO NOT EXECUTE WITHOUT P2C.2A APPROVALS
-- Dependencies: 0063, 0065, 0066, 0068, 0069 (reconciled in P2B.1)
-- =============================================================================

BEGIN;

-- 1. Create public.partner_payout_profiles (Encrypted KYC & Payout Destinations)
CREATE TABLE IF NOT EXISTS public.partner_payout_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    preferred_method VARCHAR(32) NOT NULL DEFAULT 'bank_transfer',
    account_holder_name VARCHAR(150) NOT NULL,
    bank_name VARCHAR(120) NULL,
    ifsc_code VARCHAR(11) NULL,
    account_number_encrypted TEXT NULL,
    account_number_last4 VARCHAR(4) NULL,
    account_fingerprint_hash VARCHAR(64) NULL,
    upi_id_encrypted TEXT NULL,
    upi_id_masked VARCHAR(120) NULL,
    pan_encrypted TEXT NULL,
    pan_last4 VARCHAR(4) NULL,
    pan_hash VARCHAR(64) NULL,
    gstin VARCHAR(15) NULL,
    kyc_status VARCHAR(32) NOT NULL DEFAULT 'unverified',
    bank_verification_status VARCHAR(32) NOT NULL DEFAULT 'unverified',
    verification_provider_ref VARCHAR(128) NULL,
    verified_at TIMESTAMPTZ(6) NULL,
    verified_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    rejection_reason TEXT NULL,
    encryption_key_version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_partner_payout_profiles_partner UNIQUE (partner_id),
    CONSTRAINT chk_payout_profile_method CHECK (preferred_method IN ('bank_transfer', 'upi')),
    CONSTRAINT chk_payout_profile_kyc_status CHECK (kyc_status IN ('unverified', 'pending_review', 'verified', 'rejected')),
    CONSTRAINT chk_payout_profile_bank_status CHECK (bank_verification_status IN ('unverified', 'pending', 'verified', 'failed')),
    CONSTRAINT chk_payout_profile_ifsc_fmt CHECK (ifsc_code IS NULL OR ifsc_code ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
    CONSTRAINT chk_payout_profile_key_ver CHECK (encryption_key_version >= 1)
);

CREATE INDEX IF NOT EXISTS idx_payout_profiles_kyc_status ON public.partner_payout_profiles(kyc_status);
CREATE INDEX IF NOT EXISTS idx_payout_profiles_pan_hash ON public.partner_payout_profiles(pan_hash) WHERE pan_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payout_profiles_acct_hash ON public.partner_payout_profiles(account_fingerprint_hash) WHERE account_fingerprint_hash IS NOT NULL;

ALTER TABLE public.partner_payout_profiles ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payout_profiles' AND policyname = 'admins_all_payout_profiles') THEN
        CREATE POLICY admins_all_payout_profiles ON public.partner_payout_profiles
            FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
END $$;

-- 2. Extend public.partner_payouts with Reservation, TDS, Snapshot & Invoice Metadata
ALTER TABLE public.partner_payouts
    ADD COLUMN IF NOT EXISTS payout_profile_id UUID NULL REFERENCES public.partner_payout_profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS reserved_earnings_paise BIGINT NULL,
    ADD COLUMN IF NOT EXISTS clawback_offset_paise BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS gross_amount_paise BIGINT NULL,
    ADD COLUMN IF NOT EXISTS tds_rate_bps INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS tds_paise BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS net_payable_paise BIGINT NULL,
    ADD COLUMN IF NOT EXISTS payout_destination_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS reviewed_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ(6) NULL,
    ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ(6) NULL,
    ADD COLUMN IF NOT EXISTS failure_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS invoice_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Safe backfill if any legacy rows existed (staging count = 0)
UPDATE public.partner_payouts
SET reserved_earnings_paise = amount_paise,
    gross_amount_paise = amount_paise,
    net_payable_paise = amount_paise
WHERE gross_amount_paise IS NULL;

ALTER TABLE public.partner_payouts
    ALTER COLUMN reserved_earnings_paise SET NOT NULL,
    ALTER COLUMN gross_amount_paise SET NOT NULL,
    ALTER COLUMN net_payable_paise SET NOT NULL;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_partner_payouts_invoice_number' AND conrelid = 'public.partner_payouts'::regclass) THEN
        ALTER TABLE public.partner_payouts ADD CONSTRAINT uq_partner_payouts_invoice_number UNIQUE (invoice_number);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payout_reserved_positive' AND conrelid = 'public.partner_payouts'::regclass) THEN
        ALTER TABLE public.partner_payouts ADD CONSTRAINT chk_payout_reserved_positive CHECK (reserved_earnings_paise > 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payout_clawback_non_negative' AND conrelid = 'public.partner_payouts'::regclass) THEN
        ALTER TABLE public.partner_payouts ADD CONSTRAINT chk_payout_clawback_non_negative CHECK (clawback_offset_paise >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payout_gross_equation' AND conrelid = 'public.partner_payouts'::regclass) THEN
        ALTER TABLE public.partner_payouts ADD CONSTRAINT chk_payout_gross_equation CHECK (gross_amount_paise > 0 AND gross_amount_paise = reserved_earnings_paise - clawback_offset_paise);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payout_tds_bounds' AND conrelid = 'public.partner_payouts'::regclass) THEN
        ALTER TABLE public.partner_payouts ADD CONSTRAINT chk_payout_tds_bounds CHECK (tds_rate_bps >= 0 AND tds_rate_bps <= 10000 AND tds_paise >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payout_net_equation' AND conrelid = 'public.partner_payouts'::regclass) THEN
        ALTER TABLE public.partner_payouts ADD CONSTRAINT chk_payout_net_equation CHECK (net_payable_paise > 0 AND net_payable_paise = gross_amount_paise - tds_paise AND amount_paise = net_payable_paise);
    END IF;
END $$;

-- Enforce POL-018 concurrency lock: max 1 active payout per partner at database level
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_payouts_active_lock
    ON public.partner_payouts(partner_id)
    WHERE status IN ('requested', 'pending', 'processing');

-- 3. Create public.partner_payout_audit_logs (Immutable Payout Lifecycle & Reveal Audit)
CREATE TABLE IF NOT EXISTS public.partner_payout_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_id UUID NOT NULL REFERENCES public.partner_payouts(id) ON DELETE RESTRICT,
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    actor_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(64) NOT NULL,
    from_status VARCHAR(32) NULL,
    to_status VARCHAR(32) NULL,
    reason TEXT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payout_audit_payout_created ON public.partner_payout_audit_logs(payout_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payout_audit_partner_created ON public.partner_payout_audit_logs(partner_id, created_at DESC);

ALTER TABLE public.partner_payout_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payout_audit_logs' AND policyname = 'admins_all_payout_audit_logs') THEN
        CREATE POLICY admins_all_payout_audit_logs ON public.partner_payout_audit_logs
            FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
END $$;

-- 4. Update partner_earnings & partner_earning_events constraints + withdrawable partial index
ALTER TABLE public.partner_earnings
    DROP CONSTRAINT IF EXISTS chk_earning_status,
    ADD CONSTRAINT chk_earning_status CHECK (status IN ('pending', 'available', 'reserved', 'paid', 'cancelled_refunded', 'reversed', 'disputed'));

CREATE INDEX IF NOT EXISTS idx_partner_earnings_withdrawable
    ON public.partner_earnings(partner_id, available_at, created_at, id)
    WHERE status = 'available' AND payout_id IS NULL;

ALTER TABLE public.partner_earning_events
    DROP CONSTRAINT IF EXISTS chk_earning_event_type,
    ADD CONSTRAINT chk_earning_event_type CHECK (event_type IN (
        'accrued', 'matured', 'reversed_refund', 'reversed_dispute',
        'reserved_for_payout', 'payout_released', 'settled_paid',
        'clawback_incurred', 'clawback_settled', 'manual_adjustment'
    ));

COMMIT;
```

### Statement-by-Statement Assessment & Prisma Impact
- **All statements in `0077`:** Purely additive or widen existing CHECK constraints (`'reserved'`, `'payout_released'`), 100% backward-compatible with `partners = 1` / `partner_payouts = 0` / `partner_earnings = 0`, zero dependency on hardcoded TDS % or hold day values, and **requires zero data backfill in staging** (`0` rows).
- **Post-0077 Prisma Parity Required (in P2C.2B after applying `0077`):** Add models `partner_payout_profiles` and `partner_payout_audit_logs`, update `partner_payouts` & `partners` fields/relations in `backend/prisma/schema.prisma`, document all **4** partial indexes (`idx_payout_profiles_pan_hash`, `idx_payout_profiles_acct_hash`, `uq_partner_payouts_active_lock`, `idx_partner_earnings_withdrawable`) in schema comments, then run `npx prisma validate` & `npx prisma generate`.

---

## 10. Migration Preflight and Postflight Verification SQL (`PROPOSED`)

### Preflight Assertions (Run inside `BEGIN TRANSACTION READ ONLY` prior to executing `0077`)
- Confirm `public._migrations` contains `0063`, `0065`, `0066`, `0068`, `0069` (`count = 5`).
- Confirm staging fingerprint: `SELECT partner_code, status FROM public.partners` returns `('PTR_RAHUL_283', 'terminated')`.
- Confirm pre-0077 baseline counts (`partner_payouts = 0`, `partner_earnings = 0`, `partner_earning_events = 0`).

### Postflight Assertions (Run after `COMMIT` of `0077`)
- Verify `pg_tables`: `partner_payout_profiles` & `partner_payout_audit_logs` exist with `rowsecurity = true`.
- Verify `pg_indexes`: `uq_partner_payouts_active_lock` and `idx_partner_earnings_withdrawable` exist with exact `WHERE` predicates.
- Verify `pg_constraint`: `chk_earning_status` contains `'reserved'`, `chk_earning_event_type` contains `'payout_released'`, and `chk_payout_net_equation` exists on `partner_payouts`.
- Verify `public._migrations` contains `0077_partner_payout_readiness_and_locking.sql` (if tracked) and existing rows (`partners = 1`, `users = 65`) are untouched.

---

## 11. Rollback Plan (`PROPOSED`)

If `0077` must be rolled back **prior to live payout records** (`partner_payouts = 0` & `partner_earnings WHERE status='reserved' = 0`):
1. `DROP INDEX IF EXISTS public.idx_partner_earnings_withdrawable;`
2. `DROP INDEX IF EXISTS public.uq_partner_payouts_active_lock;`
3. Restore original `0063`/`0066` `chk_earning_status` and `chk_earning_event_type` constraints.
4. `DROP TABLE IF EXISTS public.partner_payout_audit_logs;`
5. `ALTER TABLE public.partner_payouts DROP COLUMN IF EXISTS ...;` (all 14 added columns + constraints).
6. `DROP TABLE IF EXISTS public.partner_payout_profiles;`
*(Once live payouts exist, never drop columns; use forward compensating migrations only.)*

---

## 12. Remaining Blockers (`BLOCKED` / `NOT VERIFIED`)

1. **`PAYOUT_PII_ENCRYPTION_KEY` & `PAYOUT_PII_HMAC_KEY` Missing (`BLOCKED`):** Neither env variable exists in `backend/src/config/env.ts` or deployment env yet; `partner_payout_profiles` runtime encryption is blocked until provisioned.
2. **All 10 Business Decisions Unapproved (`PENDING` / `REQUIRES_CA_REVIEW` / `REQUIRES_LEGAL_REVIEW`):** Attribution commission release & TDS deductions cannot activate while `financial_policy_registry = 0` rows.
3. **`RefundReversalService` Bug (`VERIFIED` Code Gap):** Must be fixed alongside `LedgerMaturationService` & `PaymentAttributionService` row-locking updates before any payout flow runs.
4. **RazorpayX Availability (`NOT VERIFIED`):** External gateway payout API support remains `NOT VERIFIED`; v1 blueprint assumes Manual Admin NEFT/IMPS/UPI (`BDR-09` Option A) while retaining `'razorpayx'` schema support.

---

## 13. Explicit Approval Checklist for the User

Before authorizing **Phase P2C.2B** (writing & executing `0077_partner_payout_readiness_and_locking.sql` and fixing `RefundReversalService` / lock ordering), please explicitly confirm:

- [ ] **Structural Schema Approval:** Approve executing `0077_partner_payout_readiness_and_locking.sql` on staging project `oeqhtwianluoghquplkl`.
- [ ] **BDR-01:** Confirm strict accounting separation between `partner_earnings`/`partner_payouts` and `user_wallets`.
- [ ] **BDR-04 & BDR-08:** Confirm minimum payout threshold (e.g. `₹1,000`) & whole-earning withdrawal selection rule.
- [ ] **BDR-05:** Confirm refund-during-`requested`/`pending` auto-rejection + post-processing/post-settlement clawback offset policy.
- [ ] **BDR-09:** Confirm Manual NEFT/IMPS/UPI + UTR for v1 payout execution.
- [ ] **CA / Legal Gate (`BDR-02`, `BDR-03`, `BDR-06`, `BDR-07`, `BDR-10`):** Confirm whether policy activation (TDS rate/threshold, KYC/PAN mandate, GST remittance advice format, 14-day hold) is deferred to P2C.3 while proceeding with structural Migration `0077` first, OR await CA/Legal sign-off first.
