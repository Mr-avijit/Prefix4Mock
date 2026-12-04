# PREFIX4MOCK — PHASE P2C.2B.0
## FINAL MIGRATION SAFETY & IMPLEMENTATION READINESS REVIEW

**Phase:** P2C.2B.0 — Strictly READ-ONLY Final Technical Safety Review  
**Target Migration Blueprint Audited:** `0077_partner_payout_readiness_and_locking.sql` (as specified in [PHASE_P2C2A_BUSINESS_DECISIONS_AND_MIGRATION_FINALIZATION.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C2A_BUSINESS_DECISIONS_AND_MIGRATION_FINALIZATION.md))  
**Target Environment:** Staging Supabase PostgreSQL `oeqhtwianluoghquplkl` (`0` DDL/DML executed; zero files modified)  
**Evidence Tags:** `VERIFIED FACT` (observed in repo files or staging catalog) | `PROPOSED DESIGN` | `DEFECT FOUND` | `NOT VERIFIED`

---

## 1. Executive Verdict

### **Verdict: `NOT READY — DESIGN CORRECTIONS REQUIRED`**

While the structural foundation (`partner_payout_profiles`, `partner_payout_audit_logs`, partial concurrency lock `uq_partner_payouts_active_lock`, `reserved`/`payout_released` states, and `gross - tds = net` equations) is **90% sound**, direct code + SQL inspection uncovered **five concrete technical defects/ambiguities** in P2C.2A and existing services that **MUST** be corrected in the `0077` blueprint & ledger specification prior to creating or executing `0077`:

1. **`DEFECT FOUND` — `BEGIN;` / `COMMIT;` Transaction Conflict with Repository Migration Runner (`supabase/scripts/run_migrations.js:179-205`):** Wrapping `0077` in `BEGIN; ... COMMIT;` breaks `run_migrations.js`'s outer transaction (`client.query('BEGIN;')` before executing the SQL file, closing it prematurely before inserting into `_migrations`), diverging from `0055`, `0073`, `0074`, and `0076`.
2. **`DEFECT FOUND` — Missing Per-Clawback Allocation Link (`partner_earning_events` has no `payout_id`, `partner_payouts` only has scalar `clawback_offset_paise`):** P2C.2A cannot deterministically link which prior `clawback_incurred` earnings were offset by a payout, creating a **clawback loss bug on `requested → rejected`** if `'clawback_settled'` is emitted early, or settlement ambiguity if deferred.
3. **`DEFECT FOUND` — Scenario E (`processing → failed` after a `processing`-stage refund `'clawback_incurred'`) Risks Double Deduction:** If a payout fails at the bank after an in-flight refund inserted `'clawback_incurred'`, releasing E1 to `'reversed'` without explicitly canceling E1's `'clawback_incurred'` causes the platform to deduct E1 a **second time** from sibling earning E2 (`E2 - E1`).
4. **`DEFECT FOUND` — Missing FK Index & Constraint Hygiene in `0077`:** `partner_payouts.payout_profile_id` (`ON DELETE RESTRICT`) lacks a supporting B-tree index (`idx_partner_payouts_profile`), and `invoice_number` lacks a non-empty `CHECK` guard (`length(trim(invoice_number)) > 0`).
5. **`DEFECT FOUND` — Existing Critical Bugs in `PaymentAttributionService`, `LedgerMaturationService`, & `RefundReversalService` (`VERIFIED FACTS`):**
   - `refund-reversal.service.ts:144-155, 366-368` creates a fake `crypto.randomUUID()` `dummyEarningId` when `!earning` (violating `fk_partner_reversals_earning`) and silently swallows the DB error.
   - `ledger-maturation.service.ts:110-185, 431-439` updates `partner_earnings` `where: { id }` without locking `partners` or asserting `status = 'pending'`, enabling a concrete race overwriting `'reversed'` back to `'available'`.

All 5 technical fixes are compact and well-scoped; once incorporated alongside user/CA/Legal approvals, the design becomes safe for P2C.2B execution.

---

## 2. Migration Statement Risk Matrix (`0077` Line-by-Line Audit)

| # | Proposed DDL Statement (`P2C.2A §9`) | Convention & Naming Match | Conflict / `IF NOT EXISTS` Risk | Existing Data (`oeqhtwianluoghquplkl`) Safety | Verdict |
|---|---|---|---|---|---|
| **0** | Outer `BEGIN;` ... `COMMIT;` (`lines 166, 314`) | Conflicts with `0055`, `0073`, `0074`, `0076_taxonomy_hierarchy_mappings.sql` (`1-88`) and `run_migrations.js:179-205` (`BEGIN;`/`COMMIT;` wrapper) | Premature `COMMIT;` leaves `_migrations` insert outside DDL atomic boundary | Safe in SQL Editor, **broken in `run_migrations.js`** | `DEFECT FOUND` — **Remove `BEGIN;`/`COMMIT;`** (match `0076`) |
| **1a** | `CREATE TABLE IF NOT EXISTS public.partner_payout_profiles (...)` (`lines 169-200`) | Matches `0063`/`0065`/`0066` `UUID PK`, `TIMESTAMPTZ(6)`, `ON DELETE RESTRICT` on `partner_id`, `ON DELETE SET NULL` on `verified_by`, `chk_*`/`uq_*` naming | `IF NOT EXISTS` safe because table does not exist in staging (`VERIFIED` P2A) | `partners = 1`; new empty table | `PASSED` |
| **1b** | `idx_payout_profiles_kyc_status`, partial `idx_payout_profiles_pan_hash`, `idx_payout_profiles_acct_hash` (`lines 202-204`) | Matches `0065` partial index convention (`WHERE ... IS NOT NULL`) | Zero naming collisions | Safe | `PASSED` |
| **1c** | `ENABLE ROW LEVEL SECURITY` + `admins_all_payout_profiles` (`public.is_admin()`) (`lines 206-213`) | Identical to `0063` & `0068`; intentionally blocks non-admin client reads of encrypted columns | `public.is_admin()` verified present in staging (`p2a_inspect_out.txt:80`) | Forces Partner reads exclusively through backend masking API | `PASSED` |
| **2a** | `ALTER TABLE public.partner_payouts ADD COLUMN IF NOT EXISTS ...` (`lines 216-230`) | `BIGINT` paise (`MathGuard`), `INTEGER` bps, `JSONB` default `'{}'` match `0063` | Must ensure all 14 columns don't already exist cleanly; none exist (`VERIFIED` `p2a_inspect_out.txt:5`) | `partner_payouts = 0` rows in staging (`VERIFIED`) | **Gap:** Add `CREATE INDEX idx_partner_payouts_profile` on `payout_profile_id` |
| **2b** | Backfill `UPDATE` + `SET NOT NULL` (`lines 233-242`) | Guarded `WHERE gross_amount_paise IS NULL` | Safe only because `0063` `chk_payout_amount_positive` guarantees `amount_paise > 0` | `0` rows in staging (`VERIFIED`) | `PASSED` (Note: `amount_paise` sync requires updated writers!) |
| **2c** | Constraints on `partner_payouts`: `uq_partner_payouts_invoice_number`, `chk_payout_*` (`lines 244-263`) | Matches `0063` `chk_*`/`uq_*` conventions | `NULLS DISTINCT` allows multiple pre-settled `NULL` invoice numbers | Safe (`0` rows). **Gap:** Missing `CHECK (invoice_number IS NULL OR length(trim(invoice_number)) > 0)` + missing `partner_payout_clawback_allocations` table | `DEFECT FOUND` (minor hygiene + clawback link) |
| **2d** | `CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_payouts_active_lock ON partner_payouts(partner_id) WHERE status IN ('requested','pending','processing')` (`lines 266-268`) | Partial unique index directly enforces `POL-018` | `WHERE` status literals match `chk_payout_status` (`0063:96`) | Safe (`0` active payouts) | `PASSED` |
| **3** | `CREATE TABLE IF NOT EXISTS public.partner_payout_audit_logs (...)` + indexes + Admin RLS (`lines 271-295`) | `ON DELETE RESTRICT` on `payout_id`/`partner_id`, `SET NULL` on `actor_id`, `is_admin()` RLS | Safe | New empty table | `PASSED` |
| **4a** | `partner_earnings` `DROP/ADD CONSTRAINT chk_earning_status` adding `'reserved'` (`lines 298-300`) | Preserves all 6 original statuses + adds `'reserved'` | `partner.service.ts:881-889` & `AdminFinancialControlService` must include `'reserved'` in read views | `partner_earnings = 0` rows in staging | `PASSED` |
| **4b** | `idx_partner_earnings_withdrawable` partial index (`lines 302-304`) | Partial predicate matches FIFO locking query `WHERE status = 'available' AND payout_id IS NULL` | Zero naming conflicts | Safe | `PASSED` |
| **4c** | `partner_earning_events` `DROP/ADD CONSTRAINT chk_earning_event_type` adding `'payout_released'` (`lines 306-312`) | Preserves all 9 original event types + adds `'payout_released'` | `FinancialReconciliationService.auditLedger` (`731-759`) should ignore or audit `'reserved_for_payout'`, `'payout_released'`, `'clawback_*'` explicitly | `partner_earning_events = 0` rows in staging | `PASSED` |

---

## 3. Accounting & Ledger Invariant Validation

### Equations Audited (`BigInt` Paise Precision)
1. `gross_amount_paise = reserved_earnings_paise - clawback_offset_paise`
2. `net_payable_paise = gross_amount_paise - tds_paise`
3. `amount_paise = net_payable_paise`

### Findings
- **Verified Code Float Risk (`DEFECT FOUND`):**
  - `payment-attribution.service.ts:484` & `admin-financial-control.service.ts:196` compute `BigInt(Math.round(partner.share_percentage * 100))`, and `mathguard.service.ts:40` uses `Number.toFixed(2)`. New `PartnerPayoutService` TDS (`(gross_amount_paise * BigInt(tdsRateBps)) / 10000n`) MUST use pure `BigInt` integer arithmetic with an explicit approved rounding rule (floor vs half-up `((gross * rateBps + 5000n) / 10000n)`), **zero JS `Number` floats**.
- **Critical Accounting Ambiguity — Unlinked `clawback_offset_paise` (`DEFECT FOUND`):**
  - `partner_earning_events.earning_id` is `UUID NOT NULL` referencing `partner_earnings(id)`, and `partner_earning_events` has **no `payout_id` column** (`0066:113-131`, `schema.prisma:4030-4051`).
  - Furthermore, `partner_payouts` in P2C.2A stores only aggregate `clawback_offset_paise` without identifying WHICH `partner_commission_reversals` / `earning_id`s were absorbed!
  - **Consequence:** If `clawback_settled` were written when creating Payout (`requested`) and that payout is later rejected (`rejected`) or fails (`failed`), there is no clean foreign key to re-open the exact absorbed clawbacks—and if `clawback_settled` is deferred to `completed`, active payouts have no lock preventing concurrent reconciliation discrepancies unless **Payout Creation only computes `clawback_offset_paise` AND records reserved clawback allocations (e.g., `partner_payout_clawback_allocations` table or `payout_id` nullable FK on `partner_commission_reversals`) and emits `'clawback_settled'` atomically ONLY on `processing → completed`**!
- **Double-Count Prevention:** Once `partner_earnings.status = 'reserved'` + `payout_id = P1.id`, `idx_partner_earnings_withdrawable` (`WHERE status = 'available' AND payout_id IS NULL`) excludes those rows from `availableGrossPaise`, preventing double withdrawal (`admin-financial-control.service.ts:204` queries only `'available'`).
- **Immutability of Completed Payouts:** No endpoint or service may update `reserved_earnings_paise`, `clawback_offset_paise`, `gross_amount_paise`, `tds_paise`, `net_payable_paise`, `amount_paise`, or `payout_destination_snapshot` once `status = 'completed'`. Post-settlement corrections use new append-only ledger events (`manual_adjustment`, `clawback_incurred`).

---

## 4. Seven-Scenario Reversal & Chargeback Validation

Inspected [refund-reversal.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/refund-reversal.service.ts#L98-L269) (`VERIFIED`: lines `256-268` currently return `reversed: false` for `'reserved'`/`'paid'`, and lines `144-155` violate `fk_partner_reversals_earning` when `!earning`):

| Scenario | Verified Current Code (`refund-reversal.service.ts`) | Target Spec Audit Result | Double-Reversal / Double-Deduction Risk |
|---|---|---|---|
| **A. Refund while `'pending'`** | `lines 210-232`: updates to `'reversed'`, appends `'reversed_refund'` & `'hold_reversed'`. **Bug:** runs outside interactive lock TX (`lines 427-438`). | Valid once wrapped in L1 → L3 → L4 `FOR UPDATE` TX asserting `status = 'pending'`. | **None** once `FOR UPDATE` prevents `LedgerMaturationService` overwriting `'reversed'`. |
| **B. Refund while `'available'`** | `lines 233-255`: updates to `'reversed'`, appends `'reversed_refund'` & `'balance_debited'`. **Bug:** no `FOR UPDATE` check against concurrent payout request! | Valid once L1 → L3 → L4 TX checks `status = 'available' AND payout_id IS NULL`. | **None** once L1 lock serializes against payout reservation. |
| **C. Refund while `'reserved'` & payout `'requested'`** | **SILENTLY SKIPPED** at `lines 256-268` (`already_reversed`)! | Must lock L1 → L2 (`partner_payouts`) → L3 (`partner_earnings`), set earning `'reversed'`, `payout_id=NULL`, transition payout `'requested' → 'rejected'`, emit `'payout_released'` on sibling reserved rows + `'reversed_refund'` on refunded row. *(Must NOT have emitted `'clawback_settled'` yet at `'requested'`!)* | **High in P2C.2A** if `'clawback_settled'` had been emitted at `'requested'`; **Fixed** by deferring `'clawback_settled'` to `'completed'`. |
| **D. Refund while `'reserved'` & payout `'pending'`** | **SILENTLY SKIPPED** at `lines 256-268`! | Same atomic auto-rejection (`pending → rejected`, `'RESERVED_EARNING_REFUNDED'`) + release of non-refunded siblings (`'payout_released'`). | **Fixed** by deferring `'clawback_settled'` to `'completed'`. |
| **E. Refund while payout `'processing'`** | **SILENTLY SKIPPED** at `lines 256-268`! | Creates `clawback_liability_created` + `'clawback_incurred'` while wire completes. **CRITICAL DEFECT IN P2C.2A:** If `'processing'` later transitions **`processing → failed`**, cash never left the bank! Release MUST detect the active Scenario E `partner_commission_reversals` row on E1, move E1 directly to `'reversed'` (`NOT available`), AND **void/cancel E1's un-settled clawback** (or mark a dedicated cancellation state rather than double-deducting `E1` from sibling `E2`)! | **`DEFECT FOUND`:** Double-deduction risk on `processing → failed` unless explicitly canceled/voided when E1 never paid out. |
| **F. Refund after payout `'completed'`** | **SILENTLY SKIPPED** at `lines 256-268`! | Keeps `partner_payouts` `'completed'` & earning `'paid'`; writes `'clawback_liability_created'` + `'clawback_incurred'` deducted from current/future earnings. | **None** (`uq_partner_reversals_idempotency` prevents duplicate clawbacks). |
| **G. Chargeback after `'completed'`** | Missing caller wiring + **SILENTLY SKIPPED**! | Distinct `reversal_type = 'chargeback'`, `idempotency_key = 'rev_cb_<earningId>_<disputeId>'`, same clawback deduction + optional Partner review/hold. Distinct from **Bank Return** (`completed → reversed`, no customer refund, restores non-refunded earnings to `'available'`). | **Safe** once bank-return (`completed → reversed`) is explicitly guarded `WHERE partner_commission_reversals` does not exist for those earnings. |

---

## 5. Concurrency & Race-Condition Analysis (`VERIFIED` + `PROPOSED`)

### Service-by-Service Code Verification (`VERIFIED`)
1. `PaymentAttributionService` (`payment-attribution.service.ts:239-601, 727-888`): Multiple ungrouped inserts without `prisma.$transaction`; silently returns in-memory objects when DB insert fails (`lines 781-784, 838-841, 884-887`).
2. `LedgerMaturationService` (`ledger-maturation.service.ts:104-195, 431-439`): Reads candidate outside TX, checks idempotency outside TX, then runs array `$transaction` without `FOR UPDATE` or `where: { status: 'pending' }`.
3. `RefundReversalService` (`refund-reversal.service.ts:105-269, 427-512`): Reads attribution/earning/reversal outside TX, then runs array `$transaction` without `FOR UPDATE`.
4. `WalletService` (`wallet.service.ts:446-496`): Separate ledger (`user_wallets`); does not touch Partner tables; lacks `FOR UPDATE` on `user_wallets` (out of `0077` scope).
5. `FinancialReconciliationService`: Read-only diagnostic queries (`lines 609-1090`), expects `sequence_number` in mock tests and matches `partner_earnings` vs `partner_earning_events`.

### Concrete Race Conditions Proven & Mitigations Required
- **Race 1 (Refund vs Maturation Overwrite — Existing Bug):** Session 1 (`LedgerMaturationService`) reads `status = 'pending'`; Session 2 (`RefundReversalService`) commits `status = 'reversed'`; Session 1 runs `partner_earnings.update({ where: { id }, data: { status: 'available' } })` — **resurrecting a refunded commission as withdrawable cash!**
  - *Mitigation:* Both must acquire Level 1 `partners FOR UPDATE` → Level 3 `partner_earnings FOR UPDATE` inside interactive `prisma.$transaction`, re-verify `status === 'pending'` **inside** the locked TX before updating, and catch `P2002` idempotency conflicts gracefully.
- **Race 2 (Payout Creation When Zero Payout Rows Exist Yet):** Before the first payout row exists, `SELECT ... FROM partner_payouts WHERE ... FOR UPDATE` locks **zero rows**.
  - *Mitigation:* Two-layer defense: (1) Lock Level 1 `SELECT id FROM public.partners WHERE id = $1 FOR UPDATE` **first** (always 1 existing row -> strict serial mutex per Partner even when `partner_payouts` is empty!), **AND** (2) enforce DB partial unique index `uq_partner_payouts_active_lock` (`WHERE status IN ('requested','pending','processing')`) catching any bug/bypass with `23505`.
- **Race 3 (Concurrent Payout Approval vs Customer Refund):** Admin clicks "Approve" (`requested → processing`) concurrently with Razorpay refund webhook (`Scenario C`).
  - *Mitigation:* Both acquire Level 1 `partners FOR UPDATE` → Level 2 `partner_payouts FOR UPDATE`. Whichever enters first executes atomically and commits (`processing` forces Scenario E clawback; `rejected` returns `409 Conflict` to Admin's stale Approve click).
- **Race 4 (Duplicate Webhook / Double Admin Click):** Interactive TX validates current status `FOR UPDATE`, uses `UNIQUE (idempotency_key)` on both `partner_payouts` and `partner_earning_events`, and handles terminal already-completed clicks cleanly (`409` or idempotent `200`).

---

## 6. PII & Security Review

- **Cryptographic Reference Verified (`quiz-key.service.ts:16-175` + `env.ts:48-49, 122-130`):** Uses AES-256-GCM (`12`-byte random IV, authTag) + separate `HMAC-SHA256` secret validation (`>=32` bytes distinct secrets).
- **Mandatory Payout Key Separation:** `PAYOUT_PII_ENCRYPTION_KEY` & `PAYOUT_PII_HMAC_KEY` do **NOT exist** yet (`VERIFIED` `env.ts:15-145`). Unlike `quiz-key.service.ts:162-166` (which kept a hardcoded dev legacy hash fallback), `PayoutCryptoService` MUST **NEVER** have a hardcoded fallback secret and MUST fail-closed (`503`) blocking any `partner_payout_profiles` creation, update, or decryption when keys are missing/short/non-distinct.
- **Masking, Redaction & Exposure Controls (`redactor.ts:7-9`):** [redactor.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/redactor.ts#L7-L9) currently does **NOT** include `pan`, `pan_encrypted`, `account_number`, `upi_id`, or `bank_account_details` (`VERIFIED`). Updating `redactor.ts` is mandatory in P2C.4.
- **RLS Check on Proposed Schema:** Having ONLY `admins_all_payout_profiles` (`public.is_admin()`) on `partner_payout_profiles` (no broad `authenticated` `SELECT`) guarantees Supabase browser clients with a Partner JWT **cannot** query `pan_encrypted`, `account_number_encrypted`, or blind hashes directly; normal APIs return strictly masked fields (`*_last4`, `upi_id_masked`), and Admin manual-settlement reveal requires `POST /api/admin/payouts/:id/reveal-destination` (`Cache-Control: no-store`, logged to `partner_payout_audit_logs`).

---

## 7. Prisma & Migration Compatibility (`backend/prisma/schema.prisma`)

Checked against [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L3876-L3938) (`v6.19.3`, parity-aligned in P2B.2; `partner_payouts` at `L3876-L3901`, `partner_earnings` at `L3905-L3938`):
- **Models to Add in Future P2C.2B (After `0077`):** `partner_payout_profiles` (`1:1` with `partners`, optional `verified_by` relation to `public_users`), `partner_payout_audit_logs` (`payout_id`, `partner_id`, optional `actor_id`), and `partner_payout_clawback_allocations` (if added to resolve Gap #2!).
- **Models to Update:** `partners` (reverse relations to `partner_payout_profiles`, `partner_payout_audit_logs`), `partner_payouts` (`L3876-L3901`: 14 new fields with `BigInt`, `Int`, `Json`, `DateTime?`, `onDelete: Restrict`/`SetNull`; index `idx_partner_payouts_profile`), and `public_users` (reverse relations for `verified_by`, `reviewed_by`, `actor_id`).
- **PSL Limitations Documented cleanly:** 4 DB-managed partial indexes (`idx_payout_profiles_pan_hash`, `idx_payout_profiles_acct_hash`, `uq_partner_payouts_active_lock`, `idx_partner_earnings_withdrawable`) + all monetary `CHECK` constraints (`chk_payout_*`, `chk_earning_status`) remain SQL-managed and documented via `///` comments matching P2B.2 rules (`prisma validate` + `prisma generate` only — never `db push`/`migrate dev`).

---

## 8. Rollback & Recovery Assessment

- **Foreign-Key Dependency Order Verified:** Staging currently has `partner_payouts = 0` and `partner_earnings = 0` (`VERIFIED` P2A/P2B.1). Rollback order (`drop partial indexes -> restore chk_earning_status & chk_earning_event_type -> drop partner_payout_audit_logs -> drop added columns on partner_payouts -> drop partner_payout_profiles`) correctly satisfies all FK dependencies (`partner_payouts.payout_profile_id` drops before `partner_payout_profiles`, `partner_payout_audit_logs` drops before `partner_payouts`).
- **Live Data Guardrail (`CRITICAL`):** Rollback script is **STRICTLY PRE-LIVE ONLY**. Once any live payout or payout profile row exists, column/table drops would violate immutability and destroy statutory records; recovery must use forward-only compensating migrations.

---

## 9. Outstanding Business Approval Dependencies (Remains Unapproved)

- **`PENDING_USER_DECISION`:** `BDR-01` (accounting separation confirmation), `BDR-04` (minimum payout threshold), `BDR-08` (whole-earning withdrawal granularity), `BDR-09` (manual NEFT/IMPS/UPI v1 vs RazorpayX).
- **`REQUIRES_CA_REVIEW`:** `BDR-02` (commission base ex-GST), `BDR-06` (Sec. 194H rate `2%` vs `5%`, FY exemption threshold, rounding rule, Form 26Q), `BDR-10` (self-billed Payout Remittance Advice vs Partner GST tax invoice / RCM).
- **`REQUIRES_LEGAL_REVIEW`:** `BDR-03` (14-day cooling-off hold), `BDR-05` (clawback & chargeback offset agreement), `BDR-07` (mandatory PAN + Bank/UPI KYC gate).
- **Technical Structural Items (Can proceed once structural SQL defects are corrected + user approves structural `0077`):** Creating `partner_payout_profiles`, `partner_payout_audit_logs`, clawback allocation linkage, `partner_payouts` columns, `uq_partner_payouts_active_lock`, and fixing `LedgerMaturationService`/`RefundReversalService` concurrency locks.

---

## 10. Exact Implementation Blockers

1. **Migration `0077` Design Fixes Required Before Execution:**
   - Remove outer `BEGIN;` / `COMMIT;` from `0077` (match `0076` & `run_migrations.js`).
   - Add explicit clawback-to-payout tracking (`partner_payout_clawback_allocations` or equivalent linkage) + define exact Scenario E `processing → failed` clawback cancellation behavior (emitting clawback void/offset only when settled vs keeping clean state reconciliation).
   - Add missing `idx_partner_payouts_profile` index and non-empty `invoice_number` `CHECK`.
2. **Existing Service Bugs (`VERIFIED`):** Fix `PaymentAttributionService` silent DB failure swallow & float share calc, `LedgerMaturationService` unlock race, and `RefundReversalService` `dummyEarningId` FK violation + silent skip on `'reserved'`/`'paid'`.
3. **Key Provisioning Blocker:** `PAYOUT_PII_ENCRYPTION_KEY` & `PAYOUT_PII_HMAC_KEY` not yet configured in environment.
4. **Policy Registry Blocker (`financial_policy_registry = 0` rows):** Attribution & payouts remain locked until business/CA/Legal approvals populate approved policy values in P2C.3.

---

## 11. Recommended Safe Implementation Sequence

1. **Revise `0077` Blueprint (Design Fix):** Remove `BEGIN`/`COMMIT`, add `idx_partner_payouts_profile`, add `chk_payout_invoice_not_empty`, add `partner_payout_clawback_allocations` (or defer `'clawback_settled'` strictly to `completed` with explicit `reversal_id` allocations & Scenario E failure cancellation).
2. **Structural Sign-Off (`User`):** Approve corrected `0077` DDL for staging `oeqhtwianluoghquplkl`.
3. **Phase P2C.2B (DB & Lock Foundations):** Write & run `0077` via `run_migrations.js`, verify catalog preflight/postflight, update `schema.prisma` + `prisma generate`, and fix `PaymentAttributionService`, `LedgerMaturationService`, and `RefundReversalService` lock ordering & reversal bugs.
4. **Phase P2C.3 (Policy Seeding):** Record user/CA/Legal decisions (`BDR-01`..`BDR-10`) and seed/approve `financial_policy_registry`.
5. **Phase P2C.4 – P2C.5 (Backend APIs & UI):** Provision `PAYOUT_PII_*` keys, build `PayoutCryptoService` + `PartnerPayoutService` + `redactor.ts` updates + Remittance PDFs + Partner/Admin UI.

---

## 12. Final Readiness Classification

- **Technical Migration & Ledger Readiness Classification:** **`NOT READY — DESIGN CORRECTIONS REQUIRED`**
- **Next Action:** Incorporate the 4 targeted SQL & clawback-allocation fixes listed in Section 1/10 into `0077` before authorizing P2C.2B execution. *(No executable migration, SQL query write, Prisma change, or source edit was performed in Phase P2C.2B.0.)*

### Explicitly `NOT VERIFIED` in Phase P2C.2B.0
- **`IF NOT EXISTS` Runtime Idempotency on Partially Failed Prior Runs:** Assumed safe in `oeqhtwianluoghquplkl` ONLY because P2A/P2B.1 proved `partner_payout_profiles` & new `partner_payouts` columns are currently absent; any non-staging environment with diverged column definitions would silently keep the old column definition under `IF NOT EXISTS` without postflight catalog type checks.
- **External Gateway Integration (`razorpayx`) & Unit/Integration Test Execution:** `NOT VERIFIED` / `NOT RUN` (strictly read-only review; zero builds or test suites executed in P2C.2B.0).
