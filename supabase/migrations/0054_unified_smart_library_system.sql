-- =============================================================================
-- Migration: 0054_unified_smart_library_system.sql
-- Description: Creates unified schema for Smart Educational Library System
-- Tables:
--   1. library_resources
--   2. library_resource_exams
--   3. library_assignments
--   4. library_bookmarks
--   5. library_access_logs
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Create Enums if they do not already exist
DO $$ BEGIN
  CREATE TYPE library_resource_type_enum AS ENUM (
    'notes',
    'suggestion',
    'study_material',
    'revision_notes',
    'question_paper',
    'previous_year_question',
    'practice_worksheet',
    'answer_sheet',
    'solution',
    'assignment',
    'homework',
    'exam_prep_guide',
    'formula_sheet',
    'short_notes',
    'mind_map',
    'infographic',
    'other'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE library_audience_type_enum AS ENUM (
    'all',
    'student',
    'aspirant',
    'specific_users'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE library_download_policy_enum AS ENUM (
    'download_allowed',
    'preview_only',
    'subscription_required',
    'download_disabled'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE library_access_type_enum AS ENUM (
    'free',
    'subscription_protected',
    'assigned_only'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE library_status_enum AS ENUM (
    'draft',
    'published',
    'scheduled',
    'archived'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. Master Table: library_resources
CREATE TABLE IF NOT EXISTS public.library_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  resource_type library_resource_type_enum NOT NULL DEFAULT 'study_material',
  audience_type library_audience_type_enum NOT NULL DEFAULT 'all',
  
  -- Storage & File Details
  file_key VARCHAR(500) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  mime_type VARCHAR(100) NOT NULL,
  file_extension VARCHAR(20) NOT NULL,
  
  -- Policies & Permissions
  download_policy library_download_policy_enum NOT NULL DEFAULT 'download_allowed',
  access_type library_access_type_enum NOT NULL DEFAULT 'free',
  
  -- Academic & School Targeting
  school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  topic_id UUID REFERENCES public.topics(id) ON DELETE SET NULL,
  target_academic_year VARCHAR(50),
  
  -- Publication Lifecycle
  status library_status_enum NOT NULL DEFAULT 'published',
  published_at TIMESTAMPTZ DEFAULT NOW(),
  scheduled_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  version INT NOT NULL DEFAULT 1,
  
  -- Engagement Metrics
  view_count INT NOT NULL DEFAULT 0,
  download_count INT NOT NULL DEFAULT 0,
  
  -- Creator & Role Metadata
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  owner_role VARCHAR(50) NOT NULL DEFAULT 'admin',
  tags JSONB DEFAULT '[]'::jsonb,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Junction Table for Multi-Exam Targeting (Aspirant Library)
CREATE TABLE IF NOT EXISTS public.library_resource_exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id UUID NOT NULL REFERENCES public.library_resources(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  exam_category_id UUID REFERENCES public.exam_categories(id) ON DELETE SET NULL,
  target_year INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_resource_exam UNIQUE (resource_id, exam_id)
);

-- 4. User-Specific Assignments Table
CREATE TABLE IF NOT EXISTS public.library_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id UUID NOT NULL REFERENCES public.library_resources(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,
  CONSTRAINT unique_resource_user_assignment UNIQUE (resource_id, user_id)
);

-- 5. User Bookmarks Table
CREATE TABLE IF NOT EXISTS public.library_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id UUID NOT NULL REFERENCES public.library_resources(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_resource_user_bookmark UNIQUE (resource_id, user_id)
);

-- 6. Access and Download Audit Logs Table
CREATE TABLE IF NOT EXISTS public.library_access_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id UUID NOT NULL REFERENCES public.library_resources(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action VARCHAR(50) NOT NULL, -- 'view', 'preview', 'download'
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. High-Performance Indexes
CREATE INDEX IF NOT EXISTS idx_lib_res_status_audience ON public.library_resources(status, audience_type);
CREATE INDEX IF NOT EXISTS idx_lib_res_school_class ON public.library_resources(school_id, class_id);
CREATE INDEX IF NOT EXISTS idx_lib_res_subject ON public.library_resources(subject_id);
CREATE INDEX IF NOT EXISTS idx_lib_res_created_by ON public.library_resources(created_by);
CREATE INDEX IF NOT EXISTS idx_lib_res_access_type ON public.library_resources(access_type);
CREATE INDEX IF NOT EXISTS idx_lib_res_published_at ON public.library_resources(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_lib_exams_exam_id ON public.library_resource_exams(exam_id);
CREATE INDEX IF NOT EXISTS idx_lib_assignments_user ON public.library_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_lib_bookmarks_user ON public.library_bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_lib_access_logs_resource ON public.library_access_logs(resource_id);
CREATE INDEX IF NOT EXISTS idx_lib_access_logs_user ON public.library_access_logs(user_id);
