-- Migration: 0039_onboarding_schema_and_taxonomy.sql
-- Description: Production-grade onboarding schema hardening, taxonomy expansion, and school search optimization.

BEGIN;

-- 1. Student profile: add academic stream
ALTER TABLE public.student_profiles 
ADD COLUMN IF NOT EXISTS stream VARCHAR(100);

-- 2. Aspirant profile: add preparation mode
ALTER TABLE public.aspirant_profiles 
ADD COLUMN IF NOT EXISTS preparation_mode VARCHAR(50);

-- 3. Expert profile: add specialization foreign key
ALTER TABLE public.expert_profiles 
ADD COLUMN IF NOT EXISTS specialization_subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL;

-- 4. Seed Classes 5 through 9 for full K-12 coverage
INSERT INTO public.classes (name, code, sort_order, status)
VALUES 
  ('Class 5', 'class_5', 5, 'active'),
  ('Class 6', 'class_6', 6, 'active'),
  ('Class 7', 'class_7', 7, 'active'),
  ('Class 8', 'class_8', 8, 'active'),
  ('Class 9', 'class_9', 9, 'active')
ON CONFLICT (code) DO NOTHING;

-- 5. Seed popular competitive exams
INSERT INTO public.exams (name, code, exam_type, description, status)
VALUES 
  ('UPSC CSE', 'upsc_cse', 'Civil Services', 'UPSC Civil Services Examination', 'active'),
  ('WBCS', 'wbcs', 'State PSC', 'West Bengal Civil Service Examination', 'active'),
  ('SSC CGL', 'ssc_cgl', 'Staff Selection', 'Staff Selection Commission Combined Graduate Level', 'active'),
  ('IBPS PO', 'ibps_po', 'Banking', 'Institute of Banking Personnel Selection PO', 'active'),
  ('SBI PO', 'sbi_po', 'Banking', 'State Bank of India Probationary Officer', 'active'),
  ('RRB NTPC', 'rrb_ntpc', 'Railways', 'Railway Recruitment Board Non-Technical Popular Categories', 'active'),
  ('NDA', 'nda', 'Defence', 'National Defence Academy Examination', 'active'),
  ('CDS', 'cds', 'Defence', 'Combined Defence Services Examination', 'active'),
  ('AFCAT', 'afcat', 'Defence', 'Air Force Common Admission Test', 'active'),
  ('GATE', 'gate', 'Engineering', 'Graduate Aptitude Test in Engineering', 'active'),
  ('CAT', 'cat', 'Management', 'Common Admission Test', 'active'),
  ('CLAT', 'clat', 'Law', 'Common Law Admission Test', 'active')
ON CONFLICT (code) DO NOTHING;

-- 6. Seed core academic subjects for expert authoring and student tracks
INSERT INTO public.subjects (name, code, description, status)
VALUES 
  ('General Studies', 'general_studies', 'General Studies & Indian Polity', 'active'),
  ('Quantitative Aptitude', 'quantitative_aptitude', 'Mathematics & Quantitative Reasoning', 'active'),
  ('Logical Reasoning', 'logical_reasoning', 'Mental Ability & Logical Reasoning', 'active'),
  ('Current Affairs', 'current_affairs', 'National & International Current Events', 'active'),
  ('Computer Science', 'computer_science', 'Computer Science & IT Fundamentals', 'active')
ON CONFLICT (code) DO NOTHING;

-- 7. Trigram extension and high-performance search indexes on public.schools
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_schools_name_trgm ON public.schools USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_schools_udise_trgm ON public.schools USING gin (udise_code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_schools_state_district_block ON public.schools (state, district, block);

COMMIT;

