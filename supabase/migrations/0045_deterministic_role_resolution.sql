-- 0045_deterministic_role_resolution.sql
-- Deterministic primary role resolution across token rotation, email OTP, and Google OAuth
-- Prevents multi-role accounts from silently degrading to arbitrary roles (e.g. 'student')

-- 1. Update rotate_refresh_token
CREATE OR REPLACE FUNCTION public.rotate_refresh_token(
    p_old_token_hash VARCHAR,
    p_new_token_hash VARCHAR,
    p_new_refresh_expires_at TIMESTAMPTZ,
    p_ip_address VARCHAR DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL,
    p_device_label VARCHAR DEFAULT NULL,
    p_browser_name VARCHAR DEFAULT NULL,
    p_os_name VARCHAR DEFAULT NULL
)
RETURNS TABLE (
    out_status VARCHAR,
    out_session_id UUID,
    out_user_id UUID,
    out_family_id UUID,
    out_email VARCHAR,
    out_role VARCHAR,
    out_account_status VARCHAR,
    out_onboarding_completed BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_session RECORD;
    v_user RECORD;
    v_compromised_family_id UUID;
    v_user_role VARCHAR;
BEGIN
    -- 1. Check if the provided hash matches an active, non-revoked session
    SELECT s.id, s.user_id, s.family_id, s.refresh_expires_at, s.absolute_expires_at, s.revoked_at, s.is_revoked, s.refresh_token_hash
    INTO v_session
    FROM public.user_sessions s
    WHERE s.refresh_token_hash = p_old_token_hash
    FOR UPDATE;

    IF FOUND THEN
        -- Verify revocation status
        IF v_session.revoked_at IS NOT NULL OR v_session.is_revoked = TRUE THEN
            -- Already revoked session presented
            UPDATE public.user_sessions 
            SET revoked_at = NOW(), is_revoked = TRUE, revocation_reason = 'reuse_detected'
            WHERE family_id = v_session.family_id;

            out_status := 'reuse_detected';
            out_session_id := v_session.id;
            out_user_id := v_session.user_id;
            out_family_id := v_session.family_id;
            RETURN NEXT;
            RETURN;
        END IF;

        -- Verify expiration status
        IF v_session.refresh_expires_at <= NOW() OR (v_session.absolute_expires_at IS NOT NULL AND v_session.absolute_expires_at <= NOW()) THEN
            UPDATE public.user_sessions 
            SET revoked_at = NOW(), is_revoked = TRUE, revocation_reason = 'token_expired'
            WHERE id = v_session.id;

            out_status := 'expired';
            out_session_id := v_session.id;
            out_user_id := v_session.user_id;
            out_family_id := v_session.family_id;
            RETURN NEXT;
            RETURN;
        END IF;

        -- Fetch user and verify account is active
        SELECT u.id, u.email, u.account_status, u.onboarding_completed
        INTO v_user
        FROM public.users u
        WHERE u.id = v_session.user_id;

        IF NOT FOUND OR v_user.account_status IN ('suspended', 'blocked', 'rejected', 'deleted') THEN
            UPDATE public.user_sessions 
            SET revoked_at = NOW(), is_revoked = TRUE, revocation_reason = 'user_blocked'
            WHERE id = v_session.id;

            out_status := 'user_blocked';
            out_session_id := v_session.id;
            out_user_id := v_session.user_id;
            out_family_id := v_session.family_id;
            RETURN NEXT;
            RETURN;
        END IF;

        -- Resolve primary role deterministically
        SELECT r.code
        INTO v_user_role
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = v_user.id
        ORDER BY ur.is_primary DESC,
                 CASE r.code
                   WHEN 'admin' THEN 1
                   WHEN 'expert' THEN 2
                   WHEN 'student' THEN 3
                   WHEN 'aspirant' THEN 4
                   ELSE 5
                 END ASC,
                 ur.created_at DESC
        LIMIT 1;

        -- ATOMIC ROTATION: Update session with new hash and track previous hash
        UPDATE public.user_sessions
        SET refresh_token_hash = p_new_token_hash,
            rotated_from_hash = p_old_token_hash,
            refresh_expires_at = p_new_refresh_expires_at,
            last_rotated_at = NOW(),
            last_seen_at = NOW(),
            ip_address = CASE WHEN p_ip_address IS NOT NULL THEN p_ip_address::inet ELSE ip_address END,
            user_agent = COALESCE(p_user_agent, user_agent),
            device_label = COALESCE(p_device_label, device_label),
            browser_name = COALESCE(p_browser_name, browser_name),
            os_name = COALESCE(p_os_name, os_name)
        WHERE id = v_session.id;

        out_status := 'success';
        out_session_id := v_session.id;
        out_user_id := v_user.id;
        out_family_id := v_session.family_id;
        out_email := v_user.email;
        out_role := COALESCE(v_user_role, 'student');
        out_account_status := v_user.account_status;
        out_onboarding_completed := COALESCE(v_user.onboarding_completed, false);
        RETURN NEXT;
        RETURN;
    END IF;

    -- 2. REUSE OR CONCURRENCY CHECK: Check if old token hash was previously rotated from
    SELECT s.id, s.user_id, s.family_id, s.refresh_expires_at, s.absolute_expires_at, s.revoked_at, s.is_revoked, s.last_rotated_at
    INTO v_session
    FROM public.user_sessions s
    WHERE s.rotated_from_hash = p_old_token_hash
    FOR UPDATE;

    IF FOUND THEN
        -- 2A. CONCURRENCY GRACE PERIOD (60 seconds)
        IF v_session.last_rotated_at >= (NOW() - INTERVAL '60 seconds')
           AND (v_session.revoked_at IS NULL AND v_session.is_revoked = FALSE)
           AND (v_session.refresh_expires_at IS NULL OR v_session.refresh_expires_at > NOW()) THEN

            SELECT u.id, u.email, u.account_status, u.onboarding_completed
            INTO v_user
            FROM public.users u
            WHERE u.id = v_session.user_id;

            IF FOUND AND v_user.account_status NOT IN ('suspended', 'blocked', 'rejected', 'deleted') THEN
                SELECT r.code
                INTO v_user_role
                FROM public.user_roles ur
                JOIN public.roles r ON r.id = ur.role_id
                WHERE ur.user_id = v_user.id
                ORDER BY ur.is_primary DESC,
                         CASE r.code
                           WHEN 'admin' THEN 1
                           WHEN 'expert' THEN 2
                           WHEN 'student' THEN 3
                           WHEN 'aspirant' THEN 4
                           ELSE 5
                         END ASC,
                         ur.created_at DESC
                LIMIT 1;

                -- Touch last seen
                UPDATE public.user_sessions SET last_seen_at = NOW() WHERE id = v_session.id;

                out_status := 'grace_period_replay';
                out_session_id := v_session.id;
                out_user_id := v_user.id;
                out_family_id := v_session.family_id;
                out_email := v_user.email;
                out_role := COALESCE(v_user_role, 'student');
                out_account_status := v_user.account_status;
                out_onboarding_completed := COALESCE(v_user.onboarding_completed, false);
                RETURN NEXT;
                RETURN;
            END IF;
        END IF;

        -- 2B. OUTSIDE GRACE PERIOD: Genuine token reuse / replay attack detected!
        UPDATE public.user_sessions
        SET revoked_at = NOW(),
            is_revoked = TRUE,
            revocation_reason = 'reuse_detected'
        WHERE family_id = v_session.family_id;

        -- Record security audit event
        INSERT INTO public.auth_security_events (user_id, email, event_type, ip_address, user_agent, details)
        VALUES (
            v_session.user_id,
            'system_security@prefix4mock.internal',
            'refresh_token_reuse_detected',
            p_ip_address,
            p_user_agent,
            jsonb_build_object(
                'family_id', v_session.family_id,
                'session_id', v_session.id,
                'last_rotated_at', v_session.last_rotated_at,
                'action', 'family_revoked'
            )
        );

        out_status := 'reuse_detected';
        out_session_id := v_session.id;
        out_user_id := v_session.user_id;
        out_family_id := v_session.family_id;
        RETURN NEXT;
        RETURN;
    END IF;

    -- 3. Token not found at all
    out_status := 'invalid_token';
    RETURN NEXT;
END;
$$;

-- 2. Update link_or_create_email_user
CREATE OR REPLACE FUNCTION public.link_or_create_email_user(
    p_email VARCHAR,
    p_purpose VARCHAR DEFAULT 'signin'
)
RETURNS TABLE (
    out_user_id UUID,
    out_email VARCHAR,
    out_role VARCHAR,
    out_account_status VARCHAR,
    out_onboarding_completed BOOLEAN,
    out_is_new_user BOOLEAN
) AS $$
DECLARE
    v_normalized_email VARCHAR := LOWER(TRIM(p_email));
    v_user_id UUID;
    v_role_code VARCHAR := 'student';
    v_account_status VARCHAR;
    v_onboarding_completed BOOLEAN := false;
    v_is_new BOOLEAN := false;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext(v_normalized_email));

    -- Check if user already exists in public.users
    SELECT u.id, u.account_status::VARCHAR, u.onboarding_completed
    INTO v_user_id, v_account_status, v_onboarding_completed
    FROM public.users u
    WHERE LOWER(u.email) = v_normalized_email
    LIMIT 1;

    IF v_user_id IS NOT NULL THEN
        -- Existing user
        UPDATE public.users
        SET last_login_at = NOW(),
            email_verified_at = COALESCE(email_verified_at, NOW()),
            updated_at = NOW()
        WHERE id = v_user_id;

        -- Resolve role deterministically from user_roles
        SELECT r.code INTO v_role_code
        FROM public.user_roles ur
        JOIN public.roles r ON ur.role_id = r.id
        WHERE ur.user_id = v_user_id
        ORDER BY ur.is_primary DESC,
                 CASE r.code
                   WHEN 'admin' THEN 1
                   WHEN 'expert' THEN 2
                   WHEN 'student' THEN 3
                   WHEN 'aspirant' THEN 4
                   ELSE 5
                 END ASC,
                 ur.created_at DESC
        LIMIT 1;

        IF v_role_code IS NULL THEN
            v_role_code := 'student';
        END IF;
    ELSE
        -- Brand new user creation
        v_is_new := true;
        v_user_id := gen_random_uuid();
        v_account_status := 'pending';
        v_onboarding_completed := false;

        INSERT INTO public.users (
            id,
            email,
            email_verified_at,
            account_status,
            onboarding_completed,
            onboarding_step,
            registration_method,
            last_login_at,
            created_at,
            updated_at
        ) VALUES (
            v_user_id,
            v_normalized_email,
            NOW(),
            v_account_status::public.account_status_enum,
            false,
            'academic_info',
            'email_otp',
            NOW(),
            NOW(),
            NOW()
        );

        INSERT INTO public.user_profiles (
            id,
            user_id,
            first_name,
            last_name,
            display_name,
            onboarding_completed,
            onboarding_step,
            created_at,
            updated_at
        ) VALUES (
            gen_random_uuid(),
            v_user_id,
            '',
            '',
            split_part(v_normalized_email, '@', 1),
            false,
            'academic_info',
            NOW(),
            NOW()
        );

        -- Assign default student role
        INSERT INTO public.user_roles (user_id, role_id, is_primary)
        SELECT v_user_id, id, true FROM public.roles WHERE code = 'student'
        ON CONFLICT DO NOTHING;
    END IF;

    RETURN QUERY SELECT
        v_user_id,
        v_normalized_email,
        v_role_code,
        v_account_status,
        v_onboarding_completed,
        v_is_new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Update link_or_create_google_user
CREATE OR REPLACE FUNCTION public.link_or_create_google_user(
    p_google_sub VARCHAR,
    p_email VARCHAR,
    p_email_verified BOOLEAN,
    p_name VARCHAR,
    p_given_name VARCHAR,
    p_family_name VARCHAR,
    p_picture VARCHAR
)
RETURNS TABLE (
    out_user_id UUID,
    out_email VARCHAR,
    out_role VARCHAR,
    out_account_status VARCHAR,
    out_onboarding_completed BOOLEAN,
    out_is_new_user BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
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

    -- Retrieve active role code deterministically
    SELECT r.code INTO v_role_code
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user_id
    ORDER BY ur.is_primary DESC,
             CASE r.code
               WHEN 'admin' THEN 1
               WHEN 'expert' THEN 2
               WHEN 'student' THEN 3
               WHEN 'aspirant' THEN 4
               ELSE 5
             END ASC,
             ur.created_at DESC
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
$$;

