# PREFIX4MOCK — WALLET SECURITY AND REALTIME AUDIT

**Audit Date:** 2026-12-07

---

## 1. Security Invariants Enforced

| Requirement | Enforcement Mechanism | Verification |
|---|---|---|
| **Block Admin Self-Credit / Self-Adjustment** | `AdminWalletController.adjustWallet`, `WalletService.adminAdjustWallet`, `WalletService.executeTransaction`, and `WalletService.setWalletFreezeStatus` reject `actorId === targetUserId` with HTTP `403` (`SELF_WALLET_ADJUSTMENT_FORBIDDEN`). | **PASS** (`deep-internal-integration-audit.test.ts` Test 1) |
| **Block Crediting/Debiting Other Admins or SuperAdmins** | `WalletService.assertBeneficiaryEligible` inspects authoritative DB tables (`admin_profiles`, `user_roles` -> `roles.code IN ('admin','super_admin','superadmin')`, and `user_wallets.role`), blocking targets with `403` (`ADMIN_WALLET_TARGET_FORBIDDEN`). | **PASS** (`deep-internal-integration-audit.test.ts` Test 2) |
| **Prevent Admin/SuperAdmin Wallet Auto-Creation** | `WalletController.getMyWallet` & `WalletService.getOrCreateWallet` forbid `admin`/`super_admin` roles (`403 ADMIN_WALLET_FORBIDDEN`). Frontend `HeaderActions` & `DashboardWalletWidget` never mount or invoke `/api/wallet/my` for Admins or Partners. | **PASS** (`audit.test.ts` Test 3; `ui.test.tsx` Tests 1–2) |
| **Exclude Admins from Beneficiary Directory** | `WalletService.adminListWallets` filters `role IN ('student','aspirant','expert')` and `user_id NOT IN (excludedAdminIds)` (20 operator IDs resolved from staging DB). `AdminWalletController.listWallets` rejects `?role=admin` with `400`. `AdminWalletView.tsx` removes `"admin"` filter & self-wallet UI. | **PASS** (`audit.test.ts` Test 4; live staging read `walletDirTotal = 1`) |
| **Preserve Partner Ledger Isolation (`POL-019`/`POL-025`)** | Partner-only accounts without an eligible beneficiary role (`student`/`aspirant`/`expert`) are rejected (`403 ROLE_NOT_WALLET_ELIGIBLE`). Partner earnings stay strictly in `partner_earnings`. | **PASS** (`audit.test.ts` Test 5) |
| **Deterministic Client/Server Idempotency** | `AdminWalletView` generates a unique `idempotencyKey` per modal adjustment session; `AdminWalletController` forwards `idempotency-key` header or body `idempotencyKey`; `WalletService.adminAdjustWallet` + Prisma unique constraint prevent duplicate credits on retries. | **PASS** (`audit.test.ts` Test 6) |

---

## 2. Historical Staging Audit Disposition (Read-Only)

Two historical admin `user_wallets` rows were identified on staging `oeqhtwianluoghquplkl` and preserved untouched (per zero-unauthorized-DML constraint):
1. **`125b84c3-2696-47fe-bad6-7edc61bb9b5e`** (`user_id: f7167705-38e7-4c4e-ab0e-cba9441f55d6`, `super_admin`):
   - `available_balance_paise`: `100` (`₹1.00`)
   - Two `wallet_transactions` rows from `2026-11-30`: `admin_credit` `100000` paise (`id: e2db5d5e-...`, `reason: "go"`, `notes: "enjoy"`, self-credited) and `admin_debit` `99900` paise (`id: 3ef09e7d-...`, `notes: "mistakely"`).
2. **`a32d6d00-e4ab-40bd-b863-95be2208d6cb`** (`user_id: 1fa9b66b-ded2-4670-b510-f04c433984d3`, `admin`):
   - `available_balance_paise`: `0`, zero transactions.

**Disposition Recommendation:** Preserve rows read-only for audit trail integrity; both are now invisible to `AdminWalletView` and blocked from further mutations by `WalletService.executeTransaction`. Any future balance archival requires explicit owner-approved financial governance sign-off.

---

## 3. Realtime Balance Synchronization Architecture

Live staging verification showed `pg_publication_tables` currently contains **no publication entries** for `user_wallets` or `wallet_transactions`, meaning a Supabase-only Realtime listener would silently miss backend adjustments unless combined with an Express event stream.

**Implemented Multi-Layer Sync (`useWalletRealtime` + `GET /api/wallet/events`):**
1. **Express Server-Sent Events (`GET /api/wallet/events`):** Authenticated under `requireAuth` + `requireOnboardingComplete` + `assertBeneficiaryEligible`; subscribes strictly to `WalletService.onWalletUpdated(user.id, ...)`; streamed without buffering through `frontend/lib/backend-proxy.ts` (`res.body` passthrough for `text/event-stream`).
2. **Supabase Realtime (`postgres_changes`):** Subscribes to `user_wallets` and `wallet_transactions` filtered strictly to `user_id=eq.${userId}` whenever Postgres publication is enabled.
3. **Cross-Tab `BroadcastChannel` + `CustomEvent`:** Dispatched on Admin adjustment/freeze/release (`emitWalletSyncBroadcast`) for immediate same-browser updates.
4. **Authoritative Re-Fetch & Cleanup:** Every trigger executes authoritative server re-fetches (`getMyWallet()` / `getMyStatement()`), and all channels (`EventSource.close()`, `supabase.removeChannel()`, `bc.close()`, window listeners) are disposed cleanly on unmount or user/role change.
