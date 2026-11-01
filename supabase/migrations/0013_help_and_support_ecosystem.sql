-- ============================================================================
-- MIGRATION 0013: ENTERPRISE HELP & SUPPORT ECOSYSTEM SCHEMA
-- ============================================================================

-- 1. HELP CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.help_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    icon VARCHAR(50) DEFAULT 'HelpCircle',
    audience TEXT[] NOT NULL DEFAULT ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT', 'ADMIN'],
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. HELP ARTICLES TABLE (KNOWLEDGE BASE)
CREATE TABLE IF NOT EXISTS public.help_articles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(280) NOT NULL UNIQUE,
    category_id UUID REFERENCES public.help_categories(id) ON DELETE SET NULL,
    summary TEXT,
    content TEXT NOT NULL,
    audience TEXT[] NOT NULL DEFAULT ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT'],
    status VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED', -- 'DRAFT', 'PUBLISHED', 'ARCHIVED'
    author_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    views_count INT NOT NULL DEFAULT 0,
    published_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. HELP FAQS TABLE
CREATE TABLE IF NOT EXISTS public.help_faqs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    category_id UUID REFERENCES public.help_categories(id) ON DELETE SET NULL,
    audience TEXT[] NOT NULL DEFAULT ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT'],
    status VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED', -- 'DRAFT', 'PUBLISHED', 'ARCHIVED'
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. TICKET NUMBER SEQUENCE
CREATE SEQUENCE IF NOT EXISTS public.ticket_number_seq START WITH 10001;

-- Function to auto-generate ticket numbers (e.g. SUP-10001)
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'SUP-' || NEXTVAL('public.ticket_number_seq')::TEXT;
END;
$$ LANGUAGE plpgsql;

-- 5. SUPPORT TICKETS TABLE
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number VARCHAR(30) UNIQUE NOT NULL DEFAULT public.generate_ticket_number(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    role VARCHAR(30) NOT NULL DEFAULT 'student',
    category_id UUID REFERENCES public.help_categories(id) ON DELETE SET NULL,
    category_name VARCHAR(100),
    subject VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL', -- 'LOW', 'NORMAL', 'HIGH', 'URGENT'
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN', -- 'OPEN', 'IN_PROGRESS', 'WAITING_FOR_USER', 'ESCALATED', 'RESOLVED', 'CLOSED'
    assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ
);

-- 6. TICKET MESSAGES TABLE (CONVERSATION THREAD & INTERNAL NOTES)
CREATE TABLE IF NOT EXISTS public.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    is_internal BOOLEAN NOT NULL DEFAULT FALSE, -- TRUE = Internal Admin Note (strictly hidden from end-users)
    message TEXT NOT NULL,
    attachments JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. INDEXES FOR PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_help_articles_slug ON public.help_articles(slug);
CREATE INDEX IF NOT EXISTS idx_help_articles_status_audience ON public.help_articles(status, audience);
CREATE INDEX IF NOT EXISTS idx_help_faqs_status_audience ON public.help_faqs(status, audience);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON public.support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_role ON public.support_tickets(role);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_id ON public.ticket_messages(ticket_id);

-- 8. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE public.help_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_messages ENABLE ROW LEVEL SECURITY;

-- Help Categories: Public read, Admin write
CREATE POLICY policy_help_categories_select ON public.help_categories FOR SELECT TO public USING (true);
CREATE POLICY policy_help_categories_admin_all ON public.help_categories FOR ALL TO authenticated USING (public.is_admin());

-- Help Articles: Select published articles (or all for admin)
CREATE POLICY policy_help_articles_select ON public.help_articles FOR SELECT TO public 
    USING (status = 'PUBLISHED' OR public.is_admin());
CREATE POLICY policy_help_articles_admin_all ON public.help_articles FOR ALL TO authenticated USING (public.is_admin());

-- Help FAQs: Select published FAQs (or all for admin)
CREATE POLICY policy_help_faqs_select ON public.help_faqs FOR SELECT TO public 
    USING (status = 'PUBLISHED' OR public.is_admin());
CREATE POLICY policy_help_faqs_admin_all ON public.help_faqs FOR ALL TO authenticated USING (public.is_admin());

-- Support Tickets: Users can view/create/update own tickets; Admin full access
CREATE POLICY policy_support_tickets_user_select ON public.support_tickets FOR SELECT TO authenticated 
    USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_support_tickets_user_insert ON public.support_tickets FOR INSERT TO authenticated 
    WITH CHECK (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_support_tickets_user_update ON public.support_tickets FOR UPDATE TO authenticated 
    USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_support_tickets_admin_all ON public.support_tickets FOR ALL TO authenticated USING (public.is_admin());

-- Ticket Messages: Users can view non-internal messages for own tickets; Admin views all
CREATE POLICY policy_ticket_messages_select ON public.ticket_messages FOR SELECT TO authenticated 
    USING (
        (EXISTS (
            SELECT 1 FROM public.support_tickets st 
            WHERE st.id = ticket_messages.ticket_id AND st.user_id = auth.uid()
        ) AND is_internal = FALSE)
        OR public.is_admin()
    );

CREATE POLICY policy_ticket_messages_insert ON public.ticket_messages FOR INSERT TO authenticated 
    WITH CHECK (
        (EXISTS (
            SELECT 1 FROM public.support_tickets st 
            WHERE st.id = ticket_messages.ticket_id AND st.user_id = auth.uid()
        ) AND is_internal = FALSE)
        OR public.is_admin()
    );

-- 9. SUPABASE STORAGE BUCKET FOR SUPPORT ATTACHMENTS
INSERT INTO storage.buckets (id, name, public) 
VALUES ('support-attachments', 'support-attachments', true)
ON CONFLICT (id) DO NOTHING;

-- Storage Security Policies
CREATE POLICY "Public support attachment access" ON storage.objects FOR SELECT USING (bucket_id = 'support-attachments');
CREATE POLICY "Authenticated user support attachment upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'support-attachments');

-- 10. SEED INITIAL HELP & SUPPORT CONTENT (NO DEMO TICKETS, REAL HELP ARTICLES & CATEGORIES)
INSERT INTO public.help_categories (id, name, slug, description, icon, audience, display_order) VALUES
('11111111-1111-1111-1111-111111111101', 'Account & Profile', 'account-and-profile', 'Help with account registration, password recovery, profile verification, and security.', 'User', ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT', 'ADMIN'], 1),
('11111111-1111-1111-1111-111111111102', 'Mock Tests & Practice', 'mock-tests-and-practice', 'Instructions on attempting mock tests, timer rules, question navigation, and scoring.', 'FileText', ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT'], 2),
('11111111-1111-1111-1111-111111111103', 'Live Mock Exam', 'live-mock-exam', 'Guidelines for real-time live mock tests, time slots, instructions, and rules.', 'PlayCircle', ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT'], 3),
('11111111-1111-1111-1111-111111111104', 'Question Bank', 'question-bank', 'Information on chapter-wise questions, solutions, formulas, and topic filtering.', 'BookOpen', ARRAY['STUDENT', 'ASPIRANT', 'EXPERT'], 4),
('11111111-1111-1111-1111-111111111105', 'Question Submission & Approval', 'question-submission-approval', 'Detailed guide for subject matter experts on creating questions, bulk entry, and review.', 'CheckSquare', ARRAY['EXPERT', 'ADMIN'], 5),
('11111111-1111-1111-1111-111111111106', 'Live Mock Builder', 'live-mock-builder', 'Instructions for experts and admins on building, scheduling, and approving Live Mocks.', 'Layers', ARRAY['EXPERT', 'ADMIN'], 6),
('11111111-1111-1111-1111-111111111107', 'Results & Performance Analytics', 'results-and-analytics', 'Understanding rank cards, percentile calculations, subject analysis, and review.', 'BarChart2', ARRAY['STUDENT', 'ASPIRANT'], 7),
('11111111-1111-1111-1111-111111111108', 'Technical Issues & Platform Support', 'technical-issues', 'Browser support, connectivity problems, error reporting, and system requirements.', 'AlertTriangle', ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT', 'ADMIN'], 8)
ON CONFLICT (slug) DO UPDATE SET 
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    audience = EXCLUDED.audience,
    display_order = EXCLUDED.display_order;

-- SEED ARTICLES
INSERT INTO public.help_articles (title, slug, category_id, summary, content, audience, status) VALUES
(
    'How to Register and Set Up Your Account',
    'how-to-register-and-set-up-account',
    '11111111-1111-1111-1111-111111111101',
    'Step-by-step guide to registering on Prefix4Mock-New as a Student, Aspirant, or Expert.',
    '### Creating Your Account\n\n1. Click on the **Sign Up** button on the top right of the home page.\n2. Select your account type: **Student** (School 10th/12th), **Aspirant** (State Competitive Exams like WBCS, WB Police, TET), or **Subject Expert**.\n3. Complete email verification using the 6-digit OTP code sent to your email address.\n4. Complete onboarding details (Board/Class for Students, Target Exam for Aspirants, Specialization for Experts).\n\nIf you experience any issues with email OTP verification, click **Resend OTP** or contact support.',
    ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT'],
    'PUBLISHED'
),
(
    'How to Reset Your Forgotten Password',
    'how-to-reset-forgotten-password',
    '11111111-1111-1111-1111-111111111101',
    'Instructions on recovering account access if you forgot your password.',
    '### Password Recovery Steps\n\n1. Go to the **Login** screen and click **Forgot Password?**.\n2. Enter your registered email address.\n3. Check your inbox for a secure password reset link or OTP.\n4. Enter the new password adhering to security requirements (minimum 8 characters, with letters and numbers).\n\nIf you no longer have access to your email, please submit a support request with your identity details.',
    ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT'],
    'PUBLISHED'
),
(
    'How to Join and Attempt a Live Mock Exam',
    'how-to-join-and-attempt-live-mock-exam',
    '11111111-1111-1111-1111-111111111103',
    'Everything you need to know about joining scheduled Live Mocks.',
    '### Live Mock Exam Guidelines\n\n- **Schedule**: Live Mocks are scheduled for specific dates and times. Check your dashboard Live Mock banner or schedule section.\n- **Entry Window**: Candidates can enter the examination window up to 15 minutes prior to start time.\n- **Timer & Auto-submit**: Once started, the countdown timer runs continuously. If the time expires, your responses will auto-submit.\n- **Uninterrupted Connection**: Ensure a stable internet connection. In case of transient disconnects, your current progress is saved server-side.',
    ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT'],
    'PUBLISHED'
),
(
    'How Subject Experts Submit Questions for Approval',
    'how-subject-experts-submit-questions',
    '11111111-1111-1111-1111-111111111105',
    'Comprehensive workflow guide for Experts adding single or bulk questions.',
    '### Question Submission Process for Experts\n\n1. Navigate to **Question Bank** -> **Submit New Question** or **Bulk Entry**.\n2. Fill in the required metadata: Target Exam / Board, Subject, Chapter, Topic, Difficulty Level, and Marks.\n3. Enter the question body, options, correct answer key, and detailed explanation.\n4. Click **Submit for Review**.\n\n### Approval & Rejection Workflow\n- Your question enters **Pending Approval** state in the Admin Control Room.\n- If approved by Admin, the question is published to the live Question Bank.\n- If rejected, Admin will provide rejection reasons. You can view feedback under **Rejected Questions** tab, modify the question, and resubmit.',
    ARRAY['EXPERT', 'ADMIN'],
    'PUBLISHED'
),
(
    'Building and Scheduling Live Mocks as an Expert or Admin',
    'building-and-scheduling-live-mocks',
    '11111111-1111-1111-1111-111111111106',
    'Guide to composing multi-section Live Mocks, setting time limits, and submitting for Admin approval.',
    '### Live Mock Creation Rules\n\n1. Go to **Live Mock Builder** in your control panel.\n2. Provide title, target exam, exam tier, total duration (minutes), total marks, and passing percentage.\n3. Add test sections (e.g. Quantitative Aptitude, General Knowledge, Reasoning).\n4. Select approved questions from the Question Bank into each section.\n5. Set the Start Date/Time and End Date/Time for candidate access.\n6. Experts must submit draft mocks for Admin approval before activation.',
    ARRAY['EXPERT', 'ADMIN'],
    'PUBLISHED'
)
ON CONFLICT (slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    content = EXCLUDED.content,
    audience = EXCLUDED.audience,
    status = EXCLUDED.status;

-- SEED FAQS
INSERT INTO public.help_faqs (question, answer, category_id, audience, status, display_order) VALUES
(
    'Is registration free on Prefix4Mock-New?',
    'Yes, basic account registration is completely free for Students, Aspirants, and Subject Experts.',
    '11111111-1111-1111-1111-111111111101',
    ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT', 'EXPERT'],
    'PUBLISHED',
    1
),
(
    'What exams are supported on the platform?',
    'We support major West Bengal competitive exams (WBCS, WB Police SI/Constable, Primary TET, WBPSC Clerkship) as well as Class 10 (Madhyamik) and Class 12 (HS) board examinations.',
    '11111111-1111-1111-1111-111111111102',
    ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT'],
    'PUBLISHED',
    2
),
(
    'Can I attempt a Live Mock after the scheduled time has ended?',
    'Live Mocks are designed for synchronous live competition during the scheduled window. However, once the live phase ends, the test becomes available in the Practice Mock Archive for offline review.',
    '11111111-1111-1111-1111-111111111103',
    ARRAY['PUBLIC', 'STUDENT', 'ASPIRANT'],
    'PUBLISHED',
    3
),
(
    'How long does Admin question approval take for Experts?',
    'Admin reviews typically take 24-48 hours. You will receive an in-app notification as soon as your question is reviewed or feedback is attached.',
    '11111111-1111-1111-1111-111111111105',
    ARRAY['EXPERT', 'ADMIN'],
    'PUBLISHED',
    4
)
ON CONFLICT DO NOTHING;
