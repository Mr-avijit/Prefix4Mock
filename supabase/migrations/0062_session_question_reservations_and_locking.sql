-- Migration 0062: Session Question Reservations & Concurrency Locking Engine
-- Establishes the authoritative database foundation for atomic question locking,
-- soft draft leases with expiration, persistent session reservations, and full auditability.

BEGIN;

-- 1. Create session_question_reservations table if completely absent
CREATE TABLE IF NOT EXISTS public.session_question_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
  reserved_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  reserved_role VARCHAR(32) NOT NULL DEFAULT 'admin',
  session_type VARCHAR(32) NOT NULL DEFAULT 'mock',
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  lock_reason VARCHAR(64) NOT NULL DEFAULT 'session_draft',
  reserved_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ(6) NULL,
  last_heartbeat_at TIMESTAMPTZ(6) NULL,
  released_at TIMESTAMPTZ(6) NULL,
  release_reason VARCHAR(64) NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

-- 1b. Additive lifecycle columns for databases where the table already exists in legacy form
ALTER TABLE public.session_question_reservations
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ(6) NULL,
  ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ(6) NULL;

-- 1c. Upgrade status check constraint to support soft leases and persistent reservations safely
ALTER TABLE public.session_question_reservations
  DROP CONSTRAINT IF EXISTS chk_sqr_status;

ALTER TABLE public.session_question_reservations
  ADD CONSTRAINT chk_sqr_status
  CHECK (status IN ('active', 'reserved_soft', 'reserved_persistent', 'released'));

-- 2. Concurrency Safety: Partial unique index guaranteeing at most ONE active reservation per question
-- Questions held in 'active', 'reserved_soft', or 'reserved_persistent' states cannot be double-booked.
-- Drop legacy index (which only filtered WHERE status = 'active') if present, then recreate covering all active states
DROP INDEX IF EXISTS public.uq_session_question_reservations_active_question;

CREATE UNIQUE INDEX IF NOT EXISTS uq_session_question_reservations_active_question
  ON public.session_question_reservations (question_id)
  WHERE status IN ('active', 'reserved_soft', 'reserved_persistent');

-- 2b. Safe data backfill for existing legacy active rows without lease expiration
UPDATE public.session_question_reservations
SET expires_at = NOW() + INTERVAL '30 minutes',
    last_heartbeat_at = NOW()
WHERE expires_at IS NULL
  AND status = 'active';

-- 3. High-performance lookup & operational indexes
CREATE INDEX IF NOT EXISTS idx_sqr_session_status
  ON public.session_question_reservations (session_id, status);

CREATE INDEX IF NOT EXISTS idx_sqr_question_status
  ON public.session_question_reservations (question_id, status);

CREATE INDEX IF NOT EXISTS idx_sqr_user_status
  ON public.session_question_reservations (reserved_by, status);

CREATE INDEX IF NOT EXISTS idx_sqr_status_lock_reason
  ON public.session_question_reservations (status, lock_reason);

-- Index for TTL cleanup of expired soft leases
CREATE INDEX IF NOT EXISTS idx_sqr_expires_at
  ON public.session_question_reservations (expires_at)
  WHERE expires_at IS NOT NULL;

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.session_question_reservations ENABLE ROW LEVEL SECURITY;

-- 5. Row Level Security Policies
-- Policy 1: Admins have full access to view, reserve, and release any question reservation
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'session_question_reservations'
      AND policyname = 'Admins have full access to reservations'
  ) THEN
    CREATE POLICY "Admins have full access to reservations"
      ON public.session_question_reservations
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- Policy 2: Experts can view reservations on sessions they own or their own reservations
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'session_question_reservations'
      AND policyname = 'Experts view own session reservations'
  ) THEN
    CREATE POLICY "Experts view own session reservations"
      ON public.session_question_reservations
      FOR SELECT
      TO authenticated
      USING (
        public.is_expert() AND (
          reserved_by = auth.uid() OR
          EXISTS (
            SELECT 1 FROM public.mocks m
            WHERE m.id = session_question_reservations.session_id
              AND m.created_by = auth.uid()
          )
        )
      );
  END IF;
END $$;

-- Policy 3: Experts can manage reservations on their own editable draft / pending_review / rejected sessions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'session_question_reservations'
      AND policyname = 'Experts manage own draft reservations'
  ) THEN
    CREATE POLICY "Experts manage own draft reservations"
      ON public.session_question_reservations
      FOR ALL
      TO authenticated
      USING (
        public.is_expert() AND
        reserved_by = auth.uid() AND
        EXISTS (
          SELECT 1 FROM public.mocks m
          WHERE m.id = session_question_reservations.session_id
            AND m.created_by = auth.uid()
            AND m.status IN ('draft', 'pending_review', 'rejected')
        )
      )
      WITH CHECK (
        public.is_expert() AND
        reserved_by = auth.uid() AND
        EXISTS (
          SELECT 1 FROM public.mocks m
          WHERE m.id = session_question_reservations.session_id
            AND m.created_by = auth.uid()
            AND m.status IN ('draft', 'pending_review', 'rejected')
        )
      );
  END IF;
END $$;

COMMIT;
