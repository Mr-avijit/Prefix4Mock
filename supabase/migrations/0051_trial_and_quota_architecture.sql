-- Migration: 0051_trial_and_quota_architecture.sql
-- Description: Centralized Subscription, Trial Quota, and Entitlement Architecture
-- Target Tables:
--   1. public.trial_policy_revisions
--   2. public.trial_policies
--   3. public.user_trials
--   4. public.trial_usage_logs
--   5. public.trial_migrations
--   6. public.trial_migration_items
--   7. public.expert_monthly_usage
--   8. public.expert_usage_events
-- Column Additions:
--   - public.test_sessions.termination_reason
-- Check Constraint:
--   - public.subscription_plans.visibility_type ('student', 'aspirant', 'both', 'expert')

-- 1. Create trial_policy_revisions (Immutable Historical Log)
CREATE TABLE IF NOT EXISTS public.trial_policy_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role VARCHAR(20) NOT NULL,
    revision_number INT NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    duration_days INT NOT NULL,
    mock_quota INT NOT NULL,
    quiz_quota INT NOT NULL,
    created_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    change_summary TEXT NULL,
    CONSTRAINT unique_role_revision UNIQUE (role, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_trial_policy_revisions_role ON public.trial_policy_revisions(role);

-- 2. Create trial_policies (Authoritative Role Pointer)
CREATE TABLE IF NOT EXISTS public.trial_policies (
    role VARCHAR(20) PRIMARY KEY,
    current_revision_id UUID NULL REFERENCES public.trial_policy_revisions(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Create user_trials (Per-User Trial State Locked to Policy Revision)
CREATE TABLE IF NOT EXISTS public.user_trials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    role VARCHAR(20) NOT NULL,
    policy_revision_id UUID NOT NULL REFERENCES public.trial_policy_revisions(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    started_at TIMESTAMPTZ NULL,
    expires_at TIMESTAMPTZ NULL,
    mock_quota_total INT NOT NULL,
    mock_quota_used INT NOT NULL DEFAULT 0,
    quiz_quota_total INT NOT NULL,
    quiz_quota_used INT NOT NULL DEFAULT 0,
    locked_reason VARCHAR(100) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_user_role_trial UNIQUE (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_trials_user_status ON public.user_trials(user_id, status);
CREATE INDEX IF NOT EXISTS idx_user_trials_policy_revision ON public.user_trials(policy_revision_id);

-- 4. Create trial_usage_logs (Append-Only Quota Ledger)
CREATE TABLE IF NOT EXISTS public.trial_usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(150) NOT NULL UNIQUE,
    user_trial_id UUID NOT NULL REFERENCES public.user_trials(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    session_id UUID NULL REFERENCES public.test_sessions(id) ON DELETE RESTRICT,
    attempt_type VARCHAR(20) NOT NULL,
    action_type VARCHAR(30) NOT NULL,
    delta_mock INT NOT NULL DEFAULT 0,
    delta_quiz INT NOT NULL DEFAULT 0,
    remaining_mock_quota INT NOT NULL,
    remaining_quiz_quota INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reason TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_trial_usage_user_trial ON public.trial_usage_logs(user_trial_id);
CREATE INDEX IF NOT EXISTS idx_trial_usage_session_attempt ON public.trial_usage_logs(session_id, attempt_type);
CREATE INDEX IF NOT EXISTS idx_trial_usage_user ON public.trial_usage_logs(user_id);

-- 5. Create trial_migrations (Admin Batch Migration Tracking)
CREATE TABLE IF NOT EXISTS public.trial_migrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    migration_batch_id VARCHAR(100) NOT NULL UNIQUE,
    admin_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    target_role VARCHAR(20) NOT NULL,
    from_policy_revision_id UUID NOT NULL REFERENCES public.trial_policy_revisions(id) ON DELETE RESTRICT,
    to_policy_revision_id UUID NOT NULL REFERENCES public.trial_policy_revisions(id) ON DELETE RESTRICT,
    total_candidates INT NOT NULL,
    successful_count INT NOT NULL DEFAULT 0,
    failed_count INT NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'preview',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ NULL
);

-- 6. Create trial_migration_items (Per-User Migration Snapshots)
CREATE TABLE IF NOT EXISTS public.trial_migration_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    migration_id UUID NOT NULL REFERENCES public.trial_migrations(id) ON DELETE RESTRICT,
    user_trial_id UUID NOT NULL REFERENCES public.user_trials(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'migrated',
    before_snapshot JSONB NOT NULL,
    after_snapshot JSONB NOT NULL,
    migrated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trial_migration_items_batch ON public.trial_migration_items(migration_id);
CREATE INDEX IF NOT EXISTS idx_trial_migration_items_user_trial ON public.trial_migration_items(user_trial_id);

-- 7. Create expert_monthly_usage (Monthly Authoring Balance Tracker)
CREATE TABLE IF NOT EXISTS public.expert_monthly_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    subscription_id UUID NOT NULL REFERENCES public.user_subscriptions(id) ON DELETE RESTRICT,
    billing_cycle_start TIMESTAMPTZ NOT NULL,
    billing_cycle_end TIMESTAMPTZ NOT NULL,
    mocks_created_count INT NOT NULL DEFAULT 0,
    questions_authored_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_expert_billing_cycle UNIQUE (subscription_id, billing_cycle_start)
);

CREATE INDEX IF NOT EXISTS idx_expert_monthly_usage_user ON public.expert_monthly_usage(user_id);

-- 8. Create expert_usage_events (Append-Only Expert Usage Ledger)
CREATE TABLE IF NOT EXISTS public.expert_usage_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(150) NOT NULL UNIQUE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    subscription_id UUID NOT NULL REFERENCES public.user_subscriptions(id) ON DELETE RESTRICT,
    event_type VARCHAR(40) NOT NULL,
    delta INT NOT NULL DEFAULT 1,
    mock_id UUID NULL REFERENCES public.mocks(id) ON DELETE RESTRICT,
    billing_cycle_start TIMESTAMPTZ NOT NULL,
    billing_cycle_end TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    metadata JSONB NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_expert_events_sub_type ON public.expert_usage_events(subscription_id, event_type);
CREATE INDEX IF NOT EXISTS idx_expert_events_user ON public.expert_usage_events(user_id);

-- 9. Add termination_reason to test_sessions
ALTER TABLE public.test_sessions ADD COLUMN IF NOT EXISTS termination_reason VARCHAR(50) DEFAULT NULL;

-- 10. Extend subscription_plans.visibility_type to support 'expert'
DO $$
BEGIN
    ALTER TABLE public.subscription_plans DROP CONSTRAINT IF EXISTS chk_subscription_plans_visibility_type;
    ALTER TABLE public.subscription_plans ADD CONSTRAINT chk_subscription_plans_visibility_type 
        CHECK (visibility_type IS NULL OR visibility_type IN ('student', 'aspirant', 'both', 'expert'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

