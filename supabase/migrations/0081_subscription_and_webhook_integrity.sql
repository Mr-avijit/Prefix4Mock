-- @migration-mode: concurrent_index_split
-- =============================================================================
-- Migration 0081: Subscription Single-Active Guard & Webhook Queue Integrity
-- Authoring Phase: P15 (DO NOT EXECUTE WITHOUT EXPLICIT STAGING AUTHORIZATION)
-- Execution Mode:
--   Phase A (Transactional Constraints) executes atomically inside BEGIN ... COMMIT.
--   Phase B (CREATE [UNIQUE] INDEX CONCURRENTLY) executes statement-by-statement outside tx.
-- =============================================================================

-- 1. Enforce valid lifecycle states on public.webhook_processing_jobs
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.webhook_processing_jobs'::regclass
      AND conname = 'chk_webhook_jobs_status'
  ) THEN
    ALTER TABLE public.webhook_processing_jobs
      ADD CONSTRAINT chk_webhook_jobs_status
      CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'dead_letter')) NOT VALID;
  END IF;
END $$;

ALTER TABLE public.webhook_processing_jobs
  VALIDATE CONSTRAINT chk_webhook_jobs_status;

-- 2. Prevent concurrent duplicate active subscriptions per user_id (non-blocking build)
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS uq_user_subscriptions_single_active
  ON public.user_subscriptions (user_id)
  WHERE status = 'active';

-- 3. Accelerate unsettled payment operational recovery scans
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_payments_unsettled_created
  ON public.payments (status, created_at)
  WHERE status IN ('created', 'pending', 'authorized');
