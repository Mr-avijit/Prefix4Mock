-- Additive non-destructive migration for concurrency-safe question locking/reservations
-- Preserves all existing data and enforces single active reservation per question across all sessions.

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
  released_at TIMESTAMPTZ(6) NULL,
  release_reason VARCHAR(64) NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_sqr_status CHECK (status IN ('active', 'released'))
);

-- Critical concurrency guard: guarantees at most ONE active reservation per question across all users/sessions
CREATE UNIQUE INDEX IF NOT EXISTS uq_session_question_reservations_active_question
  ON public.session_question_reservations (question_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_sqr_session_status
  ON public.session_question_reservations (session_id, status);

CREATE INDEX IF NOT EXISTS idx_sqr_question_status
  ON public.session_question_reservations (question_id, status);
