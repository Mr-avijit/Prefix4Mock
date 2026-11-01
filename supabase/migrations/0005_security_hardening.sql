-- 0005_security_hardening.sql

-- 1. Hardening SECURITY DEFINER functions with explicit search_paths
ALTER FUNCTION public.is_admin() SET search_path = public, pg_catalog;
ALTER FUNCTION public.is_expert() SET search_path = public, pg_catalog;
ALTER FUNCTION public.handle_new_user() SET search_path = public, pg_catalog;

-- 2. Restricting payments table client writes to INSERT only (Immutable payment logs)
DROP POLICY IF EXISTS policy_payments_write ON public.payments;
CREATE POLICY policy_payments_insert ON public.payments 
    FOR INSERT TO authenticated 
    WITH CHECK (auth.uid() = user_id);

-- 3. Restricting coupon_usages table client writes to INSERT only (Immutable coupon logs)
DROP POLICY IF EXISTS policy_coupon_usages_write ON public.coupon_usages;
CREATE POLICY policy_coupon_usages_insert ON public.coupon_usages 
    FOR INSERT TO authenticated 
    WITH CHECK (auth.uid() = user_id);
