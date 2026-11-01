-- Migration 0016: Coupon Management Security Hardening & Redeeming Engine
-- Location: /supabase/migrations/0016_coupon_hardening.sql

-- 1. Create atomic redemption stored procedure with row-level locking
CREATE OR REPLACE FUNCTION public.redeem_coupon_atomic(
    p_user_id UUID,
    p_coupon_code VARCHAR,
    p_payment_id UUID,
    p_discount_amount NUMERIC
) RETURNS JSON AS $$
DECLARE
    v_coupon_id UUID;
    v_times_redeemed INT;
    v_usage_limit INT;
    v_per_user_limit INT;
    v_user_redeem_count INT;
    v_usage_exists BOOLEAN;
BEGIN
    -- Normalize code
    p_coupon_code := UPPER(TRIM(p_coupon_code));

    -- A. Check Idempotency: Has this payment already redeemed a coupon?
    SELECT EXISTS (
        SELECT 1 FROM public.coupon_usages WHERE payment_id = p_payment_id
    ) INTO v_usage_exists;

    IF v_usage_exists THEN
        RETURN json_build_object('success', true, 'message', 'Coupon already redeemed for this transaction (idempotent).');
    END IF;

    -- B. Fetch coupon details locking the row for update to prevent concurrent race conditions
    SELECT id, times_redeemed, usage_limit, per_user_limit 
    FROM public.coupons 
    WHERE code = p_coupon_code 
      AND is_deleted = false 
      AND status = 'active'
      AND starts_at <= NOW()
      AND ends_at >= NOW()
    FOR UPDATE
    INTO v_coupon_id, v_times_redeemed, v_usage_limit, v_per_user_limit;

    IF v_coupon_id IS NULL THEN
        RETURN json_build_object('success', false, 'reason', 'COUPON_NOT_FOUND', 'message', 'Coupon not found or inactive.');
    END IF;

    -- C. Check Global Usage limit
    IF v_usage_limit IS NOT NULL AND v_times_redeemed >= v_usage_limit THEN
        RETURN json_build_object('success', false, 'reason', 'USAGE_LIMIT_EXCEEDED', 'message', 'Redemption limit reached.');
    END IF;

    -- D. Check Per-User limit
    IF v_per_user_limit IS NOT NULL THEN
        SELECT COUNT(*) FROM public.coupon_usages 
        WHERE coupon_id = v_coupon_id AND user_id = p_user_id
        INTO v_user_redeem_count;

        IF v_user_redeem_count >= v_per_user_limit THEN
            RETURN json_build_object('success', false, 'reason', 'USER_LIMIT_EXCEEDED', 'message', 'User limit reached.');
        END IF;
    END IF;

    -- E. Insert usage record (Idempotent write)
    INSERT INTO public.coupon_usages (coupon_id, user_id, payment_id, discount_amount)
    VALUES (v_coupon_id, p_user_id, p_payment_id, p_discount_amount);

    -- F. Increment redemption count
    UPDATE public.coupons 
    SET times_redeemed = times_redeemed + 1,
        status = CASE WHEN usage_limit IS NOT NULL AND times_redeemed + 1 >= usage_limit THEN 'expired'::coupon_status_enum ELSE status END
    WHERE id = v_coupon_id;

    -- G. Insert log
    INSERT INTO public.coupon_logs (coupon_id, coupon_code, user_id, action, details, discount_amount)
    VALUES (v_coupon_id, p_coupon_code, p_user_id, 'redeem', 'Redeemed coupon for transaction: ' || p_payment_id, p_discount_amount);

    RETURN json_build_object('success', true, 'coupon_id', v_coupon_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Restrict RLS SELECT policies on all coupon management tables to admins only
-- Drop previous policies
DROP POLICY IF EXISTS policy_coupons_select ON public.coupons;
DROP POLICY IF EXISTS policy_coupon_plans_select ON public.coupon_plans;
DROP POLICY IF EXISTS policy_coupon_portal_mapping_select ON public.coupon_portal_mapping;
DROP POLICY IF EXISTS policy_coupon_education_groups_select ON public.coupon_education_groups;
DROP POLICY IF EXISTS policy_coupon_user_categories_select ON public.coupon_user_categories;
DROP POLICY IF EXISTS policy_coupon_excluded_plans_select ON public.coupon_excluded_plans;
DROP POLICY IF EXISTS policy_coupon_excluded_coupons_select ON public.coupon_excluded_coupons;
DROP POLICY IF EXISTS policy_coupon_logs_select ON public.coupon_logs;

-- Re-create strict SELECT policies for admin only
CREATE POLICY policy_coupons_select ON public.coupons FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_plans_select ON public.coupon_plans FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_portal_mapping_select ON public.coupon_portal_mapping FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_education_groups_select ON public.coupon_education_groups FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_user_categories_select ON public.coupon_user_categories FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_excluded_plans_select ON public.coupon_excluded_plans FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_excluded_coupons_select ON public.coupon_excluded_coupons FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_logs_select ON public.coupon_logs FOR SELECT TO authenticated USING (public.is_admin());
