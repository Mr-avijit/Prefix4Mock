-- Migration 0020: Production Hardening
-- Location: /supabase/migrations/0020_production_hardening.sql
-- Run AFTER: 0019_subscription_system_production.sql

-- ============================================================
-- 1. Add tier_rank column to subscription_plans
-- ============================================================
-- tier_rank is an explicit integer that encodes plan hierarchy.
-- 0 = unranked (tier protection disabled for this plan)
-- 1 = Basic / Free tier
-- 2 = Standard / Pro tier
-- 3 = Premium tier
-- 4 = Enterprise tier
-- Downgrade blocked server-side when: current.tier_rank > target.tier_rank AND both > 0
ALTER TABLE public.subscription_plans
    ADD COLUMN IF NOT EXISTS tier_rank INT NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.subscription_plans.tier_rank IS
    'Explicit plan hierarchy rank. 0=unranked, 1=Basic, 2=Standard, 3=Premium, 4=Enterprise. '
    'Prevents plan-tier downgrades during active billing cycle. Set to 0 to disable protection for a specific plan.';

-- ============================================================
-- 2. Performance Index: auto_renew_supported lookups
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_plan_durations_auto_renew
    ON public.subscription_plan_durations (plan_id, auto_renew_supported)
    WHERE auto_renew_supported = TRUE;

-- ============================================================
-- 3. Performance Index: razorpay_plan_id lookups
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_plan_durations_razorpay_plan
    ON public.subscription_plan_durations (razorpay_plan_id)
    WHERE razorpay_plan_id IS NOT NULL;

-- ============================================================
-- 4. Performance Index: cron expiry job performance
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_expiry_cron
    ON public.user_subscriptions (status, ends_at)
    WHERE status IN ('active', 'grace_period', 'renewal_pending', 'cancel_at_period_end');

-- ============================================================
-- 5. Add subscription_audit_logs index for orphan error queries
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_audit_logs_action
    ON public.subscription_audit_logs (action, created_at DESC)
    WHERE action = 'orphaned_razorpay_subscription_error';

-- ============================================================
-- 6. Update existing plans with default tier_rank values
-- ============================================================
-- These are default values. Update them in the admin panel
-- to reflect your actual plan hierarchy.
-- The update is based on plan price ordering as a reasonable default.
-- Plans with price = 0 get tier_rank = 1 (free/basic)
UPDATE public.subscription_plans
    SET tier_rank = 1
    WHERE tier_rank = 0 AND price = 0;

-- ============================================================
-- IMPORTANT DEPLOYMENT NOTE
-- ============================================================
-- After running this migration:
-- 1. Open Admin > Subscription Plans
-- 2. Set tier_rank for each plan manually:
--    - Free/Basic plans: 1
--    - Standard/Pro plans: 2
--    - Premium plans: 3
--    - Enterprise plans: 4
-- 3. Set razorpay_plan_id for all durations where auto_renew_supported = true
--    These must be created manually in the Razorpay Dashboard first.
-- 4. Set CRON_SECRET environment variable (no default exists in production)
-- 5. Verify vercel.json cron is registered correctly
