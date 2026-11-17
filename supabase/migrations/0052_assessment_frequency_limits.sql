-- Migration: 0052_assessment_frequency_limits.sql
-- Description: Configurable hourly, daily, weekly, and monthly assessment frequency limit architecture for Student & Aspirant

-- 1. Create table: assessment_rate_limit_policies
CREATE TABLE IF NOT EXISTS public.assessment_rate_limit_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role VARCHAR(20) NOT NULL, -- 'student', 'aspirant'
    applies_to VARCHAR(20) NOT NULL DEFAULT 'all', -- 'all', 'trial', 'paid'
    is_enabled BOOLEAN NOT NULL DEFAULT false,
    max_attempts_per_hour INT NULL,
    max_attempts_per_day INT NULL,
    max_attempts_per_week INT NULL,
    max_attempts_per_month INT NULL,
    count_scope VARCHAR(30) NOT NULL DEFAULT 'combined', -- 'combined', 'separate_by_type'
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,

    CONSTRAINT chk_rate_limit_role CHECK (role IN ('student', 'aspirant')),
    CONSTRAINT chk_rate_limit_applies_to CHECK (applies_to IN ('all', 'trial', 'paid')),
    CONSTRAINT chk_rate_limit_count_scope CHECK (count_scope IN ('combined', 'separate_by_type')),
    CONSTRAINT chk_rate_limit_max_hour CHECK (max_attempts_per_hour IS NULL OR max_attempts_per_hour > 0),
    CONSTRAINT chk_rate_limit_max_day CHECK (max_attempts_per_day IS NULL OR max_attempts_per_day > 0),
    CONSTRAINT chk_rate_limit_max_week CHECK (max_attempts_per_week IS NULL OR max_attempts_per_week > 0),
    CONSTRAINT chk_rate_limit_max_month CHECK (max_attempts_per_month IS NULL OR max_attempts_per_month > 0),
    CONSTRAINT uq_rate_limit_policy_role_scope UNIQUE (role, applies_to)
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_policies_role_status 
    ON public.assessment_rate_limit_policies(role, is_enabled);

-- 2. Create table: assessment_attempt_events
CREATE TABLE IF NOT EXISTS public.assessment_attempt_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(150) NOT NULL UNIQUE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    role VARCHAR(20) NOT NULL,
    session_id UUID NOT NULL REFERENCES public.test_sessions(id) ON DELETE RESTRICT,
    assessment_type VARCHAR(30) NOT NULL, -- 'mock', 'quiz'
    entitlement_type VARCHAR(20) NOT NULL, -- 'trial', 'paid'
    started_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_attempt_event_role CHECK (role IN ('student', 'aspirant')),
    CONSTRAINT chk_attempt_event_entitlement CHECK (entitlement_type IN ('trial', 'paid')),
    CONSTRAINT uq_attempt_event_session UNIQUE (session_id)
);

CREATE INDEX IF NOT EXISTS idx_attempt_events_user_role_window 
    ON public.assessment_attempt_events(user_id, role, started_at);

CREATE INDEX IF NOT EXISTS idx_attempt_events_user_type_window 
    ON public.assessment_attempt_events(user_id, assessment_type, started_at);

-- 3. Create table: assessment_rate_limit_locks
CREATE TABLE IF NOT EXISTS public.assessment_rate_limit_locks (
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    role VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

    PRIMARY KEY (user_id, role),
    CONSTRAINT chk_rate_limit_lock_role CHECK (role IN ('student', 'aspirant'))
);

