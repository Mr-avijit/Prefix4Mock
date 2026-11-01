-- Migration 0018: Rollback Subscription System Native Razorpay Integration
-- Location: /supabase/migrations/0018_rollback_subscription_system.sql

-- Drop tables created in migration 0017
DROP TABLE IF EXISTS public.webhook_processing_jobs CASCADE;
DROP TABLE IF EXISTS public.razorpay_webhook_events CASCADE;
DROP TABLE IF EXISTS public.billing_invoices CASCADE;
DROP TABLE IF EXISTS public.payment_refunds CASCADE;
DROP TABLE IF EXISTS public.subscription_plan_changes CASCADE;
DROP TABLE IF EXISTS public.subscription_notifications CASCADE;
DROP TABLE IF EXISTS public.razorpay_subscriptions CASCADE;
DROP TABLE IF EXISTS public.subscription_plan_durations CASCADE;

-- Drop payments columns added in migration 0017
ALTER TABLE public.payments DROP COLUMN IF EXISTS razorpay_subscription_id CASCADE;
ALTER TABLE public.payments DROP COLUMN IF EXISTS billing_cycle CASCADE;
ALTER TABLE public.payments DROP COLUMN IF EXISTS renewal_number CASCADE;

-- Drop constraints added to payments table
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS unique_gateway_order_id CASCADE;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS unique_gateway_payment_id CASCADE;

-- Drop user_subscriptions columns added in migration 0017
ALTER TABLE public.user_subscriptions DROP COLUMN IF EXISTS duration_type CASCADE;
ALTER TABLE public.user_subscriptions DROP COLUMN IF EXISTS price CASCADE;
ALTER TABLE public.user_subscriptions DROP COLUMN IF EXISTS grace_period_end CASCADE;
ALTER TABLE public.user_subscriptions DROP COLUMN IF EXISTS payment_status CASCADE;
ALTER TABLE public.user_subscriptions DROP COLUMN IF EXISTS cancelled_reason CASCADE;
ALTER TABLE public.user_subscriptions DROP COLUMN IF EXISTS plan_duration_id CASCADE;

-- Drop subscription_plans columns added in migration 0017
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS accent_color CASCADE;
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS is_popular CASCADE;
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS is_recommended CASCADE;
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS visibility_type CASCADE;
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS education_type CASCADE;
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS school_class CASCADE;
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS permissions CASCADE;
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS allowed_coupons CASCADE;
ALTER TABLE public.subscription_plans DROP COLUMN IF EXISTS is_archived CASCADE;
