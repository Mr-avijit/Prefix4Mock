-- Migration: Add auth_otp_audit table for passwordless OTP security auditing
-- Description: Creates a secure database audit table for tracking OTP request counts, attempts, and metadata.

CREATE TABLE IF NOT EXISTS public.auth_otp_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    email VARCHAR(320) NOT NULL,
    purpose VARCHAR(50) NOT NULL, -- 'send' or 'verify'
    otp_hash VARCHAR(64) DEFAULT NULL, -- SHA-256 hash of the OTP token (stored ONLY after user inputs it)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    attempt_count INT NOT NULL DEFAULT 0,
    last_attempt_at TIMESTAMPTZ,
    consumed_at TIMESTAMPTZ,
    request_id VARCHAR(100) NOT NULL, -- correlated request ID (UUID)
    ip_hash VARCHAR(64) DEFAULT NULL, -- SHA-256 hash of the requester's IP
    user_agent_hash VARCHAR(64) DEFAULT NULL -- SHA-256 hash of the requester's User-Agent
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.auth_otp_audit ENABLE ROW LEVEL SECURITY;

-- 2. Configure RLS Policies
-- Only administrator users are permitted to select/view the audit records
CREATE POLICY policy_auth_otp_audit_select ON public.auth_otp_audit
    FOR SELECT TO authenticated USING (public.is_admin());

-- Write access is restricted (no public write policies; server actions run via createAdminClient with service_role bypass RLS)
