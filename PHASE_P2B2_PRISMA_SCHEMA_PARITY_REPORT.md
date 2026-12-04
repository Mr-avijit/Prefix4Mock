# PHASE P2B.2 — PRISMA SCHEMA PARITY ALIGNMENT REPORT
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Target Workspace File:** `backend/prisma/schema.prisma`  
**Authoritative Reference Schema:** Staging Supabase PostgreSQL `oeqhtwianluoghquplkl` (`pg_catalog` & `information_schema` verified in P2A)  
**Final Verdict:** `PASSED` (`npx prisma validate`, `npx prisma generate` v6.19.3, `npx tsc --noEmit`, and programmatic 19-model index parity check all passed cleanly)

---

## 1. Executive Verification Summary

| Verification Item | Status | Observed Result |
|---|---|---|
| **Prisma CLI & Client Versions** | `PASSED` | `prisma: 6.19.3`, `@prisma/client: 6.19.3` (no package upgrades; lockfile untouched). |
| **Ordinary Indexes Aligned (`11` added)** | `PASSED` | Added all `11` missing PostgreSQL B-tree indexes across Partner, Wallet, and Financial Policy models with exact columns, sort orders, and `map` names. |
| **Partial Index Protection (`7` DB-managed)** | `PASSED` | Removed `5` pre-existing unconditional `@@index` declarations on `referral_codes` (incl. non-existent `idx_referral_codes_code`), `referral_attributions`, and `attribution_outbox`; documented all `7` PostgreSQL partial indexes with exact `WHERE` predicates and authoritative SQL migrations. |
| **Constraint-Name Alignment** | `PASSED` | Aligned `financial_policy_registry.policy_key` from `uq_financial_policy_key` to `financial_policy_registry_policy_key_key` to match PostgreSQL without altering the database. |
| **Foreign-Key Delete Behavior** | `PASSED` | Explicitly declared `onDelete: Restrict` on financial core relations and `onDelete: SetNull` on `billing_invoices` optional `payments`/`user_subscriptions` relations to match PostgreSQL `confdeltype`. |
| **`npx prisma validate`** | `PASSED` | `The schema at prisma/schema.prisma is valid 🚀` (exit code `0`). |
| **`npx prisma generate`** | `PASSED` | `✔ Generated Prisma Client (v6.19.3) to ./node_modules/@prisma/client in 1.83s` (exit code `0`). |
| **`npx tsc --noEmit` (Backend)** | `PASSED` | Zero TypeScript compilation errors (exit code `0`). |
| **Automated 19-Model Index Parity Check** | `PASSED` | `ALL_INDEX_PARITY_CLEAN: true` (`0` missing ordinary indexes, `0` extra indexes, `0` partial indexes substituted). |
| **Database Mutations / Push / Migrate** | `NOT RUN` | Strictly prohibited; staging PostgreSQL schema & rows are 100% untouched. |

---

## 2. Environment & Prisma Tooling Versions

Executed via `npx prisma --version` from `backend/`:
- `prisma`: `6.19.3`
- `@prisma/client`: `6.19.3`
- `TypeScript`: `5.9.3`
- `Preview Features`: `multiSchema`
- `PSL`: `@prisma/prisma-schema-wasm 7.1.1-3.c2990dca591cba766e3b7ef5d9e8a84796e47ab7`

---

## 3. Exact Models Inspected (`19` Models)

1. `partners`
2. `partner_coupons`
3. `partner_payouts`
4. `partner_earnings`
5. `referral_codes`
6. `referral_visits`
7. `referral_attributions`
8. `partner_payment_attributions`
9. `partner_earning_events`
10. `partner_commission_reversals`
11. `attribution_outbox`
12. `user_wallets`
13. `wallet_transactions`
14. `wallet_audit_logs`
15. `billing_invoices`
16. `financial_policy_registry`
17. `financial_policy_versions`
18. `financial_policy_governance_events`
19. `financial_policy_version_endorsements`

---

## 4. Before-and-After Index & Constraint Alignment Mapping

### 4.1 Ordinary Indexes Added (`11` Missing Indexes Aligned)

| Model | Index Name (`map`) | Indexed Columns & Order | PostgreSQL Catalog Match |
|---|---|---|---|
| `partners` | `idx_partners_code` | `[partner_code]` | `CREATE INDEX idx_partners_code ON public.partners USING btree (partner_code)` |
| `partners` | `idx_partners_created` | `[created_at(sort: Desc)]` | `CREATE INDEX idx_partners_created ON public.partners USING btree (created_at DESC)` |
| `partner_coupons` | `idx_partner_coupons_coupon` | `[coupon_id]` | `CREATE INDEX idx_partner_coupons_coupon ON public.partner_coupons USING btree (coupon_id)` |
| `partner_payouts` | `idx_partner_payouts_idempotency` | `[idempotency_key]` | `CREATE INDEX idx_partner_payouts_idempotency ON public.partner_payouts USING btree (idempotency_key)` |
| `partner_earnings` | `idx_partner_earnings_created` | `[created_at(sort: Desc)]` | `CREATE INDEX idx_partner_earnings_created ON public.partner_earnings USING btree (created_at DESC)` |
| `wallet_transactions` | `idx_wallet_tx_status` | `[status]` | `CREATE INDEX idx_wallet_tx_status ON public.wallet_transactions USING btree (status)` |
| `wallet_transactions` | `idx_wallet_tx_type` | `[transaction_type]` | `CREATE INDEX idx_wallet_tx_type ON public.wallet_transactions USING btree (transaction_type)` |
| `wallet_audit_logs` | `idx_wallet_audit_actor` | `[actor_id]` | `CREATE INDEX idx_wallet_audit_actor ON public.wallet_audit_logs USING btree (actor_id)` |
| `financial_policy_versions` | `idx_policy_ver_hash` | `[version_hash]` | `CREATE INDEX idx_policy_ver_hash ON public.financial_policy_versions USING btree (version_hash)` |
| `financial_policy_version_endorsements` | `idx_endorsement_valid` | `[is_valid]` | `CREATE INDEX idx_endorsement_valid ON public.financial_policy_version_endorsements USING btree (is_valid)` |
| `financial_policy_version_endorsements` | `idx_endorsement_ver_hash` | `[policy_version_hash]` | `CREATE INDEX idx_endorsement_ver_hash ON public.financial_policy_version_endorsements USING btree (policy_version_hash)` |

### 4.2 Partial Indexes Preserved & Documented (`7` Database-Managed Partial Indexes)

Prisma `6.19.3` PSL cannot natively express PostgreSQL partial index `WHERE` clauses inside `@@index`. No unconditional `@@index` substitutes remain in any of these models; five pre-existing unconditional substitutes (including non-existent `idx_referral_codes_code`) were removed and replaced with model documentation comments citing exact SQL definitions and authoritative migrations:

| Model | Partial Index Name | Authoritative SQL Predicate (`pg_indexes`) | Before in `schema.prisma` | After in `schema.prisma` |
|---|---|---|---|---|
| `partner_earnings` | `idx_partner_earnings_available_at` | `WHERE ((status)::text = 'pending'::text)` (`0063`) | Omitted | Documented comment only |
| `referral_codes` | `idx_referral_codes_code_active` | `WHERE ((status)::text = 'active'::text)` (`0065`) | Wrong unconditional `@@index([code], map: "idx_referral_codes_code")` | Removed unconditional `@@index`; documented comment |
| `referral_codes` | `idx_referral_codes_partner_id` | `WHERE (partner_id IS NOT NULL)` (`0065`) | Unconditional `@@index([partner_id], map: ...)` | Removed unconditional `@@index`; documented comment |
| `referral_codes` | `idx_referral_codes_owner_user` | `WHERE (owner_user_id IS NOT NULL)` (`0065`) | Unconditional `@@index([owner_user_id], map: ...)` | Removed unconditional `@@index`; documented comment |
| `referral_attributions` | `idx_referral_attributions_partner` | `WHERE (partner_id IS NOT NULL)` (`0065`) | Unconditional `@@index([partner_id], map: ...)` | Removed unconditional `@@index`; documented comment |
| `attribution_outbox` | `idx_attribution_outbox_status_pending` | `WHERE ((status)::text = ANY ((ARRAY['pending'::character varying, 'failed'::character varying])::text[]))` (`0066`) | Unconditional `@@index([status, created_at], map: ...)` | Removed unconditional `@@index`; documented comment |
| `user_wallets` | `idx_user_wallets_frozen` | `WHERE (is_frozen = true)` (`0055`) | Omitted | Documented comment only |

### 4.3 Constraint-Name Alignment

- **`financial_policy_registry.policy_key`:**
  - **Before:** `@unique(map: "uq_financial_policy_key")` (mismatched PostgreSQL)
  - **PostgreSQL Staging Catalog (`pg_constraint`):** `financial_policy_registry_policy_key_key UNIQUE (policy_key)`
  - **After:** `@unique(map: "financial_policy_registry_policy_key_key")` (`PASSED`)

---

## 5. Foreign-Key Representation Findings (`onDelete` / `onUpdate`)

Inspected live `pg_constraint` `confdeltype` / `confupdtype` across all `44` foreign keys on the `19` models (`upd_code = 'a'` `NO ACTION` on all):

- **Explicitly Aligned to PostgreSQL:**
  - `billing_invoices`: added `onDelete: SetNull` on optional `payments` and `user_subscriptions` relations to match DB `ON DELETE SET NULL`.
  - Financial & attribution immutable relations (`partners.users`, `partner_coupons.{partners,coupons}`, `partner_payouts.partners`, `partner_earnings.{partners,payments,buyer}`, `referral_attributions.{referred_user,referral_codes}`, `partner_payment_attributions.{payments,user}`, `partner_earning_events.{partner_earnings,partner}`, `partner_commission_reversals.{partner_earnings,payments,partners}`): explicitly added `onDelete: Restrict` to match PostgreSQL `ON DELETE RESTRICT`.
- **Remaining Foreign Keys Verified Already Aligned:** All `ON DELETE CASCADE` (`referral_codes`, `referral_visits`, `attribution_outbox`, `user_wallets`, `wallet_transactions`, `wallet_audit_logs`, `financial_policy_versions`, `financial_policy_governance_events`, `financial_policy_version_endorsements`) and `ON DELETE SET NULL` (`created_by`, `assigned_by`, `processed_by`, `payout_id`, `actor_id`, `refund_id`, etc.) declarations already matched live `confdeltype`.

---

## 6. Files Modified & Validation Check Results

### Files Modified (`1` tracked file)
- [backend/prisma/schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma) (`+42` / `-24` lines via `git diff --stat`; zero package/lockfile/source/frontend edits).
- Report created: [PHASE_P2B2_PRISMA_SCHEMA_PARITY_REPORT.md](file:///Users/apple/Desktop/Prefix4Mock-New/PHASE_P2B2_PRISMA_SCHEMA_PARITY_REPORT.md).
- Generated gitignored artifact: `backend/node_modules/@prisma/client` regenerated cleanly (`v6.19.3`).

### Commands Executed & Results
1. `cd backend && npx prisma validate` → **`PASSED`** (`The schema at prisma/schema.prisma is valid 🚀`).
2. `cd backend && npx prisma generate` → **`PASSED`** (`✔ Generated Prisma Client (v6.19.3) in 1.83s`).
3. `cd backend && npx tsc --noEmit` → **`PASSED`** (exit code `0`, zero TypeScript errors).
4. `node .../scratch/p2b2_verify_parity.js` → **`PASSED`** (`ALL_INDEX_PARITY_CLEAN: true` across all `19` models against `pg_indexes` staging evidence).
5. Database push / migrate / DML/DDL / unrelated test suites → **`NOT RUN`** (per P2B.2 scope).

---

## 7. Remaining Prisma / PostgreSQL Representation Limitations

Standard Prisma `6.19.3` PSL limitations remain governed exclusively by Supabase SQL migrations:
1. **Partial index `WHERE` predicates** (`7` indexes listed in Section 4.2) cannot be declared in `@@index` and must remain documented SQL-managed indexes.
2. **PostgreSQL `CHECK` constraints** (`39+` checks across partner, referral, wallet, and financial policy tables) are enforced at DB level and omitted by Prisma schema syntax.
3. **Row Level Security (`rowsecurity = true`) and `pg_policies`** (`31` policies across inspected tables) are DB-enforced and invisible to `schema.prisma`.
4. **Operational Rule Preserved:** Because of limitations 1–3, never execute `prisma db push` or `prisma migrate dev` against Supabase; continue managing all schema changes via forward SQL migrations and updating `schema.prisma` manually + `npx prisma generate`.

---

### Stop Condition Notice
Phase P2B.2 is complete and verified. Execution stops here pending explicit user review and authorization before starting payout schema hardening, financial policy seeding, wallet locking, or Partner dashboard implementation.
