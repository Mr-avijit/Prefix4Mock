-- 0041_harden_create_platform_account.sql
-- Post-Implementation Security Hardening:
-- 1. Enforces SECURITY DEFINER with safe, immutable search_path = public, pg_temp
-- 2. Restricts EXECUTE permissions to postgres and service_role (revokes from PUBLIC, anon, authenticated)
-- 3. Strictly validates p_role IN ('student', 'aspirant', 'expert') — prevents privileged role assignment
-- 4. Preserves existing user roles: deletes only non-privileged onboarding roles ('student', 'aspirant', 'expert'), preserving 'admin'
-- 5. Prevents account downgrade: never resets 'approved' or 'active' users back to 'pending'
-- 6. Cleans up registration drafts upon successful account creation

DROP FUNCTION IF EXISTS public.create_platform_account(
    UUID, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, DATE, JSONB, VARCHAR, VARCHAR, VARCHAR
);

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
) RETURNS JSONB AS $$
DECLARE
    v_role_id UUID;
    v_existing_status VARCHAR;
    v_onboarding_completed BOOLEAN;
    v_target_status public.account_status_enum := 'pending';
BEGIN
    -- 1. Strictly validate requested role: only allow student, aspirant, or expert. Never admin.
    IF p_role NOT IN ('student', 'aspirant', 'expert') THEN
        RAISE EXCEPTION 'Invalid registration role: %. Only student, aspirant, or expert permitted.', p_role 
            USING ERRCODE = '22023';
    END IF;

    -- 2. Check existing account status in public.users to prevent downgrade of active/approved accounts
    SELECT account_status::VARCHAR, onboarding_completed
    INTO v_existing_status, v_onboarding_completed
    FROM public.users
    WHERE id = p_user_id;

    -- Preserve status if already approved or active
    IF v_existing_status IN ('approved', 'active') THEN
        v_target_status := v_existing_status::public.account_status_enum;
    END IF;

    -- 3. Upsert public.users
    INSERT INTO public.users (
        id, email, phone, account_status, created_at, updated_at
    ) VALUES (
        p_user_id, LOWER(TRIM(p_email)), p_phone, v_target_status, NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        phone = COALESCE(EXCLUDED.phone, public.users.phone),
        account_status = CASE 
            WHEN public.users.account_status IN ('approved', 'active') THEN public.users.account_status
            ELSE 'pending'::public.account_status_enum
        END,
        updated_at = NOW();

    -- 4. Upsert public.user_profiles
    INSERT INTO public.user_profiles (
        id, user_id, first_name, last_name, display_name, gender, date_of_birth,
        address, city, state, country, postal_code, onboarding_completed, onboarding_step,
        created_at, updated_at
    ) VALUES (
        gen_random_uuid(), p_user_id, p_first_name, p_last_name, p_display_name,
        p_gender, p_dob, p_address, p_city, p_state, 'India', p_postal_code,
        COALESCE(v_onboarding_completed, false), 'academic_info', NOW(), NOW()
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

    -- 5. Safe Role Assignment:
    -- Verify role exists
    SELECT id INTO v_role_id FROM public.roles WHERE code = p_role;
    IF v_role_id IS NULL THEN
        RAISE EXCEPTION 'Target role % does not exist in public.roles', p_role USING ERRCODE = '22023';
    END IF;

    -- Delete ONLY existing student, aspirant, or expert roles (NEVER delete admin or custom roles!)
    DELETE FROM public.user_roles ur
    USING public.roles r
    WHERE ur.role_id = r.id
      AND ur.user_id = p_user_id
      AND r.code IN ('student', 'aspirant', 'expert');

    -- Insert the verified onboarding role
    INSERT INTO public.user_roles (user_id, role_id)
    VALUES (p_user_id, v_role_id)
    ON CONFLICT (user_id, role_id) DO NOTHING;

    -- 6. Cleanup registration draft upon successful submission
    DELETE FROM public.registration_drafts WHERE auth_user_id = p_user_id;

    RETURN jsonb_build_object(
        'success', true,
        'user_id', p_user_id,
        'role', p_role,
        'account_status', v_target_status
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- Revoke execute from public/anon/authenticated
REVOKE ALL ON FUNCTION public.create_platform_account(
    UUID, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, DATE, JSONB, VARCHAR, VARCHAR, VARCHAR
) FROM PUBLIC, anon, authenticated;

-- Grant execute exclusively to backend database roles
GRANT EXECUTE ON FUNCTION public.create_platform_account(
    UUID, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, DATE, JSONB, VARCHAR, VARCHAR, VARCHAR
) TO postgres, service_role;

