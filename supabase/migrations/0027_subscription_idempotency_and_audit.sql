-- Migration 0027: Subscription Idempotency and Audit
-- Location: /supabase/migrations/0027_subscription_idempotency_and_audit.sql

-- 1. Create subscription_idempotency_keys table
CREATE TABLE IF NOT EXISTS public.subscription_idempotency_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(255) NOT NULL,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    endpoint VARCHAR(255) NOT NULL,
    method VARCHAR(50) NOT NULL,
    request_hash VARCHAR(64) NOT NULL,
    request_body JSONB,
    response_body JSONB,
    response_status INT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'processing', 'completed', 'failed'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ DEFAULT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT unique_user_endpoint_idempotency UNIQUE (idempotency_key, user_id, endpoint)
);

-- 2. Performance index for idempotency checks
CREATE INDEX IF NOT EXISTS idx_idempotency_lookup
    ON public.subscription_idempotency_keys (idempotency_key, user_id, status);

-- Enable RLS on the table
ALTER TABLE public.subscription_idempotency_keys ENABLE ROW LEVEL SECURITY;

-- Add RLS Policies: Admin has full access, users have no direct select/insert access (server-side only)
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'subscription_idempotency_keys' 
          AND policyname = 'Admin full access on idempotency keys'
    ) THEN
        CREATE POLICY "Admin full access on idempotency keys" ON public.subscription_idempotency_keys
            FOR ALL USING (
                EXISTS (
                    SELECT 1 FROM public.user_roles ur
                    JOIN public.roles r ON ur.role_id = r.id
                    WHERE ur.user_id = auth.uid() AND r.code = 'admin'
                )
            );
    END IF;
END $$;
