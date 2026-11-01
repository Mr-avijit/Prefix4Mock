-- 0014_admin_profile_and_avatar_storage.sql
-- Migration: Admin Profile & Avatars Storage hardener for Prefix4Mock-New

-- 1. ENSURE AVATARS STORAGE BUCKET EXISTS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'avatars',
    'avatars',
    true,
    5242880, -- 5MB limit
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

-- 2. STORAGE RLS POLICIES FOR AVATARS BUCKET
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'objects' AND schemaname = 'storage' AND policyname = 'Public Access for Avatars'
    ) THEN
        CREATE POLICY "Public Access for Avatars"
        ON storage.objects FOR SELECT
        USING (bucket_id = 'avatars');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'objects' AND schemaname = 'storage' AND policyname = 'Authenticated Users Upload Avatars'
    ) THEN
        CREATE POLICY "Authenticated Users Upload Avatars"
        ON storage.objects FOR INSERT
        TO authenticated
        WITH CHECK (bucket_id = 'avatars');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'objects' AND schemaname = 'storage' AND policyname = 'Authenticated Users Update Avatars'
    ) THEN
        CREATE POLICY "Authenticated Users Update Avatars"
        ON storage.objects FOR UPDATE
        TO authenticated
        USING (bucket_id = 'avatars');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'objects' AND schemaname = 'storage' AND policyname = 'Authenticated Users Delete Avatars'
    ) THEN
        CREATE POLICY "Authenticated Users Delete Avatars"
        ON storage.objects FOR DELETE
        TO authenticated
        USING (bucket_id = 'avatars');
    END IF;
END $$;

-- 3. HARDEN USER PROFILES UPDATE POLICY
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'user_profiles' AND schemaname = 'public' AND policyname = 'policy_user_profiles_update_owner'
    ) THEN
        CREATE POLICY policy_user_profiles_update_owner
        ON public.user_profiles FOR UPDATE
        TO authenticated
        USING (auth.uid() = user_id OR public.is_admin())
        WITH CHECK (auth.uid() = user_id OR public.is_admin());
    END IF;
END $$;

-- 4. HELPER FUNCTION TO LOG OR UPDATE USER SESSION ON SIGN-IN / ACTIVITY
CREATE OR REPLACE FUNCTION public.record_user_session(
    p_user_id UUID,
    p_device_id TEXT,
    p_ip_address INET,
    p_user_agent TEXT
)
RETURNS UUID AS $$
DECLARE
    v_session_id UUID;
BEGIN
    -- Deactivate older matching sessions for same device if active
    UPDATE public.user_sessions
    SET revoked_at = NOW()
    WHERE user_id = p_user_id
      AND device_id = p_device_id
      AND revoked_at IS NULL;

    -- Insert current session
    INSERT INTO public.user_sessions (
        user_id,
        session_token_hash,
        device_id,
        ip_address,
        user_agent,
        expires_at,
        created_at,
        last_seen_at
    ) VALUES (
        p_user_id,
        encode(digest(COALESCE(p_user_agent, '') || NOW()::text || gen_random_uuid()::text, 'sha256'), 'hex'),
        COALESCE(p_device_id, 'browser-default'),
        p_ip_address,
        p_user_agent,
        NOW() + INTERVAL '30 days',
        NOW(),
        NOW()
    )
    RETURNING id INTO v_session_id;

    -- Update last_login_at in public.users
    UPDATE public.users
    SET last_login_at = NOW()
    WHERE id = p_user_id;

    RETURN v_session_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;
