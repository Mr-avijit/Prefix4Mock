# PREFIX4MOCK — REMAINING DEFECTS AND RELEASE BLOCKERS

**Report Date:** 2026-12-07

---

## 1. Remaining Engineering Defects / Architectural Limitations

| ID | Area | Severity | Classification | Details & Safe Disposition |
|---|---|---|---|---|
| **LIM-01** | Distributed Wallet Realtime (`GET /api/wallet/events`) | **Medium** | **Architecture Limitation** (Single-instance verified; Multi-instance unverified) | `WalletService.realtimeBus` uses process-local `EventEmitter`, and staging `pg_publication_tables` has `0` entries for `user_wallets` / `wallet_transactions`. Single-instance Express pushes SSE events immediately; multi-instance deployments need `supabase_realtime` publication enabled via approved migration or Redis Pub/Sub (`REDIS_URL`). |
| **LIM-02** | Interactive Authenticated Chrome Browser UAT | **High (Release Gate)** | **Environment Blocked (`BLOCKED`)** | Chrome DevTools MCP failed (`DevToolsActivePort` `ENOENT`), preventing live visual click-through of School Management pagination/filtering, Admin More desktop/mobile drawers, and two-browser live DOM wallet sync across the 7 roles. |
| **LIM-03** | Historical Admin Wallets on Staging (`oeqhtwianluoghquplkl`) | **Governance Pending** | **Preserved Read-Only (No Unauthorized DML)** | `125b84c3-2696-47fe-bad6-7edc61bb9b5e` (`super_admin`, `100` paise / `₹1.00`, 2 historical txns) and `a32d6d00-e4ab-40bd-b863-95be2208d6cb` (`admin`, `0` paise) remain untouched in `public.user_wallets`. Both are hidden from `AdminWalletView` and locked against mutations by `WalletService`. Requires formal owner accounting disposition before archival/reversal. |

---

## 2. Production Release Blockers (Why Production Verdict = NO-GO)

1. **Pending Financial Governance Policies & Business Decisions:** `POL-001`–`POL-030` and `BDR-01`–`BDR-10` remain unapproved; real-money partner payouts remain intentionally disabled.
2. **Unapplied Staging Migrations (`0079`, `0080`, `0081`) & Legacy Reconciliation:** Migrations on disk in `supabase/migrations/` and legacy billing/refund reconciliation findings remain gated on explicit owner sign-off.
3. **Unverified Live Payment Gateway / Webhook E2E:** Razorpay Test/Live webhook delivery and subscription expiry cron execution against live staging remain `NOT EXECUTED` in this audit pass.
4. **Blocked Authenticated Browser UAT (`LIM-02`):** Live multi-role browser smoke/UAT must run once Chrome DevTools and authenticated sessions for the 7 roles are available.
5. **Multi-Instance Realtime Transport Decision (`LIM-01`):** Enable `supabase_realtime` publication for `user_wallets` / `wallet_transactions` (via approved migration) or provision shared Redis Pub/Sub if deploying horizontally scaled backend workers.

---

## 3. Final Dual Verdicts

- **Engineering Integration Verdict:** **COMPLETE WITH LIMITATIONS** *(All 8 modules are internally wired, wallet security and School Management defects are resolved and verified across 50/50 backend + 36/36 frontend tests + live read-only staging queries + clean TS/Prisma/ESLint, with multi-instance SSE transport and Chrome UAT documented cleanly above.)*
- **Production Release Verdict:** **NO-GO** *(Blocked on pending financial policies `POL-001`–`POL-030` / `BDR-01`–`BDR-10`, unapplied migrations `0079`–`0081`, live payment webhook E2E, distributed realtime publication/broker enablement, and live Chrome browser UAT.)*
