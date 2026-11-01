-- 0011_announcements_enterprise_schema.sql
-- Enterprise Announcement Center Schema Extensions

-- 1. Ensure announcement status enum includes 'archived'
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'archived' AND enumtypid = 'announcement_status_enum'::regtype) THEN
        ALTER TYPE announcement_status_enum ADD VALUE 'archived';
    END IF;
EXCEPTION
    WHEN OTHERS THEN NULL;
END $$;

-- 2. Extend announcements table with enterprise fields
ALTER TABLE public.announcements
    ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'normal',
    ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS requires_acknowledgement BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- 3. Table for Announcement Attachments
CREATE TABLE IF NOT EXISTS public.announcement_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    file_size BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Table for Announcement Read Tracking
CREATE TABLE IF NOT EXISTS public.announcement_reads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_announcement_user_read UNIQUE (announcement_id, user_id)
);

-- 5. Table for Announcement Acknowledgements
CREATE TABLE IF NOT EXISTS public.announcement_acknowledgements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    announcement_id UUID NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_announcement_user_ack UNIQUE (announcement_id, user_id)
);

-- 6. Indexes for Performance Optimization
CREATE INDEX IF NOT EXISTS idx_announcements_status ON public.announcements(status);
CREATE INDEX IF NOT EXISTS idx_announcements_published_at ON public.announcements(published_at);
CREATE INDEX IF NOT EXISTS idx_announcements_priority ON public.announcements(priority);
CREATE INDEX IF NOT EXISTS idx_announcements_is_pinned ON public.announcements(is_pinned);
CREATE INDEX IF NOT EXISTS idx_announcement_targets_announcement_id ON public.announcement_targets(announcement_id);
CREATE INDEX IF NOT EXISTS idx_announcement_targets_type_id ON public.announcement_targets(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_announcement_reads_announcement_user ON public.announcement_reads(announcement_id, user_id);
CREATE INDEX IF NOT EXISTS idx_announcement_acknowledgements_announcement_user ON public.announcement_acknowledgements(announcement_id, user_id);

-- 7. Enable RLS on newly created tables
ALTER TABLE public.announcement_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_acknowledgements ENABLE ROW LEVEL SECURITY;

-- 8. Policies for Admin Access
CREATE POLICY policy_announcements_admin_all ON public.announcements 
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY policy_announcement_targets_admin_all ON public.announcement_targets 
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY policy_announcement_attachments_admin_all ON public.announcement_attachments 
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY policy_announcement_reads_admin_all ON public.announcement_reads 
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY policy_announcement_acknowledgements_admin_all ON public.announcement_acknowledgements 
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 9. Policies for Standard Authenticated Users
CREATE POLICY policy_announcement_reads_user_insert ON public.announcement_reads
    FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE POLICY policy_announcement_reads_user_select ON public.announcement_reads
    FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY policy_announcement_acknowledgements_user_insert ON public.announcement_acknowledgements
    FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE POLICY policy_announcement_acknowledgements_user_select ON public.announcement_acknowledgements
    FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY policy_announcement_attachments_user_select ON public.announcement_attachments
    FOR SELECT TO authenticated USING (true);
