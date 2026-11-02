-- Migration: 0038_fix_check_and_log_otp_verify_uuid.sql
-- Description: Fixes check_and_log_otp_verify function where v_active_id was declared as INT8
-- instead of UUID, causing type-cast exceptions during OTP verification audit lookups against public.auth_otp_audit.

CREATE OR REPLACE FUNCTION public.check_and_log_otp_verify(
    p_email VARCHAR,
    p_otp_hash VARCHAR,
    p_ip_hash VARCHAR,
    p_user_agent_hash VARCHAR,
    p_max_attempts_15m INT DEFAULT 10,
    p_max_failed_per_otp INT DEFAULT 5
)
RETURNS JSONB AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
    v_verify_count INT;
    v_active_id UUID;               -- FIXED: Declared as UUID to match auth_otp_audit.id
    v_active_user_id UUID;
    v_active_request_id VARCHAR(100);-- FIXED: VARCHAR(100) to match auth_otp_audit.request_id
    v_active_attempt_count INT;
    v_active_expires_at TIMESTAMPTZ;
    v_freq_limit TIMESTAMPTZ;
BEGIN
    -- Acquire exclusive transaction lock on email hash
    PERFORM pg_advisory_xact_lock(hashtext(p_email));

    v_freq_limit := v_now - '15 minutes'::INTERVAL;

    -- A. Global Verification Limit Check
    SELECT count(*)::INT INTO v_verify_count
    FROM public.auth_otp_audit
    WHERE email = p_email
      AND purpose = 'verify'
      AND created_at > v_freq_limit;
      
    IF v_verify_count >= p_max_attempts_15m THEN
        RETURN jsonb_build_object('success', false, 'error', 'global_limit');
    END IF;

    -- B. Find the Active Send Request
    SELECT id, user_id, request_id, attempt_count, expires_at 
    INTO v_active_id, v_active_user_id, v_active_request_id, v_active_attempt_count, v_active_expires_at
    FROM public.auth_otp_audit
    WHERE email = p_email
      AND purpose = 'send'
      AND expires_at > v_now
      AND consumed_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_active_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'no_active_request');
    END IF;

    -- C. Brute-Force Check
    IF v_active_attempt_count >= p_max_failed_per_otp THEN
        RETURN jsonb_build_object('success', false, 'error', 'brute_force');
    END IF;

    -- D. Update attempt count on send request
    UPDATE public.auth_otp_audit
    SET attempt_count = v_active_attempt_count + 1,
        last_attempt_at = v_now
    WHERE id = v_active_id;

    -- E. Insert verification attempt log with hashed OTP
    INSERT INTO public.auth_otp_audit (
        user_id,
        email,
        purpose,
        otp_hash,
        expires_at,
        request_id,
        ip_hash,
        user_agent_hash,
        attempt_count
    ) VALUES (
        v_active_user_id,
        p_email,
        'verify',
        p_otp_hash,
        v_active_expires_at,
        v_active_request_id,
        p_ip_hash,
        p_user_agent_hash,
        v_active_attempt_count + 1
    );

    RETURN jsonb_build_object(
        'success', true, 
        'active_request_id', v_active_request_id,
        'active_id', v_active_id,
        'new_attempt_count', v_active_attempt_count + 1
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = auth, public, pg_catalog;

-- Also update consume_otp_request to accept VARCHAR(100) or TEXT request_id
CREATE OR REPLACE FUNCTION public.consume_otp_request(
    p_email VARCHAR,
    p_request_id VARCHAR,
    p_attempt_count INT
)
RETURNS VOID AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
BEGIN
    -- Mark send request as consumed
    UPDATE public.auth_otp_audit
    SET consumed_at = v_now
    WHERE email = p_email
      AND purpose = 'send'
      AND request_id = p_request_id;

    -- Mark verify attempt as consumed
    UPDATE public.auth_otp_audit
    SET consumed_at = v_now
    WHERE email = p_email
      AND purpose = 'verify'
      AND request_id = p_request_id
      AND attempt_count = p_attempt_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = auth, public, pg_catalog;

