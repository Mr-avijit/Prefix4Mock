# PREFIX4MOCK — WALLET REALTIME END-TO-END REPORT

**Audit Date:** 2026-12-07

---

## 1. End-to-End Event Delivery Architecture Verified

```
WalletService mutation (executeTransaction / setWalletFreezeStatus / releaseMaturePendingRewards)
  ├── 1. Atomic PostgreSQL ledger commit (user_wallets + wallet_transactions + wallet_audit_logs)
  ├── 2. In-process EventEmitter ('wallet:<userId>') -> GET /api/wallet/events (SSE) -> Next proxy res.body passthrough -> Client useWalletRealtime
  ├── 3. BroadcastChannel ('prefix4mock_wallet_sync') + window CustomEvent ('prefix4mock:wallet-updated') -> Same-origin tabs
  ├── 4. Supabase Realtime ('postgres_changes', filter: user_id=eq.<authUserId>) [when publication enabled]
  └── 5. Authoritative Refetch with Monotonic requestSeqRef -> GET /api/wallet/my + GET /api/wallet/statement
```

---

## 2. Verification of the 10 Required Realtime Criteria

| # | Requirement | Status | Evidence / Mechanism |
|---|---|---|---|
| 1 | SSE authentication works | **PASS** | `/api/wallet/events` mounted behind `requireAuth` + `requireOnboardingComplete`; rejects Admins with `403 ADMIN_WALLET_FORBIDDEN` (`deep-internal-integration-audit.test.ts` Test 11). |
| 2 | SSE subscription scoped to authenticated beneficiary | **PASS** | `WalletController.streamMyWalletEvents` subscribes strictly to `WalletService.onWalletUpdated(user.id, ...)` using JWT/session `req.user.id` only (no client `userId` override). |
| 3 | Another user's events cannot be received | **PASS** | Isolated third stream (`aspirantId`) received `0` `wallet_updated` frames while `studentId` received updates (`audit.test.ts` Test 11). |
| 4 | Server-side `WalletService` events reach connected clients | **PASS** | Verified in `executeTransaction`, `setWalletFreezeStatus`, and `releaseMaturePendingRewards` emitting `{ userId, walletId, eventType, updatedAt }` to active SSE streams. |
| 5 | Event listeners removed on disconnect | **PASS** | Express `req.on("close" | "end", cleanup)` invokes `unsubscribe()` + `clearInterval(heartbeat)`. Frontend `useWalletRealtime` closes `EventSource`, calls `supabase.removeChannel`, closes `BroadcastChannel`, and removes DOM listeners. Verified in `audit.test.ts` Test 11 (`s1` stopped receiving frames after `close`). |
| 6 | Reconnection triggers authoritative balance refetch | **PASS** | `useWalletRealtime` tracks `sseHadDisconnect` on `eventSource.onerror` and triggers authoritative `onRefresh()` in `onopen`, plus `window.online`, `focus`, and `visibilitychange`. |
| 7 | Duplicate or out-of-order events cannot corrupt displayed balances | **PASS** | Backend idempotency constraint (`idempotency_key` unique index) deduplicates repeated mutations (`audit.test.ts` Test 6); UI (`DashboardWalletWidget`, `StudentWalletView`, `AspirantWalletView`, `ExpertWalletView`) drops stale HTTP responses via monotonic `requestSeqRef`; all displayed numbers come strictly from authoritative server re-fetches, never incremental client addition. |
| 8 | Cross-tab synchronization works | **PASS (Contract)** | `emitWalletSyncBroadcast(targetUserId)` publishes on `BroadcastChannel("prefix4mock_wallet_sync")` + `CustomEvent`, consumed by `useWalletRealtime`. Live multi-tab browser click-through was `BLOCKED` (Chrome DevTools unavailable). |
| 9 | Two independent sessions receive updates on test event | **PASS (Server SSE Streams) / BLOCKED (Live Browser)** | Verified two independent server SSE streams (`s1` & `s2` for `studentId`) simultaneously received `event: wallet_updated` in `audit.test.ts` Test 11. Live two-browser DOM check was `BLOCKED` by Chrome DevTools unavailability. |
| 10 | Multi-instance / multi-process deployment reliability | **KNOWN LIMITATION (DOCUMENTED)** | See Section 3 below. |

---

## 3. Distributed / Multi-Instance Architecture Limitation & Recommendation

- **Verified Staging Fact:** Querying `pg_publication_tables` on staging `oeqhtwianluoghquplkl` returned `[]` — neither `user_wallets` nor `wallet_transactions` is currently included in `supabase_realtime`.
- **Verified Backend Fact:** `WalletService.realtimeBus` uses a process-local Node `EventEmitter`. `backend/src/config/env.ts` / `.env` has no configured distributed pub/sub broker (no Redis server active), and transaction-mode connection pooling limits persistent session `LISTEN/NOTIFY` channels unless using a dedicated session-mode `DIRECT_URL` client.
- **Impact:** In a **single Express backend instance**, SSE delivers immediate cross-browser/cross-tab push updates without Supabase Realtime publication. In a **multi-instance load-balanced deployment**, an adjustment handled on Instance A will NOT automatically emit to an SSE socket connected to Instance B; Instance B's client will only sync upon tab focus, visibility resume, SSE reconnect, or manual refresh.
- **Recommended Safe Production Remediation (Requires Separate Approval / Infra):**
  1. Add `public.user_wallets` and `public.wallet_transactions` to `supabase_realtime` publication (`ALTER PUBLICATION supabase_realtime ADD TABLE ...`) via an approved migration (`useWalletRealtime` is already wired and RLS `auth.uid() = user_id` SELECT policies are already present), **OR**
  2. Back `WalletService.realtimeBus` with shared Redis Pub/Sub across backend workers (`REDIS_URL`).
