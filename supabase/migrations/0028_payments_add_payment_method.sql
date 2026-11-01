-- supabase/migrations/0028_payments_add_payment_method.sql
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_method character varying;
