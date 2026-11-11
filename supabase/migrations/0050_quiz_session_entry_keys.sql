-- Migration 0050: Quiz Session 4-Character Entry Key System & Rate Limiting

-- 1. Table for isolated storage of Quiz Entry Keys (Dual-Layer: HMAC + AES-256-GCM)
CREATE TABLE IF NOT EXISTS public.quiz_entry_keys (
  mock_id UUID PRIMARY KEY REFERENCES public.mocks(id) ON DELETE CASCADE,
  key_hash VARCHAR(64) NOT NULL,
  key_encrypted TEXT NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

-- Unique constraint ensuring no active/scheduled quiz shares the same key hash
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_quiz_key_hash 
ON public.quiz_entry_keys(key_hash);

-- 2. Distributed persistent fallback table for Quiz Entry Key rate-limiting and brute-force protection
CREATE TABLE IF NOT EXISTS public.quiz_key_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mock_id UUID NOT NULL REFERENCES public.mocks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  client_ip VARCHAR(45) NOT NULL,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ(6),
  last_attempt_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_quiz_key_user_mock UNIQUE (mock_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_quiz_key_ip ON public.quiz_key_rate_limits(client_ip, last_attempt_at);
CREATE INDEX IF NOT EXISTS idx_quiz_key_mock_user ON public.quiz_key_rate_limits(mock_id, user_id);

