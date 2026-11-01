-- 0035_direct_google_oauth_and_sessions.sql
-- Migration: Decouple public.users from auth.users, add user_identities table, and add link_or_create_google_user atomic RPC

-- 1. Decouple public.users from auth.users foreign key to allow standalone application users
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_id_fkey;
ALTER TABLE public.users ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- 2. Create user_identities table to store external identity provider mappings (Google OAuth, etc.)
CREATE TABLE IF NOT EXISTS public.user_identities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    provider_subject VARCHAR(255) NOT NULL,
    provider_email VARCHAR(320) NOT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT false,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_identities_provider_subject UNIQUE(provider, provider_subject)
);

CREATE INDEX IF NOT EXISTS idx_user_identities_user_id ON public.user_identities(user_id);
CREATE INDEX IF NOT EXISTS idx_user_identities_email ON public.user_identities(provider_email);

-- 3. Enhance user_sessions indexes for fast lookup and token invalidation
CREATE INDEX IF NOT EXISTS idx_user_sessions_token_hash ON public.user_sessions(session_token_hash);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON public.user_sessions(expires_at);

-- 4. Enable Row Level Security on user_identities
ALTER TABLE public.user_identities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS policy_user_identities_select ON public.user_identities;
CREATE POLICY policy_user_identities_select ON public.user_identities
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS policy_user_identities_service_role ON public.user_identities;
CREATE POLICY policy_user_identities_service_role ON public.user_identities
FOR ALL TO service_role
USING (true)
WITH CHECK (true);

-- 5. Atomic RPC function to link or create user from verified Google identity
DROP FUNCTION IF EXISTS public.link_or_create_google_user;
CREATE OR REPLACE FUNCTION public.link_or_create_google_user(
    p_google_sub VARCHAR,
    p_email VARCHAR,
    p_email_verified BOOLEAN,
    p_name VARCHAR,
    p_given_name VARCHAR,
    p_family_name VARCHAR,
    p_picture VARCHAR
) RETURNS TABLE (
    out_user_id UUID,
    out_email VARCHAR,
    out_role VARCHAR,
    out_account_status VARCHAR,
    out_onboarding_completed BOOLEAN,
    out_is_new_user BOOLEAN
) AS $$
DECLARE
    v_user_id UUID;
    v_existing_identity_user_id UUID;
    v_existing_email_user_id UUID;
    v_role_code VARCHAR := 'student';
    v_account_status VARCHAR;
    v_onboarding_completed BOOLEAN := false;
    v_is_new BOOLEAN := false;
BEGIN
    -- Require verified email from Google
    IF NOT p_email_verified THEN
        RAISE EXCEPTION 'Unverified Google email cannot be linked.';
    END IF;

    -- 1. Check if identity already exists
    SELECT ui.user_id INTO v_existing_identity_user_id
    FROM public.user_identities ui
    WHERE ui.provider = 'google' AND ui.provider_subject = p_google_sub;

    IF v_existing_identity_user_id IS NOT NULL THEN
        v_user_id := v_existing_identity_user_id;

        -- Update identity metadata and timestamp
        UPDATE public.user_identities
        SET metadata = jsonb_build_object(
                'name', p_name,
                'given_name', p_given_name,
                'family_name', p_family_name,
                'picture', p_picture
            ),
            updated_at = NOW()
        WHERE provider = 'google' AND provider_subject = p_google_sub;

        UPDATE public.users
        SET last_login_at = NOW()
        WHERE id = v_user_id;
    ELSE
        -- 2. Check if user with this email already exists in public.users
        SELECT u.id INTO v_existing_email_user_id
        FROM public.users u
        WHERE LOWER(u.email) = LOWER(p_email);

        IF v_existing_email_user_id IS NOT NULL THEN
            -- Link Google identity to existing user account
            v_user_id := v_existing_email_user_id;

            INSERT INTO public.user_identities (
                user_id,
                provider,
                provider_subject,
                provider_email,
                email_verified,
                metadata,
                created_at,
                updated_at
            ) VALUES (
                v_user_id,
                'google',
                p_google_sub,
                LOWER(p_email),
                p_email_verified,
                jsonb_build_object(
                    'name', p_name,
                    'given_name', p_given_name,
                    'family_name', p_family_name,
                    'picture', p_picture
                ),
                NOW(),
                NOW()
            );

            UPDATE public.users
            SET last_login_at = NOW(),
                email_verified_at = COALESCE(email_verified_at, NOW())
            WHERE id = v_user_id;
        ELSE
            -- 3. Brand new user creation
            v_is_new := true;
            v_user_id := gen_random_uuid();

            INSERT INTO public.users (
                id,
                email,
                email_verified_at,
                account_status,
                last_login_at,
                created_at,
                updated_at
            ) VALUES (
                v_user_id,
                LOWER(p_email),
                NOW(),
                'pending',
                NOW(),
                NOW(),
                NOW()
            );

            INSERT INTO public.user_identities (
                user_id,
                provider,
                provider_subject,
                provider_email,
                email_verified,
                metadata,
                created_at,
                updated_at
            ) VALUES (
                v_user_id,
                'google',
                p_google_sub,
                LOWER(p_email),
                p_email_verified,
                jsonb_build_object(
                    'name', p_name,
                    'given_name', p_given_name,
                    'family_name', p_family_name,
                    'picture', p_picture
                ),
                NOW(),
                NOW()
            );

            INSERT INTO public.user_profiles (
                id,
                user_id,
                first_name,
                last_name,
                display_name,
                avatar_url,
                country,
                onboarding_completed,
                onboarding_step,
                created_at,
                updated_at
            ) VALUES (
                gen_random_uuid(),
                v_user_id,
                COALESCE(p_given_name, ''),
                COALESCE(p_family_name, ''),
                COALESCE(p_name, LOWER(p_email)),
                p_picture,
                'India',
                false,
                'not_started',
                NOW(),
                NOW()
            );

            -- Assign default student role (Never admin)
            INSERT INTO public.user_roles (
                user_id,
                role_id,
                is_primary,
                created_at
            ) VALUES (
                v_user_id,
                (SELECT r.id FROM public.roles r WHERE r.code = 'student' LIMIT 1),
                true,
                NOW()
            ) ON CONFLICT (user_id, role_id) DO NOTHING;

            -- Initialize student profile
            INSERT INTO public.student_profiles (user_id)
            VALUES (v_user_id)
            ON CONFLICT (user_id) DO NOTHING;
        END IF;
    END IF;

    -- Retrieve current account status
    SELECT u.account_status::text INTO v_account_status
    FROM public.users u
    WHERE u.id = v_user_id;

    -- Retrieve active role code
    SELECT r.code INTO v_role_code
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user_id AND ur.is_primary = true
    LIMIT 1;

    IF v_role_code IS NULL THEN
        v_role_code := 'student';
    END IF;

    -- Retrieve onboarding completion status
    SELECT up.onboarding_completed INTO v_onboarding_completed
    FROM public.user_profiles up
    WHERE up.user_id = v_user_id;

    IF v_onboarding_completed IS NULL THEN
        v_onboarding_completed := false;
    END IF;

    RETURN QUERY SELECT
        v_user_id,
        LOWER(p_email)::VARCHAR,
        v_role_code::VARCHAR,
        v_account_status::VARCHAR,
        v_onboarding_completed,
        v_is_new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;
