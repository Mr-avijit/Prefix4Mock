-- =============================================================================
-- Migration: 0061_announcement_notifications_preferences_analytics.sql
-- Description: Phase 5 Announcement Notifications, Preferences & Engagement Analytics
--
-- Adds:
-- 1. category_preferences and digest_frequency to public.notification_preferences
-- 2. Deduplication unique index on public.notifications for idempotent announcement dispatch
-- 3. Table public.announcement_engagement_logs for granular views and interaction tracking
-- 4. Row Level Security (RLS) policies for user data isolation & admin analytics
-- =============================================================================

-- 1. Extend notification_preferences with category toggles and digest frequency
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'notification_preferences' AND column_name = 'category_preferences'
  ) THEN
    ALTER TABLE public.notification_preferences 
      ADD COLUMN category_preferences JSONB NOT NULL DEFAULT '{
        "academic": true,
        "exam_syllabus": true,
        "exam_strategy": true,
        "expert_insights": true,
        "study_tips": true,
        "learning_resources": true,
        "career_guidance": true,
        "community": true,
        "system": true
      }'::jsonb;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'notification_preferences' AND column_name = 'digest_frequency'
  ) THEN
    ALTER TABLE public.notification_preferences 
      ADD COLUMN digest_frequency VARCHAR(20) NOT NULL DEFAULT 'immediate' 
      CHECK (digest_frequency IN ('immediate', 'daily_digest', 'weekly'));
  END IF;
END $$;

-- 2. Unique index for idempotent announcement notifications dispatch
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_announcement_idempotency
  ON public.notifications (user_id, type, (data->>'announcement_id'))
  WHERE user_id IS NOT NULL AND data->>'announcement_id' IS NOT NULL;

-- 3. Table public.announcement_engagement_logs for real engagement tracking
CREATE TABLE IF NOT EXISTS public.announcement_engagement_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL CHECK (event_type IN (
    'view',
    'open',
    'reaction',
    'comment',
    'bookmark',
    'notification_open',
    'notification_click'
  )),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes for analytics aggregation
CREATE INDEX IF NOT EXISTS idx_engagement_announcement_event
  ON public.announcement_engagement_logs (announcement_id, event_type);

CREATE INDEX IF NOT EXISTS idx_engagement_user_created
  ON public.announcement_engagement_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_engagement_created_at
  ON public.announcement_engagement_logs (created_at DESC);

-- Unique index to deduplicate rapid duplicate views within session/day
CREATE UNIQUE INDEX IF NOT EXISTS idx_engagement_unique_view_day
  ON public.announcement_engagement_logs (announcement_id, user_id, event_type, (created_at::date))
  WHERE event_type IN ('view', 'open');

-- 4. Row Level Security for announcement_engagement_logs
ALTER TABLE public.announcement_engagement_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'announcement_engagement_logs' AND policyname = 'User insert own engagement'
  ) THEN
    CREATE POLICY "User insert own engagement" ON public.announcement_engagement_logs
      FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'announcement_engagement_logs' AND policyname = 'User read own engagement'
  ) THEN
    CREATE POLICY "User read own engagement" ON public.announcement_engagement_logs
      FOR SELECT TO authenticated USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'announcement_engagement_logs' AND policyname = 'Admin manage all engagements'
  ) THEN
    CREATE POLICY "Admin manage all engagements" ON public.announcement_engagement_logs
      FOR ALL TO authenticated USING (public.is_admin());
  END IF;
END $$;
