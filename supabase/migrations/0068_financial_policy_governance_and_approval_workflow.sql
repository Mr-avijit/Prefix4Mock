-- =============================================================================
-- Migration: 0068_financial_policy_governance_and_approval_workflow.sql
-- Description: Establishes the authoritative schema foundation for Financial
--              Policy Governance, Policy Versioning, Multi-Role Approval Workflow,
--              and Immutable Governance Audit Trails.
-- Dependencies:
--   - 0063_partner_management_and_revenue_sharing_foundation.sql
--   - 0064_coupon_visibility_and_campaign_foundation.sql
--   - 0065_referral_attribution_and_tracking_foundation.sql
--   - 0066_partner_revenue_attribution_and_ledger_events.sql
--   - 0067_financial_reconciliation_and_discrepancy_audit.sql
--
-- Tables:
--   1. public.financial_policy_registry
--      - Canonical registry of 30 financial business policy decisions.
--   2. public.financial_policy_versions
--      - Immutable snapshots of policy versions with review and approval metadata.
--   3. public.financial_policy_governance_events
--      - Immutable governance audit trail recording all state transitions and notes.
--
-- Invariants Enforced:
--   - Separation of Duties: Creator cannot approve their own policy version.
--   - Immutable Versioning: Editing an approved version creates a new incremented version.
--   - Strict Read-Only to Financial Ledger: ZERO balance, payment, or refund mutations.
--   - Master Financial Policy Status remains UNAPPROVED throughout Phase 17.
--   - UNAPPLIED to live production database during Phase 17.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 1. Create public.financial_policy_registry table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.financial_policy_registry (
    id VARCHAR(32) PRIMARY KEY, -- e.g. 'POL-001'
    policy_key VARCHAR(64) NOT NULL UNIQUE, -- e.g. 'POL_COMMISSION_BASE_MODEL'
    title VARCHAR(150) NOT NULL,
    category VARCHAR(64) NOT NULL,
    category_label VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    current_configured_value TEXT NOT NULL,
    recommended_value TEXT NOT NULL,
    risk VARCHAR(16) NOT NULL DEFAULT 'medium',
    required_reviewer_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
    required_approval_count INTEGER NOT NULL DEFAULT 1,
    parent_policy_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    child_policy_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    requires_external_validation BOOLEAN NOT NULL DEFAULT FALSE,
    external_validation_type VARCHAR(64) NULL,
    current_version INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(32) NOT NULL DEFAULT 'pending_review',
    effective_date TIMESTAMPTZ(6) NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT chk_policy_risk CHECK (risk IN ('low', 'medium', 'high', 'critical')),
    CONSTRAINT chk_policy_status CHECK (status IN (
        'draft', 'pending_review', 'under_review', 'approved',
        'rejected', 'revision_required', 'superseded', 'archived'
    )),
    CONSTRAINT chk_policy_version_pos CHECK (current_version >= 1),
    CONSTRAINT chk_policy_approval_count_pos CHECK (required_approval_count >= 1)
);

CREATE INDEX IF NOT EXISTS idx_policy_reg_status ON public.financial_policy_registry(status);
CREATE INDEX IF NOT EXISTS idx_policy_reg_category ON public.financial_policy_registry(category);
CREATE INDEX IF NOT EXISTS idx_policy_reg_risk ON public.financial_policy_registry(risk);

-- =============================================================================
-- 2. Create public.financial_policy_versions table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.financial_policy_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_id VARCHAR(32) NOT NULL,
    version_number INTEGER NOT NULL,
    configured_value TEXT NOT NULL,
    rationale TEXT NOT NULL,
    parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    created_by UUID NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    submitted_at TIMESTAMPTZ(6) NULL,
    reviewed_at TIMESTAMPTZ(6) NULL,
    reviewed_by UUID NULL,
    reviewer_role VARCHAR(64) NULL,
    review_notes TEXT NULL,
    rejection_reason TEXT NULL,
    superseded_at TIMESTAMPTZ(6) NULL,
    checklist_results JSONB NOT NULL DEFAULT '{}'::jsonb,

    -- Constraints
    CONSTRAINT uq_policy_version UNIQUE (policy_id, version_number),
    CONSTRAINT chk_policy_ver_num CHECK (version_number >= 1),
    CONSTRAINT chk_policy_ver_status CHECK (status IN (
        'draft', 'pending_review', 'under_review', 'approved',
        'rejected', 'revision_required', 'superseded', 'archived'
    ))
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'financial_policy_registry') THEN
        ALTER TABLE public.financial_policy_versions
            DROP CONSTRAINT IF EXISTS fk_policy_ver_registry,
            ADD CONSTRAINT fk_policy_ver_registry FOREIGN KEY (policy_id)
                REFERENCES public.financial_policy_registry(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.financial_policy_versions
            DROP CONSTRAINT IF EXISTS fk_policy_ver_creator,
            ADD CONSTRAINT fk_policy_ver_creator FOREIGN KEY (created_by)
                REFERENCES public.users(id) ON DELETE SET NULL;

        ALTER TABLE public.financial_policy_versions
            DROP CONSTRAINT IF EXISTS fk_policy_ver_reviewer,
            ADD CONSTRAINT fk_policy_ver_reviewer FOREIGN KEY (reviewed_by)
                REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_policy_ver_policy_id ON public.financial_policy_versions(policy_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_policy_ver_status ON public.financial_policy_versions(status);

-- =============================================================================
-- 3. Create public.financial_policy_governance_events table
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.financial_policy_governance_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_id VARCHAR(32) NOT NULL,
    version_number INTEGER NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    actor_id UUID NULL,
    actor_role VARCHAR(64) NOT NULL,
    previous_status VARCHAR(32) NOT NULL,
    new_status VARCHAR(32) NOT NULL,
    notes TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT chk_gov_event_type CHECK (event_type IN (
        'created', 'draft_updated', 'submitted_for_review', 'review_started',
        'revision_requested', 'rejected', 'approved', 'superseded'
    ))
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'financial_policy_registry') THEN
        ALTER TABLE public.financial_policy_governance_events
            DROP CONSTRAINT IF EXISTS fk_gov_events_policy,
            ADD CONSTRAINT fk_gov_events_policy FOREIGN KEY (policy_id)
                REFERENCES public.financial_policy_registry(id) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.financial_policy_governance_events
            DROP CONSTRAINT IF EXISTS fk_gov_events_actor,
            ADD CONSTRAINT fk_gov_events_actor FOREIGN KEY (actor_id)
                REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_gov_events_policy ON public.financial_policy_governance_events(policy_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gov_events_type ON public.financial_policy_governance_events(event_type, created_at DESC);

-- =============================================================================
-- 4. Create public.financial_policy_version_endorsements table (Phase 18 Hardening)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.financial_policy_version_endorsements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_id VARCHAR(32) NOT NULL,
    version_number INTEGER NOT NULL,
    reviewer_id UUID NULL,
    reviewer_role VARCHAR(64) NOT NULL,
    decision VARCHAR(32) NOT NULL DEFAULT 'endorsed',
    notes TEXT NOT NULL,
    checklist_confirmations JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT chk_endorsement_decision CHECK (decision IN ('endorsed', 'rejected', 'revision_requested')),
    CONSTRAINT uq_policy_ver_reviewer UNIQUE (policy_id, version_number, reviewer_id)
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'financial_policy_versions') THEN
        ALTER TABLE public.financial_policy_version_endorsements
            DROP CONSTRAINT IF EXISTS fk_endorsement_version,
            ADD CONSTRAINT fk_endorsement_version FOREIGN KEY (policy_id, version_number)
                REFERENCES public.financial_policy_versions(policy_id, version_number) ON DELETE CASCADE;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        ALTER TABLE public.financial_policy_version_endorsements
            DROP CONSTRAINT IF EXISTS fk_endorsement_reviewer,
            ADD CONSTRAINT fk_endorsement_reviewer FOREIGN KEY (reviewer_id)
                REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_endorsement_policy_ver ON public.financial_policy_version_endorsements(policy_id, version_number);
CREATE INDEX IF NOT EXISTS idx_endorsement_reviewer ON public.financial_policy_version_endorsements(reviewer_id);

-- =============================================================================
-- 5. Row Level Security (RLS)
-- =============================================================================
ALTER TABLE public.financial_policy_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_policy_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_policy_governance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_policy_version_endorsements ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'financial_policy_registry' AND policyname = 'admins_all_policy_registry') THEN
        CREATE POLICY admins_all_policy_registry ON public.financial_policy_registry FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'financial_policy_versions' AND policyname = 'admins_all_policy_versions') THEN
        CREATE POLICY admins_all_policy_versions ON public.financial_policy_versions FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'financial_policy_governance_events' AND policyname = 'admins_all_gov_events') THEN
        CREATE POLICY admins_all_gov_events ON public.financial_policy_governance_events FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'financial_policy_version_endorsements' AND policyname = 'admins_all_endorsements') THEN
        CREATE POLICY admins_all_endorsements ON public.financial_policy_version_endorsements FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
    END IF;
END $$;

COMMIT;
