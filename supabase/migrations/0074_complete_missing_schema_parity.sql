-- =============================================================================
-- Migration: 0074_complete_missing_schema_parity.sql
-- Description: Establishes complete SQL schema parity for tables defined in
--              Prisma schema and application controllers but missing dedicated
--              migrations: aspirant_target_exams and question_audit_logs.
-- =============================================================================

-- 1. Table: public.aspirant_target_exams
-- Many-to-many relationship mapping aspirant profiles to target competitive exams.
-- Actively utilized in auth.controller, library.service, and onboarding flows.
CREATE TABLE IF NOT EXISTS public.aspirant_target_exams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aspirant_profile_id UUID NOT NULL REFERENCES public.aspirant_profiles(id) ON DELETE CASCADE,
    exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT unique_aspirant_exam UNIQUE (aspirant_profile_id, exam_id)
);

CREATE INDEX IF NOT EXISTS idx_aspirant_target_exams_profile 
    ON public.aspirant_target_exams(aspirant_profile_id);

CREATE INDEX IF NOT EXISTS idx_aspirant_target_exams_exam 
    ON public.aspirant_target_exams(exam_id);

-- Enable Row Level Security (RLS)
ALTER TABLE public.aspirant_target_exams ENABLE ROW LEVEL SECURITY;

-- 2. Table: public.question_audit_logs
-- Append-only audit trail for question authoring, status transitions, and moderation reviews.
CREATE TABLE IF NOT EXISTS public.question_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL,
    performed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    old_status VARCHAR(50),
    new_status VARCHAR(50),
    reason TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_question_audit_logs_question 
    ON public.question_audit_logs(question_id);

CREATE INDEX IF NOT EXISTS idx_question_audit_logs_actor 
    ON public.question_audit_logs(performed_by);

CREATE INDEX IF NOT EXISTS idx_question_audit_logs_created 
    ON public.question_audit_logs(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE public.question_audit_logs ENABLE ROW LEVEL SECURITY;
