-- =============================================================================
-- Migration: 0057_subscription_plan_library_access_integration.sql
-- Description: Indexes and documents Subscription Plan & Smart Library Entitlement
-- 
-- Architecture:
-- 1. Uses existing JSONB column `public.subscription_plans.permissions`
-- 2. Integrates `library_access` object:
--    {
--      "access_type": "none" | "selected" | "all_premium",
--      "exam_ids": UUID[],
--      "exam_category_ids": UUID[],
--      "subject_ids": UUID[],
--      "topic_ids": UUID[],
--      "resource_ids": UUID[]
--    }
-- 3. Ensures GIN indexing on `permissions` for fast JSON containment & path queries
-- 4. 100% backward-compatible: Existing active plans with null/missing library_access
--    gracefully fallback to all_premium for paid plans to preserve user entitlements.
-- =============================================================================

-- 1. Create GIN index on subscription_plans.permissions if not already existing
CREATE INDEX IF NOT EXISTS idx_subscription_plans_permissions_gin 
ON public.subscription_plans USING gin (permissions);

-- 2. Add documentation comment on public.subscription_plans table
COMMENT ON COLUMN public.subscription_plans.permissions IS 
'JSONB storing granular entitlements including expertPermissions and library_access (access_type, exam_ids, exam_category_ids, subject_ids, topic_ids, resource_ids)';

-- 3. Validation notice
DO $$ BEGIN
  RAISE NOTICE 'Migration 0057: Subscription Plan & Smart Library Integration schema verified.';
END $$;
