-- Create upcoming_bills table
CREATE TABLE IF NOT EXISTS public.upcoming_bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    subscription_id UUID NOT NULL REFERENCES public.user_subscriptions(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE CASCADE,
    duration_type VARCHAR(10) NOT NULL,
    expected_amount NUMERIC(10,2) NOT NULL,
    gst NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    discount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    expected_payment_method VARCHAR(50),
    auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
    expected_billing_date TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'upcoming', -- 'upcoming', 'paid', 'cancelled'
    idempotency_key VARCHAR(255) UNIQUE NOT NULL, -- subscription_id + billing_period_end/date to prevent duplicates
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Indexes for performance & timing queries
CREATE INDEX IF NOT EXISTS upcoming_bills_user_id_idx ON public.upcoming_bills(user_id);
CREATE INDEX IF NOT EXISTS upcoming_bills_sub_id_idx ON public.upcoming_bills(subscription_id);
CREATE INDEX IF NOT EXISTS upcoming_bills_billing_date_idx ON public.upcoming_bills(expected_billing_date);

-- Enable RLS
ALTER TABLE public.upcoming_bills ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (safety check)
DROP POLICY IF EXISTS "Users can view their own upcoming bills" ON public.upcoming_bills;
DROP POLICY IF EXISTS "Admins can manage upcoming bills" ON public.upcoming_bills;

-- Create RLS Policies
CREATE POLICY "Users can view their own upcoming bills" ON public.upcoming_bills
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage upcoming bills" ON public.upcoming_bills
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.user_roles ur 
            JOIN public.roles r ON ur.role_id = r.id 
            WHERE ur.user_id = auth.uid() AND r.code = 'admin'
        )
    );
