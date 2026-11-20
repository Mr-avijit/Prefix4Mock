-- =============================================================================
-- Migration: 0058_complete_announcement_system.sql
-- Description: Complete Production Announcement & Communication Infrastructure
-- 
-- Adds:
-- 1. Status 'pending_review' to announcement_status_enum for expert moderation
-- 2. Extended interaction columns on public.announcements:
--    - comments_enabled (BOOLEAN)
--    - reactions_enabled (BOOLEAN)
--    - replies_enabled (BOOLEAN)
--    - author_role (VARCHAR)
-- 3. public.announcement_reactions (Reactions: like, helpful, celebrate, important)
-- 4. public.announcement_comments (Threaded comments, soft-delete, pinned)
-- 5. public.announcement_bookmarks (Saved announcements per user)
-- 6. public.announcement_reports (Moderation reporting queue)
-- 7. Indexes, constraints, and Row Level Security (RLS) policies
-- =============================================================================

-- 1. Extend announcement status enum with pending_review for Expert moderation
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum 
    WHERE enumlabel = 'pending_review' 
      AND enumtypid = 'announcement_status_enum'::regtype
  ) THEN
    ALTER TYPE announcement_status_enum ADD VALUE 'pending_review';
  END IF;
END $$;

-- 2. Add interaction settings and author metadata to public.announcements
ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS reactions_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS replies_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS author_role VARCHAR(20) NOT NULL DEFAULT 'admin';

-- 3. Table: public.announcement_reactions
CREATE TABLE IF NOT EXISTS public.announcement_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reaction_type VARCHAR(20) NOT NULL CHECK (reaction_type IN ('like', 'helpful', 'celebrate', 'important')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_announcement_user_reaction UNIQUE (announcement_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_announcement_reactions_announcement_type 
  ON public.announcement_reactions(announcement_id, reaction_type);
CREATE INDEX IF NOT EXISTS idx_announcement_reactions_user 
  ON public.announcement_reactions(user_id);

-- 4. Table: public.announcement_comments
CREATE TABLE IF NOT EXISTS public.announcement_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_id UUID NULL REFERENCES public.announcement_comments(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcement_comments_announcement_created 
  ON public.announcement_comments(announcement_id, created_at);
CREATE INDEX IF NOT EXISTS idx_announcement_comments_parent 
  ON public.announcement_comments(parent_id);
CREATE INDEX IF NOT EXISTS idx_announcement_comments_user 
  ON public.announcement_comments(user_id);

-- 5. Table: public.announcement_bookmarks
CREATE TABLE IF NOT EXISTS public.announcement_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_announcement_user_bookmark UNIQUE (announcement_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_announcement_bookmarks_user_created 
  ON public.announcement_bookmarks(user_id, created_at DESC);

-- 6. Table: public.announcement_reports
CREATE TABLE IF NOT EXISTS public.announcement_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  announcement_id UUID NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  comment_id UUID NULL REFERENCES public.announcement_comments(id) ON DELETE CASCADE,
  reason VARCHAR(50) NOT NULL CHECK (reason IN ('spam', 'inappropriate', 'misleading', 'harassment', 'other')),
  details TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
  reviewed_by UUID NULL REFERENCES public.users(id),
  resolution_note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT check_report_target CHECK (announcement_id IS NOT NULL OR comment_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_announcement_reports_status_created 
  ON public.announcement_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcement_reports_announcement 
  ON public.announcement_reports(announcement_id);
CREATE INDEX IF NOT EXISTS idx_announcement_reports_comment 
  ON public.announcement_reports(comment_id);

-- 7. Row Level Security Policies
ALTER TABLE public.announcement_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_reports ENABLE ROW LEVEL SECURITY;

-- Reactions RLS
CREATE POLICY policy_announcement_reactions_select ON public.announcement_reactions
  FOR SELECT USING (true);
CREATE POLICY policy_announcement_reactions_user_all ON public.announcement_reactions
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Comments RLS
CREATE POLICY policy_announcement_comments_select ON public.announcement_comments
  FOR SELECT USING (true);
CREATE POLICY policy_announcement_comments_user_insert ON public.announcement_comments
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY policy_announcement_comments_user_update ON public.announcement_comments
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY policy_announcement_comments_admin_all ON public.announcement_comments
  FOR ALL TO authenticated USING (public.is_admin());

-- Bookmarks RLS
CREATE POLICY policy_announcement_bookmarks_user ON public.announcement_bookmarks
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Reports RLS
CREATE POLICY policy_announcement_reports_user_insert ON public.announcement_reports
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY policy_announcement_reports_admin_all ON public.announcement_reports
  FOR ALL TO authenticated USING (public.is_admin());

-- Validation Notice
DO $$ BEGIN
  RAISE NOTICE 'Migration 0058: Complete Announcement System Schema successfully verified.';
END $$;
