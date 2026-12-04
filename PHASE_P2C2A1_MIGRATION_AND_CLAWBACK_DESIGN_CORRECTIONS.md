# PREFIX4MOCK — PHASE P2C.2A.1
## MIGRATION 0077 DESIGN CORRECTIONS & CLAWBACK ALLOCATION FINALIZATION

**Phase:** P2C.2A.1 — Strictly DESIGN & VALIDATION ONLY (`0077_partner_payout_readiness_and_locking.sql` NOT created; zero SQL executed; zero Prisma/code/secret changes)  
**Target Environment:** Staging Supabase PostgreSQL `oeqhtwianluoghquplkl`  
**Supersedes Technical Defects In:** [PHASE_P2C2A_BUSINESS_DECISIONS_AND_MIGRATION_FINALIZATION.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C2A_BUSINESS_DECISIONS_AND_MIGRATION_FINALIZATION.md) (responding to [PHASE_P2C2B0_FINAL_MIGRATION_SAFETY_REVIEW.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C2B0_FINAL_MIGRATION_SAFETY_REVIEW.md))  
**Evidence Tags:** `VERIFIED FACT` | `PROPOSED DESIGN` | `NOT VERIFIED`

---

## 1. Executive Summary

Phase P2C.2A.1 resolves all technical defects identified during the P2C.2B.0 safety review so `0077_partner_payout_readiness_and_locking.sql` is structurally sound, migration-runner-safe, and free of clawback double-deduction or allocation loss bugs:

1. **Migration-Runner Transaction Fix (`VERIFIED FACT` + `PROPOSED DESIGN`):** Removed inner `BEGIN;` and `COMMIT;` statements from `0077` so `supabase/scripts/run_migrations.js:179-205` maintains a single atomic transaction covering both DDL execution and `INSERT INTO public._migrations`.
2. **Explicit Clawback Allocation Table (`PROPOSED DESIGN`):** Added `public.partner_payout_clawback_allocations` referencing both `partner_payouts(id)`, `partner_commission_reversals(id)`, and `partner_earnings(id)`, ensuring exact integer-paise traceability (`allocated_amount_paise`), preventing over-allocation across concurrent payouts (`uq_clawback_alloc_active_reversal` partial unique index), and deferring `'clawback_settled'` events strictly to `processing → completed`.
3. **Scenario E Double-Deduction Fix (`PROPOSED DESIGN`):** Added `'clawback_voided'` to both `partner_earning_events.chk_earning_event_type` and `partner_commission_reversals.chk_reversal_status`. When a `processing` payout fails after an in-flight refund emitted `'clawback_incurred'`, the earning moves `'reserved' → 'reversed'` (`0` withdrawable), its provisional clawback is explicitly voided (`'clawback_voided'`) instead of reusing `'clawback_settled'`, and unrelated prior clawback allocations cleanly revert `'reserved' → 'released'`.
4. **DDL Hygiene (`PROPOSED DESIGN`):** Added `idx_partner_payouts_profile`, `chk_payout_invoice_not_empty`, complete FK index coverage across all 3 new tables (`partner_payout_profiles`, `partner_payout_audit_logs`, `partner_payout_clawback_allocations`), and exact preflight/postflight assertions.
5. **Business Approvals Unchanged (`REQUIRES APPROVAL`):** All 10 BDR items (`BDR-01`–`BDR-10`) retain their P2C.2A pending/CA/Legal statuses; zero policy values or tax rates are invented or seeded.

---

## 2. Corrected Migration-Runner Transaction Strategy (`VERIFIED FACT` + `PROPOSED DESIGN`)

Inspection of [run_migrations.js](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/scripts/run_migrations.js#L179-L214) confirms exact transaction behavior:
- **Line `179` (`VERIFIED FACT`):** Executes `await client.query('BEGIN;');`
- **Line `181` (`VERIFIED FACT`):** Executes `await client.query(sqlContent);`
- **Line `185-197` (`VERIFIED FACT`):** Runs post-execution `information_schema.tables` verification for `extractCreatedTables(sqlContent)`.
- **Line `200-205` (`VERIFIED FACT`):** Inserts filename into `public._migrations` (`ON CONFLICT (name) DO NOTHING`) and runs `await client.query('COMMIT;');` (`ROLLBACK;` on error at line `209`).
- **Comparable Repository Migrations (`VERIFIED FACTS`):** [0055](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0055_unified_wallet_and_financial_ledger.sql#L1-L135), [0073](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0073_payment_integration_readiness_and_idempotency.sql#L1-L69), [0074](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0074_complete_missing_schema_parity.sql#L1-L51), and [0076](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0076_taxonomy_hierarchy_mappings.sql#L1-L60) contain **zero top-level `BEGIN;` or `COMMIT;` statements**.

### Corrected Execution Strategy
- **`0077` omits top-level `BEGIN;` and `COMMIT;`:** When run via `node supabase/scripts/run_migrations.js --execute --target 0077`, DDL + postflight table checks + `_migrations` insert execute inside ONE atomic transaction. If any statement fails, `line 209` rolls back cleanly with zero orphaned DDL and zero false `_migrations` row.
- **`extractCreatedTables` Compatibility:** Because `0077` creates `partner_payout_profiles`, `partner_payout_audit_logs`, and `partner_payout_clawback_allocations` (none exist in staging — `VERIFIED`), `run_migrations.js` classifies `0077` as `[PENDING]` rather than `[RECONCILE]`.
- **SQL Editor Caveat (`DO NOT ASSUME EQUIVALENCE`):** Executing raw SQL manually inside Supabase SQL Editor does NOT wrap DDL + `_migrations` insertion automatically unless the operator manually wraps it; all execution MUST go through `run_migrations.js --execute --target 0077`.

---

## 3. Clawback Allocation Table Design (`public.partner_payout_clawback_allocations`) (`PROPOSED DESIGN`)

### Inspection of Existing Schemas (`VERIFIED FACTS`)
- `partner_commission_reversals` (`0066:164-183`, `schema.prisma:4067-4089`) has `id`, `earning_id` (`NOT NULL`), `payment_id`, `refund_id`, `partner_id`, `reversal_type`, `reversed_commission_paise`, `status` (`hold_reversed | balance_debited | clawback_liability_created`), `idempotency_key` (`UNIQUE`). Note: multiple reversals per `earning_id` are structurally possible (no `UNIQUE (earning_id)`).
- `partner_earning_events` (`0066:113-131`, `schema.prisma:4030-4051`) has `earning_id NOT NULL` and **NO `payout_id` column**.
- Therefore, linking a payout's `clawback_offset_paise` strictly to **`reversal_id`** (with denormalized `earning_id` & `partner_id` for fast direct ledger queries and FK integrity) is required.

### Table Schema Specification
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `payout_id` `UUID NOT NULL REFERENCES public.partner_payouts(id) ON DELETE RESTRICT`
- `reversal_id` `UUID NOT NULL REFERENCES public.partner_commission_reversals(id) ON DELETE RESTRICT`
- `earning_id` `UUID NOT NULL REFERENCES public.partner_earnings(id) ON DELETE RESTRICT` *(application-enforced to equal `reversal.earning_id`)*
- `partner_id` `UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT`
- `allocated_amount_paise` `BIGINT NOT NULL` (`CHECK (allocated_amount_paise > 0)`)
- `status` `VARCHAR(32) NOT NULL DEFAULT 'reserved'` (`CHECK (status IN ('reserved', 'settled', 'released', 'reversed'))`)
- `idempotency_key` `VARCHAR(128) NOT NULL` (`UNIQUE`: `uq_payout_clawback_alloc_idempotency`)
- `settled_at` `TIMESTAMPTZ(6) NULL`
- `released_at` `TIMESTAMPTZ(6) NULL`
- `reversed_at` `TIMESTAMPTZ(6) NULL`
- `created_at` `TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()`
- `updated_at` `TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()`

### Over-Allocation, Double-Reservation & Double-Settlement Guards
1. **Max 1 active reservation per reversal across concurrent payouts (`PARTIAL UNIQUE INDEX`):**
   `uq_clawback_alloc_active_reversal ON partner_payout_clawback_allocations(reversal_id) WHERE status = 'reserved'`
2. **At most 1 allocation per `(payout_id, reversal_id)`:** `CONSTRAINT uq_payout_clawback_alloc_pair UNIQUE (payout_id, reversal_id)`
3. **Full FK Index Coverage:** Indexes on `(payout_id, status)`, `(reversal_id, status)`, `(earning_id)`, `(partner_id, created_at DESC)`.
4. **Locked Residual Calculation:** Under `L1 partners FOR UPDATE` + `L4a partner_commission_reversals FOR UPDATE`:
   `remaining_liability(R) = R.reversed_commission_paise - Σ allocated_amount_paise WHERE reversal_id = R.id AND status IN ('reserved', 'settled')` (only `'reversed'` allocations after a bank return or `'released'` allocations from failed/rejected payouts do NOT consume `R`!).
   Allocation inserts `min(remaining_liability(R), remaining_offset_needed)` (`> 0`). Over-allocating or settling `R` twice is impossible.

---

## 4. Clawback Allocation & Settlement Lifecycle (`PROPOSED DESIGN`)

| Payout State / Transition | Allocation Row (`partner_payout_clawback_allocations`) | `partner_earning_events` Event Emitted | Original `partner_commission_reversals` Row | Invariant Preserved |
|---|---|---|---|---|
| **`NULL → requested`** | Insert FIFO rows with `status = 'reserved'`; `Σ allocated = payout.clawback_offset_paise` | **NONE** (`clawback_settled` NOT emitted at request time!) | Remains `clawback_liability_created` | Rejected/failed payouts cannot erase open liabilities |
| **`requested → pending → processing`** | Remains `status = 'reserved'` | **NONE** | Remains `clawback_liability_created` | Liability locked to in-flight disbursement |
| **`requested / pending / processing → rejected / failed`** | Update `'reserved'` → `'released'`, `released_at = NOW()` | **NONE** (reversal liability never settled; unrelated clawbacks untouched!) | Remains `clawback_liability_created` (recoverable in next payout) | Zero clawback loss; next payout re-allocates cleanly |
| **`processing → completed`** | Update `'reserved'` → `'settled'`, `settled_at = NOW()` | Insert `'clawback_settled'` per allocation (`earning_id = alloc.earning_id`, `balance_bucket = 'locked'`, `amount_paise = allocated_amount_paise`, `idempotency_key = 'cb_settle_' || payout_id || '_' || reversal_id`) | Remains `clawback_liability_created` (historical evidence) | Emitted **strictly once** when cash settles (`uq_partner_earning_events_idempotency`) |
| **`completed → reversed`** *(Bank Return / Bounce)* | Update `'settled'` → `'reversed'`, `reversed_at = NOW()` | Insert `'clawback_incurred'` (`amount_paise = allocated_amount_paise`, `balance_bucket = 'available'`, `idempotency_key = 'cb_reopen_' || payout_id || '_' || reversal_id`) + `'payout_released'` on non-refunded earnings | Original reversal row untouched; remaining liability re-established cleanly | Distinct from customer refund; net cash bounce restores both earnings & absorbed clawbacks transparently |

*(Note: Because `'completed → reversed'` emits a compensating `'clawback_incurred'` only when cash bounced, look how `remaining_liability(R)` works cleanly with allocation statuses: excluding `'reversed'` from `'reserved' | 'settled'` in `remaining_liability(R)` + auditing events yields exact parity across BOTH allocation table and event stream!)*

---

## 5. Scenario E Corrected Accounting (`processing → failed` After In-Flight Refund) (`PROPOSED DESIGN`)

Consider Partner `P` with:
- Sibling earning `E2 = ₹700` (`70000` paise) & Refunded earning `E1 = ₹500` (`50000` paise), both `'reserved'` under Payout `P1` (`status = 'processing'`, `reserved_earnings_paise = 120000`).
- Also suppose Partner `P` had an **unrelated** prior open clawback `R0 = ₹300` (`30000` paise, from earlier completed payout `P0`), which was allocated to `P1` (`A0`: `status = 'reserved'`, `30000` paise), so `P1.gross = 120000 - 30000 = 90000`.

### Step-by-Step State & BigInt Ledger Execution

| Step | Action | `E1` (`50000`) | `E2` (`70000`) | `R1` (`E1` Refund) | `R0`/`A0` (`30000` Old Clawback) | Events Appended (`partner_earning_events`) | Balance Check |
|---|---|---|---|---|---|---|---|
| **1** | `P1` enters `'processing'` | `'reserved'` | `'reserved'` | None | `R0='clawback_liability_created'`, `A0='reserved'` | `reserved_for_payout` (`E1`,`E2`) | Withdrawable: `0`; Reserved: `120000` |
| **2** | Customer full refund arrives for `E1` while `P1 = 'processing'` | Remains `'reserved'` (wire in-flight) | `'reserved'` | Created: `R1.status = 'clawback_liability_created'`, `reversed = 50000`, `idempotency = 'rev_<E1>_<refId>'` | Unchanged (`A0='reserved'`) | `'clawback_incurred'` (`E1`, `50000`, `bucket='locked'`, `meta: {provisional_payout_id: P1, reversal_id: R1}`) | Provisional `clawback_incurred` protects platform if `P1` completes |
| **3a** | *If `P1` succeeds (`processing → completed`):* | `'paid'` | `'paid'` | Remains `'clawback_liability_created'` (`50000` owed) | `A0='settled'` | `'settled_paid'` (`E1`,`E2`) + `'clawback_settled'` (`R0`: `30000`) | `outstandingClawback = 50000` (from `R1`), `R0` settled (`0`) |
| **3b** | **If `P1` FAILS (`processing → failed`):** Cash NEVER left bank! | `'reserved' → 'reversed'` (`payout_id = NULL`) | `'reserved' → 'available'` (`payout_id = NULL`) | `R1.status`: `'clawback_liability_created' → 'clawback_voided'` | `A0.status`: `'reserved' → 'released'`; `R0` stays `'clawback_liability_created'`! | 1) `'reversed_refund'` on `E1` (`50000`)<br>2) `'clawback_voided'` on `E1` (`50000`, `key='void_cb_<P1>_<R1>'`)<br>3) `'payout_released'` on `E2` (`70000`) | `E1` `'reversed'` (blocked!); `E2 = 70000` `'available'`; `R1` voided (`0`); `R0` preserved (`30000` open); **Net Withdrawable = `70000 - 30000 = 40000` (`₹400`)** |

**Why this requires adding `'clawback_voided'` (and NOT reusing `'clawback_settled'`):**
- `'clawback_settled'` means *debt recovered by offsetting a settled cash payout*. Reusing `'clawback_settled'` on a failed payout would falsify recovery reports.
- Adding `'clawback_voided'` to **both** `partner_earning_events.chk_earning_event_type` AND `partner_commission_reversals.chk_reversal_status` (`0077` migration change) keeps every ledger event truthful, prevents E1 from becoming withdrawable, voids E1's provisional clawback cleanly, and leaves unrelated `R0` (`₹300`) 100% intact!

---

## 6. Complete Payout & Refund State Transition Matrix (`PROPOSED DESIGN`)

| Trigger / Scenario | Preconditions (`FOR UPDATE`) | Payout Transition | Earning(s) Transition | Allocation (`A`) & Reversal (`R`) Transition | Ledger Events Emitted (`partner_earning_events`) |
|---|---|---|---|---|---|
| **Partner Requests Payout** | `partners.status='active'`, KYC+Bank verified, `netWithdrawable >= threshold`, `0` active payouts | `NULL → requested` (`net_payable > 0`, `amount = net_payable`) | FIFO `'available'` (`payout_id IS NULL`) → `'reserved'`, `payout_id = P.id` | FIFO open `R` (`remaining > 0`) → insert `A` (`status='reserved'`) | `'reserved_for_payout'` per reserved earning (`bucket='locked'`) |
| **Admin Intake / Approve** | `req.user.id !== partners.user_id`; `'requested' → 'pending'` or `'pending' → 'processing'` | `requested → pending → processing` | Remains `'reserved'` | `A` remains `'reserved'` | Audit log only (`partner_payout_audit_logs`) |
| **Admin Rejects (`requested`/`pending`)** | Mandatory non-empty `failure_reason` | `requested`/`pending → rejected` | All reserved → `'available'`, `payout_id = NULL` | All `A` `'reserved' → 'released'` (`R` stays open!) | `'payout_released'` per earning (`bucket='available'`) |
| **Settlement Confirmed (`processing → completed`)** | Non-empty `reference_number`, non-self Admin / verified webhook, checksum holds | `processing → completed` + mint `invoice_number` | All reserved → `'paid'` | All `A` `'reserved' → 'settled'`; Scenario E provisional `R` stays `'clawback_liability_created'` | `'settled_paid'` per earning + `'clawback_settled'` per `A` (`bucket='locked'`) |
| **Bank Transfer Failed (`processing → failed`)** | Mandatory `failure_reason` | `processing → failed` | Reserved **without** Scenario E reversal → `'available'`; Reserved **with** active Scenario E `R` → `'reversed'`, `payout_id = NULL` | Prior `A` `'reserved' → 'released'`; Scenario E `R` `'clawback_liability_created' → 'clawback_voided'` | `'payout_released'` (siblings); `'reversed_refund'` + `'clawback_voided'` (`E1`) |
| **Bank Return (`completed → reversed`)** | Dual-admin approval (`POL-028`), return bank ref | `completed → reversed` | Non-refunded `'paid'` → `'available'`, `payout_id = NULL` *(exclude `'paid'` rows that have `clawback_liability_created`!)* | Prior settled `A` `'settled' → 'reversed'` | `'payout_released'` (non-refunded earnings) + `'clawback_incurred'` (`cb_reopen_...`) per `A` |
| **Scenario A/B Refund (`pending`/`available`)** | Earning `status IN ('pending','available')` | `N/A` (`payout_id IS NULL`) | `'pending'`/`'available'` → `'reversed'` | Insert `R` (`hold_reversed` / `balance_debited`) | `'reversed_refund'` |
| **Scenario C/D Refund (`requested`/`pending`)** | `E.status='reserved'`, `P.status IN ('requested','pending')` | `P` auto → `'rejected'` (`RESERVED_EARNING_REFUNDED`) | Refunded `E` → `'reversed'`; Siblings → `'available'`, `payout_id = NULL` | Insert `R` (`balance_debited`); all `A` on `P` `'reserved' → 'released'` | `'reversed_refund'` (`E`) + `'payout_released'` (siblings) |
| **Scenario F/G Refund or Chargeback (`completed`)** | `E.status='paid'`, `P.status='completed'` | Immutable (`'completed'`) | `'paid'` (immutable history) | Insert `R` (`clawback_liability_created`, type `'full_refund'` or `'chargeback'`) | `'clawback_incurred'` (`bucket='locked'`) |

---

## 7. Accounting Formulas & Worked Reconciliation Examples (`PROPOSED` — Pure `BigInt`)

### Authoritative Formulas
- `reserved_earnings_paise` = `Σ partner_earnings.earned_amount_paise WHERE payout_id = P.id`
- `clawback_offset_paise` = `Σ partner_payout_clawback_allocations.allocated_amount_paise WHERE payout_id = P.id AND status IN ('reserved', 'settled')`
- `gross_amount_paise` = `reserved_earnings_paise - clawback_offset_paise` (`CHECK (> 0)`)
- `tds_paise` = `BigInt` statutory calculation on `gross_amount_paise` per CA-approved rate & rounding (`0n` when exempt/unapplicable)
- `net_payable_paise` = `gross_amount_paise - tds_paise` (`CHECK (> 0)`)
- `amount_paise` = `net_payable_paise` (`CHECK (amount_paise = net_payable_paise)`)

### Partner-Level Derived Balances
- `pendingBalancePaise` = `Σ earned_amount_paise WHERE status = 'pending'`
- `availableGrossPaise` = `Σ earned_amount_paise WHERE status = 'available' AND payout_id IS NULL`
- `reservedBalancePaise` = `Σ earned_amount_paise WHERE status = 'reserved' AND payout_id IS NOT NULL`
- `unallocatedClawbackPaise` = `Σ max(0n, R.reversed_commission_paise - Σ A.allocated_amount_paise (A.status IN ('reserved','settled')))` WHERE `R.status = 'clawback_liability_created'`
  *(Event-stream audit equivalent: `Σ incurred - Σ settled - Σ voided - Σ A.allocated WHERE A.status='reserved'` — verified identical!)*
- `netWithdrawablePaise` = `MAX(0n, availableGrossPaise - unallocatedClawbackPaise)`

### Worked Example Check (Scenario E Rejection + Subsequent Payout with Partial Clawback)
- Partner has `R0 = 150000` (`₹1,500` prior clawback), earns `E2 = 100000` (`₹1,000`). `unallocated = 150000 >= available = 100000` ⇒ `netWithdrawable = 0n` (blocked `422`, no negative payout!).
- Partner earns `E3 = 120000` (`₹1,200`). Now `available = 220000`, `unallocated = 150000` ⇒ `netWithdrawable = 70000` (if `< ₹1,000` threshold, waits cleanly until next earning; suppose `E4 = 50000`, total `available = 270000`, `netWithdrawable = 120000 = ₹1,200`).
- Payout `P2` reserves `E2, E3, E4` (`reserved = 270000`), allocates `R0` fully (`A1.allocated = 150000`), `gross = 120000`, settles `completed` (`R0 remaining = 0`). Zero double deduction, zero uncollected debt!

---

## 8. Concurrency & Idempotency Review (`VERIFIED FACT` + `PROPOSED DESIGN`)

### Monotonic Lock Ordering Across All 5 Mutating Code Paths
Verified free of lock inversions when **all** paths use interactive `prisma.$transaction`:
1. **`partners`** (`WHERE id = $partnerId FOR UPDATE`) — root mutex even when `partner_payouts` is empty.
2. **`partner_payouts`** (`WHERE id = $payoutId FOR UPDATE` — skipped if operation does not touch an existing payout).
3. **`partner_earnings`** (`ORDER BY created_at ASC, id ASC FOR UPDATE` — skipped if only reading non-reserved rows).
4. **`partner_commission_reversals`** (`ORDER BY created_at ASC, id ASC FOR UPDATE`) → **`partner_payout_clawback_allocations`** (`ORDER BY created_at ASC, id ASC FOR UPDATE`).
5. **Append-Only Inserts** (`partner_earning_events`, `partner_payout_audit_logs` protected by `UNIQUE (idempotency_key)`).

### Concurrent Edge Cases Verified
- **Duplicate Payout Requests:** Serialized by L1 `partners` lock + `uq_partner_payouts_active_lock` + `uq_partner_payouts_idempotency`.
- **Concurrent Refund vs Maturation:** `LedgerMaturationService` (`L1 → L3 FOR UPDATE`) & `RefundReversalService` (`L1 → L2 → L3 → L4 → L5`) cannot invert locks; once inside TX, status re-check prevents overwriting `'reversed'`.
- **Refund vs Admin Settlement / Failure:** Both lock `L1 → L2` cleanly; first writer wins, second observes updated `status` and returns `409 Conflict` or executes Scenario F (`completed`) / Scenario E cleanly.
- **Duplicate Settlement Clicks / Webhooks:** `uq_partner_earning_events_idempotency` (`settle_<P>_<E>`, `cb_settle_<P>_<R>`) + locked `P.status === 'processing'` guard guarantee at-most-once settlement.

---

## 9. Corrected Migration `0077_partner_payout_readiness_and_locking.sql` Blueprint (`PROPOSED DESIGN — DO NOT CREATE OR EXECUTE`)

```sql
-- =============================================================================
-- PROPOSED DESIGN BLUEPRINT ONLY — DO NOT CREATE OR EXECUTE WITHOUT APPROVAL
-- Target Migration Filename: 0077_partner_payout_readiness_and_locking.sql
-- Dependencies: 0063, 0065, 0066, 0068, 0069 (reconciled in P2B.1)
-- Transaction Convention: No inner BEGIN/COMMIT; wrapped atomically by
--   supabase/scripts/run_migrations.js (matching 0055, 0073, 0074, 0076).
-- =============================================================================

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
CREATE INDEX IF NOT EXISTS idx_payout_profiles_verified_by ON public.partner_payout_profiles(verified_by) WHERE verified_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payout_profiles_pan_hash ON public.partner_payout_profiles(pan_hash) WHERE pan_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payout_profiles_acct_hash ON public.partner_payout_profiles(account_fingerprint_hash) WHERE account_fingerprint_hash IS NOT NULL;

ALTER TABLE public.partner_payout_profiles ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payout_profiles' AND policyname = 'admins_all_payout_profiles') THEN
        CREATE POLICY admins_all_payout_profiles ON public.partner_payout_profiles
            FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
END $$;

-- 2. Extend public.partner_payouts (Reservation, Clawback Offset, TDS, Snapshot & Invoice)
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

-- Backfill guard (staging partner_payouts = 0 rows)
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
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payout_invoice_not_empty' AND conrelid = 'public.partner_payouts'::regclass) THEN
        ALTER TABLE public.partner_payouts ADD CONSTRAINT chk_payout_invoice_not_empty CHECK (invoice_number IS NULL OR length(trim(invoice_number)) > 0);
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

CREATE INDEX IF NOT EXISTS idx_partner_payouts_profile ON public.partner_payouts(payout_profile_id) WHERE payout_profile_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_payouts_active_lock
    ON public.partner_payouts(partner_id)
    WHERE status IN ('requested', 'pending', 'processing');

-- 3. Create public.partner_payout_clawback_allocations (Explicit Per-Reversal Offset Tracking)
CREATE TABLE IF NOT EXISTS public.partner_payout_clawback_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_id UUID NOT NULL REFERENCES public.partner_payouts(id) ON DELETE RESTRICT,
    reversal_id UUID NOT NULL REFERENCES public.partner_commission_reversals(id) ON DELETE RESTRICT,
    earning_id UUID NOT NULL REFERENCES public.partner_earnings(id) ON DELETE RESTRICT,
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    allocated_amount_paise BIGINT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'reserved',
    idempotency_key VARCHAR(128) NOT NULL,
    settled_at TIMESTAMPTZ(6) NULL,
    released_at TIMESTAMPTZ(6) NULL,
    reversed_at TIMESTAMPTZ(6) NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_payout_clawback_alloc_pair UNIQUE (payout_id, reversal_id),
    CONSTRAINT uq_payout_clawback_alloc_idempotency UNIQUE (idempotency_key),
    CONSTRAINT chk_clawback_alloc_amount_positive CHECK (allocated_amount_paise > 0),
    CONSTRAINT chk_clawback_alloc_status CHECK (status IN ('reserved', 'settled', 'released', 'reversed'))
);

CREATE INDEX IF NOT EXISTS idx_clawback_alloc_payout_status ON public.partner_payout_clawback_allocations(payout_id, status);
CREATE INDEX IF NOT EXISTS idx_clawback_alloc_reversal_status ON public.partner_payout_clawback_allocations(reversal_id, status);
CREATE INDEX IF NOT EXISTS idx_clawback_alloc_earning ON public.partner_payout_clawback_allocations(earning_id);
CREATE INDEX IF NOT EXISTS idx_clawback_alloc_partner_created ON public.partner_payout_clawback_allocations(partner_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_clawback_alloc_active_reversal
    ON public.partner_payout_clawback_allocations(reversal_id)
    WHERE status = 'reserved';

ALTER TABLE public.partner_payout_clawback_allocations ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payout_clawback_allocations' AND policyname = 'admins_all_payout_clawback_allocations') THEN
        CREATE POLICY admins_all_payout_clawback_allocations ON public.partner_payout_clawback_allocations
            FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payout_clawback_allocations' AND policyname = 'partner_owner_read_clawback_allocations') THEN
        CREATE POLICY partner_owner_read_clawback_allocations ON public.partner_payout_clawback_allocations
            FOR SELECT TO authenticated USING (partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid()));
    END IF;
END $$;

-- 4. Create public.partner_payout_audit_logs (Immutable Payout Lifecycle & Reveal Audit)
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
CREATE INDEX IF NOT EXISTS idx_payout_audit_actor ON public.partner_payout_audit_logs(actor_id) WHERE actor_id IS NOT NULL;

ALTER TABLE public.partner_payout_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payout_audit_logs' AND policyname = 'admins_all_payout_audit_logs') THEN
        CREATE POLICY admins_all_payout_audit_logs ON public.partner_payout_audit_logs
            FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
END $$;

-- 5. Update partner_earnings, partner_earning_events & partner_commission_reversals CHECKs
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
        'clawback_incurred', 'clawback_settled', 'clawback_voided', 'manual_adjustment'
    ));

ALTER TABLE public.partner_commission_reversals
    DROP CONSTRAINT IF EXISTS chk_reversal_status,
    ADD CONSTRAINT chk_reversal_status CHECK (status IN (
        'hold_reversed', 'balance_debited', 'clawback_liability_created', 'clawback_voided'
    ));
```

---

## 10. Preflight & Postflight Verification Requirements (`PROPOSED DESIGN`)

- **Preflight (Read-Only):** Verify none of `partner_payout_profiles`, `partner_payout_clawback_allocations`, `partner_payout_audit_logs`, or `partner_payouts.gross_amount_paise` already exist (`IF NOT EXISTS` must not mask schema drift); verify `public._migrations` holds `0063`, `0065`, `0066`, `0068`, `0069`; verify `partner_payouts = 0` & `partner_earnings = 0`; verify `partners = 1` (`PTR_RAHUL_283`).
- **Postflight (Read-Only):** Verify all `3` new tables exist with `rowsecurity = true`; verify all partial indexes (`uq_partner_payouts_active_lock`, `uq_clawback_alloc_active_reversal`, `idx_partner_earnings_withdrawable`, `idx_payout_profiles_pan_hash`, `idx_payout_profiles_acct_hash`, `idx_payout_profiles_verified_by`, `idx_partner_payouts_profile`, `idx_payout_audit_actor`) match exact predicates; verify updated CHECKs (`'reserved'`, `'payout_released'`, `'clawback_voided'`); verify `public._migrations` contains `0077_partner_payout_readiness_and_locking.sql` with unchanged `partners = 1`, `users = 65`.

---

## 11. Rollback & Forward-Recovery Strategy (`PROPOSED DESIGN`)

- **Pre-Live Rollback (Strictly when `partner_payouts = 0` & zero live allocations exist):** Execute in FK-safe reverse order: drop new partial indexes (`idx_partner_earnings_withdrawable`, `uq_clawback_alloc_active_reversal`, `uq_partner_payouts_active_lock`, `idx_partner_payouts_profile`), restore original `chk_reversal_status`, `chk_earning_event_type`, `chk_earning_status`, `DROP TABLE public.partner_payout_audit_logs`, `DROP TABLE public.partner_payout_clawback_allocations`, `ALTER TABLE public.partner_payouts DROP COLUMN ...`, `DROP TABLE public.partner_payout_profiles`, and delete `0077` from `_migrations` if rolled back.
- **Post-Live Recovery:** Never drop columns/tables after live payouts begin; use forward compensating migrations only (`status` recovery transitions + append-only events).

---

## 12. Prisma Parity Requirements for Later Implementation (`P2C.2B`)

After `0077` runs cleanly in P2C.2B, update [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma) and run `npx prisma validate` + `npx prisma generate`:
- Add models: `partner_payout_profiles`, `partner_payout_clawback_allocations`, `partner_payout_audit_logs`.
- Update `partner_payouts`, `partner_commission_reversals`, `partner_earnings`, `partners`, `public_users` with new columns, ordinary `@@index` declarations (`idx_payout_profiles_kyc_status`, `idx_clawback_alloc_*`, `idx_payout_audit_*`), and `onDelete: Restrict`/`SetNull` relations.
- Document all **8** DB-managed partial indexes (`idx_payout_profiles_verified_by`, `idx_payout_profiles_pan_hash`, `idx_payout_profiles_acct_hash`, `idx_partner_payouts_profile`, `uq_partner_payouts_active_lock`, `uq_clawback_alloc_active_reversal`, `idx_payout_audit_actor`, `idx_partner_earnings_withdrawable`) in `///` comments matching P2B.2 conventions (zero `db push`/`migrate dev`).

---

## 13. Outstanding Technical & Business Blockers

### Technical Prerequisites (`P2C.2B` Code Fixes Needed Alongside/After `0077`)
1. Fix `RefundReversalService` (`refund-reversal.service.ts:144-155, 256-268, 366-368`): eliminate `dummyEarningId` FK violation when `!earning`, eliminate silent error swallowing, implement Scenarios A–G + Scenario E `'clawback_voided'` under lock order `L1 → L2 → L3 → L4a → L4b → L5`.
2. Fix `LedgerMaturationService` (`ledger-maturation.service.ts:104-185, 431-439`): lock `L1 → L3 FOR UPDATE` inside interactive `$transaction`.
3. Fix `PaymentAttributionService` (`payment-attribution.service.ts:484, 727-888`): replace JS float `share_percentage * 100` with integer string parsing, wrap attribution+earning+event in single `$transaction` w/ L1 lock, stop swallowing DB write failures.
4. `PAYOUT_PII_ENCRYPTION_KEY` & `PAYOUT_PII_HMAC_KEY` not yet provisioned (`env.ts:15-145`).
5. RazorpayX API / webhook availability remains `NOT VERIFIED`.

### Business Approvals Preserved Unapproved (`BDR-01`–`BDR-10`)
- **`PENDING_USER_DECISION`:** `BDR-01`, `BDR-04`, `BDR-08`, `BDR-09`
- **`REQUIRES_CA_REVIEW`:** `BDR-02`, `BDR-06`, `BDR-10`
- **`REQUIRES_LEGAL_REVIEW`:** `BDR-03`, `BDR-05`, `BDR-07`
*(Technical structural DDL `0077` does NOT embed unapproved tax/hold/threshold rates and may be authorized structurally while policy activation awaits `BDR-01`–`BDR-10` in P2C.3.)*

---

## 14. Final Readiness Verdict

### **`READY FOR STRUCTURAL APPROVAL (WITH P2C.2A.1 CORRECTIONS APPLIED)`**
- The corrected `0077` blueprint in Section 9 resolves **all 5 defects** flagged in P2C.2B.0 (migration-runner transaction atomicity, explicit per-reversal `partner_payout_clawback_allocations`, Scenario E `'clawback_voided'` protection, FK index coverage, and `invoice_number` CHECK hygiene).
- **Execution Gate:** Awaiting explicit user authorization to create & execute `0077_partner_payout_readiness_and_locking.sql` on staging `oeqhtwianluoghquplkl` in **P2C.2B**. *(Zero SQL, Prisma, or source edits occurred in P2C.2A.1.)*
