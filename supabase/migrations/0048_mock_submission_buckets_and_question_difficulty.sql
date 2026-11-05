-- Migration 0048: Expert Mock Session Question Buckets and Relation to Questions

-- 1. Create table for mock submission buckets
CREATE TABLE IF NOT EXISTS public.mock_submission_buckets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_code VARCHAR(100) UNIQUE NOT NULL,
    expert_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    mock_id UUID REFERENCES public.mocks(id) ON DELETE SET NULL,
    session_name VARCHAR(255) NOT NULL,
    session_datetime TIMESTAMPTZ(6),
    status VARCHAR(50) NOT NULL DEFAULT 'draft',
    submitted_at TIMESTAMPTZ(6),
    reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ(6),
    admin_notes TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

-- 2. Indices for fast lookup and queue filtering
CREATE INDEX IF NOT EXISTS idx_mock_buckets_expert ON public.mock_submission_buckets(expert_id);
CREATE INDEX IF NOT EXISTS idx_mock_buckets_mock ON public.mock_submission_buckets(mock_id);
CREATE INDEX IF NOT EXISTS idx_mock_buckets_status ON public.mock_submission_buckets(status);
CREATE INDEX IF NOT EXISTS idx_mock_buckets_created_at ON public.mock_submission_buckets(created_at);

-- 3. Add bucket_id to questions table
ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS bucket_id UUID REFERENCES public.mock_submission_buckets(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_questions_bucket ON public.questions(bucket_id);

