-- =============================================================================
-- Migration: 0060_admin_announcement_review_and_verification.sql
-- Description: Admin Announcement Review, Job Source Verification & Moderation
--
-- Adds:
-- 1. Ensure announcement_status_enum includes 'rejected' and 'changes_requested'
-- 2. Audit log table public.announcement_job_verification_logs for job verification history
-- 3. Expanded CHECK constraint on public.announcement_reports for job-specific report reasons
-- 4. Administrative Row Level Security (RLS) policies for job details and verification logs
-- =============================================================================

-- 1. Extend announcement status enum with 'rejected' and 'changes_requested'
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum 
    WHERE enumlabel = 'rejected' 
      AND enumtypid = 'announcement_status_enum'::regtype
  ) THEN
    ALTER TYPE announcement_status_enum ADD VALUE 'rejected';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_enum 
    WHERE enumlabel = 'changes_requested' 
      AND enumtypid = 'announcement_status_enum'::regtype
  ) THEN
    ALTER TYPE announcement_status_enum ADD VALUE 'changes_requested';
  END IF;
END $$;

-- 2. Verification audit log table
CREATE TABLE IF NOT EXISTS public.announcement_job_verification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  job_details_id UUID NOT NULL REFERENCES public.announcement_job_details(id) ON DELETE CASCADE,
  action VARCHAR(30) NOT NULL CHECK (action IN ('verified', 'unverified', 'note_added')),
  verified_by UUID NOT NULL REFERENCES public.users(id),
  previous_status BOOLEAN NOT NULL DEFAULT false,
  new_status BOOLEAN NOT NULL,
  note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Indexes for verification audit log table
CREATE INDEX IF NOT EXISTS idx_job_verification_logs_announcement 
  ON public.announcement_job_verification_logs(announcement_id);

CREATE INDEX IF NOT EXISTS idx_job_verification_logs_created_at 
  ON public.announcement_job_verification_logs(created_at DESC);

-- 4. Enable RLS and setup policies for verification logs
ALTER TABLE public.announcement_job_verification_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'announcement_job_verification_logs' 
      AND policyname = 'Admin manage verification logs'
  ) THEN
    CREATE POLICY "Admin manage verification logs" ON public.announcement_job_verification_logs
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
END $$;

-- 5. Administrative RLS for announcement_job_details
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'announcement_job_details' 
      AND policyname = 'Admin manage all job details'
  ) THEN
    CREATE POLICY "Admin manage all job details" ON public.announcement_job_details
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
END $$;

-- 6. Update CHECK constraint on announcement_reports to permit job-specific report reasons
DO $$ BEGIN
  -- Drop existing constraint if it exists to allow update
  ALTER TABLE public.announcement_reports 
    DROP CONSTRAINT IF EXISTS announcement_reports_reason_check;

  -- Add updated constraint with career/job moderation reasons
  ALTER TABLE public.announcement_reports
    ADD CONSTRAINT announcement_reports_reason_check CHECK (
      reason IN (
        'spam',
        'inappropriate',
        'misleading',
        'harassment',
        'fraudulent_listing',
        'fake_organization',
        'incorrect_eligibility',
        'incorrect_deadline',
        'broken_application_url',
        'expired_listing',
        'misleading_salary',
        'other'
      )
    );
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Constraint update skipped or handled: %', SQLERRM;
END $$;
