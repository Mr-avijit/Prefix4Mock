-- =============================================================================
-- Migration: 0069_governance_role_coverage_and_evidence_hardening.sql
-- Description: Hardens Financial Policy Governance persistence with:
--              1. Reviewer Authorization Evidence snapshots at endorsement time
--              2. Cryptographic Policy Version Hash verification (SHA-256)
--              3. Endorsement Invalidation & Audit Tracking
-- Dependencies:
--   - 0068_financial_policy_governance_and_approval_workflow.sql
--
-- Tables Altered:
--   1. public.financial_policy_versions
--      - Adds version_hash (VARCHAR(64))
--   2. public.financial_policy_version_endorsements
--      - Adds evidence (JSONB)
--      - Adds policy_version_hash (VARCHAR(64))
--      - Adds is_valid (BOOLEAN)
--      - Adds invalidation_reason (TEXT)
--
-- Invariants Enforced:
--   - Role Coverage: Quorum count alone is insufficient; all mandatory roles required.
--   - Evidence Integrity: Reviewer designation, department, and roleAssignmentReference captured.
--   - Tamper Resistance: SHA-256 hash verified at draft creation, endorsement, and approval.
--   - Master Financial Policy Status remains UNAPPROVED throughout Phase 19.
--   - UNAPPLIED to live production database during Phase 19.
-- =============================================================================

BEGIN;

-- 1. Add version_hash to public.financial_policy_versions
ALTER TABLE public.financial_policy_versions
    ADD COLUMN IF NOT EXISTS version_hash VARCHAR(64) NULL;

CREATE INDEX IF NOT EXISTS idx_policy_ver_hash
    ON public.financial_policy_versions(version_hash);

-- 2. Add evidence, policy_version_hash, is_valid, and invalidation_reason to public.financial_policy_version_endorsements
ALTER TABLE public.financial_policy_version_endorsements
    ADD COLUMN IF NOT EXISTS evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS policy_version_hash VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS is_valid BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS invalidation_reason TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_endorsement_valid
    ON public.financial_policy_version_endorsements(is_valid);

CREATE INDEX IF NOT EXISTS idx_endorsement_ver_hash
    ON public.financial_policy_version_endorsements(policy_version_hash);

COMMIT;
