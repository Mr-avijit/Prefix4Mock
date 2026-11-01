-- Migration: Add get_auth_user_id_by_email RPC helper
-- Description: Creates a secure SECURITY DEFINER RPC to look up auth.users ID by email.

CREATE OR REPLACE FUNCTION public.get_auth_user_id_by_email(p_email VARCHAR)
RETURNS UUID AS $$
DECLARE
    v_user_id UUID;
BEGIN
    SELECT id INTO v_user_id FROM auth.users WHERE email = p_email LIMIT 1;
    RETURN v_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = auth, public, pg_catalog;
