-- Migration 0022: School Management Indexes
-- Location: /supabase/migrations/0022_school_management_indexes.sql
-- Run AFTER: 0021_pg_cron_subscription_expiry.sql

-- ============================================================
-- 1. Performance Index: Filter by block within district
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_schools_district_block
    ON public.schools (district, block);

-- ============================================================
-- 2. Performance Index: Filter by status and sorting by name/created_at
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_schools_status_name
    ON public.schools (status, name);

CREATE INDEX IF NOT EXISTS idx_schools_status_created_at
    ON public.schools (status, created_at DESC);

-- ============================================================
-- 3. Performance Index: Filter by category/management
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_schools_category
    ON public.schools (category);

CREATE INDEX IF NOT EXISTS idx_schools_management
    ON public.schools (management);
