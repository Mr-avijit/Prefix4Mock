import { query } from "../config/db";

async function applyHardenedFunction() {
  const sql = `
CREATE OR REPLACE FUNCTION public.rotate_refresh_token(
    p_old_token_hash character varying,
    p_new_token_hash character varying,
    p_new_refresh_expires_at timestamp with time zone,
    p_ip_address character varying DEFAULT NULL::character varying,
    p_user_agent text DEFAULT NULL::text,
    p_device_label character varying DEFAULT NULL::character varying,
    p_browser_name character varying DEFAULT NULL::character varying,
    p_os_name character varying DEFAULT NULL::character varying
)
RETURNS TABLE(
    out_status character varying,
    out_session_id uuid,
    out_user_id uuid,
    out_family_id uuid,
    out_email character varying,
    out_role character varying,
    out_account_status character varying,
    out_onboarding_completed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
DECLARE
    v_session RECORD;
    v_user RECORD;
    v_compromised_family_id UUID;
    v_user_role VARCHAR;
BEGIN
    -- 1. Check if the provided hash matches an active, non-revoked session
    SELECT s.id, s.user_id, s.family_id, s.refresh_expires_at, s.absolute_expires_at, s.revoked_at, s.is_revoked, s.refresh_token_hash, s.user_agent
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
    SELECT s.id, s.user_id, s.family_id, s.refresh_expires_at, s.absolute_expires_at, s.revoked_at, s.is_revoked, s.last_rotated_at, s.user_agent
    INTO v_session
    FROM public.user_sessions s
    WHERE s.rotated_from_hash = p_old_token_hash
    FOR UPDATE;

    IF FOUND THEN
        -- 2A. CONCURRENCY GRACE PERIOD (20 seconds) WITH STRICT CLIENT CONTEXT ISOLATION
        IF v_session.last_rotated_at >= (NOW() - INTERVAL '20 seconds')
           AND (v_session.revoked_at IS NULL AND v_session.is_revoked = FALSE)
           AND (v_session.refresh_expires_at IS NULL OR v_session.refresh_expires_at > NOW())
           AND (v_session.user_agent IS NULL OR p_user_agent IS NULL OR v_session.user_agent = p_user_agent) THEN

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

        -- 2B. OUTSIDE GRACE PERIOD OR CROSS-CLIENT REPLAY: Genuine token reuse / replay attack detected!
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
`;

  await query(sql);
  console.log("PostgreSQL rotate_refresh_token hardened successfully with client isolation and 20s window.");
  process.exit(0);
}

applyHardenedFunction().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});

