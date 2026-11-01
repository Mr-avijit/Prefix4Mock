-- Migration 0021: Supabase pg_cron — Subscription Expiry Scheduler
-- ====================================================================
-- Platform-independent cron: runs directly inside Supabase database.
-- No Vercel / Railway / VPS dependency.
-- Works for localhost development AND any production environment.
--
-- HOW TO RUN:
-- Go to: Supabase Dashboard → SQL Editor → paste & run this file.
-- ====================================================================

-- ============================================================
-- STEP 1: Enable required extensions
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;     -- Supabase cron scheduler
CREATE EXTENSION IF NOT EXISTS pg_net;       -- HTTP calls (optional, not needed here)

-- ============================================================
-- STEP 2: Create the subscription expiry SQL function
-- ============================================================
-- This function runs entirely inside the database.
-- No HTTP call, no external server needed.
-- Idempotent: running it twice is safe (optimistic lock on status).

CREATE OR REPLACE FUNCTION process_subscription_expiry()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_now          TIMESTAMPTZ := NOW();
  v_expired_count    INT := 0;
  v_cancelled_count  INT := 0;
  v_reminder_count   INT := 0;
  v_sub              RECORD;
  v_rows_updated     INT;
  v_today_start      TIMESTAMPTZ;
  v_reminder_window_start TIMESTAMPTZ;
  v_reminder_window_end   TIMESTAMPTZ;
  v_existing_reminder UUID;
BEGIN

  -- ──────────────────────────────────────────────────────
  -- 1. EXPIRE: active / grace_period / renewal_pending
  --    that have passed their ends_at date.
  --    Lifetime subscriptions (ends_at IS NULL) are never expired.
  -- ──────────────────────────────────────────────────────
  FOR v_sub IN
    SELECT id, user_id, auto_renew, status
    FROM public.user_subscriptions
    WHERE status IN ('active', 'grace_period', 'renewal_pending')
      AND ends_at IS NOT NULL
      AND ends_at < v_now
  LOOP
    -- Optimistic lock: only update if status hasn't changed between read & write
    UPDATE public.user_subscriptions
    SET    status     = 'expired',
           updated_at = v_now
    WHERE  id         = v_sub.id
      AND  status     = v_sub.status;   -- ← idempotency guard

    GET DIAGNOSTICS v_rows_updated = ROW_COUNT;

    IF v_rows_updated > 0 THEN
      v_expired_count := v_expired_count + 1;

      INSERT INTO public.subscription_audit_logs
        (user_id, subscription_id, action, details)
      VALUES
        (v_sub.user_id, v_sub.id, 'cron_expire',
         'Subscription expired by pg_cron at ' || v_now::TEXT
         || '. Previous status: ' || v_sub.status
         || '. Auto-renew was: ' || v_sub.auto_renew::TEXT);
    END IF;
  END LOOP;

  -- ──────────────────────────────────────────────────────
  -- 2. CANCEL: cancel_at_period_end subscriptions
  --    that have passed their ends_at date.
  -- ──────────────────────────────────────────────────────
  FOR v_sub IN
    SELECT id, user_id, status
    FROM public.user_subscriptions
    WHERE status = 'cancel_at_period_end'
      AND ends_at IS NOT NULL
      AND ends_at < v_now
  LOOP
    UPDATE public.user_subscriptions
    SET    status       = 'cancelled',
           cancelled_at = v_now,
           updated_at   = v_now
    WHERE  id           = v_sub.id
      AND  status       = 'cancel_at_period_end';

    GET DIAGNOSTICS v_rows_updated = ROW_COUNT;

    IF v_rows_updated > 0 THEN
      v_cancelled_count := v_cancelled_count + 1;

      INSERT INTO public.subscription_audit_logs
        (user_id, subscription_id, action, details)
      VALUES
        (v_sub.user_id, v_sub.id, 'cron_cancel_at_period_end',
         'Subscription cancelled by pg_cron at ' || v_now::TEXT
         || ' (cancel_at_period_end period concluded).');
    END IF;
  END LOOP;

  -- ──────────────────────────────────────────────────────
  -- 3. REMINDER: subscriptions expiring in 3 days
  --    Idempotent: only one reminder per subscription per day.
  -- ──────────────────────────────────────────────────────
  v_today_start           := DATE_TRUNC('day', v_now);
  v_reminder_window_start := v_now + INTERVAL '3 days';
  v_reminder_window_end   := v_now + INTERVAL '4 days';

  FOR v_sub IN
    SELECT us.id, us.user_id, sp.name AS plan_name
    FROM public.user_subscriptions us
    LEFT JOIN public.subscription_plans sp ON sp.id = us.plan_id
    WHERE us.status   = 'active'
      AND us.ends_at IS NOT NULL
      AND us.ends_at >= v_reminder_window_start
      AND us.ends_at <  v_reminder_window_end
  LOOP
    -- Check if a reminder was already sent today (idempotency)
    SELECT id INTO v_existing_reminder
    FROM public.subscription_audit_logs
    WHERE subscription_id = v_sub.id
      AND action          = 'reminder_dispatched'
      AND created_at     >= v_today_start
    LIMIT 1;

    IF v_existing_reminder IS NULL THEN
      INSERT INTO public.subscription_audit_logs
        (user_id, subscription_id, action, details)
      VALUES
        (v_sub.user_id, v_sub.id, 'reminder_dispatched',
         'Renewal reminder dispatched for plan "' || COALESCE(v_sub.plan_name, 'mock practice')
         || '". Expiry in ~3 days.');

      v_reminder_count := v_reminder_count + 1;
    END IF;
  END LOOP;

  -- Return summary as JSON (visible in pg_cron logs)
  RETURN jsonb_build_object(
    'ran_at',              v_now,
    'expired_count',       v_expired_count,
    'cancelled_count',     v_cancelled_count,
    'reminder_count',      v_reminder_count
  );

EXCEPTION WHEN OTHERS THEN
  -- Log the error to audit table so it's visible
  INSERT INTO public.subscription_audit_logs
    (action, details)
  VALUES
    ('cron_error',
     'pg_cron process_subscription_expiry() FAILED at ' || NOW()::TEXT
     || ' — SQLSTATE: ' || SQLSTATE
     || ' — ERROR: ' || SQLERRM);

  RAISE; -- Re-raise so pg_cron marks job as failed
END;
$$;

-- Grant execute to postgres role (used by pg_cron)
GRANT EXECUTE ON FUNCTION process_subscription_expiry() TO postgres;

-- ============================================================
-- STEP 3: Schedule the cron job via pg_cron
-- ============================================================
-- Runs every day at midnight UTC (00:00).
-- To change timezone: use '0 18 * * *' for midnight IST (UTC+5:30).

-- Remove existing schedule if re-running this migration
SELECT cron.unschedule('daily-subscription-expiry')
  WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'daily-subscription-expiry'
  );

SELECT cron.schedule(
  'daily-subscription-expiry',           -- Job name
  '0 18 * * *',                          -- 00:00 IST = 18:30 UTC previous day
                                          -- Change to '0 0 * * *' for midnight UTC
  $$ SELECT process_subscription_expiry(); $$
);

-- ============================================================
-- VERIFICATION QUERIES (run after migration to confirm)
-- ============================================================
-- Check that job is registered:
--   SELECT * FROM cron.job WHERE jobname = 'daily-subscription-expiry';
--
-- Manually test the function:
--   SELECT process_subscription_expiry();
--
-- View cron run history:
--   SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
--
-- View audit logs from cron:
--   SELECT * FROM subscription_audit_logs
--   WHERE action IN ('cron_expire', 'cron_cancel_at_period_end', 'reminder_dispatched', 'cron_error')
--   ORDER BY created_at DESC LIMIT 20;

-- ============================================================
-- SCHEDULE REFERENCE
-- ============================================================
-- '0 18 * * *'   → midnight IST (UTC+5:30) — RECOMMENDED for India
-- '0 0 * * *'    → midnight UTC
-- '30 18 * * *'  → 00:00 IST exactly
-- '*/5 * * * *'  → every 5 minutes (for testing only)
