# PREFIX4MOCK — P22.6 FINANCIAL GOVERNANCE CLOSURE REPORT

**Phase:** P22 — External Dependency Resolution & Production Release Candidate  
**Governance Verdict:** `BLOCKED` (`0/30` Policies Approved, `0/10` Business Decisions Approved, `0/10` Operational Approvals Signed, Real-Money Payouts Disabled)

---

## 1. Non-Negotiable Governance Rules Preserved

- Zero policies or approvals were self-approved or fabricated.
- Zero tax, TDS, GST, clawback, hold-period, KYC, or settlement decisions were inferred.
- Two-Actor RBAC separation and fail-closed `admin_level='admin'` exclusion (`grants NONE`) remain enforced in [payout-rbac.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-rbac.service.ts) and [financial-policy-governance.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/financial-policy-governance.service.ts).
- Historical staging Admin wallet rows (`125b84c3...` ₹1.00 and `a32d6d00...` ₹0.00) remain **untouched** pending formal accounting disposition (`APP-03`).
- Real-money payouts remain **disabled**.

---

## 2. Financial Policies Register (`POL-001` Through `POL-030`)

*All 30 policies remain `pending_review` (`0/30` approved; Approval Timestamp = `None` for all entries).*

| Policy ID | Required Decision (Draft Key / Title) | Responsible Owner(s) | Fin / CA / Legal Dependency | Evidence Required | Current Status | Approval Timestamp | Remaining Blocker |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POL-001` | Commission Base Model (`POL_COMMISSION_BASE_MODEL`) | `finance_reviewer`, `tax_ca_reviewer` | Finance + CA (`chartered_accountant`) | Signed ex-GST Net Revenue vs gross tax basis memo (`BDR-02`) | `pending_review` | `None` | Owner/Finance/CA sign-off |
| `POL-002` | GST Deduction Treatment (`POL_GST_DEDUCTION_TREATMENT`) | `finance_reviewer`, `tax_ca_reviewer` | Finance + CA (`chartered_accountant`) | CA sign-off on deterministic 18% integer GST extraction | `pending_review` | `None` | Depends on `POL-001` + CA memo |
| `POL-003` | Gateway Fee Treatment (`POL_GATEWAY_FEE_TREATMENT`) | `finance_reviewer`, `executive_approver` | Finance + Executive | Signed margin accounting policy (platform vs shared fee) | `pending_review` | `None` | Depends on `POL-001` + Finance approval |
| `POL-004` | Partner Share Source (`POL_PARTNER_SHARE_SOURCE`) | `financial_policy_owner` | Policy Owner | Approval of `partners.share_percentage` precedence | `pending_review` | `None` | Depends on `POL-001` + Owner approval |
| `POL-005` | Historical Rate Snapshot (`POL_HISTORICAL_RATE_SNAPSHOT`) | `finance_reviewer`, `system_administrator` | Finance + SysAdmin | Sign-off on transaction-time immutable share snapshots | `pending_review` | `None` | Depends on `POL-001` + sign-off |
| `POL-006` | Multi-Promotion Attribution (`POL_MULTI_PROMO_ATTRIBUTION`) | `financial_policy_owner`, `legal_reviewer` | Policy Owner + Legal (`legal_counsel`) | Legal/Owner sign-off on 8-scenario attribution matrix | `pending_review` | `None` | Legal & Owner sign-off |
| `POL-007` | Coupon vs Referral Conflict (`POL_COUPON_VS_REFERRAL_PRIORITY`) | `financial_policy_owner` | Policy Owner | Written rule approval (last-touch coupon precedence) | `pending_review` | `None` | Depends on `POL-006` + Owner sign-off |
| `POL-008` | Attribution Lookback Window (`POL_ATTRIBUTION_LOOKBACK_WINDOW`) | `financial_policy_owner` | Policy Owner | Approved 90-day referral window specification | `pending_review` | `None` | Depends on `POL-006` + Owner sign-off |
| `POL-009` | Renewal Commission Policy (`POL_RENEWAL_COMMISSION_POLICY`) | `finance_reviewer`, `executive_approver` | Finance + Executive | Signed recurring renewal exclusion/inclusion rule | `pending_review` | `None` | Finance & Executive approval |
| `POL-010` | Maturation Hold Period (`POL_MATURATION_HOLD_PERIOD`) | `finance_reviewer`, `legal_reviewer` | Finance + Legal (`legal_counsel`) | Legal Partner Terms + refund hold window (`BDR-03`) | `pending_review` | `None` | Legal & Finance sign-off |
| `POL-011` | Full Refund Commission Reversal (`POL_FULL_REFUND_REVERSAL`) | `finance_reviewer` | Finance | Approval of append-only reversal / clawback handling (`BDR-05`) | `pending_review` | `None` | Depends on `POL-010` + Finance review |
| `POL-012` | Partial Refund Policy (`POL_PARTIAL_REFUND_POLICY`) | `finance_reviewer`, `legal_reviewer`, `tax_ca_reviewer` | Finance + Legal + CA (`chartered_accountant`) | CA GST credit-note + Legal pro-rata commission rule | `pending_review` | `None` | 3-actor Fin/Legal/CA sign-off |
| `POL-013` | Chargeback & Dispute Liability (`POL_CHARGEBACK_DISPUTE_LIABILITY`) | `finance_reviewer`, `legal_reviewer` | Finance + Legal (`legal_counsel`) | Legal partner agreement clause for chargeback debits | `pending_review` | `None` | Legal & Finance sign-off |
| `POL-014` | Partner Suspension Lifecycle (`POL_PARTNER_SUSPENSION_LIFECYCLE`) | `legal_reviewer`, `financial_policy_owner` | Legal + Policy Owner | Approved partner suspension commission freeze policy | `pending_review` | `None` | Legal & Owner sign-off |
| `POL-015` | Partner Termination Policy (`POL_PARTNER_TERMINATION_POLICY`) | `legal_reviewer`, `executive_approver` | Legal + Executive (`legal_counsel`) | Legal sign-off on un-matured balance forfeiture terms | `pending_review` | `None` | Depends on `POL-014` + Legal counsel |
| `POL-016` | Minimum Payout Threshold (`POL_MINIMUM_PAYOUT_THRESHOLD`) | `finance_reviewer` | Finance | Approved threshold paise (`BDR-04`) | `pending_review` | `None` | Finance approval (`BDR-04`) |
| `POL-017` | Payout Frequency (`POL_PAYOUT_FREQUENCY`) | `finance_reviewer` | Finance | Approved monthly / periodic disbursement SLA | `pending_review` | `None` | Depends on `POL-016` + Finance approval |
| `POL-018` | Payout Request Limits (`POL_PAYOUT_REQUEST_LIMITS`) | `system_administrator` | SysAdmin | Approval of single-active-payout lock invariant | `pending_review` | `None` | Depends on `POL-016` + SysAdmin approval |
| `POL-019` | Expert System Separation (`POL_EXPERT_SYSTEM_SEPARATION`) | `system_administrator`, `finance_reviewer` | SysAdmin + Finance | Sign-off on Partner vs Expert ledger isolation (`BDR-01`) | `pending_review` | `None` | Two-actor SysAdmin + Finance sign-off |
| `POL-020` | Partner Role Coexistence (`POL_PARTNER_ROLE_COEXISTENCE`) | `system_administrator` | SysAdmin | Approval of Mode B dual-role separation rules | `pending_review` | `None` | SysAdmin approval |
| `POL-021` | KYC Verification Gate (`POL_KYC_VERIFICATION_GATE`) | `tax_ca_reviewer`, `legal_reviewer` | CA + Legal (`chartered_accountant`) | Statutory PAN mandate & KYC retention approval (`BDR-07`) | `pending_review` | `None` | CA & Legal sign-off |
| `POL-022` | Bank Account Verification (`POL_BANK_ACCOUNT_VERIFICATION`) | `finance_reviewer`, `system_administrator` | Finance + SysAdmin (`payment_gateway`) | Penny-drop vs manual bank check & adapter approval (`BDR-07`, `BDR-09`) | `pending_review` | `None` | Finance, SysAdmin & PG approval |
| `POL-023` | TDS Withholding Policy (`POL_TDS_WITHHOLDING_POLICY`) | `tax_ca_reviewer`, `executive_approver` | CA + Executive (`chartered_accountant`) | Formal CA Sec. 194H rate/threshold/206AA memo (`BDR-06`) | `pending_review` | `None` | Critical CA & Executive sign-off |
| `POL-024` | Append-Only Ledger Architecture (`POL_APPEND_ONLY_LEDGER_ARCH`) | `system_administrator`, `finance_reviewer` | SysAdmin + Finance | Audit confirmation of immutable event ledger design | `pending_review` | `None` | SysAdmin & Finance sign-off |
| `POL-025` | Wallet Separation Policy (`POL_WALLET_SEPARATION_POLICY`) | `finance_reviewer`, `tax_ca_reviewer` | Finance + CA (`chartered_accountant`) | CA review confirming zero co-mingling with `user_wallets` (`BDR-01`) | `pending_review` | `None` | Depends on `POL-024` + CA sign-off |
| `POL-026` | Manual Financial Adjustments (`POL_MANUAL_FINANCIAL_ADJUSTMENTS`) | `finance_reviewer`, `executive_approver` | Finance + Executive | Sign-off on mandatory reason note + append-only event log | `pending_review` | `None` | Finance & Executive approval |
| `POL-027` | Reconciliation Frequency (`POL_RECONCILIATION_FREQUENCY`) | `system_administrator` | SysAdmin | Scheduled daily automated batch reconciliation approval | `pending_review` | `None` | SysAdmin approval |
| `POL-028` | Admin Overrides Governance (`POL_ADMIN_OVERRIDES_GOVERNANCE`) | `executive_approver`, `system_administrator` | Executive + SysAdmin | Dual-control Admin override governance sign-off | `pending_review` | `None` | Two-actor Executive + SysAdmin approval |
| `POL-029` | Referral Correction Policy (`POL_REFERRAL_CORRECTION_POLICY`) | `financial_policy_owner` | Policy Owner | Audit-logged manual referral correction approval | `pending_review` | `None` | Policy Owner approval |
| `POL-030` | Financial Dispute Resolution (`POL_FINANCIAL_DISPUTE_RESOLUTION`) | `legal_reviewer`, `finance_reviewer` | Legal + Finance (`legal_counsel`) | Approved dispute lock state machine & resolution SLAs | `pending_review` | `None` | Legal & Finance sign-off |

---

## 3. Business Decisions Register (`BDR-01` Through `BDR-10`)

*All 10 decisions remain unapproved (`0/10`; Approval Timestamp = `None`).*

| Decision ID | Required Decision | Responsible Owner | Fin / Legal / CA Dependency | Evidence Required | Current Status | Approval Timestamp | Remaining Blocker |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `BDR-01` | Partner earnings ledger separation vs `user_wallets` | Project Owner / Finance | Finance | Signed accounting memo confirming strict separation | `PENDING_USER_DECISION` | `None` | Owner & Finance memo pending |
| `BDR-02` | Commission revenue base (Net ex-GST vs gross) | CA / Finance | CA + Finance | Written CA confirmation of 18% GST exclusion base | `REQUIRES_CA_REVIEW` | `None` | External CA opinion pending |
| `BDR-03` | Earning hold / refund cooling-off window | Legal | Legal | Legal approval of 14-day (or alternate) Partner Terms window | `REQUIRES_LEGAL_REVIEW` | `None` | Legal contract sign-off pending |
| `BDR-04` | Minimum payout withdrawal threshold | Project Owner / Finance | Finance | Approved threshold paise (draft `₹1,000`) | `PENDING_USER_DECISION` | `None` | Owner & Finance approval pending |
| `BDR-05` | Refund/chargeback clawback & offset recovery | Legal / CA / Finance | Legal + CA + Finance | Partner agreement clawback & negative-balance offset clause | `REQUIRES_LEGAL_REVIEW` | `None` | Legal & CA clause pending |
| `BDR-06` | Sec. 194H TDS applicability, statutory rate & 206AA rule | CA | CA | Formal CA statutory opinion (resolving 2% vs 5% draft rate) | `REQUIRES_CA_REVIEW` | `None` | External CA opinion pending |
| `BDR-07` | Mandatory PAN + penny-drop vs manual bank verification | Legal / CA / Admin | Legal + CA | Approved KYC verification & PII retention SOP | `REQUIRES_LEGAL_REVIEW` | `None` | Legal & CA KYC sign-off pending |
| `BDR-08` | Whole-earning `1:1` FK withdrawal vs partial withdrawal | Project Owner / Finance | Finance | Product + Finance payout allocation approval | `PENDING_USER_DECISION` | `None` | Owner & Finance decision pending |
| `BDR-09` | V1 manual NEFT/IMPS/UPI settlement vs RazorpayX | Project Owner / Admin | Admin / Finance | Settlement channel & PII reveal audit authorization | `PENDING_USER_DECISION` | `None` | Owner operational choice pending |
| `BDR-10` | Remittance advice vs Partner Tax Invoice / GST RCM | CA / Legal | CA + Legal | Approved compliance opinion + PDF remittance template | `REQUIRES_CA_REVIEW` | `None` | External CA & Legal review pending |

---

## 4. Operational Approvals Ledger (`APP-01` Through `APP-10`)

*All 10 operational staging approvals remain open (`0/10`; Approval Timestamp = `None`).*

| Approval ID | Required Operation | Responsible Owner | Fin / Legal / CA Dependency | Evidence Required | Current Status | Approval Timestamp | Remaining Blocker |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `APP-01` | Provision disposable PostgreSQL 17 runtime & verify runner rollback / `CONCURRENTLY` recovery | Infra / SysAdmin | None | Live PG17 `0001–0081` replay + rollback + schema diff log | `BLOCKED` | `None` | No Docker / PG17 on host + owner sign-off |
| `APP-02` | Configure `DIRECT_URL`, `DB_SSL_ROOT_CERT` (`prod-ca-2021.crt`), `ALLOWED_ORIGINS` | Infra / Owner | Security | Strict TLS `run_migrations.js --dry-run` `PASS` on staging | `BLOCKED` | `None` | `DIRECT_URL`, CA file & `ALLOWED_ORIGINS` unset |
| `APP-03` | Accounting disposition & `audit_logs` annotation for legacy 2026-11-19 5 payments / 3 refunds (`₹500`) & 2 Admin wallets | Owner / Finance | Finance | Signed disposition memo + non-destructive audit log entry | `NOT EXECUTED` | `None` | Finance disposition approval missing |
| `APP-04` | Seed Two-Actor RBAC (`permissions`, `role_permissions`) & provision 3 distinct operators (Reviewer, Approver, KYC) | Owner / SysAdmin | Governance | Verified 3 distinct operator IDs & dual-control denial log | `BLOCKED` | `None` | Owner approval + operator provisioning missing |
| `APP-05` | Execute staging migration `0079_partner_earnings_composite_payout_fk.sql` | Owner / SysAdmin | Finance / Eng | Verified backup/PITR + `APP-01`/`APP-02` `PASS` + written authorization | `NOT EXECUTED` | `None` | Prerequisite chain `APP-01`/`APP-02` & written sign-off |
| `APP-06` | Execute staging migration `0080_billing_refund_integrity_constraints.sql` | Owner / SysAdmin | Finance | Depends on `APP-03` + `APP-05` + concurrent index validation log | `NOT EXECUTED` | `None` | Legacy billing/refund reconciliation & written sign-off |
| `APP-07` | Execute staging migration `0081_subscription_and_webhook_integrity.sql` + post-`0079` Prisma parity sync | Owner / SysAdmin | Eng | Validated `0081` indexes + `prisma validate` parity check | `NOT EXECUTED` | `None` | Depends on `APP-05`/`APP-06` & written sign-off |
| `APP-08` | Execute authenticated 9-identity Playwright browser UAT on staging | QA / Owner | Security | Console/network/screenshot logs across all 9 roles (`APP-04` incl.) | `BLOCKED` | `None` | Provisioned OTP/OAuth staging UAT credentials missing |
| `APP-09` | Execute live Razorpay Test Mode checkout & inbound webhook delivery UAT | Owner / Engineering | Payment Ops | Live `payment.captured` + refund webhook + invoice trace | `NOT EXECUTED` | `None` | Written auth + reachable HTTPS callback + `APP-08` |
| `APP-10` | Execute staging subscription expiry cron verification | Owner / Engineering | Eng | Live cron run transitioning expired staging test sub cleanly | `NOT EXECUTED` | `None` | Written auth + `APP-07` + `APP-09` |
