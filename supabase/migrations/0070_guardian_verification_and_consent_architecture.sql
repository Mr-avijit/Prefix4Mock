-- =============================================================================
-- Migration 0070: Guardian Verification & Consent Architecture
-- Prefix4Mock Phase 6: Minor User Guardian Verification & Explicit Consent
-- =============================================================================

-- 1. Guardian Relationships Table
CREATE TABLE IF NOT EXISTS public.guardian_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    minor_user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    guardian_name VARCHAR(150) NOT NULL,
    relationship VARCHAR(50) NOT NULL CHECK (relationship IN ('parent', 'legal_guardian', 'authorized_representative')),
    contact_email VARCHAR(320),
    contact_phone VARCHAR(30),
    verification_status VARCHAR(50) NOT NULL DEFAULT 'NOT_STARTED' CHECK (
        verification_status IN (
            'NOT_STARTED',
            'GUARDIAN_CONTACT_PENDING',
            'GUARDIAN_CONTACT_VERIFIED',
            'VERIFICATION_EXPIRED',
            'VERIFICATION_FAILED'
        )
    ),
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_guardian_contact CHECK (contact_email IS NOT NULL OR contact_phone IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_guardian_relationships_minor ON public.guardian_relationships(minor_user_id);
CREATE INDEX IF NOT EXISTS idx_guardian_relationships_status ON public.guardian_relationships(verification_status);

-- 2. Guardian Verifications Table (OTP Challenges & Contact Verification)
CREATE TABLE IF NOT EXISTS public.guardian_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    relationship_id UUID NOT NULL REFERENCES public.guardian_relationships(id) ON DELETE CASCADE,
    minor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    contact_target VARCHAR(320) NOT NULL,
    contact_type VARCHAR(20) NOT NULL CHECK (contact_type IN ('email', 'phone')),
    otp_hash VARCHAR(64) NOT NULL,
    salt VARCHAR(32) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempt_count INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    resend_available_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    invalidated_at TIMESTAMPTZ,
    ip_hash VARCHAR(64),
    user_agent_hash VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guardian_verifications_rel ON public.guardian_verifications(relationship_id);
CREATE INDEX IF NOT EXISTS idx_guardian_verifications_minor ON public.guardian_verifications(minor_user_id);
CREATE INDEX IF NOT EXISTS idx_guardian_verifications_expiry ON public.guardian_verifications(expires_at);

-- 3. Guardian Consents Table (Explicit Consent Records)
CREATE TABLE IF NOT EXISTS public.guardian_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    relationship_id UUID NOT NULL REFERENCES public.guardian_relationships(id) ON DELETE CASCADE,
    minor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    policy_version VARCHAR(50) NOT NULL,
    consent_status VARCHAR(50) NOT NULL CHECK (consent_status IN ('CONSENT_GRANTED', 'CONSENT_REVOKED')),
    consent_action VARCHAR(50) NOT NULL CHECK (consent_action IN ('GRANT', 'REVOKE')),
    granted_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    revocation_reason VARCHAR(255),
    verification_id UUID REFERENCES public.guardian_verifications(id) ON DELETE SET NULL,
    ip_hash VARCHAR(64),
    user_agent_hash VARCHAR(64),
    evidence_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guardian_consents_minor ON public.guardian_consents(minor_user_id);
CREATE INDEX IF NOT EXISTS idx_guardian_consents_rel ON public.guardian_consents(relationship_id);
CREATE INDEX IF NOT EXISTS idx_guardian_consents_status ON public.guardian_consents(consent_status);

-- 4. Guardian Consent Audit Logs Table (Immutable Audit Trail)
CREATE TABLE IF NOT EXISTS public.guardian_consent_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    minor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    relationship_id UUID REFERENCES public.guardian_relationships(id) ON DELETE SET NULL,
    consent_id UUID REFERENCES public.guardian_consents(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    actor_user_id UUID NOT NULL,
    actor_role VARCHAR(50) NOT NULL,
    ip_hash VARCHAR(64),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guardian_audit_minor ON public.guardian_consent_audit_logs(minor_user_id);
CREATE INDEX IF NOT EXISTS idx_guardian_audit_action ON public.guardian_consent_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_guardian_audit_created ON public.guardian_consent_audit_logs(created_at DESC);
