-- Migration: 0040_fix_registration_drafts_fk.sql
-- Description: Align public.registration_drafts foreign key with native PostgreSQL users table
-- Removes legacy Supabase GoTrue auth.users constraint and binds to public.users(id) ON DELETE CASCADE

DO $$
BEGIN
    -- Drop legacy constraint if exists
    IF EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'registration_drafts_auth_user_id_fkey'
    ) THEN
        ALTER TABLE public.registration_drafts
        DROP CONSTRAINT registration_drafts_auth_user_id_fkey;
    END IF;

    -- Add authoritative foreign key to public.users
    ALTER TABLE public.registration_drafts
    ADD CONSTRAINT registration_drafts_auth_user_id_fkey
    FOREIGN KEY (auth_user_id) REFERENCES public.users(id) ON DELETE CASCADE;
END $$;

