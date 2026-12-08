# PREFIX4MOCK — P21.4 POSTGRESQL 17 MIGRATION RECOVERY & STAGING READINESS REPORT

**Phase:** P21 — Production Release Blocker Resolution & Final UAT  
**Target Staging Project:** `oeqhtwianluoghquplkl`  
**Overall P21.4 Status:**  
- **Offline Runner, Prisma Schema & Migration SQL Validation:** `PASS`  
- **Live PostgreSQL 17 Container Execution / Rollback / Staging Dry-Run Connectivity:** `BLOCKED`

---

## 1. Host & Infrastructure Tooling Assessment

Local host inspection confirmed the following binaries are unavailable on this workstation:

- `docker`: `not found`
- `psql`: `not found`
- `postgres`: `not found`
- `colima`: `not found`
- `brew`: `not found`

**Impact:** Spinning up a disposable PostgreSQL 17 instance to execute migrations `0001`–`0081` sequentially, test `CREATE INDEX CONCURRENTLY` non-transactional execution, measure lock times, validate rollback scripts, and diff live PostgreSQL catalog parity against `prisma/schema.prisma` is **BLOCKED**.

---

## 2. Live Staging Read-Only Audit (`run_migrations.js --dry-run`)

Executing `node supabase/scripts/run_migrations.js --dry-run` produced the following direct observations:

1. **Sandboxed execution (`BypassSandbox: false`):**
   - `0. Connection Target: source=DATABASE_URL, host=db.oeqhtwianluoghquplkl.supabase.co:5432, tls=strict-verify, explicitCa=false`
   - `Migration runner error: getaddrinfo ENOTFOUND db.oeqhtwianluoghquplkl.supabase.co` (network isolated).
2. **Network-permitted execution (`BypassSandbox: true`, strictly read-only `--dry-run`):**
   - `0. Connection Target: source=DATABASE_URL, host=db.oeqhtwianluoghquplkl.supabase.co:5432, tls=strict-verify, explicitCa=false`
   - `Migration runner error: self-signed certificate in certificate chain`

**Root Cause:** `backend/.env` has `DATABASE_URL` with `sslmode=unset`, omits `DIRECT_URL`, and omits `DB_SSL_ROOT_CERT`. Per P17 hardening, [run_migrations.js](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/scripts/run_migrations.js) refuses `rejectUnauthorized: false` fail-open connections, causing strict TLS verification to fail closed until Supabase's CA root certificate (`DB_SSL_ROOT_CERT`) and non-pooled `DIRECT_URL` are explicitly configured (`APP-06`).

---

## 3. Verified Offline Hardening & Migration File Inspection (`PASS`)

All offline migration checks passed after final code edits in P21:

- **Prisma Schema Validation (`cd backend && npx prisma validate`):** `PASS` (`The schema at prisma/schema.prisma is valid`).
- **Migration Readiness & SQL Parsing (`staging-remediation-migration-readiness-p15.test.ts`):** `9/9 PASS` — verifies:
  - [0079_partner_earnings_composite_payout_fk.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0079_partner_earnings_composite_payout_fk.sql): Composite FK, `RESTRICT` delete rule, `NOT VALID` -> `VALIDATE CONSTRAINT`, `atomic_transaction` mode.
  - [0080_billing_refund_integrity_constraints.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0080_billing_refund_integrity_constraints.sql): Transactional CHECK constraints + concurrent unique invoice index.
  - [0081_subscription_and_webhook_integrity.sql](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0081_subscription_and_webhook_integrity.sql): Webhook CHECK constraint + 2 concurrent partial indexes.
  - Runner refuses silent `CONCURRENTLY` bypass and out-of-order DDL execution.
- **Runner Security & TLS Hardening (`staging-remediation-hardening-p17.test.ts`):** `5/5 PASS` — verifies `DIRECT_URL` preference, PgBouncer pooler URL rejection, and strict TLS fail-closed rejection on bad CA or remote `sslmode=disable`.

---

## 4. Blocking Gates Before Staging Migration Execution

Migrations `0079`, `0080`, and `0081` remain **unapplied** on staging `oeqhtwianluoghquplkl` (strict zero-mutation compliance maintained). Execution requires:

1. **`APP-06` Infrastructure Remediation:** Configure non-pooled `DIRECT_URL` and Supabase root CA `DB_SSL_ROOT_CERT` so `run_migrations.js --dry-run` passes TLS strict verification and inspects the live `schema_migrations` ledger (`0077`/`0078`).
2. **PostgreSQL 17 CI / Staging Dry-Run:** Run full `0001–0081` replay + rollback + `pg_dump` schema parity check in a PostgreSQL 17 runner/CI container.
3. **`APP-07` & `APP-08` Owner Approvals:** Reconcile legacy invoice/refund findings (`APP-01`..`APP-03`) first (since `0080` integrity constraints depend on clean billing/refund state), verify PITR/backup availability (`APP-05`), and authorize sequential staging migration execution.
