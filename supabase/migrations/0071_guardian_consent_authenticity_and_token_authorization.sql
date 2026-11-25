-- =============================================================================
-- Migration 0071: Guardian Consent Authenticity & Token Authorization
-- Prefix4Mock Phase 6.1: Separate Guardian Authorization Token & Action Architecture
-- =============================================================================

-- 1. Create Guardian Consent Authorization Tokens Table
CREATE TABLE IF NOT EXISTS public.guardian_consent_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    relationship_id UUID NOT NULL REFERENCES public.guardian_relationships(id) ON DELETE CASCADE,
    minor_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    policy_version VARCHAR(50) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    invalidated_at TIMESTAMPTZ,
    consumed_action VARCHAR(50) CHECK (consumed_action IN ('GRANT', 'DECLINE', 'REVOKE')),
    ip_hash VARCHAR(64),
    user_agent_hash VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guardian_consent_tokens_hash ON public.guardian_consent_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_guardian_consent_tokens_minor ON public.guardian_consent_tokens(minor_user_id);
CREATE INDEX IF NOT EXISTS idx_guardian_consent_tokens_rel ON public.guardian_consent_tokens(relationship_id);
CREATE INDEX IF NOT EXISTS idx_guardian_consent_tokens_expiry ON public.guardian_consent_tokens(expires_at);

-- 2. Enhance Guardian Consents Table to reference Consent Token and support DECLINE
ALTER TABLE public.guardian_consents 
    ADD COLUMN IF NOT EXISTS consent_token_id UUID REFERENCES public.guardian_consent_tokens(id) ON DELETE SET NULL;

-- Update constraints on guardian_consents to allow CONSENT_DECLINED
ALTER TABLE public.guardian_consents DROP CONSTRAINT IF EXISTS guardian_consents_consent_status_check;
ALTER TABLE public.guardian_consents 
    ADD CONSTRAINT chk_guardian_consents_status 
    CHECK (consent_status IN ('CONSENT_GRANTED', 'CONSENT_DECLINED', 'CONSENT_REVOKED'));

ALTER TABLE public.guardian_consents DROP CONSTRAINT IF EXISTS guardian_consents_consent_action_check;
ALTER TABLE public.guardian_consents 
    ADD CONSTRAINT chk_guardian_consents_action 
    CHECK (consent_action IN ('GRANT', 'DECLINE', 'REVOKE'));

-- 3. Enhance Guardian Relationships Table verification_status constraints to encompass full state machine
ALTER TABLE public.guardian_relationships DROP CONSTRAINT IF EXISTS guardian_relationships_verification_status_check;
ALTER TABLE public.guardian_relationships 
    ADD CONSTRAINT chk_guardian_relationships_status 
    CHECK (
        verification_status IN (
            'NOT_STARTED',
            'GUARDIAN_CONTACT_PENDING',
            'GUARDIAN_CONTACT_VERIFIED',
            'CONSENT_PENDING',
            'CONSENT_GRANTED',
            'CONSENT_DECLINED',
            'CONSENT_REVOKED',
            'VERIFICATION_EXPIRED',
            'VERIFICATION_FAILED'
        )
    );
