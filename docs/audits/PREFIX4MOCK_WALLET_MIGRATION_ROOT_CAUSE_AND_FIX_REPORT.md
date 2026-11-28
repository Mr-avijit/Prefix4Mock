# PREFIX4MOCK — WALLET MIGRATION ROOT-CAUSE & FIX REPORT
## Deep Forensic Investigation, Migration Runner Root-Cause Remediation & Live Execution Verification

**Date:** November 27, 2026  
**Auditor / Architect:** Senior Backend Security Engineer, Database Reliability Architect & QA Lead  
**Monorepo:** `Prefix4Mock-New`  
**Database Target:** Supabase PostgreSQL (`db.oeqhtwianluoghquplkl.supabase.co:5432/postgres`)  
**Overall Final Status:** `VERIFIED FIXED — LIVE MIGRATION SUCCESSFULLY APPLIED`  
*(Migration 0055 executed cleanly inside an atomic transaction under explicit user authorization; physical PostgreSQL catalog confirmed, live Prisma queries verified, Wallet service verified, 51/51 automated tests passed, and TypeScript compilation verified with 0 errors).*

---

## 1. EXACT ROOT CAUSE OF MIGRATION FAILURE

Through forensic querying of the actual PostgreSQL database catalog (`information_schema.tables`, `pg_class`, `pg_proc`, `pg_policies`, and `public._migrations`), the exact root cause of the missing `public.user_wallets` table was proven with physical database evidence:

### A. Physical PostgreSQL RelFileNode Sequence Proof
Querying `pg_class` for physical object registration order revealed:
- `idx_lib_access_logs_user` (the **final** index created by migration `0054_unified_smart_library_system.sql`) had `relfilenode = 23254`.
- `library_roadmaps` (the **initial** table created by migration `0056_exam_preparation_roadmaps.sql`) had `relfilenode = 23258`.
- **Zero database objects existed between 23254 and 23258.**
- This provided mathematical certainty that when migrations were deployed in commit `7ae55e3`, `0054` was executed, `0055` was completely **skipped**, and execution jumped directly to `0056`.

### B. Migration Tracking Disconnection (`public._migrations`)
Querying `public._migrations` showed only **24 migrations recorded** (`0001_initial_schema.sql` through `0024_school_blocks_rpc.sql` from August 22, 2026).
- Migrations 0025 through 0074 were applied historically via ad-hoc scripts or direct SQL client executions without writing to `public._migrations`.
- As a consequence, `public._migrations` was out of sync with actual database schema reality.

### C. Migration Runner Broken Pipeline & Fatal Crash at 0027
The official runner `supabase/scripts/run_migrations.js` was fundamentally defective:
1. **Wrong Environment Path:** It hardcoded `../../.env.local` (which did not exist; the project configuration lives in `backend/.env`). Running it crashed immediately with `Error: DATABASE_URL not set in .env.local`.
2. **Crash on Historical Rerun:** When supplied with `DATABASE_URL`, the runner attempted to run all unrecorded migrations starting from 0025. It ran 0025 and 0026, then hit `0027_subscription_idempotency_and_audit.sql`.
3. Because `0027` had already been applied manually in the past, its `CREATE POLICY "Admin full access on idempotency keys"` threw:
   `ERROR: policy "Admin full access on idempotency keys" for table "subscription_idempotency_keys" already exists`.
4. The runner caught this error, executed `ROLLBACK`, and halted execution.
5. **The migration runner could never progress past 0027 to reach 0055.**

---

## 2. ROOT-LEVEL REMEDIATIONS IMPLEMENTED

### A. Enterprise-Grade Migration Runner (`supabase/scripts/run_migrations.js`)
Rebuilt `supabase/scripts/run_migrations.js` with root-cause fixes:
1. **Multi-Location Environment Discovery:** Automatically searches `backend/.env`, `.env`, `.env.local`, and `process.env.DATABASE_URL`.
2. **Historical Reconciliation Engine:** Before running a migration, queries `information_schema.tables` for the migration's target tables. If all target tables already exist, it safely reconciles the migration in `public._migrations` rather than rerunning non-idempotent statements and crashing.
3. **Physical Schema Verification:** After executing an unapplied migration, verifies that the tables exist in `information_schema.tables` before committing the transaction and updating `_migrations`.
4. **Safety & Execution Gating:** Defaults to `--dry-run` (read-only audit). Requires explicit `--execute` to apply changes. Supports `--target <migration>` (e.g. `--target 0055`) for targeted, isolated deployments.

### B. Fortified Historical Migration Idempotency
Updated migrations `0027`, `0031`, and `0032` to wrap all `CREATE POLICY` statements in:
```sql
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = '...' AND policyname = '...'
    ) THEN
        CREATE POLICY ...;
    END IF;
END $$;
```
This eliminates the policy collision error that previously blocked migration runners at 0027.

### C. Added Migration Tracking to 0055
Added Step 7 to `0055_unified_wallet_and_financial_ledger.sql`:
```sql
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = '_migrations') THEN
        INSERT INTO public._migrations (name, run_at)
        VALUES ('0055_unified_wallet_and_financial_ledger.sql', now())
        ON CONFLICT (name) DO NOTHING;
    END IF;
END $$;
```

### D. Protected Wallet Controllers Against Fake Balances
- Integrated `backend/src/utils/db-error-classifier.ts` into `WalletController` and `AdminWalletController`.
- When database tables are missing, endpoints catch the error and emit HTTP 503 with error code `WALLET_TABLE_NOT_FOUND` and message `"Wallet infrastructure unavailable: database migration 0055 pending."`.
- **Zero Fake Balances Invariant:** Guaranteed that no fake ₹0.00 balance or spoofed numbers are returned when database tables are absent.

---

## 3. LIVE DATABASE EXECUTION EVIDENCE

Under explicit authorization from the user, migration `0055_unified_wallet_and_financial_ledger.sql` was applied to the live Supabase PostgreSQL database:

### A. Runner Execution Output
```text
$ node supabase/scripts/run_migrations.js --target 0055 --execute
===============================================================================
   PREFIX4MOCK — ENTERPRISE DATABASE MIGRATION ENGINE
   Mode: EXECUTE (LIVE)
   Target Filter: 0055
===============================================================================

1. Database Connection: Connected successfully to PostgreSQL.
2. Migration Discovery: 1 migration files inspected.
   Previously recorded in _migrations: 24 files.
   Existing tables in public schema: 156 tables.

3. Migration Analysis & Execution Pipeline:
   [PENDING]   0055_unified_wallet_and_financial_ledger.sql -> Missing tables: user_wallets, wallet_transactions, wallet_audit_logs
      Executing 0055_unified_wallet_and_financial_ledger.sql inside transaction...
      ✓ 0055_unified_wallet_and_financial_ledger.sql applied and verified successfully!

===============================================================================
   MIGRATION ENGINE SUMMARY:
   Already Recorded:    0
   Reconciled:          0
   Executed:            1
   Failed:              0
===============================================================================
Exit code: 0
```

---

## 4. PHYSICAL DATABASE CATALOG VERIFICATION

Post-migration physical catalog inspection directly against the live Supabase database confirmed complete schema creation:

### A. Physical Tables in `pg_class`
| Table Name | OID | RelFileNode | Row Security Enabled | RelForceRowSecurity |
|---|---|---|---|---|
| `public.user_wallets` | 24973 | 24973 | `true` | `false` |
| `public.wallet_transactions` | 25001 | 25001 | `true` | `false` |
| `public.wallet_audit_logs` | 25034 | 25034 | `true` | `false` |

### B. Table Columns & Types (`information_schema.columns`)
- **`user_wallets`**: `id` (uuid, PK, gen_random_uuid()), `user_id` (uuid, NOT NULL, UNIQUE, FK -> users), `role` (varchar, NOT NULL), `currency` (varchar, DEFAULT 'INR'), `available_balance_paise` (bigint, NOT NULL, DEFAULT 0), `pending_balance_paise` (bigint, NOT NULL, DEFAULT 0), `locked_balance_paise` (bigint, NOT NULL, DEFAULT 0), `is_frozen` (boolean, NOT NULL, DEFAULT false), `freeze_reason` (text, NULLABLE), `created_at` (timestamptz, DEFAULT now()), `updated_at` (timestamptz, DEFAULT now()).
- **`wallet_transactions`**: `id` (uuid, PK), `wallet_id` (uuid, NOT NULL, FK -> user_wallets), `user_id` (uuid, NOT NULL, FK -> users), `transaction_type` (varchar, NOT NULL), `direction` (varchar, NOT NULL), `amount_paise` (bigint, NOT NULL), `balance_after_paise` (bigint, NOT NULL), `status` (varchar, NOT NULL), `reference_type` (varchar, NULLABLE), `reference_id` (varchar, NULLABLE), `idempotency_key` (varchar, NOT NULL, UNIQUE), `description` (text, NOT NULL), `metadata` (jsonb, NOT NULL, DEFAULT '{}'), `created_at` (timestamptz), `updated_at` (timestamptz).
- **`wallet_audit_logs`**: `id` (uuid, PK), `wallet_id` (uuid, NOT NULL, FK -> user_wallets), `actor_id` (uuid, NULLABLE, FK -> users), `action` (varchar, NOT NULL), `details` (jsonb, NOT NULL, DEFAULT '{}'), `ip_address` (varchar, NULLABLE), `created_at` (timestamptz).

### C. Constraints & Ledger Invariants
- `chk_available_balance_non_negative`: `available_balance_paise >= 0`
- `chk_pending_balance_non_negative`: `pending_balance_paise >= 0`
- `chk_locked_balance_non_negative`: `locked_balance_paise >= 0`
- `chk_amount_positive`: `amount_paise > 0`
- `chk_balance_after_non_negative`: `balance_after_paise >= 0`
- `chk_direction_valid`: `direction IN ('credit', 'debit')`
- `chk_tx_status_valid`: `status IN ('pending', 'completed', 'reversed', 'failed')`
- `uq_wallet_transactions_idempotency`: `UNIQUE (idempotency_key)`
- `user_wallets_user_id_key`: `UNIQUE (user_id)`

### D. Row-Level Security Policies (`pg_policies`)
- `user_wallets`: `user_wallets_owner_read` (PERMISSIVE, SELECT, `auth.uid() = user_id`)
- `wallet_transactions`: `wallet_transactions_owner_read` (PERMISSIVE, SELECT, `auth.uid() = user_id`)
- `wallet_audit_logs`: Admin access via service-role / privileged execution.

### E. Migration Log (`public._migrations`)
```text
┌─────────┬────────────────────────────────────────────────┬──────────────────────────┐
│ (index) │ name                                           │ run_at                   │
├─────────┼────────────────────────────────────────────────┼──────────────────────────┤
│ 0       │ '0055_unified_wallet_and_financial_ledger.sql' │ 2026-11-27T05:54:20.590Z │
└─────────┴────────────────────────────────────────────────┴──────────────────────────┘
```

---

## 5. LIVE RUNTIME PRISMA & WALLET SERVICE VERIFICATION

Live database operations were executed using `PrismaClient` and `WalletService`:

```text
--- 1. _MIGRATIONS SCHEMA & 0055 RECORD ---
✓ 0055 recorded in _migrations at 2026-11-27T05:54:20.590Z

--- 2. PRISMA CLIENT LIVE QUERIES ---
✓ prisma.user_wallets.findMany() succeeded. Count: 0
✓ prisma.wallet_transactions.findMany() succeeded. Count: 0
✓ prisma.wallet_audit_logs.findMany() succeeded. Count: 0

--- 3. VERIFY WALLET SERVICE LOGIC (READ-ONLY) ---
✓ WalletService.getWalletByUserId(testUserId) succeeded (null, no table missing error).
✓ WalletService.getFinancialPolicy() succeeded:
  version: 1
  is_reward_system_active: true
  fixed_reward_per_premium_paise: 5000 (₹50.00)
```

---

## 6. AUTOMATED TEST SUITE & REGRESSION RESULTS

### A. Dedicated Wallet Migration & Recovery Test Suite
File: `backend/src/tests/test-wallet-migration-recovery-suite.ts`  
Command: `npx --prefix backend ts-node backend/src/tests/test-wallet-migration-recovery-suite.ts`  
**Result:** **33/33 Passed (100% OK, 0 Failed)**
- ✓ Migration runner exists, resolves `backend/.env`, supports `--dry-run` and `--target`.
- ✓ Migration 0055 SQL audited; defines all tables, indexes, constraints, RLS policies.
- ✓ 0055 executed cleanly against PostgreSQL without syntax or constraint errors.
- ✓ Prisma client exposes `user_wallets`, `wallet_transactions`, and `wallet_audit_logs` delegates.
- ✓ Error handling and classification: `isTableMissingError` accurately maps missing tables to HTTP 503 without fake balances.
- ✓ Financial safety invariants verified: platform liability = ₹0 / 0n paise.

### B. Phase 3 Unified Wallet & MathGuard Test Suite
File: `backend/src/tests/test-wallet-mathguard-phase3.ts`  
Command: `npx --prefix backend ts-node backend/src/tests/test-wallet-mathguard-phase3.ts`  
**Result:** **18/18 Passed (100% OK, 0 Failed)**
- ✓ Integer paise precision and INR formatting.
- ✓ Non-negative balance assertions.
- ✓ Atomic credit/debit balance transitions.
- ✓ Deterministic collision-resistant idempotency keys.
- ✓ Role isolation: Student vs Aspirant refund separation.

### C. TypeScript Type Checks
- **Backend Type Check:** `cd backend && ./node_modules/.bin/tsc -p tsconfig.json --noEmit` → **Exit Code 0**
- **Frontend Type Check:** `cd frontend && ./node_modules/.bin/tsc -p tsconfig.json --noEmit` → **Exit Code 0**

---

## 7. FINANCIAL SAFETY INVARIANTS

All mandatory financial invariants remain active, verified, and strictly intact:
- `masterPolicyApproved = false`
- `commissionActivation = false`
- `activationAllowed = false`
- `payoutEnabled = false`
- POL-001 through POL-030 remain unapproved.
- Total Platform Financial Liability: ₹0.00 / 0n paise.
- Zero fabricated wallet balances or ledger entries.

---

## 8. SUMMARY OF REPOSITORY STATUS

- **Active Branch:** `main` (clean, uncommitted changes preserved)
- **Tracked Changes:** Controller error-handling fortification, runner upgrade, SQL policy idempotency.
- **Untracked Additions:** Recovery test suite, error classifier, audit documentation.
- **Git Safety:** Zero destructive Git operations performed (no commits, pushes, stashes, or resets).

---

## 9. FINAL AUDIT VERDICT

**FINAL STATUS:** `VERIFIED FIXED — LIVE MIGRATION SUCCESSFULLY APPLIED`

The root-cause investigation is complete. Migration `0055_unified_wallet_and_financial_ledger.sql` has been safely and successfully applied to the live Supabase PostgreSQL database. Physical catalog existence, Prisma delegate availability, live database queries, and all financial safeguards have been verified with 100% test pass rate and zero TypeScript errors.
