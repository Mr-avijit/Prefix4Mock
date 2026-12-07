-- =============================================================================
-- Migration: 0078_partner_kyc_security_prerequisites.sql
-- Phase: P2C.4B.2B (Admin KYC Security Prerequisite Remediation — Gates 1 & 3)
-- Target: Verified Staging Only (oeqhtwianluoghquplkl)
-- Dependencies: 0077_partner_payout_readiness_and_locking.sql
-- Transaction Convention:
--   No inner BEGIN / COMMIT. Executed atomically inside the transaction wrapper
--   managed by supabase/scripts/run_migrations.js --execute --target 0078.
-- Invariants Enforced:
--   1. Separate bank verification identity (bank_verified_by, bank_verified_at)
--      and Option B Stage-1 reviewer identity (reviewed_by, reviewed_at) from
--      KYC verification identity (verified_by, verified_at) on partner_payout_profiles.
--   2. Dedicated append-only public.partner_kyc_audit_logs with composite FK
--      (payout_profile_id, partner_id) -> partner_payout_profiles(id, partner_id)
--      ON DELETE RESTRICT, chronological/actor/request indexes, and BEFORE
--      UPDATE OR DELETE trigger raising SQLSTATE 'restrict_violation'.
--   3. Backend-only access boundary on partner_payout_profiles,
--      partner_payout_audit_logs, and partner_kyc_audit_logs (RLS enabled with
--      zero direct client policies; all PUBLIC/anon/authenticated grants revoked).
--   4. Shared public.audit_logs privilege hygiene (removes unused dangerous
--      direct-client INSERT/UPDATE/DELETE/TRUNCATE grants while preserving
--      policy_audit_logs_select and zero triggers so existing test cleanups pass).
-- =============================================================================

-- =============================================================================
-- 1. Separate Bank Verification & Option B Reviewer Columns on partner_payout_profiles
-- =============================================================================
ALTER TABLE public.partner_payout_profiles
    ADD COLUMN IF NOT EXISTS bank_verified_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS bank_verified_at TIMESTAMPTZ(6) NULL,
    ADD COLUMN IF NOT EXISTS reviewed_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ(6) NULL;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_profile_bank_verified_ts'
          AND conrelid = 'public.partner_payout_profiles'::regclass
    ) THEN
        ALTER TABLE public.partner_payout_profiles
            ADD CONSTRAINT chk_payout_profile_bank_verified_ts
            CHECK (bank_verification_status <> 'verified' OR bank_verified_at IS NOT NULL);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_profile_reviewed_ts'
          AND conrelid = 'public.partner_payout_profiles'::regclass
    ) THEN
        ALTER TABLE public.partner_payout_profiles
            ADD CONSTRAINT chk_payout_profile_reviewed_ts
            CHECK (reviewed_by IS NULL OR reviewed_at IS NOT NULL);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_payout_profiles_bank_verified_by
    ON public.partner_payout_profiles(bank_verified_by)
    WHERE bank_verified_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payout_profiles_reviewed_by
    ON public.partner_payout_profiles(reviewed_by)
    WHERE reviewed_by IS NOT NULL;

-- =============================================================================
-- 2. Create public.partner_kyc_audit_logs (Dedicated Append-Only KYC Audit Stream)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_kyc_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_profile_id UUID NOT NULL,
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    actor_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(64) NOT NULL,
    scope VARCHAR(32) NULL,
    from_kyc_status VARCHAR(32) NULL,
    to_kyc_status VARCHAR(32) NULL,
    from_bank_status VARCHAR(32) NULL,
    to_bank_status VARCHAR(32) NULL,
    reason TEXT NULL,
    request_id VARCHAR(128) NULL,
    ip_address INET NULL,
    user_agent TEXT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_kyc_audit_profile_partner
        FOREIGN KEY (payout_profile_id, partner_id)
        REFERENCES public.partner_payout_profiles(id, partner_id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_kyc_audit_actor_role
        CHECK (actor_role IN (
            'partner',
            'financial_reviewer',
            'financial_approver',
            'settlement_operator',
            'super_admin',
            'admin',
            'system'
        )),
    CONSTRAINT chk_kyc_audit_action_not_empty
        CHECK (length(trim(action)) > 0),
    CONSTRAINT chk_kyc_audit_non_system_actor
        CHECK (actor_role = 'system' OR actor_id IS NOT NULL),
    CONSTRAINT chk_kyc_audit_scope
        CHECK (scope IS NULL OR scope IN ('kyc', 'bank_destination', 'both')),
    CONSTRAINT chk_kyc_audit_request_id_not_empty
        CHECK (request_id IS NULL OR length(trim(request_id)) > 0),
    CONSTRAINT chk_kyc_audit_metadata_object
        CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_kyc_audit_profile_created
    ON public.partner_kyc_audit_logs(payout_profile_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_kyc_audit_partner_created
    ON public.partner_kyc_audit_logs(partner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_kyc_audit_actor_created
    ON public.partner_kyc_audit_logs(actor_id, created_at DESC)
    WHERE actor_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_kyc_audit_created_at
    ON public.partner_kyc_audit_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_kyc_audit_request_id
    ON public.partner_kyc_audit_logs(request_id)
    WHERE request_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.fn_guard_partner_kyc_audit_append_only()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'partner_kyc_audit_logs is append-only; % not permitted (id=%)', TG_OP, OLD.id
        USING ERRCODE = 'restrict_violation';
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_partner_kyc_audit_append_only ON public.partner_kyc_audit_logs;
CREATE TRIGGER trg_guard_partner_kyc_audit_append_only
    BEFORE UPDATE OR DELETE ON public.partner_kyc_audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_guard_partner_kyc_audit_append_only();

-- =============================================================================
-- 3. Backend-Only Table Access Boundary for Payout-Sensitive Tables
-- =============================================================================
-- Remove permissive generic-admin PostgREST policies & direct client privileges.
-- Express backend service connections (postgres / service_role) retain access,
-- enforcing PayoutRbacService, CSRF, rate limiting, and fail-closed auditing.
ALTER TABLE public.partner_payout_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admins_all_payout_profiles ON public.partner_payout_profiles;
REVOKE ALL ON TABLE public.partner_payout_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.partner_payout_profiles TO postgres, service_role;

ALTER TABLE public.partner_payout_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admins_all_payout_audit_logs ON public.partner_payout_audit_logs;
REVOKE ALL ON TABLE public.partner_payout_audit_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.partner_payout_audit_logs TO postgres, service_role;

ALTER TABLE public.partner_kyc_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.partner_kyc_audit_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.partner_kyc_audit_logs TO postgres, service_role;

-- =============================================================================
-- 4. Shared public.audit_logs Direct-Client Privilege Hygiene
-- =============================================================================
-- Preserve policy_audit_logs_select (authenticated admins SELECT), postgres /
-- service_role privileges, and zero triggers (unrelated tests execute DELETE
-- cleanup via backend DB connection). Remove dangerous direct-client DML grants.
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;
GRANT ALL ON TABLE public.audit_logs TO postgres, service_role;
