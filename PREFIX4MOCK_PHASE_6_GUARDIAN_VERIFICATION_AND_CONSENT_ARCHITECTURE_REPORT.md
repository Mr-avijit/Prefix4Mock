# PREFIX4MOCK — PHASE 6 AUDIT REPORT
# GUARDIAN VERIFICATION & CONSENT ARCHITECTURE

**Status:** PASS WITH DOCUMENTED LIMITATIONS  
**Phase:** 6 — Guardian Verification & Consent Architecture  
**Author:** Senior Software Architect, Security Engineer, Privacy Engineer, QA Lead  
**Date of Audit & Execution:** 2026-11-25  
**Canonical Reference:** `PREFIX4MOCK_PHASE_6_GUARDIAN_VERIFICATION_AND_CONSENT_ARCHITECTURE_REPORT.md`

---

## 1. EXECUTIVE SUMMARY

Phase 6 establishes a secure, auditable, privacy-conscious foundation for parental and legal guardian verification and explicit consent for users authoritatively classified as **MINOR** under the Phase 5 Age Classification Architecture (`user_profiles.date_of_birth`).

### Core Accomplishments
1. **Authoritative Age Gates**:
   - `ADULT` accounts ($\ge 18$) are strictly prevented from entering the guardian workflow (`FORBIDDEN_ADULT`).
   - `AGE_UNKNOWN` accounts (missing DOB) are provided non-restrictive guidance requiring DOB entry (`AGE_UNKNOWN_DOB_REQUIRED`) with zero account or subscription locks.
   - `MINOR` accounts ($< 18$) are permitted to initiate guardian contact verification and record explicit consent.
   - Client-submitted age claims (`isAdult`, `isMinor`, `ageClassification`, `guardianRequired`) are discarded and ignored.
2. **Contact Verification Separate from Consent**:
   - Contact verification (via 6-digit cryptographic OTP) confirms the authenticity of the guardian's contact channel and transitions the workflow strictly to `GUARDIAN_CONTACT_VERIFIED`.
   - Contact verification **does NOT** automatically grant consent.
   - Explicit affirmative guardian consent is recorded separately under tracked policy version `POL-GUARDIAN-CONSENT-2026.1`.
3. **Cryptographic OTP Security**:
   - Server-generated 6-digit numeric OTPs.
   - HMAC-SHA256 hashing using server secrets and per-challenge cryptographic salts (`crypto.randomBytes(16)`).
   - Timing-safe comparison (`crypto.timingSafeEqual`) preventing timing side-channel attacks.
   - Resend cooldown enforced (60 seconds) and challenge expiration enforced (10 minutes).
   - Attempt limit enforced (5 maximum attempts before challenge lockout).
   - Anti-replay protection prevents reuse of consumed challenges.
4. **Consent Policy Versioning & Revocation**:
   - Active policy version: `POL-GUARDIAN-CONSENT-2026.1`.
   - Explicit consent creation captures guardian affirmation, verification references, timestamp, and audit metadata.
   - Explicit revocation workflow transitions state to `CONSENT_REVOKED`, captures reason and timestamp, while preserving original consent history immutably for audit and legal compliance.
5. **Privacy & Redaction**:
   - Application logger and redactor (`backend/src/utils/redactor.ts`) updated to mask guardian contact details (`guardian_email`, `guardian_phone`, `contact_target`).
   - Plaintext OTPs, salts, and secret hashes are never exposed in API responses or production logs.
6. **Admin Observability**:
   - Admin user inspection exposes operational status (state, masked contact, policy version, timestamps) without revealing OTPs, salts, or security hashes.
   - Administrators cannot unilaterally or silently grant consent on behalf of a guardian.
7. **Testing & Regression**:
   - Phase 6 Test Suite: **27 / 27 PASSED (100%)**.
   - TypeScript Compilation (`backend` & `frontend`): **0 errors (Exit code 0)**.
   - Regression Suites (Phases 1, 2, 4, 5): **158 / 158 total test assertions passed (100%)**.

---

## 2. STRICT PHASE SCOPE & BOUNDARIES

### In Scope
- Repository architecture audit of existing verification, OTP, and consent systems.
- Guardian relationship information architecture (`guardian_relationships`).
- Contact verification challenge architecture (`guardian_verifications`).
- Explicit consent records (`guardian_consents`) and immutable audit trail (`guardian_consent_audit_logs`).
- Verification provider abstraction (`IVerificationDeliveryProvider`) with controlled mock provider.
- State machine modeling all 8 lifecycle states.
- Secure backend APIs (`/api/guardian/initiate`, `/api/guardian/resend`, `/api/guardian/verify`, `/api/guardian/status`, `/api/guardian/consent`, `/api/guardian/revoke`).
- Admin observability endpoint (`/api/admin/users/:id/guardian-status`).
- Frontend UX card for minor users in Student and Aspirant profile dashboards (`GuardianConsentCard.tsx`).
- Unit and integration test suite (`test-phase6-guardian-verification-consent.ts`).

### Out of Scope (Strict Phase Boundaries)
- **NO** subscription enforcement for minors (deferred to Phase 7).
- **NO** payment or checkout restrictions for minors (deferred to Phase 7).
- **NO** mock or quiz entitlement locks based on guardian consent.
- **NO** account suspension or assessment interruption.
- **NO** financial policy approval (POL-001 through POL-030 remain unapproved, liability remains ₹0.00 / 0n paise).
- **NO** real external SMS or email dispatch without explicit approved provider configuration.
- **NO** remote database execution or local PostgreSQL installation (Phases 23/24 deferred).

---

## 3. PRE-IMPLEMENTATION AUDIT FINDINGS

| Component / Subsystem | Existing State | Audit Finding | Phase 6 Action |
| :--- | :--- | :--- | :--- |
| **Age Engine** | `AgeClassificationService` | Evaluates `ADULT` ($\ge 18$), `MINOR` ($< 18$), `AGE_UNKNOWN`. | Reused authoritatively for guardian eligibility gating. |
| **Canonical DOB Store** | `user_profiles.date_of_birth` | Stores date-only `DATE` in PostgreSQL. | Preserved as sole DOB authority. |
| **Auth OTP Infrastructure** | `auth_otps` & `OtpService` | Specific to user signin, signup, and recovery; tightly coupled to `public.create_backend_otp_challenge` and email only. | Created dedicated `GuardianVerificationService` with provider abstraction supporting both email and phone channels. |
| **Legal/Consent Tables** | `oauth_consents` | Dedicated solely to OAuth scopes. | Created normalized `guardian_consents` and `guardian_relationships` schema artifact. |
| **Sensitive Redaction** | `backend/src/utils/redactor.ts` | Matched `email`, `phone`, `password`, `dob`, `otp`. | Extended regexes to match `guardian_email`, `guardian_phone`, `guardian_name`, `contact_target`. |
| **Admin APIs** | `AdminUsersService.getUserById` | Returns full user profile with `age_metadata`. | Enriched with `guardian_workflow` operational metadata; added `/users/:id/guardian-status`. |
| **Frontend Profiles** | `StudentProfileClient` & `AspirantProfileClient` | Rendered age badge (`Adult (18+)` / `Minor (<18)`). | Embedded `GuardianConsentCard` displaying workflow states for minors while exempting adults. |

---

## 4. DATA MODEL DESIGN & SCHEMA ARTIFACT

### 4.1 Schema Migration Artifact
Created `supabase/migrations/0070_guardian_verification_and_consent_architecture.sql`:
1. `public.guardian_relationships`:
   - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
   - `minor_user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE`
   - `guardian_name VARCHAR(150) NOT NULL`
   - `relationship VARCHAR(50) NOT NULL CHECK (relationship IN ('parent', 'legal_guardian', 'authorized_representative'))`
   - `contact_email VARCHAR(320)`
   - `contact_phone VARCHAR(30)`
   - `verification_status VARCHAR(50) NOT NULL DEFAULT 'NOT_STARTED'`
   - `verified_at TIMESTAMPTZ`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
2. `public.guardian_verifications`:
   - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
   - `relationship_id UUID NOT NULL REFERENCES public.guardian_relationships(id) ON DELETE CASCADE`
   - `minor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE`
   - `contact_target VARCHAR(320) NOT NULL`
   - `contact_type VARCHAR(20) NOT NULL CHECK (contact_type IN ('email', 'phone'))`
   - `otp_hash VARCHAR(64) NOT NULL`
   - `salt VARCHAR(32) NOT NULL`
   - `expires_at TIMESTAMPTZ NOT NULL`
   - `attempt_count INT NOT NULL DEFAULT 0`
   - `max_attempts INT NOT NULL DEFAULT 5`
   - `resend_available_at TIMESTAMPTZ NOT NULL`
   - `consumed_at TIMESTAMPTZ`
   - `invalidated_at TIMESTAMPTZ`
   - `ip_hash VARCHAR(64)`
   - `user_agent_hash VARCHAR(64)`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
3. `public.guardian_consents`:
   - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
   - `relationship_id UUID NOT NULL REFERENCES public.guardian_relationships(id) ON DELETE CASCADE`
   - `minor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE`
   - `policy_version VARCHAR(50) NOT NULL`
   - `consent_status VARCHAR(50) NOT NULL CHECK (consent_status IN ('CONSENT_GRANTED', 'CONSENT_REVOKED'))`
   - `consent_action VARCHAR(50) NOT NULL CHECK (consent_action IN ('GRANT', 'REVOKE'))`
   - `granted_at TIMESTAMPTZ`
   - `revoked_at TIMESTAMPTZ`
   - `revocation_reason VARCHAR(255)`
   - `verification_id UUID REFERENCES public.guardian_verifications(id) ON DELETE SET NULL`
   - `evidence_metadata JSONB NOT NULL DEFAULT '{}'::jsonb`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
4. `public.guardian_consent_audit_logs`:
   - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
   - `minor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE`
   - `relationship_id UUID REFERENCES public.guardian_relationships(id) ON DELETE SET NULL`
   - `consent_id UUID REFERENCES public.guardian_consents(id) ON DELETE SET NULL`
   - `action VARCHAR(100) NOT NULL`
   - `actor_user_id UUID NOT NULL`
   - `actor_role VARCHAR(50) NOT NULL`
   - `ip_hash VARCHAR(64)`
   - `details JSONB NOT NULL DEFAULT '{}'::jsonb`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### 4.2 Prisma Schema Validation
Models added to `backend/prisma/schema.prisma` within the `public` multi-schema block. Validated via:
`DATABASE_URL="..." npx prisma validate --schema backend/prisma/schema.prisma` -> **The schema is valid**.

---

## 5. GUARDIAN VERIFICATION STATE MACHINE

```
   [ NOT_STARTED ]
          │
          │ (initiateVerification)
          ▼
 [ GUARDIAN_CONTACT_PENDING ] ──────────────► [ VERIFICATION_EXPIRED ] (TTL = 10m)
          │                                            │
          │ (verifyOtp - valid code)                   │ (re-initiate / resend)
          ▼                                            ▼
 [ GUARDIAN_CONTACT_VERIFIED ] ◄───────────────────────┘
          │
          │ (affirmative submitConsent)
          ▼
   [ CONSENT_GRANTED ]
          │
          │ (revokeConsent)
          ▼
   [ CONSENT_REVOKED ]
          │
          │ (re-initiate / re-grant)
          ▼
   [ CONSENT_GRANTED ]
```

### Invalid Transitions Rejected
- Transitioning from `NOT_STARTED` directly to `CONSENT_GRANTED` -> **Rejected (VERIFICATION_REQUIRED)**.
- Transitioning from `GUARDIAN_CONTACT_PENDING` directly to `CONSENT_GRANTED` without OTP verification -> **Rejected (VERIFICATION_REQUIRED)**.
- Transitioning from `VERIFICATION_FAILED` (lockout after 5 attempts) to `CONSENT_GRANTED` -> **Rejected (VERIFICATION_REQUIRED)**.
- Submitting consent without affirmative agreement checkbox checked -> **Rejected (AFFIRMATIVE_ACTION_REQUIRED)**.

---

## 6. API ARCHITECTURE & SECURITY

| Route | Method | Access Guard | Ownership / IDOR Defense | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `/api/guardian/initiate` | POST | `authenticateToken` | `req.body.minorUserId === req.user.id` | Register guardian contact, generate OTP challenge |
| `/api/guardian/resend` | POST | `authenticateToken` | `req.body.minorUserId === req.user.id` | Resend OTP challenge respecting 60s cooldown |
| `/api/guardian/verify` | POST | `authenticateToken` | `req.body.minorUserId === req.user.id` | Verify 6-digit OTP code against active challenge |
| `/api/guardian/status` | GET | `authenticateToken` | Scoped strictly to `req.user.id` | Retrieve masked status, challenge timers, consent state |
| `/api/guardian/consent` | POST | `authenticateToken` | `req.body.minorUserId === req.user.id` | Submit affirmative consent under `POL-GUARDIAN-CONSENT-2026.1` |
| `/api/guardian/revoke` | POST | `authenticateToken` | `req.body.minorUserId === req.user.id` | Record explicit consent revocation |
| `/api/admin/users/:id/guardian-status` | GET | `requireAdmin` | Admin role verification | Read-only operational observability (no OTPs or secrets) |

### API Security Invariants
- **IDOR Defense**: All mutating and query endpoints enforce `minorUserId === req.user.id`. Submissions attempting cross-user manipulation return `403 Forbidden`.
- **Zero Secret Exposure**: Status responses return masked contacts (`jo***@example.com`, `******3210`) and timestamps. Plaintext OTPs, salts, and secret hashes are never sent in response payloads.
- **Timing Safe**: OTP comparison uses `crypto.timingSafeEqual`.
- **Rate-Limited**: Rapid resend attempts within 60 seconds return `429 Too Many Requests (COOLDOWN_ACTIVE)`.

---

## 7. FRONTEND UX FOR MINOR USERS

Component: `frontend/components/dashboard/guardian/GuardianConsentCard.tsx`
Embedded in:
- `frontend/components/dashboard/student/StudentProfileClient.tsx`
- `frontend/components/dashboard/aspirant/AspirantProfileClient.tsx`

### User Experience Behavior
1. **Adult Users (`ADULT`)**:
   - `GuardianConsentCard` returns `null`. Adult users are completely unprompted and unaffected.
2. **Age Unknown Users (`AGE_UNKNOWN`)**:
   - Renders a non-intrusive informational notice explaining that a date of birth may be required for future guardian features. No access restrictions or forced redirects.
3. **Minor Users (`MINOR`)**:
   - Renders interactive lifecycle card:
     - Form to register Guardian Name, Relationship (`parent`, `legal_guardian`, `authorized_representative`), and Contact method (Email or Mobile Phone).
     - Verification input for 6-digit code with attempts remaining counter and resend cooldown countdown.
     - Contact Verified badge with explicit consent affirmation checkbox and policy version display (`POL-GUARDIAN-CONSENT-2026.1`).
     - Active consent display with option to revoke consent through confirmation modal.
     - Revocation status display with option to re-grant.

---

## 8. TEST EXECUTION RESULTS

### 8.1 Scoped Phase 6 Test Suite
File: `backend/src/tests/test-phase6-guardian-verification-consent.ts`

| Test Case | Category | Expected Outcome | Execution Result |
| :--- | :--- | :--- | :--- |
| Case 01 | Age Gate | Adult forbidden from initiating verification | **PASS** |
| Case 02 | Age Gate | AGE_UNKNOWN cannot initiate verification; requires DOB | **PASS** |
| Case 03 | Age Gate | Minor permitted to initiate guardian verification | **PASS** |
| Case 04 | Age Gate | Client age claims cannot override adult DOB | **PASS** |
| Case 05 | Validation | Guardian name minimum 2 chars required | **PASS** |
| Case 06 | Validation | Valid relationship type required | **PASS** |
| Case 07 | Validation | At least one contact method required | **PASS** |
| Case 08 | Validation | Malformed email rejected | **PASS** |
| Case 09 | Validation | Malformed phone rejected | **PASS** |
| Case 10 | State Machine | Initiation transitions state to GUARDIAN_CONTACT_PENDING | **PASS** |
| Case 11 | Rate Limit | Resend within 60s cooldown rejected with COOLDOWN_ACTIVE | **PASS** |
| Case 12 | OTP Verify | Valid 6-digit OTP transitions state to GUARDIAN_CONTACT_VERIFIED | **PASS** |
| Case 13 | Separation | Verified OTP does not automatically grant consent | **PASS** |
| Case 14 | Security | Incorrect OTP decrements remaining attempts | **PASS** |
| Case 15 | Security | 5 incorrect attempts triggers MAX_ATTEMPTS_EXCEEDED lockout | **PASS** |
| Case 16 | Anti-Replay | Consumed challenge cannot be replayed | **PASS** |
| Case 17 | Consent Gate | Consent rejected without prior contact verification | **PASS** |
| Case 18 | Consent Gate | Consent rejected without affirmative agreement | **PASS** |
| Case 19 | Explicit Consent | Affirmative consent transitions state to CONSENT_GRANTED | **PASS** |
| Case 20 | Idempotency | Duplicate consent submission under same policy is idempotent | **PASS** |
| Case 21 | Revocation | Explicit revocation transitions state to CONSENT_REVOKED | **PASS** |
| Case 22 | Immutability | Revocation creates audit record; preserves original consent | **PASS** |
| Case 23 | Redaction | Guardian email & phone masked in redactor utility | **PASS** |
| Case 24 | Privacy | Status response never exposes raw OTP, hashes, or salts | **PASS** |
| Case 25 | Admin Obs | Admin can inspect status without accessing secrets | **PASS** |
| Case 26 | Entitlements | Phase 6 does not alter user subscription/entitlements | **PASS** |
| Case 27 | Financial Safety | Liability = ₹0.00, policies unapproved, payouts disabled | **PASS** |

**Phase 6 Suite Result: 27 / 27 PASSED (100%)**

---

### 8.2 Prior Phase Regression Validation

| Suite | Focus | Assertions | Result |
| :--- | :--- | :--- | :--- |
| `test-phase5-dob-age-classification.ts` | DOB validation, civil leap-year, calendar boundary | 26 | **PASS (26/26)** |
| `test-phase4-billing-grace-period.ts` | Billing grace period, payment retries, webhook idempotency | 26 | **PASS (26/26)** |
| `test-phase2-user-system-security.ts` | Role boundaries, session security, IDOR protection | 49 | **PASS (49/49)** |
| `test-phase1-admin-profile-approval-sync.ts` | Profile persistence, expert approval sync, bulk revocation | 30 | **PASS (30/30)** |
| **Combined Test Executions** | **All Scoped Phases (1, 2, 4, 5, 6)** | **158** | **PASS (158/158)** |

---

### 8.3 TypeScript Compilation Checks
- Backend: `tsc --noEmit -p backend/tsconfig.json` -> **0 errors**
- Frontend: `tsc --noEmit -p frontend/tsconfig.json` -> **0 errors**

---

## 9. PLATFORM & FINANCIAL SAFETY INVARIANTS

| Invariant | Required Value | Verified Runtime Value | Status |
| :--- | :--- | :--- | :--- |
| `masterPolicyApproved` | `false` | `false` | **VERIFIED** |
| `commissionActivation` | `false` | `false` | **VERIFIED** |
| `activationAllowed` | `false` | `false` | **VERIFIED** |
| `payoutEnabled` | `false` | `false` | **VERIFIED** |
| Policies POL-001..030 | Unapproved | Unapproved | **VERIFIED** |
| Total Platform Liability | ₹0.00 / `0n` paise | `0n` paise | **VERIFIED** |
| Phase 23 / 24 Status | Deferred | Deferred (No local Postgres, no remote Supabase migrations executed) | **VERIFIED** |
| Git Safety | Clean tree on `main` | Zero commits, rebases, or destructive git actions | **VERIFIED** |

---

## 10. DOCUMENTED LIMITATIONS & DEFERRED DECISIONS

1. **External Delivery Provider Integration**:
   - `MockVerificationDeliveryProvider` is utilized for test execution and local development.
   - Live SMS gateway (e.g. Twilio, MSG91) or production transactional email delivery for guardian OTPs requires explicit provider selection, API keys, and approved rate-limit budgets in a future deployment phase.
2. **Database Migration Execution**:
   - In accordance with Section 17, remote database migrations to Supabase remain deferred (Phases 23/24).
   - Migration file `0070_guardian_verification_and_consent_architecture.sql` is prepared, validated in Prisma schema, and ready for execution during a scheduled maintenance window.
3. **Legal Policy Language**:
   - Placeholder policy version `POL-GUARDIAN-CONSENT-2026.1` is tracked. Jurisdictional legal review of full-text terms remains a product/legal decision.
4. **Phase 7 Minor Subscription/Entitlement Enforcement**:
   - In accordance with Section 1 & Section 23, zero minor subscription restrictions, checkout locks, or quiz quota locks were implemented. Phase 7 will evaluate minor access policies based on the verified consent records established here.

---

## 11. FINAL READINESS ASSESSMENT

Phase 6 has achieved **PASS WITH DOCUMENTED LIMITATIONS**. The guardian verification and explicit consent foundation is fully implemented, strictly tested, type-safe, privacy-preserving, and decoupled from future subscription enforcement. All safety invariants remain intact.
