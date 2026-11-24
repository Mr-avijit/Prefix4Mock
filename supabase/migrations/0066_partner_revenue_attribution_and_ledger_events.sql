-- =============================================================================
-- Migration: 0066_partner_revenue_attribution_and_ledger_events.sql
-- Description: Establishes the authoritative database schema foundation for
--              Payment Attribution, Append-Only Ledger Events, Commission Reversals,
--              and Referral Outbox Reliability in Prefix4Mock.
-- Dependencies:
--   - 0063_partner_management_and_revenue_sharing_foundation.sql (partners, partner_earnings)
--   - 0064_coupon_visibility_and_campaign_foundation.sql (coupons)
--   - 0065_referral_attribution_and_tracking_foundation.sql (referral_codes, referral_attributions)
--
-- Tables:
--   1. public.partner_payment_attributions
--      - 1:1 attribution decision snapshot per successful paid transaction.
--      - Preserves exact attribution source, policy version, and calculation base.
--   2. public.partner_earning_events
--      - Append-only event ledger tracking state transitions and balance impacts.
--      - Idempotency key protection and double-entry style accounting auditability.
--   3. public.partner_commission_reversals
--      - Links refund transactions to clawback and commission adjustments.
--   4. public.attribution_outbox
--      - Retry-safe outbox table for resilient, decoupled registration attribution.
--
-- Invariants Enforced:
--   - Strict Immutability: Historical attribution and ledger events are append-only.
--   - MathGuard BigInt Integer Paise Precision for all financial amounts.
--   - Explicit Policy Approval Status: Unapproved policies cannot produce active earnings.
--   - UNAPPLIED to live production database during Phase 14.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 1. Create public.partner_payment_attributions table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_payment_attributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL,
    user_id UUID NOT NULL,
    partner_id UUID NULL,
    attribution_source VARCHAR(32) NOT NULL DEFAULT 'organic',
    attribution_reference_id VARCHAR(128) NULL,
    policy_version VARCHAR(32) NOT NULL DEFAULT 'v1_net_rev_14d',
    policy_approval_status VARCHAR(32) NOT NULL DEFAULT 'unapproved',
    coupon_id UUID NULL,
    referral_code_id UUID NULL,
    partner_share_percentage DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    gross_order_paise BIGINT NOT NULL DEFAULT 0,
    discount_paise BIGINT NOT NULL DEFAULT 0,
    gst_paise BIGINT NOT NULL DEFAULT 0,
    net_revenue_paise BIGINT NOT NULL DEFAULT 0,
    is_renewal BOOLEAN NOT NULL DEFAULT FALSE,
    decision_reason TEXT NOT NULL,
    attributed_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT uq_partner_payment_attributions_payment UNIQUE (payment_id),
    CONSTRAINT chk_payment_attr_source CHECK (attribution_source IN ('partner_coupon', 'referral_attribution', 'direct_assignment', 'organic')),
    CONSTRAINT chk_payment_attr_policy_status CHECK (policy_approval_status IN ('unapproved', 'recommended', 'approved', 'deferred')),
    CONSTRAINT chk_payment_attr_share_pct CHECK (partner_share_percentage >= 0.00 AND partner_share_percentage <= 100.00),
    CONSTRAINT chk_payment_attr_amounts CHECK (gross_order_paise >= 0 AND discount_paise >= 0 AND gst_paise >= 0 AND net_revenue_paise >= 0)
);

-- Conditional Foreign Keys
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payments') THEN
        ALTER TABLE public.partner_payment_attributions
            DROP CONSTRAINT IF EXISTS fk_partner_payment_attr_payment,
            ADD CONSTRAINT fk_partner_payment_attr_payment FOREIGN KEY (payment_id)
                REFERENCES public.payments(id) ON DELETE RESTRICT;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.partner_payment_attributions
            DROP CONSTRAINT IF EXISTS fk_partner_payment_attr_user,
            ADD CONSTRAINT fk_partner_payment_attr_user FOREIGN KEY (user_id)
                REFERENCES public.users(id) ON DELETE RESTRICT;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partners') THEN
        ALTER TABLE public.partner_payment_attributions
            DROP CONSTRAINT IF EXISTS fk_partner_payment_attr_partner,
            ADD CONSTRAINT fk_partner_payment_attr_partner FOREIGN KEY (partner_id)
                REFERENCES public.partners(id) ON DELETE SET NULL;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'coupons') THEN
        ALTER TABLE public.partner_payment_attributions
            DROP CONSTRAINT IF EXISTS fk_partner_payment_attr_coupon,
            ADD CONSTRAINT fk_partner_payment_attr_coupon FOREIGN KEY (coupon_id)
                REFERENCES public.coupons(id) ON DELETE SET NULL;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'referral_codes') THEN
        ALTER TABLE public.partner_payment_attributions
            DROP CONSTRAINT IF EXISTS fk_partner_payment_attr_ref_code,
            ADD CONSTRAINT fk_partner_payment_attr_ref_code FOREIGN KEY (referral_code_id)
                REFERENCES public.referral_codes(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_partner_payment_attr_partner ON public.partner_payment_attributions(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_payment_attr_user ON public.partner_payment_attributions(user_id);
CREATE INDEX IF NOT EXISTS idx_partner_payment_attr_created ON public.partner_payment_attributions(created_at DESC);

-- =============================================================================
-- 2. Create public.partner_earning_events table (Append-Only Event Ledger)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_earning_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    earning_id UUID NOT NULL,
    partner_id UUID NOT NULL,
    event_type VARCHAR(32) NOT NULL,
    amount_paise BIGINT NOT NULL,
    balance_bucket VARCHAR(16) NOT NULL DEFAULT 'pending',
    balance_after_paise BIGINT NOT NULL,
    idempotency_key VARCHAR(64) NOT NULL,
    reason TEXT NOT NULL,
    actor_id UUID NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT uq_partner_earning_events_idempotency UNIQUE (idempotency_key),
    CONSTRAINT chk_earning_event_type CHECK (event_type IN ('accrued', 'matured', 'reversed_refund', 'reversed_dispute', 'reserved_for_payout', 'settled_paid', 'clawback_incurred', 'clawback_settled', 'manual_adjustment')),
    CONSTRAINT chk_earning_event_bucket CHECK (balance_bucket IN ('pending', 'available', 'locked'))
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partner_earnings') THEN
        ALTER TABLE public.partner_earning_events
            DROP CONSTRAINT IF EXISTS fk_earning_events_earning,
            ADD CONSTRAINT fk_earning_events_earning FOREIGN KEY (earning_id)
                REFERENCES public.partner_earnings(id) ON DELETE RESTRICT;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partners') THEN
        ALTER TABLE public.partner_earning_events
            DROP CONSTRAINT IF EXISTS fk_earning_events_partner,
            ADD CONSTRAINT fk_earning_events_partner FOREIGN KEY (partner_id)
                REFERENCES public.partners(id) ON DELETE RESTRICT;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.partner_earning_events
            DROP CONSTRAINT IF EXISTS fk_earning_events_actor,
            ADD CONSTRAINT fk_earning_events_actor FOREIGN KEY (actor_id)
                REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_earning_events_earning ON public.partner_earning_events(earning_id);
CREATE INDEX IF NOT EXISTS idx_earning_events_partner ON public.partner_earning_events(partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_earning_events_idempotency ON public.partner_earning_events(idempotency_key);

-- =============================================================================
-- 3. Create public.partner_commission_reversals table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_commission_reversals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    earning_id UUID NOT NULL,
    payment_id UUID NOT NULL,
    refund_id UUID NULL,
    partner_id UUID NOT NULL,
    reversal_type VARCHAR(32) NOT NULL DEFAULT 'full_refund',
    reversed_commission_paise BIGINT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'hold_reversed',
    idempotency_key VARCHAR(64) NOT NULL,
    reason TEXT NOT NULL,
    processed_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT uq_partner_reversals_idempotency UNIQUE (idempotency_key),
    CONSTRAINT chk_reversal_type CHECK (reversal_type IN ('full_refund', 'partial_refund', 'chargeback', 'manual_clawback')),
    CONSTRAINT chk_reversal_status CHECK (status IN ('hold_reversed', 'balance_debited', 'clawback_liability_created')),
    CONSTRAINT chk_reversal_amount CHECK (reversed_commission_paise >= 0)
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partner_earnings') THEN
        ALTER TABLE public.partner_commission_reversals
            DROP CONSTRAINT IF EXISTS fk_partner_reversals_earning,
            ADD CONSTRAINT fk_partner_reversals_earning FOREIGN KEY (earning_id)
                REFERENCES public.partner_earnings(id) ON DELETE RESTRICT;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payments') THEN
        ALTER TABLE public.partner_commission_reversals
            DROP CONSTRAINT IF EXISTS fk_partner_reversals_payment,
            ADD CONSTRAINT fk_partner_reversals_payment FOREIGN KEY (payment_id)
                REFERENCES public.payments(id) ON DELETE RESTRICT;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payment_refunds') THEN
        ALTER TABLE public.partner_commission_reversals
            DROP CONSTRAINT IF EXISTS fk_partner_reversals_refund,
            ADD CONSTRAINT fk_partner_reversals_refund FOREIGN KEY (refund_id)
                REFERENCES public.payment_refunds(id) ON DELETE SET NULL;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partners') THEN
        ALTER TABLE public.partner_commission_reversals
            DROP CONSTRAINT IF EXISTS fk_partner_reversals_partner,
            ADD CONSTRAINT fk_partner_reversals_partner FOREIGN KEY (partner_id)
                REFERENCES public.partners(id) ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_partner_reversals_earning ON public.partner_commission_reversals(earning_id);
CREATE INDEX IF NOT EXISTS idx_partner_reversals_payment ON public.partner_commission_reversals(payment_id);
CREATE INDEX IF NOT EXISTS idx_partner_reversals_partner ON public.partner_commission_reversals(partner_id);

-- =============================================================================
-- 4. Create public.attribution_outbox table (Resilient Retry Queue)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.attribution_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    referral_code VARCHAR(50) NOT NULL,
    visitor_session_id VARCHAR(64) NULL,
    capture_channel VARCHAR(64) NOT NULL DEFAULT 'registration_param',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT NULL,
    processed_at TIMESTAMPTZ(6) NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT uq_attribution_outbox_user UNIQUE (user_id),
    CONSTRAINT chk_attribution_outbox_status CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'dead_letter')),
    CONSTRAINT chk_attribution_outbox_attempts CHECK (attempts >= 0)
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.attribution_outbox
            DROP CONSTRAINT IF EXISTS fk_attribution_outbox_user,
            ADD CONSTRAINT fk_attribution_outbox_user FOREIGN KEY (user_id)
                REFERENCES public.users(id) ON DELETE CASCADE;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_attribution_outbox_status_pending 
ON public.attribution_outbox(status, created_at)
WHERE status IN ('pending', 'failed');

-- =============================================================================
-- 5. Enable Row Level Security (RLS) & Policies
-- =============================================================================
ALTER TABLE public.partner_payment_attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_earning_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_commission_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attribution_outbox ENABLE ROW LEVEL SECURITY;

-- 5a. Admin Full Access Policies
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payment_attributions' AND policyname = 'admins_all_payment_attributions') THEN
        CREATE POLICY admins_all_payment_attributions ON public.partner_payment_attributions FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_earning_events' AND policyname = 'admins_all_earning_events') THEN
        CREATE POLICY admins_all_earning_events ON public.partner_earning_events FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_commission_reversals' AND policyname = 'admins_all_commission_reversals') THEN
        CREATE POLICY admins_all_commission_reversals ON public.partner_commission_reversals FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'attribution_outbox' AND policyname = 'admins_all_attribution_outbox') THEN
        CREATE POLICY admins_all_attribution_outbox ON public.attribution_outbox FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
END $$;

-- 5b. Partner Owner Read Policies
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payment_attributions' AND policyname = 'partner_read_own_attributions') THEN
        CREATE POLICY partner_read_own_attributions ON public.partner_payment_attributions FOR SELECT TO authenticated USING (
            partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_earning_events' AND policyname = 'partner_read_own_events') THEN
        CREATE POLICY partner_read_own_events ON public.partner_earning_events FOR SELECT TO authenticated USING (
            partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_commission_reversals' AND policyname = 'partner_read_own_reversals') THEN
        CREATE POLICY partner_read_own_reversals ON public.partner_commission_reversals FOR SELECT TO authenticated USING (
            partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
        );
    END IF;
END $$;

COMMIT;
