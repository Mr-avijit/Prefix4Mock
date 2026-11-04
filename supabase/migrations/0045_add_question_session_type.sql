-- Migration 0045: Add session_type column to public.questions
-- Supports categorizing questions into 'quiz' (Quiz Session) or 'mock' (Mock Test Session)

ALTER TABLE public.questions 
ADD COLUMN IF NOT EXISTS session_type VARCHAR(50) DEFAULT 'quiz';

CREATE INDEX IF NOT EXISTS idx_questions_session_type ON public.questions(session_type);

