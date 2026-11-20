-- ==============================================================================
-- PREFIX4MOCK — MIGRATION 0056: EXAM PREPARATION ROADMAPS & GUIDED STUDY PLANS
-- ==============================================================================
-- Phase 7: Structured Roadmaps, Preparation Phases, Milestones, Actionable Tasks,
-- Resource Associations, Aspirant Enrollments & Progress Tracking.
-- ==============================================================================

-- 1. Main Roadmaps Table
CREATE TABLE IF NOT EXISTS public.library_roadmaps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
    exam_category_id UUID REFERENCES public.exam_categories(id) ON DELETE SET NULL,
    target_duration_weeks INT NOT NULL DEFAULT 12,
    estimated_total_hours INT NOT NULL DEFAULT 120,
    difficulty_level VARCHAR(50) NOT NULL DEFAULT 'intermediate', -- beginner, intermediate, advanced, comprehensive
    access_type VARCHAR(50) NOT NULL DEFAULT 'free', -- free, subscription_protected
    status VARCHAR(50) NOT NULL DEFAULT 'draft', -- draft, published, archived
    published_at TIMESTAMPTZ(6),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    owner_role VARCHAR(50) NOT NULL DEFAULT 'admin',
    tags JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lib_roadmaps_exam ON public.library_roadmaps(exam_id);
CREATE INDEX IF NOT EXISTS idx_lib_roadmaps_status ON public.library_roadmaps(status);
CREATE INDEX IF NOT EXISTS idx_lib_roadmaps_access ON public.library_roadmaps(access_type);
CREATE INDEX IF NOT EXISTS idx_lib_roadmaps_published ON public.library_roadmaps(published_at DESC);

-- 2. Roadmap Preparation Phases (e.g., Phase 1 - Foundation, Phase 2 - Core Prep)
CREATE TABLE IF NOT EXISTS public.library_roadmap_phases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    roadmap_id UUID NOT NULL REFERENCES public.library_roadmaps(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    order_index INT NOT NULL DEFAULT 1,
    target_week_start INT NOT NULL DEFAULT 1,
    target_week_end INT NOT NULL DEFAULT 4,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lib_phases_roadmap ON public.library_roadmap_phases(roadmap_id, order_index ASC);

-- 3. Roadmap Milestones (Meaningful preparation achievements)
CREATE TABLE IF NOT EXISTS public.library_roadmap_milestones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phase_id UUID NOT NULL REFERENCES public.library_roadmap_phases(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    order_index INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lib_milestones_phase ON public.library_roadmap_milestones(phase_id, order_index ASC);

-- 4. Actionable Study Tasks (with optional Smart Library resource attachment)
CREATE TABLE IF NOT EXISTS public.library_roadmap_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    milestone_id UUID NOT NULL REFERENCES public.library_roadmap_milestones(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    task_type VARCHAR(50) NOT NULL DEFAULT 'read_resource', -- read_resource, practice_questions, revision, take_mock, analyze_pyq
    estimated_minutes INT NOT NULL DEFAULT 45,
    order_index INT NOT NULL DEFAULT 1,
    resource_id UUID REFERENCES public.library_resources(id) ON DELETE SET NULL,
    is_mandatory BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lib_tasks_milestone ON public.library_roadmap_tasks(milestone_id, order_index ASC);
CREATE INDEX IF NOT EXISTS idx_lib_tasks_resource ON public.library_roadmap_tasks(resource_id);

-- 5. Aspirant Roadmap Enrollments
CREATE TABLE IF NOT EXISTS public.library_roadmap_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    roadmap_id UUID NOT NULL REFERENCES public.library_roadmaps(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'active', -- active, completed, paused
    enrolled_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ(6),
    last_activity_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    target_completion_date TIMESTAMPTZ(6),
    daily_study_goal_minutes INT DEFAULT 60,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_user_roadmap_enrollment UNIQUE (user_id, roadmap_id)
);

CREATE INDEX IF NOT EXISTS idx_lib_enrollments_user ON public.library_roadmap_enrollments(user_id, status);
CREATE INDEX IF NOT EXISTS idx_lib_enrollments_roadmap ON public.library_roadmap_enrollments(roadmap_id);

-- 6. User Task Completion Progress
CREATE TABLE IF NOT EXISTS public.library_roadmap_user_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID NOT NULL REFERENCES public.library_roadmap_enrollments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    task_id UUID NOT NULL REFERENCES public.library_roadmap_tasks(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'completed', -- in_progress, completed
    completed_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    notes TEXT,
    time_spent_minutes INT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_user_roadmap_task_progress UNIQUE (user_id, task_id)
);

CREATE INDEX IF NOT EXISTS idx_lib_progress_user ON public.library_roadmap_user_progress(user_id, task_id);
CREATE INDEX IF NOT EXISTS idx_lib_progress_enrollment ON public.library_roadmap_user_progress(enrollment_id);
