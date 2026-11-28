-- supabase/migrations/0032_billing_addresses_and_subscription_hardening.sql
-- Adds: billing_addresses table, suspended subscription status,
--       audit log enrichment columns, description column on plans.

-- 1. Add 'suspended' to subscription_status_enum (idempotent)
DO $$
BEGIN
    ALTER TYPE public.subscription_status_enum ADD VALUE IF NOT EXISTS 'suspended';
EXCEPTION WHEN OTHERS THEN null;
END $$;

-- 2. billing_addresses table for structured billing address storage
CREATE TABLE IF NOT EXISTS public.billing_addresses (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    street       TEXT,
    locality     TEXT,
    district_city VARCHAR(100),
    state        VARCHAR(100),
    pincode      VARCHAR(20),
    is_default   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Only one default address per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_addresses_default
    ON public.billing_addresses (user_id)
    WHERE is_default = TRUE;

-- Fast lookup by user
CREATE INDEX IF NOT EXISTS idx_billing_addresses_user
    ON public.billing_addresses (user_id);

-- RLS on billing_addresses
ALTER TABLE public.billing_addresses ENABLE ROW LEVEL SECURITY;

-- Users can only manage their own billing addresses
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'billing_addresses' 
          AND policyname = 'policy_billing_addresses_user'
    ) THEN
        CREATE POLICY policy_billing_addresses_user
            ON public.billing_addresses FOR ALL
            TO authenticated
            USING (user_id = auth.uid())
            WITH CHECK (user_id = auth.uid());
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'billing_addresses' 
          AND policyname = 'policy_billing_addresses_admin_read'
    ) THEN
        CREATE POLICY policy_billing_addresses_admin_read
            ON public.billing_addresses FOR SELECT
            TO authenticated
            USING (EXISTS (
                SELECT 1 FROM public.user_roles ur
                JOIN public.roles r ON ur.role_id = r.id
                WHERE ur.user_id = auth.uid() AND r.code = 'admin'
            ));
    END IF;
END $$;

-- 3. Enrich subscription_audit_logs with admin action tracking
ALTER TABLE public.subscription_audit_logs
    ADD COLUMN IF NOT EXISTS admin_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS previous_state JSONB DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS new_state      JSONB DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS request_id    VARCHAR(100) DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_user
    ON public.subscription_audit_logs (admin_user_id, created_at DESC);

-- 4. Add description column to subscription_plans (if not already present)
ALTER TABLE public.subscription_plans
    ADD COLUMN IF NOT EXISTS description TEXT DEFAULT NULL;

-- 5. Add badge column to subscription_plans (used by admin wizard and plan cards)
ALTER TABLE public.subscription_plans
    ADD COLUMN IF NOT EXISTS badge VARCHAR(100) DEFAULT NULL;

-- 6. Add suspended_at column to user_subscriptions
ALTER TABLE public.user_subscriptions
    ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ DEFAULT NULL;

-- 7. Update updated_at trigger for billing_addresses
CREATE OR REPLACE TRIGGER set_billing_addresses_updated_at
    BEFORE UPDATE ON public.billing_addresses
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
