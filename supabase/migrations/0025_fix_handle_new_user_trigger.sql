-- Migration 0025: Fix handle_new_user trigger function to defer provisioning
-- Location: /supabase/migrations/0025_fix_handle_new_user_trigger.sql
-- Run AFTER: 0024_school_blocks_rpc.sql

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    -- Do not automatically create public.users or public.user_profiles here.
    -- Account creation is deferred until they explicitly click "Create Account"
    -- and complete the registration wizard.
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog;
