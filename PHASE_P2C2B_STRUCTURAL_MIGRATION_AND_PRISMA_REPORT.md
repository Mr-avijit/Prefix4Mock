# PHASE P2C.2B — STRUCTURAL MIGRATION & PRISMA REPORT
## Prefix4Mock — Partner Payout Structural Migration, Prisma Parity & Ledger Concurrency Remediation

**Target Staging Project Reference:** `oeqhtwianluoghquplkl`  
**Execution Timestamp:** `2026-12-04T06:16:19.404Z` (`run_migrations.js --execute --target 0077`)  
**Verification Completion Timestamp:** `2026-12-04T07:04:21Z` (`12:34:21+05:30` local IST)  
**Final Readiness Verdict:** **`READY WITH DOCUMENTED LIMITATIONS`**

---

## 1. Approval & Backup Verification Evidence

All five mandatory Section 0 confirmations were explicitly provided by the user prior to authoring or executing `0077_partner_payout_readiness_and_locking.sql`:
1. **Section 2A Authorized:** Approved composite unique constraints and composite foreign-key hardening across `partner_payouts`, `partner_earnings`, `partner_commission_reversals`, `partner_payout_profiles`, `partner_payout_clawback_allocations`, and `partner_payout_audit_logs`.
2. **Section 2B Authorized:** Approved immutable reservation-time financial snapshots, completed-payout monetary immutability protections (`trg_guard_partner_payout_immutability`), and allocation status-timestamp `CHECK` constraints (`settled_at`, `released_at`, `reversed_at`).
3. **PITR Checked:** User explicitly confirmed Supabase Dashboard PITR entitlement and retention were checked for staging `oeqhtwianluoghquplkl` (alongside observed PostgreSQL WAL archiving `wal_level = logical`, `archive_mode = on`, `archived_count = 3847`, `failed_count = 0`).
4. **Backup / Restore Checkpoint Available:** User explicitly confirmed a pre-migration backup/restore checkpoint is available.
5. **Staging Identity & Execution Authorized:** User explicitly confirmed `oeqhtwianluoghquplkl` is the dedicated staging project (not production) and authorized creating and executing `supabase/migrations/0077_partner_payout_readiness_and_locking.sql` via `node supabase/scripts/run_migrations.js --execute --target 0077`, followed by Prisma parity and specified P2C.2B service remediation *(without activating policies, payout processing, or production changes)*.

---

## 2. Staging Target Identity

| Signal | Verified Value | Status |
|---|---|---|
| `SUPABASE_URL` Host | `oeqhtwianluoghquplkl.supabase.co` | `PASSED` |
| `DATABASE_URL` Host | `db.oeqhtwianluoghquplkl.supabase.co` | `PASSED` |
| PostgreSQL Engine Identity | `db = postgres`, `usr = postgres`, `PostgreSQL 17.6 on aarch64-unknown-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit` | `PASSED` |
| Baseline Fingerprint | `partners = 1` (`PTR_RAHUL_283`), `users = 65` | `PASSED` |

---

## 3. Migration `0077` Implementation Summary

Created [0077_partner_payout_readiness_and_locking.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0077_partner_payout_readiness_and_locking.sql) adhering strictly to `run_migrations.js` conventions (**zero inner `BEGIN;` / `COMMIT;`**):

1. **New Tables Created (3):**
   - `public.partner_payout_profiles`: Encrypted bank/UPI/PAN storage metadata (`kyc_status`, `bank_verification_status`, `encryption_key_version`, `uq_partner_payout_profiles_partner`, `uq_partner_payout_profiles_id_partner`, `chk_payout_profile_*`, partial indexes on `verified_by`, `pan_hash`, `account_fingerprint_hash`).
   - `public.partner_payout_clawback_allocations`: Per-reversal offset tracking (`status IN ('reserved', 'settled', 'released', 'reversed')`, status-timestamp `CHECK`s `chk_clawback_alloc_settled_ts`, `chk_clawback_alloc_released_ts`, `chk_clawback_alloc_reversed_ts`, unique `(payout_id, reversal_id)`, unique `idempotency_key`, partial unique index `uq_clawback_alloc_active_reversal ON (reversal_id) WHERE status = 'reserved'`, active recovery index `idx_clawback_alloc_active_recovery`).
   - `public.partner_payout_audit_logs`: Append-only payout lifecycle audit table (`chk_payout_audit_actor_role`, `chk_payout_audit_action_not_empty`, `chk_payout_audit_non_system_actor`, partial index `idx_payout_audit_actor`, trigger `trg_guard_partner_payout_audit_append_only` blocking `UPDATE` and `DELETE`).
2. **Existing Tables Extended:**
   - `public.partner_payouts`: Added `14` columns (`payout_profile_id`, `reserved_earnings_paise`, `clawback_offset_paise`, `gross_amount_paise`, `tds_rate_bps`, `tds_paise`, `net_payable_paise`, `payout_destination_snapshot`, `reviewed_by`, `reviewed_at`, `settled_at`, `failure_reason`, `invoice_number`, `invoice_metadata`), accounting equation & invoice `CHECK`s (`chk_payout_gross_equation`, `chk_payout_net_equation`, `chk_payout_tds_bounds`, `chk_payout_reserved_positive`, `chk_payout_clawback_non_negative`, `chk_payout_invoice_not_empty`, `chk_payout_settled_timestamp`), active payout concurrency lock `uq_partner_payouts_active_lock` (`WHERE status IN ('requested', 'pending', 'processing')`), FK indexes (`idx_partner_payouts_profile`, `idx_partner_payouts_reviewed_by`), and snapshot immutability trigger `trg_guard_partner_payout_immutability`.
   - `public.partner_earnings`: Added `'reserved'` to `chk_earning_status`, added `uq_partner_earnings_id_partner`, and created `idx_partner_earnings_withdrawable`.
   - `public.partner_earning_events`: Extended `chk_earning_event_type` with `'payout_released'` and `'clawback_voided'`.
   - `public.partner_commission_reversals`: Extended `chk_reversal_status` with `'clawback_voided'` and added `uq_partner_reversals_id_earning_partner`.

---

## 4. Migration Runner Execution Result

- **Pre-Execution Dry-Run (`node supabase/scripts/run_migrations.js --dry-run --target 0077`):** Classified `0077_partner_payout_readiness_and_locking.sql` as `[PENDING]` with missing tables `partner_payout_profiles, partner_payout_clawback_allocations, partner_payout_audit_logs`.
- **Execution Command (`node supabase/scripts/run_migrations.js --execute --target 0077`):**
  - Exited `0` inside single atomic `BEGIN; ... COMMIT;`.
  - Output: `✓ 0077_partner_payout_readiness_and_locking.sql applied and verified successfully!` (`Executed: 1, Failed: 0`).
  - `public._migrations` grew cleanly from `35` -> `36` rows (`0077_partner_payout_readiness_and_locking.sql` recorded once at `2026-12-04T06:16:19.404Z`); all prior migrations (`0063`, `0065`, `0066`, `0068`, `0069`, `0076`) unchanged.

---

## 5. Before / After Schema & Data Comparison

| Metric / Object Set | Pre-`0077` Baseline | Post-`0077` Catalog | Post-Test Cleanup Counts |
|---|---|---|---|
| `public._migrations` rows | `35` | `36` | `36` |
| Inspected Partner tables | `4` core payout-ledger (`partners`, `partner_payouts`, `partner_earnings`, `partner_earning_events`, `partner_commission_reversals`) | `+3` new (`partner_payout_profiles`, `partner_payout_clawback_allocations`, `partner_payout_audit_logs`) | Identical |
| `partner_payouts` columns | `15` | `29` (`+14`) | `29` |
| Constraints (across 7 inspected Partner tables) | `47` | `81` | `81` |
| Indexes (across `partner_payout_*`, `partner_payouts`, `partner_earnings`) | `32` (`5` core tables) | `43` (across 5 queried tables) | `43` |
| Staging Row Counts | `partners=1`, `users=65`, `partner_payouts=0`, `partner_earnings=0`, `financial_policy_registry=0` | Identical (`0` loss) | `partners=1`, `partner_coupons=0`, `partner_payouts=0`, `partner_earnings=0`, `partner_earning_events=0`, `partner_commission_reversals=0`, `partner_payout_clawback_allocations=0`, `partner_payout_profiles=0`, `partner_payout_audit_logs=0`, `users=65` |

---

## 6. Composite Foreign-Key Verification (`Section 2A` — Isolated DB Rollback Proof)

All composite unique keys (`uq_partner_payouts_id_partner`, `uq_partner_earnings_id_partner`, `uq_partner_reversals_id_earning_partner`, `uq_partner_payout_profiles_id_partner`) and composite foreign keys (`ON DELETE RESTRICT`) were verified directly in PostgreSQL via isolated rollback transactions (`BEGIN; ... ROLLBACK;`):
- `fk_partner_payouts_profile_partner`: Rejected mismatched `(payout_profile_id, partner_id)` across partners (`23503: fk_partner_payouts_profile_partner`) while permitting `payout_profile_id IS NULL`.
- `fk_clawback_alloc_payout_partner`: Rejected cross-partner `(payout_id, partner_id)` allocation (`23503: fk_clawback_alloc_payout_partner`).
- `fk_clawback_alloc_reversal_composite`: Rejected cross-earning `(reversal_id, earning_id, partner_id)` allocation (`23503: fk_clawback_alloc_reversal_composite`).
- `fk_clawback_alloc_earning_partner` & `fk_payout_audit_payout_partner`: Verified in `pg_constraint`.

---

## 7. Snapshot & Allocation Reconciliation Evidence (`Section 2B`)

Verified both in live PostgreSQL rollback tests and unit tests:
- **Immutable Reservation-Time Snapshots (`trg_guard_partner_payout_immutability`):** Blocked rewriting `clawback_offset_paise`, `gross_amount_paise`, `net_payable_paise`, and `amount_paise` after transition to `'failed'` (`23514`), blocked rewinding or altering `'completed'` payouts (`23514`), and blocked `DELETE` on `partner_payouts` (`23001`) and `UPDATE`/`DELETE` on `partner_payout_audit_logs` (`23001`).
- **Status-Timestamp CHECKs & Re-Allocation Lifecycle:** Updating allocation without `settled_at` failed (`23514: chk_clawback_alloc_settled_ts`). Failing a `'processing'` payout preserved `payout.clawback_offset_paise`, transitioned allocation `'reserved' -> 'released'` (`released_at = NOW()`), and freed `uq_clawback_alloc_active_reversal` so a subsequent payout re-reserved the same reversal cleanly.
- **Reconciliation Invariant Distinction:** Confirmed `payout.clawback_offset_paise` reflects the historical reservation snapshot across all payout statuses (matching `SUM(alloc.allocated_amount_paise WHERE payout_id = P.id)` including `'released'`), while active clawback recovery counts strictly `status IN ('reserved', 'settled')`.

---

## 8. RLS, Policies & Grants Verification

Verified via `pg_class`, `pg_policies`, and `information_schema.role_table_grants` plus `SET LOCAL ROLE authenticated` rollback check:
- `relrowsecurity = true` on all `7` Partner payout-ledger tables (`partner_payout_profiles`, `partner_payout_clawback_allocations`, `partner_payout_audit_logs`, `partner_payouts`, `partner_earnings`, `partner_earning_events`, `partner_commission_reversals`).
- New policies: `admins_all_payout_profiles` (`ALL`), `admins_all_payout_clawback_allocations` (`ALL`), `partner_owner_read_clawback_allocations` (`SELECT`), `admins_all_payout_audit_logs` (`ALL`).
- Privilege hardening applied (`REVOKE ALL ... FROM PUBLIC, anon`): `authenticated` limited to `SELECT, INSERT, UPDATE` on profiles/allocations and `SELECT, INSERT` on audit logs (gated by RLS; `SET LOCAL ROLE authenticated` returned `0` rows on `partner_payout_profiles` and `partner_payout_audit_logs`); `service_role` & `postgres` retain service access.

---

## 9. Prisma Parity Results

Updated [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma) to match staging PostgreSQL:
- Added `partner_payout_profiles`, `partner_payout_clawback_allocations`, `partner_payout_audit_logs`.
- Updated `partners`, `partner_payouts`, `partner_earnings`, `partner_earning_events`, `partner_commission_reversals`, `public_users` with new columns, composite `@@unique` constraints, composite relations, ordinary `@@index`s, and `///` documentation of all DB-managed partial indexes, CHECKs, and triggers.
- Verification commands ran with exit `0`:
  - `npx prisma validate`: **`PASSED`** (`The schema at prisma/schema.prisma is valid`).
  - `npx prisma generate`: **`PASSED`** (`Generated Prisma Client v6.19.3`).
  - `npx tsc --noEmit -p tsconfig.json`: **`PASSED`** (`0` TypeScript errors).

---

## 10. Backend Service Changes

Only the three scoped services were modified:
1. [payment-attribution.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payment-attribution.service.ts) (`PaymentAttributionService`):
   - Added deterministic `parseSharePercentageToBps` eliminating IEEE-754 floating-point drift on `DECIMAL(5,2)` values.
   - Wrapped attribution, `L1 partners FOR UPDATE` lock, `partner_earnings`, and `partner_earning_events` creation inside a single interactive `prisma.$transaction(..., { maxWait: 10000, timeout: 20000 })` with `P2002` idempotent race recovery and bounded `VARCHAR(64)` deterministic `idempotency_key` generation (`deriveBoundedKey`).
   - Fixed column-name bug in `partner_earnings.create` (`gross_order_amount_paise`/`discount_paise` -> `order_amount_paise`/`discount_amount_paise` and `partner_coupon` -> `coupon` DB enum mapping) and eliminated silent DB error swallowing.
2. [ledger-maturation.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/ledger-maturation.service.ts) (`LedgerMaturationService`):
   - Wrapped `matureSingleEarning` in interactive `prisma.$transaction(..., { maxWait: 10000, timeout: 20000 })`.
   - Enforced `L1 partners FOR UPDATE -> L3 partner_earnings FOR UPDATE` lock order, post-lock `status === 'pending'` re-check (preventing resurrection of `'reversed'` earnings), locked active-reversal check (`status <> 'clawback_voided'`), and guarded `updateMany WHERE status = 'pending'` transition.
3. [refund-reversal.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/refund-reversal.service.ts) (`RefundReversalService`):
   - Removed fake `crypto.randomUUID()` `dummyEarningId` FK violation when `!earning`; propagated genuine DB errors; removed silent skips on `'reserved'` and `'paid'` earnings.
   - Implemented Scenarios **A–G** under monotonic `L1 -> L2 -> L3 -> L4a -> L4b -> L5` locking (`partners -> partner_payouts -> partner_earnings -> partner_commission_reversals -> partner_payout_clawback_allocations -> append-only events/audit logs`).
   - Added `handleProcessingPayoutOutcome` handling Scenario E `processing -> completed` (`'clawback_settled'` strictly on settled prior allocations while preserving Scenario E liability) and `processing -> failed` (`'clawback_voided'` on provisional reversal, `'reserved' -> 'reversed'` on E1, `'payout_released'` on siblings, and `'reserved' -> 'released'` on prior clawback allocations) with `<= 64` char `deriveBoundedKey` keys.

---

## 11. Concurrency & Scenario A–G Test Evidence

| Verification Check | Test Type | Result | Observed Evidence |
|---|---|---|---|
| `0077` DDL, triggers, composite FKs, status-timestamp CHECKs & snapshot locks | Live Staging PostgreSQL Isolated `BEGIN; ... ROLLBACK;` | **`PASSED`** | All `10` rollback invariant assertions + `cross_partner_profile_fk` (`23503: fk_partner_payouts_profile_partner`) + `SET LOCAL ROLE authenticated` RLS checks (`0` rows visible) passed; `0` permanent test rows committed. |
| `PaymentAttributionService` real DB duplicate concurrency, precision (`19.99%` = `19990n`), `order_amount_paise` persistence & FK error propagation | Live Staging PostgreSQL E2E & Concurrency (cleaned deterministically) | **`PASSED`** | Concurrent `Promise.allSettled` yielded `1` DB write (`earnedAmountPaise = 19990n`, `order_amount_paise = 118000`) + `1` idempotent `alreadyProcessed: true`; missing payment FK error threw `PaymentAttributionError`; `!earning` refund returned `earningId = null` without FK failure. |
| `LedgerMaturationService` vs `RefundReversalService` concurrent race, duplicate refund idempotency & no reversed resurrection | Live Staging PostgreSQL Concurrent Race (cleaned deterministically) | **`PASSED`** | Concurrent maturation + full refund converged deterministically to `status = 'reversed'`; subsequent `matureSingleEarning` returned `matured: false`; duplicate refund returned `already_reversed`; post-cleanup baseline verified (`partners = 1, partner_earnings = 0, users = 65`). |
| `npx tsc --noEmit -p tsconfig.json` | TypeScript Compiler (`backend`) | **`PASSED`** | Exited `0`. |
| `npx tsx src/tests/partner-phase-1-schema-foundation.test.ts` | Static/Mocked Unit Suite (DB suite skipped offline in sandbox) | **`PASSED` (`41/41`)** | Schema + Prisma field assertions passed (`Suite 3` noticed offline sandbox DNS). |
| `npx tsx src/tests/payment-attribution-commission-phase14.test.ts` | Hermetic Mocked Unit Suite | **`PASSED` (`15/15`)** | Scenarios A–H, GST/paise BigInt precision, approval gate, idempotency passed. |
| `npx tsx src/tests/financial-maturation-refund-phase15.test.ts` | Hermetic Mocked Unit Suite | **`PASSED` (`20/20`)** | Suite 1 maturation + Suite 2 refunds *(Test 2.2 updated cleanly to assert `earningId === null` & `0` orphan reversals when `!earning`)* + Outbox/Admin/MathGuard passed. |
| `npx tsx src/tests/financial-reconciliation-integrity-phase16.test.ts` | Hermetic Mocked Unit Suite | **`PASSED` (`24/24`)** | Reconciliation event reconstruction, discrepancy codes & MathGuard passed. |
| `npx tsx src/tests/partner-payout-foundation-p2c2b.test.ts` | Hermetic Mocked P2C.2B Unit Suite | **`PASSED` (`8/8`)** | Exact decimal parsing (`19.99%`), `!earning` safety, Scenarios C/D auto-reject, Scenario E `processing -> completed` & `processing -> failed` (`clawback_voided` + allocation `released` + net `40000n`), Scenarios F/G, and non-resurrection passed. |
| Unrelated Monorepo Test Suites | — | **`NOT RUN`** | Explicitly out of P2C.2B scope. |

---

## 12. Git Change Summary

- **Created in P2C.2B:**
  - [0077_partner_payout_readiness_and_locking.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0077_partner_payout_readiness_and_locking.sql)
  - [partner-payout-foundation-p2c2b.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/partner-payout-foundation-p2c2b.test.ts)
  - [PHASE_P2C2B_STRUCTURAL_MIGRATION_AND_PRISMA_REPORT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2C2B_STRUCTURAL_MIGRATION_AND_PRISMA_REPORT.md)
- **Modified in P2C.2B:**
  - [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma)
  - [payment-attribution.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payment-attribution.service.ts)
  - [ledger-maturation.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/ledger-maturation.service.ts)
  - [refund-reversal.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/refund-reversal.service.ts)
  - [financial-maturation-refund-phase15.test.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/tests/financial-maturation-refund-phase15.test.ts) *(Test 2.2 updated from dummy-UUID mock expectation to strict `earningId === null` invariant)*
- **Untouched Pre-Existing Artifacts Preserved:** All prior Phase P1–P2C.2A.1 reports and unrelated backend/frontend modules preserved without destructive Git operations.

---

## 13. Remaining Risks & Limitations

1. **No Live Payout API or UI Implemented:** By strict P2C.2B scope boundary, Partner payout creation, Admin review/settlement endpoints, KYC encryption key management (`PAYOUT_PII_ENCRYPTION_KEY`, `PAYOUT_PII_HMAC_KEY`), RazorpayX adapter/webhooks, and PDF remittance receipts are **not** built yet.
2. **Service-Level Scenarios C–G Database Path Verification:** Scenarios C–G inside `RefundReversalService` and `handleProcessingPayoutOutcome` were verified via hermetic mocked tests against the service implementation and mirrored against live PostgreSQL triggers/constraints in rollback tests; committed multi-connection live E2E runs on `partner_payouts` / `partner_payout_audit_logs` were intentionally avoided on staging because `0077` append-only/immutability triggers prohibit `DELETE` cleanup on those two tables.
3. **Unreconciled Historical Migrations (`0025`–`0075`):** `run_migrations.js --dry-run` still lists earlier unrecorded migrations; future deployments MUST continue targeting explicit filenames/prefixes (`--target`) unless a separate ledger reconciliation phase handles them.
4. **Prisma Runtime Dependency:** Ensure Prisma client is generated (`npx prisma generate`) in CI/deployment builds so runtime Prisma Client includes `partner_payout_profiles`, `partner_payout_clawback_allocations`, and `partner_payout_audit_logs`.

---

## 14. `BDR-01` to `BDR-10` Unresolved Status

All `10` business policy decisions remain **unapproved and unseeded** (`public.financial_policy_registry = 0`; `PaymentAttributionService` defaults strictly to `approvalStatus: 'unapproved'`):
- **`PENDING_USER_DECISION`:** `BDR-01`, `BDR-04`, `BDR-08`, `BDR-09`
- **`REQUIRES_CA_REVIEW`:** `BDR-02`, `BDR-06`, `BDR-10`
- **`REQUIRES_LEGAL_REVIEW`:** `BDR-03`, `BDR-05`, `BDR-07`

---

## 15. Final Readiness Verdict

### **`READY WITH DOCUMENTED LIMITATIONS`**

Staging database `oeqhtwianluoghquplkl` now has Migration `0077` applied and catalog-verified (`_migrations = 36`), Prisma `schema.prisma` aligned and validated, and `PaymentAttributionService` / `LedgerMaturationService` / `RefundReversalService` remediated under strict `L1 -> L5` monotonic locking with passing unit, concurrency, and rollback DB verification. Live financial policy seeding, PII key provisioning, and Payout API/UI implementation await explicit user review and P2C.3 / next-phase authorization.
