-- =============================================================================
-- Migration: 0067_financial_reconciliation_and_discrepancy_audit.sql
-- Description: Establishes the authoritative schema foundation for Financial
--              Reconciliation Runs, Discrepancy Auditing, and Settlement Readiness.
-- Dependencies:
--   - 0063_partner_management_and_revenue_sharing_foundation.sql (partners, partner_earnings)
--   - 0064_coupon_visibility_and_campaign_foundation.sql (coupons)
--   - 0065_referral_attribution_and_tracking_foundation.sql (referral_codes)
--   - 0066_partner_revenue_attribution_and_ledger_events.sql (partner_payment_attributions, partner_earning_events, partner_commission_reversals)
--
-- Tables:
--   1. public.financial_reconciliation_runs
--      - Tracks reconciliation batch executions, scopes, entity counts, duration, and status.
--   2. public.financial_discrepancies
--      - Records granular audit anomalies, expected vs actual values, severity, and review workflow.
--
-- Invariants Enforced:
--   - Strict Read-Only to Financial Ledger: Reconciliation creates diagnostic records only; ZERO automatic financial balance mutations.
--   - MathGuard BigInt integer paise difference tracking.
--   - UNAPPLIED to live production database during Phase 16.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 1. Create public.financial_reconciliation_runs table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.financial_reconciliation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_type VARCHAR(32) NOT NULL DEFAULT 'full',
    scope_filter JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'processing',
    payments_checked INTEGER NOT NULL DEFAULT 0,
    attributions_checked INTEGER NOT NULL DEFAULT 0,
    earnings_checked INTEGER NOT NULL DEFAULT 0,
    events_checked INTEGER NOT NULL DEFAULT 0,
    refunds_checked INTEGER NOT NULL DEFAULT 0,
    partners_checked INTEGER NOT NULL DEFAULT 0,
    discrepancies_count INTEGER NOT NULL DEFAULT 0,
    critical_count INTEGER NOT NULL DEFAULT 0,
    warning_count INTEGER NOT NULL DEFAULT 0,
    info_count INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    summary_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message TEXT NULL,
    triggered_by UUID NULL,
    started_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ(6) NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT chk_recon_run_type CHECK (run_type IN ('full', 'payment', 'attribution', 'ledger', 'refund', 'partner')),
    CONSTRAINT chk_recon_run_status CHECK (status IN ('queued', 'processing', 'completed', 'completed_with_discrepancies', 'failed', 'cancelled')),
    CONSTRAINT chk_recon_run_counts CHECK (
        payments_checked >= 0 AND attributions_checked >= 0 AND earnings_checked >= 0 AND
        events_checked >= 0 AND refunds_checked >= 0 AND partners_checked >= 0 AND
        discrepancies_count >= 0 AND critical_count >= 0 AND warning_count >= 0 AND info_count >= 0
    )
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.financial_reconciliation_runs
            DROP CONSTRAINT IF EXISTS fk_recon_runs_user,
            ADD CONSTRAINT fk_recon_runs_user FOREIGN KEY (triggered_by)
                REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_recon_runs_status ON public.financial_reconciliation_runs(status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_recon_runs_type ON public.financial_reconciliation_runs(run_type, started_at DESC);

-- =============================================================================
-- 2. Create public.financial_discrepancies table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.financial_discrepancies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL,
    category VARCHAR(64) NOT NULL,
    severity VARCHAR(16) NOT NULL DEFAULT 'warning',
    entity_type VARCHAR(32) NOT NULL,
    entity_id VARCHAR(128) NOT NULL,
    partner_id UUID NULL,
    payment_id UUID NULL,
    earning_id UUID NULL,
    refund_id UUID NULL,
    expected_value TEXT NULL,
    actual_value TEXT NULL,
    difference_paise BIGINT NOT NULL DEFAULT 0,
    reason_code VARCHAR(64) NOT NULL,
    diagnostic_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    resolution_status VARCHAR(32) NOT NULL DEFAULT 'open',
    review_notes TEXT NULL,
    reviewed_by UUID NULL,
    reviewed_at TIMESTAMPTZ(6) NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT chk_discrepancy_severity CHECK (severity IN ('critical', 'warning', 'info')),
    CONSTRAINT chk_discrepancy_resolution CHECK (resolution_status IN ('open', 'under_review', 'resolved', 'ignored_with_reason')),
    CONSTRAINT chk_discrepancy_entity_type CHECK (entity_type IN ('payment', 'attribution', 'earning', 'ledger_event', 'refund', 'partner'))
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'financial_reconciliation_runs') THEN
        ALTER TABLE public.financial_discrepancies
            DROP CONSTRAINT IF EXISTS fk_discrepancies_run,
            ADD CONSTRAINT fk_discrepancies_run FOREIGN KEY (run_id)
                REFERENCES public.financial_reconciliation_runs(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partners') THEN
        ALTER TABLE public.financial_discrepancies
            DROP CONSTRAINT IF EXISTS fk_discrepancies_partner,
            ADD CONSTRAINT fk_discrepancies_partner FOREIGN KEY (partner_id)
                REFERENCES public.partners(id) ON DELETE SET NULL;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payments') THEN
        ALTER TABLE public.financial_discrepancies
            DROP CONSTRAINT IF EXISTS fk_discrepancies_payment,
            ADD CONSTRAINT fk_discrepancies_payment FOREIGN KEY (payment_id)
                REFERENCES public.payments(id) ON DELETE SET NULL;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'partner_earnings') THEN
        ALTER TABLE public.financial_discrepancies
            DROP CONSTRAINT IF EXISTS fk_discrepancies_earning,
            ADD CONSTRAINT fk_discrepancies_earning FOREIGN KEY (earning_id)
                REFERENCES public.partner_earnings(id) ON DELETE SET NULL;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.financial_discrepancies
            DROP CONSTRAINT IF EXISTS fk_discrepancies_reviewer,
            ADD CONSTRAINT fk_discrepancies_reviewer FOREIGN KEY (reviewed_by)
                REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_discrepancies_run ON public.financial_discrepancies(run_id);
CREATE INDEX IF NOT EXISTS idx_discrepancies_category ON public.financial_discrepancies(category, severity);
CREATE INDEX IF NOT EXISTS idx_discrepancies_status ON public.financial_discrepancies(resolution_status);
CREATE INDEX IF NOT EXISTS idx_discrepancies_partner ON public.financial_discrepancies(partner_id);
CREATE INDEX IF NOT EXISTS idx_discrepancies_payment ON public.financial_discrepancies(payment_id);

-- =============================================================================
-- 3. Row Level Security (RLS)
-- =============================================================================
ALTER TABLE public.financial_reconciliation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_discrepancies ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'financial_reconciliation_runs' AND policyname = 'admins_all_recon_runs') THEN
        CREATE POLICY admins_all_recon_runs ON public.financial_reconciliation_runs FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'financial_discrepancies' AND policyname = 'admins_all_discrepancies') THEN
        CREATE POLICY admins_all_discrepancies ON public.financial_discrepancies FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
END $$;

COMMIT;
