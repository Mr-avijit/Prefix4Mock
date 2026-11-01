-- Migration 0033: Retake and Active Session Uniqueness
-- 1. Drop the old unique constraint unique_mock_user_attempt on test_sessions
ALTER TABLE test_sessions DROP CONSTRAINT IF EXISTS unique_mock_user_attempt;

-- 2. Add attempt_number column to test_sessions
ALTER TABLE test_sessions ADD COLUMN IF NOT EXISTS attempt_number INTEGER DEFAULT 1;

-- 3. Create a unique index for active sessions only (created, active, paused) to prevent multiple simultaneous active attempts
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_user_mock_session 
ON test_sessions (user_id, mock_id) 
WHERE (status IN ('created', 'active', 'paused'));
