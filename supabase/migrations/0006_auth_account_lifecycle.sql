-- 0006_auth_account_lifecycle.sql
-- Migration: Add missing enum values to account_status_enum, add onboarding tracking to user_profiles, and set default user status to 'pending'

-- 1. Extend account_status_enum with approved and rejected values
ALTER TYPE account_status_enum ADD VALUE IF NOT EXISTS 'approved';
ALTER TYPE account_status_enum ADD VALUE IF NOT EXISTS 'rejected';

-- 2. Add onboarding tracking columns ONLY to public.user_profiles
ALTER TABLE public.user_profiles
ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS onboarding_step VARCHAR(50) NOT NULL DEFAULT 'not_started';

-- 3. Update handle_new_user() trigger function with search_path security hardening
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    -- Initialize user record with account_status = 'pending'
    INSERT INTO public.users (
        id,
        email,
        phone,
        account_status,
        created_at,
        updated_at
    ) VALUES (
        new.id,
        new.email,
        new.phone,
        'pending',
        new.created_at,
        new.updated_at
    )
    ON CONFLICT (id) DO NOTHING;

    -- Initialize user_profiles record with onboarding_completed = false
    INSERT INTO public.user_profiles (
        id,
        user_id,
        first_name,
        last_name,
        display_name,
        country,
        onboarding_completed,
        onboarding_step,
        created_at,
        updated_at
    ) VALUES (
        gen_random_uuid(),
        new.id,
        COALESCE(new.raw_user_meta_data->>'first_name', ''),
        COALESCE(new.raw_user_meta_data->>'last_name', ''),
        COALESCE(new.raw_user_meta_data->>'display_name', new.email),
        'India',
        false,
        'not_started',
        new.created_at,
        new.updated_at
    )
    ON CONFLICT (user_id) DO NOTHING;

    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;
