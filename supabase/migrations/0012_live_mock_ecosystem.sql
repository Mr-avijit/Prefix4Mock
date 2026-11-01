-- 0012_live_mock_ecosystem.sql
-- Enterprise Live Mock Ecosystem Schema Extension
-- Adds comprehensive schema support for Live Mock Builder, Expert Approval Workflow,
-- Control Room Realtime Monitoring & Live Controls, and Live Mock Analytics.

-- 1. EXTEND PUBLIC.MOCKS TABLE
ALTER TABLE public.mocks
  ADD COLUMN IF NOT EXISTS language VARCHAR(50) DEFAULT 'Bengali',
  ADD COLUMN IF NOT EXISTS target_role VARCHAR(50) DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS visibility VARCHAR(50) DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS tags TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS est_duration_mins INT DEFAULT 60,
  ADD COLUMN IF NOT EXISTS passing_percentage NUMERIC(5,2) DEFAULT 33.00,
  ADD COLUMN IF NOT EXISTS difficulty_level VARCHAR(50) DEFAULT 'Mixed',
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS rejection_instruction TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS rejection_priority VARCHAR(20) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS rejection_category VARCHAR(50) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS rejection_notes TEXT DEFAULT NULL;

-- 2. EXTEND PUBLIC.MOCK_SCHEDULES TABLE
ALTER TABLE public.mock_schedules
  ADD COLUMN IF NOT EXISTS exam_type VARCHAR(50) NOT NULL DEFAULT 'scheduled',
  ADD COLUMN IF NOT EXISTS exam_date DATE DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS start_time TIME DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS end_time TIME DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS duration_mins INT DEFAULT 60,
  ADD COLUMN IF NOT EXISTS grace_time_mins INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS countdown_enabled BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS late_entry_policy VARCHAR(50) DEFAULT 'block',
  ADD COLUMN IF NOT EXISTS auto_start BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_end BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS recurring_config JSONB DEFAULT NULL;

-- 3. CREATE PUBLIC.MOCK_RULES_AND_SECURITY TABLE
CREATE TABLE IF NOT EXISTS public.mock_rules_and_security (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL UNIQUE REFERENCES public.mocks(id) ON DELETE CASCADE,
    question_navigation VARCHAR(20) NOT NULL DEFAULT 'free',
    random_question_order BOOLEAN DEFAULT false,
    random_option_order BOOLEAN DEFAULT false,
    negative_marking_enabled BOOLEAN DEFAULT true,
    calculator_allowed BOOLEAN DEFAULT false,
    fullscreen_required BOOLEAN DEFAULT true,
    auto_submit BOOLEAN DEFAULT true,
    resume_allowed BOOLEAN DEFAULT false,
    retake_allowed BOOLEAN DEFAULT false,
    question_review_allowed BOOLEAN DEFAULT true,
    tab_switch_detection BOOLEAN DEFAULT true,
    fullscreen_exit_detection BOOLEAN DEFAULT true,
    copy_paste_block BOOLEAN DEFAULT true,
    right_click_block BOOLEAN DEFAULT true,
    devtools_detection_warning BOOLEAN DEFAULT true,
    multiple_login_prevention BOOLEAN DEFAULT true,
    single_device_session BOOLEAN DEFAULT true,
    ip_logging BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. CREATE PUBLIC.MOCK_REGISTRATIONS TABLE
CREATE TABLE IF NOT EXISTS public.mock_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL UNIQUE REFERENCES public.mocks(id) ON DELETE CASCADE,
    registration_required BOOLEAN DEFAULT true,
    reg_open_date TIMESTAMPTZ DEFAULT NULL,
    reg_close_date TIMESTAMPTZ DEFAULT NULL,
    max_participants INT DEFAULT NULL,
    unlimited_participants BOOLEAN DEFAULT true,
    invitation_only BOOLEAN DEFAULT false,
    open_for_everyone BOOLEAN DEFAULT true,
    batch_wise_access JSONB DEFAULT NULL,
    institution_wise_access JSONB DEFAULT NULL,
    role_wise_access JSONB DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. EXTEND PUBLIC.MOCK_QUESTIONS TABLE
ALTER TABLE public.mock_questions
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT false;

-- 6. CREATE PUBLIC.MOCK_WORKFLOWS TABLE
CREATE TABLE IF NOT EXISTS public.mock_workflows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
    from_status VARCHAR(50) DEFAULT NULL,
    to_status VARCHAR(50) NOT NULL,
    changed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    user_role VARCHAR(50) DEFAULT 'admin',
    ip_address VARCHAR(45) DEFAULT NULL,
    notes TEXT DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. CREATE PUBLIC.CONTROL_ROOM_SESSIONS TABLE
CREATE TABLE IF NOT EXISTS public.control_room_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    session_token VARCHAR(100) NOT NULL UNIQUE,
    status VARCHAR(50) NOT NULL DEFAULT 'online', -- 'online', 'attempting', 'completed', 'disconnected', 'inactive', 'suspicious'
    current_question_id UUID REFERENCES public.questions(id) ON DELETE SET NULL,
    score NUMERIC(8,2) DEFAULT 0.00,
    accuracy NUMERIC(5,2) DEFAULT 0.00,
    completion_pct NUMERIC(5,2) DEFAULT 0.00,
    time_spent_secs INT DEFAULT 0,
    device_info VARCHAR(255) DEFAULT NULL,
    browser_info VARCHAR(255) DEFAULT NULL,
    ip_address VARCHAR(45) DEFAULT NULL,
    is_paused BOOLEAN DEFAULT false,
    is_reentry_allowed BOOLEAN DEFAULT true,
    login_time TIMESTAMPTZ DEFAULT NOW(),
    last_activity TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uniq_mock_user_cr_session UNIQUE (mock_id, user_id)
);

-- 8. CREATE PUBLIC.CONTROL_ROOM_ADMIN_ACTIONS TABLE
CREATE TABLE IF NOT EXISTS public.control_room_admin_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
    admin_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    action VARCHAR(100) NOT NULL,
    target_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    details TEXT DEFAULT NULL,
    ip_address VARCHAR(45) DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. CREATE PUBLIC.CONTROL_ROOM_BROADCASTS TABLE
CREATE TABLE IF NOT EXISTS public.control_room_broadcasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL DEFAULT 'text',
    target_type VARCHAR(50) NOT NULL DEFAULT 'all',
    target_value VARCHAR(255) DEFAULT NULL,
    message TEXT NOT NULL,
    sent_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. CREATE PUBLIC.CONTROL_ROOM_LIVE_LOGS TABLE
CREATE TABLE IF NOT EXISTS public.control_room_live_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    event_type VARCHAR(100) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'info',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. CREATE PUBLIC.MOCK_QUESTION_ANALYTICS TABLE
CREATE TABLE IF NOT EXISTS public.mock_question_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    version INT NOT NULL DEFAULT 1,
    attempt_count INT DEFAULT 0,
    correct_pct NUMERIC(5,2) DEFAULT 0.00,
    wrong_pct NUMERIC(5,2) DEFAULT 0.00,
    skipped_pct NUMERIC(5,2) DEFAULT 0.00,
    avg_time_secs NUMERIC(6,2) DEFAULT 0.00,
    difficulty_score NUMERIC(5,2) DEFAULT 0.00,
    discrimination_index NUMERIC(5,2) DEFAULT 0.00,
    quality_score NUMERIC(5,2) DEFAULT 100.00,
    flags TEXT DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uniq_mock_q_analytics UNIQUE (mock_id, question_id, version)
);

-- INDEXES FOR FAST PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_mocks_pub_status ON public.mocks(status);
CREATE INDEX IF NOT EXISTS idx_mocks_created_by ON public.mocks(created_by);
CREATE INDEX IF NOT EXISTS idx_cr_sessions_mock_status ON public.control_room_sessions(mock_id, status);
CREATE INDEX IF NOT EXISTS idx_cr_actions_mock ON public.control_room_admin_actions(mock_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cr_logs_mock ON public.control_room_live_logs(mock_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_q_analytics_mock ON public.mock_question_analytics(mock_id);

-- ENABLE ROW LEVEL SECURITY
ALTER TABLE public.mock_rules_and_security ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.control_room_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.control_room_admin_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.control_room_broadcasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.control_room_live_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_question_analytics ENABLE ROW LEVEL SECURITY;

-- RLS POLICIES FOR ADMIN (FULL ACCESS)
CREATE POLICY "Admin full access mock_rules_and_security" ON public.mock_rules_and_security FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = auth.uid() AND r.code = 'admin')
);

CREATE POLICY "Admin full access mock_registrations" ON public.mock_registrations FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = auth.uid() AND r.code = 'admin')
);

CREATE POLICY "Admin full access mock_workflows" ON public.mock_workflows FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = auth.uid() AND r.code = 'admin')
);

CREATE POLICY "Admin full access control_room_sessions" ON public.control_room_sessions FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = auth.uid() AND r.code = 'admin')
);

CREATE POLICY "Admin full access control_room_admin_actions" ON public.control_room_admin_actions FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = auth.uid() AND r.code = 'admin')
);

CREATE POLICY "Admin full access control_room_broadcasts" ON public.control_room_broadcasts FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = auth.uid() AND r.code = 'admin')
);

CREATE POLICY "Admin full access control_room_live_logs" ON public.control_room_live_logs FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = auth.uid() AND r.code = 'admin')
);

CREATE POLICY "Admin full access mock_question_analytics" ON public.mock_question_analytics FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = auth.uid() AND r.code = 'admin')
);

-- EXPERT READ/WRITE FOR OWN MOCK RULES/REGISTRATION
CREATE POLICY "Expert access own mock_rules_and_security" ON public.mock_rules_and_security FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.mocks m WHERE m.id = mock_rules_and_security.mock_id AND m.created_by = auth.uid())
);

CREATE POLICY "Expert access own mock_registrations" ON public.mock_registrations FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM public.mocks m WHERE m.id = mock_registrations.mock_id AND m.created_by = auth.uid())
);

CREATE POLICY "Expert access own mock_workflows" ON public.mock_workflows FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.mocks m WHERE m.id = mock_workflows.mock_id AND m.created_by = auth.uid())
);
