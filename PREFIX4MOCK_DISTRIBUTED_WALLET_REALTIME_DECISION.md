# PREFIX4MOCK — DISTRIBUTED WALLET REALTIME DECISION

**Evaluation Date:** 2026-12-07

---

## 1. Current Verified Architecture & Multi-Instance Limitation

- **Current Transport:**
  1. Authenticated SSE `GET /api/wallet/events` ([WalletController.streamMyWalletEvents](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/wallet.controller.ts#L98-L160)) -> Next proxy `res.body` stream ([backend-proxy.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/backend-proxy.ts#L140-L152)).
  2. In-process Node `EventEmitter` inside [WalletService](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/wallet.service.ts#L168-L190).
  3. Client [useWalletRealtime](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/hooks/useWalletRealtime.ts) wiring SSE + Supabase Realtime (`postgres_changes`, filtered `user_id=eq.<authUserId>`) + `BroadcastChannel` + `visibilitychange`/`focus`/`online` authoritative refetches + monotonic `requestSeqRef`.
- **Single-Instance Verification (`PASS`):** Verified in `deep-internal-integration-audit.test.ts` Test 11: 2 concurrent SSE streams for the same beneficiary receive `event: wallet_updated` simultaneously on `adminAdjustWallet` and `releaseMaturePendingRewards`, a third user stream receives `0` events, and disconnected streams stop receiving events cleanly.
- **Multi-Instance Verification (`LIMITATION / NOT SUPPORTED YET`):** If a client connects to Express Instance A while another API call hits Instance B, the process-local `EventEmitter` on Instance B **cannot** notify Instance A's SSE socket. Until a shared broker or database publication is enabled, Instance A clients only recover via focus/visibility/reconnect refetch.

---

## 2. Architecture Options Comparison

### Option A: Supabase Realtime (`postgres_changes`)
- **Current Staging Configuration Checked Read-Only:**
  - `pg_policies`: `user_wallets_owner_read` (`auth.uid() = user_id`) and `wallet_transactions_owner_read` (`auth.uid() = user_id`) **SELECT RLS policies already exist**.
  - `pg_publication_tables`: Currently returns **`[]`** — neither `user_wallets` nor `wallet_transactions` is added to `supabase_realtime`.
- **Client Compatibility:** `useWalletRealtime.ts` already subscribes to `postgres_changes` for `user_wallets` (`*`) and `wallet_transactions` (`INSERT`) with `filter: "user_id=eq.${userId}"` and disposes via `removeChannel()` on unmount. Note: native cookie-based sessions where Supabase Auth JWT is absent in browser localStorage would fall back to RLS `auth.uid()` unless browser holds a Supabase session token! **Critical subtlety:** Prefix4Mock uses custom native Express `app_session` JWT cookies (`SessionService`) for app auth! Without a Supabase Auth `access_token` (`auth.uid()` matching `users.id`), Supabase browser Realtime RLS (`auth.uid() = user_id`) will NOT authorize `postgres_changes` rows for native-only OTP/Google sessions!
- **Required SQL Migration (NOT APPLIED):**
  ```sql
  -- Requires owner authorization + native-to-Supabase JWT bridge if native-only auth is used
  ALTER PUBLICATION supabase_realtime ADD TABLE public.user_wallets;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.wallet_transactions;
  ```

### Option B: Shared Redis Pub/Sub (`REDIS_URL`) + Express SSE (RECOMMENDED FOR MULTI-INSTANCE)
- **Current Environment Audit:** `backend/.env` and `backend/src/config/env.ts` contain **NO** `REDIS_URL` and no provisioned Redis service exists on host or staging.
- **Why Redis Pub/Sub Over SSE Fits Best:**
  - Express already owns native `app_session` JWT verification (`requireAuth`), `WalletService.assertBeneficiaryEligible` Admin blocking, and SSE connection management (`GET /api/wallet/events`).
  - Does **not** depend on browser Supabase Auth JWT alignment (`auth.uid()`), works identically for Email OTP and Google OAuth native sessions, and avoids exposing Postgres publication internals to browser sockets.
  - Lightweight failure-resilient pattern: Redis channel `wallet:events:<userId>` publishes tiny invalidation signals (`{ userId, walletId, updatedAt }`), all instances subscribe/forward matching active SSE clients, and the browser still performs an **authoritative HTTPS refetch** (`GET /api/wallet/my`) protected by `requestSeqRef`. If Redis temporarily disconnects, SSE keeps heartbeating and falls back to focus/reconnect refetch without failing transactions.
- **Approval Requirement:** Provisioning Redis (e.g., Upstash / managed Redis) requires infrastructure/cost authorization outside this read/fix task, so it was intentionally NOT provisioned.

---

## 3. Decision Summary

- **Recommended Production Path:** Retain Express authenticated SSE (`GET /api/wallet/events`) as primary push transport + add **Redis Pub/Sub (`Option B`)** behind `WalletService.realtimeBus` prior to horizontal multi-instance production scaling. Reserve Supabase Realtime (`Option A`) only if all authenticated browser clients hold Supabase Auth JWTs matching `auth.uid()`.
- **Retained Engineering Verdict Impact:** Single-instance realtime delivery = **PASS**; multi-instance distributed delivery = **NOT SUPPORTED WITHOUT INFRASTRUCTURE APPROVAL** (`COMPLETE WITH LIMITATIONS`).
