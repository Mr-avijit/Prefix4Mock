-- 0036_backend_native_auth_and_otps.sql
-- Native Backend Authentication: OTP Challenges, Security Audit Logging, and Email Identity Management

-- 1. Create public.auth_otps table for server-managed OTP lifecycle
CREATE TABLE IF NOT EXISTS public.auth_otps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(320) NOT NULL,
    purpose VARCHAR(50) NOT NULL, -- 'signin', 'signup', 'recovery'
    otp_hash VARCHAR(64) NOT NULL, -- HMAC-SHA256 hex digest of the OTP
    salt VARCHAR(32) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempt_count INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    resend_available_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ DEFAULT NULL,
    invalidated_at TIMESTAMPTZ DEFAULT NULL,
    ip_hash VARCHAR(64) DEFAULT NULL,
    user_agent_hash VARCHAR(64) DEFAULT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast lookup, cooldown checks, and expiry pruning
CREATE INDEX IF NOT EXISTS idx_auth_otps_active ON public.auth_otps (LOWER(email), purpose) 
    WHERE consumed_at IS NULL AND invalidated_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_auth_otps_expiry ON public.auth_otps (expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_otps_ip_rate ON public.auth_otps (ip_hash, created_at);

-- Enable Row Level Security
ALTER TABLE public.auth_otps ENABLE ROW LEVEL SECURITY;

-- Only service_role can access auth_otps
DROP POLICY IF EXISTS policy_auth_otps_service_role ON public.auth_otps;
CREATE POLICY policy_auth_otps_service_role ON public.auth_otps
    FOR ALL TO service_role
    USING (true)
    WITH CHECK (true);

-- 2. Create public.auth_security_events table for tracking security audits
CREATE TABLE IF NOT EXISTS public.auth_security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    email VARCHAR(320) NOT NULL,
    event_type VARCHAR(64) NOT NULL, -- 'login_success', 'login_failed', 'otp_sent', 'otp_failed', 'session_revoked', 'suspicious_activity'
    ip_address VARCHAR(45),
    user_agent TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_security_events_email ON public.auth_security_events(LOWER(email), created_at);
CREATE INDEX IF NOT EXISTS idx_auth_security_events_user_id ON public.auth_security_events(user_id, created_at);

ALTER TABLE public.auth_security_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS policy_auth_security_events_service_role ON public.auth_security_events;
CREATE POLICY policy_auth_security_events_service_role ON public.auth_security_events
    FOR ALL TO service_role
    USING (true)
    WITH CHECK (true);

-- 3. Atomic RPC: Create OTP Challenge with Advisory Locking & Rate Limiting
CREATE OR REPLACE FUNCTION public.create_backend_otp_challenge(
    p_email VARCHAR,
    p_purpose VARCHAR,
    p_otp_hash VARCHAR,
    p_salt VARCHAR,
    p_expires_at TIMESTAMPTZ,
    p_cooldown_seconds INT DEFAULT 60,
    p_ip_hash VARCHAR DEFAULT NULL,
    p_user_agent_hash VARCHAR DEFAULT NULL,
    p_max_sends_15m INT DEFAULT 5,
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB AS $$
DECLARE
    v_now TIMESTAMPTZ := NOW();
    v_normalized_email VARCHAR := LOWER(TRIM(p_email));
    v_cooldown_active INT;
    v_recent_email_sends INT;
    v_recent_ip_sends INT;
    v_new_id UUID;
    v_resend_at TIMESTAMPTZ;
BEGIN
    -- Acquire exclusive transaction lock on email hash to prevent concurrent generation
    PERFORM pg_advisory_xact_lock(hashtext(v_normalized_email));

    v_resend_at := v_now + (p_cooldown_seconds || ' seconds')::INTERVAL;

    -- A. Check 60-second cooldown on active unconsumed OTPs
    SELECT count(*)::INT INTO v_cooldown_active
    FROM public.auth_otps
    WHERE LOWER(email) = v_normalized_email
      AND purpose = p_purpose
      AND consumed_at IS NULL
      AND invalidated_at IS NULL
      AND resend_available_at > v_now;

    IF v_cooldown_active > 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'cooldown',
            'message', 'Please wait before requesting another verification code.'
        );
    END IF;

    -- B. Check Email Frequency Limit (max 5 sends in 15 minutes)
    SELECT count(*)::INT INTO v_recent_email_sends
    FROM public.auth_otps
    WHERE LOWER(email) = v_normalized_email
      AND created_at > (v_now - '15 minutes'::INTERVAL);

    IF v_recent_email_sends >= p_max_sends_15m THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'email_rate_limit',
            'message', 'Too many verification codes requested. Please try again in 15 minutes.'
        );
    END IF;

    -- C. Check IP Frequency Limit (max 15 sends in 15 minutes)
    IF p_ip_hash IS NOT NULL THEN
        SELECT count(*)::INT INTO v_recent_ip_sends
        FROM public.auth_otps
        WHERE ip_hash = p_ip_hash
          AND created_at > (v_now - '15 minutes'::INTERVAL);

        IF v_recent_ip_sends >= 15 THEN
            RETURN jsonb_build_object(
                'success', false,
                'error', 'ip_rate_limit',
                'message', 'Too many requests from this location. Please try again later.'
            );
        END IF;
    END IF;

    -- D. Invalidate any existing active OTPs for this email + purpose (Single-use & supersede prior)
    UPDATE public.auth_otps
    SET invalidated_at = v_now
    WHERE LOWER(email) = v_normalized_email
      AND purpose = p_purpose
      AND consumed_at IS NULL
      AND invalidated_at IS NULL;

    -- E. Insert the new challenge
    INSERT INTO public.auth_otps (
        email,
        purpose,
        otp_hash,
        salt,
        expires_at,
        resend_available_at,
        ip_hash,
        user_agent_hash,
        metadata
    ) VALUES (
        v_normalized_email,
        p_purpose,
        p_otp_hash,
        p_salt,
        p_expires_at,
        v_resend_at,
        p_ip_hash,
        p_user_agent_hash,
        p_metadata
    ) RETURNING id INTO v_new_id;

    RETURN jsonb_build_object(
        'success', true,
        'challenge_id', v_new_id,
        'resend_available_at', v_resend_at,
        'expires_at', p_expires_at
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Atomic RPC: Verify and Consume Backend OTP
CREATE OR REPLACE FUNCTION public.verify_and_consume_backend_otp(
    p_email VARCHAR,
    p_purpose VARCHAR,
    p_otp_hash VARCHAR
)
RETURNS JSONB AS $$
DECLARE
    v_now TIMESTAMPTZ := NOW();
    v_normalized_email VARCHAR := LOWER(TRIM(p_email));
    v_record RECORD;
BEGIN
    -- Acquire exclusive transaction lock on email hash
    PERFORM pg_advisory_xact_lock(hashtext(v_normalized_email));

    -- Locate the active challenge
    SELECT id, otp_hash, attempt_count, max_attempts, expires_at, metadata
    INTO v_record
    FROM public.auth_otps
    WHERE LOWER(email) = v_normalized_email
      AND purpose = p_purpose
      AND consumed_at IS NULL
      AND invalidated_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1;

    -- 1. Check if challenge exists
    IF v_record.id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'invalid_or_expired',
            'message', 'Verification code is invalid or has expired. Please request a new code.'
        );
    END IF;

    -- 2. Check expiration
    IF v_record.expires_at <= v_now THEN
        UPDATE public.auth_otps
        SET invalidated_at = v_now
        WHERE id = v_record.id;

        RETURN jsonb_build_object(
            'success', false,
            'error', 'expired',
            'message', 'Verification code has expired. Please request a new code.'
        );
    END IF;

    -- 3. Check attempt limit
    IF v_record.attempt_count >= v_record.max_attempts THEN
        UPDATE public.auth_otps
        SET invalidated_at = v_now
        WHERE id = v_record.id;

        RETURN jsonb_build_object(
            'success', false,
            'error', 'max_attempts_exceeded',
            'message', 'Too many incorrect attempts. This code is now invalidated. Please request a new code.'
        );
    END IF;

    -- 4. Verify OTP Hash
    IF v_record.otp_hash = p_otp_hash THEN
        -- Match! Mark consumed atomically
        UPDATE public.auth_otps
        SET consumed_at = v_now
        WHERE id = v_record.id;

        RETURN jsonb_build_object(
            'success', true,
            'challenge_id', v_record.id,
            'metadata', v_record.metadata
        );
    ELSE
        -- Mismatch! Increment attempt count
        UPDATE public.auth_otps
        SET attempt_count = attempt_count + 1,
            invalidated_at = CASE WHEN attempt_count + 1 >= max_attempts THEN v_now ELSE invalidated_at END
        WHERE id = v_record.id;

        IF v_record.attempt_count + 1 >= v_record.max_attempts THEN
            RETURN jsonb_build_object(
                'success', false,
                'error', 'max_attempts_exceeded',
                'message', 'Too many incorrect attempts. Please request a new verification code.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', false,
            'error', 'incorrect_otp',
            'attempts_remaining', v_record.max_attempts - (v_record.attempt_count + 1),
            'message', 'Invalid verification code. Please check and try again.'
        );
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Atomic RPC: Link or Create User from Verified Email OTP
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

        -- Resolve role from user_roles
        SELECT r.code INTO v_role_code
        FROM public.user_roles ur
        JOIN public.roles r ON ur.role_id = r.id
        WHERE ur.user_id = v_user_id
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
        INSERT INTO public.user_roles (user_id, role_id)
        SELECT v_user_id, id FROM public.roles WHERE code = 'student'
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

-- 6. Idempotent Platform Account Registration RPC
CREATE OR REPLACE FUNCTION public.create_platform_account(
    p_user_id UUID,
    p_email VARCHAR,
    p_phone VARCHAR,
    p_role VARCHAR,
    p_first_name VARCHAR,
    p_last_name VARCHAR,
    p_display_name VARCHAR,
    p_gender VARCHAR,
    p_dob DATE,
    p_address JSONB,
    p_city VARCHAR,
    p_state VARCHAR,
    p_postal_code VARCHAR
) RETURNS VOID AS $$
DECLARE
    v_role_id UUID;
BEGIN
    INSERT INTO public.users (
        id, email, phone, account_status, created_at, updated_at
    ) VALUES (
        p_user_id, p_email, p_phone, 'pending', NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        phone = COALESCE(EXCLUDED.phone, public.users.phone),
        updated_at = NOW();

    INSERT INTO public.user_profiles (
        id, user_id, first_name, last_name, display_name, gender, date_of_birth,
        address, city, state, country, postal_code, onboarding_completed, onboarding_step,
        created_at, updated_at
    ) VALUES (
        gen_random_uuid(), p_user_id, p_first_name, p_last_name, p_display_name,
        p_gender, p_dob, p_address, p_city, p_state, 'India', p_postal_code,
        false, 'academic_info', NOW(), NOW()
    )
    ON CONFLICT (user_id) DO UPDATE SET
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        display_name = EXCLUDED.display_name,
        gender = EXCLUDED.gender,
        date_of_birth = EXCLUDED.date_of_birth,
        address = EXCLUDED.address,
        city = EXCLUDED.city,
        state = EXCLUDED.state,
        postal_code = EXCLUDED.postal_code,
        updated_at = NOW();

    SELECT id INTO v_role_id FROM public.roles WHERE code = p_role;
    IF v_role_id IS NOT NULL THEN
        DELETE FROM public.user_roles WHERE user_id = p_user_id;
        INSERT INTO public.user_roles (user_id, role_id) VALUES (p_user_id, v_role_id);
    END IF;

    DELETE FROM public.registration_drafts WHERE auth_user_id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

