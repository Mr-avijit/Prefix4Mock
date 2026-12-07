# PREFIX4MOCK — FINAL PRODUCTION GO/NO-GO CHECKLIST

**Project:** Prefix4Mock — Partner & Expert Unified Ecosystem  
**Final Verdict:** **`NO-GO — STAGING OR TECHNICAL BLOCKERS REMAIN`** *(Financial/Legal approvals also remain pending)*  
**Handover Rule:** No P21+ phase plans created; all remaining release items are enumerated below by exact responsible authority.

---

## 1. Completed (Verified in Code, Static Checks, Mocked Suites & Read-Only Staging)

- [x] Partner Mode A (Partner-only) & Mode B (Expert + Partner overlay) authentication, suspension fail-closed guard, & Admin sidebar cleanup (`P3`, `P4`, `P13`)
- [x] Payout PII AES-256-GCM + AAD encryption, HMAC blind-index deduplication, key versioning `v1`, secret redaction & KYC DTO field minimization (`P2C.4A.1`, `P2C.4B.1`, `P2C.4B.2D`)
- [x] Two-Actor RBAC capability model (`9` capabilities, `4` roles, self-action / client-spoof rejection, explicit deny override) (`P2C.4B.2B`–`E`, `P7`)
- [x] BigInt-exact Partner earnings ledger, maturation hold gating, refund reversal lock hierarchy (`L1->L5`), and read-only Admin Financial Operations & Billing Reconciliation consoles (`P6`–`P10`)
- [x] Hardened [run_migrations.js](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/scripts/run_migrations.js) (`DIRECT_URL`, PgBouncer pooler refusal, strict TLS + CA validation, `concurrent_index_split` safety, `81/81` SQL plan parser check) (`P15`, `P17`)
- [x] Strict CORS origin allowlist ([cors.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/cors.middleware.ts), [env.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/config/env.ts)) & fail-closed CSRF ([financial-csrf.middleware.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/middleware/financial-csrf.middleware.ts)) (`P17`)
- [x] Financial Operations `getOverview()` duplicate policy fetch removed + parallelized read queries (`-59.4%` warm WAN latency in `P17`, verified live in `P18`)
- [x] Authoring of migrations [0079](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0079_partner_earnings_composite_payout_fk.sql), [0080](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0080_billing_refund_integrity_constraints.sql), [0081](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0081_subscription_and_webhook_integrity.sql) + zero staging conflict pre-checks
- [x] Full unmodified regression baseline: `261/261` (`24` backend suites), `55/55` (`phase8` + `lifecycle`), `47/47` (`11` UI suites), `prisma validate`, `prisma generate`, backend/frontend `tsc --noEmit`, targeted `eslint` (`0` errors)
- [x] Production environment isolation verified (`backend/.env` & `frontend/.env` target staging only; zero production DB/env mutations; `POL-001`..`POL-030` remain locked)

---

## 2. Blocked (Technical Infrastructure / Prerequisite Chain)

- [ ] **APP-01:** Provision disposable PostgreSQL 17 runtime (Docker / Colima / Homebrew / scratch instance) so `run_migrations.js` rollback & `CREATE INDEX CONCURRENTLY` failure recovery can run against live PG 17
- [ ] **APP-02:** Download Supabase CA (`prod-ca-2021.crt`) to resolve `SELF_SIGNED_CERT_IN_CHAIN` under strict `rejectUnauthorized: true`, configure `DIRECT_URL`, `DB_SSL_ROOT_CERT`, and `ALLOWED_ORIGINS`
- [ ] **APP-05 → APP-06 → APP-07:** Execute staging migrations `0079`, `0080`, `0081` sequentially after **APP-01** & **APP-02**
- [ ] **Prisma Parity (`Gate 8`):** Sync composite `partner_earnings` relation in [schema.prisma](file:///Users/apple/Desktop/Prefix4Mock-New/backend/prisma/schema.prisma#L4017) cleanly after `0079` completes
- [ ] **APP-08:** Execute authenticated cross-role Playwright/Chrome UAT across Desktop/Tablet/`390x844` using distinct provisioned staging operators (**blocked on APP-04**)

---

## 3. Awaiting Owner / Finance Approval

- [ ] Explicit owner sign-off for **APP-01** through **APP-10** (infrastructure setup, `.env`/CA wiring, `audit_logs` annotation for synthetic 2026-11-19 payments/refunds, RBAC & 3 operator accounts, `0079`–`0081`, authenticated UAT, live Razorpay Test Mode, isolated expiry cron)
- [ ] **BDR-01:** Confirm Partner earnings ledger isolation from `user_wallets` (`POL-019`, `POL-025`)
- [ ] **BDR-04:** Approve minimum payout threshold (`₹1,000` draft, `POL-016`) and payout frequency (`POL-017`, `POL-018`)
- [ ] **BDR-08:** Approve whole-earning (`1:1`) vs arbitrary partial payout withdrawal (`POL-016`)
- [ ] **BDR-09:** Approve v1 manual NEFT/IMPS/UPI settlement vs automated RazorpayX integration
- [ ] **POL-003, POL-004, POL-005, POL-007, POL-008, POL-009, POL-016, POL-017, POL-018, POL-019, POL-020, POL-022, POL-024, POL-026, POL-027, POL-028, POL-029:** Business / Finance / SysAdmin policy sign-offs in `financial_policy_registry`

---

## 4. Awaiting CA (Chartered Accountant / Tax) Approval

- [ ] **BDR-02 / POL-001, POL-002:** Confirm Net Revenue ex-18% GST commission base vs gross amount and statutory invoice GST treatment
- [ ] **BDR-06 / POL-023:** Confirm applicable Sec. 194H TDS rate (current `2%` vs draft `5%` copy), annual FY threshold (`₹15k`/`₹20k`), Sec. 206AA missing-PAN `20%` rate, and Form 26Q compliance workflow
- [ ] **BDR-10:** Confirm Remittance Advice vs Partner Tax Invoice / GST RCM obligations for GST-registered and unregistered Partners
- [ ] **POL-012 / POL-021 / POL-025:** Confirm partial-refund commission tax reversal rules & PAN mandatory statutory gating

---

## 5. Awaiting Legal Approval

- [ ] **BDR-03 / POL-010:** Approve Partner earning maturation / refund cooling-off hold period (`14` days draft)
- [ ] **BDR-05 / POL-013, POL-030:** Approve contractual Partner Terms covering full-refund clawbacks, chargeback deductions, dispute locks, and negative/carry-forward recovery offsets
- [ ] **BDR-07 / POL-021:** Approve mandatory KYC (PAN + bank verification) onboarding/payout gate & data retention terms
- [ ] **POL-006, POL-014, POL-015:** Approve multi-promotion attribution terms, Partner suspension forfeiture rules, and Partner termination terms

---

## 6. Not Verified

- [ ] Real PostgreSQL 17 migration runner rollback, `CREATE INDEX CONCURRENTLY`, and `INVALID` index recovery behavior (`APP-01`)
- [ ] Live Supabase CA-verified `verify-full` certificate handshake (`APP-02`)
- [ ] Post-`0079` Prisma composite relation parity & live PG catalog validation (`APP-05`–`APP-07`)
- [ ] Live staging Two-Actor separation with 3 real provisioned operators (`APP-04`)
- [ ] Live authenticated Chrome browser journeys (`APP-08`), live Razorpay Test Mode cloud webhooks (`APP-09`), and live isolated subscription expiry cron (`APP-10`)
- [ ] Supabase PITR restore checkpoint drill & disaster recovery SLA verification
- [ ] Production secrets provisioning, production CORS origins, and production monitoring/alerting hooks

---

## 7. Not Applicable (Out of Scope for P20 / Staging Closeout)

- Creating P21+ phase expansion documents
- Production database migrations or production RBAC seeding
- Live real-money Partner payout disbursements or settlement provider activation (`POL-001`–`POL-030` remain locked)
- Fabricating historical invoices, GST filings, or payment captures for the `5` synthetic 2026-11-19 `payments` rows
