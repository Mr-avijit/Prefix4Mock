-- 0037_jwt_refresh_token_system.sql
-- Production-grade JWT Access + Refresh Token lifecycle with token family tracking and reuse detection.

-- 1. Extend public.user_sessions with refresh token lifecycle columns
ALTER TABLE public.user_sessions 
    ADD COLUMN IF NOT EXISTS family_id UUID DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS refresh_token_hash VARCHAR(128) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS refresh_expires_at TIMESTAMPTZ DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS absolute_expires_at TIMESTAMPTZ DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS last_rotated_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS rotated_from_hash VARCHAR(128) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS is_revoked BOOLEAN NOT NULL DEFAULT FALSE;

-- Ensure family_id is populated for any legacy rows
UPDATE public.user_sessions SET family_id = gen_random_uuid() WHERE family_id IS NULL;
ALTER TABLE public.user_sessions ALTER COLUMN family_id SET NOT NULL;

-- 2. Performance and security indexing
CREATE INDEX IF NOT EXISTS idx_user_sessions_refresh_hash 
    ON public.user_sessions (refresh_token_hash) 
    WHERE revoked_at IS NULL AND is_revoked = FALSE;

CREATE INDEX IF NOT EXISTS idx_user_sessions_family_id 
    ON public.user_sessions (family_id);

CREATE INDEX IF NOT EXISTS idx_user_sessions_rotated_from 
    ON public.user_sessions (rotated_from_hash);

-- 3. Atomic RPC: Rotate Refresh Token with Reuse Detection
CREATE OR REPLACE FUNCTION public.rotate_refresh_token(
    p_old_token_hash VARCHAR,
    p_new_token_hash VARCHAR,
    p_new_refresh_expires_at TIMESTAMPTZ,
    p_ip_address VARCHAR DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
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
    v_account_status VARCHAR;
    v_onboarding_completed BOOLEAN;
BEGIN
    -- 1. Check if the provided hash matches an active, non-revoked session
    SELECT s.id, s.user_id, s.family_id, s.refresh_expires_at, s.absolute_expires_at, s.revoked_at, s.is_revoked
    INTO v_session
    FROM public.user_sessions s
    WHERE s.refresh_token_hash = p_old_token_hash
    FOR UPDATE;

    IF FOUND THEN
        -- Verify expiration and revocation status
        IF v_session.revoked_at IS NOT NULL OR v_session.is_revoked = TRUE THEN
            -- Already revoked session was presented again
            UPDATE public.user_sessions 
            SET revoked_at = NOW(), is_revoked = TRUE 
            WHERE family_id = v_session.family_id;

            out_status := 'reuse_detected';
            out_session_id := v_session.id;
            out_user_id := v_session.user_id;
            out_family_id := v_session.family_id;
            RETURN NEXT;
            RETURN;
        END IF;

        IF v_session.refresh_expires_at <= NOW() OR (v_session.absolute_expires_at IS NOT NULL AND v_session.absolute_expires_at <= NOW()) THEN
            -- Session has expired
            UPDATE public.user_sessions 
            SET revoked_at = NOW(), is_revoked = TRUE 
            WHERE id = v_session.id;

            out_status := 'expired';
            out_session_id := v_session.id;
            out_user_id := v_session.user_id;
            out_family_id := v_session.family_id;
            RETURN NEXT;
            RETURN;
        END IF;

        -- Fetch user and verify account is not blocked or suspended
        SELECT u.id, u.email, u.account_status, u.onboarding_completed
        INTO v_user
        FROM public.users u
        WHERE u.id = v_session.user_id;

        IF NOT FOUND OR v_user.account_status IN ('suspended', 'blocked', 'rejected') THEN
            UPDATE public.user_sessions 
            SET revoked_at = NOW(), is_revoked = TRUE 
            WHERE id = v_session.id;

            out_status := 'user_blocked';
            out_session_id := v_session.id;
            out_user_id := v_session.user_id;
            out_family_id := v_session.family_id;
            RETURN NEXT;
            RETURN;
        END IF;

        -- Resolve primary role
        SELECT COALESCE(r.code, 'student')
        INTO v_user_role
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = v_user.id
        LIMIT 1;

        IF v_user_role IS NULL THEN
            v_user_role := 'student';
        END IF;

        -- ATOMIC ROTATION: Update session with new hash and track previous hash
        UPDATE public.user_sessions
        SET refresh_token_hash = p_new_token_hash,
            rotated_from_hash = p_old_token_hash,
            refresh_expires_at = p_new_refresh_expires_at,
            last_rotated_at = NOW(),
            last_seen_at = NOW(),
            ip_address = CASE WHEN p_ip_address IS NOT NULL THEN p_ip_address::inet ELSE ip_address END,
            user_agent = COALESCE(p_user_agent, user_agent)
        WHERE id = v_session.id;

        out_status := 'success';
        out_session_id := v_session.id;
        out_user_id := v_user.id;
        out_family_id := v_session.family_id;
        out_email := v_user.email;
        out_role := v_user_role;
        out_account_status := v_user.account_status;
        out_onboarding_completed := COALESCE(v_user.onboarding_completed, false);
        RETURN NEXT;
        RETURN;
    END IF;

    -- 2. REUSE DETECTION: Check if old token hash was previously rotated from
    SELECT s.family_id
    INTO v_compromised_family_id
    FROM public.user_sessions s
    WHERE s.rotated_from_hash = p_old_token_hash
    LIMIT 1;

    IF FOUND THEN
        -- CRITICAL SECURITY EVENT: An already-used refresh token has been replayed.
        -- Invalidate ALL sessions belonging to this token family immediately.
        UPDATE public.user_sessions
        SET revoked_at = NOW(),
            is_revoked = TRUE
        WHERE family_id = v_compromised_family_id;

        -- Record security audit event
        INSERT INTO public.auth_security_events (user_id, email, event_type, ip_address, user_agent, details)
        VALUES (
            (SELECT user_id FROM public.user_sessions WHERE family_id = v_compromised_family_id LIMIT 1),
            'system_security@prefix4mock.internal',
            'refresh_token_reuse_detected',
            p_ip_address,
            p_user_agent,
            jsonb_build_object('family_id', v_compromised_family_id, 'action', 'family_revoked')
        );

        out_status := 'reuse_detected';
        out_family_id := v_compromised_family_id;
        RETURN NEXT;
        RETURN;
    END IF;

    -- 3. Token not found at all
    out_status := 'invalid_token';
    RETURN NEXT;
END;
$$;

-- 4. Atomic RPC: Revoke Single Session
CREATE OR REPLACE FUNCTION public.revoke_user_session(
    p_session_id UUID,
    p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    UPDATE public.user_sessions
    SET revoked_at = NOW(),
        is_revoked = TRUE
    WHERE id = p_session_id AND user_id = p_user_id;

    RETURN FOUND;
END;
$$;

-- 5. Atomic RPC: Revoke All Sessions for User (Optional Exception)
CREATE OR REPLACE FUNCTION public.revoke_all_user_sessions(
    p_user_id UUID,
    p_except_session_id UUID DEFAULT NULL
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_revoked_count INT;
BEGIN
    UPDATE public.user_sessions
    SET revoked_at = NOW(),
        is_revoked = TRUE
    WHERE user_id = p_user_id
      AND revoked_at IS NULL
      AND (p_except_session_id IS NULL OR id != p_except_session_id);

    GET DIAGNOSTICS v_revoked_count = ROW_COUNT;
    RETURN v_revoked_count;
END;
$$;

