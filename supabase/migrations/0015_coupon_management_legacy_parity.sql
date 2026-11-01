-- Migration 0015: Coupon Management Legacy Parity System
-- Location: /supabase/migrations/0015_coupon_management_legacy_parity.sql

-- 1. Extend status type
ALTER TYPE coupon_status_enum ADD VALUE IF NOT EXISTS 'paused';
ALTER TYPE coupon_status_enum ADD VALUE IF NOT EXISTS 'scheduled';
ALTER TYPE coupon_status_enum ADD VALUE IF NOT EXISTS 'draft';

-- 2. Extend base coupons table columns
ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS internal_notes TEXT;
ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS times_redeemed INT NOT NULL DEFAULT 0;
ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- 3. Create mapping restriction tables
CREATE TABLE IF NOT EXISTS public.coupon_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE CASCADE,
    duration_type VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coupon_portal_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
    portal_role VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coupon_education_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
    education_group VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coupon_user_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
    user_category VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coupon_excluded_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coupon_excluded_coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
    excluded_coupon_code VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Create coupon logs table
CREATE TABLE IF NOT EXISTS public.coupon_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
    coupon_code VARCHAR(50) NOT NULL,
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL, -- 'apply_success', 'apply_failed', 'redeem'
    details TEXT,
    discount_amount NUMERIC(12,2) DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.coupon_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_portal_mapping ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_education_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_user_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_excluded_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_excluded_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_logs ENABLE ROW LEVEL SECURITY;

-- 6. RLS SELECT Policies (All authenticated users can select rules/mappings for validation)
CREATE POLICY policy_coupon_plans_select ON public.coupon_plans FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_coupon_portal_mapping_select ON public.coupon_portal_mapping FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_coupon_education_groups_select ON public.coupon_education_groups FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_coupon_user_categories_select ON public.coupon_user_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_coupon_excluded_plans_select ON public.coupon_excluded_plans FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_coupon_excluded_coupons_select ON public.coupon_excluded_coupons FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_coupon_logs_select ON public.coupon_logs FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

-- 7. RLS Write Policies (Admin management only)
CREATE POLICY policy_coupon_plans_write ON public.coupon_plans FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_portal_mapping_write ON public.coupon_portal_mapping FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_education_groups_write ON public.coupon_education_groups FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_user_categories_write ON public.coupon_user_categories FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_excluded_plans_write ON public.coupon_excluded_plans FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_excluded_coupons_write ON public.coupon_excluded_coupons FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY policy_coupon_logs_write ON public.coupon_logs FOR ALL TO authenticated USING (public.is_admin());

-- 8. Stored Transaction Procedures
CREATE OR REPLACE FUNCTION public.create_coupon_with_restrictions(
    p_code VARCHAR,
    p_discount_type discount_type_enum,
    p_discount_value NUMERIC,
    p_max_discount NUMERIC,
    p_minimum_order_value NUMERIC,
    p_starts_at TIMESTAMPTZ,
    p_ends_at TIMESTAMPTZ,
    p_status coupon_status_enum,
    p_usage_limit INT,
    p_per_user_limit INT,
    p_internal_notes TEXT,
    p_created_by UUID,
    p_allowed_plans UUID[],
    p_portal_roles VARCHAR[],
    p_education_groups VARCHAR[],
    p_user_categories VARCHAR[],
    p_excluded_plans UUID[],
    p_excluded_coupons VARCHAR[]
) RETURNS UUID AS $$
DECLARE
    v_coupon_id UUID;
    v_plan_id UUID;
    v_role VARCHAR;
    v_group VARCHAR;
    v_category VARCHAR;
    v_excl_plan UUID;
    v_excl_coupon VARCHAR;
BEGIN
    -- Insert base coupon
    INSERT INTO public.coupons (
        code, discount_type, discount_value, max_discount, minimum_order_value,
        usage_limit, per_user_limit, starts_at, ends_at, status, created_by, internal_notes
    ) VALUES (
        p_code, p_discount_type, p_discount_value, p_max_discount, p_minimum_order_value,
        p_usage_limit, p_per_user_limit, p_starts_at, p_ends_at, p_status, p_created_by, p_internal_notes
    ) RETURNING id INTO v_coupon_id;

    -- Allowed plans
    IF p_allowed_plans IS NOT NULL THEN
        FOREACH v_plan_id IN ARRAY p_allowed_plans LOOP
            INSERT INTO public.coupon_plans (coupon_id, plan_id, duration_type)
            VALUES (v_coupon_id, v_plan_id, 'all');
        END LOOP;
    END IF;

    -- Portal roles
    IF p_portal_roles IS NOT NULL THEN
        FOREACH v_role IN ARRAY p_portal_roles LOOP
            INSERT INTO public.coupon_portal_mapping (coupon_id, portal_role)
            VALUES (v_coupon_id, v_role);
        END LOOP;
    END IF;

    -- Education groups
    IF p_education_groups IS NOT NULL THEN
        FOREACH v_group IN ARRAY p_education_groups LOOP
            INSERT INTO public.coupon_education_groups (coupon_id, education_group)
            VALUES (v_coupon_id, v_group);
        END LOOP;
    END IF;

    -- User categories
    IF p_user_categories IS NOT NULL THEN
        FOREACH v_category IN ARRAY p_user_categories LOOP
            INSERT INTO public.coupon_user_categories (coupon_id, user_category)
            VALUES (v_coupon_id, v_category);
        END LOOP;
    END IF;

    -- Excluded plans
    IF p_excluded_plans IS NOT NULL THEN
        FOREACH v_excl_plan IN ARRAY p_excluded_plans LOOP
            INSERT INTO public.coupon_excluded_plans (coupon_id, plan_id)
            VALUES (v_coupon_id, v_excl_plan);
        END LOOP;
    END IF;

    -- Excluded coupons
    IF p_excluded_coupons IS NOT NULL THEN
        FOREACH v_excl_coupon IN ARRAY p_excluded_coupons LOOP
            INSERT INTO public.coupon_excluded_coupons (coupon_id, excluded_coupon_code)
            VALUES (v_coupon_id, v_excl_coupon);
        END LOOP;
    END IF;

    -- Audit log
    INSERT INTO public.audit_logs (actor_user_id, resource_type, resource_id, action, details)
    VALUES (p_created_by, 'coupon', v_coupon_id, 'coupon_created', 'Created coupon code: ' || p_code);

    RETURN v_coupon_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.update_coupon_with_restrictions(
    p_id UUID,
    p_discount_value NUMERIC,
    p_max_discount NUMERIC,
    p_minimum_order_value NUMERIC,
    p_starts_at TIMESTAMPTZ,
    p_ends_at TIMESTAMPTZ,
    p_status coupon_status_enum,
    p_usage_limit INT,
    p_per_user_limit INT,
    p_internal_notes TEXT,
    p_updated_by UUID,
    p_allowed_plans UUID[],
    p_portal_roles VARCHAR[],
    p_education_groups VARCHAR[],
    p_user_categories VARCHAR[],
    p_excluded_plans UUID[],
    p_excluded_coupons VARCHAR[]
) RETURNS VOID AS $$
DECLARE
    v_plan_id UUID;
    v_role VARCHAR;
    v_group VARCHAR;
    v_category VARCHAR;
    v_excl_plan UUID;
    v_excl_coupon VARCHAR;
    v_code VARCHAR;
BEGIN
    -- Get coupon code for log
    SELECT code INTO v_code FROM public.coupons WHERE id = p_id;

    -- Update base coupon
    UPDATE public.coupons SET
        discount_value = p_discount_value,
        max_discount = p_max_discount,
        minimum_order_value = p_minimum_order_value,
        starts_at = p_starts_at,
        ends_at = p_ends_at,
        status = p_status,
        usage_limit = p_usage_limit,
        per_user_limit = p_per_user_limit,
        internal_notes = p_internal_notes,
        updated_at = NOW()
    WHERE id = p_id;

    -- Delete existing mappings
    DELETE FROM public.coupon_plans WHERE coupon_id = p_id;
    DELETE FROM public.coupon_portal_mapping WHERE coupon_id = p_id;
    DELETE FROM public.coupon_education_groups WHERE coupon_id = p_id;
    DELETE FROM public.coupon_user_categories WHERE coupon_id = p_id;
    DELETE FROM public.coupon_excluded_plans WHERE coupon_id = p_id;
    DELETE FROM public.coupon_excluded_coupons WHERE coupon_id = p_id;

    -- Re-insert allowed plans
    IF p_allowed_plans IS NOT NULL THEN
        FOREACH v_plan_id IN ARRAY p_allowed_plans LOOP
            INSERT INTO public.coupon_plans (coupon_id, plan_id, duration_type)
            VALUES (p_id, v_plan_id, 'all');
        END LOOP;
    END IF;

    -- Re-insert portal roles
    IF p_portal_roles IS NOT NULL THEN
        FOREACH v_role IN ARRAY p_portal_roles LOOP
            INSERT INTO public.coupon_portal_mapping (coupon_id, portal_role)
            VALUES (p_id, v_role);
        END LOOP;
    END IF;

    -- Re-insert education groups
    IF p_education_groups IS NOT NULL THEN
        FOREACH v_group IN ARRAY p_education_groups LOOP
            INSERT INTO public.coupon_education_groups (coupon_id, education_group)
            VALUES (p_id, v_group);
        END LOOP;
    END IF;

    -- Re-insert user categories
    IF p_user_categories IS NOT NULL THEN
        FOREACH v_category IN ARRAY p_user_categories LOOP
            INSERT INTO public.coupon_user_categories (coupon_id, user_category)
            VALUES (p_id, v_category);
        END LOOP;
    END IF;

    -- Re-insert excluded plans
    IF p_excluded_plans IS NOT NULL THEN
        FOREACH v_excl_plan IN ARRAY p_excluded_plans LOOP
            INSERT INTO public.coupon_excluded_plans (coupon_id, plan_id)
            VALUES (p_id, v_excl_plan);
        END LOOP;
    END IF;

    -- Re-insert excluded coupons
    IF p_excluded_coupons IS NOT NULL THEN
        FOREACH v_excl_coupon IN ARRAY p_excluded_coupons LOOP
            INSERT INTO public.coupon_excluded_coupons (coupon_id, excluded_coupon_code)
            VALUES (p_id, v_excl_coupon);
        END LOOP;
    END IF;

    -- Audit log
    INSERT INTO public.audit_logs (actor_user_id, resource_type, resource_id, action, details)
    VALUES (p_updated_by, 'coupon', p_id, 'coupon_updated', 'Updated coupon code: ' || v_code);

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
