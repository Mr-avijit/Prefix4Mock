# PREFIX4MOCK — MIGRATION AND GOVERNANCE READINESS

**Audit Date:** 2026-12-07

---

## 1. Migration Scripts (`0079`, `0080`, `0081`) & Runner Verification

| Artifact | Inspection Finding | Readiness Status |
|---|---|---|
| [0079_partner_earnings_composite_payout_fk.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0079_partner_earnings_composite_payout_fk.sql) | Atomic transaction (`BEGIN..COMMIT`). Pre-flight mismatch guard raises `integrity_constraint_violation` on cross-partner rows; swaps `partner_earnings_payout_id_fkey` for `fk_partner_earnings_payout_partner` (`(payout_id, partner_id) -> partner_payouts(id, partner_id)`, `ON DELETE RESTRICT`, `NOT VALID` -> `VALIDATE CONSTRAINT`). Schema currently holds `0078` (`uq_partner_payouts_id_partner` prerequisite). | **PASS (Authored / SQL Checked)**; **NOT EXECUTED (Staging)** |
| [0080_billing_refund_integrity_constraints.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0080_billing_refund_integrity_constraints.sql) | Annotated `@migration-mode: concurrent_index_split`. Phase A adds & validates `chk_billing_invoices_non_negative`, `chk_billing_invoices_id_not_empty`, `chk_payment_refunds_positive_amount` (`NOT VALID` -> `VALIDATE CONSTRAINT`); Phase B creates `CONCURRENTLY` unique normalized index `uq_billing_invoices_invoice_id_norm` outside TX. | **PASS (Authored / SQL Checked)**; **NOT EXECUTED (Staging)** |
| [0081_subscription_and_webhook_integrity.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0081_subscription_and_webhook_integrity.sql) | Annotated `@migration-mode: concurrent_index_split`. Adds/validates `chk_webhook_jobs_status`, then creates `uq_user_subscriptions_single_active` (`WHERE status = 'active'`) and `idx_payments_unsettled_created` concurrently outside TX. | **PASS (Authored / SQL Checked)**; **NOT EXECUTED (Staging)** |
| [supabase/scripts/run_migrations.js](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/scripts/run_migrations.js) | `resolveMigrationConnectionConfig` prefers `DIRECT_URL`, rejects PgBouncer pooler endpoints, and enforces strict TLS without `rejectUnauthorized: false`. `--dry-run` verified cleanly against `.env` (`source=DATABASE_URL, host=db.oeqhtwianluoghquplkl.supabase.co:5432, tls=strict-verify, explicitCa=false`). | **PASS (`P15` 9/9, `P17` 5/5)**; **BLOCKED (`APP-01`, `APP-02`)** |
| Prisma Schema Parity ([schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma)) | `npx prisma validate` exits `0` against `0078`. Post-`0079` composite relation sync in `schema.prisma` remains **`NOT VERIFIED`** until `0079` runs. | **PASS (Pre-0079)** / **NOT VERIFIED (Post-0079)** |
| Local PostgreSQL 17 Migration Rollback Drill (`APP-01`) | Host check confirmed `docker`, `psql`, `postgres`, `colima`, `brew` are all **not installed** (`not found`). | **NOT VERIFIED (No local PG 17 runtime)** |

### Staging Migration Prerequisites (`APP-01` -> `APP-02` -> `APP-05..07`)
1. Provision disposable PostgreSQL 17 runtime (`APP-01`) and execute `run_migrations.js` rollback + `CONCURRENTLY` recovery test.
2. Provision `DIRECT_URL` + Supabase Root CA (`DB_SSL_ROOT_CERT=prod-ca-2021.crt`) + `sslmode=verify-full` + explicit `ALLOWED_ORIGINS` (`APP-02`).
3. Take fresh Supabase staging snapshot/PITR checkpoint and apply `0079`, `0080`, `0081` sequentially (`APP-05..07`), then sync `schema.prisma`.

---

## 2. Financial Governance & Historical Admin Wallet Disposition

| Register | Status | Details |
|---|---|---|
| **`POL-001` through `POL-030`** | **UNAPPROVED (`pending_review`, 0/30)** | Verified in code (`financial-policy-governance.service.ts`) and `P20_FINAL_PROJECT_CLOSEOUT_REPORT.md` (`0` rows in `financial_policy_registry`). Real-money payouts remain locked. |
| **`BDR-01` through `BDR-10`** | **UNAPPROVED (0/10)** | Pending Owner/Finance (`BDR-01, 04, 08, 09`), CA/Tax (`BDR-02, 06, 10`, incl. Sec. 194H `2%` vs draft `5%` rate & GST treatment), and Legal (`BDR-03, 05, 07`, hold window, clawbacks, PAN/KYC). |
| **`APP-01` through `APP-10`** | **UNAPPROVED (0/10)** | Zero owner authorizations granted (`0` staging RBAC/operator provisioning for 3 distinct actors — staging has `admin_profiles = 1` super_admin). |
| **Historical Admin Wallets (Staging Read-Only)** | **PRESERVED UNTOUCHED** | Row `125b84c3-2696-47fe-bad6-7edc61bb9b5e` (`super_admin`, `100` paise / `₹1.00`, 2 historical `2026-11-30` txns) and `a32d6d00-e4ab-40bd-b863-95be2208d6cb` (`admin`, `0` paise) are intact, excluded from `AdminWalletView` & `WalletService.adminListWallets`, and locked from mutation by `WalletService`. Requires formal owner/Finance accounting memo before archival or adjustment. |
