-- 0007_registration_drafts.sql
-- Migration: Add registration_drafts table, configure RLS, modify handle_new_user() trigger, and add create_platform_account RPC.

-- 1. Create registration_drafts table
CREATE TABLE IF NOT EXISTS public.registration_drafts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    current_step INT NOT NULL DEFAULT 1,
    draft_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.registration_drafts ENABLE ROW LEVEL SECURITY;

-- 2. Configure RLS Policies
CREATE POLICY policy_registration_drafts_select ON public.registration_drafts
    FOR SELECT TO authenticated USING (auth.uid() = auth_user_id OR public.is_admin());

CREATE POLICY policy_registration_drafts_write ON public.registration_drafts
    FOR ALL TO authenticated USING (auth.uid() = auth_user_id OR public.is_admin());

-- 3. Modify handle_new_user() Trigger Function (Do not auto-provision platform user)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    -- Do not automatically create public.users or public.user_profiles here.
    -- Account creation is deferred until they explicitly click "Create Account"
    -- and complete the registration wizard.
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;

-- 4. Create platform account provisioning RPC (Enforces transactional integrity)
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
    -- 1. Check if user already exists
    IF EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id) THEN
        RAISE EXCEPTION 'Platform account already exists for this user.';
    END IF;

    -- 2. Insert into public.users
    INSERT INTO public.users (
        id,
        email,
        phone,
        account_status,
        created_at,
        updated_at
    ) VALUES (
        p_user_id,
        p_email,
        p_phone,
        'pending',
        now(),
        now()
    );

    -- 3. Insert into public.user_profiles
    INSERT INTO public.user_profiles (
        id,
        user_id,
        first_name,
        last_name,
        display_name,
        gender,
        date_of_birth,
        address,
        city,
        state,
        country,
        postal_code,
        onboarding_completed,
        onboarding_step,
        created_at,
        updated_at
    ) VALUES (
        gen_random_uuid(),
        p_user_id,
        p_first_name,
        p_last_name,
        p_display_name,
        p_gender,
        p_dob,
        p_address,
        p_city,
        p_state,
        'India',
        p_postal_code,
        false,
        'not_started',
        now(),
        now()
    );

    -- 4. Get Role ID
    SELECT id INTO v_role_id FROM public.roles WHERE code = p_role;
    IF v_role_id IS NULL THEN
        -- Fallback to student
        SELECT id INTO v_role_id FROM public.roles WHERE code = 'student';
    END IF;

    -- 5. Insert into user_roles
    INSERT INTO public.user_roles (
        user_id,
        role_id,
        is_primary,
        created_at
    ) VALUES (
        p_user_id,
        v_role_id,
        true,
        now()
    ) ON CONFLICT (user_id, role_id) DO NOTHING;

    -- 6. Insert into role-specific profiles
    IF p_role = 'student' THEN
        INSERT INTO public.student_profiles (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
    ELSIF p_role = 'aspirant' THEN
        INSERT INTO public.aspirant_profiles (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
    ELSIF p_role = 'expert' THEN
        INSERT INTO public.expert_profiles (user_id, verification_status) VALUES (p_user_id, 'pending') ON CONFLICT (user_id) DO NOTHING;
    END IF;

    -- 7. Delete registration draft
    DELETE FROM public.registration_drafts WHERE auth_user_id = p_user_id;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;
