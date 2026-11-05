-- Migration 0049: Live Sessions Management (Mocks + Quizzes) and Pre-Registrations

-- 1. Extend public.mocks with session_type and direct taxonomy foreign keys
ALTER TABLE public.mocks 
  ADD COLUMN IF NOT EXISTS session_type VARCHAR(50) NOT NULL DEFAULT 'mock',
  ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS exam_id UUID REFERENCES public.exams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS exam_category_id UUID REFERENCES public.exam_categories(id) ON DELETE SET NULL;

-- 2. Create indexes for performance filtering
CREATE INDEX IF NOT EXISTS idx_mocks_session_type ON public.mocks(session_type);
CREATE INDEX IF NOT EXISTS idx_mocks_class_id ON public.mocks(class_id);
CREATE INDEX IF NOT EXISTS idx_mocks_subject_id ON public.mocks(subject_id);
CREATE INDEX IF NOT EXISTS idx_mocks_exam_id ON public.mocks(exam_id);
CREATE INDEX IF NOT EXISTS idx_mocks_exam_category_id ON public.mocks(exam_category_id);
CREATE INDEX IF NOT EXISTS idx_mocks_type_status ON public.mocks(session_type, status);

-- 3. Dedicated Pre-Registration table
CREATE TABLE IF NOT EXISTS public.session_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  registered_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  status VARCHAR(50) NOT NULL DEFAULT 'registered',
  CONSTRAINT uq_session_registration UNIQUE (mock_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_session_reg_mock ON public.session_registrations(mock_id);
CREATE INDEX IF NOT EXISTS idx_session_reg_user ON public.session_registrations(user_id);
CREATE INDEX IF NOT EXISTS idx_session_reg_status ON public.session_registrations(status);
