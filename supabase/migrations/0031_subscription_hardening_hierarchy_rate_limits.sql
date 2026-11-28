-- supabase/migrations/0031_subscription_hardening_hierarchy_rate_limits.sql

-- 1. Update the seeded active plan 'Premium Test Pack' (PREMIUM_MOCK_PACK) to have a meaningful tier_rank
UPDATE public.subscription_plans 
SET tier_rank = 3, updated_at = now() 
WHERE code = 'PREMIUM_MOCK_PACK';

-- 2. Add database constraint: active plans must have a tier_rank > 0 to ensure downgrade protection is active
ALTER TABLE public.subscription_plans 
DROP CONSTRAINT IF EXISTS check_active_plan_tier;

ALTER TABLE public.subscription_plans 
ADD CONSTRAINT check_active_plan_tier CHECK (status <> 'active' OR tier_rank > 0);

-- 3. Create api_rate_limits table for database-backed rate limiting
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    ip_address VARCHAR(45) NOT NULL,
    endpoint VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexing for fast queries and pruning
CREATE INDEX IF NOT EXISTS idx_api_rate_limits_query 
ON public.api_rate_limits(endpoint, user_id, ip_address, created_at DESC);

-- Enable RLS on rate limit logs (Admin access only)
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'api_rate_limits' 
          AND policyname = 'policy_rate_limits_admin'
    ) THEN
        CREATE POLICY policy_rate_limits_admin 
        ON public.api_rate_limits FOR ALL 
        TO authenticated 
        USING (EXISTS (
            SELECT 1 FROM public.user_roles ur 
            JOIN public.roles r ON ur.role_id = r.id 
            WHERE ur.user_id = auth.uid() AND r.code = 'admin'
        ));
    END IF;
END $$;

-- 4. Create check_api_rate_limit function
CREATE OR REPLACE FUNCTION public.check_api_rate_limit(
    p_user_id UUID,
    p_ip_address VARCHAR,
    p_endpoint VARCHAR,
    p_limit INT,
    p_window_seconds INT
)
RETURNS JSONB AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
    v_cutoff TIMESTAMPTZ := v_now - (p_window_seconds || ' seconds')::INTERVAL;
    v_count INT;
    v_oldest TIMESTAMPTZ;
    v_retry_after INT;
BEGIN
    -- Delete rate limit logs older than current window to prevent database bloat
    DELETE FROM public.api_rate_limits WHERE created_at < v_cutoff;

    -- Count requests within window for either this user_id or this ip_address on this endpoint
    SELECT count(*)::INT INTO v_count
    FROM public.api_rate_limits
    WHERE endpoint = p_endpoint
      AND (
        (user_id IS NOT NULL AND user_id = p_user_id) 
        OR 
        (ip_address = p_ip_address)
      )
      AND created_at > v_cutoff;

    IF v_count >= p_limit THEN
        -- Find the oldest request time in window to compute Retry-After
        SELECT min(created_at) INTO v_oldest
        FROM public.api_rate_limits
        WHERE endpoint = p_endpoint
          AND (
            (user_id IS NOT NULL AND user_id = p_user_id) 
            OR 
            (ip_address = p_ip_address)
          )
          AND created_at > v_cutoff;

        v_retry_after := CEIL(EXTRACT(EPOCH FROM (v_oldest + (p_window_seconds || ' seconds')::INTERVAL - v_now)));
        IF v_retry_after < 1 THEN
            v_retry_after := 1;
        END IF;

        RETURN jsonb_build_object('allowed', false, 'retry_after', v_retry_after);
    END IF;

    -- Insert log of request
    INSERT INTO public.api_rate_limits (user_id, ip_address, endpoint, created_at)
    VALUES (p_user_id, p_ip_address, p_endpoint, v_now);

    RETURN jsonb_build_object('allowed', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;

-- 5. Extend webhook_processing_jobs with retrying columns
ALTER TABLE public.webhook_processing_jobs 
ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS max_attempts INT NOT NULL DEFAULT 5;

-- Create indexes on webhook_processing_jobs for execution and retry queries
CREATE INDEX IF NOT EXISTS idx_webhook_jobs_claim 
ON public.webhook_processing_jobs(status, next_retry_at, available_at);

-- 6. Create concurrent-safe claim_next_webhook_job function
CREATE OR REPLACE FUNCTION public.claim_next_webhook_job(
    p_lock_timeout_seconds INT DEFAULT 60
)
RETURNS TABLE (
    r_job_id UUID,
    r_event_id VARCHAR,
    r_attempt_count INT
) AS $$
DECLARE
    v_job_id UUID;
    v_event_id VARCHAR;
    v_attempt_count INT;
    v_now TIMESTAMPTZ := now();
BEGIN
    -- Select the next pending or failed job that has passed its next_retry_at time and is not locked
    SELECT job_id, event_id, attempt_count
    INTO v_job_id, v_event_id, v_attempt_count
    FROM public.webhook_processing_jobs
    WHERE status IN ('pending', 'failed')
      AND attempt_count < max_attempts
      AND next_retry_at <= v_now
      AND (locked_at IS NULL OR locked_at < v_now - (p_lock_timeout_seconds || ' seconds')::INTERVAL)
    ORDER BY available_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF v_job_id IS NOT NULL THEN
        -- Atomically transition status to processing and set locked_at
        UPDATE public.webhook_processing_jobs
        SET status = 'processing',
            locked_at = v_now,
            attempt_count = attempt_count + 1
        WHERE job_id = v_job_id;

        r_job_id := v_job_id;
        r_event_id := v_event_id;
        r_attempt_count := v_attempt_count + 1;
        RETURN NEXT;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;
