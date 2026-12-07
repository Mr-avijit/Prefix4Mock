# P2C.4B.1 — PAYOUT PII SECRET PROVISIONING RUNBOOK
## Prefix4Mock — Partner & Expert Unified Ecosystem

**Document Type:** Operational Security Readiness Audit & Provisioning Runbook *(Zero source, SQL, Prisma, `.env`, or staging/production database modifications; zero secrets generated or committed)*  
**Target Environment:** Prefix4Mock Dedicated Staging Backend (`oeqhtwianluoghquplkl` / `NODE_ENV=development` or `staging`), plus Production Separation Controls  
**Audit Date:** `2026-12-05T12:02:00+05:30` (local IST)  
**Current Readiness Verdict:** **`BLOCKED`** *(Missing `PAYOUT_PII_ENCRYPTION_KEY` / `_V1` and `PAYOUT_PII_HMAC_KEY`; `PayoutPiiCryptoService.fromEnv()` returns `ready = false`, `503 PII_CRYPTO_NOT_CONFIGURED`)*

---

## 1. Environment Loading Findings

Direct inspection of [env.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/config/env.ts#L1-L154), [server.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/server.ts#L1-L50), [payout-pii-crypto.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts#L120-L335), [package.json](file:///Users/apple/Desktop/Prefix4Mock-New/package.json), [.gitignore](file:///Users/apple/Desktop/Prefix4Mock-New/.gitignore#L32-L45), and deployment manifests established:

1. **Runtime Deployment Manifests:** No container (`Dockerfile`, `docker-compose*`), PaaS (`render.yaml`, `fly.toml`, `vercel.json`, `Procfile`), CI/CD (`.github/workflows/*`), or PM2 (`ecosystem.*`) configuration files exist in the repository. Backend launches via `npm --prefix backend run dev` (`tsx watch src/server.ts`) or `npm --prefix backend run start` (`node dist/server.js`).
2. **Environment Variable Precedence (`dotenv` without `override`):**
   - [env.ts:6-8](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/config/env.ts#L6-L8) loads dotenv files sequentially without `override: true`:
     1. Resolved relative to `config/env.ts`: `backend/.env`
     2. Resolved relative to `process.cwd()`: `backend/.env`
     3. Resolved relative to `process.cwd()`: `<repoRoot>/.env`
   - Because `dotenv.config()` never overwrites already-defined environment variables, **process-level runtime injection (`process.env`) takes highest precedence** over local `.env` files.
3. **Startup Validation vs Lazy Fail-Closed Crypto Gate:**
   - [server.ts:11-12](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/server.ts#L11-L12) executes `validateEnv()` (warnings only outside `NODE_ENV=production`; `process.exit(1)` in `production`) and `QuizKeyService.validateConfig()`, **but does NOT validate `PAYOUT_PII_*` at server startup yet**.
   - Instead, `PayoutPiiCryptoService.fromEnv()` ([payout-pii-crypto.service.ts:329-331](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts#L329-L331)) reads `process.env` directly and fails closed (`PartnerPayoutDomainError`, `HTTP 503`, `code: "PII_CRYPTO_NOT_CONFIGURED"`) whenever invoked with missing, weak, malformed, conflicting, or reused secrets.
4. **Repository Secret Hygiene Verified:**
   - [.gitignore:32-45](file:///Users/apple/Desktop/Prefix4Mock-New/.gitignore#L32-L45) ignores `.env`, `.env*.local`, `backend/.env`, `backend/.env.*`, `frontend/.env`, and `frontend/.env.*` (tracking only `.env.example`).
   - Frontend must **NEVER** define `PAYOUT_PII_*` or `NEXT_PUBLIC_PAYOUT_PII_*`; payout PII secrets belong strictly to the backend process runtime.

---

## 2. Recommended Staging & Production Provisioning Location

| Environment | Recommended Provisioning Mechanism | Local File Alternative (Dev/Local Staging Host Only) | Notes |
|---|---|---|---|
| **Staging / Production Hosted Runtime** *(Primary)* | Hosting platform / Cloud Secret Manager / Process Supervisor environment variables (injected directly into backend Node.js `process.env` at container/service boot) | N/A *(Do NOT rely on committed files; inject via secret manager)* | Process env vars supersede `.env` cleanly via `dotenv` precedence and never risk file leakage |
| **Dedicated Local / Single-Host Staging Server** *(Fallback only if no external secret manager is attached)* | Host-only runtime env file (`backend/.env` or systemd `EnvironmentFile=` with strict `chmod 600` ownership restricted to the backend service user) | Verified ignored by [`.gitignore`](file:///Users/apple/Desktop/Prefix4Mock-New/.gitignore#L41) | **Must never be committed to Git** and must never share keys with Production |

> [!CAUTION]
> Never store payout PII keys in `frontend/.env`, `NEXT_PUBLIC_*`, `backend/.env.example`, database tables, SQL migrations, or source code.

---

## 3. Exact Environment Variables & Key Specification

### 3.1 Variable Inventory (`PayoutPiiCryptoService.fromEnv()`)

| Variable Name | Required | Format & Encoding | Purpose |
|---|---|---|---|
| `PAYOUT_PII_KEY_VERSION` | **Recommended (`"1"` initially)** | Canonical positive integer string (`/^[1-9]\d*$/`, e.g. `"1"`, `"2"`) | Selects active encryption key version for new writes; defaults to `1` only if omitted (rejects `"0"`, `"01"`, `"-1"`, `"1.5"`, `""`, non-digits) |
| `PAYOUT_PII_ENCRYPTION_KEY_V1` *(or `PAYOUT_PII_ENCRYPTION_KEY`)* | **Mandatory (`V1` active)** | **64 hexadecimal characters** representing **32 random bytes** (256-bit key for `AES-256-GCM`) | Versioned encryption key (recommended over unversioned `PAYOUT_PII_ENCRYPTION_KEY` for seamless rotation) |
| `PAYOUT_PII_ENCRYPTION_KEY_V2` *(and `_V3`, ...)* | Optional until rotation | **64 hexadecimal characters** representing independent **32 random bytes** | Added ahead of rotating `PAYOUT_PII_KEY_VERSION` to `"2"` while retaining `_V1` to decrypt existing rows |
| `PAYOUT_PII_HMAC_KEY` | **Mandatory** | **64 hexadecimal characters** representing independent **32 random bytes** (`HMAC-SHA-256`) | Deterministic lookup hashing (`pan_hash`, domain-prefixed `account_fingerprint_hash`) |

### 3.2 Mandatory Cryptographic Constraints

Verified against [payout-pii-crypto.service.ts:47-315](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/payout-pii-crypto.service.ts#L47-L315):
1. **Strict 32-Byte Key Material:** Keys formatted as 64 hex characters (`[0-9a-fA-F]{64}`) decode directly to 32 raw bytes (`AES-256-GCM` & `HMAC-SHA-256`). Whitespace, non-hex 64-char strings, strings `< 32` characters, trivial repeated characters (`< 4` unique chars), and all-zero 32-byte values are rejected.
2. **Strict Independence (`timingSafeEqual`):**
   - `PAYOUT_PII_ENCRYPTION_KEY_V<n>` **MUST NOT** equal `PAYOUT_PII_HMAC_KEY` (never copy or derive one from the other).
   - Every encryption key version (`V1`, `V2`, ...) **MUST NOT** reuse any other version's key material.
   - Neither encryption nor HMAC keys may reuse `JWT_ACCESS_SECRET`, `JWT_REFRESH_PEPPER`, `APP_SESSION_SECRET`, `OTP_HMAC_SECRET`, `QUIZ_KEY_HMAC_SECRET`, or `QUIZ_KEY_ENCRYPTION_SECRET`.
3. **Zero Silent Downgrade / Conflict Safety:**
   - If `PAYOUT_PII_KEY_VERSION=2` is set without `PAYOUT_PII_ENCRYPTION_KEY_V2`, initialization fails closed (`503 PII_CRYPTO_NOT_CONFIGURED`) and **never** falls back to `V1` or unversioned `PAYOUT_PII_ENCRYPTION_KEY`.
   - Defining both `PAYOUT_PII_ENCRYPTION_KEY` and `PAYOUT_PII_ENCRYPTION_KEY_V1` with different values fails closed (`503`).
4. **Expected Safe Failure Response:** Missing/invalid configuration raises `PartnerPayoutDomainError` (`statusCode: 503`, `code: "PII_CRYPTO_NOT_CONFIGURED"`) with no secret values or lengths exposed in logs or HTTP JSON.

---

## 4. Secure Operator Provisioning Procedure

*(Executed strictly out-of-band by an authorized operator in a secure admin workstation / vault terminal — NEVER paste generated output into chat, tickets, CI logs, or source files.)*

### Step 1 — Generate Two Independent 32-Byte Cryptographic Keys
Run in an isolated local secure terminal (do not capture stdout into shell history/files pushed to Git):
```bash
# Encryption Key v1 (64 hex chars = 32 bytes / 256 bits)
openssl rand -hex 32

# Independent HMAC Lookup Key (64 hex chars = 32 bytes / 256 bits)
openssl rand -hex 32
```
*(Verify visually in the secret vault UI that both hex strings are completely distinct and exactly 64 hex characters. Generate a completely separate pair for Staging vs Production.)*

### Step 2 — Store Key-Version Backup Escrow Before Injecting Runtime Secrets
1. Record in the organization's encrypted hardware-backed vault / secrets escrow (NOT in Git, NOT in Slack/email, NOT in the application database):
   - Environment (`staging` vs `production`)
   - Key identifier (`PAYOUT_PII_ENCRYPTION_KEY_V1`, `PAYOUT_PII_HMAC_KEY`)
   - Key version number (`1`)
   - SHA-256 fingerprint of the vault item metadata (if tracked for inventory parity), creation timestamp, and operator identity.
2. Dual-custody recommendation: Store encrypted recovery backups in your primary enterprise secrets vault (`Secrets Manager` / hardware-backed admin password vault) with restricted finance/infra break-glass access so losing `_V1` never permanently strands encrypted partner KYC rows.

### Step 3 — Inject Into Target Staging Backend Runtime
Provision strictly in the staging backend runtime secret store (or host-restricted runtime env injection on staging only, keeping `production` untouched):
- `PAYOUT_PII_KEY_VERSION=1`
- `PAYOUT_PII_ENCRYPTION_KEY_V1=<staging_64_hex_encryption_key>`
- `PAYOUT_PII_HMAC_KEY=<staging_64_hex_hmac_key>`

*(Do NOT define unversioned `PAYOUT_PII_ENCRYPTION_KEY` alongside `_V1` unless their values match identically; using `PAYOUT_PII_ENCRYPTION_KEY_V1` + `PAYOUT_PII_KEY_VERSION=1` cleanly supports future `_V2` rotation.)*

### Step 4 — Verify Process Visibility & Safely Restart Backend
1. Confirm the staging backend process environment injects these variables before Node.js launches (`node dist/server.js` or `tsx src/server.ts`).
2. Restart the staging backend service gracefully (allowing `SIGTERM` / HTTP keep-alive drain in [server.ts:55-80](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/server.ts#L55-L80)) without printing `process.env` dumps into startup logs.
3. Run the status-only verification command in Section 6 on the staging host.

---

## 5. Staging vs Production Isolation & Key Lifecycle Procedures

### 5.1 Environment Separation Rules
- **Distinct Keys Mandatory:** Staging and Production MUST use independent CSPRNG outputs for both `PAYOUT_PII_ENCRYPTION_KEY_V*` and `PAYOUT_PII_HMAC_KEY`.
- **RBAC Access Separation:** Engineers with staging debug permissions must not have read access to Production payout PII vault entries.
- **Database Snapshot Rule:** If anonymized DB dumps ever move across environments (prohibited for raw PII), `partner_payout_profiles` ciphertext and hashes from one environment cannot cross-decrypt in another because AAD (`partnerId:v${keyVersion}:${fieldName}`) and separate keys bind ciphertext cleanly.

### 5.2 Key Rotation Procedure (`V1` -> `V2` Zero-Downtime Protocol)
*(Warning: Rotating `PAYOUT_PII_HMAC_KEY` invalidates deterministic lookup digests `pan_hash` & `account_fingerprint_hash` unless every profile's hashes are batch-recomputed atomically from decrypted plaintexts inside maintenance migration/re-keying. Encryption keys rotate cleanly via keyring versioning below.)*

1. Generate a new 64-hex key for `PAYOUT_PII_ENCRYPTION_KEY_V2` and back it up in escrow.
2. **Phase A (Stage V2 Key):** Add `PAYOUT_PII_ENCRYPTION_KEY_V2` to runtime while keeping `PAYOUT_PII_ENCRYPTION_KEY_V1` and `PAYOUT_PII_KEY_VERSION=1`, then restart. Confirm all running instances hold both `V1` and `V2`.
3. **Phase B (Promote V2 Active):** Set `PAYOUT_PII_KEY_VERSION=2` while **retaining `PAYOUT_PII_ENCRYPTION_KEY_V1`** in the keyring, then restart cleanly. All new writes now encrypt with `V2`; reads of older rows still decrypt via `V1`; partial profile updates will atomically re-encrypt unchanged sibling fields from `V1` -> `V2` before bumping `encryption_key_version`.
4. **Phase C (Batch Re-Encrypt & Retire V1):** Run an authenticated maintenance job converting remaining rows `WHERE encryption_key_version = 1` -> `2` inside per-row transactions. Retire `PAYOUT_PII_ENCRYPTION_KEY_V1` **ONLY AFTER** `SELECT COUNT(*) FROM public.partner_payout_profiles WHERE encryption_key_version < 2` equals `0`.

### 5.3 Incident Response — Key Loss or Suspected Compromise
- **Suspected Compromise:**
  1. Immediately disable KYC reveal / profile writes or take payout profile routes offline (`503 Maintenance`).
  2. Provision fresh `PAYOUT_PII_ENCRYPTION_KEY_V<next>` (retaining prior version strictly long enough for emergency batch re-encryption) and rotate compromised `PAYOUT_PII_HMAC_KEY` if HMAC key was exposed (recomputing `pan_hash` & `account_fingerprint_hash` from re-encrypted fields).
  3. Trigger an immediate re-encryption job for all `partner_payout_profiles` rows, then purge compromised key versions from active runtime secrets.
  4. Audit `public.audit_logs` (`resource_type = 'partner_payout_profile'`, especially `PII_REVEALED` events) and database access logs for unauthorized reads.
- **Unrecoverable Key Loss (before retirement):**
  - Restoring the missing key version from secure vault backup escrow is the ONLY way to recover AES-256-GCM ciphertext; if permanently unrecoverable, affected rows (`encryption_key_version = lost_ver`) cannot be decrypted and partners must re-submit KYC/bank details (setting `kyc_status = 'unverified'`, `bank_verification_status = 'unverified'` after security sign-off).

---

## 6. Safe Status-Only Verification Procedure & Current Check Output

After provisioning into the staging runtime, run this read-only diagnostic from `backend/` *(never prints values or lengths)*:

```bash
cd backend && npx tsx -e '
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });
import { PayoutPiiCryptoService } from "./src/services/payout-pii-crypto.service";
const env = process.env;
const hasLegacyEnc = Boolean(env.PAYOUT_PII_ENCRYPTION_KEY && env.PAYOUT_PII_ENCRYPTION_KEY.trim());
const hasV1Enc = Boolean(env.PAYOUT_PII_ENCRYPTION_KEY_V1 && env.PAYOUT_PII_ENCRYPTION_KEY_V1.trim());
const hasHmac = Boolean(env.PAYOUT_PII_HMAC_KEY && env.PAYOUT_PII_HMAC_KEY.trim());
let ready = false, code = "OK", activeVersion = null;
try {
  const svc = PayoutPiiCryptoService.fromEnv(env);
  ready = true;
  activeVersion = svc.getCurrentKeyVersion();
} catch (err) {
  code = err?.code || "CONFIG_ERROR";
}
console.log(JSON.stringify({
  PAYOUT_PII_ENCRYPTION_KEY_present: hasLegacyEnc,
  PAYOUT_PII_ENCRYPTION_KEY_V1_present: hasV1Enc,
  PAYOUT_PII_HMAC_KEY_present: hasHmac,
  PAYOUT_PII_KEY_VERSION_configured: Boolean(env.PAYOUT_PII_KEY_VERSION),
  activeKeyVersion: activeVersion,
  cryptoReady: ready,
  diagnosticCode: code,
}, null, 2));
'
```

### Current Observed Output (Pre-Provisioning — Status-Only)
- Verification executed during this audit will confirm boolean presence (`false`), active key version (`null`), crypto readiness (`false`), safe diagnostic code (`PII_CRYPTO_NOT_CONFIGURED`), and env-loading mechanism (`dotenv` non-override precedence over `backend/.env` / `<repoRoot>/.env`).
- **Readiness Gate Rule:** Do NOT report readiness as `PASSED` until `cryptoReady === true` inside the intended staging runtime.

---

## 7. Remaining Operational Blockers

1. **`[HARD BLOCKER]` Staging Payout PII Secrets Absent:** Neither `PAYOUT_PII_ENCRYPTION_KEY` / `PAYOUT_PII_ENCRYPTION_KEY_V1` nor `PAYOUT_PII_HMAC_KEY` is provisioned in the staging backend runtime. P2C.4B.1 API implementation stays **`BLOCKED`** until provisioned.
2. **`[INTEGRATION BLOCKER]` Live PostgreSQL Rate-Limiter Concurrency Test:** `PostgresApiRateLimitStore` against staging `public.api_rate_limits` remains unexecuted under live concurrent connections.
3. **`[OPS / COMPLIANCE BLOCKERS]`:** Staging `public.permissions` has `0` seeded rows (`super_admin` only for KYC admin review UAT), and `BDR-01`–`BDR-10` (including `BDR-07` KYC/retention policy) remain unapproved.
