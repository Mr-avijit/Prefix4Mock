-- ============================================================
-- Migration 0034: Open Mock Wizard + Test Hub Support
-- ============================================================

-- 1. Make mock_id nullable (Open Mock sessions have no pre-curated mock)
ALTER TABLE public.test_sessions
  ALTER COLUMN mock_id DROP NOT NULL;

-- 2. Add mock session type discriminator
ALTER TABLE public.test_sessions
  ADD COLUMN IF NOT EXISTS mock_session_type VARCHAR(20) NOT NULL DEFAULT 'live';

-- 3. Wizard state columns (Open Mock only)
ALTER TABLE public.test_sessions
  ADD COLUMN IF NOT EXISTS wizard_state  JSONB       DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS wizard_step   SMALLINT    DEFAULT 1,
  ADD COLUMN IF NOT EXISTS wizard_status VARCHAR(20) DEFAULT 'pending';

-- 4. Server-side question pool snapshot
ALTER TABLE public.test_sessions
  ADD COLUMN IF NOT EXISTS question_ids JSONB DEFAULT NULL;

-- 5. Server-authoritative time tracking
ALTER TABLE public.test_sessions
  ADD COLUMN IF NOT EXISTS time_limit_seconds INT DEFAULT 2700;

-- 6. Per-session progress snapshot columns
ALTER TABLE public.test_sessions
  ADD COLUMN IF NOT EXISTS answers_snapshot    JSONB DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS review_flags        JSONB DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS visited_questions   JSONB DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS question_timings    JSONB DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS current_question_id UUID  DEFAULT NULL REFERENCES public.questions(id) ON DELETE SET NULL;

-- 7. Extend test_results with wizard_config snapshot
ALTER TABLE public.test_results
  ADD COLUMN IF NOT EXISTS wizard_config JSONB DEFAULT NULL;

-- 8. Indexes for performance
CREATE INDEX IF NOT EXISTS idx_test_sessions_user_type_status
  ON public.test_sessions (user_id, mock_session_type, status);

CREATE INDEX IF NOT EXISTS idx_test_sessions_user_created
  ON public.test_sessions (user_id, created_at DESC);

-- 9. Seed platform settings for wizard config
INSERT INTO public.system_settings (key, value, is_public)
VALUES (
  'open_mock_config',
  '{
    "question_count": 30,
    "duration_mins": 45,
    "marks_correct": 1.00,
    "marks_negative": 0.25,
    "languages": ["English", "Bengali", "Hindi"],
    "difficulties": [
      {"code": "easy",     "name": "Easy",     "desc": "Basic fundamentals",    "icon": "sentiment_satisfied"},
      {"code": "medium",   "name": "Medium",   "desc": "Standard questions",    "icon": "sentiment_neutral"},
      {"code": "hard",     "name": "Hard",     "desc": "Advanced challenges",   "icon": "sentiment_extremely_dissatisfied"},
      {"code": "adaptive", "name": "Adaptive", "desc": "Scales with score",     "icon": "psychology"},
      {"code": "mixed",    "name": "Mixed",    "desc": "Mixed difficulty pool", "icon": "tune"}
    ],
    "instructions": "This is a secure assessment session. Switching windows or tabs is monitored. Ensure you are in a distraction-free environment before proceeding."
  }',
  true
)
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value, updated_at = NOW();

-- 10. RLS policies
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'test_sessions' AND policyname = 'Users can read own test sessions') THEN
    CREATE POLICY "Users can read own test sessions" ON public.test_sessions FOR SELECT TO authenticated USING (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'test_sessions' AND policyname = 'Users can update own active test sessions') THEN
    CREATE POLICY "Users can update own active test sessions" ON public.test_sessions FOR UPDATE TO authenticated USING (user_id = auth.uid() AND status IN ('created', 'active', 'paused'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'test_sessions' AND policyname = 'Users can insert own test sessions') THEN
    CREATE POLICY "Users can insert own test sessions" ON public.test_sessions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'test_results' AND policyname = 'Users can read own test results') THEN
    CREATE POLICY "Users can read own test results" ON public.test_results FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.test_sessions ts WHERE ts.id = test_results.session_id AND ts.user_id = auth.uid()));
  END IF;
END $$;
