-- Migration 0019: Subscription System Production Database Schema
-- Location: /supabase/migrations/0019_subscription_system_production.sql

-- 1. Extend existing enum types if possible, otherwise skip or execute conditionally
DO $$ 
BEGIN
    ALTER TYPE public.subscription_status_enum ADD VALUE IF NOT EXISTS 'paused';
    ALTER TYPE public.subscription_status_enum ADD VALUE IF NOT EXISTS 'renewal_pending';
    ALTER TYPE public.subscription_status_enum ADD VALUE IF NOT EXISTS 'cancel_at_period_end';
EXCEPTION WHEN OTHERS THEN null;
END $$;

DO $$ 
BEGIN
    ALTER TYPE public.payment_status_enum ADD VALUE IF NOT EXISTS 'authorized';
    ALTER TYPE public.payment_status_enum ADD VALUE IF NOT EXISTS 'cancelled';
EXCEPTION WHEN OTHERS THEN null;
END $$;

-- Create custom enum for invoices if not exists
DO $$ 
BEGIN
    CREATE TYPE public.invoice_status_enum AS ENUM ('pending', 'paid', 'partially_refunded', 'refunded', 'void', 'cancelled');
EXCEPTION WHEN duplicate_object THEN null; 
END $$;

-- 2. Extend subscription_plans table with display/aesthetic columns
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS accent_color VARCHAR(10) DEFAULT '#8b5cf6';
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS is_popular BOOLEAN DEFAULT FALSE;
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS is_recommended BOOLEAN DEFAULT FALSE;
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS visibility_type VARCHAR(20) DEFAULT 'both'; -- 'student', 'aspirant', 'both'
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS education_type VARCHAR(50) DEFAULT NULL; -- 'primary', 'madhyamik', 'higher_secondary', 'competitive'
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS school_class VARCHAR(50) DEFAULT NULL;
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS allowed_coupons JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;
ALTER TABLE public.subscription_plans ADD COLUMN IF NOT EXISTS display_order INT DEFAULT 0;

-- 3. Create subscription_plan_durations table
CREATE TABLE IF NOT EXISTS public.subscription_plan_durations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE CASCADE,
    duration_type VARCHAR(20) NOT NULL, -- '1m', '3m', '6m', '12m', 'lifetime'
    original_price NUMERIC(12,2) NOT NULL,
    discount_price NUMERIC(12,2) NOT NULL,
    discount_percent INT DEFAULT 0,
    offer_label VARCHAR(255) DEFAULT NULL,
    is_best_value BOOLEAN DEFAULT FALSE,
    is_popular BOOLEAN DEFAULT FALSE,
    auto_renew_supported BOOLEAN DEFAULT FALSE,
    auto_renew_default BOOLEAN DEFAULT FALSE,
    razorpay_plan_id VARCHAR(100) UNIQUE, -- Immutable external reference
    recurring_period INT DEFAULT 1,
    recurring_interval VARCHAR(20) DEFAULT 'month',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_plan_duration UNIQUE (plan_id, duration_type)
);

-- 4. Extend user_subscriptions table with pricing and status tracking columns
ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS duration_type VARCHAR(20) DEFAULT '1m';
ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS price NUMERIC(12,2) DEFAULT 0.00;
ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS grace_period_end TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50) DEFAULT 'pending';
ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS cancelled_reason VARCHAR(255) DEFAULT NULL;
ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS plan_duration_id UUID REFERENCES public.subscription_plan_durations(id) ON DELETE SET NULL;

-- 5. Create razorpay_subscriptions mapping table
CREATE TABLE IF NOT EXISTS public.razorpay_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    subscription_id UUID NOT NULL REFERENCES public.user_subscriptions(id) ON DELETE CASCADE,
    razorpay_subscription_id VARCHAR(100) NOT NULL UNIQUE,
    razorpay_plan_id VARCHAR(100) NOT NULL,
    razorpay_customer_id VARCHAR(100) DEFAULT NULL,
    auto_renew_enabled BOOLEAN DEFAULT TRUE,
    auto_renew_status VARCHAR(50) NOT NULL DEFAULT 'created',
    current_billing_period_start TIMESTAMPTZ DEFAULT NULL,
    current_billing_period_end TIMESTAMPTZ DEFAULT NULL,
    next_charge_at TIMESTAMPTZ DEFAULT NULL,
    cancel_at_period_end BOOLEAN DEFAULT FALSE,
    renewal_attempt_count INT DEFAULT 0,
    last_renewal_payment_id VARCHAR(100) DEFAULT NULL,
    last_renewal_at TIMESTAMPTZ DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Extend existing payments table with Razorpay Subscription integration columns
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS razorpay_subscription_id VARCHAR(100) REFERENCES public.razorpay_subscriptions(razorpay_subscription_id) ON DELETE SET NULL;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS billing_cycle INT DEFAULT 1;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS renewal_number INT DEFAULT 0;

-- Ensure uniqueness constraints on order and payment IDs
DO $$ 
BEGIN
    ALTER TABLE public.payments ADD CONSTRAINT unique_gateway_order_id UNIQUE (gateway_order_id);
EXCEPTION WHEN duplicate_table OR duplicate_object OR OTHERS THEN null; 
END $$;

DO $$ 
BEGIN
    ALTER TABLE public.payments ADD CONSTRAINT unique_gateway_payment_id UNIQUE (gateway_payment_id);
EXCEPTION WHEN duplicate_table OR duplicate_object OR OTHERS THEN null; 
END $$;

-- 7. Create billing_invoices table
CREATE TABLE IF NOT EXISTS public.billing_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id VARCHAR(100) NOT NULL UNIQUE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES public.user_subscriptions(id) ON DELETE SET NULL,
    payment_id UUID UNIQUE REFERENCES public.payments(id) ON DELETE SET NULL, -- Enforce 1:1 invoice to payment mapping
    plan_name VARCHAR(255) NOT NULL,
    amount NUMERIC(12,2) NOT NULL,
    gst NUMERIC(12,2) NOT NULL,
    discount NUMERIC(12,2) DEFAULT 0.00,
    final_amount NUMERIC(12,2) NOT NULL,
    status public.invoice_status_enum NOT NULL DEFAULT 'pending',
    invoice_date TIMESTAMPTZ NOT NULL,
    billing_address TEXT DEFAULT NULL,
    coupon_code VARCHAR(50) DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Create webhook idempotency event logs table
CREATE TABLE IF NOT EXISTS public.razorpay_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id VARCHAR(100) NOT NULL UNIQUE, -- Primary identifier x-razorpay-event-id
    event_type VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    signature_valid BOOLEAN NOT NULL,
    processed BOOLEAN DEFAULT FALSE,
    error_message TEXT DEFAULT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    attempt_count INT DEFAULT 1
);

-- 9. Create webhook processing jobs table (Reliable DB-backed job queue)
CREATE TABLE IF NOT EXISTS public.webhook_processing_jobs (
    job_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id VARCHAR(100) NOT NULL REFERENCES public.razorpay_webhook_events(event_id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'processing', 'completed', 'failed'
    attempt_count INT DEFAULT 0,
    available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    locked_at TIMESTAMPTZ DEFAULT NULL,
    processed_at TIMESTAMPTZ DEFAULT NULL,
    last_error TEXT DEFAULT NULL
);

-- 10. Create subscription_plan_changes table for scheduled changes
CREATE TABLE IF NOT EXISTS public.subscription_plan_changes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_subscription_id UUID NOT NULL REFERENCES public.user_subscriptions(id) ON DELETE CASCADE,
    razorpay_subscription_id VARCHAR(100) DEFAULT NULL,
    current_plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
    target_plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
    change_type VARCHAR(50) NOT NULL, -- 'upgrade', 'downgrade'
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'applied', 'cancelled', 'failed'
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    effective_at TIMESTAMPTZ NOT NULL,
    gateway_reference VARCHAR(100) DEFAULT NULL,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Create payment_refunds table
CREATE TABLE IF NOT EXISTS public.payment_refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
    razorpay_payment_id VARCHAR(100) NOT NULL,
    razorpay_refund_id VARCHAR(100) NOT NULL UNIQUE,
    amount NUMERIC(12,2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'processed', 'failed'
    idempotency_key VARCHAR(100) NOT NULL UNIQUE,
    reason TEXT DEFAULT NULL,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Create subscription_notifications table
CREATE TABLE IF NOT EXISTS public.subscription_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES public.user_subscriptions(id) ON DELETE SET NULL,
    type VARCHAR(50) NOT NULL,
    channel VARCHAR(20) NOT NULL DEFAULT 'email',
    subject VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'sent', 'failed'
    scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Create subscription_audit_logs table
CREATE TABLE IF NOT EXISTS public.subscription_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    subscription_id UUID REFERENCES public.user_subscriptions(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL,
    details TEXT,
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Enable Row-Level Security on all new tables
ALTER TABLE public.subscription_plan_durations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plan_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_audit_logs ENABLE ROW LEVEL SECURITY;

-- 15. Configure RLS Policies
-- All authenticated users can SELECT plans and durations
DO $$ 
BEGIN
    DROP POLICY IF EXISTS policy_plan_durations_select ON public.subscription_plan_durations;
    DROP POLICY IF EXISTS policy_plan_durations_write ON public.subscription_plan_durations;
    DROP POLICY IF EXISTS policy_razorpay_sub_select ON public.razorpay_subscriptions;
    DROP POLICY IF EXISTS policy_razorpay_sub_write ON public.razorpay_subscriptions;
    DROP POLICY IF EXISTS policy_invoices_select ON public.billing_invoices;
    DROP POLICY IF EXISTS policy_invoices_write ON public.billing_invoices;
    DROP POLICY IF EXISTS policy_webhook_events_all ON public.razorpay_webhook_events;
    DROP POLICY IF EXISTS policy_webhook_jobs_all ON public.webhook_processing_jobs;
    DROP POLICY IF EXISTS policy_plan_changes_select ON public.subscription_plan_changes;
    DROP POLICY IF EXISTS policy_plan_changes_write ON public.subscription_plan_changes;
    DROP POLICY IF EXISTS policy_refunds_select ON public.payment_refunds;
    DROP POLICY IF EXISTS policy_refunds_write ON public.payment_refunds;
    DROP POLICY IF EXISTS policy_notifications_select ON public.subscription_notifications;
    DROP POLICY IF EXISTS policy_notifications_write ON public.subscription_notifications;
    DROP POLICY IF EXISTS policy_audit_logs_select ON public.subscription_audit_logs;
EXCEPTION WHEN OTHERS THEN null;
END $$;

CREATE POLICY policy_plan_durations_select ON public.subscription_plan_durations
    FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_plan_durations_write ON public.subscription_plan_durations
    FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_razorpay_sub_select ON public.razorpay_subscriptions
    FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_razorpay_sub_write ON public.razorpay_subscriptions
    FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_invoices_select ON public.billing_invoices
    FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_invoices_write ON public.billing_invoices
    FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_webhook_events_all ON public.razorpay_webhook_events
    FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY policy_webhook_jobs_all ON public.webhook_processing_jobs
    FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_plan_changes_select ON public.subscription_plan_changes
    FOR SELECT TO authenticated USING (
        user_subscription_id IN (SELECT id FROM public.user_subscriptions WHERE user_id = auth.uid()) 
        OR public.is_admin()
    );
CREATE POLICY policy_plan_changes_write ON public.subscription_plan_changes
    FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_refunds_select ON public.payment_refunds
    FOR SELECT TO authenticated USING (
        payment_id IN (SELECT id FROM public.payments WHERE user_id = auth.uid()) 
        OR public.is_admin()
    );
CREATE POLICY policy_refunds_write ON public.payment_refunds
    FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_notifications_select ON public.subscription_notifications
    FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_notifications_write ON public.subscription_notifications
    FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_audit_logs_select ON public.subscription_audit_logs
    FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_audit_logs_write ON public.subscription_audit_logs
    FOR ALL TO authenticated USING (public.is_admin());

-- 16. Seed configuration settings
INSERT INTO public.system_settings (key, value, is_public) VALUES
    ('enable_subscription_system', 'true'::jsonb, true),
    ('allow_trial_plans', 'true'::jsonb, true),
    ('auto_renewal', 'false'::jsonb, true),
    ('grace_period', '3'::jsonb, true),
    ('currency', '"INR"'::jsonb, true),
    ('invoice_prefix', '"PRFX"'::jsonb, true),
    ('upgrade_policy', '"prorated"'::jsonb, true),
    ('razorpay_enabled', 'true'::jsonb, true),
    ('razorpay_mode', '"test"'::jsonb, true)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, is_public = EXCLUDED.is_public;

-- 17. Seed default subscription plan if none exists for testing
INSERT INTO public.subscription_plans (id, name, code, description, price, currency, duration_days, status, visibility, accent_color, is_popular, is_recommended, visibility_type, permissions)
VALUES (
    '88888888-8888-8888-8888-888888888888',
    'Premium Test Pack',
    'PREMIUM_MOCK_PACK',
    'Full access to all premium mocks, subject tests, and real-time analytical scorecards.',
    1999.00,
    'INR',
    365,
    'active',
    'both',
    '#8b5cf6',
    true,
    true,
    'both',
    '["mock_exam_access", "live_mock_access", "analytical_reports"]'::jsonb
) ON CONFLICT (code) DO NOTHING;

-- Seed durations for the premium test pack
INSERT INTO public.subscription_plan_durations (plan_id, duration_type, original_price, discount_price, discount_percent, offer_label, is_best_value, is_popular, auto_renew_supported, auto_renew_default, razorpay_plan_id)
SELECT id, '12m', 1999.00, 1499.00, 25, 'Save 25% Today!', true, true, true, true, 'plan_PRMX12M'
FROM public.subscription_plans WHERE code = 'PREMIUM_MOCK_PACK'
ON CONFLICT (plan_id, duration_type) DO NOTHING;

INSERT INTO public.subscription_plan_durations (plan_id, duration_type, original_price, discount_price, discount_percent, offer_label, is_best_value, is_popular, auto_renew_supported, auto_renew_default, razorpay_plan_id)
SELECT id, '1m', 199.00, 199.00, 0, NULL, false, false, true, false, 'plan_PRMX1M'
FROM public.subscription_plans WHERE code = 'PREMIUM_MOCK_PACK'
ON CONFLICT (plan_id, duration_type) DO NOTHING;
