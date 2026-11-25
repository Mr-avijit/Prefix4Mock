-- =============================================================================
-- Migration: 0072_minor_subscription_and_entitlement_enforcement.sql
-- Description: Creates minor_subscription_policies table for server-authoritative
--              policy configuration and auditability for Phase 7.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.minor_subscription_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_code VARCHAR(64) NOT NULL UNIQUE DEFAULT 'DEFAULT_MINOR_POLICY',
    policy_version VARCHAR(64) NOT NULL DEFAULT 'POL-GUARDIAN-CONSENT-2026.1',
    is_enforced BOOLEAN NOT NULL DEFAULT true,
    require_consent_for_checkout BOOLEAN NOT NULL DEFAULT true,
    require_consent_for_trial BOOLEAN NOT NULL DEFAULT false,
    require_consent_for_assessment BOOLEAN NOT NULL DEFAULT false,
    allow_age_unknown_checkout BOOLEAN NOT NULL DEFAULT false,
    allow_age_unknown_trial BOOLEAN NOT NULL DEFAULT true,
    allow_age_unknown_assessment BOOLEAN NOT NULL DEFAULT true,
    description TEXT,
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Index on policy_code
CREATE INDEX IF NOT EXISTS idx_minor_subscription_policies_code 
ON public.minor_subscription_policies (policy_code);

-- Seed default minor subscription policy configuration
INSERT INTO public.minor_subscription_policies (
    policy_code,
    policy_version,
    is_enforced,
    require_consent_for_checkout,
    require_consent_for_trial,
    require_consent_for_assessment,
    allow_age_unknown_checkout,
    allow_age_unknown_trial,
    allow_age_unknown_assessment,
    description
) VALUES (
    'DEFAULT_MINOR_POLICY',
    'POL-GUARDIAN-CONSENT-2026.1',
    true,
    true,
    false,
    false,
    false,
    true,
    true,
    'Default server-authoritative minor subscription policy requiring guardian consent for paid checkout.'
) ON CONFLICT (policy_code) DO NOTHING;
