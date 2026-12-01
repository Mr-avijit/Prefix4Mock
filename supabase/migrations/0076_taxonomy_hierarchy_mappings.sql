-- Prefix4Mock — Phase 4 Additive Migration
-- Purpose: Establish database-backed Student (Class -> Subject) and Aspirant (Exam Category -> Subject)
-- hierarchy mappings without breaking existing flat subjects, topics, questions, or mocks.
-- Note: Topics already reference subjects(id) via topics.subject_id.
-- Note: Existing unmapped legacy rows are intentionally left unmapped (no guessed mappings).

CREATE TABLE IF NOT EXISTS public.class_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_class_subject UNIQUE (class_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_class_subjects_class
  ON public.class_subjects(class_id);

CREATE INDEX IF NOT EXISTS idx_class_subjects_subject
  ON public.class_subjects(subject_id);

CREATE TABLE IF NOT EXISTS public.exam_category_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_category_id UUID NOT NULL REFERENCES public.exam_categories(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_exam_category_subject UNIQUE (exam_category_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_category_subjects_category
  ON public.exam_category_subjects(exam_category_id);

CREATE INDEX IF NOT EXISTS idx_exam_category_subjects_subject
  ON public.exam_category_subjects(subject_id);

-- Speed up topic filtering on questions and question count lookups
CREATE INDEX IF NOT EXISTS idx_question_topics_topic
  ON public.question_topics(topic_id);

-- Row Level Security policies matching existing public taxonomy tables (0003_rls_policies.sql)
ALTER TABLE public.class_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_category_subjects ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'class_subjects'
      AND policyname = 'policy_class_subjects_select'
  ) THEN
    CREATE POLICY policy_class_subjects_select
      ON public.class_subjects FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'class_subjects'
      AND policyname = 'policy_class_subjects_write'
  ) THEN
    CREATE POLICY policy_class_subjects_write
      ON public.class_subjects FOR ALL TO authenticated
      USING (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'exam_category_subjects'
      AND policyname = 'policy_exam_category_subjects_select'
  ) THEN
    CREATE POLICY policy_exam_category_subjects_select
      ON public.exam_category_subjects FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'exam_category_subjects'
      AND policyname = 'policy_exam_category_subjects_write'
  ) THEN
    CREATE POLICY policy_exam_category_subjects_write
      ON public.exam_category_subjects FOR ALL TO authenticated
      USING (public.is_admin());
  END IF;
END $$;
