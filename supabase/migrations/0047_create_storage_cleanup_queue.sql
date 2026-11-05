-- Migration 0047: Persistent PostgreSQL-backed Cloudflare R2 Storage Cleanup Queue
CREATE TABLE IF NOT EXISTS public.storage_cleanup_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    storage_key VARCHAR(512) NOT NULL,
    bucket VARCHAR(128) NOT NULL DEFAULT 'prefix4mock',
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    attempt_count INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    last_error TEXT,
    next_retry_at TIMESTAMPTZ(6),
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ(6)
);

CREATE INDEX IF NOT EXISTS idx_storage_cleanup_status_retry ON public.storage_cleanup_queue (status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_storage_cleanup_storage_key ON public.storage_cleanup_queue (storage_key);

