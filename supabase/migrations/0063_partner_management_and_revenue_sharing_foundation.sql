-- =============================================================================
-- Migration: 0063_partner_management_and_revenue_sharing_foundation.sql
-- Description: Establishes the authoritative database schema foundation for the
--              Partner Management & Revenue Sharing System in Prefix4Mock.
-- Tables:
--   1. public.partners         - Dedicated partner entity/designation (1:1 with users)
--   2. public.partner_coupons  - Mapping model linking promo coupons to partner owners
--   3. public.partner_payouts  - Disbursement and settlement ledger for partner revenue
--   4. public.partner_earnings - Immutable financial ledger recording payment commission
--
-- Invariants Enforced:
--   - Zero modification to existing core UserRole enum or role-switching mechanisms.
--   - Integer paise precision (BigInt) for all monetary fields adhering to MathGuard.
--   - Immutability of financial history: ON DELETE RESTRICT on financial relations.
--   - Single-partner attribution invariant: UNIQUE (coupon_id) and UNIQUE (payment_id).
--   - Historical share percentage snapshot on every earning record.
--   - Comprehensive Check Constraints for valid ranges, statuses, and sources.
--   - Row Level Security (RLS) enabled on all tables with Admin & Owner policies.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 1. Create public.partners table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    partner_code VARCHAR(50) NOT NULL,
    display_name VARCHAR(150) NOT NULL,
    contact_email VARCHAR(320) NOT NULL,
    contact_phone VARCHAR(20) NULL,
    share_percentage DECIMAL(5, 2) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    bank_account_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    notes TEXT NULL,
    created_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_partners_user_id UNIQUE (user_id),
    CONSTRAINT uq_partners_partner_code UNIQUE (partner_code),
    CONSTRAINT chk_partner_code_not_empty CHECK (length(trim(partner_code)) > 0),
    CONSTRAINT chk_display_name_not_empty CHECK (length(trim(display_name)) > 0),
    CONSTRAINT chk_share_percentage_range CHECK (share_percentage >= 0.00 AND share_percentage <= 100.00),
    CONSTRAINT chk_partner_status CHECK (status IN ('active', 'paused', 'suspended', 'terminated'))
);

-- Indexes for public.partners
CREATE INDEX IF NOT EXISTS idx_partners_user ON public.partners(user_id);
CREATE INDEX IF NOT EXISTS idx_partners_status ON public.partners(status);
CREATE INDEX IF NOT EXISTS idx_partners_code ON public.partners(partner_code);
CREATE INDEX IF NOT EXISTS idx_partners_created ON public.partners(created_at DESC);

-- =============================================================================
-- 2. Create public.partner_coupons table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE RESTRICT,
    assigned_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    assigned_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_partner_coupons_coupon UNIQUE (coupon_id)
);

-- Indexes for public.partner_coupons
CREATE INDEX IF NOT EXISTS idx_partner_coupons_partner ON public.partner_coupons(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_coupons_coupon ON public.partner_coupons(coupon_id);

-- =============================================================================
-- 3. Create public.partner_payouts table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_payouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_number VARCHAR(64) NOT NULL,
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    amount_paise BIGINT NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    status VARCHAR(32) NOT NULL DEFAULT 'requested',
    payout_method VARCHAR(32) NOT NULL DEFAULT 'bank_transfer',
    reference_number VARCHAR(128) NULL,
    processed_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    processed_at TIMESTAMPTZ(6) NULL,
    idempotency_key VARCHAR(256) NULL,
    notes TEXT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_partner_payouts_payout_number UNIQUE (payout_number),
    CONSTRAINT uq_partner_payouts_idempotency UNIQUE (idempotency_key),
    CONSTRAINT chk_payout_amount_positive CHECK (amount_paise > 0),
    CONSTRAINT chk_payout_status CHECK (status IN ('requested', 'pending', 'processing', 'completed', 'rejected', 'failed', 'reversed')),
    CONSTRAINT chk_payout_method CHECK (payout_method IN ('bank_transfer', 'upi', 'manual', 'razorpayx'))
);

-- Indexes for public.partner_payouts
CREATE INDEX IF NOT EXISTS idx_partner_payouts_partner_created ON public.partner_payouts(partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_payouts_status ON public.partner_payouts(status);
CREATE INDEX IF NOT EXISTS idx_partner_payouts_reference ON public.partner_payouts(reference_number);
CREATE INDEX IF NOT EXISTS idx_partner_payouts_idempotency ON public.partner_payouts(idempotency_key);

-- =============================================================================
-- 4. Create public.partner_earnings table (Immutable Financial Ledger)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_earnings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    order_amount_paise BIGINT NOT NULL,
    discount_amount_paise BIGINT NOT NULL DEFAULT 0,
    net_revenue_paise BIGINT NOT NULL,
    partner_share_percentage DECIMAL(5, 2) NOT NULL,
    earned_amount_paise BIGINT NOT NULL,
    platform_retained_paise BIGINT NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    attribution_source VARCHAR(32) NOT NULL DEFAULT 'coupon',
    attribution_reference VARCHAR(128) NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    available_at TIMESTAMPTZ(6) NOT NULL,
    payout_id UUID NULL REFERENCES public.partner_payouts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_partner_earnings_payment UNIQUE (payment_id),
    CONSTRAINT chk_order_amount_non_negative CHECK (order_amount_paise >= 0),
    CONSTRAINT chk_discount_amount_non_negative CHECK (discount_amount_paise >= 0),
    CONSTRAINT chk_net_revenue_non_negative CHECK (net_revenue_paise >= 0),
    CONSTRAINT chk_partner_share_percentage_range CHECK (partner_share_percentage >= 0.00 AND partner_share_percentage <= 100.00),
    CONSTRAINT chk_earned_amount_non_negative CHECK (earned_amount_paise >= 0),
    CONSTRAINT chk_platform_retained_non_negative CHECK (platform_retained_paise >= 0),
    CONSTRAINT chk_attribution_source CHECK (attribution_source IN ('coupon', 'referral_link', 'direct_assignment', 'manual')),
    CONSTRAINT chk_earning_status CHECK (status IN ('pending', 'available', 'paid', 'cancelled_refunded', 'reversed', 'disputed'))
);

-- Indexes for public.partner_earnings
CREATE INDEX IF NOT EXISTS idx_partner_earnings_partner_status ON public.partner_earnings(partner_id, status);
CREATE INDEX IF NOT EXISTS idx_partner_earnings_payment ON public.partner_earnings(payment_id);
CREATE INDEX IF NOT EXISTS idx_partner_earnings_user ON public.partner_earnings(user_id);
CREATE INDEX IF NOT EXISTS idx_partner_earnings_available_at ON public.partner_earnings(available_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_partner_earnings_payout ON public.partner_earnings(payout_id);
CREATE INDEX IF NOT EXISTS idx_partner_earnings_created ON public.partner_earnings(created_at DESC);

-- =============================================================================
-- 5. Enable Row Level Security (RLS) on all tables
-- =============================================================================
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_earnings ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 6. Row Level Security Policies
-- =============================================================================

-- 6a. Admin policies (Full access for administrative role)
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partners' AND policyname = 'admins_all_partners') THEN
        CREATE POLICY admins_all_partners ON public.partners FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_coupons' AND policyname = 'admins_all_partner_coupons') THEN
        CREATE POLICY admins_all_partner_coupons ON public.partner_coupons FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payouts' AND policyname = 'admins_all_partner_payouts') THEN
        CREATE POLICY admins_all_partner_payouts ON public.partner_payouts FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_earnings' AND policyname = 'admins_all_partner_earnings') THEN
        CREATE POLICY admins_all_partner_earnings ON public.partner_earnings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
END $$;

-- 6b. Partner owner read-only policies (Partners can view ONLY their own data)
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partners' AND policyname = 'partner_owner_read_self') THEN
        CREATE POLICY partner_owner_read_self ON public.partners FOR SELECT TO authenticated USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_coupons' AND policyname = 'partner_owner_read_coupons') THEN
        CREATE POLICY partner_owner_read_coupons ON public.partner_coupons FOR SELECT TO authenticated USING (
            partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_earnings' AND policyname = 'partner_owner_read_earnings') THEN
        CREATE POLICY partner_owner_read_earnings ON public.partner_earnings FOR SELECT TO authenticated USING (
            partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'partner_payouts' AND policyname = 'partner_owner_read_payouts') THEN
        CREATE POLICY partner_owner_read_payouts ON public.partner_payouts FOR SELECT TO authenticated USING (
            partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid())
        );
    END IF;
END $$;

COMMIT;
