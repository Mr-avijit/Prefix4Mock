-- =============================================================================
-- Migration: 0059_expert_job_updates.sql
-- Description: Structured Job Updates & Career Opportunities for Experts
-- 
-- Adds:
-- 1. Table public.announcement_job_details with 1-to-1 relationship to public.announcements
-- 2. Constraints on opportunity_type, job_sector, job_type, application_mode
-- 3. Targeted indexes on sector, deadline, verification, and opportunity_type
-- 4. Row Level Security (RLS) policies for published & author read access
-- =============================================================================

-- 1. Create table public.announcement_job_details
CREATE TABLE IF NOT EXISTS public.announcement_job_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL UNIQUE REFERENCES public.announcements(id) ON DELETE CASCADE,
  job_title VARCHAR(255) NOT NULL,
  organization_name VARCHAR(255) NOT NULL,
  opportunity_type VARCHAR(32) NOT NULL DEFAULT 'job' CHECK (opportunity_type IN ('job', 'internship', 'apprenticeship', 'career_guidance')),
  job_sector VARCHAR(20) NOT NULL CHECK (job_sector IN ('government', 'private')),
  job_type VARCHAR(20) NULL CHECK (job_type IS NULL OR job_type IN ('teaching', 'non_teaching')),
  location VARCHAR(150) NOT NULL DEFAULT 'All India',
  total_vacancies INTEGER NULL,
  qualification_summary VARCHAR(500) NOT NULL,
  age_limit VARCHAR(100) NULL,
  salary_pay_scale VARCHAR(150) NULL,
  application_start_date TIMESTAMPTZ NULL,
  application_deadline TIMESTAMPTZ NOT NULL,
  application_mode VARCHAR(20) NOT NULL DEFAULT 'online' CHECK (application_mode IN ('online', 'offline', 'walk_in', 'email')),
  official_notification_url TEXT NULL,
  official_application_url TEXT NULL,
  source_reference_url TEXT NOT NULL,
  job_description TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT false,
  verified_by UUID NULL REFERENCES public.users(id),
  verified_at TIMESTAMPTZ NULL,
  verification_note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Performance indexes
CREATE INDEX IF NOT EXISTS idx_job_details_announcement_id 
  ON public.announcement_job_details(announcement_id);

CREATE INDEX IF NOT EXISTS idx_job_details_sector_type 
  ON public.announcement_job_details(job_sector, job_type);

CREATE INDEX IF NOT EXISTS idx_job_details_deadline 
  ON public.announcement_job_details(application_deadline);

CREATE INDEX IF NOT EXISTS idx_job_details_verified 
  ON public.announcement_job_details(is_verified);

CREATE INDEX IF NOT EXISTS idx_job_details_opportunity 
  ON public.announcement_job_details(opportunity_type);

-- 3. Row Level Security
ALTER TABLE public.announcement_job_details ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'announcement_job_details' 
      AND policyname = 'Public read published job details'
  ) THEN
    CREATE POLICY "Public read published job details" ON public.announcement_job_details
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM public.announcements a 
          WHERE a.id = announcement_job_details.announcement_id 
            AND (a.status = 'published' OR a.created_by = auth.uid())
        )
      );
  END IF;
END $$;
