-- Migration: 0010_atomic_rate_limits.sql
-- Description: Creates atomic, race-condition-safe rate limiters using transaction-level advisory locking.

-- 1. Check and log OTP Send Request
CREATE OR REPLACE FUNCTION public.check_and_log_otp_send(
    p_email VARCHAR,
    p_request_id UUID,
    p_ip_hash VARCHAR,
    p_user_agent_hash VARCHAR,
    p_expires_at TIMESTAMPTZ,
    p_cooldown_seconds INT DEFAULT 30,
    p_max_sends_15m INT DEFAULT 3
)
RETURNS JSONB AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
    v_cooldown_record INT;
    v_send_count INT;
    v_ip_send_count INT;
    v_user_id UUID;
    v_cooldown_limit TIMESTAMPTZ;
    v_freq_limit TIMESTAMPTZ;
BEGIN
    -- Acquire exclusive transaction lock on email hash to prevent race conditions
    PERFORM pg_advisory_xact_lock(hashtext(p_email));

    -- Determine user_id if they exist
    SELECT id INTO v_user_id FROM public.users WHERE email = p_email LIMIT 1;
    
    -- Calculate limits
    v_cooldown_limit := v_now - (p_cooldown_seconds || ' seconds')::INTERVAL;
    v_freq_limit := v_now - '15 minutes'::INTERVAL;
    
    -- A. IP Rate Limit Check (max 10 sends per 15 minutes per IP hash)
    IF p_ip_hash IS NOT NULL THEN
        SELECT count(*)::INT INTO v_ip_send_count 
        FROM public.auth_otp_audit
        WHERE ip_hash = p_ip_hash
          AND purpose = 'send' 
          AND created_at > v_freq_limit;
          
        IF v_ip_send_count >= 10 THEN
            RETURN jsonb_build_object('success', false, 'error', 'ip_limit');
        END IF;
    END IF;

    -- B. Cooldown Check
    SELECT count(*)::INT INTO v_cooldown_record 
    FROM public.auth_otp_audit
    WHERE email = p_email 
      AND purpose = 'send' 
      AND created_at > v_cooldown_limit;
      
    IF v_cooldown_record > 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'cooldown');
    END IF;
    
    -- C. Frequency Check
    SELECT count(*)::INT INTO v_send_count 
    FROM public.auth_otp_audit
    WHERE email = p_email 
      AND purpose = 'send' 
      AND created_at > v_freq_limit;
      
    IF v_send_count >= p_max_sends_15m THEN
        RETURN jsonb_build_object('success', false, 'error', 'frequency');
    END IF;
    
    -- D. Log the send request
    INSERT INTO public.auth_otp_audit (
        user_id,
        email,
        purpose,
        expires_at,
        request_id,
        ip_hash,
        user_agent_hash,
        attempt_count
    ) VALUES (
        v_user_id,
        p_email,
        'send',
        p_expires_at,
        p_request_id,
        p_ip_hash,
        p_user_agent_hash,
        0
    );
    
    RETURN jsonb_build_object('success', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = auth, public, pg_catalog;

-- 2. Check and log OTP Verification Attempt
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
    v_active_id INT8;
    v_active_user_id UUID;
    v_active_request_id UUID;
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

-- 3. Consume OTP Request
CREATE OR REPLACE FUNCTION public.consume_otp_request(
    p_email VARCHAR,
    p_request_id UUID,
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
