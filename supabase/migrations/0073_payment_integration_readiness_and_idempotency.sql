-- =============================================================================
-- Migration: 0073_payment_integration_readiness_and_idempotency.sql
-- Description: Creates payment_idempotency_keys, payment_state_transitions,
--              and payment_reconciliation_findings tables for Phase 8
--              Payment Integration Readiness and Billing Reliability Architecture.
-- =============================================================================

-- 1. Payment Idempotency Keys Table
CREATE TABLE IF NOT EXISTS public.payment_idempotency_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(255) NOT NULL UNIQUE,
    resource_type VARCHAR(64) NOT NULL, -- 'checkout_order', 'webhook_event', 'payment_capture', 'refund'
    resource_id VARCHAR(255),
    request_hash VARCHAR(128) NOT NULL, -- SHA-256 hash of payload
    response_payload JSONB,
    status VARCHAR(32) NOT NULL DEFAULT 'IN_PROGRESS', -- 'IN_PROGRESS', 'RESOLVED', 'FAILED'
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_idempotency_key
ON public.payment_idempotency_keys (idempotency_key);

CREATE INDEX IF NOT EXISTS idx_payment_idempotency_resource
ON public.payment_idempotency_keys (resource_type, resource_id);

CREATE INDEX IF NOT EXISTS idx_payment_idempotency_expires
ON public.payment_idempotency_keys (expires_at);

-- 2. Payment State Transitions (Append-Only Audit Log)
CREATE TABLE IF NOT EXISTS public.payment_state_transitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
    from_status VARCHAR(64) NOT NULL,
    to_status VARCHAR(64) NOT NULL,
    actor_type VARCHAR(64) NOT NULL DEFAULT 'SYSTEM', -- 'SYSTEM', 'PROVIDER_WEBHOOK', 'USER', 'ADMIN', 'SIMULATOR'
    actor_id VARCHAR(255),
    reason TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_payment_transitions_payment_id
ON public.payment_state_transitions (payment_id);

CREATE INDEX IF NOT EXISTS idx_payment_transitions_created_at
ON public.payment_state_transitions (created_at);

-- 3. Payment Reconciliation Findings Table
CREATE TABLE IF NOT EXISTS public.payment_reconciliation_findings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    discrepancy_type VARCHAR(64) NOT NULL, -- 'AMOUNT_MISMATCH', 'ORPHAN_PAYMENT', 'ORPHAN_ORDER', 'STATUS_INCONSISTENCY', 'CURRENCY_MISMATCH', 'SIMULATION_ANOMALY'
    order_id VARCHAR(255),
    payment_id VARCHAR(255),
    expected_state VARCHAR(64),
    actual_state VARCHAR(64),
    details JSONB,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_reconciliation_findings_type
ON public.payment_reconciliation_findings (discrepancy_type);

CREATE INDEX IF NOT EXISTS idx_reconciliation_findings_order
ON public.payment_reconciliation_findings (order_id);

CREATE INDEX IF NOT EXISTS idx_reconciliation_findings_detected
ON public.payment_reconciliation_findings (detected_at);
