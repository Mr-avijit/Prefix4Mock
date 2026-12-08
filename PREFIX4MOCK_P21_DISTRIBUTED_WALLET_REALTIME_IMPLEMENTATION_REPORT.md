# PREFIX4MOCK — P21.2 DISTRIBUTED WALLET REALTIME IMPLEMENTATION REPORT

**Phase:** P21 — Production Release Blocker Resolution & Final UAT  
**Module Scope:** Beneficiary Wallet Realtime Delivery (`/api/wallet/events` SSE, Supabase Realtime, Redis Pub/Sub Readiness)  
**Overall P21.2 Status:**  
- **Single-Process SSE & Cross-Tab Synchronization:** `PASS`  
- **Multi-Instance Distributed Redis Pub/Sub Adapter:** `BLOCKED / NOT IMPLEMENTED` (No Redis dependency or infrastructure provisioned; no unapproved packages or fabricated `REDIS_URL` introduced)

---

## 1. Current Production Implementation Audit

Inspection of the current codebase confirms a hybrid single-node + Supabase Realtime architecture:

1. **Backend In-Process Event Bus:** [wallet.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/wallet.service.ts) emits wallet mutation notifications via `WalletService.realtimeBus` (Node.js in-process `EventEmitter`) and registers subscribers via `onWalletUpdated(userId, listener)`.
2. **Backend Authenticated SSE Endpoint:** [wallet.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/wallet.routes.ts) and [wallet.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/wallet.controller.ts#L110-L160) (`streamMyWalletEvents`) enforce `requireAuth`, `requireOnboardingComplete`, and `WalletService.assertBeneficiaryEligible(user.id, { roleClaim: user.role })`. Eligible Student/Aspirant/Expert sessions receive `connected` + `wallet_updated` events and `25000ms` `: keepalive` heartbeats. Generic Admins and Partner-only accounts receive HTTP `403`.
3. **Frontend Multi-Layer Hook:** [useWalletRealtime.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/lib/hooks/useWalletRealtime.ts#L53-L200) restricts subscription strictly to `!isAdmin` and `ALLOWED_BENEFICIARY_ROLES = new Set(["student", "aspirant", "expert"])`, combining four layers:
   - Express SSE `/api/wallet/events` (`EventSource`, `withCredentials: true`)
   - Supabase Realtime `postgres_changes` filtered to `user_id=eq.${userId}` on `user_wallets` (`*`) and `wallet_transactions` (`INSERT`)
   - Same-origin cross-tab `BroadcastChannel("prefix4mock_wallet_sync")` + same-tab `CustomEvent("prefix4mock:wallet-updated")`
   - Focus, online reconnect, and visibility resume authoritative server re-fetches

---

## 2. Infrastructure & Dependency Reality Check

Repository and environment checks conducted during P21 confirmed:

- `package.json` (root, `backend/`, `frontend/`): `NO_REDIS_DEP` (`ioredis` / `redis` absent).
- Deployment manifests (`Dockerfile`, `docker-compose`, k8s, Railway/Render/Vercel configs): `NO_DEPLOY_OR_REDIS_FILES`.
- `backend/.env`: No `REDIS_URL` configured.
- Local runtime: No Redis server or Docker daemon available on the host.

**Scaling Limitation:** While single-process Express + Supabase Realtime works today on single-instance deployments (or relies on Supabase `postgres_changes` across instances when enabled on the database), pure Express SSE (`/api/wallet/events`) does **not** fan out across horizontally scaled Node/Express replicas because `WalletService.realtimeBus` is local to one Node process.

Under P21 constraints, fabricated `REDIS_URL` configuration or unapproved external paid dependencies were strictly avoided.

---

## 3. Target Distributed Pub/Sub Adapter Design (Ready for Provisioned Redis)

When a managed Redis service (e.g. Upstash Redis / Elasticache / Memorystore with TLS) is approved and provisioned, the distributed adapter should follow this contract without altering frontend hook APIs:

1. **Transport Interface (`WalletEventBusAdapter`):**
   - `publish(userId: string, event: WalletUpdatedPayload): Promise<void>`
   - `subscribe(userId: string, handler: (event: WalletUpdatedPayload) => void): () => void`
   - `health(): Promise<{ mode: "redis" | "local_fallback"; connected: boolean }>`
2. **Channel & Isolation Strategy:**
   - Single multiplexed Redis pub/sub channel prefix (`p4m:wallet:v1:<env>`) or sharded bucket channels (`p4m:wallet:v1:<shard>`) rather than unbounded per-user channel allocations, carrying `{ userId, availablePaise, walletUpdatedAt, eventId, emittedAt }`.
   - Receiving Express workers filter locally by `userId` in `Map<string, Set<Listener>>` before writing to matching authenticated SSE sockets — ensuring one user's SSE stream never receives another user's events.
3. **Graceful Degradation (Fail-Open Delivery / Fail-Closed Auth):**
   - If `REDIS_URL` is absent or Redis temporarily disconnects, emit to the local `realtimeBus` and log a structured warning so single-instance SSE and client-side Supabase Realtime `postgres_changes` + visibility re-fetches continue operating without taking down `/api/wallet/events`.
4. **Security & Operations Plan:**
   - Require `rediss://` TLS in staging/production (`rejectUnauthorized: true` with provider CA when needed).
   - Never publish PII, bank details, or JWT tokens on Pub/Sub messages — publish opaque mutation hints only; clients always re-fetch authoritative balances over authenticated HTTP.
   - Provision dedicated pub + sub connections (`duplicate()`), exponential reconnect backoff, and `quit()` hooks on `SIGTERM`.

---

## 4. Verification Status

| Check | Scope / Condition | Status | Evidence |
| :--- | :--- | :--- | :--- |
| Single-process SSE & 403 guard | Express + `WalletService.realtimeBus` | **PASS** | `deep-internal-integration-audit.test.ts` case 11 (`11/11` overall) |
| Frontend `useWalletRealtime` hook & Admin exclusion | Unit/SSR integration check | **PASS** | `deep-internal-integration-ui.test.tsx` cases 1, 2, 4 (`7/7` overall) |
| Multi-worker Redis Pub/Sub cross-instance SSE delivery | 2+ Express processes + Redis | **BLOCKED / NOT EXECUTED** | No `REDIS_URL`, no Redis dependency, no Redis host service |
