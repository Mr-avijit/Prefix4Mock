-- =============================================================================
-- Migration: 0055_unified_wallet_and_financial_ledger.sql
-- Description: Creates Unified Wallet Infrastructure, MathGuard Financial Ledger,
--              and Expert Contributor Reward tables for Prefix4Mock.
-- Tables:
--   1. user_wallets
--   2. wallet_transactions
--   3. wallet_audit_logs
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Create user_wallets table
CREATE TABLE IF NOT EXISTS public.user_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    available_balance_paise BIGINT NOT NULL DEFAULT 0,
    pending_balance_paise BIGINT NOT NULL DEFAULT 0,
    locked_balance_paise BIGINT NOT NULL DEFAULT 0,
    is_frozen BOOLEAN NOT NULL DEFAULT false,
    freeze_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_user_wallets_user UNIQUE (user_id),
    CONSTRAINT chk_available_balance_non_negative CHECK (available_balance_paise >= 0),
    CONSTRAINT chk_pending_balance_non_negative CHECK (pending_balance_paise >= 0),
    CONSTRAINT chk_locked_balance_non_negative CHECK (locked_balance_paise >= 0)
);

-- Indexes for user_wallets
CREATE INDEX IF NOT EXISTS idx_user_wallets_user ON public.user_wallets (user_id);

CREATE INDEX IF NOT EXISTS idx_user_wallets_role ON public.user_wallets (role);

CREATE INDEX IF NOT EXISTS idx_user_wallets_frozen ON public.user_wallets (is_frozen)
WHERE
    is_frozen = true;

-- 2. Create wallet_transactions table (Immutable Financial Ledger)
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES public.user_wallets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    transaction_type VARCHAR(64) NOT NULL,
    direction VARCHAR(16) NOT NULL,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    balance_after_paise BIGINT NOT NULL CHECK (balance_after_paise >= 0),
    status VARCHAR(32) NOT NULL DEFAULT 'completed',
    reference_type VARCHAR(64),
    reference_id VARCHAR(128),
    idempotency_key VARCHAR(256) NOT NULL,
    description TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_wallet_transactions_idempotency UNIQUE (idempotency_key),
    CONSTRAINT chk_direction_valid CHECK (direction IN ('credit', 'debit')),
    CONSTRAINT chk_status_valid CHECK (status IN ('pending', 'completed', 'reversed', 'failed'))
);

-- Indexes for wallet_transactions
CREATE INDEX IF NOT EXISTS idx_wallet_tx_wallet_created ON public.wallet_transactions (wallet_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_user_created ON public.wallet_transactions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_reference ON public.wallet_transactions (reference_type, reference_id);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_status ON public.wallet_transactions (status);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_type ON public.wallet_transactions (transaction_type);

-- 3. Create wallet_audit_logs table
CREATE TABLE IF NOT EXISTS public.wallet_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES public.user_wallets(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    action VARCHAR(64) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for wallet_audit_logs
CREATE INDEX IF NOT EXISTS idx_wallet_audit_wallet_created ON public.wallet_audit_logs (wallet_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_audit_actor ON public.wallet_audit_logs (actor_id);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.user_wallets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.wallet_audit_logs ENABLE ROW LEVEL SECURITY;

-- 5. Default policies (Service role bypasses RLS)
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'user_wallets' AND policyname = 'user_wallets_owner_read'
    ) THEN
        CREATE POLICY user_wallets_owner_read ON public.user_wallets
            FOR SELECT USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'wallet_transactions' AND policyname = 'wallet_transactions_owner_read'
    ) THEN
        CREATE POLICY wallet_transactions_owner_read ON public.wallet_transactions
            FOR SELECT USING (auth.uid() = user_id);
    END IF;
END $$;

-- 6. Seed initial Library Financial Policy in system_settings if not present
INSERT INTO public.system_settings (key, value, is_public)
VALUES (
    'library_financial_policy',
    '{
        "is_reward_system_active": true,
        "reward_release_enabled": true,
        "require_free_quota_for_rewards": true,
        "monthly_free_content_quota": 3,
        "monthly_premium_content_quota": 5,
        "fixed_reward_per_premium_paise": 5000,
        "monthly_reward_count_cap": 20,
        "max_monthly_earnings_paise": 100000,
        "reward_hold_period_days": 14,
        "allow_student_refund_to_wallet": true,
        "allow_aspirant_refund_to_wallet": true,
        "max_single_adjustment_paise": 500000,
        "version": 1,
        "audit_history": []
    }'::jsonb,
    false
)
ON CONFLICT (key) DO NOTHING;