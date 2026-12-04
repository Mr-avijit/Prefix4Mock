-- =============================================================================
-- Migration: 0077_partner_payout_readiness_and_locking.sql
-- Phase: P2C.2B (Structural Database Foundation, Composite FK & Snapshot Guards)
-- Dependencies: 0063, 0065, 0066, 0068, 0069 (reconciled in P2B.1)
-- Transaction Convention:
--   No inner BEGIN / COMMIT. Executed atomically inside the transaction wrapper
--   managed by supabase/scripts/run_migrations.js --execute --target 0077.
-- Invariants Enforced:
--   - Separate Partner earnings ledger preserved (no merging into user_wallets).
--   - Zero unapproved business policy constants (no tax/TDS/hold/limit seeding).
--   - Composite unique & composite FK enforcement preventing cross-partner or
--     cross-earning allocation mismatch at PostgreSQL constraint level (Sec. 2A).
--   - Immutable reservation-time financial snapshots & completed-payout monetary
--     immutability trigger + allocation status-timestamp CHECKs (Sec. 2B).
--   - Partial unique concurrency locks on active payouts and active clawbacks.
-- =============================================================================

-- =============================================================================
-- 1. Create public.partner_payout_profiles (Encrypted KYC & Payout Destinations)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_payout_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    preferred_method VARCHAR(32) NOT NULL DEFAULT 'bank_transfer',
    account_holder_name VARCHAR(150) NOT NULL,
    bank_name VARCHAR(120) NULL,
    ifsc_code VARCHAR(11) NULL,
    account_number_encrypted TEXT NULL,
    account_number_last4 VARCHAR(4) NULL,
    account_fingerprint_hash VARCHAR(64) NULL,
    upi_id_encrypted TEXT NULL,
    upi_id_masked VARCHAR(120) NULL,
    pan_encrypted TEXT NULL,
    pan_last4 VARCHAR(4) NULL,
    pan_hash VARCHAR(64) NULL,
    gstin VARCHAR(15) NULL,
    kyc_status VARCHAR(32) NOT NULL DEFAULT 'unverified',
    bank_verification_status VARCHAR(32) NOT NULL DEFAULT 'unverified',
    verification_provider_ref VARCHAR(128) NULL,
    verified_at TIMESTAMPTZ(6) NULL,
    verified_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    rejection_reason TEXT NULL,
    encryption_key_version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_partner_payout_profiles_partner UNIQUE (partner_id),
    CONSTRAINT uq_partner_payout_profiles_id_partner UNIQUE (id, partner_id),
    CONSTRAINT chk_payout_profile_method CHECK (preferred_method IN ('bank_transfer', 'upi')),
    CONSTRAINT chk_payout_profile_kyc_status CHECK (kyc_status IN ('unverified', 'pending_review', 'verified', 'rejected')),
    CONSTRAINT chk_payout_profile_bank_status CHECK (bank_verification_status IN ('unverified', 'pending', 'verified', 'failed')),
    CONSTRAINT chk_payout_profile_ifsc_fmt CHECK (ifsc_code IS NULL OR ifsc_code ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
    CONSTRAINT chk_payout_profile_key_ver CHECK (encryption_key_version >= 1),
    CONSTRAINT chk_payout_profile_verified_ts CHECK (kyc_status <> 'verified' OR verified_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_payout_profiles_kyc_status
    ON public.partner_payout_profiles(kyc_status);
CREATE INDEX IF NOT EXISTS idx_payout_profiles_verified_by
    ON public.partner_payout_profiles(verified_by)
    WHERE verified_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payout_profiles_pan_hash
    ON public.partner_payout_profiles(pan_hash)
    WHERE pan_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payout_profiles_acct_hash
    ON public.partner_payout_profiles(account_fingerprint_hash)
    WHERE account_fingerprint_hash IS NOT NULL;

ALTER TABLE public.partner_payout_profiles ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'partner_payout_profiles'
          AND policyname = 'admins_all_payout_profiles'
    ) THEN
        CREATE POLICY admins_all_payout_profiles
            ON public.partner_payout_profiles
            FOR ALL TO authenticated
            USING (public.is_admin())
            WITH CHECK (public.is_admin());
    END IF;
END $$;

REVOKE ALL ON TABLE public.partner_payout_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.partner_payout_profiles TO authenticated;
GRANT ALL ON TABLE public.partner_payout_profiles TO postgres, service_role;

-- =============================================================================
-- 2. Section 2A Composite Unique Keys on Parent Tables
-- =============================================================================
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_partner_payouts_id_partner'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT uq_partner_payouts_id_partner UNIQUE (id, partner_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_partner_earnings_id_partner'
          AND conrelid = 'public.partner_earnings'::regclass
    ) THEN
        ALTER TABLE public.partner_earnings
            ADD CONSTRAINT uq_partner_earnings_id_partner UNIQUE (id, partner_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_partner_reversals_id_earning_partner'
          AND conrelid = 'public.partner_commission_reversals'::regclass
    ) THEN
        ALTER TABLE public.partner_commission_reversals
            ADD CONSTRAINT uq_partner_reversals_id_earning_partner UNIQUE (id, earning_id, partner_id);
    END IF;
END $$;

-- =============================================================================
-- 3. Extend public.partner_payouts (Snapshot Columns, Profile FK, Concurrency Lock)
-- =============================================================================
ALTER TABLE public.partner_payouts
    ADD COLUMN IF NOT EXISTS payout_profile_id UUID NULL,
    ADD COLUMN IF NOT EXISTS reserved_earnings_paise BIGINT NULL,
    ADD COLUMN IF NOT EXISTS clawback_offset_paise BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS gross_amount_paise BIGINT NULL,
    ADD COLUMN IF NOT EXISTS tds_rate_bps INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS tds_paise BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS net_payable_paise BIGINT NULL,
    ADD COLUMN IF NOT EXISTS payout_destination_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS reviewed_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ(6) NULL,
    ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ(6) NULL,
    ADD COLUMN IF NOT EXISTS failure_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS invoice_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Backfill guard (staging partner_payouts currently has 0 rows)
UPDATE public.partner_payouts
SET reserved_earnings_paise = amount_paise,
    gross_amount_paise = amount_paise,
    net_payable_paise = amount_paise
WHERE gross_amount_paise IS NULL;

ALTER TABLE public.partner_payouts
    ALTER COLUMN reserved_earnings_paise SET NOT NULL,
    ALTER COLUMN gross_amount_paise SET NOT NULL,
    ALTER COLUMN net_payable_paise SET NOT NULL;

DO $$ BEGIN
    -- Nullable-preserving composite FK (MATCH SIMPLE permits payout_profile_id IS NULL,
    -- enforces exact partner_id match whenever payout_profile_id IS NOT NULL)
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_partner_payouts_profile_partner'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT fk_partner_payouts_profile_partner
            FOREIGN KEY (payout_profile_id, partner_id)
            REFERENCES public.partner_payout_profiles(id, partner_id)
            ON DELETE RESTRICT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_partner_payouts_invoice_number'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT uq_partner_payouts_invoice_number UNIQUE (invoice_number);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_invoice_not_empty'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT chk_payout_invoice_not_empty
            CHECK (invoice_number IS NULL OR length(trim(invoice_number)) > 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_reserved_positive'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT chk_payout_reserved_positive
            CHECK (reserved_earnings_paise > 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_clawback_non_negative'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT chk_payout_clawback_non_negative
            CHECK (clawback_offset_paise >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_gross_equation'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT chk_payout_gross_equation
            CHECK (
                gross_amount_paise > 0
                AND gross_amount_paise = reserved_earnings_paise - clawback_offset_paise
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_tds_bounds'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT chk_payout_tds_bounds
            CHECK (tds_rate_bps >= 0 AND tds_rate_bps <= 10000 AND tds_paise >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_net_equation'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT chk_payout_net_equation
            CHECK (
                net_payable_paise > 0
                AND net_payable_paise = gross_amount_paise - tds_paise
                AND amount_paise = net_payable_paise
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payout_settled_timestamp'
          AND conrelid = 'public.partner_payouts'::regclass
    ) THEN
        ALTER TABLE public.partner_payouts
            ADD CONSTRAINT chk_payout_settled_timestamp
            CHECK (status <> 'completed' OR settled_at IS NOT NULL);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_partner_payouts_profile
    ON public.partner_payouts(payout_profile_id)
    WHERE payout_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_partner_payouts_reviewed_by
    ON public.partner_payouts(reviewed_by)
    WHERE reviewed_by IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_payouts_active_lock
    ON public.partner_payouts(partner_id)
    WHERE status IN ('requested', 'pending', 'processing');

-- Section 2B: Reservation-time & completed-payout monetary snapshot immutability
CREATE OR REPLACE FUNCTION public.fn_guard_partner_payout_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'partner_payouts records are immutable and cannot be deleted (payout_id=%)', OLD.id
            USING ERRCODE = 'restrict_violation';
    END IF;

    -- Reservation-time financial snapshots are immutable across all statuses (including rejected/failed)
    IF NEW.partner_id IS DISTINCT FROM OLD.partner_id
       OR NEW.currency IS DISTINCT FROM OLD.currency
       OR NEW.reserved_earnings_paise IS DISTINCT FROM OLD.reserved_earnings_paise
       OR NEW.clawback_offset_paise IS DISTINCT FROM OLD.clawback_offset_paise
       OR NEW.gross_amount_paise IS DISTINCT FROM OLD.gross_amount_paise
       OR NEW.tds_rate_bps IS DISTINCT FROM OLD.tds_rate_bps
       OR NEW.tds_paise IS DISTINCT FROM OLD.tds_paise
       OR NEW.net_payable_paise IS DISTINCT FROM OLD.net_payable_paise
       OR NEW.amount_paise IS DISTINCT FROM OLD.amount_paise THEN
        RAISE EXCEPTION 'Reservation-time financial snapshot fields on partner_payouts are immutable (payout_id=%)', OLD.id
            USING ERRCODE = 'check_violation';
    END IF;

    -- Completed payout snapshot & settlement metadata cannot be rewound or rewritten
    IF OLD.status = 'completed' THEN
        IF NEW.status NOT IN ('completed', 'reversed') THEN
            RAISE EXCEPTION 'Completed payout % cannot transition from completed to %', OLD.id, NEW.status
                USING ERRCODE = 'check_violation';
        END IF;

        IF NEW.settled_at IS DISTINCT FROM OLD.settled_at
           OR NEW.payout_method IS DISTINCT FROM OLD.payout_method
           OR NEW.payout_profile_id IS DISTINCT FROM OLD.payout_profile_id
           OR NEW.payout_destination_snapshot IS DISTINCT FROM OLD.payout_destination_snapshot
           OR (OLD.invoice_number IS NOT NULL AND NEW.invoice_number IS DISTINCT FROM OLD.invoice_number) THEN
            RAISE EXCEPTION 'Completed payout % settlement snapshot cannot be modified', OLD.id
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_partner_payout_immutability ON public.partner_payouts;
CREATE TRIGGER trg_guard_partner_payout_immutability
    BEFORE UPDATE OR DELETE ON public.partner_payouts
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_guard_partner_payout_immutability();

-- =============================================================================
-- 4. Create public.partner_payout_clawback_allocations
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_payout_clawback_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_id UUID NOT NULL,
    reversal_id UUID NOT NULL,
    earning_id UUID NOT NULL,
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    allocated_amount_paise BIGINT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'reserved',
    idempotency_key VARCHAR(128) NOT NULL,
    settled_at TIMESTAMPTZ(6) NULL,
    released_at TIMESTAMPTZ(6) NULL,
    reversed_at TIMESTAMPTZ(6) NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_clawback_alloc_payout_partner
        FOREIGN KEY (payout_id, partner_id)
        REFERENCES public.partner_payouts(id, partner_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_clawback_alloc_reversal_composite
        FOREIGN KEY (reversal_id, earning_id, partner_id)
        REFERENCES public.partner_commission_reversals(id, earning_id, partner_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_clawback_alloc_earning_partner
        FOREIGN KEY (earning_id, partner_id)
        REFERENCES public.partner_earnings(id, partner_id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_payout_clawback_alloc_pair UNIQUE (payout_id, reversal_id),
    CONSTRAINT uq_payout_clawback_alloc_idempotency UNIQUE (idempotency_key),
    CONSTRAINT chk_clawback_alloc_amount_positive CHECK (allocated_amount_paise > 0),
    CONSTRAINT chk_clawback_alloc_status CHECK (status IN ('reserved', 'settled', 'released', 'reversed')),
    CONSTRAINT chk_clawback_alloc_settled_ts CHECK (status <> 'settled' OR settled_at IS NOT NULL),
    CONSTRAINT chk_clawback_alloc_released_ts CHECK (status <> 'released' OR released_at IS NOT NULL),
    CONSTRAINT chk_clawback_alloc_reversed_ts CHECK (status <> 'reversed' OR reversed_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_clawback_alloc_payout_status
    ON public.partner_payout_clawback_allocations(payout_id, status);
CREATE INDEX IF NOT EXISTS idx_clawback_alloc_reversal_status
    ON public.partner_payout_clawback_allocations(reversal_id, status);
CREATE INDEX IF NOT EXISTS idx_clawback_alloc_earning
    ON public.partner_payout_clawback_allocations(earning_id);
CREATE INDEX IF NOT EXISTS idx_clawback_alloc_partner_created
    ON public.partner_payout_clawback_allocations(partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clawback_alloc_payout_partner
    ON public.partner_payout_clawback_allocations(payout_id, partner_id);
CREATE INDEX IF NOT EXISTS idx_clawback_alloc_active_recovery
    ON public.partner_payout_clawback_allocations(partner_id, status)
    WHERE status IN ('reserved', 'settled');
CREATE UNIQUE INDEX IF NOT EXISTS uq_clawback_alloc_active_reversal
    ON public.partner_payout_clawback_allocations(reversal_id)
    WHERE status = 'reserved';

ALTER TABLE public.partner_payout_clawback_allocations ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'partner_payout_clawback_allocations'
          AND policyname = 'admins_all_payout_clawback_allocations'
    ) THEN
        CREATE POLICY admins_all_payout_clawback_allocations
            ON public.partner_payout_clawback_allocations
            FOR ALL TO authenticated
            USING (public.is_admin())
            WITH CHECK (public.is_admin());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'partner_payout_clawback_allocations'
          AND policyname = 'partner_owner_read_clawback_allocations'
    ) THEN
        CREATE POLICY partner_owner_read_clawback_allocations
            ON public.partner_payout_clawback_allocations
            FOR SELECT TO authenticated
            USING (partner_id IN (SELECT id FROM public.partners WHERE user_id = auth.uid()));
    END IF;
END $$;

REVOKE ALL ON TABLE public.partner_payout_clawback_allocations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.partner_payout_clawback_allocations TO authenticated;
GRANT ALL ON TABLE public.partner_payout_clawback_allocations TO postgres, service_role;

-- =============================================================================
-- 5. Create public.partner_payout_audit_logs (Immutable Payout Audit Stream)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.partner_payout_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_id UUID NOT NULL,
    partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
    actor_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(64) NOT NULL,
    from_status VARCHAR(32) NULL,
    to_status VARCHAR(32) NULL,
    reason TEXT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_payout_audit_payout_partner
        FOREIGN KEY (payout_id, partner_id)
        REFERENCES public.partner_payouts(id, partner_id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_payout_audit_actor_role
        CHECK (actor_role IN ('admin', 'partner', 'system', 'webhook')),
    CONSTRAINT chk_payout_audit_action_not_empty
        CHECK (length(trim(action)) > 0),
    CONSTRAINT chk_payout_audit_non_system_actor
        CHECK (actor_role IN ('system', 'webhook') OR actor_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_payout_audit_payout_created
    ON public.partner_payout_audit_logs(payout_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payout_audit_partner_created
    ON public.partner_payout_audit_logs(partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payout_audit_actor
    ON public.partner_payout_audit_logs(actor_id)
    WHERE actor_id IS NOT NULL;

ALTER TABLE public.partner_payout_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'partner_payout_audit_logs'
          AND policyname = 'admins_all_payout_audit_logs'
    ) THEN
        CREATE POLICY admins_all_payout_audit_logs
            ON public.partner_payout_audit_logs
            FOR ALL TO authenticated
            USING (public.is_admin())
            WITH CHECK (public.is_admin());
    END IF;
END $$;

REVOKE ALL ON TABLE public.partner_payout_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.partner_payout_audit_logs TO authenticated;
GRANT ALL ON TABLE public.partner_payout_audit_logs TO postgres, service_role;

CREATE OR REPLACE FUNCTION public.fn_guard_partner_payout_audit_append_only()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'partner_payout_audit_logs is append-only; % not permitted (id=%)', TG_OP, OLD.id
        USING ERRCODE = 'restrict_violation';
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_partner_payout_audit_append_only ON public.partner_payout_audit_logs;
CREATE TRIGGER trg_guard_partner_payout_audit_append_only
    BEFORE UPDATE OR DELETE ON public.partner_payout_audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_guard_partner_payout_audit_append_only();

-- =============================================================================
-- 6. Extend partner_earnings, partner_earning_events & partner_commission_reversals
-- =============================================================================
-- Lifecycle Compatibility:
--   partner_earnings.status: pending | available | reserved | paid | cancelled_refunded | reversed | disputed
--   partner_earning_events.event_type: accrued | matured | reversed_refund | reversed_dispute
--     | reserved_for_payout | payout_released | settled_paid
--     | clawback_incurred | clawback_settled | clawback_voided | manual_adjustment
--   partner_commission_reversals.status: hold_reversed | balance_debited | clawback_liability_created | clawback_voided
ALTER TABLE public.partner_earnings
    DROP CONSTRAINT IF EXISTS chk_earning_status,
    ADD CONSTRAINT chk_earning_status
        CHECK (status IN ('pending', 'available', 'reserved', 'paid', 'cancelled_refunded', 'reversed', 'disputed'));

CREATE INDEX IF NOT EXISTS idx_partner_earnings_withdrawable
    ON public.partner_earnings(partner_id, available_at, created_at, id)
    WHERE status = 'available' AND payout_id IS NULL;

ALTER TABLE public.partner_earning_events
    DROP CONSTRAINT IF EXISTS chk_earning_event_type,
    ADD CONSTRAINT chk_earning_event_type CHECK (event_type IN (
        'accrued', 'matured', 'reversed_refund', 'reversed_dispute',
        'reserved_for_payout', 'payout_released', 'settled_paid',
        'clawback_incurred', 'clawback_settled', 'clawback_voided', 'manual_adjustment'
    ));

ALTER TABLE public.partner_commission_reversals
    DROP CONSTRAINT IF EXISTS chk_reversal_status,
    ADD CONSTRAINT chk_reversal_status CHECK (status IN (
        'hold_reversed', 'balance_debited', 'clawback_liability_created', 'clawback_voided'
    ));
