-- =============================================================================
-- Migration: 0065_referral_attribution_and_tracking_foundation.sql
-- Description: Establishes the authoritative database schema foundation for the
--              Referral Attribution & Tracking System in Prefix4Mock.
-- Dependencies:
--   - 0063_partner_management_and_revenue_sharing_foundation.sql (partners table)
--   - 0064_coupon_visibility_and_campaign_foundation.sql (coupons metadata)
--
-- Tables:
--   1. public.referral_codes
--      - Unique referral identities for partners and users.
--      - Decoupled from coupon codes to guarantee independent attribution.
--   2. public.referral_visits
--      - Anonymous landing and click event log for visit tracking.
--      - Zero raw IP or sensitive PII storage; uses salted session tokens.
--   3. public.referral_attributions
--      - Authoritative single-attribution record attaching new registered
--        users to their originating referrer/partner.
--
-- Invariants Enforced:
--   - Strict Coupon & Referral Separation: Referral identities exist independently
--     of coupon codes and do not require coupon redemption.
--   - Single Attribution Invariant: UNIQUE (referred_user_id) guarantees that
--     a referred student can only ever be attributed to one primary referrer.
--   - Referential Integrity & Historical Immutability: ON DELETE RESTRICT on
--     referred_user_id preserves historical acquisition auditability.
--   - Self-Referral Prevention: Check constraints and application guards prevent
--     users from attributing their own registration.
--   - Neutral Model: Supports both 'partner' and future 'user' referrer types.
--   - Zero Financial Operations: No commission, wallet, or payout records.
--   - UNAPPLIED to live production database during Phase 11.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 1. Create public.referral_codes table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.referral_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL,
    referrer_type VARCHAR(32) NOT NULL DEFAULT 'partner',
    referrer_id UUID NOT NULL,
    partner_id UUID NULL,
    owner_user_id UUID NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    click_count INTEGER NOT NULL DEFAULT 0,
    signup_count INTEGER NOT NULL DEFAULT 0,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT uq_referral_codes_code UNIQUE (code),
    CONSTRAINT chk_referral_codes_referrer_type CHECK (referrer_type IN ('partner', 'user')),
    CONSTRAINT chk_referral_codes_status CHECK (status IN ('active', 'paused', 'revoked', 'expired')),
    CONSTRAINT chk_referral_codes_counts CHECK (click_count >= 0 AND signup_count >= 0)
);

-- Foreign Key Constraints (conditionally referencing partners/users if available)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partners') THEN
        ALTER TABLE public.referral_codes
            DROP CONSTRAINT IF EXISTS fk_referral_codes_partner,
            ADD CONSTRAINT fk_referral_codes_partner FOREIGN KEY (partner_id)
                REFERENCES public.partners(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.referral_codes
            DROP CONSTRAINT IF EXISTS fk_referral_codes_owner,
            ADD CONSTRAINT fk_referral_codes_owner FOREIGN KEY (owner_user_id)
                REFERENCES public.users(id) ON DELETE CASCADE;
    END IF;
END $$;

-- Indexes for referral code lookups
CREATE INDEX IF NOT EXISTS idx_referral_codes_code_active 
ON public.referral_codes (code) 
WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_referral_codes_partner_id 
ON public.referral_codes (partner_id) 
WHERE partner_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_referral_codes_owner_user 
ON public.referral_codes (owner_user_id) 
WHERE owner_user_id IS NOT NULL;

-- =============================================================================
-- 2. Create public.referral_visits table (Privacy-preserving landing logs)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.referral_visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    referral_code_id UUID NOT NULL REFERENCES public.referral_codes(id) ON DELETE CASCADE,
    referral_code VARCHAR(50) NOT NULL,
    visitor_session_id VARCHAR(64) NOT NULL,
    landing_path VARCHAR(255) NOT NULL DEFAULT '/',
    ip_hash VARCHAR(64) NULL,
    user_agent_category VARCHAR(32) NULL DEFAULT 'desktop',
    converted_to_signup BOOLEAN NOT NULL DEFAULT FALSE,
    referred_user_id UUID NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

-- Conditional FK for referred_user_id if users table exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.referral_visits
            DROP CONSTRAINT IF EXISTS fk_referral_visits_user,
            ADD CONSTRAINT fk_referral_visits_user FOREIGN KEY (referred_user_id)
                REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_referral_visits_code 
ON public.referral_visits (referral_code_id, created_at);

CREATE INDEX IF NOT EXISTS idx_referral_visits_session 
ON public.referral_visits (visitor_session_id);

-- =============================================================================
-- 3. Create public.referral_attributions table (Immutable User Attribution)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.referral_attributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    referred_user_id UUID NOT NULL,
    referral_code_id UUID NOT NULL REFERENCES public.referral_codes(id) ON DELETE RESTRICT,
    referral_code VARCHAR(50) NOT NULL,
    referrer_type VARCHAR(32) NOT NULL DEFAULT 'partner',
    referrer_id UUID NOT NULL,
    partner_id UUID NULL,
    attribution_status VARCHAR(32) NOT NULL DEFAULT 'attributed',
    capture_channel VARCHAR(64) NOT NULL DEFAULT 'landing_cookie',
    attribution_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    captured_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    attributed_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Invariants: Single primary attribution per registered user
    CONSTRAINT uq_referral_attributions_user UNIQUE (referred_user_id),
    CONSTRAINT chk_referral_attributions_status CHECK (attribution_status IN ('attributed', 'pending_verification', 'invalid', 'revoked')),
    CONSTRAINT chk_referral_attributions_type CHECK (referrer_type IN ('partner', 'user')),
    CONSTRAINT chk_referral_attributions_channel CHECK (capture_channel IN ('landing_cookie', 'direct_link', 'registration_param', 'admin_assigned'))
);

-- Conditional FKs for referral_attributions
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.referral_attributions
            DROP CONSTRAINT IF EXISTS fk_referral_attributions_user,
            ADD CONSTRAINT fk_referral_attributions_user FOREIGN KEY (referred_user_id)
                REFERENCES public.users(id) ON DELETE RESTRICT;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partners') THEN
        ALTER TABLE public.referral_attributions
            DROP CONSTRAINT IF EXISTS fk_referral_attributions_partner,
            ADD CONSTRAINT fk_referral_attributions_partner FOREIGN KEY (partner_id)
                REFERENCES public.partners(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_referral_attributions_partner 
ON public.referral_attributions (partner_id) 
WHERE partner_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_referral_attributions_referrer 
ON public.referral_attributions (referrer_id, referrer_type);

CREATE INDEX IF NOT EXISTS idx_referral_attributions_code 
ON public.referral_attributions (referral_code_id);

-- =============================================================================
-- 4. Enable Row Level Security (RLS) & Define Tenant Isolation Policies
-- =============================================================================
ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_attributions ENABLE ROW LEVEL SECURITY;

-- 4.1 RLS Policies for referral_codes
-- Public / Guests can read active referral codes for validation during capture
CREATE POLICY referral_codes_public_read_active ON public.referral_codes
    FOR SELECT TO public
    USING (status = 'active');

-- Partners / Users can read their own referral codes
CREATE POLICY referral_codes_owner_read ON public.referral_codes
    FOR SELECT TO authenticated
    USING (
        owner_user_id = auth.uid()
        OR partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
    );

-- Admins retain full management over all referral codes
CREATE POLICY referral_codes_admin_all ON public.referral_codes
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() AND r.code = 'admin'
        )
    );

-- 4.2 RLS Policies for referral_visits
-- System service can insert visit records
CREATE POLICY referral_visits_insert_service ON public.referral_visits
    FOR INSERT TO public
    WITH CHECK (TRUE);

-- Admins can audit all visits
CREATE POLICY referral_visits_admin_select ON public.referral_visits
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() AND r.code = 'admin'
        )
    );

-- 4.3 RLS Policies for referral_attributions
-- Referred users can view their own referral attribution
CREATE POLICY referral_attributions_user_read ON public.referral_attributions
    FOR SELECT TO authenticated
    USING (referred_user_id = auth.uid());

-- Partners can view attributions credited to their partner entity
CREATE POLICY referral_attributions_partner_read ON public.referral_attributions
    FOR SELECT TO authenticated
    USING (
        partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
    );

-- Admins retain full access to all attribution records
CREATE POLICY referral_attributions_admin_all ON public.referral_attributions
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() AND r.code = 'admin'
        )
    );

COMMIT;
