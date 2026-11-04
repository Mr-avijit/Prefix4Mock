-- 0044_secure_multi_session_and_grace_period.sql
-- Multi-Session Architecture, Refresh Concurrency Grace Period & Explicit Revocation Tracking

-- 1. Ensure metadata and audit columns on public.user_sessions
ALTER TABLE public.user_sessions 
    ADD COLUMN IF NOT EXISTS device_label VARCHAR(100) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS browser_name VARCHAR(100) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS os_name VARCHAR(100) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS revocation_reason VARCHAR(100) DEFAULT NULL;

-- 2. Index for multi-session active lookup
CREATE INDEX IF NOT EXISTS idx_user_sessions_multi_lookup
    ON public.user_sessions (user_id, is_revoked, expires_at)
    WHERE revoked_at IS NULL AND is_revoked = FALSE;

-- 3. Production-Grade Atomic Refresh Token Rotation with 60-Second Concurrency Grace Period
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

        -- Resolve primary role
        SELECT COALESCE(r.code, 'student')
        INTO v_user_role
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = v_user.id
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
        -- If rotated within the last 60 seconds and session is NOT revoked, this is a benign client race condition
        IF v_session.last_rotated_at >= (NOW() - INTERVAL '60 seconds')
           AND (v_session.revoked_at IS NULL AND v_session.is_revoked = FALSE)
           AND (v_session.refresh_expires_at IS NULL OR v_session.refresh_expires_at > NOW()) THEN

            SELECT u.id, u.email, u.account_status, u.onboarding_completed
            INTO v_user
            FROM public.users u
            WHERE u.id = v_session.user_id;

            IF FOUND AND v_user.account_status NOT IN ('suspended', 'blocked', 'rejected', 'deleted') THEN
                SELECT COALESCE(r.code, 'student')
                INTO v_user_role
                FROM public.user_roles ur
                JOIN public.roles r ON r.id = ur.role_id
                WHERE ur.user_id = v_user.id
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
        -- Invalidate ONLY this specific session family (never touch unrelated device sessions)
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

-- 4. Single Session Revocation with Reason
CREATE OR REPLACE FUNCTION public.revoke_user_session(
    p_session_id UUID,
    p_user_id UUID,
    p_reason VARCHAR DEFAULT 'user_logout'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    UPDATE public.user_sessions
    SET revoked_at = NOW(),
        is_revoked = TRUE,
        revocation_reason = COALESCE(p_reason, 'user_logout')
    WHERE id = p_session_id AND user_id = p_user_id;

    RETURN FOUND;
END;
$$;

-- 5. Revoke All User Sessions with Reason (and optional exclusion)
CREATE OR REPLACE FUNCTION public.revoke_all_user_sessions(
    p_user_id UUID,
    p_except_session_id UUID DEFAULT NULL,
    p_reason VARCHAR DEFAULT 'user_logout_all'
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
        is_revoked = TRUE,
        revocation_reason = COALESCE(p_reason, 'user_logout_all')
    WHERE user_id = p_user_id
      AND revoked_at IS NULL
      AND is_revoked = FALSE
      AND (p_except_session_id IS NULL OR id != p_except_session_id);

    GET DIAGNOSTICS v_revoked_count = ROW_COUNT;
    RETURN v_revoked_count;
END;
$$;

