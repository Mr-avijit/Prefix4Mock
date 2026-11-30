-- =============================================================================
-- Migration: 0075_candidate_admin_notes.sql
-- Description: Creates persistent candidate admin notes table in public schema
--              with user association, admin author attribution, indexes, and RLS.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.candidate_admin_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    admin_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    note_type VARCHAR(50) NOT NULL DEFAULT 'admin_note',
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

-- Indexes for efficient lookups
CREATE INDEX IF NOT EXISTS idx_candidate_admin_notes_user_id 
    ON public.candidate_admin_notes(user_id);

CREATE INDEX IF NOT EXISTS idx_candidate_admin_notes_admin_id 
    ON public.candidate_admin_notes(admin_id);

CREATE INDEX IF NOT EXISTS idx_candidate_admin_notes_created_at 
    ON public.candidate_admin_notes(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE public.candidate_admin_notes ENABLE ROW LEVEL SECURITY;

-- Admins full access policy
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'candidate_admin_notes' 
        AND policyname = 'Admins full access to candidate admin notes'
    ) THEN
        CREATE POLICY "Admins full access to candidate admin notes"
            ON public.candidate_admin_notes
            FOR ALL
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.admin_profiles
                    WHERE admin_profiles.user_id = auth.uid()
                )
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM public.admin_profiles
                    WHERE admin_profiles.user_id = auth.uid()
                )
            );
    END IF;
END $$;
